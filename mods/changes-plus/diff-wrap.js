// Wrap at display-cell boundaries, retaining source offsets for selections.
export function cellWidth(char, column) {
  return char === "\t" ? 4 - column % 4
    : char.charCodeAt(0) < 128 ? 1
    : /\p{Mark}/u.test(char) ? 0
    : /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff01-\uff60\u{1f300}-\u{1faff}]/u.test(char) ? 2 : 1;
}

function wrap(text, columns, segments) {
  columns = Math.max(4, Math.floor(columns)) || Infinity;
  // ASCII without tabs has a direct mapping from cells to source offsets.
  if (!/[^\x00-\x08\x0a-\x7f]/.test(text)) {
    if (segments) {
      for (let start = 0; start < text.length || start === 0; start += columns)
        segments.push({ start, end: Math.min(start + columns, text.length), column: start });
    }
    return Math.max(1, Math.ceil(text.length / columns));
  }
  let count = 1;
  let start = 0, offset = 0, column = 0, startColumn = 0;
  for (const char of text) {
    const width = cellWidth(char, column);
    if (offset > start && column - startColumn + width > columns) {
      segments?.push({ start, end: offset, column: startColumn });
      count++;
      start = offset;
      startColumn = column;
    }
    column += width;
    offset += char.length;
  }
  segments?.push({ start, end: offset, column: startColumn });
  return count;
}

export function wrappedLineCount(text, columns) {
  return wrap(text, columns);
}

export function wrapLine(text, columns) {
  const segments = [];
  wrap(text, columns, segments);
  return segments;
}

export function wrappedOffset(text, segments, x, y, charWidth, lineHeight) {
  const segment = segments[Math.max(0, Math.min(segments.length - 1, Math.floor(y / lineHeight)))];
  const target = Math.max(0, x) / charWidth;
  let column = segment.column, offset = segment.start;
  for (const char of text.slice(segment.start, segment.end)) {
    const width = cellWidth(char, column);
    if (target < column - segment.column + width / 2) return offset;
    column += width;
    offset += char.length;
  }
  return segment.end;
}
