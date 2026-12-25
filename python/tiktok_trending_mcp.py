#!/usr/bin/env python3
"""Zero-dependency MIT-licensed Python MCP stdio server for:
TikTok Trending Videos Scraper - Explore by Country, No Login on Apify.

Actor URL: https://apify.com/benthepythondev/tiktok-trending-videos-scraper
Hosted MCP: https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper
"""
from __future__ import annotations

import json
import os
import re
import statistics
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable

SERVER_NAME = "tiktok-trending-videos-scraper-mcp"
SERVER_VERSION = "1.0.0"
PROTOCOL_VERSION = "2025-06-18"
ACTOR_SLUG = "benthepythondev~tiktok-trending-videos-scraper"
ACTOR_URL = "https://apify.com/benthepythondev/tiktok-trending-videos-scraper"
HOSTED_MCP_URL = "https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper"
APIFY_SYNC_URL = f"https://api.apify.com/v2/acts/{ACTOR_SLUG}/run-sync-get-dataset-items"

MAX_COUNTRIES = 20
MAX_CATEGORIES = 21
MAX_VIDEOS_PER_FEED = 2000
CATEGORIES = [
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
]
COUNTRY_CODE_RE = re.compile(r"^[A-Z]{2}$")

TOOL_ANNOTATIONS = {
    "readOnlyHint": True,
    "destructiveHint": False,
    "idempotentHint": True,
    "openWorldHint": True,
}

SHARED_FEED_PROPERTIES = {
    "countries": {
        "type": "array",
        "items": {"type": "string"},
        "minItems": 1,
        "maxItems": MAX_COUNTRIES,
        "default": ["US"],
        "description": "Two-letter ISO country codes (e.g. US, GB, DE, JP, BR). Default ['US'].",
    },
    "categories": {
        "type": "array",
        "items": {"type": "string", "enum": CATEGORIES},
        "minItems": 1,
        "maxItems": MAX_CATEGORIES,
        "default": ["All"],
        "description": "TikTok Explore categories to fetch for each country (21 options, default ['All']).",
    },
    "maxVideosPerFeed": {
        "type": "integer",
        "minimum": 1,
        "maximum": MAX_VIDEOS_PER_FEED,
        "default": 30,
        "description": "Number of distinct videos to collect per country and category feed (1 to 2000, default 30).",
    },
    "maxTotalChargeUsd": {
        "type": "number",
        "minimum": 0.01,
        "maximum": 100,
        "description": "Optional Apify spend cap in USD for this run.",
    },
}

