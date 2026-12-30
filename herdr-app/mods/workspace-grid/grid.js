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

const DISABLED_KEY = "workspace.gridDisabled";
const MAX_RETRIES = 10;
const REFLOW_TIMEOUT = 1500;

function report(id, body) {
  if (panes().some((p) => p.tab === id))
    notify({ title: "Grid", body, level: "error" });
}

function dimensions(view) {
  const byAddress = new Map(terminals().map((t) => [t.address, t]));
  const sizes = new Map();
  for (const { pane, terminal, scroll } of view) {
    if (!terminal) continue;
    const term = byAddress.get(terminal);
    const rows = scroll?.len ?? term?.rows;
    const cols = term?.cols;
    if (rows != null || cols != null) sizes.set(localId(pane), { rows, cols });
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
  tabs = new Map((shared(DISABLED_KEY) ?? []).map((id) => [id, null]));
  queues = new Map();
  minVersion = 0;
  path = snapshotPath();

  stateFor(id) {
    if (id && !this.tabs.has(id)) this.tabs.set(id, { splitGeneration: 0 });
    return this.tabs.get(id);
  }

  saveDisabled() {
    const disabled = [];
    for (const [id, state] of this.tabs) if (!state) disabled.push(id);
    setShared(DISABLED_KEY, disabled);
  }

  async tree(id, refresh = false, view) {
    const local = !id.includes("/");
    let path;
    if (local && !refresh) {
      const single = singlePane(view ?? tabPanes(id));
      if (single) return single;
      path = await this.path;
    }
    const { root, version } = await readTree(id, path, this.minVersion);
    if (local && version > this.minVersion) this.minVersion = version;
    return root;
  }

  // A reflow keeps the pane IDs. Wait for the view to adopt it before a native split.
  async reflow(id, cx, root, action, isCurrent) {
    const state = this.tabs.get(id);
    const view = tabPanes(id);
    const previous = dimensions(view);
    if (!previous.size)
      throw new Error("Grid needs a terminal pane to verify the new layout");
    const expected = view.map((p) => localId(p.pane));
    const version = await reflowDocument(id, action, expected, isCurrent).catch(
      (error) => {
        if (isCurrent()) throw error;
      },
    );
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
    while (isCurrent()) {
      // A covered window can still render on demand. Verify sizes on the next frame.
      if (focused()?.tab !== id || appWindow()?.visible === false) {
        await new Promise((resolve) => {
          state.onFrame = resolve;
        });
        if (!isCurrent()) break;
        deadline = Date.now() + REFLOW_TIMEOUT;
      }

      const current = dimensions(tabPanes(id));
      if (stacked.length) {
        // A concurrent close can grow just one pane before the whole row is ready.
        const heights = [...current.values()].map((size) => size.rows);
        if (heights[0] > threshold && heights.every((h) => h === heights[0]))
          return;
        threshold = Math.min(threshold, tallest(current));
      } else if (resized(previous, current)) return;

      if (Date.now() >= deadline)
        return this.abort(id, state, "The window has not applied the new layout");
      await cx.sleep(20);
    }
    // Core has saved the new tree, but queued splits may still see the old window.
    state.splitGeneration++;
  }

  async enqueue(id, operation) {
    const state = this.tabs.get(id);
    const task = Promise.resolve(this.queues.get(id))
      .then(operation)
      .catch((error) => {
        if (!state || this.tabs.get(id) === state) report(id, error.message);
      });
    this.queues.set(id, task);
    await task;
    if (this.queues.get(id) === task) this.queues.delete(id);
  }

  disable(id, closed = false) {
    const state = this.tabs.get(id);
    state?.timer?.cancel();
    if (closed && state) state.splitGeneration++;
    state?.onFrame?.();
    if (closed) this.tabs.delete(id);
    else this.tabs.set(id, null);
    if (!closed || !state) this.saveDisabled();
  }

  abort(id, state, message) {
    if (this.tabs.get(id) !== state) return;
    state.splitGeneration++;
    this.disable(id);
    report(id, message);
  }

  toggle(cx) {
    const { tab: id, pane } = focused() ?? {};
    if (!id) return;
    if (this.stateFor(id)) return this.disable(id);
    unzoom(pane);
    const state = { splitGeneration: 0 };
    this.tabs.set(id, state);
    this.saveDisabled();
    return this.enqueue(id, async () => {
      try {
        const root = await this.readyTree(id, cx, state);
        if (root && this.tabs.get(id) === state) balance(id, root);
      } catch (error) {
        this.abort(id, state, error.message);
      }
    });
  }

  async readyTree(tab, cx, state, direction, pending) {
    const isCurrent = () => this.tabs.get(tab) === state;
    const action = direction ? "balance" : "start";
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      if ((!direction || attempt > 0) && !isCurrent()) return;
      const root = await this.tree(tab, attempt === MAX_RETRIES);
      if (matches(tab, root)) {
        const flatten =
          action === "start" &&
          root.children.length > 1 &&
          root.children.some((col) => col.type === "column");
        // Disabling grid preserves queued splits that need no layout rewrite.
        if (!flatten && tiled(root)) return root;
        if (!isCurrent()) return;

        const result = await this.reflow(tab, cx, root, action, isCurrent);
        if (!isCurrent()) return;
        if (result !== "stale") {
          if (action === "start") return;
          const updated = await this.tree(tab);
          if (!isCurrent()) return;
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
    const state = this.stateFor(tab);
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

    const { pending, splitGeneration } = state;
    const awaitingPane = pending && matches(tab, pending.root);
    return this.enqueue(tab, async () => {
      if (state.splitGeneration !== splitGeneration) return;
      const previous = state.pending;
      const followFocus = previous && (awaitingPane || previous !== pending);
      if (followFocus) {
        let attempt = 0;
        while (attempt++ < MAX_RETRIES && matches(tab, previous.root))
          await cx.sleep(5);
      }

      const root = await this.readyTree(tab, cx, state, direction, previous);
      if (!root || state.splitGeneration !== splitGeneration) return;
      const current = focused();
      const source =
        followFocus && current?.tab === tab && current.pane ? current : origin;
      state.pending = splitPane(source, root, direction);
    });
  }

  update(all, cx) {
    const { width, height } = globalThis.window.viewport_size();
    const active = focused()?.tab;
    const tabs = new Map();
    for (const space of all) {
      for (const tab of space.tabs) {
        tabs.set(tab.id, tab);
        this.stateFor(tab.id);
      }
    }
    for (const [id, state] of this.tabs) {
      const tab = tabs.get(id);
      if (!tab) {
        const machine = id.includes("/") ? id.split("/")[0] : null;
        if (
          machines().some((m) => m.name === machine && m.layout === "ready")
        ) {
          this.disable(id, true);
        }
        continue;
      }
      if (!state) continue;

      if (state.onFrame) {
        if (active !== id) continue;
        state.onFrame();
        state.onFrame = null;
      }
      const { panes: count, zoomed } = tab;
      const previous = state.shape;
      if (
        previous &&
        previous.count === count &&
        previous.zoomed === zoomed &&
        (id !== active ||
          (previous.width === width && previous.height === height))
      )
        continue;
      state.shape = { width, height, count, zoomed };
      state.timer?.cancel();
      if (count < 2) state.pending = null;
      if (!previous || count < 2) continue;
      const closing = count < previous.count && !id.includes("/");
      if (closing && state.pending) state.pending.closed = true;
      if (!zoomed) this.scheduleBalance(id, state, cx, closing);
    }
  }

  scheduleBalance(id, state, cx, closing) {
    const { shape } = state;
    const isCurrent = () =>
      this.tabs.get(id) === state && state.shape === shape;
    let attempt = 0;
    let refreshOnMismatch = closing;
    const retry = (cx) => {
      if (isCurrent() && attempt++ < MAX_RETRIES)
        state.timer = cx.timer.after(25, resize);
    };
    const resize = (cx) => {
      if (!isCurrent()) return;
      state.timer = null;
      return this.enqueue(id, async () => {
        if (!isCurrent()) return;
        const before = tabPanes(id);
        if (before.length !== shape.count) return retry(cx);
        const pending = state.pending;
        // After several quick splits and closes, even a snapshot with matching IDs can be stale.
        const refresh =
          attempt === MAX_RETRIES ||
          (pending?.closed && !matches(id, pending.root, before));
        let root = await this.tree(id, refresh, before).catch((error) => {
          if (isCurrent()) throw error;
        });
        if (!isCurrent()) return;

        let view = tabPanes(id);
        if (view.length !== shape.count) return retry(cx);
        if (!matches(id, root, view)) {
          if (!refreshOnMismatch || refresh) return retry(cx);
          refreshOnMismatch = false;
          root = await this.tree(id, true).catch(() => null);
          if (!isCurrent()) return;
          view = tabPanes(id);
          if (!root || view.length !== shape.count || !matches(id, root, view))
            return retry(cx);
        }
        state.pending = null;
        if (tiled(root)) {
          // A split closed before its snapshot landed can leave the same IDs but double weight.
          const restore =
            pending?.closed && matches(id, pending.root, view)
              ? pending.double
              : null;
          return balance(id, root, { restore });
        }
        const result = await this.reflow(id, cx, root, "balance", isCurrent);
        if (result === "stale") retry(cx);
      });
    };
    if (closing) cx.spawn(resize);
    else state.timer = cx.timer.after(35, resize);
  }
}
