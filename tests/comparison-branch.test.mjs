import { test } from "node:test";
import { deepStrictEqual } from "node:assert";
import { comparisonBranch } from "../mods/changes-plus/comparison-branch.js";

function gitWith(results, calls) {
  return async args => {
    calls.push(args);
    return results.shift() ?? { code: 1, stdout: "" };
  };
}

test("a configured remote branch takes precedence and is passed as a full ref", async () => {
  const calls = [];
  const git = gitWith([{ code: 0 }], calls);
  deepStrictEqual(await comparisonBranch(git, " origin/develop "), { ref: "refs/remotes/origin/develop", name: "origin/develop" });
  deepStrictEqual(calls, [["show-ref", "--verify", "--quiet", "refs/remotes/origin/develop"]]);
});

test("a missing configured branch reports an error instead of falling back", async () => {
  const calls = [];
  const result = await comparisonBranch(gitWith([{ code: 1 }], calls), "origin/missing");
  deepStrictEqual(result, { error: "No existe la rama remota origin/missing. Comprueba la rama y el último fetch." });
  deepStrictEqual(calls.length, 1);
});

test("automatic selection prefers the tracked remote default", async () => {
  const calls = [];
  const git = gitWith([{ code: 0, stdout: "upstream/feature\n" }, { code: 0, stdout: "upstream/main\n" }], calls);
  deepStrictEqual(await comparisonBranch(git, ""), { ref: "refs/remotes/upstream/HEAD", name: "upstream/main" });
});

test("automatic selection falls back to upstream or nothing", async () => {
  const git = gitWith([{ code: 0, stdout: "origin/feature\n" }, { code: 1 }], []);
  deepStrictEqual(await comparisonBranch(git, ""), { ref: "@{u}", name: "origin/feature" });
  deepStrictEqual(await comparisonBranch(gitWith([{ code: 1 }, { code: 1 }], []), ""), null);
});
