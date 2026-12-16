// Resolve only remote-tracking branches; never interpret the input as a Git option.
export async function comparisonBranch(git, configured) {
  const name = typeof configured === "string" ? configured.trim() : "";
  if (name) {
    const ref = `refs/remotes/${name}`;
    const result = await git(["show-ref", "--verify", "--quiet", ref]);
    return result.code === 0 ? { ref, name } : { error: `No existe la rama remota ${name}. Comprueba la rama y el último fetch.` };
  }
  const upstream = await git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]);
  const tracked = upstream.code === 0 ? upstream.stdout.trim() : null;
  const remote = tracked?.split("/")[0] ?? "origin";
  const remoteHead = await git(["symbolic-ref", "--short", `refs/remotes/${remote}/HEAD`]);
  return remoteHead.code === 0 && remoteHead.stdout.trim()
    ? { ref: `refs/remotes/${remote}/HEAD`, name: remoteHead.stdout.trim() }
    : tracked ? { ref: "@{u}", name: tracked } : null;
}
