# Glanceboard mobile: React Native plan

Status: ready for the spikes, Nov 21 2026. Owner: Ben. Nothing here is built. Ben settled Q1 to Q4 on Nov 21: spike Expo and One side by side, with One for web and native as the direction if EAS deployment is easy; everything is in scope; both platforms go to internal testing; and the screens we already have become the shared screens. Q5 (accounts and identifiers) is still open.

Build a native iOS and Android app in this monorepo that shows what the web app shows, without a WebView for product screens. Charts are redrawn with Skia. Everything else the app needs natively (routing, data, storage, fonts, logos, gestures, accessibility, lint, CI, builds, releases) is in scope and listed in §What does not port.

## How to use this plan

- The work is one Graphite stack of small PRs, as in [the teammate graph plan](nhl-teammate-graph-plan.md). A task is **ready** when every ID on its **Needs** line is in the stack. Nothing waits for a merge.
- Phase 0 is five spikes on a throwaway branch. They pick the framework (M1), size the screen work (S5), and decide facts this plan could not verify from documentation. Their results are written into §Spike results before any other card is dispatched.
- Phase 1 changes only the web app and packages. It moves the screens and logic into shared packages with no behavior change, so it can start before the spikes finish.
- Each card names the cheapest model and reasoning effort that fits it (§Tiers). Cards for phases 2 to 5 get their **Read** and **Write** lists after the spikes report.
- Repo tooling (the lint plugin move, CI job) lands as its own PR on `main`, not in the feature stack.

## What we have

Measured in this checkout on Nov 21 2026.

| Item | Baseline |
| --- | --- |
| Production web surface | A team picker and one team poster per club: header and record, two canvas charts (goal margin by game, playoff cushion), schedule, division table, playoff picture, notes with insight sources, and a box score dialog. |
| Development-only surface | `/viz-lab` answers 404 outside development. It holds the G2 charts (games by season, Finals grid), the G6 graphs (teammate chain, network bench), the player search and teammates explorer, and the sandboxed frame that runs model-written view code. |
| Web UI source | About 10,200 lines under `apps/web/src` and `app`, lab included. |
| Already free of the DOM | `packages/season`, `packages/history`, and `packages/viz` contracts import no `node:` module. In `apps/web/src`: `stats.ts`, `team-season.ts`, `game-inspection.ts`, `team-machine.ts`, `boxscore-machine.ts`, `season-source.ts`, `explorer/history-atoms.ts`, `explorer/teammates.ts`, `explorer/path-graph.ts`, `viz/specs/chain.ts`, `viz/bench/stats.ts`, and the geometry functions inside `Charts.tsx`. They are TypeScript, Effect, and XState only. |
| Tied to the browser | Canvas 2D drawing in `Charts.tsx`; `@antv/g2` (7 imports), `@antv/g6` (8), `@antv/g-webgl`, `@cosmos.gl/graph`, `three`; the iframe sandbox; `next/link` and `next/dynamic`; routing through `window.history`; `localStorage` and `matchMedia` for the theme; `FontFace`; print media and `zoom`; table display modes; `clipPath`; hover and keyboard handlers. |
| Versions installed | React 19.3.1, Tamagui 3.3.1, Effect 4.1.2, XState 6.0.0-beta.3. React Native 0.88.1 is already in `node_modules` as a Tamagui peer. |
| Data | `GetTeamData` returns the whole season in one RPC call; `GetGameBoxscore` returns one game; 11 history RPCs sit at `/api/history`. Every client uses a relative URL (`/api/rpc`, `/api/history`). |
| Assets | `roboto-condensed.ttf` (one variable file, weights 100 to 900), `graduate.ttf`, and 37 team logo SVGs under `apps/web/public/assets`. |
| Largest graph | Jágr's teammate network: 519 players and 15,308 links. |
| This machine | Xcode 26.6 with an iOS 26.5 simulator, the Android SDK with NDK 27.1, and the `eas`, `expo`, and `maestro` CLIs. |

