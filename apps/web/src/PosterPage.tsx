import { Analytics } from "@vercel/analytics/react";

import "./fonts";
import App from "./App";
import { AppTheme } from "./ThemePreference";

// The routes load this page in the browser only (src/use-hydrated.ts): the theme code reads localStorage and matchMedia at start,
// and the Tamagui config sets disableSSR.
export default function PosterPage({
  showGraphLab,
}: {
  showGraphLab: boolean;
}) {
  return (
    <AppTheme>
      <App showGraphLab={showGraphLab} />
      <Analytics />
    </AppTheme>
  );
}
