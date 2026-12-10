import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * False on the server and while the page hydrates, true after. Pages render their browser-only
 * content behind it, as next/dynamic with `ssr: false` did: the theme code reads localStorage and
 * matchMedia, and fonts.ts builds FontFace objects at import.
 */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
