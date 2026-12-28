import assert from "node:assert/strict";
import test from "node:test";
import { herdr, Picker, Workspace } from "./herdr.js";

function open(scope) {
  herdr.props = () => ({ scope });
  const picker = new Picker();
  picker.init(null, { focus_handle: () => ({ focus() {} }) });
  return picker;
}

test("agent order follows focus, keeps families together and freezes on open", () => {
  const terminals = ["a", "b", "c", "d", "e", "f"].map((address) => ({
    address,
    state: "live",
  }));
  terminals[3].parent = terminals[4].parent = "c";
  terminals[5].state = "exited";
  const agents = terminals.slice(0, 3);
  const state = new Map([["workspace.recentTerminals", ["f"]]]);
  let writes = 0;
  Object.assign(herdr, {
    terminals: () => terminals,
    agents: () => agents,
    shared: (key) => state.get(key),
    setShared(key, value) {
      writes++;
      state.set(key, value);
    },
  });
  const workspace = new Workspace();
  function focus(terminal) {
    herdr.focused = () => ({ terminal });
    workspace.render();
  }
  const ids = (picker) => picker.list().map((row) => row.id);
  assert.deepEqual(ids(open("agents")), ["a", "b", "c", "d", "e"]);
  focus("b");
  focus("e");
  focus("e");
  focus(null);
  assert.equal(writes, 2);
  assert.deepEqual(state.get("workspace.recentTerminals"), ["e", "b"]);
  const picker = open("agents");
  assert.deepEqual(ids(picker), ["c", "e", "d", "b", "a"]);
  assert.equal(picker.list()[1].depth, 1);
  agents[0].status = "done";
  focus("b");
  assert.deepEqual(state.get("workspace.recentTerminals"), ["b", "e"]);
  assert.deepEqual(ids(picker), ["c", "e", "d", "b", "a"]);
  assert.deepEqual(ids(open("agents")), ["b", "c", "e", "d", "a"]);
});

test("moving through compact pickers does not launch a terminal reader", () => {
  const terminals = ["a", "b"].map((address) => ({ address, state: "live" }));
  Object.assign(herdr, {
    agents: () => terminals,
    terminals: () => terminals,
    spaces: () => [
      { id: "s1", tabs: [{ id: "t" }] },
      { id: "s2", tabs: [] },
    ],
    panes: () => [
      { tab: "t", pane: "p1", terminal: "a" },
      { tab: "t", pane: "p2", terminal: "b" },
    ],
    theme: () => ({}),
    layout: () => null,
    shared: () => [],
    exec: () => assert.fail("unexpected process"),
    hc: () => assert.fail("unexpected Core command"),
  });
  const cx = { notify() {}, stop_propagation() {} };
  for (const [scope, second] of [
    ["spaces", "s2"],
    ["sessions", "p2"],
    ["agents", "b"],
  ]) {
    const picker = open(scope);
    const view = picker.render(cx);
    assert.equal(view.kind, "column");
    assert.equal(view.nodes.at(-1).style.id, "list");
    assert.equal(view.nodes.at(-1).style.h, 72);
    view.keyDown({ keystroke: "j" }, cx);
    picker.render(cx);
    assert.equal(picker.selected.id, second);
  }
});
