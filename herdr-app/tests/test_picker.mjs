import assert from "node:assert/strict";
import test from "node:test";
import { herdr, Picker } from "./herdr.js";

function open(scope) {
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
    { address: "child", parent: "busy", status: "done" },
    { address: "pin", parent: "busy", status: "idle", pinned: true },
  ];
  const terminals = agents.map((a) => ({ ...a, state: "live" }));
  terminals.push(
    { address: "wait", state: "live", parent: "parent", status: "blocked" },
    { address: "gone", state: "exited", parent: "parent" },
  );
  Object.assign(herdr, {
    agents: () => agents,
    terminals: () => terminals,
  });
  const picker = open("agents");
  assert.deepEqual(
    picker.list().map((row) => [row.id, row.section, row.depth]),
    [
      ["pin", "pinned", 0],
      ["parent", "blocked", 0],
      ["wait", "blocked", 1],
      ["ready", "done", 0],
      ["busy", "working", 0],
      ["child", "working", 1],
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
      { id: "c", name: "tools", branch: "tools", machine: "server" },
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
  assert.deepEqual(ids(picker), ["a", "b", "c"]);
  picker.input.value = () => "server";
  assert.deepEqual(ids(picker), ["c"]);
  picker.input.value = () => "~/src";
  assert.deepEqual(ids(picker), ["b"]);
  picker.input.value = () => "fix-42";
  assert.deepEqual(ids(picker), ["b"]);
  const cx = { notify() {}, stop_propagation() {} };
  picker.render().keyDown({ keystroke: "enter" }, cx);
  assert.deepEqual(calls, [["space.select", { id: "b" }]]);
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
