(() => {
  "use strict";

  // Scores an OCR result against a hand-typed reference ("ground truth").
  // Both sides are normalized first, so different ways of writing the same thing
  // (\frac12 or \frac{1}{2}, **bold** or bold) are not counted as OCR errors.

  const SYMBOLS = [
    [/\\leq?(?![a-zA-Z])/g, "≤"], [/\\geq?(?![a-zA-Z])/g, "≥"], [/\\neq?(?![a-zA-Z])/g, "≠"],
    [/\\(?:to|rightarrow|longrightarrow)(?![a-zA-Z])/g, "→"], [/\\Rightarrow(?![a-zA-Z])/g, "⇒"],
    [/\\(?:Leftrightarrow|iff)(?![a-zA-Z])/g, "⇔"], [/\\times(?![a-zA-Z])/g, "×"],
    [/\\cdot(?![a-zA-Z])/g, "·"], [/\\pm(?![a-zA-Z])/g, "±"], [/\\infty(?![a-zA-Z])/g, "∞"],
    [/\\in(?![a-zA-Z])/g, "∈"], [/\\pi(?![a-zA-Z])/g, "π"], [/\\alpha(?![a-zA-Z])/g, "α"],
    [/\\beta(?![a-zA-Z])/g, "β"], [/\\Delta(?![a-zA-Z])/g, "Δ"], [/\\Omega(?![a-zA-Z])/g, "Ω"],
    [/\\(?:var)?omega(?![a-zA-Z])/g, "ω"], [/\\lambda(?![a-zA-Z])/g, "λ"], [/\\mu(?![a-zA-Z])/g, "μ"],
    [/µ/g, "μ"], [/\\(?:l|c)?dots(?![a-zA-Z])/g, "___"],
    [/\^\{?\\circ\}?/g, "°"], [/\\%/g, "%"],
  ];

  function canonLatex(tex, keepSpaces = false) {
    let t = tex
      .replace(/\\(?:displaystyle|textstyle|limits|left|right|[bB]igg?[lr]?)(?![a-zA-Z])/g, "")
      .replace(/\\(?:quad|qquad)(?![a-zA-Z])|\\[,;:! ]|~/g, " ")
      .replace(/\\[dt]frac(?![a-zA-Z])/g, "\\frac")
      .replace(/\{,\}/g, ",");
    SYMBOLS.forEach(([re, to]) => (t = t.replace(re, to)));
    t = t.replace(/\\(?:text|textrm|textbf|mathrm|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g, "$1");
    t = t.replace(/\\frac\s*([0-9a-zA-Z])/g, "\\frac{$1}").replace(/(\\frac\{[^{}]*\})\s*([0-9a-zA-Z])/g, "$1{$2}");
    t = t.replace(/([\^_])\s*\{\s*([^{}\\\s])\s*\}/g, "$1$2");
    t = t.replace(/\\sqrt\s*\{([^{}]*)\}/g, "√$1").replace(/\\sqrt\s*(?=[0-9a-zA-Z])/g, "√");
    return keepSpaces ? t : t.replace(/\s+/g, "");
  }

  // x² and x^2, √5 and \sqrt{5}: people who type answers by hand use either
  const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const SUB = "₀₁₂₃₄₅₆₇₈₉";
  function plainScripts(text) {
    const convert = (run, digits, mark) => {
      const value = Array.from(run, (ch) => digits.indexOf(ch)).join("");
      return value.length > 1 ? `${mark}{${value}}` : mark + value;
    };
    return text
      .replace(/[⁰¹²³⁴-⁹]+/g, (run) => convert(run, SUPER, "^"))
      .replace(/[₀-₉]+/g, (run) => convert(run, SUB, "_"));
  }

  function canonicalize(source) {
    const store = [];
    let t = plainScripts(String(source || "").normalize("NFC").replace(/\r/g, ""));
    // Figure descriptions are free text, there is no single correct wording
    t = t.replace(/\[Hình:[^\]]*\]/gi, " ");
    t = window.ISearchRender.protectMath(t, store);
    t = t
      .replace(/^[ \t]*```.*$/gm, " ")
      .replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/gm, " ")
      .replace(/<\/?(?:u|b|i|em|strong|sub|sup|br|p|div|span)\b[^>]*>/gi, (tag) => (/^<br/i.test(tag) ? " " : ""))
      .replace(/(?:[_.…][ \t]?){3,}|…/g, " ___ ")
      .replace(/^[ \t]*(?:#{1,6}|>|[-*+])[ \t]+/gm, "")
      .replace(/\*+|`/g, "")
      .replace(/\|/g, " ")
      .replace(/[“”„]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[–—−]/g, "-");
    const formulas = store.map((m) => canonLatex(m.tex).replace(/[–—−]/g, "-"));
    // Formulas typed without $ signs get the same treatment
    t = canonLatex(t, true).replace(/@@MATH_(\d+)@@/g, (_, i) => formulas[Number(i)]);
    // Words, numbers and single symbols, so "(84, 30)" and "(84,30)" are the same
    const words = [];
    const spaced = []; // whether a space came before the word, only for showing it
    let end = 0;
    for (const m of t.matchAll(/\\[a-zA-Z]+|[\p{L}\p{M}]+|\d+|\S/gu)) {
      words.push(m[0]);
      spaced.push(m.index > end);
      end = m.index + m[0].length;
    }
    return { words, spaced, chars: Array.from(words.join("")), formulas };
  }

  function editDistance(a, b) {
    if (a.length < b.length) [a, b] = [b, a];
    const row = new Uint32Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) row[j] = j;
    for (let i = 1; i <= a.length; i++) {
      let diagonal = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const above = row[j];
        row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
        diagonal = above;
      }
    }
    return row[b.length];
  }

  function score(reference, output) {
    const ref = canonicalize(reference);
    const out = canonicalize(output);
    const outText = out.chars.join("");
    // One-letter formulas such as $x$ would match almost anywhere
    const formulas = ref.formulas.filter((f) => f.length >= 3);
    return {
      charErrors: editDistance(ref.chars, out.chars),
      chars: ref.chars.length,
      wordErrors: editDistance(ref.words, out.words),
      words: ref.words.length,
      formulasFound: formulas.filter((f) => outText.includes(f)).length,
      formulas: formulas.length,
    };
  }

  // Totals errors before dividing, so a long question weighs more than a short one
  function summarize(scores) {
    const sum = (key) => scores.reduce((total, s) => total + s[key], 0);
    const rate = (errors, total) => (total ? errors / total : null);
    const cer = rate(sum("charErrors"), sum("chars"));
    return {
      cer,
      accuracy: cer === null ? null : Math.max(0, 1 - cer),
      wer: rate(sum("wordErrors"), sum("words")),
      formulaRate: rate(sum("formulasFound"), sum("formulas")),
    };
  }

  // Word-level differences: [{ type: "same" | "missing" | "extra", text }]
  function diffWords(reference, output) {
    const { words: a, spaced: spaceA } = canonicalize(reference);
    const { words: b, spaced: spaceB } = canonicalize(output);
    if (a.length * b.length > 4e6) return null;
    const w = b.length + 1;
    const lcs = new Uint16Array((a.length + 1) * w);
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        lcs[i * w + j] =
          a[i] === b[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
      }
    }
    const parts = [];
    const push = (type, word, space) => {
      const last = parts[parts.length - 1];
      const text = (space ? " " : "") + word;
      if (last && last.type === type) last.text += text;
      else parts.push({ type, text });
    };
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        push("same", a[i], spaceA[i]);
        i++;
        j++;
      } else if (j >= b.length || (i < a.length && lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) {
        push("missing", a[i], spaceA[i]);
        i++;
      } else {
        push("extra", b[j], spaceB[j]);
        j++;
      }
    }
    return parts;
  }

  window.ISearchMetrics = { score, summarize, diffWords, editDistance, canonicalize };
})();
