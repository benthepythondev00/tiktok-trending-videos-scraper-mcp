#!/usr/bin/env node
/**
 * Zero-dependency MIT-licensed MCP stdio server for:
 * TikTok Trending Videos Scraper - Explore by Country, No Login on Apify.
 *
 * Actor URL: https://apify.com/benthepythondev/tiktok-trending-videos-scraper
 * Hosted MCP: https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper
 * Endpoint: POST https://api.apify.com/v2/acts/benthepythondev~tiktok-trending-videos-scraper/run-sync-get-dataset-items
 */

import readline from "node:readline";
import { fileURLToPath } from "node:url";

export const SERVER_NAME = "tiktok-trending-videos-scraper-mcp";
export const SERVER_VERSION = "1.0.0";
export const PROTOCOL_VERSION = "2025-06-18";
export const ACTOR_SLUG = "benthepythondev~tiktok-trending-videos-scraper";
export const ACTOR_URL = "https://apify.com/benthepythondev/tiktok-trending-videos-scraper";
export const HOSTED_MCP_URL = "https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper";
export const APIFY_SYNC_URL = `https://api.apify.com/v2/acts/${ACTOR_SLUG}/run-sync-get-dataset-items`;

export const MAX_COUNTRIES = 20;
export const MAX_CATEGORIES = 21;
export const MAX_VIDEOS_PER_FEED = 2000;
export const CATEGORIES = [
  "All",
  "Singing & Dancing",
  "Comedy",
  "Sports",
  "Anime & Comics",
  "Relationship",
  "Shows",
  "Lipsync",
  "Daily Life",
  "Beauty Care",
  "Games",
  "Society",
  "Outfit",
  "Cars",
  "Food",
  "Animals",
  "Family",
  "Drama",
  "Fitness & Health",
  "Education",
  "Technology",
];

const COUNTRY_CODE_RE = /^[A-Z]{2}$/;

const TOOL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

const SHARED_FEED_PROPERTIES = {
  countries: {
    type: "array",
    items: { type: "string" },
    minItems: 1,
    maxItems: MAX_COUNTRIES,
    default: ["US"],
    description:
      "Two-letter ISO country codes (e.g. US, GB, DE, JP, BR). Each country Explore feed is fetched through an address in that country. Default ['US'].",
  },
  categories: {
    type: "array",
    items: { type: "string", enum: CATEGORIES },
    minItems: 1,
    maxItems: MAX_CATEGORIES,
    default: ["All"],
    description:
      "TikTok Explore categories to fetch for each country (21 options, default ['All']).",
  },
  maxVideosPerFeed: {
    type: "integer",
    minimum: 1,
    maximum: MAX_VIDEOS_PER_FEED,
    default: 30,
    description:
      "Number of distinct videos to collect per country and category feed (1 to 2000, default 30).",
  },
  maxTotalChargeUsd: {
    type: "number",
    minimum: 0.01,
    maximum: 100,
    description: "Optional Apify spend cap in USD for this run.",
  },
};

