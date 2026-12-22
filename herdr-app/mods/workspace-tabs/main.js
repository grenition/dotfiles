import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { Button, h_flex, v_flex, ScrollHandle } from "gpui-base";
import {
  spaces,
  panes,
  run,
  openOverlay,
  closeOverlay,
  props,
  theme,
  window,
  layout,
  settings,
} from "herdr";

const clean = (s) =>
  (s ?? "")
    .replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "")
    .replace(/^\[ [!.] \] /, "")
    .trim();
const TAB_HEIGHT = 35;

function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : (prog ?? "Terminal");
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test(
    (lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""),
  );
  const telling =
    live &&
    live !== lead.terminal &&
    live !== prog &&
    !path &&
    !live.includes("@") &&
    live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

function leadPane(panes, id) {
  return (
    panes.find((p) => p.tab === id && p.program?.agent) ??
    panes.find((p) => p.tab === id)
  );
}

export default class Tabs extends View {
  init(_props, cx) {
    const hidden = props()?.hidden;
    if (hidden) {
      this.menu = {
        ids: hidden,
        tabs: [],
        at: 0,
        focus: cx.focus_handle(),
        scroll: ScrollHandle.new(),
      };
      this.menu.focus.focus();
      return;
    }
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.swipe = { acc: 0, steps: 0, at: 0, last: 0 };
    this.shown = [];
    this.widths = new Map();
    this.edges = { left: [], right: [] };
  }

  measure(cx) {
    if (!this.shown.length || this.measuring) return;
    this.measuring = cx.timer.after(30, (cx) => {
      this.measuring = null;
      const next = this.hidden(),
        key = (e) => `${e.left}|${e.right}`;
      if (key(next) !== key(this.edges)) {
        this.edges = next;
        cx.notify();
      }
    });
  }

