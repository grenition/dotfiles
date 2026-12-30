import assert from "node:assert/strict";
import { registerHooks } from "node:module";

export const herdr = {};
const bindings =
  "agents checking closeOverlay exec focused hc home layout machines nextCommand notify openOverlay panes props readTextFile run settings setShared shared spaces terminals theme window writeTextFile".split(
    " ",
  );
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "herdr") {
      return nextResolve(
        `data:text/javascript,export const {${bindings.join(", ")}} = globalThis.herdr`,
        context,
      );
    }
    if (specifier === "gpui-kit" || specifier === "gpui-base") {
      return nextResolve(
        `data:text/javascript,
          export class View {}
          export const div = (kind) => new Proxy({
            kind, nodes: [], style: {},
            child(node) { this.nodes.push(node); return this; },
            children(nodes) { this.nodes.push(...nodes); return this; },
            when(condition, apply) { return condition ? apply(this) : this; },
            on_key_down(fn) { this.keyDown = fn; return this; },
            on_scroll_wheel(fn) { this.scrollWheel = fn; return this; },
            on_action(name, fn) { this[name] = fn; return this; },
          }, { get: (el, key, self) => el[key] ?? ((value) => { el.style[key] = value; return self; }) });
          export const svg = div, image = div;
          export const PathBuilder = { fill: div }, Background = {};
          export const h_flex = () => div("row"), v_flex = () => div("column"), Input = { new: div };
          export const InputState = { new: () => ({ value: () => "", on() {} }) };
          export const ScrollHandle = { new: () => ({ scroll_to_item() {} }) };`,
        context,
      );
    }
    return nextResolve(specifier, context);
  },
});
globalThis.herdr = Object.fromEntries(
  bindings.map((name) => [name, (...args) => herdr[name](...args)]),
);
export const { Grid } = await import("../mods/workspace-grid/grid.js");
export const { readTree, reflow } =
  await import("../mods/workspace-grid/document.js");
export const { default: Workspace } = await import("../mods/workspace/main.js");
export const { default: Picker } =
  await import("../mods/workspace-spaces/main.js");
export const { default: Tabs } = await import("../mods/workspace-tabs/main.js");
export const { default: WorkspaceGrid } =
  await import("../mods/workspace-grid/main.js");
hooks.deregister();
delete globalThis.herdr;

export function mockCore(t, reply) {
  const files = new Map();
  let temporaryFiles = 0;
  t.after(() => assert.equal(files.size, 0));
  herdr.writeTextFile = async (path, contents, expected) => {
    assert.equal(path, `/mock/grid.${temporaryFiles}`);
    assert.equal(expected, "");
    assert.ok(contents.endsWith("\n"));
    files.set(path, contents);
  };
  herdr.exec = async (program, args) => {
    if (program === "mktemp") {
      return { code: 0, stdout: `/mock/grid.${++temporaryFiles}\n` };
    }
    if (program === "unlink") {
      files.delete(args[0]);
      return { code: 0, stdout: "" };
    }
    assert.equal(program, "sh");
    assert.equal(args[0], "-c");
    assert.equal(args.length, 4);
    const rpcArgument = args[3];
    const payload = files.get(rpcArgument);
    const { jsonrpc, id, method, params } = JSON.parse(payload ?? rpcArgument);
    assert.equal(jsonrpc, "2.0");
    assert.ok(id != null);
    assert.equal(method, payload == null ? "doc.get" : "doc.set");
    if (payload != null) {
      assert.ok(!args.some((arg) => arg.includes(payload.trim())));
      files.delete(rpcArgument);
    }
    const response = reply(method, params);
    return {
      code: 0,
      stdout: JSON.stringify({ jsonrpc, id, ...response }) + "\n",
    };
  };
}
