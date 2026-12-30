import assert from "node:assert/strict";
import test from "node:test";
import { Grid, herdr, mockCore } from "./herdr.js";

globalThis.window = { viewport_size: () => ({ width: 800, height: 600 }) };

const docsPath = "/state/herdr-core/default/docs.json";
const block = (id, weight = 1) => ({
  type: "block",
  id,
  size: { weight },
  content: { terminal: "term-" + id },
});
const column = (id, ...children) => ({
  type: "column",
  id,
  size: { weight: 1 },
  children,
});
const row = (...children) => ({ type: "row", id: "tab", children });
const resize = (id, weight) => ["layout.resize", { id, weight }];
const splitPane = (pane, direction) => ["pane.split", { pane, direction }];

function mixedLayout(firstWeight = 1) {
  return row(
    block("first", firstWeight),
    column("stack", block("upper"), block("lower")),
  );
}

function nestedRow() {
  return row(row(block("first"), block("middle")), block("last"));
}

function resizeWindow(t, update) {
  t.mock.method(globalThis.window, "viewport_size", () => ({
    width: 801,
    height: 600,
  }));
  update();
}

function expectLayoutTimeout(t, cx, expectedErrors) {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  cx.sleep = async () => {
    now += 1500;
  };
  expectedErrors.push({
    title: "Grid",
    body: "The window has not applied the new layout",
    level: "error",
  });
}

function setup(t, root = row(block("first"))) {
  const snapshot = { id: "tab", root };
  const views = root.children
    .flatMap((node) => node.children ?? [node])
    .map(({ id, content }) => ({
      tab: "tab",
      pane: id,
      terminal: content.terminal,
    }));
  const [first] = views;
  const tabs = [{ id: "tab", panes: views.length, zoomed: false }];
  const active = { ...first, space: "space", cwd: "/origin" };
  const timers = new Set();
  const core = { root, version: 1, requests: [] };
  const actions = [];
  const errors = [];
  const programs = [];
  const terminalSize = { cols: 40, rows: 20 };
  let disabled;

  mockCore(t, (method, params) => {
    core.requests.push(method);
    if (method === "doc.get") {
      const tabs = [{ id: "tab", root: core.root }];
      return {
        result: { version: core.version, value: { spaces: [{ tabs }] } },
      };
    }
    assert.equal(params.version, core.version);
    core.root = params.value.spaces[0].tabs[0].root;
    core.onSave?.();
    return { result: { version: ++core.version } };
  });
  const exec = herdr.exec;
  Object.assign(herdr, {
    exec: async (program, args) => {
      programs.push(program);
      if (program === "sh" && args.length === 2)
        return { code: 0, stdout: docsPath };
      return exec(program, args);
    },
    focused: () => ({ ...active }),
    machines: () => [{ name: null, layout: "ready" }],
    notify: (error) => errors.push(error),
    panes: () => views,
    readTextFile: async (path) => {
      assert.equal(path, docsPath);
      return JSON.stringify({
        "herdr-app": { version: 1, value: { spaces: [{ tabs: [snapshot] }] } },
      });
    },
    run: (...args) => actions.push(args),
    setShared: (_key, value) => {
      disabled = value;
    },
    shared: () => disabled,
    spaces: () => [{ id: "space", tabs, active: true }],
    window: () => ({ visible: true }),
    terminals: () =>
      views.map(({ terminal }) => ({ address: terminal, ...terminalSize })),
  });

  const grid = new Grid();
  const cx = {
    notify() {},
    spawn: (fn) => fn(cx),
    timer: {
      after(_delay, fn) {
        const timer = { fn, cancel: () => timers.delete(timer) };
        timers.add(timer);
        return timer;
      },
    },
  };
  const update = () => grid.update(herdr.spaces(), cx);
  update();
  const expectedErrors = [];
  t.after(() => assert.deepEqual(errors, expectedErrors));
  return {
    active,
    actions,
    core,
    cx,
    expectedErrors,
    grid,
    programs,
    snapshot,
    tabs,
    terminalSize,
    timers,
    update,
    views,
    split: (direction) => grid.split(direction, cx),
    async fire() {
      assert.equal(timers.size, 1);
      const [timer] = timers;
      timer.cancel();
      await timer.fn(cx);
    },
  };
}

