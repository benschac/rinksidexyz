import { Config, Effect } from "effect";

export const nodeEnvironment = Config.String("NODE_ENV").pipe(
  Config.withDefault("")
);

export const isVizLab = (pathname: string) =>
  pathname === "/viz-lab" || pathname.startsWith("/viz-lab/");

/** The lab exists for development only, and takes at most one entry segment; every other lab path is a 404. */
export const vizLabUnavailable = Effect.fn("vizLabUnavailable")(function* (
  pathname: string
) {
  if (!isVizLab(pathname)) return false;
  const nodeEnv = yield* nodeEnvironment;
  return (
    nodeEnv !== "development" || pathname.split("/").filter(Boolean).length > 2
  );
});