  hidden() {
    const off = this.scroll.offset().x,
      view = this.scroll.viewport_size().width;
    const left = [],
      right = [];
    if (view <= 0) return { left, right };
    let x = 0;
    for (const { id } of this.shown) {
      const w = this.widths.get(id);
      if (w === undefined) return this.edges;
      if (x < off - 1) left.unshift(id);
      else if (x + w > off + view + 1) right.push(id);
      x += w;
    }
    return { left, right };
  }

  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe,
      now = Date.now();
    if (
      e.touch_phase === "started" ||
      now - s.at > 250 ||
      e.delta.y * s.acc < 0
    )
      Object.assign(s, { acc: 0, steps: 0 });
    s.at = now;
    s.acc += e.delta.y;
    const need = s.steps ? 60 : 20;
    if (Math.abs(s.acc) < need || now - s.last < 100) return;
    s.acc -= Math.sign(s.acc) * need;
    s.steps++;
    s.last = now;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  renderMenu(t) {
    const menu = this.menu;
    const close = () => closeOverlay(props().overlay);
    const tabs = (spaces().find((s) => s.active)?.tabs ?? []).filter((tab) =>
      menu.ids.includes(tab.id),
    );
    if (!tabs.length) {
      close();
      return div();
    }
    const allPanes = panes();
    const selected = menu.tabs[menu.at]?.id;
    const index = tabs.findIndex((tab) => tab.id === selected);
    const at = index >= 0 ? index : Math.min(menu.at, tabs.length - 1);
    const maxRows = 9;
    const rowHeight = 31;
    const scrollable = tabs.length > maxRows;
    if (at !== menu.at && scrollable) menu.scroll.scroll_to_item(at);
    menu.at = at;
    menu.tabs = tabs;
    const pick = (tab) => {
      close();
      run("tab.select", { id: tab.id });
    };
    const list = v_flex()
      .id("hidden-tabs")
      .track_focus(menu.focus)
      .w_full()
      .min_h(0)
      .text_size(12.8)
      .when(scrollable, (el) =>
        el
          .h(maxRows * rowHeight)
          .overflow_y_scrollbar()
          .mode("hover")
          .track_scroll(menu.scroll),
      )
      .on_key_down((e, cx) => {
        if (e.key === "escape") close();
        else if (["up", "down", "j", "k"].includes(e.key)) {
          menu.at =
            (menu.at +
              (e.key === "down" || e.key === "j" ? 1 : tabs.length - 1)) %
            tabs.length;
          if (scrollable) menu.scroll.scroll_to_item(menu.at);
        } else if (e.key === "enter") pick(tabs[menu.at]);
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(
        tabs.map((tab, i) => {
          const lead = leadPane(allPanes, tab.id);
          const program = lead?.program;
          return h_flex()
            .id(`hidden-tab-${tab.id}`)
            .h(rowHeight)
            .px(8)
            .gap(9)
            .rounded(7)
            .items_center()
            .flex_none()
            .text_color(t.foreground)
            .when(i === menu.at, (el) => el.bg(t.selected))
            .hover((s) => s.bg(t.hover))
            .cursor_pointer()
            .on_click(() => pick(tab))
            .child(div().text_color(t.muted).child(String(tab.index)))
            .child(
              div()
                .size(14)
                .flex_none()
                .when(Boolean(program?.icon), (el) =>
                  el.child(
                    program.tint
                      ? svg(program.icon).size(14).text_color(t.muted)
                      : image(program.icon).size(14),
                  ),
                ),
            )
            .child(div().flex_1().min_w(0).truncate().child(label(tab, lead)))
            .when(tab.status === "working", (el) =>
              el.child(
                svg("mods/workspace-chrome/spinner.svg")
                  .size(12)
                  .flex_none()
                  .text_color(t.working)
                  .spin(900),
              ),
            )
            .when(tab.status === "blocked" || tab.status === "done", (el) =>
              el.child(div().size(6).rounded(3).flex_none().bg(t[tab.status])),
            );
        }),
      );
    const work = layout()?.children?.find((node) => node.id === "work");
    const pane = work?.children?.find((node) => node.id === "main")?.content?.pane;
    const border = pane?.focus ?? pane?.border;
    return div()
      .w_full()
      .min_h(0)
      .p(4)
      .bg(t.popover)
      .rounded(pane?.corners?.radii[0] ?? pane?.radius ?? 0)
      .border(border?.width ?? 1)
      .border_color(t[border?.color] ?? border?.color ?? t.border)
      .child(list);
  }

  render(cx) {
    const t = theme();
    if (this.menu) return this.renderMenu(t);
    const space = spaces().find((p) => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex((tab) => tab.active);
    const selected = shown[active]?.id;
    const allPanes = panes();
    const root = layout();
    const sidebar = root?.children?.find((node) => node.id === "sidebar");
    const w = window();
    const lightsPadding =
      w?.platform === "macos" &&
      !w.fullscreen &&
      sidebar?.hidden &&
      root?.traffic_lights
        ? (root.traffic_lights[0] + 64) / settings().zoom
        : 0;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const rowWidth = (this.rowWidth ?? Infinity) / settings().zoom;
    const restore = sidebar?.hidden ? 28 : 0;
    const compact = rowWidth - Math.max(11, lightsPadding) - restore - 40 < 90;
    const left = Math.max(compact ? 4 : 11, lightsPadding);
    const right = compact ? 4 : 12;
    const tabWidth = rowWidth - left - right - restore - 28;
    const narrowTab = tabWidth < 145;

    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, icon, label, action) =>
      div()
        .id(id)
        .size(28)
        .flex_none()
        .flex()
        .items_center()
        .justify_center()
        .rounded(6)
        .text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .accessibility_label(label)
        .tooltip(label)
        .on_mouse_down("left", stop)
        .on_click(action)
        .child(icon);
    const foot = (side) =>
      svg(`mods/sheet-tabs/foot-${side}.svg`)
        .size(9)
        .absolute()
        .bottom(0)
        .text_color(t.background);
    const item = (c, i) => {
      const lead = leadPane(allPanes, c.id);
      const program = lead?.program;
      const name = label(c, lead);
      const ink = c.active ? t.foreground : t.muted;
      const squeeze = c.active && narrowTab;
      const tab = h_flex()
        .id(`tab-${c.id}`)
        .h(TAB_HEIGHT)
        .px(squeeze ? 4 : 13)
        .gap(squeeze ? 4 : 7)
        .rounded_t(9)
        .items_center()
        .flex_none()
        .text_size(12.5)
        .when(c.active, (el) =>
          el
            .bg(t.background)
            .font_medium()
            .when(Number.isFinite(tabWidth), (tab) =>
              tab
                .max_w(Math.max(0, tabWidth - (compact ? 0 : 18)))
                .tooltip(name),
            ),
        )
        .hover((s) => s.bg(t.hover))
        .text_color(ink)
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          this.pressed = c.id;
          if (e.click_count === 2) run("tab.rename", { id: c.id });
        })
        .on_mouse_up("left", () => {
          const from = this.pressed;
          this.pressed = null;
          if (from && from !== c.id && shown.some((tab) => tab.id === from))
            run("tab.move", { id: from, index: i + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          openOverlay({
            mod: "menu",
            kind: "popup",
            width: 200,
            props: { tab: "tab", target: { id: c.id, space: space.id } },
          });
        })
        .child(
          div()
            .flex_none()
            .text_size(11.5)
            .text_color(c.active ? t.accent : t.muted)
            .child(String(c.index)),
        )
        .when(Boolean(program?.icon), (el) =>
          el.child(
            div()
              .flex_none()
              .opacity(c.active ? 1 : 0.6)
              .child(
                program.tint
                  ? svg(program.icon).size(14).text_color(ink)
                  : image(program.icon).size(14),
              ),
          ),
        )
        .child(div().min_w(0).max_w(170).truncate().child(name))
        .when(!squeeze && Boolean(c.zoomed), (el) =>
          el.child(
            svg("mods/pane/unzoom.svg")
              .size(12)
              .flex_none()
              .text_color(t.accent),
          ),
        )
        .when(!squeeze && c.status === "working", (el) =>
          el.child(
            svg("mods/workspace-chrome/spinner.svg")
              .size(12)
              .flex_none()
              .text_color(t.working)
              .spin(900),
          ),
        )
        .when(
          !squeeze && (c.status === "blocked" || c.status === "done"),
          (el) => el.child(div().size(6).rounded(3).bg(t[c.status])),
        )
        .when(c.active && !squeeze, (el) =>
          el.child(
            div()
              .id(`close-${c.id}`)
              .flex_none()
              .text_color(t.dim)
              .hover((s) => s.text_color(ink))
              .accessibility_label("Close tab")
              .tooltip("Close tab")
              .on_mouse_down("left", stop)
              .on_click((_e, cx) => {
                cx.stop_propagation();
                run("tab.close", { id: c.id });
              })
              .child(svg("mods/pane/close.svg").size(12)),
          ),
        );
      return h_flex()
        .id(`tab-slot-${c.id}`)
        .relative()
        .h(TAB_HEIGHT)
        .items_start()
        .flex_none()
        .when(c.active && !compact, (el) => el.px(9))
        .on_size_change((size, cx) => {
          this.widths.set(c.id, size.width / settings().zoom);
          if (i <= active) {
            this.scroll.scroll_to_item(active);
            cx.notify();
          }
          this.measure(cx);
        })
        .child(tab)
        .when(c.active && !compact, (el) =>
          el.child(foot("left").left(0)).child(foot("right").right(0)),
        );
    };
    this.shown = shown;
    const ids = new Set(shown.map((tab) => tab.id));
    for (const id of this.widths.keys())
      if (!ids.has(id)) this.widths.delete(id);
    if (!shown.length) {
      this.measuring?.cancel();
      this.measuring = null;
      this.edges = { left: [], right: [] };
    }
    const shape = `${[...ids]}|${selected}|${this.rowWidth}`;
    if (shape !== this.shape) {
      this.shape = shape;
      this.measure(cx);
    }
    const hiddenLeft = this.edges.left.filter((id) => ids.has(id)),
      hiddenRight = this.edges.right.filter((id) => ids.has(id));
    const more = (side, hidden) =>
      div()
        .h(TAB_HEIGHT)
        .self_end()
        .flex_none()
        .flex()
        .items_center()
        .when(side === "left", (el) => el.mr(4))
        .when(side === "right", (el) => el.ml(4).mr(6))
        .child(
          h_flex()
            .id(`more-${side}`)
            .h(22)
            .px(7)
            .items_center()
            .rounded(11)
            .text_size(11.5)
            .font_medium()
            .bg(t.raised)
            .text_color(t.muted)
            .hover((s) => s.bg(t.hover).text_color(t.foreground))
            .accessibility_label(`${hidden.length} more tabs`)
            .tooltip(`${hidden.length} more`)
            .on_mouse_down("left", stop)
            .on_click(() =>
              openOverlay({
                mod: "workspace-tabs",
                kind: "popup",
                frame: "none",
                width: 220,
                props: { hidden },
              }),
            )
            .child(
              side === "left"
                ? `\u2039 ${hidden.length}`
                : `${hidden.length} \u203a`,
            ),
        );
    const rect = PathBuilder.fill()
      .move_to("0%", "0%")
      .line_to("100%", "0%")
      .line_to("100%", "100%")
      .line_to("0%", "100%")
      .close()
      .build();
    const fade = (side) =>
      div()
        .absolute()
        .top(0)
        .h_full()
        .w(36)
        .when(side === "left", (el) => el.left(0))
        .when(side === "right", (el) => el.right(0))
        .child(
          globalThis.window
            .paint_path(
              rect,
              Background.linear_gradient(
                side === "left" ? 270 : 90,
                `${t.chrome}00`,
                t.chrome,
              ),
            )
            .absolute()
            .top(0)
            .left(0)
            .size_full(),
        );
    return h_flex()
      .id("sheet-tab-row")
      .relative()
      .size_full()
      .min_w(0)
      .pl(left)
      .pr(right)
      .on_size_change(({ width }, cx) => {
        if (width === this.rowWidth) return;
        this.rowWidth = width;
        cx.notify();
      })
      .on_window_mouse_move((e) => {
        if (e.pressed_button !== "left") this.pressed = null;
      })
      .on_mouse_up("left", () => {
        this.pressed = null;
      })
      .on_scroll_wheel((e, cx) => {
        this.wheel(e);
        this.measure(cx);
      })
      .when(Boolean(sidebar?.hidden), (el) =>
        el.child(
          h_flex()
            .h(TAB_HEIGHT)
            .self_end()
            .flex_none()
            .items_center()
            .child(
              Button.new("restore-sidebar")
                .size(28)
                .flex_none()
                .flex()
                .items_center()
                .justify_center()
                .rounded(6)
                .text_color(t.muted)
                .hover((s) => s.bg(t.hover).text_color(t.foreground))
                .focus((s) => s.bg(t.selected))
                .accessibility_label("Show sidebar")
                .tooltip("Show sidebar")
                .on_mouse_down("left", stop)
                .on_click(() => run("layout.show", { id: "sidebar" }))
                .child(svg("mods/workspace-chrome/sidebar.svg").size(15)),
            ),
        ),
      )
      .when(hiddenLeft.length > 0, (el) => el.child(more("left", hiddenLeft)))
      .child(
        div()
          .relative()
          .flex_initial()
          .min_w(0)
          .h_full()
          .child(
            h_flex()
              .id("tab-scroll")
              .h_full()
              .items_end()
              .overflow_x_scroll()
              .track_scroll(this.scroll)
              .on_size_change((_size, cx) => {
                if (active >= 0) {
                  this.scroll.scroll_to_item(active);
                  cx.notify();
                }
                this.measure(cx);
              })
              .children(shown.map(item)),
          )
          .when(hiddenLeft.length > 0, (el) => el.child(fade("left")))
          .when(hiddenRight.length > 0, (el) => el.child(fade("right"))),
      )
      .when(hiddenRight.length > 0, (el) =>
        el.child(more("right", hiddenRight)),
      )
      .child(
        div()
          .h(TAB_HEIGHT)
          .self_end()
          .flex_none()
          .flex()
          .items_center()
          .child(
            button(
              "tab-new",
              svg("mods/workspace-chrome/plus.svg").size(15),
              "New tab",
              () =>
                openOverlay({
                  mod: "new-menu",
                  kind: "popup",
                  width: 250,
                  height: 512,
                }),
            ),
          ),
      )
      .child(div().flex_1());
  }
}
