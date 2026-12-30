import assert from "node:assert/strict";
import test from "node:test";
import { herdr, Picker } from "./herdr.js";

function open(scope) {
  herdr.checking = () => false;
  herdr.props = () => ({ scope });
  const picker = new Picker();
  picker.init(null, {
    focus_handle: () => ({ focus() {} }),
    timer: { every() {} },
  });
  return picker;
}

const ids = (picker) => picker.list().map((row) => row.id);

test("agents open in sidebar sections with newest changes first and stable shortcuts", () => {
  const agents = [
    { address: "a", status: "working", since: 1, focused: true },
    { address: "b", status: "done", since: 2 },
    { address: "c", status: "idle", since: Date.now() },
    { address: "d", status: "blocked", since: null },
    { address: "e", status: "working", since: 3 },
    { address: "f", status: "idle", since: 1 },
  ];
  Object.assign(herdr, {
    agents: () => agents,
    terminals: () => agents.map((a) => ({ ...a, state: "live" })),
  });
  const picker = open("agents");
  const initial = ["d", "b", "e", "a", "c", "f"];
  assert.deepEqual(ids(picker), initial);
  assert.equal(picker.selected.id, "a");
  assert.deepEqual(
    picker.list().map((row) => row.section),
    ["blocked", "done", "working", "working", "idle", "idle"],
  );
  agents[0].status = "blocked";
  agents[0].since = 4;
  assert.deepEqual(ids(picker), initial);
  assert.equal(picker.list()[3].status, "blocked");
  assert.equal(picker.list()[3].section, "working");
  assert.deepEqual(ids(open("agents")), ["a", "d", "b", "e", "c", "f"]);
});

test("waiting children promote their family; done children stay with a working parent", () => {
  const agents = [
    { address: "busy", status: "working" },
    { address: "parent", status: "idle" },
    { address: "ready", status: "done" },
    { address: "child", pane: "p1", parent: "busy", status: "done" },
    { address: "pin", parent: "busy", status: "idle", pinned: true },
  ];
  const terminals = agents.map((a) => ({ ...a, state: "live" }));
  terminals.push(
    { address: "wait", state: "live", parent: "parent", status: "error" },
    { address: "finished", state: "live", parent: "busy", status: "done" },
    { address: "gone", state: "exited", parent: "parent" },
  );
  Object.assign(herdr, {
    agents: () => agents,
    terminals: () => terminals,
  });
  const picker = open("agents");
  assert.deepEqual(
    picker.list().map((row) => [row.id, row.section, row.depth, row.status]),
    [
      ["pin", "pinned", 0, "idle"],
      ["parent", "blocked", 0, "idle"],
      ["wait", "blocked", 1, "blocked"],
      ["ready", "done", 0, "done"],
      ["busy", "working", 0, "working"],
      ["child", "working", 1, "done"],
      ["finished", "working", 1, "idle"],
    ],
  );
});

test("agent filtering and shortcuts still target agents across section headings", () => {
  const agents = [
    {
      address: "t42",
      pane: "p1",
      space_name: "dotfiles",
      program: { name: "Nessy", icon: "nessy.svg", tint: true },
      title: "Picker",
      status: "idle",
      since: 1,
    },
    { address: "t3", status: "blocked", program: { icon: "agent.png" } },
    { address: "t5", status: "working" },
    { address: "t7", status: "done" },
  ];
  const calls = [];
  Object.assign(herdr, {
    agents: () => agents,
    terminals: () => [],
    theme: () => ({ blocked: "#ee0000" }),
    layout: () => null,
    closeOverlay() {},
    run: (...args) => calls.push(args),
  });
  const picker = open("agents");
  const cx = { notify() {}, stop_propagation() {} };
  picker.render().keyDown({ keystroke: "4" }, cx);
  assert.deepEqual(calls, [["pane.focus", { terminal: "t42" }]]);
  for (const query of ["dotfiles", "nessy", "picker", "t42"]) {
    picker.input.value = () => query;
    assert.deepEqual(ids(picker), ["t42"]);
  }
  picker.input.value = () => "needs you";
  assert.deepEqual(ids(picker), ["t3"]);
});

