import { exec, readTextFile, writeTextFile } from "herdr";
import { arrange, blocks, localId } from "./columns.js";

export function snapshotPath() {
  return exec("sh", [
    "-c",
    'printf "%s/herdr-core/%s/docs.json" "${XDG_STATE_HOME:-$HOME/.local/state}" "${HC_SESSION:-default}"',
  ])
    .then(({ stdout }) => stdout)
    .catch(() => null);
}

async function output(command, args = []) {
  const { code, stdout, stderr } = await exec(command, args);
  if (code !== 0) throw new Error(stderr.trim() || command + " failed");
  return stdout.trim();
}

// Herdr's exec has no stdin. Keep the document out of argv and unlink it before sending.
async function sendDocument(message, isCurrent) {
  const path = await output("mktemp");
  try {
    await writeTextFile(path, message, "");
    if (!isCurrent()) {
      await output("unlink", [path]);
      return;
    }
    return await output("sh", [
      "-c",
      'exec < "$1" && unlink "$1" && exec hc connect',
      "grid",
      path,
    ]);
  } catch (error) {
    await exec("unlink", [path]);
    throw error;
  }
}

function preserveNumbers(_key, value) {
  if (Number.isInteger(value) && !Number.isSafeInteger(value))
    throw new Error("Layout contains a number outside the safe integer range");
  return value;
}

async function request(id, snapshot, isCurrent) {
  const method = snapshot ? "doc.set" : "doc.get";
  const on = id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : null;
  const params = { name: "herdr-app", on, ...snapshot };
  const payload = { jsonrpc: "2.0", id: 1, method, params };
  const message = JSON.stringify(payload, preserveNumbers) + "\n";
  const stdout = snapshot
    ? await sendDocument(message, isCurrent)
    : await output("sh", [
        "-c",
        'printf "%s" "$1" | hc connect',
        "grid",
        message,
      ]);
  if (stdout === undefined) return;
  const { result, error } = JSON.parse(stdout);
  if (snapshot && error?.data?.kind === "conflict") return null;
  if (error) throw new Error(error.message);
  return result;
}

function findTab(doc, id) {
  const tabId = localId(id);
  return doc.value?.spaces
    ?.flatMap((space) => space.tabs)
    .find((tab) => tab.id === tabId);
}

async function loadTab(id) {
  const doc = await request(id);
  const tab = findTab(doc, id);
  if (!tab) throw new Error("The target tab has closed");
  return { doc, tab };
}

// The mod API exposes leaves only. Core's snapshot also names the column containers.
export async function readTree(id, path, minVersion = 0) {
  if (path) {
    const snapshot = await readTextFile(path)
      .then((text) => {
        const doc = JSON.parse(text)?.["herdr-app"];
        if (doc?.version >= minVersion) {
          const root = findTab(doc, id)?.root;
          if (root) return { root, version: doc.version };
        }
      })
      .catch(() => null);
    if (snapshot) return snapshot;
  }
  const { doc, tab } = await loadTab(id);
  return { root: tab.root, version: doc.version };
}

export async function reflow(id, action, expected, isCurrent = () => true) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { doc, tab } = await loadTab(id);
    if (!isCurrent()) return;
    const saved = blocks(tab.root);
    const samePanes =
      saved.length === expected.length &&
      saved.every((node, i) => node.id === expected[i]);
    if (!samePanes) return "stale";

    const root = arrange(tab.root, action);
    if (JSON.stringify(root) === JSON.stringify(tab.root)) return;
    tab.root = root;
    const updated = await request(id, doc, isCurrent);
    if (updated) return updated.version;
    if (!isCurrent()) return;
  }
  throw new Error("Layout changed while arranging panes");
}