Current releases, read from npm and the projects' own docs on Nov 21 2026:

| Package | Version | What matters here |
| --- | --- | --- |
| Expo SDK | 58 (Oct 15 2026) | Ships React Native 0.88, which wants React ^19.3.0: the versions this repo already has. Built for iOS 27. |
| `react-native-skia` | 3.10.2 (Nov 15 2026) | v3 renders with Skia Graphite. It needs the New Architecture, iOS 15.1, and Android API 26 with Vulkan 1.1, and it does not run in Expo Go. v2 (2.15.5, also `@shopify/react-native-skia` 2.14) is still maintained and runs on OpenGL ES and in Expo Go. |
| `victory-native` | 43.1.0 | Peers on `react-native-skia` `>=2.15.5 <3.0.0`, so it cannot be installed with Skia v3. |
| `react-native-reanimated` | 4.8.0 | Supports React Native 0.87 to 0.89 with `react-native-worklets` 0.14. |
| `@tamagui/metro-plugin` | 3.3.3 | Peers on Metro `>=0.84.4 <0.88.0`. React Native 0.88 uses Metro 0.87, so it fits today and will block a React Native upgrade until Tamagui widens the range. |
| One | 2.24.0 (Nov 17 2026) | Peers on React ^19.3, React Native ^0.88, and Tamagui 3. Its status page calls web and native stable. Native bundles with Rolldown (Metro is opt-in), the iOS floor is 17, and its React Navigation peers are 8.0 alphas. Web deploys to Vercel through the Build Output API. |

## Decisions

Settled with Ben on Nov 21: M1 (as a spike), M6, and the scope in Q2 and Q3. The rest are proposals.

