import { test } from "node:test";
import assert from "node:assert/strict";
import { targetForClick } from "../mods/tabs-autorun-bar/autorun.js";

const space = { id: "s", machine: null };
const tab = { id: "t", named: true, name: "Opencode" };
const pane = { tab: "t", terminal: "t1", program: { shell: true } };

test("only an exact local named tab and one shell is eligible", () => {
  assert.equal(targetForClick(space, tab, [pane]), "t1");
  assert.equal(targetForClick(space, { ...tab, name: "OpenCode" }, [pane]), null);
  assert.equal(targetForClick({ ...space, machine: "other" }, tab, [pane]), null);
  assert.equal(targetForClick(space, tab, [pane, { ...pane, terminal: "t2" }]), null);
  assert.equal(targetForClick(space, tab, [{ ...pane, program: { shell: false } }]), null);
  assert.equal(targetForClick(space, tab, [{ ...pane, terminal: null }]), null);
});
