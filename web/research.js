const Research = (() => {
  const cards = Results.cards,
    bench = Results.bench;
  function metrics() {
    const positives = bench.filter((x) => x[2]),
      misses = positives.filter((x) => x[2] !== x[3][0]);
    return (
      '<article><small>Browser workspace · PDF.js</small><h2>How often does the first page match?</h2><div class="two"><div><div class="big">' +
      (positives.length - misses.length) +
      " / " +
      positives.length +
      '</div>Reference page first</div><div><div class="big">' +
      positives.filter((x) => x[3].slice(0, 5).includes(x[2])).length +
      " / " +
      positives.length +
      "</div>Reference page in first five</div></div><p>" +
      bench.filter((x) => !x[2] && x[3].length).length +
      " of " +
      (bench.length - positives.length) +
      " questions without a single target received leads. These include external references. Silence is not evidence of absence.</p><p>Earlier keyword search placed 15 references first and 38 in the first five. Context cues and term weighting improved page location on these same six PDFs. This measures page retrieval, not passage relevance or correct grading. Topics in a document are correlated. Optional semantic search and OCR are excluded.</p><h3>First-page errors</h3>" +
      misses
        .map(([m, t, n, h]) =>
          link(
            "#workspace/" + m + "/" + t,
            byModel(m).name +
              " · " +
              T[t - 1].name +
              " · first " +
              (h[0] || "none") +
              ", target " +
              n,
          ),
        )
        .join(" ") +
      "<details><summary>All 66 rankings</summary>" +
      bench
        .map(
          ([m, t, n, h]) =>
            "<p>" +
            link(
              "#workspace/" + m + "/" + t,
              byModel(m).name + " · " + T[t - 1].name,
            ) +
            " Target " +
            (n || "withhold") +
            " · returned " +
            (h.join(", ") || "none") +
            "</p>",
        )
        .join("") +
      "</details><p>" +
      link("#research", "Check transfer to other publishers") +
      "</p></article>"
    );
  }
  function view() {
    return (
      page(
        "Cross-publisher research",
        "14 additional Markdown cards across ten publisher accounts. Screen all 154 questions separately from the 66 PDF assessments. Open means no qualifying line was coded in this pass. It does not establish an omission or legal obligation.",
      ) +
      "<article><small>Correction check · BLOOM</small><h2>Which results still stand?</h2><p>The " +
      out(url(cards[12], 628), "publisher warning") +
      " says earlier evaluation results were incorrect and released without approval. It does not identify every affected score. Preserve the revision and request the corrected table before using historical numbers to compare systems.</p><p>For " +
      out(url(cards[11], 86), "Falcon") +
      ", English and French are listed together, yet " +
      out(url(cards[11], 106), "the limitations section") +
      " cautions about generalization beyond English. Treat this as a qualification. Ask for language-specific performance and error rates before routing French-language requests.</p></article>" +
      "<article><small>Investigation · release identity</small><h2>Can a model name identify the tested release?</h2><p>OLMo 2 reused names after a tokenization change and retraining. A report keyed only to the name could attach earlier results to a replacement checkpoint. Request the revision, evaluation date and mapping of preview to current weights before relying on the comparison.</p>" +
      out(url(cards[5], 19), "Inspect the update at lines 17-19") +
      "<h3>Do larger language counts mean broader validated access?</h3><p>" +
      out(url(cards[7], 25), "Qwen2.5") +
      " gives a lower bound over 29 languages. " +
      out(url(cards[8], 23), "Qwen3") +
      " groups 100+ languages and dialects. Its " +
      out("https://qwenlm.github.io/blog/qwen3/", "publisher announcement") +
      " lists 119. The two Qwen3 statements are compatible. Counting units differ across generations, and the announcement is not independent validation.</p><p>" +
      out(
        "https://arxiv.org/abs/2610.29926",
        "A separate multilingual QA study",
      ) +
      " evaluates adaptation of Qwen3-8B. Its fine-tuned results cannot verify the base model across that list. For users relying on translation, request per-language results and the exact checkpoint.</p></article>" +
      '<article><h2>Trace a claim</h2><div class="two">' +
      pick(
        "card",
        "Source card",
        cards.map((c, i) => [i, c.model]),
        5,
      ) +
      pick("dimension", "Disclosure question", topicOpts(), 6) +
      '</div><div id="chain"></div><div id="gridCards"></div></article>' +
      "<article><h2>Release timeline</h2><p>Dates come from the pinned cards. Months are intentionally left at their stated precision.</p>" +
      [
        [9, "June 2024", 215],
        [3, "12 Dec 2024", 43],
        [10, "February 2025", 273],
        [2, "16 Apr 2025", 20],
      ]
        .map(
          ([i, d, n]) =>
            '<p class="listitem"><b>' +
            d +
            "</b> · " +
            out(url(cards[i], n), cards[i].model) +
            "</p>",
        )
        .join("") +
      "</article>" +
      "<article><h2>Transfer test · exact line retrieval</h2>" +
      ["holdout", "transfer", "contrast"]
        .map((kind) => {
          const values = cards
            .filter((c) => c.kind === kind)
            .flatMap((c) => c.ranks.filter((x) => x !== null));
          const windows = cards
            .filter((c) => c.kind === kind)
            .flatMap((c) => c.context.filter((x) => x !== null));
          return (
            "<p><b>" +
            (kind === "transfer"
              ? "Seven additional cards"
              : kind === "holdout"
                ? "Three cards after ranking freeze"
                : "Four earlier comparison cards") +
            "</b> · " +
            values.filter((x) => x === 1).length +
            "/" +
            values.length +
            " first, " +
            values.filter((x) => x && x <= 5).length +
            "/" +
            values.length +
            " in the first five. With three-line context, " +
            windows.filter((x) => x === 1).length +
            "/" +
            values.length +
            " first, " +
            windows.filter((x) => x && x <= 5).length +
            "/" +
            values.length +
            " in the first five.</p>"
          );
        })
        .join("") +
      "<p>Falcon, BLOOM and DeepSeek were coded after freezing the ranker at commit 1c933cc and before scoring them. A fourth candidate required authorization and was excluded. The context search uses overlapping three-line windows and additional topic cues. A hit means the reference line falls within the window. This broader target is easier and was developed after inspecting errors. Each raw line was treated as one search unit. This deliberately tests short contexts. Headings and values often split across lines. Weak matches include partial references such as language tags. Uncoded topics are excluded. These are convenience samples with single-pass reference coding, not an independent blind benchmark. Do not pool with page results.</p><p>Direct requires explicit responsive text. Partial includes indirect clues, caveats and incomplete dates. Generic safety evaluations do not answer the catastrophic-risk questions. Publisher websites include product pages. Follow source links to check the surrounding text.</p>" +
      out(
        "https://github.com/Mkp-7/disclosure-atlas/blob/main/data/transfer.json",
        "Pinned source manifest and annotations",
      ) +
      "</article>"
    );
  }
  function url(c, n) {
    return c.resolved_url.replace("/raw/", "/blob/") + "#L" + Math.abs(n);
  }
  function bind() {
    const update = () => {
      const c = cards[+$("card").value],
        i = +$("dimension").value - 1,
        n = c.labels[i],
        r = c.ranks[i];
      $("chain").innerHTML =
        '<div class="pathway"><strong>' +
        esc(c.model) +
        "</strong><span>→</span>" +
        out(
          n ? url(c, n) : c.resolved_url,
          n ? "Line " + Math.abs(n) : "Review card",
        ) +
        "<span>→</span>" +
        tag(n > 0 ? "Direct" : n ? "Partial" : "Open") +
        "</div><p><b>Card-level note</b> · " +
        esc(c.note) +
        '</p><p class="help wrap">Raw line rank · ' +
        (r === null ? "no reference" : r || "miss") +
        " · Context rank · " +
        (r === null ? "no reference" : c.context[i] || "miss") +
        "<br>SHA-256 · " +
        c.sha256 +
        '</p><button id="context">Verify source and find passages</button><div id="contexts" role="status"></div>';
      $("context").onclick = async (e) => {
        const box = $("contexts");
        box.textContent = "Checking pinned source…";
        try {
          const res = await fetch(c.resolved_url, {
              credentials: "omit",
              referrerPolicy: "no-referrer",
            }),
            bytes = await res.arrayBuffer();
          if (
            Array.from(
              new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
              (x) => x.toString(16).padStart(2, "0"),
            ).join("") !== c.sha256
          )
            throw Error();
          const lines = new TextDecoder().decode(bytes).split(/\r?\n/),
            { chunks, hits: ranked } = AtlasRank.markdown(lines),
            hits = ranked[i];
          box.innerHTML =
            (n
              ? '<div class="note wrap"><b>Verified revision · coded line ' +
                Math.abs(n) +
                "</b><p>" +
                esc(lines[Math.abs(n) - 1]) +
                "</p></div>"
              : "") +
            "<h3>Independent search suggestions</h3>" +
            (hits
              .slice(0, 5)
              .map(
                (h) =>
                  '<p class="wrap">' +
                  out(url(c, h.n), "From line " + h.n) +
                  " · " +
                  esc(chunks[h.n - 1].slice(0, 380)) +
                  "</p>",
              )
              .join("") ||
              "No contextual cue found. Check the source directly.");
        } catch {
          box.textContent =
            "Could not verify this revision. Use the pinned source link.";
        }
      };
      $("gridCards").innerHTML =
        '<h3>Source relationships</h3><p class="help">Select a topic to trace it across the source cards. Each connection represents a coded reference. Open questions remain visible below.</p><div class="relations">' +
        T.map(
          (t, k) =>
            '<button data-question="' +
            k +
            '" aria-pressed="' +
            (i === k) +
            '">' +
            esc(t.name) +
            "<br><b>" +
            cards.filter((b) => b.labels[k]).length +
            " / " +
            cards.length +
            "</b></button>",
        ).join("") +
        '</div><div class="branch">' +
        esc(T[i].name) +
        " ↓</div>" +
        "<h3>Compare this question</h3>" +
        cards
          .map(
            (b, j) =>
              '<button class="topicJump" data-select="' +
              j +
              '">' +
              esc(b.model) +
              tag(
                b.labels[i] > 0 ? "Direct" : b.labels[i] ? "Partial" : "Open",
              ) +
              "</button>",
          )
          .join("");
      $("gridCards")
        .querySelectorAll("[data-question]")
        .forEach(
          (btn, k) =>
            (btn.onclick = () => {
              $("dimension").value = k + 1;
              update();
              $("dimension").focus();
            }),
        );
      $("gridCards")
        .querySelectorAll("[data-select]")
        .forEach(
          (b, j) =>
            (b.onclick = () => {
              $("card").value = j;
              update();
              $("card").focus();
            }),
        );
    };
    $("card").onchange = $("dimension").onchange = update;
    update();
  }
  return { metrics, view, bind };
})();