test("disabling grid survives reload only for that tab until it closes", async (t) => {
  const { actions, active, cx, grid, tabs, views } = setup(t);
  grid.toggle(cx);
  const restored = new Grid();
  restored.update(herdr.spaces(), cx);
  await restored.split("down", cx);
  assert.deepEqual(actions.splice(0), [["pane.split", { direction: "down" }]]);

  tabs.push({ id: "new", panes: 1 });
  Object.assign(active, { tab: "new", pane: "second", terminal: "term-second" });
  views.push({ ...active });
  restored.update(herdr.spaces(), cx);
  await restored.split("right", cx);
  assert.deepEqual(actions, [resize("second", 2), splitPane("second", "right")]);
  assert.deepEqual(herdr.shared(), ["tab"]);

  tabs.shift();
  restored.update(herdr.spaces(), cx);
  assert.deepEqual(herdr.shared(), []);
});

test("right split opens beside the last stack with the original working directory", async (t) => {
  const { actions, programs, split } = setup(t, mixedLayout(3));

  await split("right");

  assert.deepEqual(actions, [
    resize("first", 1),
    resize("stack", 2),
    ["pane.focus", { pane: "stack" }],
    ["terminal.open", { place: "right", folder: "/origin" }],
  ]);
  assert.deepEqual(programs, ["sh"]);
});

test("down split doubles only the chosen row before splitting it", async (t) => {
  const { actions, programs, split } = setup(
    t,
    row(column("stack", block("first"), block("lower")), block("last")),
  );

  await split("down");

  assert.deepEqual(actions, [resize("first", 2), splitPane("first", "down")]);
  assert.deepEqual(programs, ["sh"]);
});

test("first down split in a column goes straight to the native command", async (t) => {
  const { actions, programs, split } = setup(
    t,
    row(block("first"), block("last")),
  );

  await split("down");

  assert.deepEqual(actions, [splitPane("first", "down")]);
  assert.deepEqual(programs, ["sh"]);
});

test("rapid splits can use the live pane order before docs.json catches up", async (t) => {
  const { active, actions, programs, split, views } = setup(t);
  const run = herdr.run;
  herdr.run = (action, args) => {
    run(action, args);
    if (action === "pane.split" && args.direction === "right") {
      const added = { tab: "tab", pane: "new", terminal: "term-new" };
      views.push(added);
      Object.assign(active, added);
    }
  };

  await Promise.all([split("right"), split("down")]);

  assert.deepEqual(actions, [
    resize("first", 2),
    splitPane("first", "right"),
    splitPane("new", "down"),
  ]);
  assert.deepEqual(programs, ["sh"]);
});

test("a fresh tab does not need its first document to be saved before splitting", async (t) => {
  const { grid, cx, split, actions, programs } = setup(t);
  herdr.readTextFile = () => assert.fail("no saved layout yet");
  grid.toggle(cx);
  await grid.toggle(cx);
  await split("down");
  assert.deepEqual(actions, [splitPane("first", "down")]);
  assert.deepEqual(programs, ["sh"]);
});

test("a second down split waits for the previous pane to receive focus", async (t) => {
  const { active, actions, cx, split, views } = setup(t);
  await split("down");
  let ticks = 0;
  cx.sleep = async () => {
    if (++ticks < 3) return;
    const lower = { tab: "tab", pane: "lower", terminal: "term-lower" };
    views.push(lower);
    Object.assign(active, lower);
  };
  await split("down");
  assert.deepEqual(actions, [
    splitPane("first", "down"),
    resize("lower", 2),
    splitPane("lower", "down"),
  ]);
});

test("enabling grid waits for a closed pane to disappear from the snapshot", async (t) => {
  const { actions, core, cx, grid, snapshot } = setup(
    t,
    row(block("first", 2), block("last")),
  );
  grid.toggle(cx);
  const saved = snapshot.root;
  snapshot.root = row(
    block("first"),
    column("stack", block("last"), block("gone")),
  );
  cx.sleep = async () => {
    snapshot.root = saved;
  };
  await grid.toggle(cx);
  assert.deepEqual(core.requests, []);
  assert.deepEqual(actions, [resize("first", 1)]);
});

