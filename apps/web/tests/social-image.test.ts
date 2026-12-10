import assert from "node:assert/strict";
import { test } from "node:test";

import { NodeServices } from "@effect/platform-node";
import { teams } from "@nhl-reddit-stats/season";
import { Array, Effect, Order } from "effect";

import { socialImageSize } from "../social/card.ts";
import { teamCards } from "../social/og-image.ts";

const webRoot = new URL("..", import.meta.url).pathname;

test("one social card per team, each a PNG of the social image size", async () => {
  const cards = await Effect.runPromise(
    teamCards(webRoot).pipe(Effect.provide(NodeServices.layer))
  );
  assert.equal(cards.length, 32);
  assert.deepEqual(
    Array.sort(
      cards.map(({ file }) => file),
      Order.String
    ),
    Array.sort(
      teams.map(({ abbrev }) => `${abbrev}.png`),
      Order.String
    )
  );
  for (const { file, png } of cards) {
    const bytes = Buffer.from(png);
    assert.deepEqual(
      [...bytes.subarray(0, 8)],
      [137, 80, 78, 71, 13, 10, 26, 10]
    );
    assert.equal(bytes.readUInt32BE(16), socialImageSize.width, file);
    assert.equal(bytes.readUInt32BE(20), socialImageSize.height, file);
  }
});
