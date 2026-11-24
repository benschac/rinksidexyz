import type { BenchData, LabEntry } from "@nhl-reddit-stats/viz";
import { Option, Schema } from "effect";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "tamagui";

import { useBenchMachine } from "../../../use-bench-machine.ts";
import {
  BenchSource,
  canRun,
  selectedData,
} from "../../bench/bench-machine.ts";
import { rendererLoaders } from "../../bench/renderer-loaders.ts";
import { G6Graph } from "../../G6Graph.tsx";
import { useVizTheme } from "../../theme.ts";

const renderers = rendererLoaders;

const toPrettyJson = Schema.encodeSync(
  Schema.fromJsonString(Schema.Unknown, { space: 2 })
);

const isSource = Schema.is(BenchSource);

function NetworkPreview({ data }: { readonly data: BenchData }) {
  const graph = useMemo(
    () => ({
      nodes: data.nodes.map((node) => ({
        id: String(node.playerId),
        data: { name: node.name },
      })),
      edges: data.links.map((link, index) => ({
        id: `link-${index}`,
        source: String(link.a),
        target: String(link.b),
      })),
    }),
    [data]
  );
  return <G6Graph data={graph} layout="force" height="drawer" />;
}

function BenchPage() {
  const theme = useVizTheme();
  const { snapshot, root, send } = useBenchMachine(renderers);

  if (renderers.length === 0)
    return <p>No renderers found in src/viz/bench/renderers.</p>;
  if (!snapshot) return null;

  const { renderer, source, loaded, note, results } = snapshot.context;
  const selected = selectedData(snapshot.context);
  // A run, or a read of a file, owns the controls until it ends.
  const running = snapshot.matches("running");

  return (
    <section>
      <p>
        {renderers.length} renderer{renderers.length === 1 ? "" : "s"} found:{" "}
        {renderers.map((item) => item.id).join(", ")}.
      </p>
      <label>
        Renderer{" "}
        <select
          value={renderer}
          disabled={running}
          onChange={(event) => {
            send({ type: "SelectRenderer", renderer: event.target.value });
          }}
        >
          {renderers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id}
            </option>
          ))}
        </select>
      </label>{" "}
      <label>
        Dataset{" "}
        <select
          value={source}
          disabled={running}
          onChange={(event) => {
            const chosen = event.target.value;
            if (isSource(chosen))
              send({ type: "SelectSource", source: chosen });
          }}
        >
          <option value="jagr">Jaromír Jágr and all NHL teammates</option>
          <option value="ego">ego sample</option>
          <option value="league">league sample</option>
          <option value="file" disabled={loaded === null}>
            loaded file
          </option>
        </select>
      </label>{" "}
      <label>
        Optional file{" "}
        <input
          type="file"
          accept="application/json"
          disabled={running}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) send({ type: "PickFile", file });
          }}
        />
      </label>{" "}
      <button
        type="button"
        disabled={!snapshot.matches("idle") || !canRun(snapshot.context)}
        onClick={() => {
          send({ type: "Run", theme });
        }}
      >
        Run (10 s)
      </button>
      <p>
        Dataset:{" "}
        {Option.match(selected, {
          onNone: () => "none loaded",
          onSome: (data) =>
            `${data.nodes.length} nodes, ${data.links.length} links`,
        })}
        .
      </p>
      {source === "jagr" ? (
        <p>
          Historical NHL snapshot: Jágr, every shared-game teammate, and their
          connections. Loaded with the page.
        </p>
      ) : null}
      <p role="status">{note}</p>
      {running ? (
        <p>
          The selected renderer lays out the graph, then measures 10 seconds of
          motion.
        </p>
      ) : (
        <p>
          Interactive canvas preview. Drag to pan and scroll to zoom. Run
          benchmarks the selected renderer.
        </p>
      )}
      <View ref={root} w="100%" h="drawer" bg="background">
        {!running && Option.isSome(selected) ? (
          <NetworkPreview data={selected.value} />
        ) : null}
      </View>
      <p>
        Settle time is the renderer&apos;s own settle signal: the time until its
        mount() resolved.
      </p>
      <table>
        <thead>
          <tr>
            <th>renderer</th>
            <th>nodes</th>
            <th>links</th>
            <th>settle (ms)</th>
            <th>frames</th>
            <th>median fps</th>
            <th>worst fps</th>
          </tr>
        </thead>
        <tbody>
          {results.map((result, index) => (
            <tr key={index}>
              <td>{result.renderer}</td>
              <td>{result.nodes}</td>
              <td>{result.links}</td>
              <td>{result.settleMs.toFixed(0)}</td>
              <td>{result.frames}</td>
              <td>{result.medianFps.toFixed(1)}</td>
              <td>{result.worstFps.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {results.length > 0 ? (
        <details>
          <summary>JSON</summary>
          <pre>{toPrettyJson(results)}</pre>
        </details>
      ) : null}
    </section>
  );
}

const entry: LabEntry<ReactNode> = {
  title: "Network bench: renderer speed",
  render: () => <BenchPage />,
};

export default entry;
