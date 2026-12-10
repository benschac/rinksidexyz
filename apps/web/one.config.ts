import { createRequire } from "node:module";

import type { OneProjectOptions } from "one";

const appRequire = createRequire(import.meta.url);

// The One CLI carries its own React for server rendering. In `one dev` the server bundle would then hold two copies (the
// CLI's renders, Tamagui's hooks read the app's), and every hook fails with a null dispatcher. Resolve both packages
// from the app so there is one React. The versions must match exactly: react and react-dom are pinned to One's 19.3.0.
const oneReact = {
  name: "one-react",
  setup(build: {
    onResolve: (
      options: { filter: RegExp },
      resolve: (args: { path: string }) => { path: string }
    ) => void;
  }) {
    build.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (args) => ({
      path: appRequire.resolve(args.path),
    }));
  },
};

export default {
  routesDirectory: "app",
  native: false,
  web: {
    // Every page renders on the server per request, so the root layout's loader sees the request and writes each
    // team's head tags. The page bodies render in the browser only (src/use-hydrated.ts).
    defaultRenderMode: "ssr",
    // The server sends an empty body, so there is no first paint to wait for: load the client at once.
    hydrate: "load",
    deploy: process.env.VERCEL ? "vercel" : "node",
  },
  bun: { plugins: [oneReact] },
  alias: {
    web: {
      "react-native": "react-native-web",
      "react-native-svg": "@tamagui/react-native-svg",
    },
  },
} satisfies OneProjectOptions;
