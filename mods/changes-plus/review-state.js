import { commitFiles, fileTree } from "./model.js";
import { filterFiles } from "./file-filter.js";

export const DEFAULT_TEST_PATTERN = "(^|/)(__tests__|tests?|specs?)(/|$)|(^|/)(test_[^/]+|[^/]+_test)\\.[^/]+$|\\.(test|spec|e2e-spec)\\.[^/]+$";

export function testMatcher(pattern = DEFAULT_TEST_PATTERN) {
  if (typeof pattern !== "string" || !pattern.trim()) throw new Error("La expresión de tests no puede estar vacía.");
  return new RegExp(pattern, "i");
}

export function visibleReviewFiles(files, query, hideTests, matcher) {
  const visible = hideTests && matcher ? files.filter(file => !matcher.test(file.path)) : files;
  return filterFiles(visible, query);
}

export function limitedReviewRows(files, view, closed, groupId, limit) {
  const rows = view === "flat"
    ? files.map(file => ({ kind: "file", file, depth: 0 }))
    : fileTree(files, new Set([...closed].filter(key => key.startsWith(groupId + ":")).map(key => key.slice(groupId.length + 1))));
  const shown = rows.slice(0, Math.max(0, limit));
  return { shown, omitted: rows.length - shown.length, omittedFiles: rows.slice(shown.length).filter(row => row.kind === "file").length };
}

export function commentCounts(threads) {
  const counts = new Map();
  for (const thread of threads) {
    if (thread.isOutdated || !thread.path) continue;
    const count = thread.comments?.totalCount ?? thread.comments?.nodes?.length ?? 0;
    counts.set(thread.path, (counts.get(thread.path) ?? 0) + count);
  }
  return counts;
}

// Keep review state independent of HEAD: unrelated commits must not reset it.
// Raw Git entries include full blob IDs and modes (also binary/deleted/submodules).
export function reviewFiles(raw) {
  const tokens = raw.split("\0");
  const files = [];
  for (let i = 0; i < tokens.length; i++) {
    const header = tokens[i];
    if (!header) continue;
    const match = /^:(\d{6}) (\d{6}) ([a-f0-9]{40}|[a-f0-9]{64}) ([a-f0-9]{40}|[a-f0-9]{64}) ([AMDTUXB])$/.exec(header);
    if (!match || !tokens[i + 1]) throw new Error("Invalid review file metadata");
    files.push({ path: tokens[++i], status: match[5], fingerprint: header });
  }
  return files;
}

export function reviewKey(root, on, pr) {
  return JSON.stringify([on ?? null, root, pr.id]);
}

export function isReviewed(state, key, file) {
  return Boolean(key && file?.fingerprint &&
    Object.hasOwn(state?.[key] ?? {}, file.path) &&
    state[key][file.path] === file.fingerprint);
}

export function setReviewed(state, key, file, reviewed) {
  if (!key || !file?.fingerprint) return state;
  const entries = { ...(state?.[key] ?? {}) };
  if (!reviewed) delete entries[file.path];
  return { ...state, [key]: reviewed ? { ...entries, [file.path]: file.fingerprint } : entries };
}

export async function readReview(git, pr) {
  if (![pr.baseRefOid, pr.headRefOid].every(oid => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid)) || !pr.id)
    throw new Error("GitHub devolvió revisiones no válidas.");
  const base = await git(["merge-base", pr.baseRefOid, pr.headRefOid]);
  if (base.code !== 0) throw new Error("Faltan revisiones del PR en el repositorio local. Haz fetch y pulsa refrescar.");
  const from = base.stdout.trim();
  const args = ["diff", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", from, pr.headRefOid];
  const raw = await git([...args, "--raw", "--no-abbrev"]);
  const stats = await git([...args, "--numstat"]);
  if (raw.code !== 0 || stats.code !== 0) throw new Error(raw.stderr || stats.stderr || "No se pudo leer el diff del PR.");
  const metadata = reviewFiles(raw.stdout);
  const counts = new Map(commitFiles(stats.stdout, "").map(file => [file.path, file]));
  return { base: from, files: metadata.map(file => ({ add: 0, del: 0, ...counts.get(file.path), ...file })) };
}
