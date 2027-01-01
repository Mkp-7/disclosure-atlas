from pathlib import Path
import json
from urllib.parse import urlparse

data = json.loads(Path("data/derived/monitor.json").read_text())
print("## Public source changes")
for row in data["checks"]:
    print("-", row["model"], row["kind"], row["state"])
print("## Untracked catalog entries (may include older cards)")
for link in data["candidates"]:
    if urlparse(link).hostname in {
        "www.anthropic.com",
        "assets.claude.com",
        "assets.anthropic.com",
    }:
        print("-", link.replace("<", "").replace(">", "").replace(chr(10), ""))
