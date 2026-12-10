import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { Effect, FileSystem, Path } from "effect";

import { teamCards } from "../social/og-image.ts";

// Renders every team's social card into public/og at build time, so the host serves them as static files and
// no function needs resvg's native binding. The page head links /og/<team>.png?v=<card version>.
const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const webRoot = path.join(import.meta.dirname, "..");
  const outdir = path.join(webRoot, "public/og");
  const cards = yield* teamCards(webRoot);
  yield* fs.remove(outdir, { recursive: true, force: true });
  yield* fs.makeDirectory(outdir, { recursive: true });
  yield* Effect.forEach(cards, ({ file, png }) =>
    fs.writeFile(path.join(outdir, file), png)
  );
  yield* Effect.logInfo(`Rendered ${cards.length} social cards to public/og`);
});

NodeRuntime.runMain(program.pipe(Effect.provide(NodeServices.layer)));