| # | Decision | Why |
| --- | --- | --- |
| M1 | **The framework is chosen by spike: Expo Router (S1) against One (S4), on the criteria in §Choosing the framework.** `apps/mobile` is native only at first under either. If One wins, the web app moves onto it later (Phase 6). The web app stays on Next until then. | Ben, Nov 21: one codebase for web and native would be great, and the biggest concern is whether One deploys through EAS easily. Both frameworks match the React and React Native versions already installed, so the choice rests on what the spike measures, not on version fit. |
| M2 | **New Architecture and development builds only.** No Expo Go. | Skia v3 requires both. |
| M3 | **Charts are our own Skia v3 renderers. No chart library.** | The charts here are bespoke: margin bars that morph between teams, a cushion line, a cell grid, stacked bars in facets, a left-to-right chain, a force network. G2 and G6 specs do not translate to any React Native library, and `victory-native` cannot be installed beside Skia v3. `d3-scale` and `d3-shape` give scales and paths, `d3-force` and `@dagrejs/dagre` give layouts; all are plain JavaScript. |
| M4 | **A chart is a pure scene function plus a thin renderer.** The scene takes data, a `VizTheme`, and a size, and returns marks (rects, paths, text, hit regions). It lives in a shared package and is tested with `node:test`. The Skia component only draws marks and reports gestures. | The geometry in `Charts.tsx` is already pure (`chartGeometry`, `interpolateGeometry`, `chartTicks`). Keeping the arithmetic out of the renderer keeps it testable without a device, and the web canvas can read the same scenes later. |
| M5 | **The web keeps Canvas, G2, and G6; native draws with Skia. The split is a platform file, not a second screen.** `Chart.tsx` keeps the canvas and `Chart.native.tsx` draws the same scene with Skia; `G6Graph.native.tsx` takes the props `G6Graph.tsx` takes today. Skia is not shipped to the browser. | Skia on the web is CanvasKit: 2.9 MB of WebAssembly after gzip. The components above the chart do not need to know which renderer they got. |
| M6 | **The screens we already have are the shared screens.** `App.tsx`, the team poster components, the picker, the theme controls, and the lab entries move into a shared package and are mounted as routes by whichever framework wins. Each browser-only piece gets a platform seam: a `.native.tsx` file beside the web file, or a prop the web ignores. The web output does not change. New packages: `packages/design` (the contract, themes, a Tamagui config factory, primitives) and `packages/app` (screens, stats, machines, RPC sources, explorer state). Nothing in them imports a router or a framework. | Ben, Nov 21: keep all the screens and logic we already have and use them as screens within One. One tree means one place to fix a bug, and Tamagui already carries the styling. The cost is that every DOM-only prop in those files needs a native answer; S5 lists them before any card is sized. |
| M7 | **The same Effect RPC contracts, with the API origin as a layer parameter.** The last good `GetTeamData` answer is stored on the device and shown first. | The contracts and tagged errors already exist. One call returns the season, so an offline start costs one cached value. |
| M8 | **RPC changes become additive once a build is in a store.** A contract test decodes a pinned response fixture from each released mobile version. JavaScript fixes ship over the air: EAS Update, or under One whichever of EAS Update and `One.Updates` S4 picks. | A web deploy replaces every client at once. A store build keeps calling the API for months, and a schema that no longer decodes is a blank app. |
| M9 | **Routes mirror the web paths:** `/` (picker), `/team/[abbrev]`, `/game/[gameId]`, and `/explore/*`. Expo Router and One both use file-system routes of this shape. | The same paths make universal links a hosting change, and make a later shared router a file move. |
| M10 | **Theme preference is the system scheme plus a stored override.** Team banner themes are used as they are. | `ThemePreference.tsx` already models system, light, and dark; only the storage and the media query change. |
| M11 | **Tamagui animations use the Reanimated driver on native.** The web keeps the CSS driver. Chart morphs are Reanimated shared values read by Skia. | `@tamagui/animations-reanimated` is already resolved in the lockfile. Skia reads shared values without a React render. |
| M12 | **Fonts ship as static files:** Roboto Condensed 400, 500, 600, and 700, and Graduate 400, registered through the framework's font support (`expo-font` or One's fonts module) and loaded into Skia for chart text. | A variable font's weight axis is not reliable across React Native's two text stacks and Skia's paragraph API. Static instances behave the same in all three. |
| M13 | **Logos are bundled SVG assets drawn by the framework's image component** (`expo-image` or One's image module). | React Native's own `Image` does not draw SVG. |
| M14 | **The sandboxed frame is not ported.** It is out of version 1. | It runs model-written code against the DOM. If it ever comes to mobile, it is the one honest WebView: the same frame page and the same message protocol. |
| M15 | **`apps/mobile` follows every house rule.** Its `oxlint.config.ts` extends `lint/oxlint.ts`. The design, patterns, and XState plugins move from `apps/web/lint` to the root `lint` so both apps load them. Typecheck uses `effect-tsgo`. The AGENTS.md table gains a row. | Local lint is the only gate for most workspaces, so a workspace without the rules is unreviewed code. |
| M16 | **Tests stay in `node:test` for scenes, machines, and sources. Maestro covers the screens.** CI runs typecheck, lint, and tests for `apps/mobile`; native binaries are built by EAS, not by GitHub Actions. | It matches how every other workspace is tested and keeps CI on Linux runners. |

Not chosen:

- **A WebView for charts or screens.** Ben's call.
- **`victory-native`, `react-native-graph`, `react-native-wagmi-charts`.** General cartesian or finance charts; none draws these marks, and the first pins Skia to v2.
- **Skia v2.** Only worth it for Expo Go or Android devices without Vulkan 1.1. Say so under Q6 if either matters.
- **Separate mobile screens.** The first draft of this plan wrote them per app; Ben chose one tree.
- **Porting the renderer benchmark.** The network bench compares cosmos.gl, G6 canvas, and G6 WebGL in a browser. Native gets the network view, not the benchmark.

## Choosing the framework

