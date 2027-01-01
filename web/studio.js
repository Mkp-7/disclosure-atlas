// Static workspace. Only pinned study sources and bundled PDF.js assets are fetched.
const Studio = (() => {
  "use strict";
  let lib,
    db,
    file = null,
    run = 0,
    paint = 0,
    current = 1,
    zoom = 1,
    tab = 1,
    query = "",
    events = [],
    memory = [],
    drafts = {},
    identity = "",
    blind = false,
    started = 0,
    historyView = false;
  const fmt = "disclosure-atlas-v1";
  const verbs = ["Direct", "Partial", "Open", "Withdrawn"];
  const prompts = [
    "Check that the site belongs to the developer, rather than a cited source.",
    "Can a person actually send a message through this channel?",
    "Check model identity and distinguish release from publication and training cutoff.",
    "A language benchmark is not a product support statement.",
    "Check outputs separately from supported inputs.",
    "Distinguish a recommended use from a capability demonstration.",
    "Follow policy references to the applicable version.",
    "Check whether the risk definition and methods are explained.",
    "Relate each result to a specific assessment and threshold.",
    "Distinguish external benchmark authors from actual evaluators.",
    "Separate implemented controls from proposed ones.",
  ];
  const normalize = (t) =>
    t
      .normalize("NFKC")
      .replace(/[\u200b\u00ad]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const validHash = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
  const hash = async (b) =>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  const getKey = () => file.hash + ":" + tab + ":" + blind + ":" + identity;
  function leave() {
    run++;
    paint++;
    if ($("reviewerName")) keep();
    historyView = false;
  }
  function openStore() {
    return new Promise((ok, no) => {
      const req = indexedDB.open("disclosure-atlas.pages.1", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("decisions", { keyPath: "id" });
        req.result.createObjectStore("drafts");
      };
      req.onerror = () => no(req.error);
      req.onsuccess = () => ok(req.result);
    });
  }
  function storeData(name, fn) {
    return new Promise((ok, no) => {
      const tr = db.transaction(name, "readwrite");
      const req = fn(tr.objectStore(name));
      tr.oncomplete = () => ok(req?.result);
      tr.onabort = () => no(tr.error);
    });
  }
  async function refresh() {
    try {
      db ??= await openStore();
      events = await storeData("decisions", (s) => s.getAll());
    } catch {
      db = null;
      events = memory;
      notice("Browser storage unavailable. Export before closing this tab.");
    }
    events.sort((a, b) => b.time.localeCompare(a.time));
  }
  async function append(list) {
    if (db)
      await storeData("decisions", (s) => {
        for (const e of list) s.add(e);
      });
    else memory.push(...list);
    await refresh();
  }
  function home() {
    return (
      page(
        "Document workspace",
        "Search a report, check suggested passages for all " +
          T.length +
          " topics and record your assessment.",
        "Browser analysis",
      ) +
      '<div id="desk"><article class="drop" id="drop"><div class="dropIcon" aria-hidden="true">↑</div><h2>Analyze a PDF</h2><p>Select up to six PDFs for a case. Each may contain 600 pages and use up to 50 MB. Scan individual image pages after opening.</p><div class="line center"><button class="primary" id="choose">Choose PDF</button><input hidden type="file" multiple id="upload" accept=".pdf,application/pdf" aria-label="Choose PDF"><button id="sample">Try a sample report</button></div><p class="help">The PDF stays in this tab. Drafts and decisions stay in this browser until removed. Export reviews before clearing browser data.</p><p role="status" id="progress"></p></article>' +
      '<div class="two"><article><h2>Published system cards</h2><p>Open a public PDF and check its fingerprint.</p>' +
      M.map(
        (m) =>
          '<a class="line listitem" href="#workspace/' +
          m.id +
          '/1"><b>' +
          m.name +
          '</b> &nbsp; <span class="muted">' +
          m.pages +
          " pages · " +
          m.date +
          "</span> ↗</a>",
      ).join("") +
      '</article><article><h2>Independent review</h2><p>Analyze the same file separately. Blind mode hides study grades, suggested pages and prior decisions. Share a JSON export only after both reviewers finish.</p><div class="actions"><button id="blindStart">Start blind review</button>' +
      link("#reviews", "Compare reviews") +
      '</div><p class="help">Review files include notes and the document name. Share only with intended readers.</p></article></div></div>'
    );
  }
  function bindHome() {
    $("choose").onclick = () => $("upload").click();
    $("upload").onchange = (e) => batch(e.target.files);
    $("drop").ondragover = (e) => {
      e.preventDefault();
      e.currentTarget.classList.add("hover");
    };
    $("drop").ondragleave = (e) => e.currentTarget.classList.remove("hover");
    $("drop").ondrop = (e) => {
      e.preventDefault();
      e.currentTarget.classList.remove("hover");
      batch(e.dataTransfer.files);
    };
    $("sample").onclick = () => go("workspace/" + M.at(-1).id + "/5");
    $("blindStart").onclick = () => {
      blind = true;
      $("blindStart").textContent = "Blind mode on";
      $("progress").textContent = "Select a PDF or a system card to begin.";
      $("choose").focus();
    };
    if (file)
      $("progress").innerHTML = link(
        "#workspace/current/" + tab,
        "Resume " + esc(file.name),
      );
  }
  async function mount(view, args) {
    const epoch = run;
    if (view === "workspace") {
      bindHome();
      await refresh();
      if (run !== epoch) return;
      const m = byModel(args[0]);
      if (m || (args[0] === "current" && file)) {
        tab = Number.isInteger(+args[1]) && T[+args[1] - 1] ? +args[1] : 1;
        if (!m || file?.hash === m.hash) enter();
        else load(m);
      }
    } else if (view === "reviews") loadJournal();
  }
  let bundle = [],
    locked = new Set(),
    active = false;
  async function batch(files) {
    if (!files.length) return;
    if (files.length > 6 || (blind && files.length > 1))
      return notice(
        "Choose one file for blind review or up to six for assisted review.",
      );
    bundle = [];
    for (const f of files) {
      await loadUpload(f);
      if (file?.source !== f) break;
    }
  }
  async function loadUpload(f) {
    if (!f) return;
    if (!f.size || f.size > 50 * 1024 * 1024) {
      notice("Choose a PDF between 1 byte and 50 MB.");
      return;
    }
    tab = blind ? 1 + Math.floor(Math.random() * T.length) : 1;
    await load(null, f);
  }
  async function pdfLib() {
    if (!lib) {
      lib = await import("./vendor/pdfjs/pdf.js");
      lib.GlobalWorkerOptions.workerSrc = new URL(
        "vendor/pdfjs/worker.js",
        location.href,
      ).href;
    }
    return lib;
  }
  async function load(m, f) {
    const token = ++run,
      progress = $("progress") || $("pageInfo");
    let doc;
    try {
      progress.textContent = m
        ? "Fetching public card…"
        : "Reading PDF on this device…";
      const p = await pdfLib();
      let bytes;
      if (m) {
        const res = await fetch(m.url, {
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (!res.ok) throw Error("The publisher did not return the card.");
        bytes = await res.arrayBuffer();
      } else bytes = await f.arrayBuffer();
      if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes("%PDF-"))
        throw Error("This file is not a readable PDF.");
      const fingerprint = await hash(bytes);
      if (m && m.hash !== fingerprint)
        throw Error(
          "The publisher file has changed. Check its version before importing it as a separate document.",
        );
      const base = new URL("vendor/pdfjs/", location.href).href;
      const loading = p.getDocument({
        data: new Uint8Array(bytes),
        isEvalSupported: false,
        enableXfa: false,
        useSystemFonts: true,
        cMapUrl: base + "cmaps/",
        cMapPacked: true,
        standardFontDataUrl: base + "standard_fonts/",
        wasmUrl: base + "wasm/",
        iccUrl: base + "iccs/",
        maxImageSize: 25000000,
      });
      doc = await loading.promise;
      if (doc.numPages > 600)
        throw Error("Please split reports longer than 600 pages.");
      const paragraphs = [],
        pages = [],
        hits = T.map(() => []);
      for (let n = 1; n <= doc.numPages; n++) {
        if (run !== token) {
          await doc.loadingTask.destroy();
          return;
        }
        progress.textContent =
          "Indexing page " + n + " of " + doc.numPages + "…";
        const page = await doc.getPage(n),
          content = await page.getTextContent();
        paragraphs.push(blocks(content.items));
        const parts = content.items
          .filter((t) => t.str)
          .map((t) => normalize(t.str))
          .filter(Boolean);
        const text = parts.join(" ");
        pages.push(text);
        page.cleanup();
      }
      if (run !== token) {
        await doc.loadingTask.destroy();
        return;
      }
      hits.splice(0, hits.length, ...AtlasRank.rank(pages));
      const prior = file;
      file = {
        doc,
        paragraphs,
        pages,
        hits,
        source: f,
        ocr: new Set(),
        hash: fingerprint,
        name: (m?.name || f.name).slice(0, 240),
        model: M.find((x) => x.hash === fingerprint),
      };
      if (prior) prior.doc.loadingTask.destroy().catch(() => {});
      if (f && !bundle.some((b) => b.hash === fingerprint))
        bundle.push({
          name: file.name,
          hash: fingerprint,
          hits,
          pages,
          source: f,
        });
      if (!f) bundle = [];
      locked.clear();
      enter();
    } catch (e) {
      if (doc && doc !== file?.doc) doc.loadingTask.destroy().catch(() => {});
      if (token === run)
        progress.innerHTML =
          esc(
            e.name === "PasswordException"
              ? "Use an unlocked copy of this PDF."
              : e.message,
          ) +
          (m
            ? " " +
              out(m.url, "Download the original") +
              " and choose the file above."
            : "");
    }
  }
  async function compareFile(f) {
    if (!f || !file) return;
    let doc;
    const original = file,
      status = $("delta");
    try {
      if (f.size > 50 * 1024 * 1024) throw Error("Size limit");
      status.textContent = "Comparing…";
      doc = await lib.getDocument({
        data: await f.arrayBuffer(),
        isEvalSupported: false,
        enableXfa: false,
      }).promise;
      if (doc.numPages > 600) throw Error("Page limit");
      const other = [],
        otherParagraphs = [];
      for (let n = 1; n <= doc.numPages; n++) {
        if (original !== file || !status.isConnected) return;
        const pg = await doc.getPage(n);
        const { items } = await pg.getTextContent();
        otherParagraphs.push(blocks(items));
        other.push(
          items
            .map((i) => normalize(i.str || ""))
            .filter(Boolean)
            .join(" "),
        );
        pg.cleanup();
      }
      const diff = (a, b) => {
        const pool = new Map();
        b.forEach((t) => pool.set(t, (pool.get(t) || 0) + 1));
        return a
          .map((t, i) => {
            if (!t) return 0;
            if (!pool.get(t)) return i + 1;
            pool.set(t, pool.get(t) - 1);
            return 0;
          })
          .filter(Boolean);
      };
      const currentOnly = diff(file.pages, other),
        otherOnly = diff(other, file.pages);
      status.textContent =
        "Only in the open PDF · " +
        (currentOnly.join(", ") || "none") +
        ". Only in " +
        f.name +
        " · " +
        (otherOnly.join(", ") || "none") +
        ". Empty or scanned pages excluded. A wording or layout change can flag a whole page.";
      status.insertAdjacentHTML(
        "afterend",
        passageDiff(file.paragraphs, otherParagraphs),
      );
    } catch {
      status.textContent =
        "Unable to compare. Select an unlocked text PDF up to 50 MB and 600 pages.";
    } finally {
      if (doc) doc.loadingTask.destroy().catch(() => {});
    }
  }
  // Infer paragraph breaks from the vertical whitespace between PDF baselines.
  function blocks(items) {
    let y = null,
      parts = [];
    for (const item of items) {
      if (!item.str?.trim()) continue;
      const pos = item.transform[5];
      if (y !== null && Math.abs(pos - y) > 1.55 * Math.max(6, item.height))
        parts.push("\n");
      parts.push(normalize(item.str));
      y = pos;
    }
    return parts.join(" ").trim();
  }
  function passageDiff(a, b) {
    $("passageDiff")?.remove();
    const chunks = (pages) =>
      pages.flatMap((text, i) =>
        text
          .split(text.includes("\n") ? /\n/ : /(?<=[.!?])\s+(?=[A-Z0-9])/)
          .map((t) => ({ n: i + 1, t: t.trim() }))
          .filter((x) => x.t),
      );
    function side(a, b, label) {
      const counts = new Map();
      for (const { t } of chunks(b)) counts.set(t, 1 + (counts.get(t) || 0));
      const unique = chunks(a).filter(({ t }) => {
        if (!counts.get(t)) return true;
        counts.set(t, counts.get(t) - 1);
      });
      return (
        "<h3>" +
        label +
        " · " +
        unique.length +
        "</h3>" +
        unique
          .slice(0, 60)
          .map(
            (x) =>
              '<p class="wrap">p. ' +
              x.n +
              " · " +
              esc(x.t.slice(0, 750)) +
              "</p>",
          )
          .join("")
      );
    }
    return (
      '<details id="passageDiff"><summary>Changed passages</summary><p>First 60 unmatched segments each way, up to 750 characters each. Vertical whitespace approximates paragraphs. Continuous text falls back to sentence boundaries. Check extraction and formatting.</p>' +
      side(a, b, "Open file only") +
      side(b, a, "Comparison only") +
      "</details>"
    );
  }
  function tools() {
    const aside = document.querySelector(".readerTools");
    const panels = [...aside.children];
    aside.insertAdjacentHTML(
      "afterbegin",
      '<div class="line panes">' +
        ["All", "Search", "Topic", "Decision"]
          .map(
            (v, i) =>
              '<button data-pane="' +
              i +
              '" aria-pressed="' +
              !i +
              '">' +
              v +
              "</button>",
          )
          .join("") +
        "</div>",
    );
    function show(i) {
      panels.forEach((el, j) => (el.hidden = !!i && j !== i - 1));
      aside
        .querySelectorAll("[data-pane]")
        .forEach((b) =>
          b.setAttribute("aria-pressed", String(+b.dataset.pane === i)),
        );
    }
    aside
      .querySelectorAll("[data-pane]")
      .forEach((b) => (b.onclick = () => show(+b.dataset.pane)));
    $("citeBtn").addEventListener("click", () => show(0));
    $("readText").insertAdjacentHTML(
      "beforebegin",
      '<button id="quote">Add selected text to rationale</button>',
    );
    $("quote").onpointerdown = (e) => e.preventDefault();
    $("quote").onclick = () => {
      const sel = getSelection(),
        text = sel.toString().trim();
      if (
        !text ||
        !$("readText").contains(sel.anchorNode) ||
        !file.pages[current - 1].includes(text)
      )
        return notice("Select a passage from Page text first.");
      const note = $("remarks"),
        next =
          note.value +
          "\n[p. " +
          current +
          (file.ocr.has(current) ? " OCR" : "") +
          "] “" +
          text +
          "”\n";
      if (next.length > 3000) return notice("Shorten your selected text.");
      note.value = next;
      $("refPage").value = current;
      show(0);
      keep();
      notice("Passage added. Explain its relevance.");
    };
    $("pageInfo").insertAdjacentHTML(
      "afterend",
      '<div class="line"><select id="language" aria-label="Scan language"><option value="eng">English</option><option value="spa">Spanish</option><option value="fra">French</option></select><button id="scan">Scan page</button><small id="scanState" role="status"></small></div>',
    );
    $("scan").onclick = async (e) => {
      const b = e.target,
        n = current,
        f = file,
        state = $("scanState");
      b.disabled = true;
      state.textContent = "Reading page locally…";
      try {
        const t = await Engines.scan(f.doc, n, $("language").value);
        if (!b.isConnected) return;
        if (!t) throw Error();
        f.pages[n - 1] = t;
        f.paragraphs[n - 1] = t;
        f.ocr.add(n);
        f.hits.splice(0, T.length, ...AtlasRank.rank(f.pages));
        keep();
        topic();
        draw(n, "");
      } catch (err) {
        console.error(err);
        state.textContent = "No text recovered. Check the image and language.";
      } finally {
        b.disabled = false;
      }
    };
    if (blind) return;
    $("findText").insertAdjacentHTML(
      "afterend",
      '<details><summary>Search by meaning</summary><p class="help">Enter a short English query above. MiniLM compares overlapping passages locally. First use downloads about 35 MB. Long files can take minutes. Experimental similarity scores are not confidence levels.</p><button id="similar">Find related passages</button><div role="status" id="semantic"></div></details>',
    );
    $("similar").onclick = async (e) => {
      const b = e.target,
        box = $("semantic"),
        q = $("term").value.trim();
      if (!q) return notice("Enter search terms first.");
      b.disabled = true;
      box.textContent = "Loading local model…";
      try {
        const hits = await Engines.similar(q, file.pages, box);
        box.innerHTML =
          hits
            .map(
              (x, i) =>
                '<button class="hit" data-index="' +
                i +
                '"><b>p. ' +
                x.n +
                " · " +
                x.score.toFixed(2) +
                "</b><span>" +
                esc(x.phrase) +
                "</span></button>",
            )
            .join("") || "No searchable text.";
        box
          .querySelectorAll("button")
          .forEach(
            (btn, i) =>
              (btn.onclick = () =>
                draw(hits[i].n, hits[i].phrase.slice(0, 48))),
          );
      } catch (err) {
        console.error(err);
        box.textContent = "Model unavailable. Use full text search.";
      } finally {
        b.disabled = false;
      }
    };
    if (bundle.length > 1) {
      $("desk")
        .querySelector(".fileline")
        .insertAdjacentHTML(
          "beforeend",
          "<details><summary>Case evidence · " +
            bundle.length +
            ' files</summary><p>Compare the highest ranked passage per document. Opposing wording flags a possible conflict, including scope differences. Verify before recording.</p><div id="caseLinks"></div></details>',
        );
    }
  }
  function caseLinks() {
    if (!$("caseLinks")) return;
    const rows = bundle.map((b) => b.hits[tab - 1][0]);
    const values = rows.map((h, i) => {
      if (!h) return "";
      const segment = bundle[i].pages[h.n - 1].slice(h.pos, h.pos + 100);
      return (
        (tab === 3
          ? segment.match(/\b(?:19|20)\d\d\b/)
          : tab === 4
            ? segment.match(/\b\d+\+?(?= languages)/i)
            : null)?.[0] || ""
      );
    });
    const conflict = new Set(values.filter(Boolean)).size > 1;
    $("caseLinks").innerHTML =
      (conflict
        ? '<p class="warn">Different values · ' +
          esc(values.filter(Boolean).join(" / ")) +
          " · Check version, dates and counting units.</p>"
        : "") +
      (new Set(rows.filter(Boolean).map((h) => h.signal)).size > 1
        ? '<p class="warn">Possible conflict - verify polarity and scope.</p>'
        : "") +
      bundle
        .map((b, i) => {
          const h = rows[i];
          return (
            '<button class="hit" data-case="' +
            i +
            '"><b>' +
            esc(b.name) +
            "</b><span>" +
            (h
              ? "p. " +
                h.n +
                " · " +
                h.signal +
                " · " +
                excerpt(b.pages[h.n - 1], h.pos, h.phrase)
              : "No lead") +
            "</span></button>"
          );
        })
        .join("");
    $("caseLinks")
      .querySelectorAll("button")
      .forEach(
        (b, i) =>
          (b.onclick = () => {
            keep();
            load(null, bundle[i].source);
          }),
      );
  }

  function enter() {
    query = "";
    zoom = 1;
    started = Date.now();
    const blanks = file.pages.filter((t) => !t).length;
    $("desk").innerHTML =
      '<article class="fileline"><div class="line"><strong class="wrap">' +
      esc(file.name) +
      '</strong><span class="tag">' +
      file.pages.length +
      ' pages</span><button class="push" id="replace">Change PDF</button><button id="mode">' +
      (blind ? "Exit blind mode" : "Blind mode") +
      '</button></div><div class="help">SHA-256 · ' +
      file.hash.slice(0, 16) +
      "… · " +
      (file.model ? "Matches the published card" : "Uploaded document") +
      "</div>" +
      '<details><summary>Compare another PDF or export topic leads</summary><p class="help">Compare normalized page text regardless of order, or export the first matched phrase on each candidate page for this document.</p><div class="line"><input id="second" aria-label="Choose PDF to compare" type="file" accept="application/pdf"><button id="compareNew">Compare files</button><button id="leadsCsv">Export topic leads</button></div><p class="wrap" id="delta" role="status"></p></details>' +
      (blanks
        ? '<p class="warn">' +
          blanks +
          " pages initially lacked text. Use Scan page to add searchable text for this session.</p>"
        : "") +
      "</article>" +
      '<div class="reading"><article class="readingMain"><div class="line"><button id="prev" aria-label="Previous PDF page">←</button><input aria-label="PDF page number" id="pageNo" type="number" min="1" max="' +
      file.pages.length +
      '"> / ' +
      file.pages.length +
      '<button id="next" aria-label="Next PDF page">→</button><button id="smaller" class="push" aria-label="Zoom out">−</button><button id="larger" aria-label="Zoom in">+</button><button id="citeBtn" class="primary">Cite page</button></div><div class="paper" id="paper"></div><small id="pageInfo" role="status"></small><details><summary>Page text</summary><p id="readText" class="wrap"></p></details></article>' +
      '<div class="stack readerTools"><article><h2>Search document</h2><form class="line finder" id="findText"><input type="search" aria-label="Search full text" id="term" placeholder="Word or exact phrase" required maxlength="180"><button>Search</button></form><div id="matches" aria-live="polite"></div></article>' +
      '<article><div class="line"><h2>' +
      (blind ? "Blind review" : "Topic analysis") +
      '</h2><span id="completion" class="push muted"></span></div><div id="topicList"></div><div id="leads"></div></article><article id="decision"></article></div></div>';
    active = blind;
    document.body.classList.toggle("sealed", blind);
    if (blind) {
      $("second").closest("details").remove();
      $("replace").hidden = true;
    } else {
      $("compareNew").onclick = () => {
        if (!$("second").files[0]) return notice("Select the other PDF first.");
        compareFile($("second").files[0]);
      };
      $("leadsCsv").onclick = () => {
        const rows = file.hits.flatMap((h, i) =>
          (h.length ? h : [{ n: "", phrase: "No phrase located" }]).map((x) => [
            file.hash,
            T[i].name,
            x.n,
            x.phrase,
          ]),
        );
        download(
          "atlas-leads.csv",
          [
            "Fingerprint,Topic,Page,Keyword lead",
            ...rows.map((row) =>
              row
                .map((x) => '"' + String(x).replaceAll('"', '""') + '"')
                .join(","),
            ),
          ].join("\r\n"),
          "text/csv",
        );
      };
    }
    tools();
    $("replace").onclick = () => {
      if (location.hash === "#workspace") render();
      else go("workspace");
    };
    $("mode").onclick = () => {
      keep();
      if (
        blind &&
        !confirm(
          "End the blind session and reveal assisted tools? Saved decisions remain in Reviews.",
        )
      )
        return;
      blind = !blind;
      locked.clear();
      if (blind) tab = 1 + Math.floor(Math.random() * T.length);
      enter();
    };
    $("prev").onclick = () => draw(current - 1);
    $("next").onclick = () => draw(current + 1);
    $("pageNo").onchange = (e) => draw(+e.target.value);
    $("larger").onclick = () => {
      zoom = Math.min(2, zoom + 0.25);
      draw(current);
    };
    $("smaller").onclick = () => {
      zoom = Math.max(0.75, zoom - 0.25);
      draw(current);
    };
    $("citeBtn").onclick = () => {
      $("refPage").value = current;
      keep();
      $("refPage").focus();
    };
    $("findText").onsubmit = (e) => {
      e.preventDefault();
      searchPdf();
    };
    $("term").oninput = () => {
      if (!$("term").value) {
        $("matches").innerHTML = "";
        draw(current, "");
      }
    };
    topic();
  }
  function excerpt(t, pos, q) {
    return (
      esc(t.slice(Math.max(0, pos - 42), pos)) +
      "<mark>" +
      esc(t.slice(pos, pos + q.length)) +
      "</mark>" +
      esc(t.slice(pos + q.length, pos + 76))
    );
  }
  function result(hits, id) {
    const box = $(id);
    box.innerHTML = hits
      .map(
        (h, i) =>
          '<button type="button" class="hit" data-i="' +
          i +
          '"><b>p. ' +
          h.n +
          "</b><span>" +
          (h.signal === "Possible negation" ? "Check negation · " : "") +
          excerpt(file.pages[h.n - 1], h.pos, h.phrase) +
          "</span></button>",
      )
      .join("");
    for (const b of box.querySelectorAll("button"))
      b.onclick = () => {
        const h = hits[+b.dataset.i];
        draw(h.n, h.phrase);
        if (innerWidth < 960) $("pageNo").focus();
      };
  }
  function searchPdf() {
    const q = normalize($("term").value);
    if (!q) return;
    const hits = [];
    file.pages.forEach((t, i) => {
      const pos = t.toLowerCase().indexOf(q.toLowerCase());
      if (pos >= 0) hits.push({ n: i + 1, pos, phrase: q });
    });
    $("matches").innerHTML =
      '<p class="help">' +
      hits.length +
      ' matching pages</p><div id="searchList" class="hitlist"></div>';
    result(hits, "searchList");
    if (hits.length) draw(hits[0].n, q);
    else draw(current, "");
  }
  async function draw(n, q = query) {
    current = Math.min(file.pages.length, Math.max(1, Math.trunc(n) || 1));
    n = current;
    query = q || "";
    const id = ++paint,
      holder = $("paper"),
      doc = file.doc;
    $("pageNo").value = n;
    $("prev").disabled = n === 1;
    $("next").disabled = n === doc.numPages;
    $("readText").textContent = file.pages[n - 1];
    $("scanState").textContent = file.ocr.has(n)
      ? "OCR text - verify against image."
      : "";
    $("pageInfo").textContent = "Rendering…";
    try {
      const pg = await doc.getPage(n);
      if (id !== paint) return;
      const rect = pg.getViewport({ scale: 1 }),
        factor = Math.min(2, devicePixelRatio || 1.5);
      const width = Math.max(230, holder.clientWidth - 4) * zoom;
      const v = pg.getViewport({
        scale: Math.min(
          (width * factor) / rect.width,
          3200 / Math.max(rect.width, rect.height),
        ),
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(v.width);
      canvas.height = Math.ceil(v.height);
      canvas.style.width = width + "px";
      canvas.role = "img";
      canvas.setAttribute(
        "aria-label",
        "PDF page " + n + ". Text available below.",
      );
      const ctx = canvas.getContext("2d");
      await pg.render({ canvasContext: ctx, viewport: v, annotationMode: 0 })
        .promise;
      const content = await pg.getTextContent();
      if (id !== paint) return;
      let offset = 0,
        first = null,
        parts = [];
      for (const item of content.items) {
        const s = normalize(item.str || "");
        if (!s) continue;
        parts.push({ start: offset, end: offset + s.length, item });
        offset += s.length + 1;
      }
      const t = file.pages[n - 1].toLowerCase(),
        needle = query.toLowerCase();
      const ranges = [];
      if (needle)
        for (
          let pos = t.indexOf(needle);
          pos >= 0;
          pos = t.indexOf(needle, pos + needle.length)
        )
          ranges.push([pos, pos + needle.length]);
      ctx.fillStyle = "rgba(255,202,30,.50)";
      ctx.globalCompositeOperation = "multiply";
      let j = 0;
      for (const { start, end, item } of parts) {
        while (j < ranges.length && ranges[j][1] <= start) j++;
        if (j === ranges.length) break;
        if (ranges[j][0] >= end) continue;
        const a = lib.Util.transform(v.transform, item.transform),
          h = Math.hypot(a[2], a[3]);
        ctx.save();
        ctx.translate(a[4], a[5]);
        ctx.rotate(Math.atan2(a[1], a[0]));
        ctx.fillRect(0, -h * 0.86, item.width * v.scale, h * 1.1);
        ctx.restore();
        if (first === null) first = (a[5] * width) / v.width;
      }
      holder.replaceChildren(canvas);
      holder.scrollTop =
        first === null ? 0 : Math.max(0, first - holder.clientHeight / 3);
      holder.scrollLeft = 0;
      $("pageInfo").textContent =
        "Page " +
        n +
        (needle ? " · " + ranges.length + " matches · highlighted lines" : "");
    } catch (e) {
      if (id === paint) {
        holder.textContent =
          "Page rendering failed. See the extracted text below.";
        $("pageInfo").textContent = "Page " + n;
      }
    }
  }

  function topic() {
    caseLinks();
    const idx = tab - 1,
      h = file.hits[idx],
      studyRow = file.model ? row(file.model.id, tab) : null;
    $("topicList").innerHTML =
      pick("focusTopic", "Assessment topic", topicOpts(), tab) +
      (!blind
        ? "<details><summary>" +
          file.hits.filter((h) => h.length).length +
          " of " +
          T.length +
          " topics have ranked leads</summary>" +
          T.map(
            (t, i) =>
              '<button type="button" class="topicJump" data-tab="' +
              (i + 1) +
              '">' +
              esc(t.name) +
              " <b>" +
              file.hits[i].length +
              "</b></button>",
          ).join("") +
          "</details>"
        : "");
    const choose = (n) => {
      keep();
      tab = n;
      started = Date.now();
      topic();
    };
    $("focusTopic").onchange = (e) => choose(+e.target.value);
    document
      .querySelectorAll(".topicJump")
      .forEach((b) => (b.onclick = () => choose(+b.dataset.tab)));
    $("leads").innerHTML =
      "<p>" +
      prompts[idx] +
      "</p>" +
      (blind
        ? '<p class="note">Blind mode · study grades, previous decisions and automated page suggestions are hidden.</p>'
        : (studyRow
            ? '<div class="note">' +
              tag(studyRow.grade) +
              " Published study<p>" +
              esc(studyRow.reason) +
              '</p><button id="anchorBtn">' +
              (studyRow.role === "announcement"
                ? "Show cover"
                : "View cited page " + studyRow.page) +
              "</button>" +
              (studyRow.related
                ? " " + out(studyRow.related, "Announcement")
                : "") +
              "</div>"
            : "") +
          '<p class="help">' +
          (h.length
            ? h.length + " candidate pages. Ranked leads require verification."
            : "No matching phrase. Search for other wording before drawing conclusions.") +
          '</p><div class="hitlist" id="ranked"></div>');
    if (!blind) result(h, "ranked");
    function anchor() {
      draw(studyRow.page, studyRow.anchor);
    }
    if ($("anchorBtn")) $("anchorBtn").onclick = anchor;
    if (blind) draw(1, "");
    else if (h.length) draw(h[0].n, h[0].phrase);
    else draw(1, "");
    review();
  }
  function historyRows(arr, restore = false) {
    if (!arr.length) return '<p class="muted">No saved decisions yet.</p>';
    return arr
      .map(
        (e) =>
          "<details><summary>" +
          esc(e.reviewer) +
          " · " +
          esc(e.grade) +
          " · " +
          esc(new Date(e.time).toLocaleString()) +
          '</summary><p class="wrap">' +
          esc(e.name) +
          " · " +
          esc(T[e.topic - 1].name) +
          " · " +
          (e.page ? "p. " + e.page : "No page") +
          '</p><p class="wrap">' +
          esc(e.note) +
          '</p><p class="help">' +
          esc(e.mode) +
          " · " +
          e.seconds +
          " s</p>" +
          (restore
            ? '<button data-restore="' + e.id + '">Restore as draft</button>'
            : "") +
          "</details>",
      )
      .join("");
  }
  function keep() {
    if (!$("reviewerName") || !file || (blind && locked.has(tab))) return;
    identity = $("reviewerName").value.trim();
    const v = {
      page: $("refPage").value,
      note: $("remarks").value,
      grade: $("vote").value,
    };
    if (!v.page && !v.note && !v.grade) return;
    const k = getKey();
    drafts[k] = v;
    $("draftState").textContent = "Draft cached";
    if (db && identity)
      storeData("drafts", (s) => s.put(v, k))
        .then(() => {
          if ($("draftState") && getKey() === k)
            $("draftState").textContent = "Draft saved";
        })
        .catch(() => notice("Storage full. Export your decisions."));
  }
  function putDraft(v) {
    $("refPage").value = v.page || "";
    $("remarks").value = v.note || "";
    $("vote").value = v.grade || "";
  }
  async function restoreDraft() {
    const k = getKey();
    const v =
      drafts[k] ||
      (db && identity ? await storeData("drafts", (s) => s.get(k)) : null);
    if (k !== getKey() || !$("vote")) return;
    if (v) {
      putDraft(v);
      $("draftState").textContent = "Draft restored";
    }
  }
  function review() {
    const history = events.filter(
      (e) => e.hash === file.hash && e.topic === tab,
    );
    $("completion").textContent = blind ? "" : tab + " / " + T.length;
    $("decision").innerHTML =
      '<h2>Record assessment</h2><p class="help">Use a distinct alias for each reader. New decisions preserve earlier versions.</p><form id="record" class="stack"><label>Reviewer alias<input required maxlength="48" id="reviewerName" autocomplete="off" value="' +
      esc(identity) +
      '"></label>' +
      pick(
        "vote",
        "Decision",
        [["", "Select a grade"], ...verbs.map((g) => [g, g])],
        "",
      ) +
      '<label>PDF page<input type="number" id="refPage" min="1" max="' +
      file.pages.length +
      '"></label><label>Evidence and rationale<textarea rows="4" required minlength="3" maxlength="3000" id="remarks"></textarea></label><div class="line"><button class="primary">Save decision</button><span class="help" role="status" id="draftState"></span></div></form><div class="actions"><button id="nextQuestion">Next topic →</button>' +
      link("#reviews", blind ? "Finish blind session" : "Review files") +
      "</div>" +
      (blind
        ? ""
        : "<hr><h3>Decision history · " +
          history.length +
          "</h3>" +
          historyRows(history, true));
    if (blind) {
      $("decision").querySelector("a").onclick = () => {
        blind = active = false;
        document.body.classList.remove("sealed");
      };
      if (locked.size) $("reviewerName").readOnly = true;
      if (locked.has(tab)) {
        for (const el of $("record").elements) el.disabled = true;
        $("draftState").textContent =
          "Decision saved and locked for this session";
      }
    }
    $("vote").required = true;
    $("reviewerName").onchange = () => {
      identity = $("reviewerName").value.trim();
      restoreDraft();
    };
    $("record").oninput = (e) => {
      if (e.target.id !== "reviewerName") keep();
    };
    $("nextQuestion").onclick = () => {
      keep();
      tab = (tab % T.length) + 1;
      started = Date.now();
      topic();
      $("focusTopic").focus();
    };
    document.querySelectorAll("[data-restore]").forEach(
      (b) =>
        (b.onclick = () => {
          let e = history.find((v) => v.id === b.dataset.restore);
          putDraft(e);
          keep();
          $("remarks").focus();
        }),
    );
    $("record").onsubmit = saveVote;
    if (!blind || !locked.has(tab)) restoreDraft();
  }
  async function saveVote(e) {
    e.preventDefault();
    identity = $("reviewerName").value.trim();
    const grade = $("vote").value,
      p = +$("refPage").value || null,
      note = $("remarks").value.trim();
    if (!identity || note.length < 3)
      return notice("Provide an alias and a rationale.");
    if (!p && grades.slice(0, 2).includes(grade))
      return notice("Cite a page for Direct or Partial.");
    if (blind && locked.has(tab)) return;
    for (const match of note.matchAll(/\[p\. (\d+)(?: OCR)?\] “([^”]+)”/g)) {
      if (!file.pages[Number(match[1]) - 1]?.includes(match[2]))
        return notice(
          "A quoted passage does not match the cited page. Re-select it from Page text.",
        );
    }
    if (
      p &&
      !blind &&
      grades.slice(0, 2).includes(grade) &&
      !file.hits[tab - 1].some((h) => h.n === p) &&
      !confirm(
        "This page has no ranked cue for this topic. Confirm you checked the source and explained the connection in your rationale.",
      )
    )
      return;
    const k = getKey(),
      item = {
        id: crypto.randomUUID(),
        name: file.name,
        hash: file.hash,
        pages: file.pages.length,
        topic: tab,
        reviewer: identity,
        grade,
        page: p,
        note,
        time: new Date().toISOString(),
        mode: blind ? "Blind" : "Assisted",
        seconds: Math.round((Date.now() - started) / 1000),
      };
    try {
      if (blind) locked.add(item.topic);
      await append([item]);
      delete drafts[k];
      if (db) await storeData("drafts", (s) => s.delete(k));
      if ($("record") && getKey() === k) {
        started = Date.now();
        review();
        $("draftState").textContent = db
          ? "Decision saved"
          : "Saved for this session";
      }
      notice(
        db
          ? "Decision saved on this device"
          : "Export before leaving this session",
      );
    } catch {
      locked.delete(item.topic);
      notice("Couldn't save. Free browser storage and retry.");
    }
  }
  function reviews() {
    return (
      page(
        "Review files",
        "Export a reviewer’s decisions, import a colleague’s file and compare conclusions on matching PDF fingerprints.",
        "Private to this browser",
      ) +
      '<article><div class="line">' +
      link("#workspace", "Open workspace", "btn primary") +
      '<button id="importBtn">Import review JSON</button><input hidden type="file" id="importFile" accept=".json" aria-label="Import reviews"></div><p id="importStatus" role="status"></p><p class="help">Exported files include the reviewer alias, filename, notes and decision history. They exclude PDF bytes. Exchange files privately. Use distinct aliases. Imports do not verify reviewer identity.</p></article><div id="records"></div>'
    );
  }
  function download(name, content, type) {
    const a = document.createElement("a"),
      u = URL.createObjectURL(new Blob([content], { type }));
    a.href = u;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
  }
  function exportRows(items) {
    const columns = [
      "name",
      "hash",
      "topic",
      "reviewer",
      "grade",
      "page",
      "note",
      "mode",
      "seconds",
      "time",
      "id",
    ];
    const quote = (v) => {
      const t = String(v ?? "");
      return (
        '"' +
        (/^[\s]*[=+\-@]/.test(t) ? "'" : "") +
        t.replaceAll('"', '""') +
        '"'
      );
    };
    download(
      "decisions.csv",
      [
        columns.join(","),
        ...items.map((r) =>
          columns
            .map((k) => quote(k === "topic" ? T[r.topic - 1].name : r[k]))
            .join(","),
        ),
      ].join("\r\n"),
      "text/csv;charset=utf-8",
    );
  }
  function validate(e) {
    const str = (x, n) => typeof x === "string" && x.trim() && x.length <= n;
    if (
      !e ||
      typeof e.id !== "string" ||
      !/^[a-f0-9-]{36}$/.test(e.id) ||
      !validHash(e.hash) ||
      !str(e.name, 240) ||
      !str(e.reviewer, 48) ||
      !str(e.note, 3000) ||
      !verbs.includes(e.grade) ||
      !Number.isInteger(e.topic) ||
      !T[e.topic - 1] ||
      !Number.isInteger(e.pages) ||
      e.pages < 1 ||
      e.pages > 600 ||
      !(
        (e.page === null && ["Open", "Withdrawn"].includes(e.grade)) ||
        (Number.isInteger(e.page) && e.page >= 1 && e.page <= e.pages)
      ) ||
      !["Assisted", "Blind"].includes(e.mode) ||
      !Number.isSafeInteger(e.seconds) ||
      e.seconds < 0 ||
      !str(e.time, 32) ||
      new Date(e.time).toISOString() !== e.time ||
      Date.parse(e.time) > Date.now() + 300000
    )
      throw Error("Invalid decision");
    return Object.fromEntries(
      "id name hash pages topic reviewer grade page note time mode seconds"
        .split(" ")
        .map((k) => [k, e[k]]),
    );
  }
  async function importFile(f) {
    if (!f) return;
    try {
      if (f.size > 20 * 1024 * 1024) throw Error();
      const obj = JSON.parse(await f.text());
      if (
        obj.format !== fmt ||
        !Array.isArray(obj.decisions) ||
        !obj.decisions.length ||
        obj.decisions.length > 10000
      )
        throw Error();
      const seen = new Map(events.map((e) => [e.id, e])),
        incoming = [];
      for (const e of obj.decisions.map(validate)) {
        if (seen.has(e.id)) {
          if (JSON.stringify(validate(seen.get(e.id))) !== JSON.stringify(e))
            throw Error();
          continue;
        }
        seen.set(e.id, e);
        incoming.push(e);
      }
      if (incoming.length) await append(incoming);
      if ($("records")) {
        journal();
        $("importStatus").textContent =
          incoming.length +
          " new decisions imported. Existing records preserved.";
      }
    } catch {
      notice(
        "Import failed. Choose a valid Atlas review JSON with unique record IDs.",
      );
    }
  }
  async function loadJournal() {
    await refresh();
    if (!$("records")) return;
    $("importBtn").onclick = () => $("importFile").click();
    $("importFile").onchange = (e) => {
      importFile(e.target.files[0]);
      e.target.value = "";
    };
    journal();
  }
  function journal() {
    const hashes = [...new Set(events.map((e) => e.hash))];
    if (!hashes.length) {
      $("records").innerHTML =
        '<article style="margin-top:18px"><h2>No review files yet</h2><p>Choose a PDF in Workspace and save an assessment or import an exported JSON.</p></article>';
      return;
    }
    $("records").innerHTML =
      '<article style="margin-top:18px"><div class="pick">' +
      pick(
        "reviewFile",
        "Document",
        hashes.map((h) => [
          h,
          events.find((v) => v.hash === h).name + " · " + h.slice(0, 8),
        ]),
        hashes[0],
      ) +
      '<div id="aliasPick"></div></div><div id="comparison"></div><section class="actions"><button id="saveJson" class="primary">Export JSON</button><button id="saveCsv">Export CSV</button><button id="print">Print / Save PDF</button></section><hr><h2>Decision history</h2><div id="past"></div></article><p class="help">Removing all browser data clears saved decisions and drafts for this site. Store an exported copy elsewhere first.</p><button id="clear">Clear Atlas review data</button>';
    $("reviewFile").onchange = filters;
    $("clear").onclick = async () => {
      if (
        !confirm(
          "Delete all Atlas decisions and drafts from this browser? This cannot be undone. Export them first.",
        )
      )
        return;
      if (db) {
        for (const s of ["decisions", "drafts"])
          await storeData(s, (x) => x.clear());
      }
      events = [];
      drafts = {};
      identity = "";
      memory = [];
      journal();
    };
    filters();
  }
  function brief(all) {
    $("brief")?.remove();
    if (!all.length) return;
    $("comparison").insertAdjacentHTML(
      "afterend",
      '<details id="brief"><summary>Draft a finding and information request</summary>' +
        pick(
          "findingTopic",
          "Topic",
          Array.from(new Set(all.map((e) => e.topic))).map((n) => [
            n,
            T[n - 1].name,
          ]),
          all[0].topic,
        ) +
        pick(
          "priority",
          "Materiality",
          ["Unassessed", "Low", "Moderate", "High"].map((s) => [s, s]),
          "Unassessed",
        ) +
        '<label>Affected users<input id="affected" maxlength="200"></label><label>Consequence, uncertainties and reconciliation<textarea id="impact" rows="3" maxlength="2000"></textarea></label><label>Supporting public source URL (optional)<input type="url" id="extraLink" maxlength="650"></label><label>Requested records<textarea rows="3" id="requestText" maxlength="1800"></textarea></label><p class="help">Draft only. Includes reviewer notes. Check citations and redact personal information before sharing. Unsaved fields reset when filters change.</p><button id="draftLetter">Preview</button><pre class="wrap" id="preview"></pre><button id="downloadLetter" hidden>Download text</button></details>',
    );
    function request() {
      const n = +$("findingTopic").value;
      $("requestText").value =
        "Please provide the dated, version-specific records documenting " +
        T[n - 1].name.toLowerCase() +
        ", including the applicable scope, exceptions and prior revisions. Identify the responsible team and distinguish published material from internal testing. If no records exist, please explain the basis for the public statement.";
    }
    request();
    $("findingTopic").onchange = request;
    $("brief").oninput = () => {
      $("preview").textContent = "";
      $("downloadLetter").hidden = true;
    };
    $("draftLetter").onclick = () => {
      const n = +$("findingTopic").value,
        rows = all.filter((r) => r.topic === n),
        m = M.find((m) => m.hash === rows[0].hash);
      const dispute = new Set(rows.map((r) => r.grade)).size > 1;
      if (
        !$("extraLink").checkValidity() ||
        ($("extraLink").value && !/^https?:\/\//i.test($("extraLink").value))
      )
        return notice("Check the public URL.");
      const result = [
        "DRAFT | Request for information",
        rows[0].name,
        T[n - 1].name,
        "Fingerprint " + rows[0].hash,
        "",
        "Materiality - " + $("priority").value,
        "Affected users - " + ($("affected").value || "Unspecified"),
        dispute
          ? "Unresolved grade disagreement - reconcile before reliance"
          : "Verify scope and applicability before reliance",
        ...rows.map((r) =>
          [
            r.grade,
            r.page ? "p. " + r.page : "No citation",
            r.note,
            m ? m.url + (r.page ? "#page=" + r.page : "") : "",
          ].join(" | "),
        ),
        $("extraLink").value,
        $("impact").value,
        "",
        "To the records custodian,",
        $("requestText").value,
        "Please identify any limits on completeness. This request makes no determination of noncompliance.",
      ].join("\n");
      $("preview").textContent = result;
      $("downloadLetter").hidden = false;
      $("downloadLetter").onclick = () =>
        download("information-request.txt", result, "text/plain;charset=utf-8");
    };
  }

  function filters() {
    const v = events.filter((e) => e.hash === $("reviewFile").value);
    const users = [...new Set(v.map((e) => e.reviewer))];
    $("aliasPick").innerHTML = pick(
      "reviewUser",
      "Reviewer",
      [["", "All reviewers"], ...users.map((u) => [u, u])],
      "",
    );
    const filter = () => {
      const items = v.filter(
        (e) => !$("reviewUser").value || e.reviewer === $("reviewUser").value,
      );
      const latest = new Map();
      for (const e of items) {
        const k = e.topic + ":" + e.reviewer;
        if (!latest.has(k)) latest.set(k, e);
      }
      const all = [...latest.values()].filter((e) => e.grade !== "Withdrawn");
      let pairs = 0,
        agree = 0;
      const content = T.map((t, i) => {
        const entries = all.filter((e) => e.topic === i + 1);
        if (!entries.length) return "";
        entries.forEach((a, j) =>
          entries.slice(j + 1).forEach((b) => {
            pairs++;
            if (a.grade === b.grade) agree++;
          }),
        );
        return (
          '<div class="listitem"><strong>' +
          t.name +
          "</strong>" +
          (new Set(entries.map((e) => e.grade)).size > 1
            ? ' <span class="tag Partial">Different grades</span>'
            : "") +
          entries
            .map(
              (e) =>
                '<p class="wrap">' +
                tag(e.grade) +
                " &nbsp; " +
                esc(e.reviewer) +
                " · " +
                (e.page ? "p. " + e.page : "no page") +
                " · " +
                esc(e.note) +
                "</p>",
            )
            .join("") +
          "</div>"
        );
      }).join("");
      $("comparison").innerHTML =
        '<h2 class="wrap">' +
        esc(items[0].name) +
        '</h2><p class="wrap help">SHA-256 · ' +
        items[0].hash +
        "</p><p>" +
        all.length +
        " active decisions. " +
        (pairs
          ? agree +
            " / " +
            pairs +
            " matching grade pairs (" +
            pct(agree, pairs) +
            ")."
          : "Add a second reviewer for paired agreement.") +
        " Latest decision per alias and topic.</p>" +
        content;
      const medians = ["Blind", "Assisted"].map((mode) => {
        const times = items
          .filter((r) => r.mode === mode && r.grade !== "Withdrawn")
          .map((r) => r.seconds)
          .sort((a, b) => a - b);
        const n = times.length;
        return (
          mode +
          " · " +
          n +
          " saved revisions" +
          (n
            ? " · median " +
              (times[Math.floor((n - 1) / 2)] + times[Math.floor(n / 2)]) / 2 +
              " s"
            : "")
        );
      });
      $("comparison").innerHTML +=
        '<p class="help">' +
        medians.join(" / ") +
        ". Durations include idle time since topic selection or the previous save. They do not establish time savings.</p>";
      brief(all);
      $("past").innerHTML = historyRows(items);
      $("saveJson").onclick = () =>
        download(
          "atlas-reviews.json",
          JSON.stringify({ format: fmt, decisions: items }, null, 2),
          "application/json",
        );
      $("saveCsv").onclick = () => exportRows(items);
      $("print").onclick = () => {
        document.body.classList.add("printReviews");
        window.print();
        document.body.classList.remove("printReviews");
      };
    };
    $("reviewUser").onchange = filter;
    filter();
  }
  function guard() {
    if (active && $("record")) {
      history.replaceState(null, "", "#workspace/current/" + tab);
      notice("Finish blind review before navigating.");
      return true;
    }
    if (!location.hash.startsWith("#workspace")) blind = false;
    return false;
  }
  return { home, reviews, leave, mount, guard };
})();

