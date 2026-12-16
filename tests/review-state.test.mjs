import { test } from "node:test";
import { deepStrictEqual, strictEqual, throws, rejects } from "node:assert";
import { mkdtempSync, writeFileSync, unlinkSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { reviewFiles, reviewKey, isReviewed, setReviewed, readReview, testMatcher, visibleReviewFiles, limitedReviewRows, commentCounts } from "../mods/changes-plus/review-state.js";

test("default test pattern covers common paths without matching production names", () => {
  const matcher = testMatcher();
  for (const path of ["tests/a.py", "src/__tests__/a.ts", "test/a.js", "spec/a.rb", "src/a.spec.ts", "src/a.e2e-spec.ts", "src/a.test.tsx", "src/test_a.py", "src/a_test.go", "TESTS/a.js"])
    strictEqual(matcher.test(path), true, path);
  for (const path of ["src/latest.ts", "src/contest.js", "src/test-utils.js", "src/specification.ts"])
    strictEqual(matcher.test(path), false, path);
  throws(() => testMatcher("["), SyntaxError);
  throws(() => testMatcher(""), /vacía/);
});

test("hiding tests combines with the text filter without changing review state", () => {
  const files = ["a.test.ts", "other.ts", "b.spec.ts"].map(path => ({ path, fingerprint: path }));
  const original = setReviewed({}, key, files[1], true);
  const matcher = testMatcher();
  deepStrictEqual(visibleReviewFiles(files, "", true, matcher), [files[1]]);
  deepStrictEqual(visibleReviewFiles(files, "OTHER", true, matcher), [files[1]]);
  deepStrictEqual(visibleReviewFiles(files, "test", true, matcher), []);
  deepStrictEqual(visibleReviewFiles(files, "test", false, matcher), [files[0]]);
  deepStrictEqual(visibleReviewFiles(files, "", true, testMatcher("^other")), [files[0], files[2]]);
  deepStrictEqual(visibleReviewFiles(files, "", true, null), files);
  strictEqual(isReviewed(original, key, files[0]), false);
  strictEqual(isReviewed(original, key, files[1]), true);
});

test("review row limit counts folders and files and honors the remaining budget", () => {
  const files = Array.from({ length: 120 }, (_, i) => ({ path: `src/file${i}.ts` }));
  const flat = limitedReviewRows(files, "flat", new Set(), "pr-pending", 100);
  strictEqual(flat.shown.length, 100);
  strictEqual(flat.omittedFiles, 20);
  const tree = limitedReviewRows(files, "tree", new Set(), "pr-pending", 100);
  strictEqual(tree.shown.length, 100);
  strictEqual(tree.shown[0].kind, "folder");
  strictEqual(tree.omittedFiles, 21);
  strictEqual(limitedReviewRows(files, "tree", new Set(["pr-pending:src"]), "pr-pending", 100).shown.length, 1);
  strictEqual(limitedReviewRows(files, "flat", new Set(), "pr-reviewed", 0).omittedFiles, 120);
});

test("comment badge totals replies per path, includes resolved and omits outdated threads", () => {
  const counts = commentCounts([
    { path: "a.ts", comments: { totalCount: 65, nodes: [{}] } },
    { path: "a.ts", isResolved: true, comments: { totalCount: 2 } },
    { path: "a.ts", isOutdated: true, comments: { totalCount: 10 } },
    { path: "b.ts", comments: { nodes: [{}, {}] } },
  ]);
  strictEqual(counts.get("a.ts"), 67);
  strictEqual(counts.get("b.ts"), 2);
  strictEqual(counts.has("c.ts"), false);
});

const a = "a".repeat(40), b = "b".repeat(40);
const raw = (oldMode = "100644", newMode = "100644", old = a, next = b, status = "M", path = "src/file.js") =>
  `:${oldMode} ${newMode} ${old} ${next} ${status}\0${path}\0`;
const key = reviewKey("/repo", null, { id: "PR_1" });

test("raw metadata preserves special paths and handles additions, deletions and binary blobs", () => {
  const files = reviewFiles(raw() + raw("000000", "100644", "0".repeat(40), b, "A", "a\nb\t.txt") +
    raw("100644", "000000", a, "0".repeat(40), "D", "deleted.png"));
  strictEqual(files.length, 3);
  strictEqual(files[1].path, "a\nb\t.txt");
  strictEqual(files[2].status, "D");
  deepStrictEqual(reviewFiles(""), []);
  throws(() => reviewFiles(":broken\0path\0"));
});

test("marks are reversible and survive unrelated commits and JSON persistence", () => {
  const [file] = reviewFiles(raw());
  const original = {};
  const state = JSON.parse(JSON.stringify(setReviewed(original, key, file, true)));
  strictEqual(isReviewed(state, key, file), true);
  strictEqual(isReviewed(state, key, { ...file }), true);
  strictEqual(isReviewed(setReviewed(state, key, file, false), key, file), false);
  deepStrictEqual(original, {});
});

test("content, base blob, modes, path, repository, machine and PR isolate progress", () => {
  const [file] = reviewFiles(raw());
  const state = setReviewed({}, key, file, true);
  for (const changed of [
    reviewFiles(raw("100644", "100755"))[0],
    reviewFiles(raw("100644", "100644", b, a))[0],
    { ...file, path: "renamed.js" },
  ]) strictEqual(isReviewed(state, key, changed), false);
  for (const other of [
    reviewKey("/other", null, { id: "PR_1" }),
    reviewKey("/repo", "remote", { id: "PR_1" }),
    reviewKey("/repo", null, { id: "PR_2" }),
  ]) strictEqual(isReviewed(state, other, file), false);
});

test("prototype-like filenames round trip safely", () => {
  const [file] = reviewFiles(raw("100644", "100644", a, b, "M", "__proto__"));
  const state = JSON.parse(JSON.stringify(setReviewed({}, key, file, true)));
  strictEqual(isReviewed(state, key, file), true);
  strictEqual(isReviewed(state, key, { path: "constructor", fingerprint: file.fingerprint }), false);
});

test("real Git: pinned PR diff, merge base, binary/deleted files, invalidation and no index writes", async () => {
  const root = mkdtempSync("/tmp/opencode/review-state-");
  const git = args => {
    const result = spawnSync("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args], { cwd: root, encoding: "utf8" });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr };
  };
  const ok = args => {
    const result = git(args);
    strictEqual(result.code, 0, result.stderr);
    return result.stdout.trim();
  };
  const commit = message => { ok(["add", "-A"]); ok(["commit", "-qm", message]); return ok(["rev-parse", "HEAD"]); };
  try {
    ok(["init", "-q"]);
    ok(["config", "user.name", "Review test"]);
    ok(["config", "user.email", "review@example.invalid"]);
    writeFileSync(`${root}/file.txt`, "before\n");
    writeFileSync(`${root}/deleted.txt`, "delete me\n");
    writeFileSync(`${root}/binary.bin`, Buffer.from([0, 1]));
    const initial = commit("initial");
    ok(["checkout", "-qb", "feature"]);
    writeFileSync(`${root}/file.txt`, "after\n");
    writeFileSync(`${root}/binary.bin`, Buffer.from([0, 2]));
    writeFileSync(`${root}/special\tname\n.txt`, "new\n");
    unlinkSync(`${root}/deleted.txt`);
    const head = commit("feature");
    const pr = { id: "PR_test", baseRefOid: initial, headRefOid: head };
    const first = await readReview(git, pr);
    strictEqual(first.files.length, 4);
    strictEqual(first.files.find(file => file.path === "binary.bin").binary, true);
    strictEqual(first.files.find(file => file.path === "deleted.txt").status, "D");
    strictEqual(first.files.find(file => file.path === "file.txt").add, 1);
    strictEqual(first.files.find(file => file.path === "special\tname\n.txt").add, 1);
    const file = first.files.find(file => file.path === "file.txt");
    const state = setReviewed({}, key, file, true);
    writeFileSync(`${root}/unrelated.txt`, "unrelated\n");
    const unrelated = commit("unrelated");
    const second = await readReview(git, { ...pr, headRefOid: unrelated });
    strictEqual(isReviewed(state, key, second.files.find(file => file.path === "file.txt")), true);
    writeFileSync(`${root}/file.txt`, "new revision\n");
    const changed = commit("changed");
    const third = await readReview(git, { ...pr, headRefOid: changed });
    strictEqual(isReviewed(state, key, third.files.find(file => file.path === "file.txt")), false);
    ok(["checkout", "-qb", "base-moved", initial]);
    writeFileSync(`${root}/base-only.txt`, "base only\n");
    const moved = commit("base moved");
    writeFileSync(`${root}/file.txt`, "uncommitted local contents\n");
    const index = ok(["ls-files", "--stage", "-z"]);
    const status = ok(["status", "--porcelain", "-z"]);
    const pinned = await readReview(git, { ...pr, baseRefOid: moved });
    strictEqual(pinned.base, initial);
    deepStrictEqual(pinned.files, first.files);
    strictEqual(ok(["ls-files", "--stage", "-z"]), index);
    strictEqual(ok(["status", "--porcelain", "-z"]), status);
    await rejects(readReview(git, { ...pr, headRefOid: b }), /Faltan revisiones/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