S1 builds the spike app on Expo SDK 58 with Expo Router. S4 builds the same app on One 2.24. S2 and S3 then run on both. The orchestrator fills this table from the reports and Ben picks.

| Criterion | What the spike records |
| --- | --- |
| Boots in this Bun workspace | The settings each needed, and how many were workarounds |
| Tamagui 3.3 with the real config | Whether the design contract, team themes, and the compiler work unchanged |
| Effect RPC and XState on Hermes (S2) | Missing globals and the fix for each |
| Skia v3 with Reanimated worklets (S3) | Whether worklets compile under each bundler; frame times |
| EAS Build | `eas build` for iOS and Android from this monorepo: steps, failures, build time |
| Over-the-air updates | An update published and received on a device, and which bundler production then has to use |
| Path to one codebase | What the web app would have to change to share routes |

What One's own docs say about EAS, read Nov 21 2026 from its "Coming from Expo" page:

- **EAS Build is supported.** One apps build as existing React Native projects, with or without the `expo` package: add a `postinstall` that runs `one patch`, run `eas build:configure` and `eas build`, and pin a current Node in `eas.json`.
- **EAS Update is supported with conditions.** It needs `expo-updates`, `"main": "one/metro-entry"`, and One's Metro mode, because `eas update` runs `expo export`. Rolldown is One's default native bundler, so staying on EAS Update means production bundles with Metro. `appVersion` is the only supported runtime policy. The page documents a workspace fix for pnpm and yarn (`EXPO_NO_METRO_WORKSPACE_ROOT=1` and Metro pinned to the app root) and says nothing about Bun workspaces.
- **One has its own update client.** `One.Updates` works with the default bundler and needs a place to host the published files. `hot-updater` is the other documented route.
- **EAS Submit** uploads a finished binary and should not depend on the framework. The docs do not mention it; S4 checks it.
- **Web hosting on EAS is not documented.** One's deploy targets are Node, Vercel, and Cloudflare. The web app would stay on Vercel.

So the docs answer "can it build on EAS" with yes, and leave "is it easy from a Bun monorepo, with updates" to S4.

## What does not port

| Web today | Native replacement | Where |
| --- | --- | --- |
| `<canvas>` 2D charts in `Charts.tsx` | Skia `Canvas` drawing the shared scene; pan to scrub games with haptics | P2, P3 |
| Hover and arrow keys to inspect a game | Pan and tap gestures; VoiceOver and TalkBack adjustable actions that step one game | P2 |
| G2 specs (games by season, Finals grid) | Scene functions for stacked facet bars and a cell grid | E4, E5 |
| G6 chain graph with React nodes | `@dagrejs/dagre` layout, Skia edges, player cards as Skia marks or overlaid Tamagui views | E3 |
| G6, cosmos.gl, and three network renderers | `d3-force` layout computed once, one Skia picture, pinch and pan on the UI thread | E6, after S3 |
| Sandboxed iframe for model-written views | Not ported (M14) | — |
| `next/link`, `window.history`, `popstate` | The framework's `Link` and typed routes; the team machine takes the route param | A4 |
| `Atom.searchParam` URL state in the explorer | Route params feeding the same filter atoms | E1 |
| `fetch` to a relative `/api/rpc` | An absolute origin from app config; `expo/fetch` if S2 shows React Native's `fetch` falls short | A3 |
| `localStorage`, `matchMedia`, the `storage` event | Stored preference plus `useColorScheme` | A2 |
| `FontFace` and `document.fonts` | The framework's font registration (M12); Skia font manager | A2 |
| `<img src=".svg">` logos | The framework's image component with bundled assets (M13) | A2 |
| `render="table"`, `display: table-cell` | Table primitives with a native file: flex rows with column widths from the contract | P5 |
| Tamagui `Dialog` for the box score and insight sources | Tamagui `Dialog` renders on native; S5 decides whether it is good enough or the trigger opens a form-sheet route on native | P7 |
| `print:` media, `zoom`, `printColorAdjust`, the `poster:` 1,206 px layout | Stay in the shared files as web-only media and props. They never match on a phone; S5 confirms native ignores them and checks a wide tablet, where `poster:` would match. | S5 |
| `clipPath` banner polygon | A Skia path or a skewed view | P1 |
| `hover:` and `focus-visible:` styles | `pressStyle`; focus rings only matter with a hardware keyboard | per screen |
| `document.title`, social metadata, OG images | Screen titles; universal links later | A4, R3 |
| Vercel deploy | EAS Build and EAS Submit; over-the-air updates as M8 | R1, R2 |

