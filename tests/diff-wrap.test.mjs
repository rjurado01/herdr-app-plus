import { test } from "node:test";
import { deepStrictEqual, strictEqual, ok } from "node:assert";
import { wrapLine, wrappedLineCount, wrappedOffset, cellWidth } from "../mods/changes-plus/diff-wrap.js";
import { selectedText } from "../mods/changes-plus/text-selection.js";

test("long lines wrap without losing spaces or source text", () => {
  const text = "  Una línea larga con espacios   y_un_identificador_muy_largo";
  const segments = wrapLine(text, 12);
  strictEqual(segments.map(s => text.slice(s.start, s.end)).join(""), text);
  for (const s of segments) ok(s.end - s.start <= 12);
  deepStrictEqual(wrapLine("", 12), [{ start: 0, end: 0, column: 0 }]);
  strictEqual(wrapLine("12345678", 4).length, 2);
});

test("tabs, wide characters and combining marks use display cells", () => {
  const text = "a\t中文e\u0301🙂\tfin";
  const segments = wrapLine(text, 5);
  strictEqual(segments.map(s => text.slice(s.start, s.end)).join(""), text);
  for (const s of segments) {
    let column = s.column;
    for (const char of text.slice(s.start, s.end)) column += cellWidth(char, column);
    ok(column - s.column <= 5);
  }
});

test("mouse positions on continuation lines map back to source offsets", () => {
  const text = "0123456789abcdef";
  const segments = wrapLine(text, 8);
  strictEqual(wrappedOffset(text, segments, 20, 22, 10, 22), 10);
  strictEqual(wrappedOffset(text, segments, 999, 0, 10, 22), 8);
  strictEqual(wrappedOffset(text, segments, -1, -1, 10, 22), 0);
  strictEqual(wrappedOffset(text, segments, 999, 999, 10, 22), text.length);
  const selection = { split: false, anchor: { index: 0, offset: 2 }, focus: { index: 0, offset: 12 } };
  strictEqual(selectedText(selection, [{ text }]), "23456789ab");
});

test("tab stops remain relative to the original line after wrapping", () => {
  const text = "12345\tend";
  const segments = wrapLine(text, 5);
  deepStrictEqual(segments[1], { start: 5, end: 8, column: 5 });
  strictEqual(wrappedOffset(text, segments, 0, 22, 10, 22), 5);
  strictEqual(wrappedOffset(text, segments, 30, 22, 10, 22), 6);
});

test("paired row height follows the taller side and recalculates on resize", () => {
  const lines = ["short", "x".repeat(60)];
  strictEqual(Math.max(...lines.map(text => wrappedLineCount(text, 20))) * 22, 66);
  strictEqual(Math.max(...lines.map(text => wrappedLineCount(text, 10))) * 22, 132);
});

test("height measurement agrees with rendered wraps for ASCII, tabs and Unicode", () => {
  for (const text of ["", "abcdabcd", "a\t中文e\u0301🙂\tfin", "a".repeat(4000)]) {
    for (const columns of [4, 5, 8, 80]) {
      strictEqual(wrappedLineCount(text, columns), wrapLine(text, columns).length);
    }
  }
});
