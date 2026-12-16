import { syntaxLanguage, syntaxTokens } from "./syntax.js";

const OPEN_FENCE = /^ {0,3}(`{3,}|~{3,})([^`]*)$/;
const CLOSE_FENCE = /^ {0,3}(`{3,}|~{3,})\s*$/;

// Keep source offsets for TextView. The Markdown itself stays intact so links,
// selection and copying still use the native renderer.
export function inlineCodeRanges(markdown) {
  const ranges = [];
  let offset = 0, paragraphStart = 0, fence = null;
  const scan = end => {
    const text = markdown.slice(paragraphStart, end);
    const runs = [...text.matchAll(/`+/g)];
    const next = new Map();
    const closing = runs.map(() => -1);
    for (let index = runs.length - 1; index >= 0; index--) {
      const length = runs[index][0].length;
      closing[index] = next.get(length) ?? -1;
      next.set(length, index);
    }
    for (let index = 0; index < runs.length; index++) {
      const run = runs[index];
      let start = run.index;
      let before = start;
      while (before > 0 && text[before - 1] === "\\") before--;
      if ((start - before) % 2) start++;
      const length = run[0].length - (start - run.index);
      if (!length) continue;
      const close = length === run[0].length ? closing[index] :
        runs.findIndex((candidate, other) => other > index && candidate[0].length === length);
      if (close < 0) continue;
      ranges.push([paragraphStart + start, paragraphStart + runs[close].index + length]);
      index = close;
    }
  };
  for (const line of markdown.split("\n")) {
    const content = line.replace(/^ {0,3}(?:> ?)+/, "");
    const open = !fence && OPEN_FENCE.exec(content);
    if (fence || open || !content.trim()) {
      if (!fence) scan(offset);
      if (open) fence = open[1];
      else if (fence) {
        const close = CLOSE_FENCE.exec(content)?.[1];
        if (close?.[0] === fence[0] && close.length >= fence.length) fence = null;
      }
      paragraphStart = offset + line.length + 1;
    }
    offset += line.length + 1;
  }
  if (!fence) scan(markdown.length);
  return ranges;
}

// GitHub comments preserve single newlines. Apply only to prose blocks, never
// fenced code, and only for display (the stored/published body stays untouched).
export function commentMarkdown(text) {
  return String(text ?? "").replace(/\r\n/g, "\n").split("\n").map((line, index, lines) => {
    if (index === lines.length - 1 || !line.trim() || !lines[index + 1].trim() ||
        /^(?: {4}|\t)/.test(line) || /(?: {2}|\\)$/.test(line)) return line;
    return `${line}  `;
  }).join("\n");
}

const LANGUAGES = {
  ts: "typescript", typescript: "typescript", tsx: "tsx",
  js: "javascript", javascript: "javascript", jsx: "jsx",
  json: "json", jsonc: "json", py: "python", python: "python",
  rs: "rust", rust: "rust", go: "go", java: "java", c: "c",
  cpp: "cpp", "c++": "cpp", css: "css", html: "html",
  sh: "bash", bash: "bash", sql: "sql", yaml: "yaml", yml: "yaml",
};

export function coloredCode(block) {
  const language = { typescript: "js", javascript: "js", jsx: "js", tsx: "js", python: "python",
    rust: "rust", json: "json", go: "c", java: "c", c: "c", cpp: "c", css: "css",
    html: "html", bash: "shell", sql: "sql", yaml: "config" }[block.language] ?? null;
  const state = {};
  return block.text.split("\n").map(text => ({ text, tokens: syntaxTokens(text, language, state) }));
}

// Fences need not be closed, and their contents need not parse as valid code.
// Leave ordinary Markdown to TextView; never treat the snippet as executable.
export function commentBlocks(body, path = "") {
  const lines = String(body ?? "").split("\n");
  const blocks = [];
  const extension = path.split("/").pop().split(".").pop().toLowerCase();
  const detected = syntaxLanguage(path);
  const fallback = LANGUAGES[extension] ?? ({ js: "javascript", c: "c", config: "yaml", shell: "bash" }[detected] ?? detected);
  const languageFor = label => label ? LANGUAGES[label] ?? null : fallback;
  let prose = [], code = null;
  const flush = () => {
    if (prose.length) blocks.push({ kind: "markdown", text: prose.join("\n") });
    prose = [];
  };
  for (const line of lines) {
    if (code) {
      const close = CLOSE_FENCE.exec(line);
      if (close && close[1][0] === code.fence[0] && close[1].length >= code.fence.length) {
        blocks.push({ kind: "code", text: code.lines.join("\n"), label: code.label || (fallback ? extension : ""), language: languageFor(code.label) });
        code = null;
      } else code.lines.push(line);
      continue;
    }
    const open = OPEN_FENCE.exec(line);
    if (!open) { prose.push(line); continue; }
    flush();
    code = { fence: open[1], label: open[2].trim().split(/\s+/)[0].toLowerCase(), lines: [] };
  }
  if (code) blocks.push({ kind: "code", text: code.lines.join("\n"), label: code.label || (fallback ? extension : ""), language: languageFor(code.label) });
  flush();
  return blocks;
}