test("turning grid back off while reading a tab cancels activation", async (t) => {
  const { actions, core, cx, grid } = setup(t, mixedLayout());
  const read = herdr.readTextFile;
  herdr.readTextFile = (path) => {
    grid.toggle(cx);
    return read(path);
  };
  grid.toggle(cx);
  await grid.toggle(cx);
  assert.deepEqual(herdr.shared(), ["tab"]);
  assert.deepEqual(core.requests, []);
  assert.deepEqual(actions, []);
});

test("disabling grid before sending a reflow leaves the saved layout alone", async (t) => {
  const { actions, core, cx, grid } = setup(t, mixedLayout());
  const write = herdr.writeTextFile;
  herdr.writeTextFile = async (...args) => {
    await write(...args);
    grid.toggle(cx);
  };
  grid.toggle(cx);
  await grid.toggle(cx);
  assert.deepEqual(core.requests, ["doc.get"]);
  assert.deepEqual(actions, []);
});

test("a failed activation read after disabling grid stays silent", async (t) => {
  const { actions, cx, grid } = setup(t, mixedLayout());
  herdr.readTextFile = async () => null;
  herdr.exec = async () => {
    grid.toggle(cx);
    throw new Error("Temporary core error");
  };
  grid.toggle(cx);
  await grid.toggle(cx);
  assert.deepEqual(actions, []);
});

test("grid leaves a mod-only layout intact when it cannot measure the reflow", async (t) => {
  const { core, cx, expectedErrors, grid, views } = setup(t, mixedLayout());
  for (const pane of views) pane.terminal = null;
  expectedErrors.push({
    title: "Grid",
    body: "Grid needs a terminal pane to verify the new layout",
    level: "error",
  });
  grid.toggle(cx);
  await grid.toggle(cx);
  assert.deepEqual(core.requests, []);
  assert.deepEqual(herdr.shared(), ["tab"]);
});

test("a split waits for reflow and ignores a stale tree with identical pane IDs", async (t) => {
  const { actions, core, cx, grid, split, views } = setup(t, mixedLayout());
  grid.toggle(cx);
  views[0].scroll = { len: 35 };
  views[1].scroll = { len: 16 };
  views[2].scroll = { len: 7 };
  core.onSave = () => {
    views[2].scroll.len = 16;
  };
  let ticks = 0;
  cx.sleep = async () => {
    assert.deepEqual(actions, []);
    assert.ok(++ticks <= 2);
    views[ticks].scroll.len = 35;
  };
  await Promise.all([grid.toggle(cx), split("right")]);

  assert.equal(ticks, 2);
  assert.deepEqual(actions, [
    resize("lower", 2),
    ["pane.focus", { pane: "lower" }],
    ["terminal.open", { place: "right", folder: "/origin" }],
  ]);
});

test("a right split asks core for a missing column ID if the snapshot stays stale", async (t) => {
  const { actions, active, core, cx, split, views } = setup(t);
  await split("down");
  const lower = { tab: "tab", pane: "lower", terminal: "term-lower" };
  views.push(lower);
  Object.assign(active, lower);
  cx.sleep = async () => {};
  core.root = row(column("stack", block("first"), block("lower")));
  await split("right");

  assert.deepEqual(actions, [
    splitPane("first", "down"),
    resize("stack", 2),
    ["pane.focus", { pane: "stack" }],
    ["terminal.open", { place: "right", folder: "/origin" }],
  ]);
});

test("a native split after disabling grid waits for the preceding grid split", async (t) => {
  const { grid, split, actions, programs } = setup(t);
  const right = split("right");
  grid.toggle();
  const down = split("down");
  assert.deepEqual(actions, []);
  await Promise.all([right, down]);

  assert.deepEqual(actions, [
    resize("first", 2),
    splitPane("first", "right"),
    ["pane.split", { direction: "down" }],
  ]);
  assert.deepEqual(programs, ["sh"]);
});