## Risks the spikes settle

| Risk | Why it is open | Spike |
| --- | --- | --- |
| Effect 4 on Hermes | Effect's `Stream`, `Channel`, and `Bytes` call `TextDecoder`; the scheduler calls `setImmediate`; the RPC client reads a fetch response. None of this is documented for Hermes. | S2 |
| Workspace source in Metro | Packages export raw `.ts`, import with `.ts` extensions, and use `with { type: "json" }`. `packages/season` reaches `data/teams.json` outside its own folder. | S1 |
| Bun workspaces with Expo | The lockfile is Bun's; Expo's monorepo detection and native autolinking have to find hoisted modules. | S1 |
| Xcode | SDK 58 is built for iOS 27. This machine has Xcode 26.6. Local iOS builds may need Xcode 27; EAS builds do not depend on it. | S1 |
| Design lint on native props | The design plugin reads Tamagui props in `apps/web`. Native screens use the same props, but the plugin's file globs and the `render` rules are web-shaped. | X2 |
| Network graph frame time | 15,308 edges per frame is the one drawing that may not hold 60 fps. | S3 |
| The existing screens on native | They use `render` tags, table display, `clipPath`, `zoom`, hover handlers, `aria-*` props, `Image` with SVG URLs, and `Dialog`. Which of these native ignores, which it rejects, and which crash is unknown until the tree is mounted. | S5 |
| Platform files in Next | The web build has to resolve `Chart.tsx` and never `Chart.native.tsx`, in Turbopack, in `tamagui build`, and in the `node:test` runs. | X7 |

## Tiers

Pass both to the Agent tool, as in the teammate graph plan.

| Tier | Use for |
| --- | --- |
| **Haiku · medium** | Moving a file and its test with imports updated; a native seam that S5 already specified |
| **Sonnet · low** | Scaffolding that follows the Expo, Tamagui, or house example line for line |
| **Sonnet · medium** | Normal implementation with tests: scene functions, sources, screens with gestures |
| **Sonnet · high** | Work where a subtly wrong result passes a casual check: the Tamagui config factory both apps read, the lint plugin move, the graph layouts, the API compatibility test |
| **Opus · high** | The five spikes, because their output is a judgment, and second review of the Sonnet · high PRs |

## Task cards

### Phase 0 · Spikes (throwaway branch, results into §Spike results)

