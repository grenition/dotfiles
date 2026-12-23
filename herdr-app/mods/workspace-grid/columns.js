import { focused, panes, run, terminals } from "herdr";

const isBlock = (node) => node.type === "block";
const prefix = (tab) => tab.slice(0, tab.lastIndexOf("/") + 1);
export const localId = (id) => id.split("/").pop();
export const tabPanes = (tab) => panes().filter((pane) => pane.tab === tab);

function block({ pane, terminal }) {
  return {
    type: "block",
    id: localId(pane),
    content: { terminal: terminal?.split("/").pop() },
  };
}

// A new tab can be split before its first snapshot exists.
export function singlePane(view) {
  if (view.length === 1) return { type: "row", children: [block(view[0])] };
}

export function blocks(node) {
  return isBlock(node) ? [node] : node.children.flatMap(blocks);
}

function unsized({ size, ...node }) {
  return node;
}

function columns(node) {
  if (isBlock(node)) return [unsized(node)];
  const groups = node.children.map(columns);
  if (node.type === "row") return groups.flat();
  if (node.type !== "column") throw new Error("Unsupported pane layout");

  // Lift a native right split out of the stack so it spans the full tab height.
  const children = groups.flatMap(([first]) => blocks(first));
  return [
    { ...unsized(node), children },
    ...groups.flatMap((group) => group.slice(1)),
  ];
}

export function arrange(root, action) {
  if (root.type !== "row") throw new Error("Unsupported tab layout");
  const cols = columns(root);
  const children =
    action === "start" && cols.length > 1 ? blocks(root).map(unsized) : cols;
  return { ...root, children };
}

export function tiled(root) {
  return (
    root.type === "row" &&
    root.children.every(
      (col) =>
        isBlock(col) || (col.type === "column" && col.children.every(isBlock)),
    )
  );
}

export function matches(tab, root, view = tabPanes(tab)) {
  const base = prefix(tab);
  const saved = blocks(root);
  return (
    saved.length === view.length &&
    saved.every((node, i) => base + node.id === view[i].pane)
  );
}

export function balance(tab, root, { double, restore } = {}) {
  const base = prefix(tab);
  for (const col of root.children) {
    for (const node of [col, ...(col.children ?? [])]) {
      if (!node.id) continue;
      const current = node.size ? node.size.weight : 1;
      const weight = node.id === double ? 2 : 1;
      if (current !== weight || node.id === restore)
        run("layout.resize", { id: base + node.id, weight });
    }
  }
}

function checkRoom(base, columns, stack, right) {
  const axis = right ? "cols" : "rows";
  const sizes = new Map(terminals().map((t) => [t.address, t[axis]]));
  const group = right
    ? columns.map((col) => col.children?.[0] ?? col)
    : blocks(stack);
  let cells = 0;
  for (const pane of group) {
    const size = sizes.get(base + pane.content.terminal);
    if (size == null) return;
    cells += size;
  }
  if (cells < group.length + 2)
    throw new Error("Not enough room for another grid pane");
}

// The next key can arrive after Herdr shows the split but before core saves it.
export function forecast(tab, pending) {
  if (!pending) return;
  const { root, pane, direction } = pending;
  const base = prefix(tab);
  const view = tabPanes(tab);
  const known = new Set(blocks(root).map((node) => base + node.id));
  const added = view.filter((p) => !known.has(p.pane));
  if (added.length !== 1) return;

  const fresh = block(added[0]);
  const reset = (node) => ({ ...node, size: null });
  const children = root.children.map((col) => {
    const rows = blocks(col).map(reset);
    const index = rows.findIndex((p) => p.id === pane);
    if (direction === "down" && index >= 0) rows.splice(index + 1, 0, fresh);
    return rows.length === 1
      ? rows[0]
      : { type: "column", id: isBlock(col) ? null : col.id, children: rows };
  });
  if (direction === "right") children.push(fresh);
  const predicted = { ...root, children };
  if (matches(tab, predicted, view)) return predicted;
}

export function unzoom(pane) {
  if (panes().some((p) => p.pane === pane && p.zoomed))
    run("pane.zoom", { pane });
}

export function split({ tab, pane, cwd }, root, direction) {
  const base = prefix(tab);
  const right = direction === "right";
  const stack = root.children.find((col) =>
    blocks(col).some((node) => base + node.id === pane),
  );
  if (!stack) throw new Error("The target pane has closed");
  checkRoom(base, root.children, stack, right);
  unzoom(pane);

  // Herdr halves the target weight when inserting into an existing row or column.
  const target = right ? root.children.at(-1).id : localId(pane);
  const double = right || !isBlock(stack) ? target : null;
  balance(tab, root, { double });

  const id = base + target;
  const current = focused();
  if (pane === id || !cwd || !current?.pane) {
    run("pane.split", { pane: id, direction });
  } else {
    if (current.pane !== id) run("pane.focus", { pane: id });
    run("terminal.open", { place: direction, folder: cwd });
  }
  if (current?.pane && current.pane !== pane)
    run("pane.focus", { pane: current.pane });
  return { root, pane: localId(pane), direction, double };
}
