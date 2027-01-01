import os
import sys
import threading
from pathlib import Path

sys.path.insert(0, "src")
import logging
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright
from werkzeug.serving import make_server

import app

logging.getLogger("werkzeug").setLevel(logging.ERROR)
with TemporaryDirectory() as td, sync_playwright() as p:
    app.DB = Path(td) / "test.sqlite"
    server = make_server("127.0.0.1", 0, app.app, threaded=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:" + str(server.server_port)
    b = p.chromium.launch(
        channel=os.getenv("ATLAS_BROWSER", "msedge" if os.name == "nt" else "chromium")
    )
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(4000)
    page.on("pageerror", lambda e: print("error", e))
    page.goto(url + "/#evidence/opus-5_10")
    page.wait_for_function("document.getElementById('preview')?.naturalWidth>0")
    page.locator("#phrase").fill("external testing")
    page.locator("#phrase").press("Enter")
    page.wait_for_selector("#results button")
    page.get_by_text("Cite", exact=True).click()
    page.locator("[name=reviewer]").fill("Review One")
    page.locator("[name=grade]").select_option("Partial")
    page.locator("[name=note]").fill("Check agreement and build version")
    page.reload()
    page.wait_for_selector("#review")
    assert page.locator("[name=reviewer]").input_value() == "Review One"
    page.get_by_text("Save decision", exact=True).click()
    page.wait_for_selector("#toast")
    assert len(app.history()) == 1
    page.goto(url + "/pilot")
    page.locator("#alias").fill("Reader B")
    page.locator("#sequence").select_option("B")
    page.locator("#index").fill("43")
    page.get_by_text("Start task", exact=True).click()
    page.locator("#decision").select_option("Open")
    page.locator("#reason").fill("A second citation is missing.")
    page.get_by_text("Submit and end timer").click()
    page.get_by_text("Trial saved.", exact=False).wait_for()
    assert len(app.history()) == 2
    for site in [url, Path("docs/index.html").resolve().as_uri()]:
        page = b.new_page()
        page.goto(site)
        page.wait_for_selector("h1")
        page.add_script_tag(path="work/node_modules/axe-core/axe.min.js")
        for width in [1366, 390]:
            page.set_viewport_size({"width": width, "height": 824})
            for tab in [
                "overview",
                "findings",
                "matrix",
                "compare",
                "evidence",
                "sources",
                "evaluation",
                "methodology",
                "reports",
            ]:
                page.evaluate("s=>location.hash=s", tab)
                page.wait_for_function(
                    "t=>document.title.toLowerCase().startsWith(t)", arg=tab
                )
                r = page.evaluate(
                    """async()=> (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(x=>[x.id,x.nodes[0].target[0]])"""
                )
                assert not r, (width, tab, r)
                assert not page.evaluate(
                    "document.documentElement.scrollWidth>innerWidth"
                ), (width, tab)
        page.close()
    b.close()
    server.shutdown()
print("Passed the review flow, blind trial and 36 browser checks.")
