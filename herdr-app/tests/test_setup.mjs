import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("setup preserves the targets of linked config directories", (t) => {
  const root = mkdtempSync(join(tmpdir(), "herdr-setup-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const source = join(root, "source");
  const home = join(root, "config");
  const outside = join(root, "outside");
  const script = join(source, "setup-herdr-app.sh");
  mkdirSync(home);
  for (const base of [source, outside]) {
    mkdirSync(join(base, "mods/example"), { recursive: true });
    mkdirSync(join(base, "layouts"));
    writeFileSync(join(base, "mods/example/main.js"), base);
    writeFileSync(join(base, "layouts/example.json"), base);
  }
  copyFileSync(new URL("../setup-herdr-app.sh", import.meta.url), script);
  for (const directory of ["mods", "layouts"]) {
    symlinkSync(join(outside, directory), join(home, directory));
  }

  const install = (target) =>
    execFileSync("sh", [script], {
      env: { ...process.env, HERDR_APP_HOME: target },
      stdio: "pipe",
    });
  assert.throws(() => install(`${source}/missing/..`), /source directory/);
  assert.equal(readFileSync(join(source, "mods/example/main.js"), "utf8"), source);

  for (let run = 0; run < 2; run++) {
    install(home);
    for (const file of ["mods/example/main.js", "layouts/example.json"]) {
      assert.equal(readFileSync(join(outside, file), "utf8"), outside, file);
    }
    for (const directory of ["mods", "layouts"]) {
      assert.ok(lstatSync(join(home, directory)).isDirectory());
    }
    for (const file of ["mods/example", "layouts/example.json"]) {
      assert.equal(readlinkSync(join(home, file)), join(source, file));
    }
  }
});
