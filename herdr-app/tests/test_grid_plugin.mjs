import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { herdr, Workspace, WorkspaceGrid } from "./herdr.js";

const config = (path) =>
  JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));

function setup() {
  const layout = config("layouts/workspace.json");
  const work = layout.children.find(({ id }) => id === "work");
  const title = work.children.find(({ id }) => id === "title");
  const grid = title.children.find(
    ({ content }) => content.mod === "workspace-grid",
  );
  assert.equal(grid.size.px, 0);
  assert.equal(config("mods/workspace-grid/mod.json").place, "none");

  const scope = new AsyncLocalStorage();
  const listeners = new Map();
  const tasks = [];
  const state = new Map([["workspace.panels", ["files", "changes"]]]);
  const actions = [];
  const focused = { tab: "tab", pane: "pane", terminal: "main" };
  const panes = [{ ...focused, focused: true }];
  const terminals = [{ address: "main", cols: 40, rows: 20 }];

  function dispatch(action) {
    const [mod, command] = action.split(".");
    const resolve = listeners.get(mod);
    assert.ok(resolve, `${mod} is not listening for ${command}`);
    listeners.delete(mod);
    resolve(command);
  }

  Object.assign(herdr, {
    checking: () => false,
    closeOverlay: (overlay) => actions.push(["closeOverlay", overlay]),
    exec: async () => ({ code: 0, stdout: "/mock/docs.json" }),
    focused: () => focused,
    machines: () => [],
    nextCommand: () =>
      new Promise((resolve) => listeners.set(scope.getStore(), resolve)),
    notify: ({ body }) => assert.fail(body),
    openOverlay: (spec) => actions.push(["openOverlay", spec]),
    panes: () => panes,
    props: () => undefined,
    run(action, args) {
      if (action.startsWith("workspace-grid.")) dispatch(action);
      else actions.push([action, args]);
    },
    setShared: (key, value) => state.set(key, value),
    shared: (key) => state.get(key),
    spaces: () => [
      { active: true, machine: null, tabs: [{ id: "tab", panes: 1 }] },
    ],
    terminals: () => terminals,
  });
  const context = (mod) => {
    const cx = {
      spawn(fn) {
        const command = scope.getStore();
        const task = scope.run(mod, fn, cx);
        if (command) tasks.push(task);
      },
    };
    return cx;
  };
  const gridContext = context(grid.content.mod);
  const gridView = new WorkspaceGrid();
  gridView.init(null, gridContext);
  const workspaceContext = context("workspace");
  new Workspace().init(null, workspaceContext);
  globalThis.window = { viewport_size: () => ({ width: 800, height: 600 }) };

  const keys = config("keys.json")["layout:workspace"];
  async function press(key) {
    dispatch(keys[key]);
    await setImmediate();
    await Promise.all(tasks.splice(0));
    gridView.render(gridContext);
  }

  function mountPopup(terminal) {
    herdr.props = () => ({ terminal, overlay: "dialog" });
    const view = new Workspace();
    view.init(null, workspaceContext);
    view.render();
    return view;
  }

  return { actions, state, panes, terminals, press, mountPopup };
}

test("starting Workspace preserves the panel choices of other layouts", () => {
  const { state } = setup();
  assert.deepEqual(state.get("workspace.panels"), ["files", "changes"]);
});

test("prefix Shift+C asks for a name before creating a space", async () => {
  const { actions, press } = setup();
  await press("alt-space shift-c");
  assert.equal(actions.length, 1);
  const [[action, dialog]] = actions;
  assert.equal(action, "openOverlay");
  assert.equal(dialog.mod, "prompt");
  assert.equal(dialog.props.command.name, "space.new");
});

test("space shortcuts open the compact dialog and Cmd+P uses the built-in picker", async () => {
  const { actions, press } = setup();
  const keys = config("keys.json");
  const workspace = keys["layout:workspace"];
  assert.equal(workspace["alt-a"], "mod.open:workspace-spaces");
  assert.equal(workspace["alt-shift-s"], undefined);
  assert.equal(workspace["cmd-p"], undefined);
  assert.equal(keys.global["cmd-p"], "mod.open:picker");
  const { overlay } = config("mods/workspace-spaces/mod.json");
  assert.equal(overlay.width, 540);
  assert.equal(overlay.height, undefined);
  for (const key of ["alt-s", "ctrl-shift-s"]) {
    await press(key);
    assert.deepEqual(actions.shift(), [
      "openOverlay",
      { mod: "workspace-spaces", props: { scope: "spaces" }, ...overlay },
    ]);
  }
});

