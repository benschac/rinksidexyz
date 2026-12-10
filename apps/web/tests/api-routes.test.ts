import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  Array as Arr,
  Duration,
  Effect,
  Order,
  Schedule,
  Schema,
} from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import {
  BoxscoreSource,
  rpcBoxscoreSourceLayer,
} from "../src/season-source.ts";

// This test exercises the production build `one build` emits, not the route TypeScript. Build first:
//   bun run build
const web = fileURLToPath(new URL("..", import.meta.url));
const archive = fileURLToPath(
  new URL("../../../data/boxscores/20262027/", import.meta.url)
);
const dist = join(web, "dist");
const missingBuild = [
  [
    join(dist, "server/serve.mjs"),
    "the One production build (run `bun run build`)",
  ],
].flatMap(([path, what]) => (existsSync(path) ? [] : [what]));
assert.deepEqual(
  missingBuild,
  [],
  `api-routes.test.ts needs a prior build; missing: ${missingBuild.join(", ")}`
);

const gameIds = Arr.sort(
  readdirSync(archive).flatMap((file) =>
    /^\d+\.json$/.test(file) ? [Number(file.slice(0, -5))] : []
  ),
  Order.Number
);

// What only the API handler or an archived box score contains. The browser bundles must hold none of it.
const handlerMarkers = [
  "Unsupported query parameters",
  "api-web.nhle.com/v1/gamecenter",
  "saveShotsAgainst",
  "boxscoreArchive",
];

const filesUnder = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? filesUnder(join(directory, entry.name))
      : [join(directory, entry.name)]
  );
const serverChunk = /[\\/]dist[\\/]server[\\/]chunk-[^/\\]*\.mjs$/;

test("no browser bundle holds handler code or box-score data", () => {
  const clientJs = filesUnder(join(dist, "assets")).filter((file) =>
    file.endsWith(".js")
  );
  assert.ok(clientJs.length > 0);
  for (const file of clientJs) {
    const text = readFileSync(file, "utf-8");
    for (const marker of handlerMarkers)
      assert.ok(!text.includes(marker), `${file} contains "${marker}"`);
  }
});

test("the server bundle keeps at least one chunk file per archived game", () => {
  const chunks = filesUnder(join(dist, "server")).filter((file) =>
    serverChunk.test(file)
  );
  assert.ok(
    chunks.length >= gameIds.length,
    `expected a server chunk per archived game (${gameIds.length}), found ${chunks.length} chunks`
  );
});

// Run the built server with a loader hook that records every server chunk Node loads.
const freePort = Effect.callback<number>((resume) => {
  const server = createServer();
  server.once("error", (error) => {
    resume(Effect.die(error));
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    server.close(() => {
      resume(
        Effect.succeed(
          typeof address === "object" && address !== null ? address.port : 0
        )
      );
    });
  });
});

// Requests go through the Effect HttpClient; the response is reduced to what the assertions read.
const send = (
  url: string,
  init?: {
    readonly method: "POST";
    readonly body: string;
    readonly contentType?: string;
  }
) =>
  Effect.gen(function* () {
    const request =
      init === undefined
        ? HttpClientRequest.get(url)
        : HttpClientRequest.post(url).pipe(
            HttpClientRequest.bodyText(init.body, init.contentType)
          );
    const response = yield* HttpClient.execute(request);
    return {
      status: response.status,
      contentType: response.headers["content-type"] ?? "",
      text: yield* response.text,
    };
  }).pipe(Effect.provide(FetchHttpClient.layer));
const request = (
  url: string,
  init?: {
    readonly method: "POST";
    readonly body: string;
    readonly contentType?: string;
  }
) => Effect.runPromise(send(url, init));
const recorder = `import { registerHooks } from 'node:module'
import { appendFileSync } from 'node:fs'
registerHooks({ load(url, context, nextLoad) {
  if (/\\/dist\\/server\\/chunk-[^/]*\\.mjs$/.test(url)) appendFileSync(process.env.API_LOAD_LOG, url + '\\n')
  return nextLoad(url, context)
} })`;
const loaded = (log: string) =>
  (existsSync(log) ? readFileSync(log, "utf-8") : "")
    .split("\n")
    .filter((url) => url !== "");

let server: ChildProcess | undefined;
let origin = "";
let log = "";
let serverOutput = "";

before(async () => {
  const port = await Effect.runPromise(freePort);
  origin = `http://127.0.0.1:${port}`;
  log = join(mkdtempSync(join(tmpdir(), "api-routes-")), "api-loads.log");
  server = spawn(process.execPath, [join(dist, "server/serve.mjs")], {
    cwd: web,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      API_LOAD_LOG: log,
      NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(recorder)}`,
    },
  });
  server.stdout?.on("data", (chunk: Buffer) => {
    serverOutput += chunk.toString();
  });
  server.stderr?.on("data", (chunk: Buffer) => {
    serverOutput += chunk.toString();
  });
  const child = server;
  await Effect.runPromise(
    Effect.suspend(() => {
      if (child.exitCode !== null)
        assert.fail(`the built server exited early:\n${serverOutput}`);
      return send(`${origin}/api/games?team=ANA`);
    }).pipe(
      Effect.retry({
        schedule: Schedule.spaced(Duration.millis(100)),
        times: 100,
      }),
      Effect.catch(() =>
        Effect.sync(() =>
          assert.fail(`the built server did not answer:\n${serverOutput}`)
        )
      )
    )
  );
});

after(() => {
  server?.kill();
});

test("under the built server, GET /api/games answers JSON", async () => {
  const response = await request(`${origin}/api/games?team=ANA`);
  assert.equal(response.status, 200);
  assert.match(response.contentType, /application\/json/);
  const body = Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({ team: Schema.String, count: Schema.Int })
    )
  )(response.text);
  assert.equal(body.team, "ANA");
  assert.ok(body.count > 0);
});

test("unknown API paths answer the API JSON error, not the poster page", async () => {
  const missing = await request(`${origin}/api/missing`);
  assert.equal(missing.status, 404);
  assert.match(missing.contentType, /application\/json/);
  assert.deepEqual(
    Schema.decodeUnknownSync(
      Schema.fromJsonString(Schema.Struct({ error: Schema.String }))
    )(missing.text),
    { error: "Not found" }
  );
  const post = await request(`${origin}/api/missing`, {
    method: "POST",
    body: "{}",
  });
  assert.equal(post.status, 405);
  assert.match(post.contentType, /application\/json/);
});

test("the rpc route rejects oversized POSTs", async () => {
  const oversized = await request(`${origin}/api/rpc`, {
    method: "POST",
    body: "x".repeat(16384),
    contentType: "application/json",
  });
  assert.equal(oversized.status, 413);
});

test("each box-score request through the built server loads exactly one new chunk file", async () => {
  // The handler is already loaded by the requests above, so only box-score chunks can appear from here.
  const loadBox = (gameId: number) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const source = yield* BoxscoreSource;
        return yield* source.load(gameId);
      }).pipe(Effect.provide(rpcBoxscoreSourceLayer(`${origin}/api/rpc`)))
    );
  for (const gameId of [gameIds[0], gameIds[1]]) {
    const loadedBefore = loaded(log).length;
    const box = await loadBox(gameId);
    assert.equal(box.gameId, gameId);
    const added = loaded(log).slice(loadedBefore);
    assert.equal(
      added.length,
      1,
      `game ${gameId} loaded ${added.length} chunks`
    );
    const chunk = readFileSync(fileURLToPath(added[0] ?? ""), "utf-8");
    assert.ok(
      chunk.includes(String(gameId)),
      "the loaded chunk must be that game"
    );
  }
});