test("spaces keep their identity when filtering by branch, folder or machine", () => {
  const calls = [];
  Object.assign(herdr, {
    spaces: () => [
      { id: "a", name: "app", branch: "main", active: true },
      { id: "b", name: "👩‍💻 API", branch: "fix-42", folder: "/home/me/src" },
      {
        id: "c",
        name: "tools",
        branch: "tools",
        machine: "server",
        folder: "/home/me2/src",
      },
      { id: "d", name: "mirror", folder: "/mnt/home/me/src" },
      { id: "e", name: "home", folder: "/home/me" },
      { id: "f", name: "local", folder: "" },
      { id: "g", name: "remote", machine: "host", folder: "" },
    ],
    shared: (key) => key === "space.colors" && { b: "#123456" },
    home: () => "/home/me",
    theme: () => ({}),
    layout: () => null,
    closeOverlay() {},
    run: (...args) => calls.push(args),
  });
  const picker = open("spaces");
  assert.equal(picker.selected.id, "a");
  assert.deepEqual(ids(picker), ["a", "b", "c", "d", "e", "f", "g"]);
  assert.deepEqual(picker.list().map((row) => row.detail), [
    "",
    "fix-42",
    "server",
    "",
    "",
    "",
    "host",
  ]);
  picker.input.value = () => "/home/me/src";
  assert.ok(ids(picker).includes("b"));
  for (const [query, expected] of [
    ["server", ["c"]],
    ["~", ["b", "e", "f", "g"]],
    ["local /home/me", ["f"]],
    ["remote /home/me", []],
    ["~/src", ["b"]],
    ["~/sc", ["b"]],
    ["api ~/src", ["b"]],
    ["api /home/me/src", ["b"]],
    ["fix-42", ["b"]],
  ]) {
    picker.input.value = () => query;
    assert.deepEqual(ids(picker), expected, query);
  }
  const cx = { notify() {}, stop_propagation() {} };
  picker.render().keyDown({ keystroke: "enter" }, cx);
  assert.deepEqual(calls, [["space.select", { id: "b" }]]);
});

function closePicker(scope) {
  const entries = [
    { id: "s1", name: "app", address: "t1", pane: "p1" },
    { id: "server/s2", name: "tools", address: "t2", pane: "p2" },
    { id: "s3", name: "tools-api", address: "t3", pane: "p3" },
  ];
  const calls = [];
  Object.assign(herdr, {
    spaces: () => entries,
    agents: () => entries,
    terminals: () => [],
    shared: () => undefined,
    home: () => "/home/me",
    theme: () => ({}),
    layout: () => null,
    closeOverlay: assert.fail,
    openOverlay: assert.fail,
    run: (...args) => calls.push(args),
  });
  const picker = open(scope);
  const cx = { notify() {}, stop_propagation() {} };
  const press = (keystroke) => picker.render().keyDown({ keystroke }, cx);
  return { picker, entries, calls, cx, press };
}

for (const scope of ["spaces", "agents"]) {
  test(`${scope}: Esc cancels inline and j/k work without a focus event`, (t) => {
    const { picker, calls, cx, press } = closePicker(scope);
    const focus = t.mock.method(picker.handle, "focus");
    picker.input.value = () => "tools";
    const [first, second] = ids(picker);
    press("j");
    assert.equal(picker.selected.id, second);
    press("x");
    press("k");
    assert.equal(picker.selected.id, second);
    const stop = t.mock.method(cx, "stop_propagation");
    picker.render()["overlay.close"]({}, cx);
    assert.equal(stop.mock.callCount(), 1);
    assert.equal(focus.mock.callCount(), 1);
    assert.equal(picker.input.value(), "tools");
    assert.equal(picker.selected.id, second);
    press("k");
    assert.equal(picker.selected.id, first);
    press("x");
    press("escape");
    press("j");
    assert.equal(picker.selected.id, second);
    assert.deepEqual(calls, []);
  });

  test(`${scope}: the confirmation stays on its row until cancelled`, () => {
    const { picker, press, entries, calls } = closePicker(scope);
    press("j");
    const target = picker.selected.id;
    press("x");
    entries.push(entries.shift());
    assert.equal(ids(picker)[1], target);
    press("escape");
    assert.equal(ids(picker)[0], target);
    assert.equal(picker.selected.id, target);
    assert.deepEqual(calls, []);
  });

  test(`${scope}: Enter confirms the original target after reordering`, () => {
    const { press, calls, entries } = closePicker(scope);
    press("j");
    press("x");
    press("1");
    entries.push(entries.shift());
    assert.deepEqual(calls, []);
    press("enter");
    assert.deepEqual(calls, [
      scope === "spaces"
        ? ["space.close", { id: "server/s2", confirmed: true }]
        : ["pane.close", { pane: "p2" }],
    ]);
  });

  test(`${scope}: a stale confirmation cannot close another target`, () => {
    const { press, calls, entries } = closePicker(scope);
    press("j");
    press("x");
    if (scope === "spaces") entries.splice(1, 1);
    else entries[1].pane = "replacement";
    press("enter");
    assert.deepEqual(calls, []);
  });
}

