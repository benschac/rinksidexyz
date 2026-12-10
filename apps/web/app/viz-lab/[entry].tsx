import { useParams } from "one";
import { lazy, Suspense } from "react";

import { useHydrated } from "../../src/use-hydrated";

const VizLabIsland = lazy(() => import("../../src/islands/VizLabIsland"));

export default function VizLabEntry() {
  const hydrated = useHydrated();
  const { entry } = useParams<{ entry: string }>();
  return hydrated ? (
    <Suspense fallback={null}>
      <VizLabIsland entry={entry} />
    </Suspense>
  ) : null;
}
