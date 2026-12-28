import { View, div } from "gpui-kit";
import {
  checking,
  focused,
  machines,
  nextCommand,
  notify,
  openOverlay,
  panes,
  props,
  run,
  setShared,
  shared,
  spaces,
  terminals,
} from "herdr";
import { Popup } from "./popup.js";

const directions = { left: "h", down: "j", up: "k", right: "l" };
const splits = { "split-right": "right", "split-down": "down" };

function navigate(direction) {
  const { pane, terminal } = focused() ?? {};
  const program = terminals().find((t) => t.address === terminal)?.program;
  if (pane && !["nvim", "tmux"].includes(program?.key)) {
    run("pane.go", { direction });
  } else if (terminal) {
    run("terminal.send_key", {
      terminal,
      keys: "alt-" + directions[direction],
    });
  }
}

const scrolls = {
  pageup: { args: { pages: -1 }, key: "pageup" },
  pagedown: { args: { pages: 1 }, key: "pagedown" },
  home: { args: { to: "top" }, key: "home" },
  end: { args: { to: "bottom" }, key: "end" },
  "scroll-up": { args: { lines: -1 }, key: "alt-up" },
  "scroll-down": { args: { lines: 1 }, key: "alt-down" },
  "scroll-up-10": { args: { lines: -10 }, key: "alt-shift-up" },
  "scroll-down-10": { args: { lines: 10 }, key: "alt-shift-down" },
};

function scroll(action) {
  const { pane, terminal } = focused() ?? {};
  if (!terminal) return;
  if (panes().find((p) => p.pane === pane)?.scroll) {
    run("terminal.scroll", scrolls[action].args);
  } else {
    run("terminal.send_key", { keys: scrolls[action].key });
  }
}

async function command(action) {
  if (Object.hasOwn(directions, action)) {
    navigate(action);
  } else if (Object.hasOwn(scrolls, action)) {
    scroll(action);
  } else if (Object.hasOwn(splits, action)) {
    const popup = Popup.active;
    if (popup) popup.dock(splits[action]);
    else run("workspace-grid." + action);
  } else if (action === "grid-toggle") {
    run("workspace-grid.toggle");
  } else if (action === "spaces" || action === "sessions") {
    openOverlay({
      mod: "workspace-spaces",
      props: { scope: action },
      kind: "dialog",
      frame: "none",
      width: 540,
    });
  } else if (
    ["shell", "lazygit", "hunk-review", "lazydocker"].includes(action)
  ) {
    await Popup.open(action);
  }
}

export default class Workspace extends View {
  init(_, cx) {
    if (checking()) return;
    const owner = props();
    if (owner?.terminal) {
      this.popup = new Popup(owner);
      return;
    }

    cx.bind_keys([
      {
        keystroke: "tab",
        action: "workspace_switch_picker",
        context: "WorkspacePicker",
      },
    ]);
    if (shared("workspace.panels")?.length !== 0)
      setShared("workspace.panels", []);
    this.starting = true;
    cx.spawn(async (cx) => {
      for (;;) {
        const action = await nextCommand();
        cx.spawn(() =>
          command(action).catch((error) =>
            notify({ title: action, body: error.message, level: "error" }),
          ),
        );
      }
    });
  }

  close() {
    return this.popup?.close();
  }

  render() {
    if (this.popup) {
      this.popup.update();
      return div();
    }
    if (
      this.starting &&
      machines().some((m) => !m.name && m.layout === "ready")
    ) {
      this.starting = false;
      run("layout.hide", { id: "sidebar" });
      if (!spaces().length) run("space.new");
    }

    const terminal = focused()?.terminal;
    const recent = shared("workspace.recentTerminals") ?? [];
    if (terminal && recent[0] !== terminal) {
      const live = new Set(
        terminals()
          .filter((t) => t.state === "live")
          .map((t) => t.address),
      );
      setShared("workspace.recentTerminals", [
        terminal,
        ...recent.filter((id) => id !== terminal && live.has(id)),
      ]);
    }
    return div();
  }
}
