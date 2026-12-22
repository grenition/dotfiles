import assert from "node:assert/strict";
import { registerHooks } from "node:module";

export const herdr = {};
const bindings =
  "checking closeOverlay exec focused hc layout machines nextCommand notify openOverlay panes props readTextFile run setShared shared spaces terminals window writeTextFile".split(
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
    if (specifier === "gpui-kit") {
      return nextResolve(
        "data:text/javascript,export class View {}; export const div = () => ({})",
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
      return { code: 0 };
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