| ID | Title | Tier | Needs | Done when |
| --- | --- | --- | --- | --- |
| S1 | Expo 58 app boots in this workspace | Opus · high | — | A blank Expo Router app in `apps/mobile` runs in the iOS simulator and an Android emulator from a development build, renders one `Copy` and one team banner theme from the real Tamagui config, and imports `teams` from `@nhl-reddit-stats/season`. The report lists every Metro, Babel, or autolinking setting it needed and the Xcode version it built with. If Ben provides an Expo account, it also runs `eas build` for both platforms and publishes one EAS Update. |
| S2 | Effect RPC on Hermes | Opus · high | S1, S4 | The spike app calls `GetTeamData` through `SeasonSource` against a local `bun run data:serve` and decodes it, and runs `teamMachine` to `ready`, in the S1 app and the S4 app. The report names each missing global and the polyfill or `expo/fetch` swap that fixed it. |
| S3 | Skia draws our charts | Opus · high | S1, S4 | The season chart drawn from `chartGeometry` with Roboto Condensed labels matches the web chart by eye on both platforms; a pan gesture highlights a game without a React render; the Jágr network (519 nodes, 15,308 edges) reports its frame time while panning on one mid-range Android device or emulator. Run in both spike apps; under One, with the default Rolldown bundler and again in Metro mode. |
| S4 | One 2.24 app boots in this workspace, and deploys through EAS | Opus · high | — | The S1 app rebuilt on One in a sibling folder: same Tamagui config, same `teams` import, running in the iOS simulator and an Android emulator. With an Expo account: `eas build` for both platforms, then one over-the-air update received on a device through EAS Update (Metro mode) and one through `One.Updates`. The report fills §Choosing the framework and lists every workaround. |
| S5 | Mount the existing screens on native | Opus · high | S1, S4, S2 | `TeamSelector` and `TeamPoster` are imported unchanged into both spike apps with the charts stubbed. The report is a table: every prop, element, and API that warned, was ignored, rendered wrong, or crashed, per file, with the smallest seam that fixes it. It also covers one lab entry (`teammates.tsx`) and a tablet-width window. Phase 3 and 4 cards are resized from it. |

### Phase 1 · Shared packages (web and packages only, no behavior change)

| ID | Title | Tier | Needs | Done when |
| --- | --- | --- | --- | --- |
| X1 | `packages/design`: contract, themes, config factory | Sonnet · high | — | `apps/web/tamagui.config.ts` is a call to the factory with the web fonts and the CSS animation driver. Web typecheck, lint, `check:tamagui`, and build pass with no diff in `tamagui.generated.css`. |
| X2 | Move the design, patterns, and XState lint plugins to root `lint` (PR on `main`) | Sonnet · high | — | `bun run lint` and `bun run test:lint-tools` pass; the fixture runners prove each rule from the new path; Turbo inputs name the new files; the rules cover `packages/design` and `packages/app`. |
| X3 | `packages/app`: season logic | Haiku · medium | — | `stats.ts`, `team-season.ts`, `game-inspection.ts`, both machines, and `season-source.ts` live in the package with their tests; `rpcSeasonSourceLayer` still takes the URL; `apps/web` imports them; `test:teams` passes from the new home. |
| X4 | `packages/app`: explorer state | Haiku · medium | X3 | `history-atoms.ts`, `teammates.ts`, `path-graph.ts`, and `viz/specs` move with their tests. The URL atoms get a seam: the web reads `Atom.searchParam`, native reads route params. |
| X5 | Chart scenes for the two poster charts | Sonnet · medium | X3 | `seasonScene` and `playoffScene` return marks, ticks, and hit regions; `Charts.tsx` draws from them; the existing chart behavior tests pass and new tests pin the marks for one fixture team. |
| X6 | Primitives into `packages/design` | Haiku · medium | X1 | Every primitive in `components/team-poster/primitives.tsx` is exported from the package. The web files are unchanged in output. |
| X7 | Platform file resolution, proven on the web (PR on `main` if it touches build config) | Sonnet · high | X6 | One primitive has a `.native.tsx` twin that throws when imported. The Next build, `tamagui build`, typecheck, and `node:test` all pass without loading it. |
| X8 | Move the screens into `packages/app` | Sonnet · medium | X3, X6, X7 | `App.tsx`, `TeamViews.tsx`, `ThemePreference.tsx`, `components/team-poster`, `explorer`, and the lab entries live in the package. `apps/web/app` only mounts them. Web typecheck, lint, `check:tamagui`, tests, and build pass; the poster looks the same in both themes and in print preview. |

### Phase 2 · App shell

