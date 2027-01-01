"""Dependency-free smoke test for the public release."""

import csv
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
s = (root / "docs/index.html").read_text(encoding="utf8")
d = json.loads(s.split("window.snapshot=", 1)[1].split(";</script>", 1)[0])
assert all("excerpt" not in r and "reviewer" not in r for r in d["records"])
assert "monitor" not in d and "events" not in d
assert len(d["records"]) == len(d["models"]) * len(d["topics"]) == 66
assert len(d["benchmark"]) == len(d["records"])
assert len(d["sources"]) == 16
assert len(
    list(csv.DictReader((root / "reports/screening.csv").open(encoding="utf8")))
) == len(d["records"])
for item in [
    "analysis.pdf",
    "memo.pdf",
    "technical.pdf",
    "benchmark.csv",
    "walkthrough.mp4",
]:
    assert (root / "reports" / item).stat().st_size > 500
for path in subprocess.check_output(["git", "ls-files"], text=True).splitlines():
    assert not path.startswith(("data/derived/", "work/", "data/raw/", ".venv/"))
    assert ".sqlite" not in path and ".env" not in path
print("Public snapshot passes consistency and exclusion checks.")

# Reject a checked-in snapshot that diverges from the shared interface or annotations.
for asset in (
    "ui.js",
    "style.css",
    "studio.js",
    "studio.css",
    "rank.js",
    "research.js",
    "results.js",
    "engines.js",
):
    assert (root / "web" / asset).read_text(encoding="utf8") in s
with (root / "data/assessments.csv").open(encoding="utf8") as f:
    ref = {(r["model"], int(r["topic"])): r for r in csv.DictReader(f)}
for r in d["records"]:
    original = ref[r["model"], r["topic"]]
    for field in ("grade", "page", "anchor", "reason", "role"):
        assert str(r[field]) == original[field], (r["id"], field)

for asset in ["pdf.js", "worker.js", "LICENSE"]:
    assert (root / "docs/vendor/pdfjs" / asset).is_file()

extra = json.loads(
    (root / "web/results.js")
    .read_text(encoding="utf8")
    .removeprefix("const Results=")
    .strip()
    .removesuffix(";")
)
assert extra["bench"] == json.loads((root / "data/browser.json").read_text())
assert len(extra["cards"]) == 14
for c, ref in zip(
    extra["cards"], json.loads((root / "data/transfer.json").read_text())
):
    assert len(c.pop("ranks")) == len(c["labels"]) == 11
    assert len(c.pop("context")) == 11
    assert c == ref

import sqlite3

with sqlite3.connect(":memory:") as db:
    aggregates = db.execute(
        (root / "data/retrieval.sql").read_text(encoding="utf-8-sig"),
        {"snapshot": json.dumps(extra["bench"])},
    ).fetchall()
    overall = next(row for row in aggregates if row[0] == "overall")
    assert overall[2:5] == (47, 45, 47) and overall[6:8] == (19, 0)
    print("Browser page MRR", overall[5])
