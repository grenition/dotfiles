import assert from "node:assert/strict";
import test from "node:test";
import { mockCore, readTree, reflow } from "./herdr.js";

const pane = (id) => ({
  type: "block",
  id,
  content: { terminal: id },
});
const row = (...children) => ({ type: "row", id: "tab", children });
const column = (...children) => ({ type: "column", id: "left", children });
const [a, b, c] = ["a", "b", "c"].map(pane);
const left = column(a, b);
const docGet = (on = null) => ["doc.get", { name: "herdr-app", on }];
const docSet = ({ version, value }, on = null) => [
  "doc.set",
  { name: "herdr-app", on, version, value },
];

function snapshot(version, root) {
  return {
    version,
    value: {
      activeSpace: "work",
      spaces: [
        {
          id: "work",
          activeTab: "tab",
          tabs: [
            { id: "other", name: String(version), root: row(pane("other")) },
            { id: "tab", name: "Grid", root, mods: ["clock"] },
          ],
        },
        { id: "second", tabs: [{ id: "elsewhere", root: row(pane("d")) }] },
      ],
    },
  };
}

function withRoot(doc, root) {
  const updated = structuredClone(doc);
  updated.value.spaces[0].tabs[1].root = root;
  return updated;
}

function expectExchanges(t, exchanges) {
  mockCore(t, (method, params) => {
    const exchange = exchanges.shift();
    assert.ok(exchange, "unexpected RPC request");
    const [request, response] = exchange;
    assert.deepEqual([method, params], request);
    return response;
  });
  t.after(() => assert.deepEqual(exchanges, []));
}

test("start leaves one stack alone and flattens a mixed layout", async (t) => {
  const mixed = snapshot(2, row(left, c));
  expectExchanges(t, [
    [docGet(), { result: snapshot(1, row(left)) }],
    [docGet(), { result: mixed }],
    [docSet(withRoot(mixed, row(a, b, c))), { result: { version: 3 } }],
  ]);
  assert.equal(await reflow("tab", "start", ["a", "b"]), undefined);
  assert.equal(await reflow("tab", "start", ["a", "b", "c"]), 3);
});

test("readTree reads the remote tab without writing", async (t) => {
  const root = row(left, c);
  expectExchanges(t, [[docGet("remote"), { result: snapshot(1, root) }]]);
  assert.deepEqual(await readTree("remote/tab"), { root, version: 1 });
});

test("balance lifts a nested split and preserves mod content", async (t) => {
  const notes = {
    type: "block",
    id: "m",
    content: { mod: "notes", props: { id: 2 } },
  };
  const nested = row({ ...a, size: { weight: 0.4 } }, notes);
  const doc = snapshot(
    1,
    row(column(nested, b), { ...c, size: { weight: 0.6 } }),
  );
  expectExchanges(t, [
    [docGet(), { result: doc }],
    [docSet(withRoot(doc, row(left, notes, c))), { result: { version: 2 } }],
  ]);
  assert.equal(await reflow("tab", "balance", ["a", "m", "b", "c"]), 2);
});

test("balance waits for the saved tree to reflect a closed pane", async (t) => {
  const doc = snapshot(2, row(a, { ...b, size: { weight: 2 } }));
  expectExchanges(t, [
    [docGet(), { result: snapshot(1, row(a, b, c)) }],
    [docGet(), { result: doc }],
    [docSet(withRoot(doc, row(a, b))), { result: { version: 3 } }],
  ]);
  assert.equal(await reflow("tab", "balance", ["a", "b"]), "stale");
  assert.equal(await reflow("tab", "balance", ["a", "b"]), 3);
});

test("start rejects a closed, replaced, or reordered pane without writing", async (t) => {
  const expected = [
    ["a", "b"],
    ["a", "b", "d"],
    ["b", "a", "c"],
  ];
  const doc = snapshot(1, row(left, c));
  expectExchanges(
    t,
    expected.map(() => [docGet(), { result: doc }]),
  );
  for (const panes of expected) {
    assert.equal(await reflow("tab", "start", panes), "stale");
  }
});

test("a remote conflict retries using the latest version and preserves other data", async (t) => {
  const original = snapshot(1, row(left, c));
  const renamed = { ...c, name: "Latest" };
  const latest = snapshot(2, row(left, renamed));
  expectExchanges(t, [
    [docGet("remote"), { result: original }],
    [
      docSet(withRoot(original, row(a, b, c)), "remote"),
      {
        error: {
          code: -32000,
          message: "Conflict",
          data: { kind: "conflict" },
        },
      },
    ],
    [docGet("remote"), { result: latest }],
    [
      docSet(withRoot(latest, row(a, b, renamed)), "remote"),
      { result: { version: 3 } },
    ],
  ]);
  assert.equal(await reflow("remote/tab", "start", ["a", "b", "c"]), 3);
});

test("a large integer in another tab cannot be silently rounded on save", async (t) => {
  const doc = snapshot(1, row(left, c));
  doc.value.spaces[0].tabs[0].root.children[0].content = {
    mod: "issues",
    props: { resource_id: Number.MAX_SAFE_INTEGER + 1 },
  };
  expectExchanges(t, [[docGet(), { result: doc }]]);
  await assert.rejects(reflow("tab", "start", ["a", "b", "c"]), /safe integer/);
});