| ID | Title | Tier | Needs | Done when |
| --- | --- | --- | --- | --- |
| A1 | Scaffold `apps/mobile` | Sonnet · low | S1, S4, X2 | The winning spike's settings are committed: the app config, bundler config, `tsconfig`, `oxlint.config.ts`, `typecheck`, `lint`, and `lint:core` scripts, Turbo inputs, the AGENTS.md table row and verify commands. `bun run typecheck` and `bun run lint` pass. |
| A2 | Providers: Tamagui, theme preference, fonts, safe area, gestures | Sonnet · medium | A1, X1, X8 | `AppTheme` has a native seam for storage and the system scheme; the choice survives a restart; both fonts render. |
| A3 | Season source with an origin and a stored snapshot | Sonnet · medium | A1, X3, S2 | With the network off, a second launch shows the last snapshot and its date; a failed first launch shows the retry state. Tested with a fake store and a fake protocol layer. |
| A4 | Routes | Sonnet · medium | A2, A3 | `/`, `/team/[abbrev]`, `/game/[gameId]`, and `/explore/*` exist and mount the shared screens; `useTeamNavigation` has a native seam that takes the route param in place of `window.history`. |
| A5 | CI job and the first Maestro flow (PR on `main` for the workflow) | Sonnet · low | A4 | Pull requests that touch `apps/mobile` run its typecheck, lint, and tests. `maestro test` opens the app and picks a team. |

### Phase 3 · Team screen

Each card adds the native seam to a screen that already exists. **Done** always includes: the web typecheck, lint, tests, and build still pass, and the web page is unchanged. S5 may split or merge these.

| ID | Title | Tier | Needs | Done when |
| --- | --- | --- | --- | --- |
| P1 | Header: banner, logo, record, summary line | Sonnet · medium | A4, X8, S5 | The banner polygon, the logo, and `AnimatedRecord` render natively for three teams in both themes. |
| P2 | `Chart.native.tsx`: the season chart in Skia | Sonnet · medium | A4, X5, X8, S3 | Draws `seasonScene`; a pan highlights a game through the same `onPointGame` and `onHoldGame` props; VoiceOver steps game by game; team changes morph in 220 ms and respect reduced motion. |
| P3 | The playoff cushion chart | Sonnet · medium | P2 | Draws `playoffScene` through the same file. |
| P4 | Schedule | Haiku · medium | A4, X8, S5 | Every game row renders natively; rows open the box score. |
| P5 | Table primitives: division table and playoff picture | Sonnet · medium | A4, X8, S5 | `TableCell` and `ColumnHeading` have native files; both tables show the same numbers as the web for three teams. |
| P6 | Notes and insight sources | Haiku · medium | A4, X8, S5 | Notes render; a source opens. |
| P7 | Box score | Sonnet · medium | A4, X8, S5 | `GameBoxscoreDialog` works natively as S5 decided (Tamagui `Dialog` or a form-sheet route) with the loading, not-archived, and failed states. |
| P8 | Picker and theme controls | Haiku · medium | A4, X8, S5 | `TeamSelector` and `ThemeControls` render natively; hover preview is web-only; a tap navigates. |

### Phase 4 · Explorer and graphs

The lab entries are development-only on the web. On native they are real screens, and the web keeps them in the lab. The sandbox entry stays out (M14), and so does the renderer benchmark.

| ID | Title | Tier | Needs | Done when |
| --- | --- | --- | --- | --- |
| E1 | Player search and picker | Sonnet · medium | A4, X4, X8, S5 | `PlayerPicker` and the search entry render natively; route params feed the filter atoms. |
| E2 | Teammates | Haiku · medium | E1 | The teammates entry renders natively from one `GetTeammates` call. |
| E3 | `G6Graph.native.tsx`: dagre layout, Skia edges, player cards | Sonnet · high | E1, S3 | Takes the props `G6Graph` takes. The McDavid to Crosby chains draw left to right; tapping an edge calls `onEdgeHover` and `highlightedEdges` highlights its paths. |
| E4 | Games by season: stacked facet bars | Sonnet · medium | E1 | A scene function reads the rows `gamesBySeason` already builds; the McDavid and Draisaitl fixture matches the G2 chart's totals. |
| E5 | Finals grid | Haiku · medium | E1 | A scene function reads the cells `finalsGrid` already builds; ten cells to a row. |
| E6 | Network graph with pinch and pan | Sonnet · high | E3, S3 | `G6Graph.native.tsx` with `layout="force"` draws Jágr's network. If S3's frame time rules that out, the card is rewritten to a filtered network and Ben is told. |

