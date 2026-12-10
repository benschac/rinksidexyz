import "@tamagui/core/reset.css";
import "../src/tamagui.generated.css";
import { Effect } from "effect";
import type { LoaderProps } from "one";
import { Head, Slot, useLoader } from "one";
import { Fragment } from "react";

import type { PageHead } from "../social/page-head.ts";
import { rootData } from "../social/page-head.ts";
import { DevMode } from "../src/dev-mode";

const site = {
  title: "NHL — Season at a Glance",
  description:
    "Season-at-a-glance posters for all 32 NHL teams, with results, standings, schedules, and player leaders from NHL snapshots.",
};

// Runs on the server for every page request, so crawlers get each team's tags in the first response.
// _middleware.ts answers 404 for lab paths outside `one dev` before this runs.
export function loader({ path, request }: LoaderProps) {
  return Effect.runSync(rootData(path, request?.headers ?? new Headers()));
}

function TeamHead({ head }: { head: PageHead }) {
  const [image] = head.openGraph.images;
  return (
    <>
      <title>{head.title}</title>
      <meta name="description" content={head.description} />
      <link rel="canonical" href={head.alternates.canonical} />
      <meta property="og:type" content={head.openGraph.type} />
      <meta property="og:site_name" content={head.openGraph.siteName} />
      <meta property="og:title" content={head.openGraph.title} />
      <meta property="og:description" content={head.openGraph.description} />
      <meta property="og:url" content={head.openGraph.url} />
      {image ? (
        <>
          <meta property="og:image" content={image.url} />
          <meta property="og:image:type" content={image.type} />
          <meta property="og:image:width" content={String(image.width)} />
          <meta property="og:image:height" content={String(image.height)} />
          <meta property="og:image:alt" content={image.alt} />
        </>
      ) : null}
      <meta name="twitter:card" content={head.twitter.card} />
      <meta name="twitter:title" content={head.twitter.title} />
      <meta name="twitter:description" content={head.twitter.description} />
      {head.twitter.images.map((twitterImage) => (
        <Fragment key={twitterImage.url}>
          <meta name="twitter:image" content={twitterImage.url} />
          <meta name="twitter:image:alt" content={twitterImage.alt} />
        </Fragment>
      ))}
    </>
  );
}

export default function RootLayout() {
  const { head, dev } = useLoader(loader);
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      {/* Browser extensions such as Grammarly add body attributes before hydration. */}
      <body suppressHydrationWarning>
        <Head>
          {head ? (
            <TeamHead head={head} />
          ) : (
            <>
              <title>{site.title}</title>
              <meta name="description" content={site.description} />
            </>
          )}
        </Head>
        <DevMode value={dev}>
          <Slot />
        </DevMode>
      </body>
    </html>
  );
}
