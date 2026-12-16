// A shell is not proof of an empty command line. This is an explicit-risk trial.
export function targetForClick(space, tab, allPanes) {
  if (!space || space.machine != null || !tab?.named || tab.name !== "Opencode") return null;
  const relevant = allPanes.filter(p => p.tab === tab.id);
  if (relevant.length !== 1) return null;
  const pane = relevant[0];
  if (!pane.terminal || !pane.program?.shell) return null;
  return pane.terminal;
}
