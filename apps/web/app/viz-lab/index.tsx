import { lazy, Suspense } from "react";

import { useHydrated } from "../../src/use-hydrated";

const VizLabIsland = lazy(() => import("../../src/islands/VizLabIsland"));

export default function VizLabIndex() {
  const hydrated = useHydrated();
  return hydrated ? (
    <Suspense fallback={null}>
      <VizLabIsland entry={undefined} />
    </Suspense>
  ) : null;
}
