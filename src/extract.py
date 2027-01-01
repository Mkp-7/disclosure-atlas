"""Read immutable evidence and optionally collect candidate revisions."""

import csv
import difflib
import hashlib
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urljoin

import pymupdf as pdf
import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = DATA / "raw"
OUT = DATA / "derived"
REPORTS = ROOT / "reports"


def rows(path):
    with path.open(encoding="utf8", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, items):
    with path.open("w", encoding="utf8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=items[0].keys())
        w.writeheader()
        w.writerows(items)


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def dump(path, d):
    path.parent.mkdir(exist_ok=True, parents=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, indent=1), encoding="utf8")
    os.replace(tmp, path)


def digest(b):
    return hashlib.sha256(b).hexdigest()


def clean(s):
    return " ".join(s.replace("\u200b", " ").split())


def get(url):
    r = requests.get(url, timeout=(10, 75))
    r.raise_for_status()
    return r.content


def sources():
    return [dict(r, kind="card") for r in rows(DATA / "sources.csv")] + read(
        DATA / "companion.json"
    )


def local(r):
    return RAW / (
        r["model"]
        + {"card": ".pdf", "announcement": ".txt", "contrast": ".md"}[r["kind"]]
    )


def parse_web(b):
    doc = BeautifulSoup(b.decode(), "html.parser")
    return (doc.find("main") or doc).get_text(" ", strip=True)


def pages_of(b):
    with pdf.open(stream=b, filetype="pdf") as doc:
        out = []
        for p in doc:
            text = clean(p.get_text())
            if not text and p.get_images():
                try:
                    text = clean(
                        p.get_text(
                            textpage=p.get_textpage_ocr(language="eng", full=True)
                        )
                    )
                except RuntimeError as exc:
                    raise RuntimeError(
                        f"Scanned page {p.number + 1}: install Tesseract and set TESSDATA_PREFIX"
                    ) from exc
            out.append(text)
        return out


def extract():
    RAW.mkdir(exist_ok=True, parents=True)
    OUT.mkdir(exist_ok=True, parents=True)

    def one(r):
        path = local(r)
        if path.exists():
            b = path.read_bytes()
        elif r["kind"] == "announcement":
            # Short captured observations remain reproducible even when the live page changes.
            return None
        else:
            b = get(r["resolved_url"])
        if digest(b) != r.get("text_hash", r["sha256"]):
            raise ValueError("Fingerprint mismatch: " + path.name)
        if not path.exists():
            path.write_bytes(b)
        if r["kind"] == "announcement":
            t = b.decode()
            for k in ["availability", "example", "published"]:
                if r[k] not in t:
                    raise ValueError(r["model"] + " " + k)
        return b

    records = sources()
    with ThreadPoolExecutor(4) as pool:
        content = list(pool.map(one, records))
    pages = {
        r["model"]: pages_of(b) for r, b in zip(records, content) if r["kind"] == "card"
    }
    dump(OUT / "pages.json", pages)
    return pages


def monitor():
    """Only administrator-defined public sources are read. Stage changes, never overwrite the baseline."""
    folder = OUT / "updates"
    folder.mkdir(parents=True, exist_ok=True)
    registry = sources()

    def check(r):
        row = {k: r[k] for k in ["kind", "model", "source"]}
        try:
            b = get(r["source"])
            if r["kind"] == "announcement":
                b = parse_web(b).encode()
            h = digest(b)
            row.update(sha256=h, baseline=r.get("text_hash", r["sha256"]))
            row["state"] = "Unchanged" if h == row["baseline"] else "Review revision"
            if row["state"] != "Unchanged":
                path = local(r)
                (folder / (h + path.suffix)).write_bytes(b)
                if path.exists():

                    def lines(blob):
                        if r["kind"] == "card":
                            return pages_of(blob)
                        return re.split(r"(?<=[.!?])\s+|\n", blob.decode())

                    a, c = lines(path.read_bytes()), lines(b)
                    delta = list(
                        difflib.unified_diff(
                            a,
                            c,
                            n=0,
                            fromfile="baseline",
                            tofile="candidate",
                            lineterm="",
                        )
                    )
                    (folder / (h + ".diff")).write_text(
                        "\n".join(delta), encoding="utf8"
                    )
                    row["changed_units"] = sum(l.startswith("+") for l in delta[2:])
        except (OSError, ValueError, RuntimeError) as e:
            row.update(state="Unavailable", error=str(e)[:150])
        return row

    with ThreadPoolExecutor(4) as pool:
        checks = list(pool.map(check, registry))
    index = "https://www.anthropic.com/system-cards"
    try:
        links = {
            urljoin(index, a["href"])
            .replace("http://", "https://")
            .replace("https://anthropic.com", "https://www.anthropic.com")
            for a in BeautifulSoup(get(index), "html.parser").select("a[href]")
            if re.search(r"-system-card/?$|\.pdf$", a["href"])
        }
        candidates = sorted(links - {s["source"] for s in registry})
    except (OSError, ValueError, RuntimeError) as e:
        checks.append({"model": "Catalog", "state": "Unavailable", "error": str(e)})
        candidates = []
    snapshot = {
        "checked": datetime.now(UTC).isoformat(),
        "candidates": candidates,
        "checks": checks,
    }
    dump(OUT / "monitor.json", snapshot)
    print(len(candidates), "untracked catalog entries")
    return snapshot