### Phase 5 · Release

| ID | Title | Tier | Needs | Done when |
| --- | --- | --- | --- | --- |
| R1 | Icons, splash, bundle IDs, EAS build profiles | Sonnet · low | P7 | `eas build` produces an internal iOS and Android build. Needs Ben's Apple team and bundle ID. |
| R2 | EAS Update channel and the API compatibility test | Sonnet · high | R1 | A pinned fixture of each RPC response from the released build decodes against `main`'s schemas in `apps/api` tests. |
| R3 | Universal links | Sonnet · medium | R1 | The web app serves the association files; `/team/NJD` opens the app on a device that has it. Needs the production domain. |

### Phase 6 · Web onto One (if S4 wins)

Not carded until the framework is chosen. By then the screens are already shared (X8), so this phase is routing and hosting only. What has to move off Next, from this checkout:

| Next today | On One |
| --- | --- |
| `app/[[...slug]]/page.tsx` and `app/viz-lab` | File-system routes shared with native; the lab stays a development-only route |
| `app/api/rpc`, `history`, `games`, `poster`, `teams` route handlers that load `@nhl-reddit-stats/api` | One API routes calling the same handlers; the SQLite file and `apps/api/dist` have to reach the Vercel function without Next's file tracing |
| `generateMetadata` and `app/og/[image]` with `@resvg/resvg-js` | One's head and Open Graph support; resvg stays a server-only native dependency |
| The CSP headers for `/viz-frame` in `next.config.js` | Response headers from One middleware or `vercel.json` |
| `content-collections` and the plan viewer | A Vite plugin or a build script |
| `tamagui build --target web` wrapping `next build` | `tamaguiPlugin` in `vite.config.ts` |
| `vercel.json` with `framework: "nextjs"` and per-function settings | `framework: null` with One's Build Output API target |
| The print poster layout | Unchanged: it is media queries inside the shared screens |

## Open questions

| # | Question | Recommended |
| --- | --- | --- |
| Q1 | Expo Router beside Next, or One? | **Settled Nov 21: spike both (S1, S4).** Ben would like One for web and native eventually if EAS deployment is easy. |
| Q2 | What is in version 1? | **Settled Nov 21: everything.** The production surface, the explorer, and the graphs, including the network graph if S3 allows it. The sandbox frame (M14) is the one thing left out; say so if that should change. |
| Q3 | Which platforms, and how far does version 1 go? | **Settled Nov 21:** iOS and Android, to TestFlight and the Play internal track. |
| Q4 | How much do web and native share? | **Settled Nov 21:** the screens and logic we already have, mounted as routes (M6). |
| Q5 | What is the production API origin, the bundle ID, and the Apple team? Is there an Expo account for the EAS parts of S1 and S4? | The account is needed for the spikes; the rest by A3, R1, and R3 only. |
| Q6 | Any need for Expo Go or Android devices without Vulkan 1.1? | No, so Skia v3. |

## Spike results

Empty until Phase 0 runs.

## Ledger

| ID | Title | Tier | Needs | Branch | PR | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Expo 58 app boots in this workspace | Opus · high | — | — | — | not started |
| S2 | Effect RPC on Hermes | Opus · high | S1, S4 | — | — | not started |
| S3 | Skia draws our charts | Opus · high | S1, S4 | — | — | not started |
| S4 | One 2.24 app boots and deploys through EAS | Opus · high | — | — | — | not started |
| S5 | Mount the existing screens on native | Opus · high | S1, S4, S2 | — | — | not started |
