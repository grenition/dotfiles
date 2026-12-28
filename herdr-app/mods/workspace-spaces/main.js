import { View, div } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, ScrollHandle } from "gpui-base";
import {
  agents,
  closeOverlay,
  home,
  layout,
  panes,
  props,
  run,
  shared,
  spaces,
  terminals,
  theme,
} from "herdr";

const titles = { spaces: "Spaces", sessions: "Sessions", agents: "Agents" };
const shortcuts = [..."1234567890"];

function agentRows(order) {
  const listed = new Map(agents().map((a) => [a.address, a]));
  const live = new Map(
    terminals()
      .filter((t) => t.state === "live")
      .map((t) => [t.address, t]),
  );
  const rank = (t) => order.get(t.address) ?? order.size;
  const byRecent = (a, b) => rank(a) - rank(b);
  const children = Map.groupBy(live.values(), (t) => t.parent);
  const rows = [];
  function add(t, depth, parent) {
    const agent = listed.get(t.address);
    const program = t.program?.name;
    const title =
      agent?.pane_name ||
      t.name ||
      agent?.title ||
      t.template ||
      program ||
      t.address;
    rows.push({
      id: t.address,
      pane: agent?.pane,
      active: agent?.focused,
      title,
      depth,
      parent,
      detail: [agent?.space_name, program !== title && program, t.address]
        .filter(Boolean)
        .join("  "),
      status: agent?.status || t.status,
    });
    for (const child of children.get(t.address)?.sort(byRecent) ?? [])
      add(child, depth + 1, title);
  }
  for (const agent of [...listed.values()].sort(byRecent)) {
    let parent = live.get(agent.address)?.parent;
    while (parent && !listed.has(parent)) parent = live.get(parent)?.parent;
    if (!parent) add(live.get(agent.address) ?? agent, 0);
  }
  return rows;
}

function rows(scope, order) {
  if (scope === "agents") return agentRows(order);
  const short = (path) => path?.replace(home(), "~");
  if (scope === "spaces")
    return spaces().map((s) => ({
      id: s.id,
      active: s.active,
      title: s.name,
      detail: s.machine || short(s.folder),
    }));
  const all = panes();
  return spaces().flatMap((s) =>
    s.tabs.flatMap((tab) =>
      all
        .filter((p) => p.tab === tab.id && p.terminal)
        .map((p, i) => ({
          id: p.pane,
          active: s.active && tab.active && p.focused,
          title:
            p.name ||
            (tab.named && tab.name) ||
            p.program?.name ||
            p.title ||
            "Shell",
          detail:
            [s.name, tab.panes > 1 && `${tab.index}.${i + 1}`, short(p.cwd)]
              .filter((path) => path && path !== "~")
              .join("  ") || "~",
        })),
    ),
  );
}

function matches(text, query) {
  let pos = 0;
  for (const char of query) {
    pos = text.indexOf(char, pos) + 1;
    if (!pos) return false;
  }
  return true;
}

export default class Picker extends View {
  init(_, cx) {
    this.scope = props()?.scope ?? "agents";
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    if (this.scope === "agents") {
      const parents = new Map(terminals().map((t) => [t.address, t.parent]));
      this.order = new Map();
      for (let id of shared("workspace.recentTerminals") ?? []) {
        while (id && !this.order.has(id)) {
          this.order.set(id, this.order.size);
          id = parents.get(id);
        }
      }
    }
    this.input = InputState.new({ placeholder: "Filter..." });
    const initial = this.list();
    if (this.order) this.order = new Map(initial.map((row, i) => [row.id, i]));
    this.selected = initial.find((row) => row.active);
    this.input.on("change", (_, cx) => {
      this.selected = undefined;
      cx.notify();
    });
    this.input.on("submit", () => this.select(this.selected ?? this.list()[0]));
    this.input.on("focus", (_, cx) => {
      this.searching = true;
      cx.notify();
    });
    this.handle.focus();
  }

  list() {
    const query = this.input.value().trim().toLowerCase();
    const list = rows(this.scope, this.order);
    if (!query) return list;
    return list
      .filter((row) =>
        matches(
          [row.title, row.detail, row.status].join(" ").toLowerCase(),
          query,
        ),
      )
      .map((row) =>
        row.parent
          ? { ...row, depth: 0, detail: row.parent + "  " + row.detail }
          : row,
      );
  }

  select(row) {
    if (!row) return;
    closeOverlay(props().overlay);
    if (this.scope === "agents")
      run(row.pane ? "pane.focus" : "terminal.peek", { terminal: row.id });
    else if (this.scope === "sessions") run("pane.focus", { pane: row.id });
    else run("space.select", { id: row.id });
  }

