import { View, div } from "gpui-kit";
import {
  checking,
  closeOverlay,
  exec,
  focused,
  hc,
  layout,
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

const directions = { left: "h", down: "j", up: "k", right: "l" };
const splits = { "split-right": "right", "split-down": "down" };
const popups = new Set();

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

function split(direction) {
  const popup = [...popups].at(-1);
  if (popup) popup.dock(direction);
  else run("pane.split", { direction });
}

function isLive(terminal) {
  return terminals().some((t) => t.address === terminal && t.state === "live");
}

function hasPane(terminal) {
  return panes().some((pane) => pane.terminal === terminal);
}

async function popup(tool) {
  const cwd = focused()?.cwd;
  const machine = spaces().find((space) => space.active)?.machine;
  if (tool === "hunk-review") {
    const repo = await exec("git", ["rev-parse", "--show-toplevel"], {
      cwd,
      on: machine,
    });
    if (repo.code !== 0) {
      notify({
        title: "Hunk",
        body: "Open Hunk in a Git repository.",
        level: "warning",
      });
      return;
    }
  }
  const args = ["run", "--bg", "--rm", "--json", "--no-parent", "--no-notify"];
  if (machine) args.push("--on", machine);
  if (cwd) args.push("--cwd", cwd);
  if (tool !== "shell") args.push("--", tool);
  const result = await hc(args);
  if (result.code !== 0) throw new Error(result.stderr);
  const terminal = JSON.parse(result.stdout).address;
  const work = layout()?.children?.find((node) => node.id === "work");
  const pane = work?.children?.find((node) => node.id === "main")?.content?.pane;
  const size = tool === "shell" ? 0.8 : 0.9;
  openOverlay({
    kind: "dialog",
    width: size,
    height: size,
    modal: true,
    frame: "none",
    layout: {
      id: "popup",
      type: "column",
      background: pane?.background,
      border: pane?.focus ?? pane?.border,
      radius: pane?.corners?.radii[0] ?? pane?.radius,
      padding: 4,
      children: [
        { id: "tool", type: "block", content: { terminal } },
        {
          id: "owner",
          type: "block",
          size: { px: 1 },
          content: { mod: "workspace", props: { terminal } },
        },
      ],
    },
  });
}

async function command(action) {
  if (Object.hasOwn(directions, action)) {
    navigate(action);
  } else if (Object.hasOwn(splits, action)) {
    split(splits[action]);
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
    await popup(action);
  }
}

export default class Workspace extends View {
  init(_, cx) {
    this.terminal = props()?.terminal;
    if (checking()) return;
    if (this.terminal) {
      popups.add(this);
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

  dock(place) {
    if (!isLive(this.terminal)) {
      this.pending = place;
      return;
    }
    this.pending = null;
    run("terminal.keep", { terminal: this.terminal, place });
  }

  async close() {
    if (!this.terminal) return;
    popups.delete(this);
    if (hasPane(this.terminal)) return;
    if (isLive(this.terminal))
      run("terminal.kill", { terminal: this.terminal });
    else await exec("hc", ["kill", this.terminal]);
  }

  render() {
    if (this.terminal) {
      if (hasPane(this.terminal)) closeOverlay(props().overlay);
      else if (this.pending) this.dock(this.pending);
      return div();
    }
    const all = spaces();
    if (
      this.starting &&
      machines().some((m) => !m.name && m.layout === "ready")
    ) {
      this.starting = false;
      run("layout.hide", { id: "sidebar" });
      if (!all.length) run("space.new");
    }
    const show = (all.find((s) => s.active)?.tabs.length ?? 0) > 1;
    if (!checking() && this.showTabs !== show) {
      this.showTabs = show;
      run(show ? "layout.show" : "layout.hide", { id: "tabs" });
    }
    return div();
  }
}
