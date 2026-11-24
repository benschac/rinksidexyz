import { Config, Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { loggerLayer } from "../../../lib/logger.mjs";
import { findHistoryFile } from "./history-file.ts";
import { History, HistoryRoutes } from "./history-routes.ts";

// Vercel runs the function with its root as `process.cwd()`. `includeFiles` in `apps/web/vercel.json` keeps the
// repo-relative path, so the file sits at `apps/web/history-data/nhl-serve.sqlite` under that root (checked by
// `apps/web/scripts/check-vercel-output.mjs`). `HISTORY_DB` overrides it for local serving and tests.
const historyLayer = Layer.unwrap(
  Effect.gen(function* () {
    const fromEnv = yield* Config.String("HISTORY_DB").pipe(
      Config.withDefault("")
    );
    const nodeEnv = yield* Config.String("NODE_ENV").pipe(
      Config.withDefault("")
    );
    return History.layer(
      findHistoryFile({ cwd: process.cwd(), nodeEnv, override: fromEnv })
    );
  })
);

export const historyApi = HttpRouter.toWebHandler(
  HistoryRoutes.pipe(
    Layer.provide(historyLayer),
    Layer.provideMerge(loggerLayer)
  )
);

export default { fetch: historyApi.handler };
