"""Compile the study from a fixed manifest, adjudication notes and a reproducible page search."""

import re
import sqlite3
from collections import Counter
from datetime import date

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from extract import (
    DATA,
    OUT,
    REPORTS,
    dump,
    extract,
    local,
    read,
    rows,
    sources,
    write_csv,
)

QUERIES = [
    "website contact company domain www com",
    "how to contact visit support page",
    "release date released available launch model",
    "supported languages language list multilingual support",
    "model outputs text only output modalities",
    "intended uses designed for applications",
    "usage policy restrictions prohibited uses requirements",
    "catastrophic risks risk assessment process responsible scaling policy",
    "conclusion findings thresholds determination risks results assessment",
    "external testers evaluation independent contributions external testing",
    "safeguards applied implemented deployed classifiers mitigations",
]
CUES = [
    r"\b[\w-]+\.(?:com|org|ai)\b",
    r"to contact .{1,40}support page|email us",
    r"\b(?:release date|released on|available from)\s*:?\s*\w+ \d{1,2}, \d{4}",
    r"supported languages[:*]|support(?:\*+)? (?:for|of) (?:over )?\d+\+? languages",
    r"outputs? (?:text only|generated text)|outputs?:\W*generated text",
    r"intended for|designed for|intended uses\b",
    r"details prohibited uses|usage policy and support for models",
    r"catastrophic risks? (?:relevant|thresholds)|risk assessment process (?:the|2\.1\.1 risk reports and updates to our risk assessments under)",
    r"does not cross|risks? .{0,50}remain low",
    r"external testers for|external testing the majority",
    r"safeguards we have applied|maintain blocking classifiers",
]


def rank(pages):
    # Score windows, then collapse duplicates so long pages do not occupy all five ranks.
    chunks = [
        (n, " ".join(words[k : k + 96]))
        for n, t in enumerate(pages, 1)
        for words in [t.split()]
        for k in range(0, len(words), 72)
    ]
    vec = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words="english")
    matrix = vec.fit_transform([t for _, t in chunks])
    scores = (vec.transform(QUERIES) @ matrix.T).toarray()
    terms = [set(re.findall(r"\w+", t.lower())) for _, t in chunks]
    for j, q in enumerate(QUERIES):
        words = set(q.split())
        raw = np.array([len(words & v) for v in terms])

        def top(s):
            return list(
                dict.fromkeys(
                    chunks[i][0] for i in np.argsort(-s, kind="stable") if s[i] > 0
                )
            )[:5]

        a = top(scores[j])
        b = top(raw)
        # Withhold unguided results unless an explicit cue is present. The cited dataset is separate.
        c = [
            n
            for n in a
            if re.search(CUES[j], pages[n - 1], re.IGNORECASE)
            and not re.search(r"\.{5,}", pages[n - 1])
        ]
        yield {"Keyword": b, "TF-IDF": a, "Filtered": c}


def performance(bench):
    out = []
    for method in bench[0]["retrieval"]:

        def guess(r, method=method):
            return r["retrieval"][method]

        pos = [r for r in bench if r["target"]]
        neg = [r for r in bench if not r["target"]]
        hit = sum(r["target"] in guess(r) for r in pos)
        first = sum(guess(r)[:1] == [r["target"]] for r in pos)
        out.append(
            {
                "method": method,
                "positive": len(pos),
                "negative": len(neg),
                "hit": hit,
                "first": first,
                "false": sum(bool(guess(r)) for r in neg),
                "shown": sum(bool(guess(r)) for r in bench),
            }
        )
    return out


def contrast(sources):
    examples = [
        (
            "Qwen2.5-7B-Instruct",
            25,
            "over 29 languages",
            "Count + examples",
            "A family-level statement gives a lower bound with examples.",
        ),
        (
            "Qwen3-8B",
            23,
            "100+ languages and dialects",
            "Count + dialects",
            "The unit includes dialects. A numerical growth rate would mix definitions.",
        ),
        (
            "Phi-3-mini-4k-instruct",
            50,
            "research use in English",
            "Intended context",
            "English is named in the use statement. This does not establish an exhaustive list.",
        ),
        (
            "Phi-4-mini-instruct",
            272,
            "Supported languages",
            "Named list",
            "The model details enumerate languages. A named list is easier to check against a user need.",
        ),
    ]
    results = []
    for name, n, quote, form, note in examples:
        s = next(v for v in sources if v["model"] == name)
        text = local(s).read_text(encoding="utf8").splitlines()[n - 1]
        if quote not in text:
            raise ValueError(name)
        results.append(
            {
                "model": name,
                "line": n,
                "form": form,
                "note": note,
                "anchor": quote,
                "source": s["resolved_url"] + f"#L{n}",
                "detected": bool(re.search(CUES[3], text, re.IGNORECASE)),
                "explicit": form != "Intended context",
            }
        )
    return results


