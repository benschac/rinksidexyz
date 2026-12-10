import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { Config, Effect, FileSystem, Path, Schema } from "effect";

import { siteCsp } from "../server/security-headers.ts";

// `one build` with web.deploy "vercel" writes .vercel/output with one Node function for every page and API route.
// It bundles only the server code, so this step adds what the bundle cannot carry and sets function options:
// - the history serving file, at the path apps/api/src/history-file.ts looks for under the function's working directory;
// - maxDuration and supportsCancellation, which vercel.json `functions` set under Next;
// - the site Content-Security-Policy on static files, which never reach _middleware.ts.
const Route = Schema.Record(Schema.String, Schema.Unknown);
const OutputConfig = Schema.fromJsonString(
  Schema.Struct({ version: Schema.Number, routes: Schema.Array(Route) })
);
const FunctionConfig = Schema.fromJsonString(
  Schema.Record(Schema.String, Schema.Unknown)
);

// Matches every path except /viz-frame and below, whose policy the frame route sets.
const staticHeaders = {
  src: "^/(?!viz-frame(?:/|$)).*$",
  headers: { "Content-Security-Policy": siteCsp },
  continue: true,
};

const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const webRoot = path.join(import.meta.dirname, "..");
  const output = path.join(webRoot, ".vercel/output");
  const fn = path.join(output, "functions/__one/server.func");
  // one.config.ts writes .vercel/output only on Vercel; a local build leaves any older output alone.
  const onVercel = yield* Config.Boolean("VERCEL").pipe(
    Config.withDefault(false)
  );
  if (!onVercel || !(yield* fs.exists(fn))) {
    yield* Effect.logInfo("Not a Vercel build; nothing to finish");
    return;
  }

  const history = path.join(webRoot, "history-data/nhl-serve.sqlite");
  if (yield* fs.exists(history)) {
    const target = path.join(fn, "apps/web/history-data/nhl-serve.sqlite");
    yield* fs.makeDirectory(path.dirname(target), { recursive: true });
    yield* fs.copyFile(history, target);
    yield* Effect.logInfo("Copied the history serving file into the function");
  } else {
    yield* Effect.logWarning(
      "No history serving file; /api/history will answer HistoryUnavailable"
    );
  }

  const vcConfigPath = path.join(fn, ".vc-config.json");
  const vcConfigText = yield* fs.readFileString(vcConfigPath);
  const vcConfig = yield* Schema.decodeEffect(FunctionConfig)(vcConfigText);
  const nextVcConfig = yield* Schema.encodeEffect(FunctionConfig)({
    ...vcConfig,
    maxDuration: 60,
    supportsCancellation: true,
  });
  yield* fs.writeFileString(vcConfigPath, nextVcConfig);

  const configPath = path.join(output, "config.json");
  const configText = yield* fs.readFileString(configPath);
  const config = yield* Schema.decodeEffect(OutputConfig)(configText);
  const nextConfig = yield* Schema.encodeEffect(OutputConfig)({
    ...config,
    routes: [staticHeaders, ...config.routes],
  });
  yield* fs.writeFileString(configPath, nextConfig);
  yield* Effect.logInfo("Finished .vercel/output");
});

NodeRuntime.runMain(program.pipe(Effect.provide(NodeServices.layer)));
