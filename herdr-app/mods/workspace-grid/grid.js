import {
  focused,
  machines,
  notify,
  panes,
  run,
  setShared,
  shared,
  terminals,
  window as appWindow,
} from "herdr";
import {
  balance,
  forecast,
  localId,
  matches,
  singlePane,
  split as splitPane,
  tabPanes,
  tiled,
  unzoom,
} from "./columns.js";
import {
  readTree,
  reflow as reflowDocument,
  snapshotPath,
} from "./document.js";

const GRID_KEY = "workspace.grid";
const MAX_RETRIES = 10;
const REFLOW_TIMEOUT = 1500;

function report(error) {
  notify({ title: "Grid", body: error.message, level: "error" });
}

function dimensions(tab) {
  const byAddress = new Map(terminals().map((t) => [t.address, t]));
  const sizes = new Map();
  for (const { pane, terminal, scroll } of tabPanes(tab)) {
    if (!terminal) continue;
    const term = byAddress.get(terminal);
    sizes.set(localId(pane), {
      rows: scroll?.len ?? term?.rows,
      cols: term?.cols,
    });
  }
  return sizes;
}

function resized(previous, current) {
  for (const [pane, size] of current) {
    const before = previous.get(pane);
    if (!before || size.rows !== before.rows || size.cols !== before.cols)
      return true;
  }
  return false;
}

export class Grid {
  tabs = new Map((shared(GRID_KEY) ?? []).map((id) => [id, {}]));
  queues = new Map();
  minVersion = 0;
  path = this.tabs.size ? snapshotPath() : null;

  async tree(id, refresh = false) {
    if (refresh || id.includes("/")) return readTree(id);
    this.path ??= snapshotPath();
    const single = singlePane(id);
    if (single) return single;
    return readTree(id, await this.path, this.minVersion);
  }

  // A reflow keeps the pane IDs. Wait for the view to adopt it before a native split.
  async reflow(id, cx, root, action) {
    const state = this.tabs.get(id);
    const previous = dimensions(id);
    const expected = tabPanes(id).map((p) => localId(p.pane));
    const version = await reflowDocument(id, action, expected);
    if (!version || version === "stale") return version;
    if (!id.includes("/")) this.minVersion = Math.max(this.minVersion, version);

    const stacked =
      action === "start"
        ? root.children
            .filter((col) => col.type === "column")
            .flatMap((col) => col.children)
        : [];
    const tallest = (sizes) =>
      Math.max(...stacked.map((pane) => sizes.get(pane.id)?.rows ?? 0));
    let threshold = tallest(previous);
    let deadline = Date.now() + REFLOW_TIMEOUT;
    while (state && this.tabs.get(id) === state) {
      // A covered window can still render on demand. Verify sizes on the next frame.
      if (focused()?.tab !== id || appWindow()?.visible === false) {
        await new Promise((resolve) => {
          state.onFrame = resolve;
        });
        if (this.tabs.get(id) !== state) return;
        deadline = Date.now() + REFLOW_TIMEOUT;
      }

      const current = dimensions(id);
      if (stacked.length) {
        // A concurrent close can grow just one pane before the whole row is ready.
        const heights = [...current.values()].map((size) => size.rows);
        if (heights[0] > threshold && heights.every((h) => h === heights[0]))
          return;
        threshold = Math.min(threshold, tallest(current));
      } else if (resized(previous, current)) return;

      if (Date.now() >= deadline) {
        this.abort(id, state);
        throw new Error("The window has not applied the new layout");
      }
      await cx.sleep(20);
    }
  }

  async enqueue(id, operation) {
    const task = Promise.resolve(this.queues.get(id))
      .then(operation)
      .catch((error) => {
        if (panes().some((p) => p.tab === id)) report(error);
      });
    this.queues.set(id, task);
    await task;
    if (this.queues.get(id) === task) this.queues.delete(id);
  }

  disable(id) {
    const state = this.tabs.get(id);
    state.timer?.cancel();
    if (state.onFrame) {
      state.cancelled = true;
      state.onFrame();
    }
    this.tabs.delete(id);
    setShared(GRID_KEY, [...this.tabs.keys()]);
  }

  abort(id, state) {
    state.cancelled = true;
    if (this.tabs.get(id) === state) this.disable(id);
  }

