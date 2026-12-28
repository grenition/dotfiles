import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, ScrollHandle } from "gpui-base";
import {
  agents,
  closeOverlay,
  home,
  layout,
  panes,
  props,
  run,
  spaces,
  terminals,
  theme,
} from "herdr";

const titles = { spaces: "Spaces", sessions: "Sessions", agents: "Agents" };
const shortcuts = [..."1234567890"];
const statuses = {
  pinned: "Pinned",
  blocked: "Needs you",
  done: "Done",
  working: "Working",
  idle: "Idle",
};
const sections = Object.keys(statuses);

function familySection(agent, family) {
  if (agent.pinned) return "pinned";
  if (family.some((row) => row.status === "blocked")) return "blocked";
  if (agent.status === "done") return "done";
  if (family.some((row) => row.status === "working")) return "working";
  return "idle";
}

function agentRows(order) {
  const listed = new Map(agents().map((a) => [a.address, a]));
  const live = new Map(
    terminals()
      .filter((t) => t.state === "live")
      .map((t) => [t.address, t]),
  );
  const children = Map.groupBy(live.values(), (t) => t.parent);
  const families = [];
  function add(family, t, depth, parent) {
    const agent = listed.get(t.address);
    const program = agent?.program ?? t.program;
    const title =
      agent?.pane_name ||
      t.name ||
      agent?.title?.replace(/^(?:[◐◓◑◒⠁-⣿]\s*|\[ [!.] \] )/u, "") ||
      t.template ||
      program?.name ||
      t.address;
    family.push({
      id: t.address,
      pane: agent?.pane,
      active: agent?.focused,
      title,
      depth,
      parent,
      space: agent?.space_name,
      program,
      status: agent?.status ?? (t.status === "error" ? "blocked" : t.status),
      since: agent?.since,
    });
    for (const child of children.get(t.address) ?? []) {
      if (!listed.get(child.address)?.pinned)
        add(family, child, depth + 1, title);
    }
  }
  for (const agent of listed.values()) {
    let parent = live.get(agent.address)?.parent;
    while (parent && !listed.has(parent)) parent = live.get(parent)?.parent;
    if (parent && !agent.pinned) continue;
    const family = [];
    add(family, live.get(agent.address) ?? agent, 0);
    if (!order.has(agent.address)) {
      order.set(agent.address, {
        section: familySection(agent, family),
        since: agent.since ?? 0,
        seq: agent.seq ?? 0,
      });
    }
    const position = order.get(agent.address);
    for (const row of family) row.section = position.section;
    families.push({ ...position, family });
  }
  families.sort(
    (a, b) =>
      sections.indexOf(a.section) - sections.indexOf(b.section) ||
      b.since - a.since ||
      b.seq - a.seq,
  );
  return families.flatMap(({ family }) => family);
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

function duration(since) {
  const minutes = Math.floor((Date.now() - since) / 60000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

function agentStatus(status, t) {
  if (status === "working")
    return svg("mods/workspace-chrome/spinner.svg")
      .size(12)
      .text_color(t.working)
      .spin(900);
  if (status === "blocked")
    return h_flex()
      .size(14)
      .rounded(4)
      .items_center()
      .justify_center()
      .bg(t.blocked + "26")
      .text_color(t.blocked)
      .text_size(11)
      .font_bold()
      .child("!");
  const dot = div().size(7).rounded(4);
  return status === "idle"
    ? dot.border(1.5).border_color(t.idle)
    : dot.bg(t[status] ?? t.dim);
}

function agentContent(row, t) {
  const { program, space, title, status, since } = row;
  const ink = status === "idle" && !row.active ? t.muted : t.foreground;
  const detail = space && space !== title;
  return h_flex()
    .flex_1()
    .min_w(0)
    .pl(row.depth * 16)
    .items_center()
    .gap(9)
    .text_size(13)
    .when(!!program?.icon, (el) =>
      el.child(
        program.tint
          ? svg(program.icon).size(16).flex_none().text_color(t.foreground)
          : image(program.icon).size(16).flex_none(),
      ),
    )
    .child(
      h_flex()
        .flex_1()
        .min_w(0)
        .gap(5)
        .items_center()
        .child(
          div()
            .min_w(0)
            .when(!!detail, (el) => el.max_w(170))
            .truncate()
            .text_color(ink)
            .when(row.active, (el) => el.font_semibold())
            .child(space || title),
        )
        .when(!!detail, (el) =>
          el.child(
            div()
              .flex_1()
              .min_w(0)
              .truncate()
              .text_color(t.dim)
              .child(`· ${title}`),
          ),
        ),
    )
    .when(since != null, (el) =>
      el.child(
        div()
          .flex_none()
          .text_size(11)
          .text_color(t.dim)
          .child(duration(since)),
      ),
    )
    .when(!!status, (el) =>
      el.child(
        h_flex()
          .w(14)
          .flex_none()
          .justify_center()
          .child(agentStatus(status, t)),
      ),
    );
}

function agentHeader(section, count, t) {
  const color = section === "idle" || section === "pinned" ? t.dim : t[section];
  return h_flex()
    .px(8)
    .pt(8)
    .h(30)
    .flex_none()
    .gap(6)
    .items_center()
    .text_size(11)
    .font_medium()
    .child(div().text_color(color).child(statuses[section]))
    .child(div().text_color(t.dim).child(String(count)));
}

export default class Picker extends View {
  init(_, cx) {
    this.scope = props()?.scope ?? "agents";
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.input = InputState.new({ placeholder: "Filter..." });
    if (this.scope === "agents") {
      this.order = new Map();
      cx.timer.every(30000, (cx) => cx.notify());
    }
    const initial = this.list();
    this.selected = initial.find((row) => row.active) ?? initial[0];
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
      .filter((row) => {
        const fields =
          this.scope === "agents"
            ? [
                row.title,
                row.space,
                row.program?.name,
                row.id,
                row.status,
                statuses[row.status],
              ]
            : [row.title, row.detail];
        return matches(fields.join(" ").toLowerCase(), query);
      })
      .map((row) =>
        row.parent ? { ...row, depth: 0, space: row.space || row.parent } : row,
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
    const height = isAgents ? 30 : 36;
    const groups = isAgents
      ? Map.groupBy(list, (row) => row.section)
      : new Map();
    const items = list.map((row, i) => {
      const item = h_flex()
        .id(row.id)
        .h(height)
        .flex_none()
        .items_center()
        .px(isAgents ? 8 : 10)
        .gap(8)
        .rounded(isAgents ? 8 : 6)
        .cursor_pointer()
        .when(index === i, (el) => el.bg(isAgents ? t.selected : t.selection))
        .hover((el) => el.bg(t.hover))
        .on_click(() => this.select(row))
        .child(
          div()
            .w(isAgents ? 14 : 20)
            .when(isAgents, (el) => el.flex_none().text_size(11))
            .text_color(row.active ? t.accent : t.dim)
            .child(shortcuts[i] ?? ""),
        );
      if (isAgents) {
        item.child(agentContent(row, t));
        const group = groups.get(row.section);
        if (row !== group[0]) return item;
        const count = group.filter((agent) => !agent.depth).length;
        // Keep one scroll target per shortcut, even at the section boundary.
        return v_flex()
          .flex_none()
          .child(agentHeader(row.section, count, t))
          .child(item);
      }
      return item
        .child(
          div()
            .flex_1()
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
        );
    });
    const visible = Math.min(shortcuts.length, Math.max(1, items.length));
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
        else if (normal && (key === "shift-k" || key === "shift-h"))
          this.selected = list[Math.max(0, index - 10)];
        else if (normal && (key === "shift-j" || key === "shift-l"))
          this.selected = list[Math.min(count - 1, index + 10)];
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
          .h((visible + groups.size) * height)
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