export const TOOLS = [
  {
    name: "get_tiktok_trending_videos",
    description:
      "Fetch live trending TikTok videos from the Explore feed of any country and category without TikTok login or cookies via benthepythondev/tiktok-trending-videos-scraper on Apify.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: SHARED_FEED_PROPERTIES,
      additionalProperties: false,
    },
  },
  {
    name: "find_viral_tiktok_videos",
    description:
      "Fetch TikTok Explore videos and filter/rank breakout viral hits by minimum play count, minimum engagement rate, ad exclusion, optional maximum creator followers, and hashtag.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        ...SHARED_FEED_PROPERTIES,
        minPlayCount: {
          type: "integer",
          minimum: 0,
          default: 1000000,
          description: "Minimum play_count (views) required (default 1000000).",
        },
        minEngagementRate: {
          type: "number",
          minimum: 0,
          maximum: 1,
          default: 0.05,
          description: "Minimum engagement_rate as a decimal (e.g. 0.08 for 8%, default 0.05).",
        },
        excludeAds: {
          type: "boolean",
          default: true,
          description: "Exclude promoted ad videos where is_ad is true (default true).",
        },
        maxAuthorFollowers: {
          type: "integer",
          minimum: 1,
          description: "Optional upper bound on author_followers to find breakout mid-sized creators.",
        },
        hashtag: {
          type: "string",
          description: "Optional case-insensitive hashtag filter (with or without leading #).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "discover_trending_sounds_and_hashtags",
    description:
      "Aggregate recurring sounds, hashtags, and creators across fetched TikTok Explore feeds with video counts and combined play counts.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        ...SHARED_FEED_PROPERTIES,
        topN: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 10,
          description: "Maximum items to return per leaderboard (sounds, hashtags, creators). Default 10.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "compare_country_tiktok_trends",
    description:
      "Compare TikTok Explore trends across 2 or more countries: per-country median/max views, median engagement rate, top hashtags, top sounds, and cross-country overlapping sounds and hashtags.",
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      type: "object",
      required: ["countries"],
      properties: {
        ...SHARED_FEED_PROPERTIES,
        countries: {
          ...SHARED_FEED_PROPERTIES.countries,
          minItems: 2,
          description: "At least 2 two-letter ISO country codes to compare (e.g. ['US', 'GB', 'JP']).",
        },
      },
      additionalProperties: false,
    },
  },
];

function isInt(value) {
  return typeof value === "number" && Number.isInteger(value);
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10000) / 10000;
}

export function normalizeActorInput(args = {}, { minCountries = 1 } = {}) {
  const payload = {};

  const rawCountries = args.countries === undefined ? ["US"] : args.countries;
  if (!Array.isArray(rawCountries) || rawCountries.length < minCountries) {
    throw new Error(`countries must be an array with at least ${minCountries} two-letter country code(s)`);
  }
  if (rawCountries.length > MAX_COUNTRIES) {
    throw new Error(`countries supports at most ${MAX_COUNTRIES} codes per call`);
  }
  const cleanedCountries = [];
  for (const item of rawCountries) {
    if (typeof item !== "string") {
      throw new Error("Every countries entry must be a two-letter ISO country code string");
    }
    const code = item.trim().toUpperCase();
    if (!COUNTRY_CODE_RE.test(code)) {
      throw new Error(`Invalid two-letter country code: ${item}`);
    }
    if (!cleanedCountries.includes(code)) {
      cleanedCountries.push(code);
    }
  }
  if (cleanedCountries.length < minCountries) {
    throw new Error(`countries must contain at least ${minCountries} distinct country code(s)`);
  }
  payload.countries = cleanedCountries;

  const rawCategories = args.categories === undefined ? ["All"] : args.categories;
  if (!Array.isArray(rawCategories) || rawCategories.length === 0) {
    throw new Error("categories must be a non-empty array of Explore category names");
  }
  if (rawCategories.length > MAX_CATEGORIES) {
    throw new Error(`categories supports at most ${MAX_CATEGORIES} entries per call`);
  }
  const cleanedCategories = [];
  for (const cat of rawCategories) {
    if (typeof cat !== "string" || !CATEGORIES.includes(cat)) {
      throw new Error(`Unknown Explore category: ${cat}. Valid options: ${CATEGORIES.join(", ")}`);
    }
    if (!cleanedCategories.includes(cat)) {
      cleanedCategories.push(cat);
    }
  }
  payload.categories = cleanedCategories;

  if (args.maxVideosPerFeed !== undefined) {
    if (!isInt(args.maxVideosPerFeed) || args.maxVideosPerFeed < 1 || args.maxVideosPerFeed > MAX_VIDEOS_PER_FEED) {
      throw new Error(`maxVideosPerFeed must be an integer between 1 and ${MAX_VIDEOS_PER_FEED}`);
    }
    payload.maxVideosPerFeed = args.maxVideosPerFeed;
  } else {
    payload.maxVideosPerFeed = 30;
  }

  let maxTotalChargeUsd = null;
  if (args.maxTotalChargeUsd !== undefined) {
    if (typeof args.maxTotalChargeUsd !== "number" || args.maxTotalChargeUsd < 0.01 || args.maxTotalChargeUsd > 100) {
      throw new Error("maxTotalChargeUsd must be a number between 0.01 and 100");
    }
    maxTotalChargeUsd = args.maxTotalChargeUsd;
  }

  return { payload, maxTotalChargeUsd };
}