  toggle(cx) {
    const { tab: id, pane } = focused() ?? {};
    if (!id) return;
    if (this.tabs.has(id)) return this.disable(id);
    unzoom(pane);
    const state = {};
    this.tabs.set(id, state);
    setShared(GRID_KEY, [...this.tabs.keys()]);
    return this.enqueue(id, async () => {
      try {
        const root = await this.readyTree(id, cx);
        if (root) balance(id, root);
      } catch (error) {
        this.abort(id, state);
        throw error;
      }
    });
  }

  async readyTree(tab, cx, direction, pending) {
    const action = direction ? "balance" : "start";
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const root = await this.tree(tab, attempt === MAX_RETRIES);
      if (matches(tab, root)) {
        const flatten =
          action === "start" &&
          root.children.length > 1 &&
          root.children.some((col) => col.type === "column");
        if (!flatten && tiled(root)) return root;

        const result = await this.reflow(tab, cx, root, action);
        if (result !== "stale") {
          if (action === "start") return;
          const updated = await this.tree(tab);
          if (tiled(updated) && matches(tab, updated)) return updated;
        }
      } else if (pending) {
        const predicted = forecast(tab, pending);
        if (predicted && (direction === "down" || predicted.children.at(-1).id))
          return predicted;
      }
      if (attempt < MAX_RETRIES) await cx.sleep(15);
    }
    throw new Error("Layout changed while arranging panes");
  }

  split(direction, cx) {
    const origin = focused();
    const tab = origin?.tab;
    const state = this.tabs.get(tab);
    if (!state || !origin?.pane) {
      if (!this.queues.has(tab)) return run("pane.split", { direction });
      return this.enqueue(tab, () => {
        const args =
          focused()?.tab === tab
            ? { direction }
            : { direction, pane: origin.pane };
        return run("pane.split", args);
      });
    }

    const pending = state.pending;
    const awaitingPane = pending && matches(tab, pending.root);
    return this.enqueue(tab, async () => {
      if (state.cancelled) return;
      const previous = state.pending;
      const followFocus = previous && (awaitingPane || previous !== pending);
      if (followFocus) {
        let attempt = 0;
        while (attempt++ < MAX_RETRIES && matches(tab, previous.root))
          await cx.sleep(5);
      }

      const root = await this.readyTree(tab, cx, direction, previous);
      const current = focused();
      const source =
        followFocus && current?.tab === tab && current.pane ? current : origin;
      splitPane(source, root, direction);
      state.pending = { root, pane: localId(source.pane), direction };
    });
  }

  update(all, cx) {
    if (!this.tabs.size) return;
    const { width, height } = globalThis.window.viewport_size();
    const tabs = all.flatMap((s) => s.tabs);
    for (const [id, state] of this.tabs) {
      const tab = tabs.find((t) => t.id === id);
      if (!tab) {
        const machine = id.includes("/") ? id.split("/")[0] : null;
        if (
          machines().some((m) => m.name === machine && m.layout === "ready")
        ) {
          this.disable(id);
        }
        continue;
      }

      if (state.onFrame) {
        if (focused()?.tab !== id) continue;
        state.onFrame();
        state.onFrame = null;
      }
      const shape = `${width}x${height}/${tab.panes}/${tab.zoomed}`;
      if (state.shape === shape) continue;
      const previous = state.shape;
      state.shape = shape;
      state.timer?.cancel();
      if (tab.panes < 2) state.pending = null;
      if (previous === undefined || tab.zoomed || tab.panes < 2) continue;
      this.scheduleBalance(id, state, cx);
    }
  }

  scheduleBalance(id, state, cx) {
    const { shape } = state;
    const isCurrent = () =>
      this.tabs.get(id) === state && state.shape === shape;
    let attempt = 0;
    const resize = (cx) => {
      state.timer = null;
      return this.enqueue(id, async () => {
        if (!isCurrent()) return;
        const root = await this.tree(id, attempt === MAX_RETRIES);
        if (!isCurrent()) return;

        if (matches(id, root)) {
          state.pending = null;
          if (tiled(root)) return balance(id, root);
          const result = await this.reflow(id, cx, root, "balance");
          if (result !== "stale") return;
        }
        if (isCurrent() && attempt++ < MAX_RETRIES)
          state.timer = cx.timer.after(25, resize);
      });
    };
    state.timer = cx.timer.after(35, resize);
  }
}
