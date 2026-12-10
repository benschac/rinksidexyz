import { TeamData } from "@nhl-reddit-stats/season";
import { Config, Effect, Option, Schema } from "effect";

import season from "../../../data/nhl-20262027.json" with { type: "json" };
import poster from "../../../data/nhl-poster-20262027.json" with { type: "json" };
import { isVizLab, nodeEnvironment } from "../server/viz-lab.ts";
import { teamPoster } from "../src/stats.ts";
import { teamFromPath, teamHref } from "../src/team-season.ts";
import type { SiteEnv } from "./metadata.ts";
import {
  cardVersion,
  siteOrigin,
  socialImageOrigin,
  teamMetadata,
} from "./metadata.ts";

const snapshots = Schema.decodeUnknownSync(TeamData)({ season, poster });

export type PageHead = ReturnType<typeof teamMetadata>;

const optional = (name: string) =>
  Config.String(name).pipe(Config.option, Config.map(Option.getOrUndefined));

// The variables metadata.ts reads to name the site's origin.
const siteEnv: Config.Config<SiteEnv> = Config.all({
  SITE_URL: optional("SITE_URL"),
  VERCEL_PROJECT_PRODUCTION_URL: optional("VERCEL_PROJECT_PRODUCTION_URL"),
  VERCEL_URL: optional("VERCEL_URL"),
  VERCEL_ENV: optional("VERCEL_ENV"),
});

const configured = (env: SiteEnv) =>
  Boolean(env.SITE_URL ?? env.VERCEL_PROJECT_PRODUCTION_URL ?? env.VERCEL_URL);

// Configured hosts win; with none set, use the host this request arrived on.
function requestOrigins(env: SiteEnv, headers: Headers) {
  if (configured(env))
    return { origin: siteOrigin(env), imageOrigin: socialImageOrigin(env) };
  const host =
    headers.get("x-forwarded-host") ?? headers.get("host") ?? "localhost:3000";
  const origin = siteOrigin({
    SITE_URL: `${headers.get("x-forwarded-proto") ?? "http"}://${host}`,
  });
  return { origin, imageOrigin: origin };
}

/** The document head for a team page: `/` shows the default team, `/team/<team>` that team. */
export const teamPageHead = Effect.fn("teamPageHead")(function* (
  path: string,
  headers: Headers
) {
  const env = yield* siteEnv;
  const team = teamFromPath(path) ?? "NJD";
  const data = teamPoster(snapshots, team);
  // The PNG is rendered at build time (scripts/build-og-images.ts) and versioned by the card's data.
  const { origin, imageOrigin } = requestOrigins(env, headers);
  return teamMetadata(data, origin, {
    path: path === "/" ? "/" : teamHref(team),
    imagePath: `/og/${team}.png`,
    imageOrigin,
    version: cardVersion(data),
  });
});

/** What the root layout renders on the server: the page's head tags (none on lab pages) and whether this is `one dev`. */
export const rootData = Effect.fn("rootData")(function* (
  path: string,
  headers: Headers
) {
  const dev = (yield* nodeEnvironment) === "development";
  const head = isVizLab(path) ? null : yield* teamPageHead(path, headers);
  return { head, dev };
});
