import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import {
  cp,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import { HistoryRpcs } from "@nhl-reddit-stats/history/rpc";
import { Deferred, Effect, Layer, Result, Schema } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";
import { RpcClient, RpcSerialization } from "effect/rpc";

import { logError, logInfo } from "../../../lib/logger.mjs";
import { SeasonSource, rpcSeasonSourceLayer } from "../src/season-source.ts";

// Usage: check-vercel-output.mjs <output-dir> [--require-history]
// <output-dir> is the Build Output API directory that `VERCEL=1 bun run build` writes for the One app (.vercel/output).
// Without --require-history, a build with no bundled snapshot passes if /api/history answers HistoryUnavailable.
//
// Layout read here (Build Output API v3, as `one build` with web.deploy "vercel" and scripts/finish-vercel-output.ts write it):
//   config.json                         routes: the static-file CSP header, the filesystem handle, then everything to the function
//   static/                             public/ and the client bundles, served by Vercel's CDN
//   functions/__one/server.func/        the one Node function for every page and API route
//   functions/__one/server.func/.vc-config.json  runtime, handler (server/serve.mjs), maxDuration, supportsCancellation
// The function is copied outside the checkout, started in its own Node process the way Vercel starts it (the handler
// exports a (req, res) listener), and called over real HTTP.

const FUNCTION = "__one/server";
const HISTORY_FILE = "apps/web/history-data/nhl-serve.sqlite";
const REQUEST_TIMEOUT_MS = 60_000;

const args = process.argv.slice(2);
const requireHistory = args.includes("--require-history");
const outputArg = args.find((arg) => !arg.startsWith("--"));
assert.ok(outputArg, "Pass the Vercel build output directory");
const output = resolve(outputArg);

// The function is copied here and served from a separate Node process. The directory is created first so a manifest
// failure can remove it. Resolved paths come back as real paths (/var is /private/var on macOS), so keep it in that form.
const directory = await realpath(
  await mkdtemp(join(tmpdir(), "rinkside-vercel-"))
);
const cleanup = () => rm(directory, { recursive: true, force: true });
// An assertion that fails before the final cleanup still leaves no temporary files.
process.once("exit", () => {
  rmSync(directory, { recursive: true, force: true });
});

const sizeOf = (path) =>
  stat(path)
    .then((file) => (file.isFile() ? file.size : null))
    .catch(() => null);
const inside = (root, path) => {
  const from = relative(root, path);
  return from !== ".." && !from.startsWith(`..${sep}`) && !isAbsolute(from);
};

// The build manifests are the only JSON this script reads. A missing or malformed one is a tagged failure that names the file.
class OutputManifestError extends Schema.TaggedError()("OutputManifestError", {
  path: Schema.String,
  reason: Schema.String,
}) {
  get message() {
    return `${this.path}: ${this.reason}`;
  }
}
const RoutesManifest = Schema.Struct({
  routes: Schema.Array(
    Schema.Struct({
      src: Schema.optionalKey(Schema.String),
      dest: Schema.optionalKey(Schema.String),
      handle: Schema.optionalKey(Schema.String),
      headers: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    })
  ),
});
const FunctionManifest = Schema.Struct({
  runtime: Schema.String,
  handler: Schema.String,
  maxDuration: Schema.optionalKey(Schema.Number),
  supportsCancellation: Schema.optionalKey(Schema.Boolean),
  filePathMap: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
});
const readManifest = async (path, schema) => {
  let text;
  try {
    text = Result.succeed(await readFile(path, "utf-8"));
  } catch (cause) {
    text = Result.fail(
      new OutputManifestError({
        path,
        reason: `cannot read the file: ${cause.message}`,
      })
    );
  }
  return Result.flatMap(text, (value) =>
    Result.mapError(
      Schema.decodeUnknownResult(Schema.fromJsonString(schema))(value),
      (error) =>
        new OutputManifestError({
          path,
          reason: `not the expected manifest: ${error.message}`,
        })
    )
  );
};
// The command line is the end of the tagged failure: report it by tag, remove the temporary files, and exit non-zero.
const must = async (result) => {
  if (Result.isSuccess(result)) return result.success;
  logError(`${result.failure._tag}: ${result.failure.message}`);
  await cleanup();
  process.exit(1);
};

// Routing: static files first, with the site's frame policy (they never reach _middleware.ts), then the function.
const routesManifest = await must(
  await readManifest(join(output, "config.json"), RoutesManifest)
);
const routeMatches = (route, pathname) => {
  try {
    return route.src !== undefined && new RegExp(route.src).test(pathname);
  } catch {
    return false;
  }
};
const policyRoute = routesManifest.routes.find(
  (route) => route.headers?.["Content-Security-Policy"] !== undefined
);
assert.ok(
  policyRoute,
  "config.json has no route that sets Content-Security-Policy on static files; run scripts/finish-vercel-output.ts after one build"
);
assert.ok(
  routeMatches(policyRoute, "/og/BOS.png") &&
    !routeMatches(policyRoute, "/viz-frame/viz-frame.html"),
  `the static policy route must cover /og/BOS.png and skip /viz-frame/, found src ${policyRoute.src}`
);
const filesystem = routesManifest.routes.findIndex(
  (route) => route.handle === "filesystem"
);
assert.ok(
  filesystem > routesManifest.routes.indexOf(policyRoute),
  "the static policy route must come before the filesystem handle, or static files never get it"
);
assert.ok(
  routesManifest.routes.some(
    (route) => route.dest === `/${FUNCTION}` && routeMatches(route, "/api/rpc")
  ),
  `config.json must send /api/rpc to /${FUNCTION}`
);
for (const file of ["og/BOS.png", "assets/fonts/graduate.ttf"])
  assert.ok(
    (await sizeOf(join(output, "static", file))) !== null,
    `static/${file} is missing; public/ and the build-time social cards ship as static files`
  );
assert.equal(
  await sizeOf(join(output, "static/viz-frame/viz-frame.html")),
  null,
  "static/viz-frame/viz-frame.html must not exist: the frame is served by its route, with the frame policy header"
);

const source = join(output, "functions", `${FUNCTION}.func`);
const vc = await must(
  await readManifest(join(source, ".vc-config.json"), FunctionManifest)
);
const node = /^nodejs(\d+)/.exec(vc.runtime);
assert.ok(
  node && Number(node[1]) >= 22,
  `functions/${FUNCTION}.func runtime ${vc.runtime} must be Node 22.5 or newer for node:sqlite`
);
assert.ok(
  vc.filePathMap === undefined || Object.keys(vc.filePathMap).length === 0,
  `functions/${FUNCTION}.func lists filePathMap entries (files kept outside the function directory)`
);
assert.equal(
  vc.supportsCancellation,
  true,
  `functions/${FUNCTION}.func must have supportsCancellation: true, found ${vc.supportsCancellation}`
);
assert.equal(
  vc.maxDuration,
  60,
  `functions/${FUNCTION}.func must have maxDuration: 60 for /api/history, found ${vc.maxDuration}`
);
assert.ok(
  process.getBuiltinModule("node:sqlite"),
  `this Node (${process.version}) has no node:sqlite, so it cannot run the packaged history handler`
);

// Walk the function without following symlinks. A symlink that leaves the function directory would be copied into the
// temporary directory by the dereferencing copy below and then look contained, so it is judged here, on the original.
const escapes = [];
const walk = async (root, current) => {
  for (const entry of await readdir(current, { withFileTypes: true })) {
    const path = join(current, entry.name);
    if (entry.isSymbolicLink()) {
      const target = await realpath(path).catch(() => null);
      if (target === null || !inside(root, target))
        escapes.push(`${relative(root, path)} -> ${await readlink(path)}`);
    } else if (entry.isDirectory()) await walk(root, path);
  }
};
const sourceRoot = await realpath(source);
await walk(sourceRoot, sourceRoot);
assert.deepEqual(
  escapes,
  [],
  `functions/${FUNCTION}.func must carry its own files, but these symlinks leave the function directory: ${escapes.slice(0, 5).join("; ")}`
);
const historySize = await sizeOf(join(source, HISTORY_FILE));
if (requireHistory)
  assert.ok(
    historySize !== null && historySize > 0,
    `${HISTORY_FILE} is missing or empty in functions/${FUNCTION}.func`
  );

// A copy of the function outside the checkout, served from its own Node process.
const harness = `
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const [directory, handlerPath] = process.argv.slice(2)
process.chdir(directory)
const loaded = await import(pathToFileURL(resolve(directory, handlerPath)).href)
if (typeof loaded.default !== 'function') {
  console.error('handler ' + handlerPath + ' must export a (req, res) function, found exports: ' + Object.keys(loaded).join(', '))
  process.exit(2)
}
const server = createServer((req, res) => {
  Promise.resolve(loaded.default(req, res)).catch((error) => {
    console.error('handler threw for ' + req.method + ' ' + req.url, error)
    if (!res.headersSent) res.statusCode = 500
    res.end()
  })
})
server.listen(0, '127.0.0.1', () => console.log('LISTENING ' + server.address().port))
`;
const harnessFile = join(directory, "harness.mjs");
await writeFile(harnessFile, harness);
// HISTORY_DB would hide a missing bundled file, so the packaged function does not see it.
const { HISTORY_DB: _ignoredHistoryDb, ...childEnv } = process.env;

const isolated = join(directory, "server.func");
await cp(source, isolated, { recursive: true, dereference: true });
assert.ok(
  (await sizeOf(join(isolated, vc.handler))) !== null,
  `functions/${FUNCTION}.func handler ${vc.handler} is not a file in the function directory`
);
const child = spawn(process.execPath, [harnessFile, isolated, vc.handler], {
  cwd: isolated,
  env: { ...childEnv, NODE_ENV: "production" },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stderr.on("data", (chunk) => {
  log += chunk;
});
const exited = Deferred.makeUnsafe();
child.once("exit", (code, signal) => {
  Deferred.doneUnsafe(exited, Effect.succeed(`exited with ${code ?? signal}`));
});
const listening = Effect.callback((resume) => {
  child.stdout.on("data", (chunk) => {
    log += chunk;
    const match = /LISTENING (\d+)/.exec(log);
    if (match) resume(Effect.succeed(Number(match[1])));
  });
});
const exitedBeforeListening = Effect.flatMap(Deferred.await(exited), (reason) =>
  Effect.fail(
    new assert.AssertionError({
      message: `functions/${FUNCTION}.func ${reason} before it listened\n${log}`,
    })
  )
);
const stop = async () => {
  child.kill();
  await Effect.runPromise(Deferred.await(exited));
};

try {
  const port = await Effect.runPromise(
    Effect.raceFirst(listening, exitedBeforeListening).pipe(
      Effect.timeoutOrElse({
        duration: REQUEST_TIMEOUT_MS,
        orElse: () =>
          Effect.fail(
            new assert.AssertionError({
              message: `functions/${FUNCTION}.func did not listen within ${REQUEST_TIMEOUT_MS} ms\n${log}`,
            })
          ),
      })
    )
  );
  const origin = `http://127.0.0.1:${port}`;
  // A redirect would let a live endpoint answer for the packaged function, so it fails the request.
  const requestInit = Layer.succeed(FetchHttpClient.RequestInit, {
    redirect: "error",
  });
  const send = (effect) =>
    Effect.runPromise(
      effect.pipe(
        Effect.provide(requestInit),
        Effect.timeout(REQUEST_TIMEOUT_MS)
      )
    );
  const get = (pathname) =>
    send(
      Effect.gen(function* () {
        const response = yield* HttpClient.get(`${origin}${pathname}`);
        return {
          status: response.status,
          headers: response.headers,
          text: yield* response.text,
        };
      }).pipe(Effect.provide(FetchHttpClient.layer))
    );

  try {
    // Pages: the root layout's server loader writes each team's head tags; the body renders in the browser.
    const team = await get("/team/ANA");
    assert.equal(
      team.status,
      200,
      `GET /team/ANA expected 200, found ${team.status}`
    );
    assert.match(
      team.text,
      /<meta property="og:image" content="[^"]*\/og\/ANA\.png\?v=/,
      "GET /team/ANA must name its social card in og:image"
    );
    assert.equal(
      team.headers["content-security-policy"],
      "frame-src 'self'; frame-ancestors 'self'",
      "pages must carry the site frame policy"
    );
    const lab = await get("/viz-lab");
    assert.equal(
      lab.status,
      404,
      `GET /viz-lab expected 404 in production, found ${lab.status}`
    );
    // vercel.json's cleanUrls redirects /viz-frame/viz-frame.html here, so this is the URL the page loads.
    const frame = await get("/viz-frame/viz-frame");
    assert.equal(
      frame.status,
      200,
      `GET /viz-frame/viz-frame expected 200, found ${frame.status}`
    );
    assert.match(
      frame.headers["content-security-policy"] ?? "",
      /^sandbox allow-scripts; default-src 'none'/,
      "the viz frame must carry its sandbox policy"
    );

    // API: the RPC season load and the three GET endpoints.
    const data = await send(
      Effect.gen(function* () {
        const season = yield* SeasonSource;
        return yield* season.load;
      }).pipe(Effect.provide(rpcSeasonSourceLayer(`${origin}/api/rpc`)))
    );
    assert.equal(
      data.poster.clubs.length,
      32,
      `RPC poster clubs: expected 32, found ${data.poster.clubs.length}`
    );
    assert.equal(
      data.season.games.length,
      1344,
      `RPC season games: expected 1344, found ${data.season.games.length}`
    );
    const expectations = {
      "/api/games?team=ANA": (body) => body.count === 84,
      "/api/poster": (body) => body.clubs.length === 32,
      "/api/teams": (body) => body.teams.length === 32,
    };
    for (const [pathname, holds] of Object.entries(expectations)) {
      const response = await get(pathname);
      assert.equal(
        response.status,
        200,
        `GET ${pathname} expected 200, found ${response.status}`
      );
      assert.ok(
        holds(JSON.parse(response.text)),
        `GET ${pathname} answered unexpected JSON`
      );
    }
    const unknown = await get("/api/nope");
    assert.equal(
      unknown.status,
      404,
      `GET /api/nope expected the API's 404, found ${unknown.status}`
    );
    logInfo(
      "Isolated Vercel function served pages, the viz frame, the RPC, and all three GET endpoints"
    );

    // History: the serving file ships inside the function, or the handler answers HistoryUnavailable.
    const search = Effect.scoped(
      Effect.gen(function* () {
        const client = yield* RpcClient.make(HistoryRpcs);
        return yield* client.SearchPlayers({ query: "a", limit: 3 });
      })
    ).pipe(
      Effect.provide(
        RpcClient.layerProtocolHttp({ url: `${origin}/api/history` }).pipe(
          Layer.provide([FetchHttpClient.layer, RpcSerialization.layerJson])
        )
      )
    );
    if (historySize === null) {
      const failure = await send(Effect.flip(search));
      assert.equal(
        failure._tag,
        "HistoryUnavailable",
        `without a bundled snapshot /api/history must answer HistoryUnavailable, found ${failure._tag}`
      );
      logInfo(
        `Packaged function (${vc.runtime}) has no snapshot and answered HistoryUnavailable`
      );
    } else {
      const result = await send(search);
      assert.ok(
        result.snapshotId.length > 0,
        "SearchPlayers returned an empty snapshotId from the packaged file"
      );
      assert.ok(
        result.players.length > 0,
        "SearchPlayers returned no rows from the packaged file"
      );
      logInfo(
        `Packaged function (${vc.runtime}) served SearchPlayers from ${HISTORY_FILE} (${historySize} bytes)`
      );
    }
  } catch (error) {
    // A failed check is more useful with whatever the function logged. The error is rethrown untouched.
    logError(`functions/${FUNCTION}.func output:\n${log || "(none)"}`);
    throw error;
  }
} finally {
  await stop();
  await cleanup();
}