export function filterViralVideos(rows, opts = {}) {
  const minPlayCount = typeof opts.minPlayCount === "number" ? opts.minPlayCount : 1000000;
  const minEngagementRate = typeof opts.minEngagementRate === "number" ? opts.minEngagementRate : 0.05;
  const excludeAds = opts.excludeAds === undefined ? true : Boolean(opts.excludeAds);
  const maxAuthorFollowers = typeof opts.maxAuthorFollowers === "number" ? opts.maxAuthorFollowers : null;
  const targetHashtag =
    typeof opts.hashtag === "string" && opts.hashtag.trim()
      ? opts.hashtag.trim().replace(/^#/, "").toLowerCase()
      : null;

  const videos = (Array.isArray(rows) ? rows : []).filter((r) => r && r.video_id);
  const matched = videos.filter((row) => {
    if (excludeAds && row.is_ad === true) return false;
    const plays = typeof row.play_count === "number" ? row.play_count : 0;
    if (plays < minPlayCount) return false;
    const er = typeof row.engagement_rate === "number" ? row.engagement_rate : 0;
    if (er < minEngagementRate) return false;
    if (maxAuthorFollowers !== null && typeof row.author_followers === "number" && row.author_followers > maxAuthorFollowers) {
      return false;
    }
    if (targetHashtag) {
      const tags = Array.isArray(row.hashtags) ? row.hashtags.map((t) => String(t).toLowerCase()) : [];
      if (!tags.includes(targetHashtag)) return false;
    }
    return true;
  });

  matched.sort((a, b) => {
    const erDiff = Number(b.engagement_rate || 0) - Number(a.engagement_rate || 0);
    if (erDiff !== 0) return erDiff;
    return Number(b.play_count || 0) - Number(a.play_count || 0);
  });

  return {
    actorUrl: ACTOR_URL,
    totalScanned: videos.length,
    matchedVideos: matched.length,
    filters: {
      minPlayCount,
      minEngagementRate,
      excludeAds,
      maxAuthorFollowers,
      hashtag: targetHashtag,
    },
    videos: matched.map((row) => ({
      country: row.country || "",
      category: row.category || "",
      rank: row.rank ?? null,
      video_id: row.video_id,
      url: row.url || "",
      description: row.description || "",
      play_count: row.play_count ?? 0,
      like_count: row.like_count ?? 0,
      comment_count: row.comment_count ?? 0,
      share_count: row.share_count ?? 0,
      save_count: row.save_count ?? 0,
      engagement_rate: row.engagement_rate ?? 0,
      hashtags: Array.isArray(row.hashtags) ? row.hashtags : [],
      author_username: row.author_username || "",
      author_followers: row.author_followers ?? null,
      music_title: row.music_title || "",
      music_author: row.music_author || "",
      music_url: row.music_url || "",
      created_at: row.created_at || null,
    })),
  };
}

export function aggregateSoundsAndHashtags(rows, { topN = 10 } = {}) {
  const videos = (Array.isArray(rows) ? rows : []).filter((r) => r && r.video_id);
  const soundMap = new Map();
  const hashtagMap = new Map();
  const creatorMap = new Map();

  for (const row of videos) {
    const plays = typeof row.play_count === "number" ? row.play_count : 0;

    if (row.music_id) {
      const existing = soundMap.get(row.music_id) || {
        music_id: row.music_id,
        music_title: row.music_title || "",
        music_author: row.music_author || "",
        music_original: Boolean(row.music_original),
        music_url: row.music_url || "",
        video_count: 0,
        total_plays: 0,
      };
      existing.video_count += 1;
      existing.total_plays += plays;
      soundMap.set(row.music_id, existing);
    }

    if (Array.isArray(row.hashtags)) {
      const seenInVideo = new Set();
      for (const rawTag of row.hashtags) {
        const tag = String(rawTag || "").trim().toLowerCase();
        if (!tag || seenInVideo.has(tag)) continue;
        seenInVideo.add(tag);
        const existing = hashtagMap.get(tag) || { hashtag: tag, video_count: 0, total_plays: 0 };
        existing.video_count += 1;
        existing.total_plays += plays;
        hashtagMap.set(tag, existing);
      }
    }

    if (row.author_username) {
      const existing = creatorMap.get(row.author_username) || {
        author_username: row.author_username,
        author_nickname: row.author_nickname || "",
        author_followers: row.author_followers ?? null,
        author_verified: Boolean(row.author_verified),
        video_count: 0,
        total_plays: 0,
      };
      existing.video_count += 1;
      existing.total_plays += plays;
      creatorMap.set(row.author_username, existing);
    }
  }

  const byCountThenPlays = (a, b) => b.video_count - a.video_count || b.total_plays - a.total_plays;

  return {
    actorUrl: ACTOR_URL,
    totalVideos: videos.length,
    topSounds: [...soundMap.values()].sort(byCountThenPlays).slice(0, topN),
    topHashtags: [...hashtagMap.values()].sort(byCountThenPlays).slice(0, topN),
    topCreators: [...creatorMap.values()].sort(byCountThenPlays).slice(0, topN),
  };
}

export function compareCountryTrends(rows) {
  const videos = (Array.isArray(rows) ? rows : []).filter((r) => r && r.video_id);
  const byCountry = new Map();
  const soundCountries = new Map();
  const hashtagCountries = new Map();

  for (const row of videos) {
    const country = String(row.country || "UNKNOWN").toUpperCase();
    if (!byCountry.has(country)) byCountry.set(country, []);
    byCountry.get(country).push(row);

    if (row.music_id) {
      if (!soundCountries.has(row.music_id)) {
        soundCountries.set(row.music_id, {
          music_id: row.music_id,
          music_title: row.music_title || "",
          music_url: row.music_url || "",
          countries: new Set(),
        });
      }
      soundCountries.get(row.music_id).countries.add(country);
    }

    if (Array.isArray(row.hashtags)) {
      for (const rawTag of row.hashtags) {
        const tag = String(rawTag || "").trim().toLowerCase();
        if (!tag) continue;
        if (!hashtagCountries.has(tag)) hashtagCountries.set(tag, new Set());
        hashtagCountries.get(tag).add(country);
      }
    }
  }

  const countries = {};
  for (const [country, list] of [...byCountry.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const plays = list.map((r) => r.play_count).filter((v) => typeof v === "number");
    const ers = list.map((r) => r.engagement_rate).filter((v) => typeof v === "number");
    const agg = aggregateSoundsAndHashtags(list, { topN: 5 });
    countries[country] = {
      videoCount: list.length,
      medianPlayCount: median(plays),
      maxPlayCount: plays.length ? Math.max(...plays) : null,
      medianEngagementRate: median(ers),
      topHashtags: agg.topHashtags,
      topSounds: agg.topSounds,
    };
  }

  const crossCountrySounds = [...soundCountries.values()]
    .filter((entry) => entry.countries.size >= 2)
    .map((entry) => ({
      music_id: entry.music_id,
      music_title: entry.music_title,
      music_url: entry.music_url,
      countries: [...entry.countries].sort(),
    }));

  const crossCountryHashtags = [...hashtagCountries.entries()]
    .filter(([, cset]) => cset.size >= 2)
    .map(([hashtag, cset]) => ({ hashtag, countries: [...cset].sort() }))
    .sort((a, b) => b.countries.length - a.countries.length || a.hashtag.localeCompare(b.hashtag));

  return {
    actorUrl: ACTOR_URL,
    totalVideos: videos.length,
    countryCount: byCountry.size,
    countries,
    crossCountrySounds,
    crossCountryHashtags,
  };
}

export async function callApifyActor(payload, { maxTotalChargeUsd = null, token = null, fetchImpl = fetch } = {}) {
  const apiToken = (token || process.env.APIFY_TOKEN || "").trim();
  if (!apiToken) {
    throw new Error(
      "Missing APIFY_TOKEN environment variable. Create one at https://console.apify.com/settings/integrations"
    );
  }
  const params = new URLSearchParams({ clean: "true", format: "json" });
  if (maxTotalChargeUsd !== null) {
    params.set("maxTotalChargeUsd", String(maxTotalChargeUsd));
  }
  const url = `${APIFY_SYNC_URL}?${params.toString()}`;
  const resp = await fetchImpl(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
      "User-Agent": `${SERVER_NAME}/${SERVER_VERSION}`,
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`Apify API error HTTP ${resp.status}: ${body.slice(0, 400)}`);
  }
  const items = await resp.json();
  return Array.isArray(items) ? items : [];
}

export async function handleToolCall(toolName, toolArgs = {}, deps = {}) {
  const caller = deps.callApifyActor || callApifyActor;

  if (toolName === "get_tiktok_trending_videos") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(toolArgs);
    const items = await caller(payload, { maxTotalChargeUsd });
    return {
      actorUrl: ACTOR_URL,
      feedCount: payload.countries.length * payload.categories.length,
      totalVideos: items.length,
      videos: items,
    };
  }

  if (toolName === "find_viral_tiktok_videos") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(toolArgs);
    const items = await caller(payload, { maxTotalChargeUsd });
    return filterViralVideos(items, {
      minPlayCount: toolArgs.minPlayCount,
      minEngagementRate: toolArgs.minEngagementRate,
      excludeAds: toolArgs.excludeAds,
      maxAuthorFollowers: toolArgs.maxAuthorFollowers,
      hashtag: toolArgs.hashtag,
    });
  }

  if (toolName === "discover_trending_sounds_and_hashtags") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(toolArgs);
    const topN = isInt(toolArgs.topN) && toolArgs.topN >= 1 && toolArgs.topN <= 50 ? toolArgs.topN : 10;
    const items = await caller(payload, { maxTotalChargeUsd });
    return aggregateSoundsAndHashtags(items, { topN });
  }

  if (toolName === "compare_country_tiktok_trends") {
    const { payload, maxTotalChargeUsd } = normalizeActorInput(toolArgs, { minCountries: 2 });
    const items = await caller(payload, { maxTotalChargeUsd });
    return compareCountryTrends(items);
  }

  throw new Error(`Unknown tool: ${toolName}`);
}

export async function handleRpcMessage(message, deps = {}) {
  if (!message || typeof message !== "object") {
    return {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32600, message: "Invalid Request" },
    };
  }
  const { id, method, params } = message;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: {
          name: SERVER_NAME,
          version: SERVER_VERSION,
        },
      },
    };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: TOOLS },
    };
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    try {
      const output = await handleToolCall(toolName, toolArgs, deps);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(output, null, 2),
            },
          ],
          structuredContent: output,
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [
            {
              type: "text",
              text: String(err?.message || err),
            },
          ],
        },
      };
    }
  }

  if (id === undefined || id === null) return null;
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code: -32601,
      message: `Method not found: ${method}`,
    },
  };
}

function startStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        }) + "\n"
      );
      return;
    }
    const response = await handleRpcMessage(parsed);
    if (response) {
      process.stdout.write(JSON.stringify(response) + "\n");
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startStdioServer();
}
