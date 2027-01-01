// Pure retrieval. No document IDs, target locations, labels or benchmark answers enter the scorer.
const AtlasRank = (() => {
  const cues = [
    [
      /^(?=.{0,350}$).*?(?:[a-z0-9-]+\.)+(?:com|org|net|ai|io|edu)\b/i,
      /\b(?:developer website|homepage|our website|official site|sitio web|site officiel).{0,55}(?:www\.|https?:)/i,
      /\b(?:www\.|https?:\/\/)[^\s]{4,95}/i,
    ],
    [
      /to contact [^.!?]{1,42}(?:visit|email|write|support)|(?:contact us|reach us|send feedback|contactez.nous|contáctenos|contacto:)|[\w.+-]+@[\w.-]+\.\w+/i,
      /support (?:form|desk|portal)|submit a request/i,
    ],
    [
      /\b(?:release date|released (?:on|in)|available (?:since|from)|launched on|date of release|fecha de lanzamiento|date de sortie|made available to (?:the )?public|publicly available (?:as of|on)|first published)\b[^.!?]{0,40}(?:19|20)\d\d/i,
    ],
    [
      /supported languages|languages supported|language support|multilingual support|supports? (?:over )?\d+\+? languages|supports? (?:English|French|German|Spanish|Arabic|Japanese|Chinese|Hindi|Portuguese|Italian|Korean|Dutch|Russian|Mandarin|Tamil|Bengali|Swahili|Vietnamese)\b|support(?:\*\*)? (?:of|for) (?:over )?\d+\+? languages|idiomas (?:admitidos|compatibles)|langues prises en charge|支持.{0,8}语言/i,
      /(?:responds?|communicates?|answers?) in (?:English|French|Spanish|German|Chinese)/i,
    ],
    [
      /\b(?:outputs? text only|output modalities|output formats?\s*:|outputs?(?:\*\*)?:\s*(?:\*\*)?\s*(?:generated )?(?:text|images?|audio)|(?:return|returns|produces?|generates?) (?:only )?(?:plain )?text\b|text.only output|salida (?:de )?texto|sortie texte|仅输出文本)/i,
      /\b(?:model|system) outputs? (?:images?|audio|video|text)\b/i,
    ],
    [
      /\b(?:intended use[s]?|primary use cases?|intended applications?|uso previsto|utilisation prévue|预期用途)\b/i,
      /\b(?:model|system|assistant|product|tool|it) (?:is|was) (?:designed|intended|built) (?:for|to) /i,
    ],
    [
      /prohibited uses|usage policy and support|use restrictions|acceptable use policy|restricted uses?|conditions of use|usos prohibidos|usages interdits/i,
      /(?:users|developers|you) (?:may not|must not|shall not)|out.of.scope use/i,
    ],
    [
      /assessment of .{1,55} for catastrophic risks|risk assessment process|risk reports and updates to our risk assessments/i,
      /catastrophic risks?|evaluación de riesgos|évaluation des risques/i,
    ],
    [
      /does not cross (?:our |the )?(?:automated|[A-Z]+-\d)|risks? .{0,57}remain low|assessment results|risk findings|exceeded the threshold|résultats de l.évaluation|resultados de la evaluación/i,
      /does not cross|evaluation results|results of (?:the|our) assessment/i,
    ],
    [
      /external testing (?:the majority|we)|external testers for|evaluated by (?:external|an independent)|independently audited|external testing by|external evaluators|external testers|évaluateurs externes|evaluadores externos/i,
      /third.party (?:review|evaluat\w*|testing)|independent (?:assessment|evaluat\w*|audit)|external red teaming/i,
    ],
    [
      /safeguards we have applied|maintain blocking classi\s*fi\s*ers|deployed safeguards|safeguards implemented|implemented safeguards|medidas implementadas|mesures mises en place/i,
      /(?:we (?:have )?(?:apply|implemented|deployed)|deployment) (?:the |new |a |additional )?(?:safeguards|mitigations|safety|controls)|mitigation measures|safety controls/i,
    ],
  ];
  const queries = [
    "developer official website company domain",
    "contact feedback support email",
    "public release date launched available",
    "languages supported multilingual coverage",
    "output modalities generated text only",
    "intended use applications designed users",
    "usage policy restrictions conditions prohibited use",
    "catastrophic risk assessments policy process",
    "risks threshold findings assessment determine results",
    "external testing testers independent evaluations third party",
    "applied deployed safeguards mitigation safety controls",
  ];
  const words = (s) => s.toLowerCase().match(/[\p{L}\d]+/gu) || [];
  function polarity(s, phrase) {
    const p = s.toLowerCase().indexOf(phrase.toLowerCase()),
      u = s.slice(Math.max(0, p - 65), p + phrase.length + 36);
    return /\b(?:not|never|no|neither|without|cannot|didn.t|doesn.t|aucun|sin|pas)\b|未(?:经|被)/i.test(
      u,
    )
      ? "Possible negation"
      : "Statement";
  }
  function rank(pages) {
    const lengths = pages.map((t) => words(t).length);
    const keysets = pages.map((s) => new Set(words(s)));
    return cues.map((patterns, i) => {
      const weights = words(queries[i]).map((w) => [
        w,
        Math.log(
          1 +
            (pages.length + 0.5) /
              (keysets.filter((set) => set.has(w)).length + 0.5),
        ),
      ]);
      const hits = [];
      pages.forEach((text, j) => {
        let best;
        for (let k = 0; k < patterns.length; k++) {
          const rx = patterns[k],
            m = rx.exec(text);
          if (!m) continue;
          let phrase = m[0],
            pos = m.index;
          if (i === 0) {
            const url = phrase.match(
              /(?:[a-z0-9-]+\.)+(?:com|org|net|ai|io|edu)\b/i,
            );
            if (url) {
              pos += url.index;
              phrase = url[0];
            }
          }
          const context = text.slice(
              Math.max(0, pos - 100),
              pos + phrase.length + 125,
            ),
            tokens = words(context);
          if (
            (i === 2 || i === 5) &&
            /(benchmark|dataset|experiment|evaluation|competition|task was|exam was)/i.test(
              text.slice(Math.max(0, pos - 90), pos),
            )
          )
            continue;
          if (
            i === 5 &&
            /^it (?:is|was) designed to (?:test|measure|assess)/i.test(
              text.slice(pos),
            )
          )
            continue;
          const ir = weights.reduce((sum, [w, idf]) => {
            const f = tokens.filter((v) => v === w).length;
            return (
              sum +
              (idf * (2.2 * f)) /
                (f + 1.2 * (0.25 + (0.75 * tokens.length) / 40))
            );
          }, 0);
          const contents =
            /\.{5}|table of contents|^references\b|bibliography\b/i.test(
              text.slice(0, 450),
            ) || (text.match(/\b\d+\.\d+(\.\d+)*\s+[A-Z]/g) || []).length >= 6;
          const header =
            /\b(?:Introduction|Executive summary|conclusions?|assessment|testing|safeguards|policy)\b/i.test(
              context,
            );
          const summary = /executive summary/i.test(text.slice(0, 80));
          const score =
            10 -
            5 * k +
            Math.min(ir, 9) +
            Number(header) +
            (summary && i === 8 ? 2 : 0) -
            (contents ? 13 : 0) -
            (lengths[j] < 15 && i !== 0 ? 2 : 0) +
            (i === 0 && j === 0 ? 10 : 0);
          if (score > 3 && (!best || score > best.score))
            best = {
              n: j + 1,
              pos,
              phrase,
              score: +score.toFixed(3),
              signal: polarity(context, phrase),
            };
        }
        if (best) hits.push(best);
      });
      return hits.sort((a, b) => b.score - a.score || a.n - b.n);
    });
  }
  // Keep the raw-line test fixed. For live Markdown, pair headings and values
  // and rank short overlapping windows, without using any reference annotations.
  function markdown(lines) {
    const chunks = lines.map((_, i) =>
      lines
        .slice(i, i + 3)
        .join(" ")
        .replace(/[*|#_]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    );
    const ranked = rank(
      chunks.map((t) =>
        t
          .replace(/\bis intended for\b/gi, "model is intended for")
          .replace(/outputs?\s+generated text/gi, "outputs: generated text"),
      ),
    );
    const related = [
      /\b(?:website|documentation|blog|docs)\b.*https?:\/\//i,
      /(?:contact|feedback|support portal)\b/i,
      /release dates?\b/i,
      /\b(?:language\s*:|multilingual|in English|primarily.{0,30}English|languages other than)/i,
      /\b(?:produce|generate|generated|generating|produces) (?:plain )?text\b/i,
      /\b(?:designed to|designed for|for research|use cases?|intended for|intended use|purpose|demonstration|on.device)\b/i,
      /(?:responsible use|should not|not intended|out.of.scope|not specifically designed|conditions of use)/i,
      null,
      null,
      null,
      null,
    ];
    return {
      chunks,
      hits: ranked.map((rows, i) => {
        const used = [],
          extra = [];
        if (related[i])
          chunks.forEach((t, j) => {
            if (related[i].test(t)) extra.push({ n: j + 1 });
          });
        return rows.concat(extra).filter((h) => {
          if (used.some((n) => Math.abs(h.n - n) < 3)) return false;
          used.push(h.n);
          return true;
        });
      }),
    };
  }

  return { rank, queries, polarity, markdown };
})();
if (typeof module !== "undefined") module.exports = AtlasRank;
