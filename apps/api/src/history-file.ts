import { existsSync } from "node:fs";
import { resolve } from "node:path";

/** Explicit configuration wins; only development can use the local pipeline's output. */
export const findHistoryFile = ({
  cwd,
  nodeEnv,
  override,
}: {
  readonly cwd: string;
  readonly nodeEnv: string;
  readonly override: string;
}): string | undefined => {
  if (override !== "") return override;
  const candidates = [
    "apps/web/history-data/nhl-serve.sqlite",
    "history-data/nhl-serve.sqlite",
  ];
  if (nodeEnv === "development") {
    candidates.push(
      "data/history/nhl-serve.sqlite",
      "../../data/history/nhl-serve.sqlite"
    );
  }
  return candidates
    .map((path) => resolve(cwd, path))
    .find((path) => existsSync(path));
};
