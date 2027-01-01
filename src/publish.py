"""Generate a linked evidence brief, full study, technical note and public demo."""

from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen.canvas import Canvas

from extract import REPORTS
from sitebuild import build_site

NAVY = "#122949"
BLUE = "#254CC1"
INK = "#263E59"
TEAL = "#077661"
GOLD = "#97550C"


def pdf(data, kind):
    records = data["records"]
    models = data["models"]
    topics = data["topics"]
    groups = {
        i: [r for r in records if r["topic"] == i] for i in range(1, len(topics) + 1)
    }
    grades = ["Direct", "Partial", "Open"]
    colors = [TEAL, GOLD, BLUE]

    def n(t, g):
        return sum(r["grade"] == g for r in groups[t])

    def model(m):
        return next(x for x in models if x["id"] == m)

    def ref(m, j):
        return next(r for r in groups[j] if r["model"] == m)

    names = {
        "analysis": "Research study",
        "memo": "Executive memo",
        "technical": "Technical review",
    }
    c = Canvas(str(REPORTS / (kind + ".pdf")), pagesize=(612, 792), invariant=True)
    c.setAuthor("Disclosure Atlas")
    c.setTitle("Disclosure Atlas | " + names[kind])

    def txt(x, y, s, size=11, color=INK, bold=False, url=None):
        font = "Helvetica-Bold" if bold else "Helvetica"
        s = str(s)
        width = c.stringWidth(s, font, size)
        if x + width > 574 or y < 20:
            raise ValueError((x, y, s))
        c.setFont(font, size)
        c.setFillColor(color)
        c.drawString(x, y, s)
        if url:
            c.linkURL(url, (x, y - 3, x + width, y + size))

    def start(topic, title):
        nonlocal y
        c.setFillColor(NAVY)
        c.rect(0, 727, 612, 65, fill=1, stroke=0)
        txt(44, 752, "DISCLOSURE   /   ATLAS", 12, "white", True)
        txt(428, 752, names[kind].upper(), 10, "#BAE6E1", True)
        txt(44, 694, topic.upper(), 10, TEAL, True)
        txt(44, 657, title, 24, NAVY, True)
        c.bookmarkPage("p" + str(c.getPageNumber()))
        c.addOutlineEntry(title, "p" + str(c.getPageNumber()))
        txt(
            44,
            31,
            "Historical baseline    /    AI-assisted evidence review    /    Source links in blue",
            9,
        )
        txt(538, 31, f"{c.getPageNumber():02}", 10, TEAL, True)
        y = 621

    def para(s, size=11):
        nonlocal y
        for l in simpleSplit(s, "Helvetica", size, 517):
            txt(44, y, l, size)
            y -= size + 5
        y -= 12

    def head(s):
        nonlocal y
        txt(44, y, s, 14, TEAL, True)
        y -= 23

    def end():
        if y < 38:
            raise ValueError((kind, c.getPageNumber(), y))
        c.showPage()

    def cells(vals, xs=(44, 230, 318, 404, 485), header=False, urls=None):
        nonlocal y
        if header:
            c.setFillColor("#ECF1F8")
            c.rect(40, y - 7, 530, 23, fill=1, stroke=0)
        for j, (x, s) in enumerate(zip(xs, vals)):
            u = urls[j] if urls else None
            txt(x, y, s, 9.4, BLUE if u else NAVY, header or bool(u), u)
        y -= 26

    y = 0
    count = len(models)
    total = len(records)
    summary = ", ".join(str(data["counts"].get(g, 0)) + " " + g.lower() for g in grades)
    if kind != "technical":
        start("Decision brief   /   public evidence", "What can a reader verify?")
        para(
            f"Across {count} system cards and {data['total']:,} pages, output formats are easier to establish than supported languages. Ask first for a dated, product-specific language list and a record of which build each outside evaluator tested.",
            12,
        )
        head("Evidence strength")
        para(
            f"The {total} assessments break down into {summary}. Each grade applies to one narrow question. An explicit statement can still be inaccurate."
        )
        x = 44
        for g, col in zip(grades, colors):
            w = data["counts"].get(g, 0) * 520 / total
            c.setFillColor(col)
            c.rect(x, y, w, 12, fill=1, stroke=0)
            x += w
        y -= 22
        for i, g in enumerate(grades):
            txt(
                44 + 170 * i,
                y,
                g + "   " + str(data["counts"].get(g, 0)),
                10,
                colors[i],
                True,
            )
        y -= 38
        head("What changes the interpretation")
        para(
            f"{n(4, 'Open')} cards describe multilingual tests without establishing user-facing language support in the cited passages. By contrast, {n(5, 'Direct')} explicitly describe text-only output. For a user choosing a language for an important task, a benchmark is a poor substitute for an explicit commitment."
        )
        para(
            f"{sum(bool(r['related']) for r in groups[3])} availability notices match the cover dates. That corroborates public availability by the stated date. The first production release could have happened earlier, on a narrower channel."
        )
        head("Decision boundary")
        para(
            "Use the register to prioritize document requests. The historical sample predates January 2027. No finding here establishes a legal obligation, violation, or the safety of a model. The grading has not been independently replicated."
        )
        end()
        start(
            "Action plan   /   evidence requests",
            "Three requests that resolve ambiguity",
        )
        for title, text in [
            (
                "01   Product and language coverage",
                "Obtain a versioned list by locale, interface and support tier. Ask whether text generation, translation and customer assistance have the same language coverage. Compare this with public claims as they appeared at launch.",
            ),
            (
                "02   Release chronology",
                "Obtain model IDs, initial access dates by channel and a change log. Record which announcement corresponds to general access, a preview or an update. Keep the publication date, training cutoff and deployment time in separate fields.",
            ),
            (
                "03   Outside evaluation scope",
                "Request the evaluator mandate, test dates, checkpoint IDs, deployment configuration and a reconciliation of material changes. Benchmark authorship alone does not establish who ran a test.",
            ),
        ]:
            head(title)
            para(text)
        head("Source map  /  physical PDF pages")
        cells(
            ["Card", "Languages", "Output", "External role", "Availability"],
            (44, 171, 266, 348, 457),
            True,
        )
        for m in models:
            rr = [ref(m["id"], j) for j in [4, 5, 10]]
            pp = [rr[0]["page"], rr[1]["page"], rr[2]["trace_page"]]
            cells(
                [m["name"]] + ["p. " + str(p) for p in pp] + [m["date"]],
                (44, 171, 266, 348, 457),
                urls=[m["url"]]
                + [m["url"] + "#page=" + str(p) for p in pp]
                + [m["notice"]],
            )
        para(
            "Read the cited page in context. The date links open companion announcements. The full register records the assessment rationale and the primary source.",
            10,
        )
        end()
    if kind == "analysis":
        start("01   /   design", "What the study measures")
        head("Question and sample")
        para(
            f"What can a reader substantiate from a system card, and what needs a second document? We selected {count} public cards from one publisher, paired each with an availability notice and checked language wording in {len(data['contrasts'])} additional cards from two other publishers. This convenience sample cannot estimate industry prevalence."
        )
        head("Evidence standard")
        para(
            "Direct means the passage explicitly supports the narrow proposition. Partial covers a reference, example or inference that needs clarification. Open records a question left unresolved by the evidence selected. An open case links to a potentially misleading passage so that another reader can challenge the judgment."
        )
        head("Legal scope")
        para(
            "The framework distinguishes new or substantially modified deployments and a separate large-developer tier. Applicability requires evidence of more than 10^26 training operations, including covered subsequent modifications. The additional tier considers prior-year aggregate gross revenue with affiliates above $500 million. Neither gate is established in this sample."
        )
        para(
            "Dates on the artifacts predate the January 2027 effective date. Verify the relevant deployment, any later modification, linked disclosures and permitted redactions independently. Section 1421(5) also addresses explanation and retention for redacted information."
        )
        head("Reading that shaped the rubric")
        para(
            "Mitchell and colleagues describe documenting intended uses and evaluation conditions. Separating those concepts prevents performance on a benchmark from becoming an assumed promise of support."
        )
        for name, url in [
            (
                "Mitchell et al.  /  Model Cards for Model Reporting",
                "https://arxiv.org/abs/1810.03993",
            ),
            (
                "GBS 1420  /  Definitions and effective date",
                "https://www.nysenate.gov/legislation/laws/GBS/1420",
            ),
            (
                "GBS 1421  /  Transparency requirements",
                "https://www.nysenate.gov/legislation/laws/GBS/1421",
            ),
        ]:
            txt(44, y, name, 10, BLUE, True, url)
            y -= 18
        end()
        start("02   /   comparison", "Test languages and supported languages")
        para(
            "A person selecting a product needs to know which languages are supported in the release they can access. A test in several languages answers a different question. The four comparison passages below illustrate how much specificity can vary."
        )
        for x in data["contrasts"]:
            head(x["form"])
            txt(
                44,
                y,
                x["model"] + "     /     line " + str(x["line"]),
                10,
                BLUE,
                True,
                x["source"],
            )
            y -= 20
            para(x["note"])
        head("Why this matters")
        para(
            "A declared list can be compared with a particular language need. A count without a list gives a reader little help. Neither establishes reliable performance in a specific dialect or domain. Ask for the exact release, interface, language list and test conditions together."
        )
        end()
        start("03   /   attribution", "Who performed the evaluation?")
        para(
            "The introductory statements acknowledge external participation. The second passages below show why it matters to identify the specific role. These examples describe selected tests and cannot characterize all work performed by a third party."
        )
        for r in groups[10]:
            txt(44, y, r["name"] + "    /    " + r["trace_type"], 12, TEAL, True)
            txt(
                410,
                y,
                "See page " + str(r["trace_page"]),
                10,
                BLUE,
                True,
                model(r["model"])["url"] + "#page=" + str(r["trace_page"]),
            )
            y -= 19
            para(r["trace"], 10.5)
        head("What would settle the question?")
        para(
            "Obtain a table tying the evaluator, tested build, task and configuration to the deployed build. Ask separately who designed, administered, scored and interpreted each evaluation.",
            10,
        )
        end()
        start("04   /   time series", "What changed between releases?")
        changes = [r for r in data["comparisons"] if r["grade"] != r["prior_grade"]]
        para(
            f"Pairing each card with its nearest earlier family release gives {len(data['comparisons'])} topic comparisons. The grade changes in {len(changes)}. This conservative rule detects changes in our ability to substantiate a fact. It does not measure changes in model quality."
        )
        for change in changes:
            for m in [change["previous"], change["model"]]:
                r = ref(m, change["topic"])
                head(r["name"] + "    /    " + r["grade"])
                para(r["reason"])
                txt(
                    44,
                    y,
                    r["field"] + "    /    page " + str(r["page"]),
                    10,
                    BLUE,
                    True,
                    r["source"],
                )
                y -= 34
        head("Alternative explanation")
        para(
            "A reference can move between the card, policy site and support center. In particular, guidance on a product limitation and instructions for getting in touch serve different purposes. A wording change cannot prove that the actual contact service changed."
        )
        head("Design implication")
        para(
            "Maintain a release-specific source map. Store a date for each record and a digest for each input. When a document changes, preserve both versions and review the changed statements before carrying a grade forward."
        )
        end()
    if kind != "memo":
        start(
            "Evaluation   /   development data", "How often does search find the page?"
        )
        a = data["metrics"][-1]
        para(
            f"The {a['positive']} positive cases have a single chosen PDF page. The other {a['negative']} require a second document, rely on a notice, or remain unresolved. For those cases we prefer withholding a PDF suggestion. The target is a retrieval decision, not a judgment of compliance."
        )
        cells(["Approach", "First", "Top five", "Unwanted", "Returned"], header=True)
        for x in data["metrics"]:
            cells([x["method"], x["first"], x["hit"], x["false"], x["shown"]])
        para(
            "First and Top five count matches to a reference page. Unwanted counts returned lists on cases marked for abstention. Returned counts every nonempty list.",
            10,
        )
        head("What went wrong")
        misses = [
            r
            for r in data["benchmark"]
            if r["target"] and r["retrieval"]["Filtered"][:1] != [r["target"]]
        ]
        para(
            f"The filtered method missed first place on {len(misses)} positive cases. These errors include alternative relevant pages. An empty suggestion can also mean the cues were too narrow."
        )
        for v in misses:
            r = ref(v["model"], v["topic"])
            txt(44, y, r["name"] + "  /  " + r["field"], 10)
            txt(
                369,
                y,
                "Target "
                + str(r["page"])
                + "    First "
                + str((v["retrieval"]["Filtered"] or ["withheld"])[0]),
                10,
                BLUE,
                True,
                r["source"],
            )
            y -= 19
        y -= 12
        head("Limits")
        para(
            "The rules and labels were developed on the same documents. This creates optimistic bias. A single target also penalizes valid alternatives. Freeze the rules before recruiting independent reviewers for a new, multi-publisher sample."
        )
        end()
    if kind == "analysis":
        for m in models:
            start(
                "Evidence register    /    " + m["date"],
                m["name"] + "   /   " + str(m["pages"]) + " pages",
            )
            txt(44, y, "Open the system card", 10, BLUE, True, m["url"])
            txt(245, y, "Open the dated announcement", 10, BLUE, True, m["notice"])
            y -= 27
            for r in [v for v in records if v["model"] == m["id"]]:
                txt(44, y, r["field"], 10, NAVY, True)
                txt(349, y, r["grade"], 10, colors[grades.index(r["grade"])], True)
                txt(
                    423,
                    y,
                    "Announcement"
                    if r["role"] == "announcement"
                    else "Page " + str(r["page"]),
                    9,
                    BLUE,
                    True,
                    r["related"] if r["role"] == "announcement" else r["source"],
                )
                y -= 14
                for l in simpleSplit(r["reason"], "Helvetica", 9.6, 515):
                    txt(44, y, l, 9.6)
                    y -= 12
                y -= 11
            end()
    if kind == "technical":
        start("Methods   /   reproducible pipeline", "From a document to a citation")
        head("01   Acquisition")
        para(
            "The registry pairs public source URLs with SHA-256 digests. A changed PDF or Markdown document fails the build. Availability observations retain the date, short excerpt and original response fingerprint. The monitor compares normalized announcement text to avoid confusing markup edits with changed wording."
        )
        head("02   Retrieval")
        para(
            "Each window covers up to 96 words and advances by 72. Overlap preserves context around boundaries. Ranking uses unique keyword matches or unigram and bigram TF-IDF with sublinear term frequency. Page aggregation keeps only the best window per page. The filtered version checks topic-specific patterns on the first five distinct pages."
        )
        head("03   Evidence and traceability")
        para(
            "A separate annotation file records page, anchor, scope, grade and rationale. Build checks enforce text matches at the physical page. Secondary references document each outside-testing case. A SQL window function compares the prior grade within each family and topic."
        )
        head("04   Negative examples")
        para(
            "Release dates require a second source, and a language benchmark is a poor proxy for a support list. The evaluation treats either case as unsuitable for a single PDF suggestion. A publisher statement is evidence of what was claimed, not of whether actual behavior matches."
        )
        head("05   Release controls")
        para(
            "The static export excludes page windows, reviewer notes and uploads. The local journal appends versioned records and supports withdrawals. This local log is editable at the filesystem level. It is unsuitable as a tamper-proof evidence store."
        )
        end()
        start("Pilot   /   retrospective", "What to test with independent readers")
        head("Why the search method changed")
        para(
            "An early test used two familiar headings. Keyword retrieval did nearly as well as the more complex approaches. Latent semantic ranking did not improve the first-place result over TF-IDF on those targets. The current pipeline removes that additional component and reports failures across the entire register."
        )
        head("Test a claim rather than a visual preference")
        para(
            "The primary outcome should be a correct, defensible citation. A faster session that produces an incorrect citation is a failure. Randomize comparable tasks between manual and assisted conditions. Balance assignments by reviewer, family and topic. Do not show the same person the same case twice."
        )
        head("Inspect disagreement")
        para(
            "Have two reviewers grade independently before seeing each other’s notes. Compare their grade and page choices. Adjudicate differences with a third reader and record reasons. Report paired agreement with sample size, task difficulty, skipped tasks and timing distributions."
        )
        head("Decision rule")
        para(
            "Expand use only if readers maintain citation quality and reduce time on comparable tasks. If a cue repeatedly misses important passages, revise the rule and retest on a new sample. No observed human time saving or independent agreement is claimed here."
        )
        head("Rebuild")
        para(
            "Run python run.py --build to verify inputs and generate the outputs. Run python -m unittest discover -s tests for regression checks. The study snapshot and local review journal have separate lifecycles."
        )
        end()
    c.save()


def publish(data):
    for kind in ["memo", "analysis", "technical"]:
        pdf(data, kind)
    build_site(data)
