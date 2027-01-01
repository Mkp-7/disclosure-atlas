"""Loopback research workspace. Immutable study, append-only local review journal."""

import csv
import io
import re
import sqlite3
import statistics
from contextlib import contextmanager
from datetime import UTC, datetime

import pymupdf as pdf
from flask import Flask, abort, request, send_file

from extract import DATA, OUT, RAW, REPORTS, ROOT, clean, digest, pages_of, read

app = Flask(__name__, static_folder=str(ROOT / "web"), static_url_path="/assets")
app.config.update(
    MAX_CONTENT_LENGTH=32 * 1024 * 1024, TRUSTED_HOSTS=["127.0.0.1", "localhost"]
)
DB = DATA / "reviews.sqlite"
study = read(OUT / "study.json")
pages = read(OUT / "pages.json")
lookup = {r["id"]: r for r in study["records"]}
models = {r["id"]: r for r in study["models"]}
version = digest((OUT / "study.json").read_bytes())[:16]


@contextmanager
def db():
    c = sqlite3.connect(DB, timeout=8)
    try:
        c.row_factory = sqlite3.Row
        c.execute(
            """CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, version TEXT, item TEXT, reviewer TEXT, grade TEXT, page INTEGER, note TEXT, created TEXT, mode TEXT, seconds REAL)"""
        )
        with c:
            yield c
    finally:
        c.close()


@app.before_request
def local_only():
    if request.method == "POST" and (
        request.headers.get("X-Atlas") != "local"
        or request.headers.get("Sec-Fetch-Site") == "cross-site"
    ):
        abort(403)


@app.after_request
def headers(r):
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["Cache-Control"] = "no-store"
    r.headers["X-Frame-Options"] = "SAMEORIGIN"
    return r


@app.get("/")
def index():
    return send_file(ROOT / "web/index.html")


@app.get("/api")
def api():
    return {
        **study,
        "version": version,
        "monitor": read(OUT / "monitor.json")
        if (OUT / "monitor.json").exists()
        else None,
    }


@app.get("/pdf/<m>")
def document(m):
    if m not in models:
        abort(404)
    return send_file(RAW / (m + ".pdf"))


@app.get("/image/<m>/<int:n>")
def image(m, n):
    if m not in models or not 1 <= n <= len(pages[m]):
        abort(404)
    with pdf.open(RAW / (m + ".pdf")) as doc:
        p = doc[n - 1]
        k = request.args.get("key", "")
        if k in lookup and lookup[k]["model"] == m and lookup[k]["page"] == n:
            for box in p.search_for(lookup[k]["anchor"]):
                p.add_highlight_annot(box)
        pix = p.get_pixmap(matrix=pdf.Matrix(1.6, 1.6))
    return send_file(io.BytesIO(pix.tobytes("png")), mimetype="image/png")


@app.get("/search/<m>")
def search(m):
    q = clean(request.args.get("q", "")).lower()
    if m not in pages or not 1 <= len(q) <= 150:
        abort(400)
    return [
        {"page": n, "text": t[max(0, pos - 65) : pos + len(q) + 110]}
        for n, t in enumerate(pages[m], 1)
        if (pos := t.lower().find(q)) >= 0
    ]


def history(all_versions=False):
    with db() as c:
        return [
            dict(r)
            for r in c.execute(
                "select * from events where version=? or ? order by seq desc",
                (version, all_versions),
            )
        ]


@app.post("/save/<key>")
def save(key):
    if key not in lookup:
        abort(404)
    x = request.get_json()
    if not isinstance(x, dict):
        abort(400)
    user = x.get("reviewer")
    grade = x.get("grade")
    p = x.get("page")
    mode = x.get("mode", "Review")
    sec = x.get("seconds")
    note = x.get("note")
    if (
        not isinstance(user, str)
        or not re.fullmatch(r"[\w .-]{1,40}", user)
        or not user.strip()
    ):
        abort(400)
    if (
        grade not in ("Direct", "Partial", "Open", "Withdrawn")
        or not isinstance(note, str)
        or not 3 <= len(note.strip()) <= 3000
    ):
        abort(400)
    if p is not None and (
        type(p) != int or not 1 <= p <= len(pages[lookup[key]["model"]])
    ):
        abort(400)
    if grade in ("Direct", "Partial") and not p:
        abort(400)
    if mode not in ("Review", "Manual", "Assisted") or (
        mode != "Review" and (type(sec) not in (int, float) or not 0 < sec <= 86400)
    ):
        abort(400)
    with db() as c:
        c.execute(
            "insert into events(version,item,reviewer,grade,page,note,created,mode,seconds) values(?,?,?,?,?,?,?,?,?)",
            (
                version,
                key,
                user.strip(),
                grade,
                p,
                note.strip(),
                datetime.now(UTC).isoformat(timespec="seconds"),
                mode,
                sec if mode != "Review" else None,
            ),
        )
    if request.headers.get("X-Trial") == "1":
        return {"saved": True}
    return journal()


