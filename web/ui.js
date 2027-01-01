"use strict";
const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
const demo = !!window.snapshot,
  grades = ["Direct", "Partial", "Open"],
  colors = ["#098675", "#de922a", "#5875dc"],
  symbols = ["✓", "◐", "?"];
let D,
  M,
  R,
  T,
  J,
  route,
  params,
  toastTimer,
  timer = null;
const icons = [
  "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  "M4 4h16v16H4z M8 9h8 M8 13h6 M8 17h4",
  "M3 4h18v16H3z M9 4v16 M15 4v16 M3 10h18 M3 15h18",
  "M3 19h18 M6 15V9 M12 15V3 M18 15V6",
  "M16 16l5 5 M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0",
  "M3 5h6l3 3h9v12H3z",
  "M3 12h4l3-8 4 16 3-8h4",
  "M4 4h12v16H4z M8 8h4 M8 12h4 M20 7v10",
  "M4 20h16 M12 3v12 M7 10l5 5 5-5",
];
const tabs = [
  "Overview",
  "Findings",
  "Matrix",
  "Compare",
  "Evidence",
  "Sources",
  "Evaluation",
  "Methodology",
  "Reports",
];
const hosted = demo && location.protocol !== "file:";
if (hosted) {
  tabs.push("Workspace", "Reviews", "Research");
  icons.push(
    "M4 3h16v18H4Z M8 3v18 M11 8h6 M11 12h5",
    "M4 4h16v16H4z M7 12l3 3 7-7",
    "M4 20V8h4v12z M11 20V4h4v16z M18 20V11h3v9z",
  );
}
function icon(i) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    icons[i] +
    '"/></svg>'
  );
}
function go(h) {
  if (location.hash === "#" + h) render();
  else location.hash = h;
}
function tag(g) {
  return (
    '<span class="tag ' +
    g +
    '">' +
    symbols[grades.indexOf(g)] +
    " " +
    g +
    "</span>"
  );
}
function count(list, g) {
  return list.filter((r) => r.grade === g).length;
}
function pct(n, d) {
  return d ? ((100 * n) / d).toFixed(1) + "%" : "-";
}
function link(h, t, cls = "btn") {
  return '<a class="' + cls + '" href="' + h + '">' + t + "</a>";
}
function out(h, t) {
  return (
    '<a target="_blank" rel="noopener noreferrer" href="' +
    esc(h) +
    '">' +
    t +
    " ↗</a>"
  );
}
function page(title, sub, kicker = "Disclosure Atlas") {
  return (
    "<small>" + kicker + "</small><h1>" + title + "</h1><p>" + sub + "</p>"
  );
}
function pick(id, label, options, val, change = "") {
  return (
    "<label>" +
    label +
    '<select id="' +
    id +
    '" onchange="' +
    change +
    '">' +
    options
      .map(
        ([k, v]) =>
          '<option value="' +
          esc(k) +
          '" ' +
          (String(k) === String(val) ? "selected" : "") +
          ">" +
          esc(v) +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
const byModel = (m) => M.find((v) => v.id === m),
  modelOpts = () => M.map((m) => [m.id, m.name]),
  topicOpts = () => T.map((t, i) => [i + 1, t.name]),
  row = (m, j) => R.find((r) => r.model === m && r.topic === +j),
  key = (r) => "#evidence/" + r.id;
function notice(t) {
  clearTimeout(toastTimer);
  $("toast").textContent = t;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => ($("toast").hidden = true), 4000);
}
function chart(list) {
  let a = grades.map((g) => count(list, g)),
    sum = list.length;
  return (
    '<div class="track" role="img" aria-label="' +
    grades.map((g, i) => a[i] + " " + g).join(", ") +
    '">' +
    a
      .map(
        (n, i) =>
          '<i title="' +
          n +
          " " +
          grades[i] +
          '" style="width:' +
          (100 * n) / sum +
          "%;background:" +
          colors[i] +
          '"></i>',
      )
      .join("") +
    "</div>"
  );
}
function illustration() {
  return (
    '<svg viewBox="0 0 350 244" aria-hidden="true"><defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1" fill="#94c5fc" opacity=".34"/></pattern></defs><rect width="350" height="244" fill="url(#dots)"/>' +
    [2, 1, 0]
      .map(
        (n) =>
          '<g transform="translate(175 ' +
          (93 + n * 34) +
          ')"><path d="M-118 0L0 -58L118 0V7L0 65L-118 7Z" fill="' +
          ["#a0b9ee", "#209983", "#3768da"][n] +
          '"/><path d="M-118 0L0 -58L118 0L0 58Z" fill="' +
          ["#eff6ff", "#68dcc3", "#6795ff"][n] +
          '"/></g>',
      )
      .join("") +
    '<g transform="matrix(1 -.49 1 .49 92 93)"><rect width="57" height="9" fill="#274e90" rx="3"/><path stroke="#a9c1ef" stroke-width="5" d="M0 22H86 M0 34H70 M0 46H50"/><circle cx="80" cy="66" r="22" fill="#118570"/><path d="M68 65l9 9 16-18" fill="none" stroke="white" stroke-width="5"/></g></svg>'
  );
}
function findings() {
  let group = (n) => R.filter((r) => r.topic === n),
    first = (n, g) => group(n).find((r) => !g || r.grade === g);
  return [
    [
      "Which languages can users rely on?",
      count(group(4), "Open") +
        " of " +
        M.length +
        " cards left support unresolved. Multilingual test results describe evaluation coverage.",
      "Request dated support lists for each product and region.",
      first(4),
    ],
    [
      "When did access begin?",
      group(3).filter((r) => r.related).length +
        " dated notices match their cover dates. The first production deployment remains uncertain.",
      "Check release logs for exact timestamps, model identifiers and access channels.",
      first(3),
    ],
    [
      "Who tested the models?",
      count(group(10), "Partial") +
        " cards acknowledge outside testing. The introductory passages leave the scope of the work unclear.",
      "Trace each named evaluator to a task, a model version and a report.",
      first(10),
    ],
    [
      "Do support links let users make contact?",
      count(group(2), "Direct") +
        " cards give explicit contact directions. Another support link describes safeguards.",
      "Follow the links and verify whether a person can send a message.",
      first(2, "Open") || first(2),
    ],
    [
      "Can users tell what comes out?",
      count(group(5), "Direct") +
        " cards explicitly identify text-only output. Input types and tool calls are separate issues.",
      "Record the actual output statement before interpreting benchmark results.",
      first(5),
    ],
    [
      "What safeguards are claimed?",
      count(group(11), "Direct") +
        " cards describe safeguards. A description alone cannot establish how well those measures work.",
      "Request outcome measures and an explanation of excluded cases.",
      first(11),
    ],
  ];
}
function highlights() {
  return findings()
    .slice(0, 3)
    .map(
      ([title, t, _, r], i) =>
        '<a class="finding" href="' +
        key(r) +
        '"><span class="num">0' +
        (i + 1) +
        "</span><div><h3>" +
        title +
        "</h3><p>" +
        t +
        "</p></div><b>↗</b></a>",
    )
    .join("");
}
function overview() {
  let a = (100 * D.counts.Direct) / R.length,
    b = a + (100 * D.counts.Partial) / R.length;
  return (
    '<div class="hero">' +
    illustration() +
    "<small>Historical study &nbsp; / &nbsp; " +
    M[0].date.slice(0, 7) +
    " - " +
    M.at(-1).date.slice(0, 7) +
    "</small><h1>AI disclosure review</h1><p>" +
    M.length +
    " system cards, " +
    D.total.toLocaleString("en-US") +
    " pages and " +
    T.length +
    ' disclosure topics. See which claims the sources support and where a follow-up is needed.</p><div class="actions">' +
    (hosted
      ? link("#workspace", "Analyze a PDF &nbsp; →") +
        link("#research", "Explore 14 more cards", "textlink")
      : link("#findings", "Explore findings &nbsp; →")) +
    link("#methodology", "How we assessed evidence", "textlink") +
    "</div></div>" +
    '<div class="grid"><article class="fill"><div class="line"><h2>Priority findings</h2>' +
    link("#findings", "View all →", "push") +
    "</div>" +
    highlights() +
    '</article><article class="fill"><h2>Evidence strength</h2><p class="help">Source support for each narrow question</p><div class="ring" style="background:conic-gradient(' +
    colors[0] +
    " " +
    a +
    "%," +
    colors[1] +
    " 0 " +
    b +
    "%," +
    colors[2] +
    ' 0)"><div><b class="big">' +
    R.length +
    '</b><span class="muted">assessments</span></div></div>' +
    grades
      .map(
        (g, i) =>
          '<div class="statline"><i style="background:' +
          colors[i] +
          '"></i>' +
          link("#findings/0/" + g, g, "") +
          '<b class="push">' +
          D.counts[g] +
          '</b><span class="muted">' +
          pct(D.counts[g], R.length) +
          "</span></div>",
      )
      .join("") +
    "</article></div>" +
    '<div class="two"><article class="fill"><div class="line"><h2>Evidence by card</h2>' +
    link("#compare", "Compare →", "push") +
    "</div>" +
    M.map(
      (m) =>
        '<div class="stats"><b style="text-align:left">' +
        m.name +
        "</b>" +
        chart(R.filter((r) => r.model === m.id)) +
        "<span>" +
        m.date +
        "</span></div>",
    ).join("") +
    '<p class="help">Publication order. Each bar covers the same topics. Grades describe evidence, not safety.</p></article><article><h2>What the study can establish</h2><p>These cards predate January 2027. The study checks public statements and records open questions. It makes no determination about legal coverage or compliance.</p><p>AI-assisted assessments are separate from reviewer decisions. The sources include ' +
    M.length +
    " announcements and " +
    D.contrasts.length +
    ' additional cards for language comparisons.</p><div class="actions">' +
    link("#sources", "Inspect sources") +
    link("#evaluation", "Check search quality") +
    "</div></article></div>"
  );
}
function list(r) {
  return (
    '<a class="listitem" href="' +
    key(r) +
    '"><div class="line">' +
    tag(r.grade) +
    "<strong>" +
    r.field +
    '</strong><span class="muted push">' +
    r.name +
    " &nbsp; · &nbsp; " +
    (r.role === "announcement" ? "Announcement" : "p. " + r.page) +
    " ↗</span></div><p>" +
    esc(r.reason) +
    "</p></a>"
  );
}
function allFindings() {
  let [t = "0", g = "All", m = "all"] = params;
  const change = "go('findings/'+topic.value+'/'+grade.value+'/'+model.value)";
  const sel = R.filter(
    (r) =>
      (+t === 0 || r.topic === +t) &&
      (g === "All" || r.grade === g) &&
      (m === "all" || r.model === m),
  );
  return (
    page(
      "Findings",
      "Open a source assessment to see the passage, reasoning and next question.",
    ) +
    (params.length
      ? ""
      : '<div class="two">' +
        findings()
          .map(
            ([h, p, a, r]) =>
              '<article class="fill"><h2>' +
              h +
              "</h2><p>" +
              p +
              "</p><strong>Follow-up</strong><p>" +
              a +
              "</p>" +
              link("#findings/" + r.topic, "See all cards →", "") +
              "</article>",
          )
          .join("") +
        "</div>") +
    '<div class="pick">' +
    pick("topic", "Topic", [[0, "All topics"], ...topicOpts()], t, change) +
    pick(
      "grade",
      "Assessment",
      [["All", "All grades"], ...grades.map((x) => [x, x])],
      g,
      change,
    ) +
    pick("model", "Card", [["all", "All cards"], ...modelOpts()], m, change) +
    "</div><article><h2>" +
    sel.length +
    " assessments</h2>" +
    sel.map(list).join("") +
    "</article>"
  );
}
function matrix() {
  const cell = (r) =>
    '<a class="tag ' +
    r.grade +
    '" aria-label="' +
    r.name +
    " " +
    r.field +
    " " +
    r.grade +
    '" href="' +
    key(r) +
    '">' +
    symbols[grades.indexOf(r.grade)] +
    " " +
    r.grade +
    "</a>";
  return (
    page(
      "Evidence matrix",
      "Select a grade to inspect its source. Direct means a narrow statement is explicit. Partial needs context. Open means the question is unresolved.",
    ) +
    '<article class="desktop scroll"><table class="matrix"><thead><tr><th>Topic</th>' +
    M.map((m) => '<th scope="col">' + m.name + "</th>").join("") +
    "</tr></thead><tbody>" +
    T.map(
      (t, i) =>
        '<tr><th scope="row">' +
        t.name +
        "</th>" +
        M.map((m) => "<td>" + cell(row(m.id, i + 1)) + "</td>").join("") +
        "</tr>",
    ).join("") +
    '</tbody></table></article><div class="mobile stack">' +
    T.map(
      (t, i) =>
        "<article><h2>" +
        t.name +
        "</h2>" +
        M.map(
          (m) =>
            '<div class="line" style="justify-content:space-between;margin-top:10px">' +
            m.name +
            cell(row(m.id, i + 1)) +
            "</div>",
        ).join("") +
        "</article>",
    ).join("") +
    "</div>"
  );
}
function compare() {
  let a = byModel(params[0]) || M[0],
    b =
      byModel(params[1]) ||
      M.filter((m) => m.id.split("-")[0] === a.id.split("-")[0]).at(-1);
  const change = "go('compare/'+left.value+'/'+right.value)";
  let comp = T.map((t, i) => [row(a.id, i + 1), row(b.id, i + 1)]);
  return (
    page(
      "Compare disclosures",
      "Compare source language and assessments. A change in documentation does not establish a change in the underlying product.",
    ) +
    '<div class="pick">' +
    pick("left", "Earlier selection", modelOpts(), a.id, change) +
    pick("right", "Later selection", modelOpts(), b.id, change) +
    "</div>" +
    "<article><h2>" +
    comp.filter(([x, y]) => x.grade !== y.grade).length +
    " grade differences</h2><p>Expand a topic to see both records. Differences appear first.</p>" +
    comp
      .sort(
        ([x, y], [v, w]) =>
          Number(v.grade !== w.grade) - Number(x.grade !== y.grade),
      )
      .map(
        (pair) =>
          "<details><summary>" +
          pair[0].field +
          " &nbsp; " +
          tag(pair[0].grade) +
          " → " +
          tag(pair[1].grade) +
          '</summary><div class="two">' +
          pair
            .map(
              (r) =>
                "<div><h3>" +
                r.name +
                " · " +
                r.date +
                "</h3>" +
                passage(r) +
                list(r) +
                "</div>",
            )
            .join("") +
          "</div></details>",
      )
      .join("") +
    "</article><br><article><h2>Consecutive releases within each family</h2>" +
    D.comparisons
      .filter((r) => r.grade !== r.prior_grade)
      .map(
        (r) =>
          "<p>" +
          link(
            "#compare/" + r.previous + "/" + r.model,
            byModel(r.previous).name + " → " + byModel(r.model).name,
            "",
          ) +
          " · " +
          T[r.topic - 1].name +
          " · " +
          r.prior_grade +
          " → " +
          r.grade +
          "</p>",
      )
      .join("") +
    '<p class="muted">' +
    D.comparisons.length +
    " pairs tested. Only grade changes appear here.</p></article><br>" +
    contrasts()
  );
}
function contrasts() {
  return (
    "<article><h2>How other cards describe language support</h2><p>These additional publishers use different reporting units. Compare wording rather than ranking the number of languages.</p>" +
    D.contrasts
      .map(
        (c) =>
          '<div class="listitem"><h3>' +
          c.form +
          "</h3><p>" +
          c.note +
          "</p>" +
          out(c.source, c.model + " · line " + c.line) +
          " &nbsp; “" +
          esc(c.anchor) +
          "”</div>",
      )
      .join("") +
    "</article>"
  );
}

function passage(r) {
  let m = byModel(r.model);
  return (
    (r.role === "announcement"
      ? ""
      : "<blockquote>" +
        (demo
          ? "Locate “" + esc(r.anchor) + "” on page " + r.page
          : esc(r.excerpt).replace(
              esc(r.anchor),
              "<mark>" + esc(r.anchor) + "</mark>",
            )) +
        "</blockquote>") +
    (r.trace
      ? '<div class="note"><strong>' +
        r.trace_type +
        "</strong><p>" +
        r.trace +
        "</p>" +
        out(
          (demo ? m.url : "/pdf/" + m.id) + "#page=" + r.trace_page,
          "Second passage · p. " + r.trace_page,
        ) +
        "</div>"
      : "") +
    (r.related
      ? "<p>" +
        out(m.notice, "Announcement · " + m.published) +
        "<br>“" +
        esc(r.role === "paired" ? m.availability : m.example) +
        "”</p>"
      : "")
  );
}
function choices(r) {
  return (
    '<div class="pick">' +
    pick(
      "edition",
      "System card",
      modelOpts(),
      r.model,
      "go('evidence/'+edition.value+'_'+subject.value)",
    ) +
    pick(
      "subject",
      "Disclosure topic",
      topicOpts(),
      r.topic,
      "go('evidence/'+edition.value+'_'+subject.value)",
    ) +
    "</div>"
  );
}
let active, viewPage;
window.addEventListener("keydown", (event) => {
  if (
    route !== "evidence" ||
    !event.altKey ||
    !["ArrowUp", "ArrowDown"].includes(event.key)
  )
    return;
  event.preventDefault();
  const next =
    (R.indexOf(active) + (event.key === "ArrowDown" ? 1 : -1) + R.length) %
    R.length;
  go("evidence/" + R[next].id);
});
function traceContext(r) {
  const b = D.benchmark.find((x) => x.id === r.id);
  const related = M.map((m) => {
    const other = row(m.id, r.topic);
    return (
      '<a class="tag ' +
      other.grade +
      (r.id === other.id ? " selected" : "") +
      '" href="' +
      key(other) +
      '">' +
      m.name +
      " · " +
      other.grade +
      "</a>"
    );
  }).join("");
  return (
    '<article><h2>Same question across releases</h2><nav class="record-nav" aria-label="Other evidence records">' +
    related +
    "</nav><details><summary>How did search perform on this question?</summary><p>Reference · " +
    (b.target ? "PDF page " + b.target : "Withhold a single-page answer") +
    "</p>" +
    Object.entries(b.retrieval)
      .map(
        ([method, v]) =>
          "<p>" + method + " · " + (v.join(", ") || "withheld") + "</p>",
      )
      .join("") +
    "<p>Ranked pages are search suggestions. The published assessment uses a separate reference record.</p></details></article>"
  );
}
function evidence() {
  const r = (active =
    R.find((v) => v.id === params[0]) || R.find((v) => v.topic === 4));
  let m = byModel(r.model),
    t = T[r.topic - 1],
    idx = R.indexOf(r);
  viewPage = r.page;
  let content =
    '<article><div class="line">' +
    tag(r.grade) +
    '<small>AI-assisted assessment</small></div><h2 style="margin-top:12px">' +
    r.field +
    "</h2><p>" +
    esc(r.reason) +
    '</p><div class="muted">§ 1421(' +
    t.section.replace("3", "3)") +
    " · " +
    t.scope +
    "</div>" +
    passage(r) +
    (r.role === "counterexample"
      ? '<p class="warn">Counterexample. This passage looks relevant but does not answer the question.</p>'
      : "") +
    '<div class="line">' +
    out(
      demo ? r.source : "/pdf/" + m.id + "#page=" + r.page,
      r.role === "announcement" ? "Companion cover" : "PDF page " + r.page,
    ) +
    link("#findings/" + r.topic, "All cards →", "push") +
    (hosted
      ? link(
          "#workspace/" + r.model + "/" + r.topic,
          "Open PDF & review",
          "btn primary",
        )
      : "") +
    "</div></article>";
  let nav =
    '<div class="line">' +
    link(key(R[(idx + R.length - 1) % R.length]), "← Previous") +
    link(key(R[(idx + 1) % R.length]), "Next →") +
    link("#matrix", "Matrix", "push") +
    "</div>";
  if (demo)
    return (
      page(
        "Evidence explorer",
        "Open a cited source to check the wording. Use Next to follow the review sequence.",
      ) +
      choices(r) +
      '<div class="stack">' +
      content +
      nav +
      traceContext(r) +
      "</div>"
    );
  return (
    page(
      "Evidence explorer",
      "Check the original page, compare it with the assessment and record your own conclusion. Alt + ↑ or ↓ changes the record.",
    ) +
    choices(r) +
    '<div class="two"><div class="stack">' +
    nav +
    content +
    '<button class="mobile" onclick="document.getElementById(\'viewer\').scrollIntoView()">Jump to page preview ↓</button><article><h2>Search this card</h2><form class="pick" onsubmit="searchText(event)"><input aria-label="Exact phrase" id="phrase" maxlength="150" placeholder="Find an exact phrase" required><button>Find</button></form><div id="results" aria-live="polite"></div><p class="help">Filtered candidates · ' +
    (r.suggestions
      .map((n) => '<button onclick="showPage(' + n + ')">' + n + "</button>")
      .join(" ") || "No PDF suggestion") +
    "</p></article>" +
    traceContext(r) +
    reviewForm(r) +
    "</div>" +
    '<article class="doc" id="viewer"><div class="line"><button aria-label="Previous page" onclick="showPage(viewPage-1)">←</button><input id="pg" aria-label="Page" style="width:78px" type="number" min="1" max="' +
    m.pages +
    '" value="' +
    r.page +
    '" onchange="showPage(+this.value)"> / ' +
    m.pages +
    '<button aria-label="Next page" onclick="showPage(viewPage+1)">→</button><button onclick="cite()">Cite</button></div><img alt="Source page. Open the PDF link for selectable text." id="preview"><div id="pageLink"></div></article></div>'
  );
}
function showPage(n) {
  viewPage = Math.max(
    1,
    Math.min(byModel(active.model).pages, Math.floor(n) || 1),
  );
  $("pg").value = viewPage;
  $("preview").src =
    "/image/" + active.model + "/" + viewPage + "?key=" + active.id;
  $("pageLink").innerHTML = out(
    "/pdf/" + active.model + "#page=" + viewPage,
    "Open PDF · page " + viewPage,
  );
  $("preview").closest("article").scrollTop = 0;
}
async function searchText(e) {
  e.preventDefault();
  let r = active,
    h = await fetch(
      "/search/" +
        r.model +
        "?q=" +
        encodeURIComponent($("phrase").value.trim()),
    );
  if (!h.ok) return notice("Enter a search phrase.");
  let results = await h.json();
  if (active !== r || !$("results")) return;
  $("results").innerHTML =
    results.length +
    " matching pages" +
    results
      .map(
        (x) =>
          '<div class="listitem"><button onclick="showPage(' +
          x.page +
          ");document.getElementById('pg').focus()\">Page " +
          x.page +
          "</button><p>" +
          esc(x.text) +
          "</p></div>",
      )
      .join("");
}
function cite() {
  $("citation").value = viewPage;
  draft();
  $("citation").focus();
}
function draftKey() {
  return "atlas-" + D.version + "-" + active.id;
}
function draft() {
  localStorage.setItem(
    draftKey(),
    JSON.stringify(Object.fromEntries(new FormData($("review")))),
  );
  $("saved").textContent = "Draft stored on this device";
}
function formValues(x) {
  for (let k of ["reviewer", "page", "note", "grade"])
    $("review").elements.namedItem(k).value = x[k] || "";
}
function reviewForm(r) {
  let events = J.events.filter((e) => e.item === r.id);
  return (
    '<article><h2>Reviewer record</h2><p>Saved judgments stay separate from study grades. Use a unique reviewer alias. Drafts are local to this browser and item.</p><form class="stack" id="review" oninput="draft()" onsubmit="save(event)"><label>Reviewer alias<input name="reviewer" maxlength="40" required pattern="[a-zA-Z0-9 ._\\-]+"></label><label>Decision<select name="grade" required><option value="">Choose a grade</option><option>Direct</option><option>Partial</option><option>Open</option><option>Withdrawn</option></select></label><label>Physical PDF page<input id="citation" name="page" type="number" min="1" max="' +
    byModel(r.model).pages +
    '"></label><label>Rationale and secondary references<textarea name="note" rows="4" required minlength="3" maxlength="3000"></textarea></label><p class="help">Direct and Partial need a page. Choose Withdrawn to retract your latest decision.</p><button class="primary">Save decision</button> <span class="help" id="saved" role="status"></span></form><hr><h3>Optional timing trial</h3><p class="help">Start before opening a task. Manual opens only the PDF until you return. Saving ends the timer. Use distinct tasks to avoid recall.</p><div class="line"><button onclick="startTrial(0)">Manual</button><button onclick="startTrial(1)">Assisted</button><button onclick="timer=null;notice(\'Timer off\')">Stop</button></div><hr><h3>History · ' +
    events.length +
    "</h3>" +
    events
      .map(
        (e) =>
          "<details><summary>" +
          esc(e.reviewer) +
          " · " +
          e.grade +
          " · " +
          esc(e.created.slice(0, 16)) +
          ' UTC</summary><p class="wrap">' +
          esc(e.note) +
          '</p><button onclick="restore(' +
          e.seq +
          ')">Restore as draft</button></details>',
      )
      .join("") +
    "</article>"
  );
}
function startTrial(i) {
  timer = { start: Date.now(), mode: i ? "Assisted" : "Manual" };
  if (!i) window.open("/pdf/" + active.model, "_blank", "noopener");
  notice(timer.mode + " timer started");
}
function restore(id) {
  formValues(J.events.find((e) => e.seq === id));
  draft();
}
async function save(e) {
  e.preventDefault();
  let d = Object.fromEntries(new FormData(e.target));
  d.page = +d.page || null;
  if (!d.page && ["Direct", "Partial"].includes(d.grade))
    return notice("Add a page for this decision.");
  if (timer) {
    d.mode = timer.mode;
    d.seconds = (Date.now() - timer.start) / 1000;
  }
  let r = await fetch("/save/" + active.id, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Atlas": "local" },
    body: JSON.stringify(d),
  });
  if (!r.ok)
    return notice(
      "Check the alias, rationale and page. Your draft is still available.",
    );
  J = await r.json();
  localStorage.removeItem(draftKey());
  timer = null;
  render();
  $("review").scrollIntoView({ block: "center" });
  notice("Decision recorded. Prior versions preserved.");
}
function sources() {
  return (
    page(
      "Source library",
      D.sources.length +
        " public records. The study preserves source fingerprints and keeps subsequent revisions separate.",
    ) +
    '<div class="stack">' +
    M.map(
      (m) =>
        '<article><div class="line"><h2>' +
        m.name +
        '</h2><span class="tag">' +
        m.pages +
        ' pages</span><span class="muted push">' +
        m.date +
        "</span></div><p>" +
        out(m.url, "System card") +
        " &nbsp; · &nbsp; " +
        out(m.notice, "Availability notice") +
        " &nbsp; · &nbsp; " +
        link("#evidence/" + m.id + "_3", "Date comparison", "") +
        "</p><details><summary>Source fingerprints</summary>" +
        D.sources
          .filter((s) => s.model === m.id)
          .map(
            (s) =>
              "<p>" +
              s.kind +
              " · SHA-256<br><code>" +
              esc(s.sha256) +
              "</code></p>",
          )
          .join("") +
        "</details></article>",
    ).join("") +
    contrasts() +
    (demo
      ? ""
      : "<article><h2>Revision monitor</h2>" +
        monitor() +
        '<hr><h3>Compare a candidate PDF</h3><p>Select a trusted public document up to 32 MB. The tool stages extracted text locally. It compares exact normalized page content and preserves the original study.</p><div class="pick">' +
        pick("base", "Baseline", modelOpts(), M[0].id) +
        '<input aria-label="New PDF" type="file" id="newPdf" accept="application/pdf"><button onclick="stage()">Check revision</button></div><p role="status" id="stageResult"></p></article>') +
    "</div>"
  );
}
function monitor() {
  const d = D.monitor;
  if (!d)
    return "<p>Run python run.py --monitor to refresh the local snapshot.</p>";
  return (
    "<p>Last scan · " +
    esc(d.checked.slice(0, 16)) +
    " UTC. " +
    d.checks.filter((x) => x.state === "Unchanged").length +
    " of " +
    d.checks.length +
    " sources matched. Run python run.py --monitor to refresh.</p><details><summary>Snapshot checks</summary>" +
    d.checks
      .map(
        (c) =>
          "<p>" +
          esc(c.model) +
          " · " +
          esc(c.kind) +
          " · " +
          esc(c.state) +
          (c.changed_units != null
            ? " · " + c.changed_units + " added units"
            : "") +
          "</p>",
      )
      .join("") +
    "</details><details><summary>" +
    d.candidates.length +
    " untracked catalog links</summary><p>Catalog entries may include older reports. Inspect before adding.</p>" +
    d.candidates
      .filter((u) => u.startsWith("https://"))
      .map(
        (u) => '<p class="wrap">' + out(u, esc(u.split("/").at(-1))) + "</p>",
      )
      .join("") +
    "</details>"
  );
}
async function stage() {
  let f = $("newPdf").files[0];
  if (!f || f.size > 32 * 1024 * 1024)
    return notice("Choose a PDF under 32 MB.");
  $("stageResult").textContent = "Comparing pages…";
  let r = await fetch("/stage/" + $("base").value, {
    method: "POST",
    headers: { "X-Atlas": "local" },
    body: f,
  });
  if (!r.ok) {
    $("stageResult").textContent =
      "Unable to extract this PDF. Check the file and local OCR configuration.";
    return;
  }
  let d = await r.json();
  $("stageResult").textContent =
    d.pages +
    " pages · " +
    d.added.length +
    " new or changed · " +
    d.removed.length +
    " removed or replaced. New page numbers: " +
    (d.added.join(", ") || "none");
}

function evaluation() {
  let a = D.metrics.at(-1);
  return (
    page(
      "Retrieval evaluation",
      "Development benchmark across " +
        T.length +
        " topics. The reference labels were prepared with access to the same cards. The scores describe this corpus only.",
    ) +
    (hosted
      ? Research.metrics() + "<h2>Python pipeline · separate baseline</h2>"
      : "") +
    '<div class="metrics">' +
    D.metrics
      .map(
        (v) =>
          '<article class="fill"><small>' +
          v.method +
          '</small><div class="big">' +
          v.first +
          " / " +
          v.positive +
          '</div><p>Reference page ranked first</p><div class="track"><i style="width:' +
          pct(v.first, v.positive) +
          ';background:#087c6e"></i></div><p>' +
          v.hit +
          " in the first five<br>" +
          v.false +
          " / " +
          v.negative +
          ' unwanted suggestions</p><p class="help">' +
          v.shown +
          " lists returned · " +
          pct(v.first, v.shown) +
          " exact first hits among returns</p></article>",
      )
      .join("") +
    "</div>" +
    '<article style="margin-top:18px"><h2>Where the filtered search misses</h2><p>A reference page is a single labeled passage. Other pages may also be useful. The negative set includes unresolved questions, paired evidence and announcement-only answers.</p>' +
    T.map((t, i) => {
      let group = D.benchmark.filter((r) => r.topic === i + 1),
        pos = group.filter((v) => v.target),
        hits = pos.filter((b) => b.retrieval.Filtered[0] === b.target).length;
      return (
        "<details><summary>" +
        t.name +
        " · " +
        (pos.length
          ? hits + "/" + pos.length + " first"
          : "No positive PDF labels") +
        "</summary>" +
        group
          .map(
            (b) =>
              "<p>" +
              link("#evidence/" + b.id, byModel(b.model).name, "") +
              " · reference " +
              (b.target || "withhold") +
              " · returned " +
              (b.retrieval.Filtered.join(", ") || "withheld") +
              "</p>",
          )
          .join("") +
        "</details>"
      );
    }).join("") +
    '<p class="note">The filter uses topic wording tuned on these materials. Avoid extrapolating the ' +
    (a.negative - a.false) +
    " successful abstentions to unfamiliar formats.</p></article><br><article><h2>Transfer check · language phrasing</h2><p>" +
    D.contrasts.filter((c) => c.detected === c.explicit).length +
    " of " +
    D.contrasts.length +
    " additional lines matched the explicit-support labels. This checks one rule on selected passages, not whole-document accuracy.</p>" +
    D.contrasts
      .map(
        (c) =>
          "<p>" +
          c.model +
          " · expected " +
          (c.explicit ? "support" : "context") +
          " · " +
          (c.detected ? "triggered" : "withheld") +
          "</p>",
      )
      .join("") +
    "</article>" +
    (demo
      ? ""
      : "<br><article><h2>Local pilot</h2><p><a href='/pilot' target='_blank'>Open blind task screen ↗</a> · <a href='/reports/pilot.md'>Pilot instructions</a></p><p>" +
        J.reviewed +
        " distinct records with active decisions. " +
        (J.pairs
          ? J.agreements +
            "/" +
            J.pairs +
            " matching pairs (" +
            pct(J.agreements, J.pairs) +
            ")"
          : "No paired decisions yet.") +
        " Aliases do not establish independence.</p>" +
        Object.entries(J.timing)
          .map(
            ([m, x]) =>
              "<p>" +
              m +
              " · " +
              x.n +
              " trials · median " +
              (x.median === null ? "pending" : x.median + " seconds") +
              "</p>",
          )
          .join("") +
        "<p>Uncontrolled sessions include reading and note time. Do not infer time savings without comparable assignments.</p>" +
        link("/journal.csv", "Export review log") +
        "</article>")
  );
}
function method() {
  return (
    page(
      "Methodology",
      "The unit of analysis is one disclosure topic for one system card. Assessment grades refer to the available evidence for that question.",
    ) +
    '<div class="stack"><article><h2>Evidence standards</h2><p>' +
    tag("Direct") +
    " The source explicitly states the narrow fact. A reported measure may still be ineffective.</p><p>" +
    tag("Partial") +
    " Evidence requires another source, a missing detail or an inference.</p><p>" +
    tag("Open") +
    " The inspected evidence leaves the question unresolved. The linked passage illustrates the ambiguity.</p><p>AI-assisted annotations identify passages and supply interpretations. Automated checks confirm the cited words occur on the stated page. No independent adjudication is claimed.</p></article>" +
    "<article><h2>Scope and exclusions</h2><p>These historical releases predate the January 2027 effective date. Eligibility remains undetermined. The statutory model threshold exceeds 10²⁶ training operations including specified later modifications. The large-developer test adds prior-year gross revenues above $500 million with affiliates. The study does not establish either gate.</p><p>Seven topics concern frontier developers, with four additional topics for large developers. Check new deployments, substantial changes, timing and permissible redactions separately. The study excludes private incident reports and does not assign violations.</p>" +
    out("https://www.nysenate.gov/legislation/laws/GBS/1420", "Definitions") +
    " · " +
    out(
      "https://www.nysenate.gov/legislation/laws/GBS/1421",
      "Transparency requirements",
    ) +
    "</article>" +
    "<article><h2>How search works</h2><p>The interactive workspace scans extracted text for topic phrases and literal queries. Candidate pages are suggestions. It generates no automatic compliance decisions. Use the original PDF to verify each lead. On GitHub Pages, Scan page runs local OCR for English, Spanish or French. Verify its text against the image. Search by meaning compares English passages with MiniLM. Neither optional tool contributes to the benchmark.</p><p>The separate Python benchmark uses a different search method. Each PDF is divided into 96-word windows with 24 words of overlap. Keyword overlap and word-level TF-IDF rank passages. Only the top five distinct pages per query survive. A final cue check can withhold all results. A reviewer can search every page independently.</p><p>We dropped the latent semantic component after it failed to improve first-place retrieval on the original two-section pilot. The new filter prioritizes avoiding unsupported suggestions. It may miss paraphrases.</p><p>Exact SHA-256 fingerprints pin PDF and Markdown inputs. Web notices have preserved observations and dated fingerprints. The catalog monitor flags changes without modifying research.</p></article></div>"
  );
}
function reports() {
  return (
    page(
      "Reports & data",
      "Study reports contain public research only. Export your own decisions from Reviews in the online edition.",
    ) +
    (demo
      ? '<div class="actions">' +
        link(
          "https://github.com/Mkp-7/disclosure-atlas",
          "View repository ↗",
        ) +
        '<button onclick="downloadData()">Export public JSON</button></div><div class="two">' +
        [
          ["memo.pdf", "Executive memo", "Decisions and follow-up requests"],
          [
            "analysis.pdf",
            "Research report",
            "Observations, methods and citations",
          ],
          [
            "technical.pdf",
            "Technical review",
            "Design decisions and error analysis",
          ],
          [
            "screening.csv",
            "Evidence register",
            "Download grades and source links",
          ],
          [
            "benchmark.csv",
            "Evaluation data",
            "Page references and retrieval results",
          ],
          [
            "walkthrough.mp4",
            "Guided tour",
            "Captioned three-minute walkthrough",
          ],
        ]
          .map(
            ([f, t, d]) =>
              "<article><h2>" +
              t +
              "</h2><p>" +
              d +
              "</p>" +
              out(
                "https://github.com/Mkp-7/disclosure-atlas/" +
                  (f.endsWith(".pdf") ? "blob" : "raw") +
                  "/main/reports/" +
                  f,
                "Open " + f.split(".").at(-1).toUpperCase(),
              ) +
              "</article>",
          )
          .join("") +
        "</div>"
      : '<div class="two">' +
        [
          [
            "memo.pdf",
            "Executive memo",
            "Main observations, decisions and specific follow-up requests.",
          ],
          [
            "analysis.pdf",
            "Research study",
            "Methods, comparative findings, limitations and evidence exhibits.",
          ],
          [
            "technical.pdf",
            "Technical review",
            "Pipeline design, implementation choices and evaluation.",
          ],
          [
            "screening.csv",
            "Assessment register",
            "All graded questions, reasons and source links.",
          ],
          [
            "benchmark.csv",
            "Ranked pages",
            "Reference labels and outputs from three approaches.",
          ],
          [
            "comparison.csv",
            "Within-family changes",
            "Consecutive cards joined by disclosure topic.",
          ],
          [
            "contrasts.csv",
            "Language comparison",
            "Line references for other reporting formats.",
          ],
          [
            "demo.html",
            "Standalone demo",
            "Read-only browser file without local decisions or PDF copies.",
          ],
          [
            "walkthrough.mp4",
            "Guided walkthrough",
            "Captioned tour of the workspace.",
          ],
          [
            "pilot.md",
            "Pilot protocol",
            "Independent assessment, timing and validation guidance.",
          ],
        ]
          .map(
            ([f, t, s]) =>
              '<article class="fill"><small>' +
              f.split(".").at(-1) +
              "</small><h2>" +
              t +
              "</h2><p>" +
              s +
              "</p>" +
              link("/reports/" + f, "Open file ↗", "") +
              "</article>",
          )
          .join("") +
        "</div>")
  );
}
function downloadData() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(D, null, 2)], { type: "application/json" }),
  );
  a.download = "atlas.json";
  a.click();
  URL.revokeObjectURL(a.href);
}
function menu(open) {
  $("rail").classList.toggle("open", open);
  $("menu").setAttribute("aria-expanded", open);
}
function render() {
  if (hosted && Studio.guard()) return;
  if (hosted) Studio.leave();
  menu(false);
  timer = null;
  let parts = location.hash.slice(1).split("/");
  route = parts.shift();
  params = parts;
  let i = Math.max(
    0,
    tabs.findIndex((t) => t.toLowerCase() === route),
  );
  document.title = tabs[i] + " · Disclosure Atlas";
  $("route").textContent = tabs[i];
  $("nav").innerHTML = tabs
    .map((t, k) => ({ t, k }))
    .sort(
      (a, b) =>
        [0, 9, 11, 10, 1, 2, 3, 4, 5, 6, 7, 8].indexOf(a.k) -
        [0, 9, 11, 10, 1, 2, 3, 4, 5, 6, 7, 8].indexOf(b.k),
    )
    .map(
      ({ t, k }) =>
        (k === 0
          ? "<small>Dashboard</small>"
          : k === 1
            ? "<small>Published study</small>"
            : k === 7
              ? "<small>Reference</small>"
              : "") +
        '<a class="' +
        (k === i ? "active" : "") +
        '" ' +
        (k === i ? 'aria-current="page"' : "") +
        ' href="#' +
        t.toLowerCase() +
        '">' +
        icon(k) +
        t +
        "</a>",
    )
    .join("");
  $("main").innerHTML = [
    overview,
    allFindings,
    matrix,
    compare,
    evidence,
    sources,
    evaluation,
    method,
    reports,
    () => Studio.home(),
    () => Studio.reviews(),
    () => Research.view(),
  ][i]();
  if (hosted) Studio.mount(route, params);
  if (hosted && route === "research") Research.bind();
  if (i === 4 && !demo) {
    showPage(active.page);
    let d = localStorage.getItem(draftKey());
    if (d) {
      formValues(JSON.parse(d));
      $("saved").textContent = "Draft restored";
    }
  }
  window.scrollTo(0, 0);
  $("main").focus({ preventScroll: true });
}
async function init() {
  D = demo ? window.snapshot : await (await fetch("/api")).json();
  if (!demo) J = await (await fetch("/journal")).json();
  M = D.models;
  T = D.topics;
  R = D.records;
  $("foot").textContent = hosted
    ? "Browser workspace"
    : demo
      ? "Study snapshot"
      : "Local workspace";
  $("menu").onclick = () => menu(!$("rail").classList.contains("open"));
  $("rail").onclick = () => menu(false);
  window.addEventListener("hashchange", render);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") menu(false);
  });
  render();
}
init().catch((err) => {
  $("main").textContent =
    "Could not load this view. Check the local server and reopen the overview.";
  console.error(err);
});