TOOLS = [
    {
        "name": "get_tiktok_trending_videos",
        "description": (
            "Fetch live trending TikTok videos from the Explore feed of any country and category "
            "without TikTok login or cookies via benthepythondev/tiktok-trending-videos-scraper on Apify."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "properties": SHARED_FEED_PROPERTIES,
            "additionalProperties": False,
        },
    },
    {
        "name": "find_viral_tiktok_videos",
        "description": (
            "Fetch TikTok Explore videos and filter/rank breakout viral hits by minimum play count, "
            "minimum engagement rate, ad exclusion, optional maximum creator followers, and hashtag."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "properties": {
                **SHARED_FEED_PROPERTIES,
                "minPlayCount": {"type": "integer", "minimum": 0, "default": 1000000},
                "minEngagementRate": {"type": "number", "minimum": 0, "maximum": 1, "default": 0.05},
                "excludeAds": {"type": "boolean", "default": True},
                "maxAuthorFollowers": {"type": "integer", "minimum": 1},
                "hashtag": {"type": "string"},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "discover_trending_sounds_and_hashtags",
        "description": (
            "Aggregate recurring sounds, hashtags, and creators across fetched TikTok Explore feeds "
            "with video counts and combined play counts."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "properties": {
                **SHARED_FEED_PROPERTIES,
                "topN": {"type": "integer", "minimum": 1, "maximum": 50, "default": 10},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "compare_country_tiktok_trends",
        "description": (
            "Compare TikTok Explore trends across 2 or more countries: per-country median/max views, "
            "median engagement rate, top hashtags, top sounds, and cross-country overlapping sounds and hashtags."
        ),
        "annotations": TOOL_ANNOTATIONS,
        "inputSchema": {
            "type": "object",
            "required": ["countries"],
            "properties": {
                **SHARED_FEED_PROPERTIES,
                "countries": {**SHARED_FEED_PROPERTIES["countries"], "minItems": 2},
            },
            "additionalProperties": False,
        },
    },
]


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def normalize_actor_input(args: dict[str, Any] | None = None, *, min_countries: int = 1) -> tuple[dict[str, Any], float | None]:
    args = args or {}
    payload: dict[str, Any] = {}

    raw_countries = args.get("countries", ["US"])
    if not isinstance(raw_countries, list) or len(raw_countries) < min_countries:
        raise ValueError(f"countries must be an array with at least {min_countries} two-letter country code(s)")
    if len(raw_countries) > MAX_COUNTRIES:
        raise ValueError(f"countries supports at most {MAX_COUNTRIES} codes per call")
    cleaned_countries: list[str] = []
    for item in raw_countries:
        if not isinstance(item, str):
            raise ValueError("Every countries entry must be a two-letter ISO country code string")
        code = item.strip().upper()
        if not COUNTRY_CODE_RE.match(code):
            raise ValueError(f"Invalid two-letter country code: {item}")
        if code not in cleaned_countries:
            cleaned_countries.append(code)
    if len(cleaned_countries) < min_countries:
        raise ValueError(f"countries must contain at least {min_countries} distinct country code(s)")
    payload["countries"] = cleaned_countries

    raw_categories = args.get("categories", ["All"])
    if not isinstance(raw_categories, list) or not raw_categories:
        raise ValueError("categories must be a non-empty array of Explore category names")
    if len(raw_categories) > MAX_CATEGORIES:
        raise ValueError(f"categories supports at most {MAX_CATEGORIES} entries per call")
    cleaned_categories: list[str] = []
    for cat in raw_categories:
        if not isinstance(cat, str) or cat not in CATEGORIES:
            raise ValueError(f"Unknown Explore category: {cat}")
        if cat not in cleaned_categories:
            cleaned_categories.append(cat)
    payload["categories"] = cleaned_categories

    max_videos = args.get("maxVideosPerFeed", 30)
    if not _is_int(max_videos) or max_videos < 1 or max_videos > MAX_VIDEOS_PER_FEED:
        raise ValueError(f"maxVideosPerFeed must be an integer between 1 and {MAX_VIDEOS_PER_FEED}")
    payload["maxVideosPerFeed"] = max_videos

    max_charge = args.get("maxTotalChargeUsd")
    if max_charge is not None:
        if isinstance(max_charge, bool) or not isinstance(max_charge, (int, float)) or max_charge < 0.01 or max_charge > 100:
            raise ValueError("maxTotalChargeUsd must be a number between 0.01 and 100")
        max_charge = float(max_charge)

    return payload, max_charge


def filter_viral_videos(rows: list[dict[str, Any]], opts: dict[str, Any] | None = None) -> dict[str, Any]:
    opts = opts or {}
    min_play_count = opts.get("minPlayCount", 1000000)
    min_er = opts.get("minEngagementRate", 0.05)
    exclude_ads = opts.get("excludeAds", True)
    max_followers = opts.get("maxAuthorFollowers")
    raw_tag = opts.get("hashtag")
    target_tag = raw_tag.strip().lstrip("#").lower() if isinstance(raw_tag, str) and raw_tag.strip() else None

    videos = [r for r in (rows or []) if isinstance(r, dict) and r.get("video_id")]
    matched = []
    for row in videos:
        if exclude_ads and row.get("is_ad") is True:
            continue
        plays = row.get("play_count") if isinstance(row.get("play_count"), (int, float)) else 0
        if plays < min_play_count:
            continue
        er = row.get("engagement_rate") if isinstance(row.get("engagement_rate"), (int, float)) else 0
        if er < min_er:
            continue
        if max_followers is not None and isinstance(row.get("author_followers"), (int, float)) and row["author_followers"] > max_followers:
            continue
        if target_tag:
            tags = [str(t).lower() for t in (row.get("hashtags") or [])]
            if target_tag not in tags:
                continue
        matched.append(row)

    matched.sort(key=lambda r: (float(r.get("engagement_rate") or 0), float(r.get("play_count") or 0)), reverse=True)
    return {
        "actorUrl": ACTOR_URL,
        "totalScanned": len(videos),
        "matchedVideos": len(matched),
        "filters": {
            "minPlayCount": min_play_count,
            "minEngagementRate": min_er,
            "excludeAds": bool(exclude_ads),
            "maxAuthorFollowers": max_followers,
            "hashtag": target_tag,
        },
        "videos": [
            {
                "country": r.get("country") or "",
                "category": r.get("category") or "",
                "rank": r.get("rank"),
                "video_id": r["video_id"],
                "url": r.get("url") or "",
                "description": r.get("description") or "",
                "play_count": r.get("play_count", 0),
                "like_count": r.get("like_count", 0),
                "comment_count": r.get("comment_count", 0),
                "share_count": r.get("share_count", 0),
                "save_count": r.get("save_count", 0),
                "engagement_rate": r.get("engagement_rate", 0),
                "hashtags": r.get("hashtags") if isinstance(r.get("hashtags"), list) else [],
                "author_username": r.get("author_username") or "",
                "author_followers": r.get("author_followers"),
                "music_title": r.get("music_title") or "",
                "music_author": r.get("music_author") or "",
                "music_url": r.get("music_url") or "",
                "created_at": r.get("created_at"),
            }
            for r in matched
        ],
    }


def aggregate_sounds_and_hashtags(rows: list[dict[str, Any]], *, top_n: int = 10) -> dict[str, Any]:
    videos = [r for r in (rows or []) if isinstance(r, dict) and r.get("video_id")]
    sounds: dict[str, dict[str, Any]] = {}
    hashtags: dict[str, dict[str, Any]] = {}
    creators: dict[str, dict[str, Any]] = {}

    for row in videos:
        plays = int(row.get("play_count") or 0)
        mid = row.get("music_id")
        if mid:
            entry = sounds.setdefault(
                str(mid),
                {
                    "music_id": str(mid),
                    "music_title": row.get("music_title") or "",
                    "music_author": row.get("music_author") or "",
                    "music_original": bool(row.get("music_original")),
                    "music_url": row.get("music_url") or "",
                    "video_count": 0,
                    "total_plays": 0,
                },
            )
            entry["video_count"] += 1
            entry["total_plays"] += plays

        seen_tags: set[str] = set()
        for raw_tag in row.get("hashtags") or []:
            tag = str(raw_tag or "").strip().lower()
            if not tag or tag in seen_tags:
                continue
            seen_tags.add(tag)
            entry = hashtags.setdefault(tag, {"hashtag": tag, "video_count": 0, "total_plays": 0})
            entry["video_count"] += 1
            entry["total_plays"] += plays

        username = row.get("author_username")
        if username:
            entry = creators.setdefault(
                str(username),
                {
                    "author_username": str(username),
                    "author_nickname": row.get("author_nickname") or "",
                    "author_followers": row.get("author_followers"),
                    "author_verified": bool(row.get("author_verified")),
                    "video_count": 0,
                    "total_plays": 0,
                },
            )
            entry["video_count"] += 1
            entry["total_plays"] += plays

    key_fn = lambda e: (e["video_count"], e["total_plays"])
    return {
        "actorUrl": ACTOR_URL,
        "totalVideos": len(videos),
        "topSounds": sorted(sounds.values(), key=key_fn, reverse=True)[:top_n],
        "topHashtags": sorted(hashtags.values(), key=key_fn, reverse=True)[:top_n],
        "topCreators": sorted(creators.values(), key=key_fn, reverse=True)[:top_n],
    }


def compare_country_trends(rows: list[dict[str, Any]]) -> dict[str, Any]:
    videos = [r for r in (rows or []) if isinstance(r, dict) and r.get("video_id")]
    by_country: dict[str, list[dict[str, Any]]] = {}
    sound_countries: dict[str, dict[str, Any]] = {}
    hashtag_countries: dict[str, set[str]] = {}

    for row in videos:
        country = str(row.get("country") or "UNKNOWN").upper()
        by_country.setdefault(country, []).append(row)
        mid = row.get("music_id")
        if mid:
            sc = sound_countries.setdefault(
                str(mid),
                {
                    "music_id": str(mid),
                    "music_title": row.get("music_title") or "",
                    "music_url": row.get("music_url") or "",
                    "countries": set(),
                },
            )
            sc["countries"].add(country)
        for raw_tag in row.get("hashtags") or []:
            tag = str(raw_tag or "").strip().lower()
            if tag:
                hashtag_countries.setdefault(tag, set()).add(country)

    countries_out: dict[str, Any] = {}
    for country in sorted(by_country):
        lst = by_country[country]
        plays = [r["play_count"] for r in lst if isinstance(r.get("play_count"), (int, float))]
        ers = [r["engagement_rate"] for r in lst if isinstance(r.get("engagement_rate"), (int, float))]
        agg = aggregate_sounds_and_hashtags(lst, top_n=5)
        countries_out[country] = {
            "videoCount": len(lst),
            "medianPlayCount": round(statistics.median(plays), 4) if plays else None,
            "maxPlayCount": max(plays) if plays else None,
            "medianEngagementRate": round(statistics.median(ers), 4) if ers else None,
            "topHashtags": agg["topHashtags"],
            "topSounds": agg["topSounds"],
        }

    cross_sounds = [
        {
            "music_id": entry["music_id"],
            "music_title": entry["music_title"],
            "music_url": entry["music_url"],
            "countries": sorted(entry["countries"]),
        }
        for entry in sound_countries.values()
        if len(entry["countries"]) >= 2
    ]
    cross_hashtags = [
        {"hashtag": tag, "countries": sorted(cset)}
        for tag, cset in sorted(hashtag_countries.items(), key=lambda kv: (-len(kv[1]), kv[0]))
        if len(cset) >= 2
    ]

    return {
        "actorUrl": ACTOR_URL,
        "totalVideos": len(videos),
        "countryCount": len(by_country),
        "countries": countries_out,
        "crossCountrySounds": cross_sounds,
        "crossCountryHashtags": cross_hashtags,
    }


def call_apify_actor(
    payload: dict[str, Any],
    *,
    max_total_charge_usd: float | None = None,
    token: str | None = None,
) -> list[dict[str, Any]]:
    api_token = (token or os.environ.get("APIFY_TOKEN") or "").strip()
    if not api_token:
        raise RuntimeError(
            "Missing APIFY_TOKEN environment variable. Create one at https://console.apify.com/settings/integrations"
        )
    params = {"clean": "true", "format": "json"}
    if max_total_charge_usd is not None:
        params["maxTotalChargeUsd"] = str(max_total_charge_usd)
    url = f"{APIFY_SYNC_URL}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_token}",
            "Content-Type": "application/json",
            "User-Agent": f"{SERVER_NAME}/{SERVER_VERSION}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data if isinstance(data, list) else []
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Apify API error HTTP {exc.code}: {body[:400]}") from exc


def handle_tool_call(
    tool_name: str,
    tool_args: dict[str, Any] | None = None,
    *,
    caller: Callable[..., list[dict[str, Any]]] | None = None,
) -> dict[str, Any]:
    tool_args = tool_args or {}
    call_fn = caller or call_apify_actor

    if tool_name == "get_tiktok_trending_videos":
        payload, max_charge = normalize_actor_input(tool_args)
        items = call_fn(payload, max_total_charge_usd=max_charge)
        return {
            "actorUrl": ACTOR_URL,
            "feedCount": len(payload["countries"]) * len(payload["categories"]),
            "totalVideos": len(items),
            "videos": items,
        }

    if tool_name == "find_viral_tiktok_videos":
        payload, max_charge = normalize_actor_input(tool_args)
        items = call_fn(payload, max_total_charge_usd=max_charge)
        return filter_viral_videos(items, tool_args)

    if tool_name == "discover_trending_sounds_and_hashtags":
        payload, max_charge = normalize_actor_input(tool_args)
        top_n = tool_args.get("topN", 10)
        if not _is_int(top_n) or top_n < 1 or top_n > 50:
            top_n = 10
        items = call_fn(payload, max_total_charge_usd=max_charge)
        return aggregate_sounds_and_hashtags(items, top_n=top_n)

    if tool_name == "compare_country_tiktok_trends":
        payload, max_charge = normalize_actor_input(tool_args, min_countries=2)
        items = call_fn(payload, max_total_charge_usd=max_charge)
        return compare_country_trends(items)

    raise ValueError(f"Unknown tool: {tool_name}")


def handle_rpc_message(
    message: Any,
    *,
    caller: Callable[..., list[dict[str, Any]]] | None = None,
) -> dict[str, Any] | None:
    if not isinstance(message, dict):
        return {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid Request"}}
    msg_id = message.get("id")
    method = message.get("method")
    params = message.get("params") or {}

    if method in ("notifications/initialized", "notifications/cancelled"):
        return None
    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": msg_id,
            "result": {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
            },
        }
    if method == "ping":
        return {"jsonrpc": "2.0", "id": msg_id, "result": {}}
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": msg_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        try:
            output = handle_tool_call(params.get("name", ""), params.get("arguments") or {}, caller=caller)
            return {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(output, indent=2)}],
                    "structuredContent": output,
                },
            }
        except Exception as exc:  # noqa: BLE001
            return {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {
                    "isError": True,
                    "content": [{"type": "text", "text": str(exc)}],
                },
            }
    if msg_id is None:
        return None
    return {"jsonrpc": "2.0", "id": msg_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}


def main() -> None:
    for line in sys.stdin:
        trimmed = line.strip()
        if not trimmed:
            continue
        try:
            parsed = json.loads(trimmed)
        except json.JSONDecodeError:
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}) + "\n")
            sys.stdout.flush()
            continue
        response = handle_rpc_message(parsed)
        if response is not None:
            sys.stdout.write(json.dumps(response) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