@app.get("/journal")
def journal():
    events = history()
    latest = {}
    pairs = {}
    for e in events:
        latest.setdefault((e["item"], e["reviewer"]), e)
    for (item, reviewer), e in latest.items():
        if e["grade"] != "Withdrawn":
            pairs.setdefault(item, []).append(e["grade"])
    votes = [
        (a, b) for v in pairs.values() for i, a in enumerate(v) for b in v[i + 1 :]
    ]
    durations = {
        m: [
            e["seconds"] for e in events if e["mode"] == m and e["grade"] != "Withdrawn"
        ]
        for m in ("Manual", "Assisted")
    }
    return {
        "events": events,
        "agreements": sum(a == b for a, b in votes),
        "pairs": len(votes),
        "reviewed": len(pairs),
        "timing": {
            m: {"n": len(t), "median": round(statistics.median(t), 1) if t else None}
            for m, t in durations.items()
        },
    }


@app.get("/journal.csv")
def export():
    f = io.StringIO(newline="")
    w = csv.writer(f)
    w.writerow(
        [
            "seq",
            "version",
            "item",
            "reviewer",
            "grade",
            "page",
            "note",
            "created",
            "mode",
            "seconds",
        ]
    )
    for row in history(True):
        w.writerow(
            [
                "'" + s
                if isinstance(s, str) and s.lstrip().startswith(("=", "+", "-", "@"))
                else s
                for s in row.values()
            ]
        )
    return (
        f.getvalue(),
        200,
        {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": "attachment; filename=journal.csv",
        },
    )


@app.post("/stage/<m>")
def stage(m):
    # A candidate cannot change published results. Store only normalized text and its digest.
    if m not in models:
        abort(404)
    b = request.get_data()
    if not b.startswith(b"%PDF"):
        abort(400)
    try:
        other = pages_of(b)
    except (ValueError, RuntimeError, pdf.FileDataError):
        return {
            "error": "Cannot read PDF. For image scans install Tesseract and configure TESSDATA_PREFIX."
        }, 422
    h = digest(b)
    base = pages[m]
    seen = set(base)
    new = set(other)
    result = {
        "sha256": h,
        "model": m,
        "base": models[m]["hash"],
        "pages": len(other),
        "added": [i for i, t in enumerate(other, 1) if t not in seen],
        "removed": [i for i, t in enumerate(base, 1) if t not in new],
    }
    from extract import dump

    dump(OUT / "staged" / (h + ".json"), dict(result, text=other))
    return result


@app.get("/reports/<name>")
def report(name):
    if name not in {
        "analysis.pdf",
        "memo.pdf",
        "technical.pdf",
        "benchmark.csv",
        "comparison.csv",
        "screening.csv",
        "contrasts.csv",
        "demo.html",
        "walkthrough.mp4",
        "pilot.md",
    }:
        abort(404)
    return send_file(REPORTS / name, as_attachment=name.endswith((".csv", ".html")))


@app.get("/pilot")
def pilot():
    return send_file(ROOT / "web/pilot.html")


@app.get("/trials")
def trial_task():
    if "number" not in request.args:
        return {"size": len(lookup)}
    number = request.args.get("number", type=int)
    seq = request.args.get("sequence")
    if number is None or not 1 <= number <= len(lookup) or seq not in ["A", "B"]:
        abort(400)
    r = study["records"][number - 1]
    m = models[r["model"]]
    assisted = (number % 2 == 1) == (seq == "B")
    return {
        "id": r["id"],
        "model": r["model"],
        "name": r["name"],
        "field": r["field"],
        "notice": m["notice"],
        "max": m["pages"],
        "mode": "Assisted" if assisted else "Manual",
        "pages": r["suggestions"] if assisted else [],
    }
