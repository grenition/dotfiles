import {
  closeOverlay,
  exec,
  focused,
  hc,
  layout,
  notify,
  openOverlay,
  panes,
  run,
  spaces,
  terminals,
} from "herdr";

const popups = new Set();

function popupLayout(terminal) {
  const work = layout()?.children?.find((node) => node.id === "work");
  const main = work?.children?.find((node) => node.id === "main");
  const pane = main?.content?.pane;
  return {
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
  };
}

export class Popup {
  static async open(tool) {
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

    const args = [
      "run",
      "--bg",
      "--rm",
      "--json",
      "--no-parent",
      "--no-notify",
    ];
    if (machine) args.push("--on", machine);
    if (cwd) args.push("--cwd", cwd);
    if (tool !== "shell") args.push("--", tool);
    const result = await hc(args);
    if (result.code !== 0) throw new Error(result.stderr);

    const terminal = JSON.parse(result.stdout).address;
    const size = tool === "shell" ? 0.8 : 0.9;
    openOverlay({
      kind: "dialog",
      width: size,
      height: size,
      modal: true,
      frame: "none",
      layout: popupLayout(terminal),
    });
  }

  static get active() {
    return [...popups].at(-1);
  }

  constructor({ terminal, overlay }) {
    this.terminal = terminal;
    this.overlay = overlay;
    popups.add(this);
  }

  get live() {
    return terminals().some(
      (t) => t.address === this.terminal && t.state === "live",
    );
  }

  get docked() {
    return panes().some((pane) => pane.terminal === this.terminal);
  }

  dock(place) {
    this.pending = place;
    this.update();
  }

  update() {
    if (this.docked) return closeOverlay(this.overlay);
    // Read terminal state on the first frame so Herdr wakes us when it goes live.
    if (!this.live || !this.pending) return;

    const place = this.pending;
    this.pending = null;
    const machine = this.terminal.includes("/")
      ? this.terminal.split("/")[0]
      : null;
    if (!spaces().some((space) => space.active && space.machine === machine)) {
      notify({
        title: "Popup",
        body: "Select a space on the same machine to dock this terminal.",
        level: "warning",
      });
      return;
    }

    run("terminal.keep", { terminal: this.terminal, place });
    this.keepRequested = true;
  }

  async close() {
    popups.delete(this);
    // A keep request can outlive the overlay while Herdr creates the pane.
    if (this.keepRequested || this.docked) return;
    if (this.live) run("terminal.kill", { terminal: this.terminal });
    else await exec("hc", ["kill", this.terminal]);
  }
}
