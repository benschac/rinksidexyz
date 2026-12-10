// Any other path shows the default team's poster, as the catch-all page did under Next.
import { lazy, Suspense, useContext } from "react";

import { DevMode } from "../src/dev-mode";
import { useHydrated } from "../src/use-hydrated";

const PosterPage = lazy(() => import("../src/PosterPage"));

export default function Poster() {
  const hydrated = useHydrated();
  const dev = useContext(DevMode);
  return hydrated ? (
    <Suspense fallback={null}>
      <PosterPage showGraphLab={dev} />
    </Suspense>
  ) : null;
}
