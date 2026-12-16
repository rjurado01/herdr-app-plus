import { test } from "node:test";
import { strictEqual, deepStrictEqual, throws } from "node:assert";
import { inlinePrThread, threadAnchors, threadScrollOffset, applyResolvedThreads, prCommentRequest, editableLastComment, canResolveThread, reviewActionRequest, reviewActionResult, prThreadExcerpt } from "../mods/changes-plus/pr-inline.js";

test("PR excerpts use the first comment's original multiline range on the correct side", () => {
  const thread = {
    line: 42, originalStartLine: 30, originalLine: 31, diffSide: "RIGHT",
    comments: { nodes: [
      { diffHunk: "@@ -20,4 +29,4 @@\n before\n-old first\n-old second\n+new first\n+new second\n after" },
      { diffHunk: "@@ -20 +30 @@\n-other\n+reply" },
    ] },
  };
  const rows = value => prThreadExcerpt(value).rows.map(({ line, kind, text }) => [line, kind, text]);
  deepStrictEqual(rows(thread), [[30, "+", "new first"], [31, "+", "new second"]]);
  deepStrictEqual(rows({ ...thread, line: null, isOutdated: true, originalStartLine: 21, originalLine: 23, diffSide: "LEFT" }),
    [[21, "-", "old first"], [22, "-", "old second"], [23, " ", "after"]]);
  deepStrictEqual(rows({ ...thread, originalStartLine: null }),
    [[31, "+", "new second"]]);
  deepStrictEqual(rows({ ...thread, originalStartLine: 22, startDiffSide: "LEFT" }),
    [[22, "-", "old second"], [30, "+", "new first"], [31, "+", "new second"]]);
});

test("PR excerpts do not guess a location when the original lines are unavailable", () => {
  const thread = { line: 40, originalLine: 39, diffSide: "RIGHT",
    comments: { nodes: [{ diffHunk: "@@ -39 +40 @@\n-old\n+new" }] } };
  strictEqual(prThreadExcerpt(thread), null);
  strictEqual(prThreadExcerpt({ ...thread, originalLine: 40, comments: { nodes: [{}] } }), null);
});

test("thread scroll offset uses rendered row heights and the selected thread", () => {
  const items = [{ row: {}, height: 40 }, { thread: { id: "other" } },
    { row: {}, height: 60 }, { thread: { id: "target" } }];
  strictEqual(threadScrollOffset(items, "target", 20), 120);
  strictEqual(threadScrollOffset(items, "missing", 20), null);
});

test("resolved state survives stale file selections and refreshed reopened threads are visible", () => {
  const cached = [{ id: "thread", line: 3, side: "RIGHT", isResolved: false }];
  const rows = [{ next: 3 }];
  const resolved = applyResolvedThreads(cached, { thread: { value: true } });
  strictEqual(threadAnchors(rows, resolved, false).size, 0);
  strictEqual(cached[0].isResolved, false);
  const reopened = applyResolvedThreads(resolved, { thread: { value: false } });
  strictEqual(threadAnchors(rows, reopened, false).get(0)[0].id, "thread");
  strictEqual(canResolveThread({ ...reopened[0], viewerCanResolve: true }), true);
});

test("refreshed GitHub thread keeps its ID and editing permissions", () => {
  const thread = inlinePrThread({ id: "thread", comments: { totalCount: 1, nodes: [
    { id: "comment", databaseId: 5, viewerDidAuthor: true, viewerCanUpdate: true, author: { login: "me" }, body: "hello" },
  ] } });
  strictEqual(thread.id, "thread");
  strictEqual(thread.replyId, 5);
  strictEqual(editableLastComment(thread)?.id, "comment");
});

test("only the last own editable message in a complete thread can be edited", () => {
  const own = { id: "c1", viewerDidAuthor: true, viewerCanUpdate: true, body: "original" };
  strictEqual(editableLastComment({ commentsComplete: true, comments: [own] }), own);
  for (const thread of [
    null, { commentsComplete: true, comments: [] },
    { commentsComplete: false, comments: [own] },
    { commentsComplete: true, comments: [own, { id: "other", viewerDidAuthor: false }] },
    { commentsComplete: true, comments: [{ ...own, viewerCanUpdate: false }] },
    { commentsComplete: true, comments: [{ ...own, truncated: true }] },
  ]) strictEqual(editableLastComment(thread), null);
});

