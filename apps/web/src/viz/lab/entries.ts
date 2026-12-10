import type { LabEntry } from "@nhl-reddit-stats/viz";
import type { ReactNode } from "react";

import chain from "./entries/chain";
import finalsGrid from "./entries/finals-grid";
import g2Host from "./entries/g2-host";
import g6Host from "./entries/g6-host";
import gamesBySeason from "./entries/games-by-season";
import hello from "./entries/hello";
import networkBench from "./entries/network-bench";
import sandbox from "./entries/sandbox";
import search from "./entries/search";
import teammates from "./entries/teammates";
import urlState from "./entries/url-state";

// Every lab entry, by URL name. Add a file under entries/ and list it here.
export const labEntries: readonly {
  readonly name: string;
  readonly entry: LabEntry<ReactNode>;
}[] = [
  { name: "chain", entry: chain },
  { name: "finals-grid", entry: finalsGrid },
  { name: "g2-host", entry: g2Host },
  { name: "g6-host", entry: g6Host },
  { name: "games-by-season", entry: gamesBySeason },
  { name: "hello", entry: hello },
  { name: "network-bench", entry: networkBench },
  { name: "sandbox", entry: sandbox },
  { name: "search", entry: search },
  { name: "teammates", entry: teammates },
  { name: "url-state", entry: urlState },
];
