"""Build interactive public HTML from the study only. No SQLite, drafts or PDF content."""

import copy
import json

from extract import OUT, REPORTS, ROOT, read


def public_html(data):
    public = copy.deepcopy(data)
    for r in public["records"]:
        r.pop("excerpt", None)
    public.pop("monitor", None)
    snapshot = json.dumps(public, separators=(",", ":")).replace("<", "\\u003c")

    def asset(n):
        return (ROOT / "web" / n).read_text(encoding="utf8")

    text = asset("index.html").replace(
        '<link rel="stylesheet" href="/assets/style.css" />',
        "<style>" + asset("style.css") + "</style>",
    )
    text = text.replace(
        '<script src="/assets/ui.js"></script>',
        "<script>window.snapshot="
        + snapshot
        + ";</script><script>"
        + asset("ui.js")
        + "</script>",
    )
    if "window.snapshot=" not in text or 'src="/assets' in text:
        raise RuntimeError("Template changed")
    return text.replace(
        "</head>", "<style>" + asset("studio.css") + "</style></head>"
    ).replace(
        "<script>window.snapshot=",
        "<script>"
        + "\n".join(
            asset(name)
            for name in (
                "rank.js",
                "results.js",
                "engines.js",
                "research.js",
                "studio.js",
            )
        )
        + "</script><script>window.snapshot=",
    )


def build_site(data):
    text = public_html(data)
    for path in [ROOT / "docs/index.html", REPORTS / "demo.html"]:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf8", newline="\n")


if __name__ == "__main__":
    build_site(read(OUT / "study.json"))
