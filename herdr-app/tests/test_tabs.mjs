import assert from "node:assert/strict";
import test from "node:test";
import { herdr, Tabs } from "./herdr.js";

function openTabs({ visible = [], panes = [], hidden } = {}) {
  Object.assign(herdr, {
    props: () => ({ hidden, overlay: "tabs" }),
    spaces: () => [{ active: true, tabs: visible }],
    panes: () => panes,
    theme: () => ({}),
    layout: () => null,
    settings: () => ({ zoom: 1 }),
    window: () => null,
  });
  const tabs = new Tabs();
  tabs.init(null, { focus_handle: () => ({ focus() {} }) });
  return tabs;
}

test("horizontal wheel events still measure overflow without switching tabs", (t) => {
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  const run = t.mock.fn();
  herdr.run = run;
  const tabs = openTabs();
  const measure = t.mock.method(tabs, "measure", () => {});
  const row = tabs.render();
  const wheel = (x, y, delta_lines) =>
    row.scrollWheel({ delta: { x, y }, delta_lines }, {});
  wheel(0, 20);
  now += 50;
  wheel(0, 65);
  now += 100;
  const measured = measure.mock.callCount();
  wheel(40, 0);
  wheel(40, 0, { x: 3, y: 0 });
  assert.equal(measure.mock.callCount(), measured + 2);
  wheel(0, -40, { x: 0, y: -3 });
  assert.deepEqual(run.mock.calls.map((call) => call.arguments), [
    ["tab.prev"],
    ["tab.next"],
  ]);
});

test("the tab row and hidden menu use the first agent or the first pane", () => {
  const visible = [
    { id: "agent", index: 1 },
    { id: "shell", index: 2 },
    { id: "empty", index: 3 },
  ];
  const panes = [
    { tab: "agent", program: { name: "Shell" } },
    { tab: "shell", program: { name: "First shell" } },
    { tab: "agent", title: "First agent", program: { agent: true } },
    { tab: "shell", program: { name: "Second shell" } },
    { tab: "agent", title: "Second agent", program: { agent: true } },
  ];
  const row = openTabs({ visible, panes }).render({ timer: { after() {} } });
  const barItems = row.nodes[0].nodes[0].nodes.map((slot) => slot.nodes[0]);
  const hidden = visible.map(({ id }) => id);
  const menu = openTabs({ visible, panes, hidden }).render();
  const labels = (items) =>
    items.map((item) =>
      item.nodes.find((node) => Object.hasOwn(node.style, "truncate")).nodes[0],
    );
  const expected = ["First agent", "First shell", "Terminal"];
  assert.deepEqual(labels(barItems), expected);
  assert.deepEqual(labels(menu.nodes[0].nodes), expected);
});

test("the hidden tab menu only handles unmodified shortcuts", (t) => {
  const closeOverlay = t.mock.fn();
  const run = t.mock.fn();
  Object.assign(herdr, { closeOverlay, run });
  const tabs = openTabs({
    visible: [{ id: "a" }, { id: "b" }],
    hidden: ["a", "b"],
  });
  const menu = tabs.render().nodes[0];
  for (const [key, keystroke] of [
    ["j", "ctrl-j"],
    ["down", "shift-down"],
    ["enter", "cmd-enter"],
    ["escape", "alt-escape"],
  ]) {
    menu.keyDown({ key, keystroke }, { stop_propagation: assert.fail });
  }
  assert.equal(closeOverlay.mock.callCount(), 0);
  assert.equal(run.mock.callCount(), 0);
  const cx = { stop_propagation() {}, notify() {} };
  menu.keyDown({ key: "j", keystroke: "j" }, cx);
  menu.keyDown({ key: "enter", keystroke: "enter" }, cx);
  assert.deepEqual(closeOverlay.mock.calls[0].arguments, ["tabs"]);
  assert.deepEqual(run.mock.calls[0].arguments, ["tab.select", { id: "b" }]);
});
