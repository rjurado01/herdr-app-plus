import { test } from "node:test";
import { strictEqual } from "node:assert";
import { commentAgentsInSpace, commentCoreStatus, commentLocation } from "../mods/changes-plus/comment-ui.js";

test("composer heading uses real lines, not virtual indexes", () => {
  const rows = [{ kind: "@" }, { old: 17, next: 18 }, { next: 19 }, { next: 20 }, { next: 21 }];
  strictEqual(commentLocation({ layout: "text", start: 1, end: 4 }, rows, []), "Comentario en líneas 18–21");
  strictEqual(commentLocation({ layout: "text", start: 4, end: 1 }, rows, []), "Comentario en líneas 18–21");
  strictEqual(commentLocation({ layout: "text", start: 1 }, rows, []), "Comentario en línea 18");
  strictEqual(commentLocation({ layout: "text", start: 0 }, rows, []), "Comentario");
});

test("split headings keep original line numbers on the left", () => {
  const paired = [{ left: { old: 10, next: 12 }, right: { next: 12 } }, { left: null, right: { next: 13 } }];
  strictEqual(commentLocation({ layout: "text", split: true, side: "left", start: 0, end: 1 }, [], paired), "Comentario en línea 10");
  strictEqual(commentLocation({ layout: "text", split: true, side: "right", start: 0, end: 1 }, [], paired), "Comentario en líneas 12–13");
});
test("comment targets accept unread completed agents without accepting blocked states", () => {
  strictEqual(commentCoreStatus("done"), "idle");
  strictEqual(commentCoreStatus("idle"), "idle");
  strictEqual(commentCoreStatus("working"), "working");
  strictEqual(commentCoreStatus("blocked"), null);
  strictEqual(commentCoreStatus(undefined), null);
});

test("comment targets include all agents only in the diff space", () => {
  const agents = [
    { space: "vm", app: "opencode" },
    { space: "vm", app: "antigravity" },
    { space: "other", app: "opencode" },
  ];
  const selected = commentAgentsInSpace(agents, "vm");
  strictEqual(selected.length, 2);
  strictEqual(selected[0], agents[0]);
  strictEqual(selected[1], agents[1]);
});
