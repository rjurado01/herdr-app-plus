import { diffRows } from "./model.js";

export function prThreadExcerpt(thread) {
  const hunk = thread.comments?.nodes?.[0]?.diffHunk;
  const end = thread.originalLine;
  const start = thread.originalStartLine ?? end;
  const lastSide = thread.diffSide;
  const firstSide = thread.startDiffSide ?? lastSide;
  const column = { LEFT: "old", RIGHT: "next" };
  if (!hunk?.startsWith("@@ ") || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start < 1 || end < 1 || !column[firstSide] || !column[lastSide]) return null;

  // The saved hunk uses the original coordinates, including for outdated threads.
  const rows = diffRows(hunk.split("\n"));
  const first = rows.findIndex(row => row[column[firstSide]] === start);
  const last = rows.findIndex(row => row[column[lastSide]] === end);
  if (first < 0 || last < first) return null;
  const excerpt = rows.slice(first, last + 1).filter(row => firstSide === lastSide
    ? row[column[lastSide]] !== undefined
    : row.old !== undefined || row.next !== undefined);
  return { start, end, rows: excerpt.map(row => ({ ...row, line: row[column[lastSide]] ?? row[column[firstSide]] })) };
}

// Approximation is exclusively for outdated threads and is never a publish anchor.
export function inlinePrThread(thread) {
  return { id: thread.id, line: thread.line, originalLine: thread.originalLine, outdated: thread.isOutdated,
    isResolved: thread.isResolved, viewerCanResolve: thread.viewerCanResolve,
    replyId: thread.comments?.nodes?.[0]?.databaseId, side: thread.diffSide,
    commentsComplete: thread.comments?.totalCount === thread.comments?.nodes?.length,
    comments: (thread.comments?.nodes ?? []).map(comment => {
      const body = String(comment.body ?? "");
      return { id: comment.id, reactionGroups: comment.reactionGroups, viewerDidAuthor: comment.viewerDidAuthor,
        viewerCanUpdate: comment.viewerCanUpdate, truncated: body.length > 20000,
        author: comment.author?.login ?? "usuario eliminado",
        body: body.length > 20000 ? body.slice(0, 20000) + "\n\n[Comentario truncado; consulta PR Comments.]" : body };
    }) };
}

export function threadAnchors(rows, threads, split, fileExists = true) {
  const anchors = new Map();
  for (const thread of threads) {
    if (thread.isResolved) continue;
    if (thread.outdated && !fileExists) continue;
    const wanted = thread.outdated ? thread.originalLine : thread.line;
    if (!Number.isSafeInteger(wanted) || wanted < 1) continue;
    let best = null;
    rows.forEach((row, index) => {
      const side = thread.outdated ? "RIGHT" : thread.side;
      const entry = split ? (side === "LEFT" ? row.left : row.right) : row;
      const number = side === "LEFT" ? entry?.old : entry?.next;
      if (!number) return;
      const distance = Math.abs(number - wanted);
      if ((thread.outdated || distance === 0) && (!best || distance < best.distance))
        best = { index, distance, side };
    });
    if (!best) continue;
    const list = anchors.get(best.index) ?? [];
    list.push({ ...thread, side: best.side, anchorIndex: best.index });
    anchors.set(best.index, list);
  }
  return anchors;
}

export function threadScrollOffset(items, threadId, rowHeight) {
  let offset = 0;
  for (const item of items) {
    if (item.thread?.id === threadId) return offset;
    offset += item.height || rowHeight;
  }
  return null;
}

export function applyResolvedThreads(threads, resolved) {
  return threads.map(thread => resolved?.[thread.id] ? { ...thread, isResolved: resolved[thread.id].value } : thread);
}

export function editableLastComment(thread) {
  const last = thread?.comments?.[thread.comments.length - 1];
  return thread?.commentsComplete && last?.viewerDidAuthor && last?.viewerCanUpdate && last?.id && !last.truncated ? last : null;
}

export function thumbsUp(comment) {
  return comment?.reactionGroups?.find(group => group.content === "THUMBS_UP");
}

export function canResolveThread(thread) {
  return Boolean(thread?.id && thread.viewerCanResolve === true && !thread.isResolved);
}

export function reviewActionRequest(kind, thread, comment) {
  if (kind === "resolve" && canResolveThread(thread)) {
    return { id: thread.id, operation: "resolveReviewThread",
      query: `mutation($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread { id isResolved } } }` };
  }
  if (kind === "reaction" && comment?.id && thread?.comments?.some(node => node === comment || node.id === comment.id)) {
    const operation = thumbsUp(comment)?.viewerHasReacted ? "removeReaction" : "addReaction";
    return { id: comment.id, operation,
      query: `mutation($id: ID!) { ${operation}(input: {subjectId: $id, content: THUMBS_UP}) { subject { ... on PullRequestReviewComment { id reactionGroups { content viewerHasReacted users { totalCount } } } } } }` };
  }
  return null;
}

export function reviewActionResult({ id, operation }, data) {
  if (data.errors?.length) throw new Error(data.errors.map(error => error.message).join("; "));
  const resolve = operation === "resolveReviewThread";
  const updated = data.data?.[operation]?.[resolve ? "thread" : "subject"];
  if (updated?.id !== id || (resolve ? updated.isResolved !== true : !Array.isArray(updated.reactionGroups)))
    throw new Error("GitHub devolvió una respuesta incompleta.");
  return updated;
}

export function prCommentRequest(pr, path, body, anchor, thread = null) {
  const match = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)$/.exec(pr?.url ?? "");
  if (!match || !body.trim()) throw new Error("PR o texto no válido.");
  const endpoint = `repos/${match[1]}/pulls/${match[2]}/comments`;
  if (thread) {
    if (!Number.isSafeInteger(thread.replyId)) throw new Error("No se conoce el identificador del comentario original. Refresca el PR.");
    return ["api", `${endpoint}/${thread.replyId}/replies`, "--method", "POST", "-f", `body=${body}`];
  }
  if (!Number.isSafeInteger(anchor?.line) || anchor.line < 1 || !["LEFT", "RIGHT"].includes(anchor.side))
    throw new Error("Selecciona una línea válida del diff para publicar.");
  return ["api", endpoint, "--method", "POST", "-f", `body=${body}`, "-f", `path=${path}`,
    "-f", `commit_id=${pr.headRefOid}`, "-F", `line=${anchor.line}`, "-f", `side=${anchor.side}`];
}
