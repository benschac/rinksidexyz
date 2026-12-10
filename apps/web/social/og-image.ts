import { TeamData, teams } from "@nhl-reddit-stats/season";
import { Resvg } from "@resvg/resvg-js";
import { Effect, FileSystem, Path, Schema, Stream } from "effect";

import season from "../../../data/nhl-20262027.json" with { type: "json" };
import poster from "../../../data/nhl-poster-20262027.json" with { type: "json" };
import { teamPoster } from "../src/stats.ts";
import { teamLogo } from "../src/team-season.ts";
import { renderSocialCard } from "./card.ts";

const snapshots = Schema.decodeUnknownSync(TeamData)({ season, poster });

/** The social card PNG for one team, with fonts and logos read from apps/web/public. */
export const renderTeamCard = Effect.fn("renderTeamCard")(function* (
  webRoot: string,
  abbrev: string
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const logo = yield* fs
    .stream(path.join(webRoot, `public${teamLogo(abbrev, "dark")}`))
    .pipe(Stream.decodeText(), Stream.mkString);
  const svg = renderSocialCard(teamPoster(snapshots, abbrev), logo);
  return new Resvg(svg, {
    font: {
      fontFiles: [
        path.join(webRoot, "public/assets/fonts/graduate.ttf"),
        path.join(webRoot, "public/assets/fonts/roboto-condensed.ttf"),
      ],
      loadSystemFonts: false,
      defaultFontFamily: "Roboto Condensed",
    },
  })
    .render()
    .asPng();
});

/** One card per team, named as the page head links it: `/og/<team>.png`. */
export const teamCards = (webRoot: string) =>
  Effect.forEach(
    teams,
    ({ abbrev }) =>
      Effect.map(renderTeamCard(webRoot, abbrev), (png) => ({
        file: `${abbrev}.png`,
        png: new Uint8Array(png),
      })),
    { concurrency: 4 }
  );
