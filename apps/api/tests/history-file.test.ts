import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { findHistoryFile } from "../src/history-file.ts";

const tree = (t: TestContext) => {
  const root = mkdtempSync(join(tmpdir(), "history-file-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  const put = (relative: string) => {
    const path = join(root, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "");
    return path;
  };
  return { root, put };
};

test("development finds pipeline output from repository, web, and API roots", (t) => {
  const { root, put } = tree(t);
  const file = put("data/history/nhl-serve.sqlite");
  for (const cwd of [root, join(root, "apps/web"), join(root, "apps/api")]) {
    assert.equal(
      findHistoryFile({ cwd, nodeEnv: "development", override: "" }),
      file
    );
  }
});

for (const nodeEnv of ["production", "test", ""]) {
  test(`local pipeline output is ignored when NODE_ENV=${nodeEnv || "unset"}`, (t) => {
    const { root, put } = tree(t);
    put("data/history/nhl-serve.sqlite");
    for (const cwd of [root, join(root, "apps/web")]) {
      assert.equal(findHistoryFile({ cwd, nodeEnv, override: "" }), undefined);
    }
  });
}

test("bundled output takes priority over local pipeline output", (t) => {
  const { root, put } = tree(t);
  put("data/history/nhl-serve.sqlite");
  const file = put("apps/web/history-data/nhl-serve.sqlite");
  for (const cwd of [root, join(root, "apps/web")]) {
    for (const nodeEnv of ["development", "production"]) {
      assert.equal(findHistoryFile({ cwd, nodeEnv, override: "" }), file);
    }
  }
});

test("explicit HISTORY_DB wins even when the configured file is missing", (t) => {
  const { root, put } = tree(t);
  put("data/history/nhl-serve.sqlite");
  put("apps/web/history-data/nhl-serve.sqlite");
  const override = join(root, "custom.sqlite");
  assert.equal(
    findHistoryFile({ cwd: root, nodeEnv: "development", override }),
    override
  );
});

test("missing local and bundled files leave history unconfigured", (t) => {
  const { root } = tree(t);
  assert.equal(
    findHistoryFile({ cwd: root, nodeEnv: "development", override: "" }),
    undefined
  );
});