test("a queued split keeps the source cwd and restores focus after a tab switch", async (t) => {
  const { active, actions, split, views } = setup(
    t,
    row(block("first"), block("last")),
  );
  views[0].zoomed = true;
  const splitting = split("right");
  Object.assign(active, { tab: "other-tab", pane: "other-pane" });
  await splitting;

  assert.deepEqual(actions, [
    ["pane.zoom", { pane: "first" }],
    resize("last", 2),
    ["pane.focus", { pane: "last" }],
    ["terminal.open", { place: "right", folder: "/origin" }],
    ["pane.focus", { pane: "other-pane" }],
  ]);
});

test("a split can follow a nested row found by the final core lookup", async (t) => {
  const { actions, core, cx, split, terminalSize, views } = setup(
    t,
    row(block("first"), block("last")),
  );
  views.splice(1, 0, { tab: "tab", pane: "middle", terminal: "term-middle" });
  core.root = row(row(block("first"), block("middle")), block("last"));
  core.onSave = () => {
    terminalSize.cols = 26;
  };
  cx.sleep = async () => {};
  await split("down");
  assert.deepEqual(actions, [splitPane("first", "down")]);
});

test("flattening a nested row accepts a width change without waiting for height", async (t) => {
  const { core, cx, fire, snapshot, tabs, terminalSize, update, views } = setup(
    t,
    row(block("first"), block("last")),
  );
  snapshot.root = row(row(block("first"), block("joined")), block("last"));
  views.splice(1, 0, { tab: "tab", pane: "joined", terminal: "term-joined" });
  tabs[0].panes++;
  update();
  core.root = snapshot.root;
  core.onSave = () => {
    terminalSize.cols = 26;
  };
  cx.sleep = () => assert.fail("the row has already resized");
  await fire();
});

test("closing a pane balances a fresh snapshot without a debounce or core lookup", async (t) => {
  const { actions, core, grid, snapshot, tabs, timers, update, views } = setup(
    t,
    mixedLayout(2),
  );
  views.pop();
  tabs[0].panes--;
  snapshot.root = row(block("first", 2), block("upper"));
  update();
  await grid.queues.get("tab");

  assert.equal(timers.size, 0);
  assert.deepEqual(core.requests, []);
  assert.deepEqual(actions, [resize("first", 1)]);
});

test("closing a pane looks up a fresh tree in core when the snapshot has the old container", async (t) => {
  const { actions, core, grid, tabs, timers, update, views } = setup(
    t,
    row(block("first", 2), column("old-stack", block("upper"), block("lower"))),
  );
  views.pop();
  tabs[0].panes--;
  core.root = row(block("first", 2), block("upper", 2));
  update();
  await grid.queues.get("tab");

  assert.equal(timers.size, 0);
  assert.deepEqual(core.requests, ["doc.get"]);
  assert.deepEqual(actions, [resize("first", 1), resize("upper", 1)]);
});

test("immediately closing a new split restores its neighbor even with the pre-split snapshot", async (t) => {
  const { actions, core, grid, split, tabs, update, views } = setup(
    t,
    row(block("first"), block("last")),
  );
  await split("right");
  assert.deepEqual(actions[0], resize("last", 2));
  actions.length = 0;
  views.push({ tab: "tab", pane: "new", terminal: "term-new" });
  tabs[0].panes++;
  update();
  views.pop();
  tabs[0].panes--;
  update();
  await grid.queues.get("tab");

  assert.deepEqual(core.requests, []);
  assert.deepEqual(actions, [resize("last", 1)]);
});

async function closeBothSplits(t, settleFirst) {
  const { active, actions, core, grid, split, tabs, update, views } = setup(
    t,
    row(block("first"), block("last")),
  );
  await split("right");
  const added = { tab: "tab", pane: "right", terminal: "term-right" };
  views.push(added);
  Object.assign(active, added);
  tabs[0].panes++;
  update();
  await split("down");
  views.push({ tab: "tab", pane: "bottom", terminal: "term-bottom" });
  tabs[0].panes++;
  update();
  actions.length = 0;
  core.root = row(block("first"), block("last"), block("right"));
  core.version++;
  views.pop();
  tabs[0].panes--;
  update();
  if (settleFirst) await grid.queues.get("tab");

  core.root = row(block("first"), block("last", 2));
  core.version++;
  views.pop();
  tabs[0].panes--;
  update();
  await grid.queues.get("tab");
  assert.deepEqual(actions, [resize("last", 1)]);
  assert.deepEqual(
    core.requests,
    settleFirst ? ["doc.get", "doc.get"] : ["doc.get"],
  );
}