  render() {
    const t = theme();
    const work = layout()?.children?.find((node) => node.id === "work");
    const pane = work?.children?.find((node) => node.id === "main")?.content
      ?.pane;
    const border = pane?.focus ?? pane?.border;
    const list = this.list();
    const isAgents = this.scope === "agents";
    const index = Math.max(
      0,
      list.findIndex((row) => row.id === this.selected?.id),
    );
    this.selected = list[index];
    if (list.length) this.scroll.scroll_to_item(index);
    const items = list.map((row, i) =>
      h_flex()
        .id(row.id)
        .h(36)
        .flex_none()
        .items_center()
        .px(10)
        .gap(8)
        .rounded(6)
        .cursor_pointer()
        .when(index === i, (el) => el.bg(t.selection))
        .hover((el) => el.bg(t.hover))
        .on_click(() => this.select(row))
        .child(
          div()
            .w(20)
            .text_color(row.active ? t.accent : t.dim)
            .child(shortcuts[i] ?? ""),
        )
        .child(
          div()
            .flex_1()
            .pl((row.depth ?? 0) * 16)
            .truncate()
            .when(row.active, (el) => el.font_semibold())
            .child(row.title),
        )
        .child(
          div()
            .max_w(300)
            .truncate()
            .text_size(12)
            .text_color(t.muted)
            .child(row.detail || ""),
        )
        .when(!!row.status, (el) =>
          el.child(
            div()
              .text_size(12)
              .text_color(t[row.status] ?? t.muted)
              .child(row.status),
          ),
        ),
    );
    return v_flex()
      .id("picker")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .when(!isAgents, (el) =>
        el
          .key_context("WorkspacePicker")
          .on_action("workspace_switch_picker", (_, cx) => {
            this.scope = this.scope === "spaces" ? "sessions" : "spaces";
            this.selected = undefined;
            cx.stop_propagation();
            cx.notify();
          }),
      )
      .p(14)
      .gap(10)
      .bg(t.popover)
      .rounded(pane?.corners?.radii[0] ?? pane?.radius ?? 0)
      .border(border?.width ?? 1)
      .border_color(t[border?.color] ?? border?.color ?? t.border)
      .text_color(t.foreground)
      .text_size(14)
      .when(this.searching, (el) =>
        el.on_action("overlay.close", (_, cx) => {
          this.searching = false;
          this.handle.focus();
          cx.stop_propagation();
          cx.notify();
        }),
      )
      .on_key_down((e, cx) => {
        const key = e.keystroke;
        const normal = !this.searching;
        const shortcut = shortcuts.indexOf(key);
        const count = list.length || 1;
        if (normal && key === "q") closeOverlay(props().overlay);
        else if (normal && shortcut >= 0) this.select(list[shortcut]);
        else if (key === "up" || key === "ctrl-k" || (normal && key === "k"))
          this.selected = list[(index + count - 1) % count];
        else if (key === "down" || key === "ctrl-j" || (normal && key === "j"))
          this.selected = list[(index + 1) % count];
        else if (normal && key === "enter") this.select(this.selected);
        else if (normal && key === "g") this.selected = list[0];
        else if (normal && key === "shift-g") this.selected = list[count - 1];
        else if (normal && (key === "/" || key === "i")) this.input.focus();
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(
        h_flex()
          .items_center()
          .child(div().flex_1().font_semibold().child(titles[this.scope]))
          .child(
            div()
              .text_size(12)
              .text_color(t.muted)
              .child(
                this.searching
                  ? "Ctrl+J/K move    Esc normal"
                  : "j/k move    / search    " +
                      (isAgents ? "Enter open" : "Tab switch"),
              ),
          ),
      )
      .child(
        Input.new(this.input)
          .h(36)
          .flex_none()
          .px(10)
          .rounded(7)
          .border_1()
          .border_color(this.searching ? t.accent : t.border)
          .bg(t.background),
      )
      .child(
        v_flex()
          .id("list")
          .min_h(0)
          .h(Math.min(shortcuts.length, Math.max(1, items.length)) * 36)
          .overflow_y_scroll()
          .track_scroll(this.scroll)
          .children(items)
          .when(!items.length, (el) =>
            el.child(
              div()
                .p(8)
                .text_color(t.muted)
                .child(
                  isAgents && !this.input.value().trim()
                    ? "No active agents"
                    : "No matches",
                ),
            ),
          ),
      );
  }
}