test("x is text during search and never closes a missing pane or empty selection", () => {
  Object.assign(herdr, {
    agents: () => [{ address: "parent", pane: "p1" }],
    terminals: () => [{ address: "child", parent: "parent", state: "live" }],
    spaces: () => [{ id: "s1", name: "app" }],
    shared: () => undefined,
    home: () => "/home/me",
    theme: () => ({}),
    layout: () => null,
    closeOverlay: assert.fail,
    openOverlay: assert.fail,
    run: assert.fail,
  });
  const cx = { notify() {}, stop_propagation() {} };
  for (const scope of ["spaces", "agents"]) {
    const picker = open(scope);
    picker.searching = true;
    picker.render().keyDown({ keystroke: "x" }, { stop_propagation: assert.fail });
    picker.searching = false;
    if (scope === "agents") {
      picker.render().keyDown({ keystroke: "j" }, cx);
      assert.equal(picker.selected.id, "child");
      picker.render().keyDown({ keystroke: "x" }, cx);
      assert.ok(!picker.pendingClose);
    }
    picker.input.value = () => "no matches";
    picker.render().keyDown({ keystroke: "x" }, cx);
    assert.ok(!picker.pendingClose);
  }
});

test("Shift+H/J/K/L jump ten rows in both pickers, clamp at edges and allow typing", () => {
  const entries = Array.from({ length: 15 }, (_, i) => ({
    id: String(i),
    name: String(i),
    address: String(i),
    state: "live",
  }));
  Object.assign(herdr, {
    agents: () => entries,
    terminals: () => entries,
    spaces: () => entries,
    shared: () => undefined,
    home: () => "/home/me",
    theme: () => ({}),
    layout: () => null,
  });
  for (const scope of ["agents", "spaces"]) {
    const picker = open(scope);
    for (const [keystroke, expected] of [
      ["shift-j", "10"],
      ["shift-l", "14"],
      ["shift-k", "4"],
      ["shift-h", "0"],
    ]) {
      const cx = { notify() {}, stop_propagation() {} };
      picker.render().keyDown({ keystroke }, cx);
      assert.equal(picker.selected.id, expected, `${scope}: ${keystroke}`);
    }
    picker.searching = true;
    const cx = { stop_propagation: assert.fail };
    picker.render().keyDown({ keystroke: "shift-j" }, cx);
    assert.equal(picker.selected.id, "0");
  }
});

test("moving through compact pickers does not launch a terminal reader", () => {
  const terminals = ["a", "b"].map((address) => ({ address, state: "live" }));
  Object.assign(herdr, {
    agents: () => terminals,
    terminals: () => terminals,
    spaces: () => [
      { id: "s1", name: "one" },
      { id: "s2", name: "two" },
    ],
    shared: () => undefined,
    home: () => "/home/me",
    theme: () => ({}),
    layout: () => null,
    exec: () => assert.fail("unexpected process"),
    hc: () => assert.fail("unexpected Core command"),
  });
  const cx = { notify() {}, stop_propagation() {} };
  for (const [scope, second] of [
    ["spaces", "s2"],
    ["agents", "b"],
  ]) {
    const picker = open(scope);
    const view = picker.render(cx);
    assert.equal(view.kind, "column");
    assert.equal(view.nodes.at(-1).style.id, "list");
    assert.equal(view.nodes.at(-1).style.h, scope === "agents" ? 90 : 60);
    view.keyDown({ keystroke: "j" }, cx);
    picker.render(cx);
    assert.equal(picker.selected.id, second);
  }
});