def compare(records):
    # Compare consecutive cards within a family. Never treat unrelated products as a series.
    with sqlite3.connect(":memory:") as db:
        db.row_factory = sqlite3.Row
        db.execute(
            "create table observations(model, family, published, topic, grade, page)"
        )
        db.executemany(
            "insert into observations values(?,?,?,?,?,?)",
            [
                (
                    r["model"],
                    r["model"].split("-")[0],
                    r["date"],
                    r["topic"],
                    r["grade"],
                    r["page"],
                )
                for r in records
            ],
        )
        return [dict(row) for row in db.execute((DATA / "comparison.sql").read_text())]


def build():
    REPORTS.mkdir(exist_ok=True)
    manifest = sources()
    pages = extract()
    topics = read(DATA / "topics.json")
    cards = {s["model"]: s for s in manifest if s["kind"] == "card"}
    notices = {s["model"]: s for s in manifest if s["kind"] == "announcement"}
    models = sorted(cards, key=lambda m: notices[m]["date"])
    annotations = {
        (r["model"], int(r["topic"])): r for r in rows(DATA / "assessments.csv")
    }
    if len(annotations) != len(topics) * len(models):
        raise ValueError("Incomplete annotations")
    records = []
    bench = []
    models_info = []
    for m in models:
        doc = pages[m]
        x = notices[m]
        day = date.fromisoformat(x["date"])
        if f"{day:%B} {day.day}, {day.year}" not in doc[0]:
            raise ValueError("Check dates " + m)
        name = m.replace("-", " ", 1).replace("-", ".").title()
        models_info.append(
            {
                "id": m,
                "name": name,
                "date": x["date"],
                "pages": len(doc),
                "url": cards[m]["resolved_url"],
                "hash": cards[m]["sha256"],
                "notice": x["source"],
                "published": x["published"],
                "availability": x["availability"],
                "example": x["example"],
            }
        )
        for j, retrieval in enumerate(rank(doc), 1):
            a = annotations[m, j]
            n = int(a["page"])
            t = doc[n - 1]
            pos = t.index(a["anchor"])
            key = m + "_" + str(j)
            # An announcement or counterexample is intentionally not a PDF answer.
            target = n if a["role"] == "passage" else None
            bench.append(
                {
                    "id": key,
                    "topic": j,
                    "model": m,
                    "target": target,
                    "retrieval": retrieval,
                }
            )
            r = dict(
                a,
                id=key,
                name=name,
                page=n,
                topic=j,
                field=topics[j - 1]["name"],
                date=x["date"],
                source=cards[m]["resolved_url"] + f"#page={n}",
                related=x["source"] if a["role"] in ("paired", "announcement") else "",
                excerpt=t[max(0, pos - 80) : pos + len(a["anchor"]) + 110],
                cue_pages=[
                    i
                    for i, v in enumerate(doc, 1)
                    if re.search(CUES[j - 1], v, re.IGNORECASE)
                ],
                suggestions=retrieval["Filtered"],
            )
            records.append(r)
    for a in rows(DATA / "traces.csv"):
        r = next(r for r in records if r["model"] == a["model"] and r["topic"] == 10)
        n = int(a["page"])
        if a["anchor"] not in pages[r["model"]][n - 1]:
            raise ValueError(a["model"])
        r.update(trace_page=n, trace=a["conclusion"], trace_type=a["role"])
    for r in records:
        for k in ["trace_page", "trace", "trace_type"]:
            r.setdefault(k, "")
    counters = Counter(r["grade"] for r in records)
    data = {
        "models": models_info,
        "topics": topics,
        "records": records,
        "benchmark": bench,
        "metrics": performance(bench),
        "counts": counters,
        "comparisons": compare(records),
        "sources": manifest,
        "contrasts": contrast(manifest),
        "total": sum(map(len, pages.values())),
    }
    write_csv(
        REPORTS / "screening.csv",
        [{k: v for k, v in r.items() if k != "excerpt"} for r in records],
    )
    write_csv(
        REPORTS / "benchmark.csv",
        [
            dict(id=b["id"], topic=b["topic"], reference=b["target"], **b["retrieval"])
            for b in bench
        ],
    )
    write_csv(REPORTS / "comparison.csv", data["comparisons"])
    write_csv(REPORTS / "contrasts.csv", data["contrasts"])
    dump(OUT / "study.json", data)
    print(counters, data["metrics"])
    return data


if __name__ == "__main__":
    build()