test("closing two rapid splits checks core when the snapshot predates both", (t) =>
  closeBothSplits(t, false));

test("a second close ignores snapshots older than the last core read", (t) =>
  closeBothSplits(t, true));

test("resizing the window defers work on hidden tabs until selected", async (t) => {
  const { actions, active, fire, timers, update } = setup(
    t,
    row(block("first", 2), block("last")),
  );
  active.tab = "other";
  resizeWindow(t, update);
  assert.equal(timers.size, 0);
  active.tab = "tab";
  update();
  await fire();
  assert.deepEqual(actions, [resize("first", 1)]);
});

test("resizing the window before a close settles still restores the split row", async (t) => {
  const { actions, fire, split, tabs, update, views } = setup(
    t,
    row(column("stack", block("first"), block("lower")), block("last")),
  );
  await split("down");
  actions.length = 0;
  views.splice(1, 0, { tab: "tab", pane: "new", terminal: "term-new" });
  tabs[0].panes++;
  update();
  views.splice(1, 1);
  tabs[0].panes--;
  update();
  resizeWindow(t, update);
  await fire();
  assert.deepEqual(actions, [resize("first", 1)]);
});

test("failure of a superseded close read does not notify the remaining pane", async (t) => {
  const { actions, grid, tabs, update, views } = setup(t, mixedLayout());
  herdr.readTextFile = async () => {
    views.pop();
    tabs[0].panes--;
    update();
    throw new Error("Missing file");
  };
  herdr.exec = async () => ({ code: 1, stderr: "Temporary core error" });
  views.pop();
  tabs[0].panes--;
  update();
  await grid.queues.get("tab");
  assert.deepEqual(actions, []);
});

test("a stale pane count skips disk reads and disabling cancels the retry", async (t) => {
  const { actions, core, fire, grid, tabs, timers, update, views } = setup(
    t,
    mixedLayout(2),
  );
  const read = t.mock.method(herdr, "readTextFile");
  tabs[0].panes--;
  update();
  await grid.queues.get("tab");

  assert.equal(timers.size, 1);
  assert.equal(read.mock.callCount(), 0);
  assert.deepEqual(core.requests, []);
  assert.deepEqual(actions, []);

  views.pop();
  await fire();
  assert.equal(timers.size, 1);
  assert.equal(read.mock.callCount(), 1);
  assert.deepEqual(core.requests, ["doc.get"]);
  assert.deepEqual(actions, []);
  grid.disable("tab");
  assert.equal(timers.size, 0);
});

test("a close read is discarded when the same shape returns after zooming", async (t) => {
  const { actions, core, fire, grid, snapshot, tabs, timers, update, views } =
    setup(t, mixedLayout(2));
  views.pop();
  tabs[0].panes--;
  snapshot.root = row(block("first", 2), block("upper"));
  const read = herdr.readTextFile;
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  herdr.readTextFile = async (path) => {
    started.resolve();
    await release.promise;
    return read(path);
  };

  update();
  const close = grid.queues.get("tab");
  await started.promise;
  tabs[0].zoomed = true;
  update();
  tabs[0].zoomed = false;
  update();
  release.resolve();
  await close;

  assert.deepEqual(actions, []);
  assert.deepEqual(core.requests, []);
  assert.equal(timers.size, 1);
  herdr.readTextFile = read;
  await fire();
  assert.deepEqual(actions, [resize("first", 1)]);
});

