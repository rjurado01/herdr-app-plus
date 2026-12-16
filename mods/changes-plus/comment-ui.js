// Herdr's "done" is an unread presentation of Core's "idle" state.
export function commentCoreStatus(status) {
  return status === "done" ? "idle" : status === "idle" || status === "working" ? status : null;
}

export function commentAgentsInSpace(agents, space) {
  return agents.filter(agent => agent.space === space);
}

export function commentLocation(selection, rows, pairedRows) {
  if (!selection) return "Comentario";
  let start = selection.start, end = selection.end ?? start;
  if (selection.layout === "text") {
    const numbers = [];
    for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
      const row = selection.split ? pairedRows[i]?.[selection.side] : rows[i];
      const number = selection.split && selection.side === "left" ? row?.old : row?.next ?? row?.old;
      if (number) numbers.push(number);
    }
    if (!numbers.length) return "Comentario";
    start = Math.min(...numbers); end = Math.max(...numbers);
  }
  const first = Math.min(start, end), last = Math.max(start, end);
  return first === last ? `Comentario en línea ${first}` : `Comentario en líneas ${first}–${last}`;
}
