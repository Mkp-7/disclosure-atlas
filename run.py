import argparse
import sys
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))


def main():
    from extract import OUT, digest, local, monitor, read, sources

    parser = argparse.ArgumentParser(description="Disclosure Atlas")
    for opt in ["build", "monitor", "quiet", "reports"]:
        parser.add_argument("--" + opt, action="store_true")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if args.monitor:
        monitor()
        if not args.build:
            return
    if args.build or not (OUT / "study.json").exists():
        from build import build

        build()
        args.reports = True
    if args.reports:
        from publish import publish

        publish(read(OUT / "study.json"))
        if args.build or "--reports" in sys.argv:
            return
    for r in sources():
        if r["kind"] == "card" and digest(local(r).read_bytes()) != r["sha256"]:
            raise RuntimeError("PDF changed. Check source manifest.")
    from werkzeug.serving import make_server

    from app import app

    server = make_server("127.0.0.1", args.port, app, threaded=True)
    url = f"http://127.0.0.1:{args.port}"
    print(url, flush=True)
    if not args.quiet:
        webbrowser.open(url)
    server.serve_forever()


if __name__ == "__main__":
    main()
