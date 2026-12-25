import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  TOOLS,
  normalizeActorInput,
  filterViralVideos,
  aggregateSoundsAndHashtags,
  compareCountryTrends,
  handleRpcMessage,
} from "../src/server.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "examples", "live-sample-videos.json"), "utf8")
);

test("normalizeActorInput validates countries, categories, and limits", () => {
  const { payload, maxTotalChargeUsd } = normalizeActorInput({
    countries: ["us", "gb"],
    categories: ["Comedy", "Food"],
    maxVideosPerFeed: 50,
    maxTotalChargeUsd: 1.5,
  });
  assert.deepEqual(payload, {
    countries: ["US", "GB"],
    categories: ["Comedy", "Food"],
    maxVideosPerFeed: 50,
  });
  assert.equal(maxTotalChargeUsd, 1.5);

  assert.throws(() => normalizeActorInput({ countries: ["USA"] }), /Invalid two-letter country code/);
  assert.throws(() => normalizeActorInput({ categories: ["NotACategory"] }), /Unknown Explore category/);
  assert.throws(() => normalizeActorInput({ maxVideosPerFeed: 2001 }), /maxVideosPerFeed/);
  assert.throws(() => normalizeActorInput({ countries: ["US"] }, { minCountries: 2 }), /at least 2/);
});

test("filterViralVideos filters and ranks live sample rows", () => {
  const res = filterViralVideos(SAMPLE, {
    minPlayCount: 9000000,
    minEngagementRate: 0.1,
    excludeAds: true,
    hashtag: "#movie",
  });
  assert.equal(res.totalScanned, 5);
  assert.equal(res.matchedVideos, 1);
  assert.equal(res.videos[0].video_id, "7705901887534419220");
  assert.equal(res.videos[0].author_username, "tillyoddyblack");
});

test("aggregateSoundsAndHashtags aggregates live sample sounds and hashtags", () => {
  const agg = aggregateSoundsAndHashtags(SAMPLE, { topN: 5 });
  assert.equal(agg.totalVideos, 5);
  assert.equal(agg.topSounds.length, 5);
  assert.ok(agg.topHashtags.some((h) => h.hashtag === "movie"));
  assert.ok(agg.topCreators.some((c) => c.author_username === "artthuroficial_"));
});

test("compareCountryTrends computes cross-country overlaps", () => {
  const synthetic = [
    ...SAMPLE.slice(0, 2),
    { ...SAMPLE[4], country: "GB", video_id: "9999999999999999991" },
    SAMPLE[4],
  ];
  const cmp = compareCountryTrends(synthetic);
  assert.equal(cmp.countryCount, 2);
  assert.ok(cmp.countries.US);
  assert.ok(cmp.countries.GB);
  assert.ok(cmp.crossCountryHashtags.some((h) => h.hashtag === "movie"));
});

test("handleRpcMessage supports initialize, tools/list, and tools/call", async () => {
  const init = await handleRpcMessage({ jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.equal(init.result.serverInfo.name, "tiktok-trending-videos-scraper-mcp");

  const list = await handleRpcMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(list.result.tools.length, TOOLS.length);
  assert.equal(list.result.tools[0].annotations.readOnlyHint, true);

  const call = await handleRpcMessage(
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "find_viral_tiktok_videos",
        arguments: { countries: ["US"], categories: ["Comedy"], minPlayCount: 15000000, minEngagementRate: 0.15 },
      },
    },
    { callApifyActor: async () => SAMPLE }
  );
  assert.equal(call.result.isError, undefined);
  assert.equal(call.result.structuredContent.matchedVideos, 1);
  assert.equal(call.result.structuredContent.videos[0].video_id, "7700184544930008327");
});