test("grid handles the first split before render and can be toggled off and on", async () => {
  const { actions, press, state } = setup();
  await press("cmd-d");
  assert.deepEqual(actions.splice(0), [
    ["layout.resize", { id: "pane", weight: 2 }],
    ["pane.split", { pane: "pane", direction: "right" }],
  ]);

  await press("alt-shift-g");
  assert.deepEqual(state.get("workspace.gridDisabled"), ["tab"]);
  await press("cmd-d");
  assert.deepEqual(actions.splice(0), [["pane.split", { direction: "right" }]]);
  await press("alt-shift-g");
  assert.deepEqual(state.get("workspace.gridDisabled"), []);
  await press("cmd-shift-d");
  assert.deepEqual(actions.splice(0), [
    ["pane.split", { pane: "pane", direction: "down" }],
  ]);
});

test("scroll keys scroll history or reach the focused alternate screen", async () => {
  const { actions, panes, press } = setup();
  const [focusedPane] = panes;
  focusedPane.scroll = { total: 60, offset: 40, len: 20, from_bottom: 0 };
  panes.unshift({ pane: "other", terminal: "other", scroll: focusedPane.scroll });
  const keys = [
    "pageup",
    "pagedown",
    "home",
    "end",
    "alt-up",
    "alt-down",
    "alt-shift-up",
    "alt-shift-down",
  ];

  for (const key of keys) await press(key);
  assert.deepEqual(actions.splice(0), [
    ["terminal.scroll", { pages: -1 }],
    ["terminal.scroll", { pages: 1 }],
    ["terminal.scroll", { to: "top" }],
    ["terminal.scroll", { to: "bottom" }],
    ["terminal.scroll", { lines: -1 }],
    ["terminal.scroll", { lines: 1 }],
    ["terminal.scroll", { lines: -10 }],
    ["terminal.scroll", { lines: 10 }],
  ]);

  focusedPane.scroll = null;
  for (const key of keys) await press(key);
  assert.deepEqual(actions, keys.map((key) => ["terminal.send_key", { keys: key }]));
});

test("a popup waits for its terminal before docking with grid enabled", async (t) => {
  const { actions, mountPopup, panes, press, terminals } = setup();
  const reads = t.mock.method(herdr, "terminals");
  const popup = mountPopup("popup");
  t.after(() => popup.close());
  assert.ok(reads.mock.callCount() > 0);
  await press("cmd-d");
  popup.render();
  assert.deepEqual(actions, []);

  terminals.push({ address: "popup", state: "live" });
  popup.render();
  assert.deepEqual(actions.splice(0), [
    ["terminal.keep", { terminal: "popup", place: "right" }],
  ]);

  panes.push({ tab: "tab", pane: "docked", terminal: "popup" });
  popup.render();
  assert.deepEqual(actions.splice(0), [["closeOverlay", "dialog"]]);
});

test("closing a popup during terminal.keep preserves the terminal", async () => {
  const { actions, mountPopup, press, terminals } = setup();
  await press("alt-shift-g");
  terminals.push({ address: "docking", state: "live" });
  const docking = mountPopup("docking");
  await press("cmd-shift-d");
  await docking.close();
  assert.deepEqual(actions.splice(0), [
    ["terminal.keep", { terminal: "docking", place: "down" }],
  ]);

  await press("cmd-d");
  assert.deepEqual(actions, [["pane.split", { direction: "right" }]]);
});

test("closing an undocked popup cleans up live and starting terminals", async () => {
  const { actions, mountPopup, terminals } = setup();
  terminals.push({ address: "undocked", state: "live" });
  await mountPopup("undocked").close();
  assert.deepEqual(actions.splice(0), [
    ["terminal.kill", { terminal: "undocked" }],
  ]);

  herdr.exec = async (...args) => actions.push(args);
  await mountPopup("starting").close();
  assert.deepEqual(actions.splice(0), [["hc", ["kill", "starting"]]]);
});

test("a popup without a target space still owns its terminal", async () => {
  const { actions, mountPopup, press, terminals } = setup();
  herdr.spaces = () => [];
  herdr.notify = ({ level }) => actions.push(["notify", level]);
  terminals.push({ address: "popup", state: "live" });
  const popup = mountPopup("popup");
  await press("cmd-d");
  await popup.close();
  assert.deepEqual(actions, [
    ["notify", "warning"],
    ["terminal.kill", { terminal: "popup" }],
  ]);
});
