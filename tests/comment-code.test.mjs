import { test } from "node:test";
import { strictEqual, deepStrictEqual } from "node:assert";
import { commentBlocks, coloredCode, commentMarkdown, inlineCodeRanges } from "../mods/changes-plus/comment-code.js";

test("inline code highlights use Markdown offsets and skip escaped ticks and fences", () => {
  const markdown = [
    "🚀 `PreDossier.sentById` y ``a`b``",
    "\\`literal\\` y `dos",
    "líneas`",
    "",
    "> ```js",
    "> const input = `template`;",
    "> ```",
    "",
    "`final` y `sin cerrar",
  ].join("\n");
  deepStrictEqual(inlineCodeRanges(markdown).map(([start, end]) => markdown.slice(start, end)),
    ["`PreDossier.sentById`", "``a`b``", "`dos\nlíneas`", "`final`"]);
});

test("comment prose preserves single newlines without adding paragraph gaps", () => {
  strictEqual(commentMarkdown("Primera línea\nSegunda línea\n\nOtro párrafo"), "Primera línea  \nSegunda línea\n\nOtro párrafo");
  strictEqual(commentMarkdown("Windows\r\nOtra línea"), "Windows  \nOtra línea");
  strictEqual(commentMarkdown("Salto  \nYa existe\\\nÚltima"), "Salto  \nYa existe\\\nÚltima");
});

test("display line breaks leave code and the original comment untouched", () => {
  const original = "Texto\nOtra línea\n```ts\nconst a = 1;\nconst b = 2;\n```";
  const blocks = commentBlocks(original);
  strictEqual(commentMarkdown(blocks[0].text), "Texto  \nOtra línea");
  strictEqual(blocks[1].text, "const a = 1;\nconst b = 2;");
  strictEqual(blocks[0].text, "Texto\nOtra línea");
  strictEqual(commentMarkdown("    const a = 1;\n    const b = 2;"), "    const a = 1;\n    const b = 2;");
});

test("recognizes tagged snippets without requiring valid complete code", () => {
  const blocks = commentBlocks("Example:\n```ts\nexport class Example {\n  constructor(\n```\nAfter");
  strictEqual(blocks[0].kind, "markdown");
  deepStrictEqual(blocks[1], { kind: "code", label: "ts", language: "typescript", text: "export class Example {\n  constructor(" });
  strictEqual(blocks[2].text, "After");
});

test("unclosed fences, tildes and embedded shorter fences preserve content", () => {
  strictEqual(commentBlocks("```python\nif True:\n")[0].text, "if True:\n");
  strictEqual(commentBlocks("~~~~js\nconst x = `incomplete\n~~~\n~~~~")[0].text, "const x = `incomplete\n~~~");
  strictEqual(commentBlocks("```ts\n~~~\n```")[0].text, "~~~");
});

test("unknown and missing languages remain plain; code and tabs are preserved", () => {
  for (const tag of ["", "unknown"]) {
    const block = commentBlocks(`\`\`\`${tag}\n\t<script> & text\n\`\`\``)[0];
    strictEqual(block.language, null);
    strictEqual(block.text, "\t<script> & text");
  }
  strictEqual(commentBlocks("`inline code`")[0].kind, "markdown");
  strictEqual(commentBlocks("```TS title\nconst x = 1\n```")[0].language, "typescript");
});

test("lexical colors tolerate incomplete code and preserve every character", () => {
  const block = commentBlocks('```ts\nexport class Example {\n  /* unfinished\n comment */ return "hello\n```')[0];
  const rows = coloredCode(block);
  strictEqual(rows.map(row => row.tokens.map(token => token.text).join("")).join("\n"), block.text);
  strictEqual(rows[0].tokens.some(token => token.kind === "keyword" && token.text === "export"), true);
  strictEqual(rows[1].tokens.some(token => token.kind === "comment"), true);
  strictEqual(rows[2].tokens.some(token => token.kind === "keyword" && token.text === "return"), true);
  strictEqual(coloredCode({ text: "const example = 1", language: null })[0].tokens[0].kind, "plain");
});

test("unlabelled blocks inherit the file language; explicit languages take precedence", () => {
  strictEqual(commentBlocks("```\nconst a =\n```", "src/example.ts")[0].language, "typescript");
  strictEqual(commentBlocks("```\nconst a =", "src/example.ts")[0].label, "ts");
  strictEqual(commentBlocks("```python\nif True:\n```", "src/example.ts")[0].language, "python");
  strictEqual(commentBlocks("```unknown\nx\n```", "src/example.ts")[0].language, null);
  strictEqual(commentBlocks("```\nx\n```", "file.unknown")[0].language, null);
  strictEqual(commentBlocks("```\nconst a = 1\n```", "src/file.mjs")[0].language, "javascript");
});
