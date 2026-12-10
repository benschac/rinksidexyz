import { createContext } from "react";

/** True under `one dev`. The root layout's server loader reads NODE_ENV and provides it to the pages. */
export const DevMode = createContext(false);