test("a stale balance retries while the shape is current and is canceled on shape change or disable", async (t) => {
  const {
    actions,
    fire,
    grid,
    programs,
    snapshot,
    tabs,
    timers,
    update,
    views,
  } = setup(t, row(block("first", 2), block("last")));
  const [tab] = tabs;

  views.push({ tab: "tab", pane: "new", terminal: "term-new" });
  tab.panes++;
  update();
  await fire();
  assert.equal(timers.size, 1);
  assert.deepEqual(actions, []);

  snapshot.root.children.push(block("new"));
  await fire();
  assert.equal(timers.size, 0);
  assert.deepEqual(actions, [resize("first", 1)]);

  views.push({ tab: "tab", pane: "fourth", terminal: "term-fourth" });
  tab.panes++;
  update();
  await fire();
  assert.equal(timers.size, 1);
  const [retry] = timers;
  views.push({ tab: "tab", pane: "fifth", terminal: "term-fifth" });
  tab.panes++;
  update();
  assert.ok(!timers.has(retry));
  await fire();
  assert.equal(timers.size, 1);
  grid.toggle();
  assert.equal(timers.size, 0);
  assert.deepEqual(actions, [resize("first", 1)]);
  assert.deepEqual(programs, ["sh"]);
});

test("a split without room reports the error and leaves a zoomed layout untouched", async (t) => {
  const { actions, expectedErrors, programs, split, terminalSize, views } =
    setup(
      t,
      row(column("stack", block("first", 2), block("lower")), block("last")),
    );
  terminalSize.cols = terminalSize.rows = 1;
  views[0].zoomed = true;
  const error = {
    title: "Grid",
    body: "Not enough room for another grid pane",
    level: "error",
  };
  expectedErrors.push(error, error);

  await split("right");
  await split("down");

  assert.deepEqual(actions, []);
  assert.deepEqual(programs, ["sh"]);
});

test("closing a tab while its balance is loading does not report a stale error", async (t) => {
  const { actions, fire, tabs, update, views } = setup(
    t,
    row(block("first"), block("last")),
  );
  herdr.readTextFile = async () => {
    views.length = tabs.length = 0;
    update();
    return null;
  };
  herdr.exec = async (program, args) =>
    program === "sh" && args.length === 2
      ? { code: 0, stdout: docsPath }
      : { code: 1, stderr: "The target tab has closed" };
  views.push({ tab: "tab", pane: "new", terminal: "term-new" });
  tabs[0].panes++;
  update();
  await fire();
  assert.equal(tabs.length, 0);
  assert.deepEqual(actions, []);
});

test("missing docs.json falls back to reading the tree from core", async (t) => {
  const { actions, core, programs, split } = setup(
    t,
    row(block("first"), block("other")),
  );
  herdr.readTextFile = async () => {
    throw new Error("Missing file");
  };

  await split("down");

  assert.deepEqual(actions, [splitPane("first", "down")]);
  assert.deepEqual(programs, ["sh", "sh"]);
  assert.deepEqual(core.requests, ["doc.get"]);
});

test("a failed activation cancels pending grid splits and leaves native splits working", async (t) => {
  const { grid, cx, split, actions, expectedErrors } = setup(t, mixedLayout());
  grid.toggle(cx);
  herdr.writeTextFile = async () => {
    throw new Error("Disk full");
  };
  expectedErrors.push({ title: "Grid", body: "Disk full", level: "error" });

  await Promise.all([grid.toggle(cx), split("right")]);

  assert.deepEqual(actions, []);
  assert.deepEqual(herdr.shared(), ["tab"]);
  await split("down");
  assert.deepEqual(actions, [["pane.split", { direction: "down" }]]);
});

test("a queued split waits for a hidden tab to display its new layout", async (t) => {
  const { actions, active, core, cx, grid, split, update, views } = setup(
    t,
    mixedLayout(),
  );
  grid.toggle(cx);
  views[0].scroll = { len: 35 };
  core.onSave = () => {
    active.tab = "other";
  };
  const pending = Promise.all([grid.toggle(cx), split("right")]);
  await new Promise(setImmediate);
  update();
  assert.deepEqual(actions, []);

  active.tab = "tab";
  for (const view of views) view.scroll = { len: 35 };
  update();
  await pending;
  assert.deepEqual(actions, [
    resize("lower", 2),
    ["pane.focus", { pane: "lower" }],
    ["terminal.open", { place: "right", folder: "/origin" }],
  ]);
});