test("current anchors are exact; outdated anchors are approximate and require an existing file", () => {
  const rows = [{ kind: "@" }, { old: 2, next: 3 }, { old: 9, next: 10 }];
  const threads = [{ id: "a", line: 3, side: "RIGHT" }, { id: "missing", line: 6, side: "RIGHT" },
    { id: "old", originalLine: 8, outdated: true, side: "LEFT" }];
  const result = threadAnchors(rows, threads, false);
  strictEqual(result.get(1)[0].id, "a");
  strictEqual(result.get(2)[0].id, "old");
  strictEqual(result.get(2)[0].side, "RIGHT");
  strictEqual(threadAnchors(rows, [threads[2]], false, false).size, 0);
  strictEqual(threadAnchors(rows, [threads[1]], false).size, 0);
});

test("split anchors honor deleted left-side lines and current right-side approximations", () => {
  const rows = [{ left: { old: 4 }, right: null }, { left: null, right: { next: 6 } }];
  strictEqual(threadAnchors(rows, [{ line: 4, side: "LEFT" }], true).has(0), true);
  strictEqual(threadAnchors(rows, [{ originalLine: 4, outdated: true }], true).has(1), true);
});

test("publish and reply requests keep body/path literal and use distinct endpoints", () => {
  const pr = { url: "https://github.com/example/repo/pull/12", headRefOid: "a".repeat(40) };
  const args = prCommentRequest(pr, "src/a file.ts", "text\n$(literal)", { line: 4, side: "LEFT" });
  strictEqual(args.includes("path=src/a file.ts"), true);
  strictEqual(args.includes("body=text\n$(literal)"), true);
  strictEqual(args.includes("side=LEFT"), true);
  deepStrictEqual(prCommentRequest(pr, "", "reply", null, { replyId: 99 }),
    ["api", "repos/example/repo/pulls/12/comments/99/replies", "--method", "POST", "-f", "body=reply"]);
  throws(() => prCommentRequest(pr, "a", "x", { line: 0, side: "RIGHT" }));
  throws(() => prCommentRequest(pr, "a", "x", null, {}));
  throws(() => prCommentRequest({ url: "https://evil.invalid/a" }, "a", "x", {}));
});

test("inline resolution uses the GitHub thread ID and requires permission", () => {
  const thread = { id: "thread", viewerCanResolve: true, isResolved: false, outdated: true };
  strictEqual(canResolveThread(thread), true);
  const request = reviewActionRequest("resolve", thread);
  strictEqual(request.id, "thread");
  strictEqual(request.operation, "resolveReviewThread");
  strictEqual(reviewActionResult(request, { data: { resolveReviewThread: { thread: { id: "thread", isResolved: true } } } }).isResolved, true);
  throws(() => reviewActionResult(request, { data: { resolveReviewThread: { thread: { id: "thread", isResolved: false } } } }));
  for (const override of [{ viewerCanResolve: false }, { viewerCanResolve: undefined }, { isResolved: true }, { id: null }])
    strictEqual(reviewActionRequest("resolve", { ...thread, ...override }), null);
});

test("thumbs up toggles on the selected message, not the thread or another reply", () => {
  const first = { id: "first" };
  const reply = { id: "reply", reactionGroups: [{ content: "THUMBS_UP", viewerHasReacted: true, users: { totalCount: 3 } }] };
  const thread = { id: "thread", isResolved: true, comments: [first, reply] };
  strictEqual(reviewActionRequest("reaction", thread, { id: "other" }), null);
  strictEqual(reviewActionRequest("reaction", thread, first).operation, "addReaction");
  const request = reviewActionRequest("reaction", thread, reply);
  strictEqual(request.operation, "removeReaction");
  strictEqual(request.id, "reply");
  const subject = { id: "reply", reactionGroups: [{ content: "THUMBS_UP", viewerHasReacted: false, users: { totalCount: 2 } }] };
  strictEqual(reviewActionResult(request, { data: { removeReaction: { subject } } }), subject);
  throws(() => reviewActionResult(request, { errors: [{ message: "Sin permiso" }] }), /Sin permiso/);
  throws(() => reviewActionResult(request, { data: { removeReaction: { subject: first } } }));
});