for (const stage of ["write", "resize", "hidden frame"]) {
  test(`disabling grid cancels nested splits during ${stage}`, async (t) => {
    const { actions, core, cx, grid, split } = setup(t, nestedRow());
    if (stage === "write") {
      const write = herdr.writeTextFile;
      herdr.writeTextFile = async (...args) => {
        await write(...args);
        grid.toggle(cx);
      };
    } else if (stage === "resize") {
      cx.sleep = async () => grid.toggle(cx);
    } else {
      herdr.window = () => ({ visible: false });
    }
    const splitting = Promise.all([split("right"), split("right")]);
    if (stage === "hidden frame") {
      await new Promise(setImmediate);
      grid.toggle(cx);
    }
    await splitting;
    assert.deepEqual(actions, []);
    assert.deepEqual(
      core.requests,
      stage === "write" ? ["doc.get"] : ["doc.get", "doc.set"],
    );
  });
}

test("a split cannot use a saved layout until the window applies it", async (t) => {
  const { actions, core, cx, grid, split } = setup(t, mixedLayout());
  grid.toggle(cx);
  cx.sleep = async () => grid.toggle(cx);
  await Promise.all([grid.toggle(cx), split("right")]);
  assert.deepEqual(actions, []);
  assert.deepEqual(core.requests, ["doc.get", "doc.set"]);
});

test("disabling grid stops a split retrying a stale snapshot", async (t) => {
  const { actions, core, cx, grid, split, views } = setup(t, mixedLayout());
  views.pop();
  const read = t.mock.method(herdr, "readTextFile");
  cx.sleep = async () => grid.toggle(cx);
  await split("right");
  assert.equal(read.mock.callCount(), 1);
  assert.deepEqual(core.requests, []);
  assert.deepEqual(actions, []);
});

test("zooming during a balance write cancels only the waiting splits", async (t) => {
  const { actions, core, cx, fire, split, tabs, update } = setup(t, nestedRow());
  core.onSave = () => {
    tabs[0].zoomed = true;
    update();
  };
  cx.sleep = () => assert.fail("waiting on an obsolete layout");
  resizeWindow(t, update);
  await Promise.all([fire(), split("right")]);
  assert.deepEqual(actions, []);
  assert.deepEqual(core.requests, ["doc.get", "doc.set"]);

  await split("down");
  assert.deepEqual(actions, [splitPane("first", "down")]);
});

test("a timed out activation never splits against the old visible stack", async (t) => {
  const { actions, cx, expectedErrors, grid, split, views } = setup(
    t,
    mixedLayout(),
  );
  grid.toggle(cx);
  views[0].scroll = { len: 35 };
  expectLayoutTimeout(t, cx, expectedErrors);

  await Promise.all([grid.toggle(cx), split("right")]);

  assert.deepEqual(actions, []);
  assert.deepEqual(herdr.shared(), ["tab"]);
});

test("a timeout while normalizing an external split cancels the rest of the queue", async (t) => {
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => block(id));
  const { actions, core, cx, expectedErrors, snapshot, split } = setup(
    t,
    row(a, b, c, d),
  );
  snapshot.root = core.root = row(a, column("stack", b, row(c, d)));
  expectLayoutTimeout(t, cx, expectedErrors);

  await Promise.all([split("right"), split("right")]);

  assert.deepEqual(actions, []);
  assert.deepEqual(herdr.shared(), ["tab"]);
});

test("an occluded window waits for a new frame without requesting repeated redraws", async (t) => {
  const { actions, cx, grid, split, update, views } = setup(t, mixedLayout());
  grid.toggle(cx);
  views[0].scroll = { len: 35 };
  herdr.window = () => ({ visible: false });
  cx.notify = () => assert.fail("redrew a covered window");
  const pending = Promise.all([grid.toggle(cx), split("right")]);
  await new Promise(setImmediate);
  assert.deepEqual(actions, []);
  herdr.window = () => ({ visible: true });
  for (const view of views) view.scroll = { len: 35 };
  update();
  await pending;
  assert.equal(actions.at(-1)[0], "terminal.open");
});
