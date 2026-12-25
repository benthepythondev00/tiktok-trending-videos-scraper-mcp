# TikTok Trending Videos Scraper MCP Wrapper Kit (MIT)

TikTok Trending Videos Scraper MCP is an open-source, MIT-licensed Model Context Protocol (MCP) stdio wrapper and hosted MCP configuration kit for the [TikTok Trending Videos Scraper - Explore by Country, No Login](https://apify.com/benthepythondev/tiktok-trending-videos-scraper) Actor on Apify. It connects Claude Desktop, Claude Code, Cursor, VS Code, Windsurf, Codex CLI, and OpenAI Agents SDK to TikTok's live Explore feed for any country and 21 categories without a TikTok login, cookies, or Creative Center session, returning exact views, likes, comments, shares, saves, computed engagement rate, hashtags, sound metadata, and creator follower counts.

- **Runtimes:** Zero-dependency Node.js (`>= 18`, `src/server.mjs`) and Python (`>= 3.10`, `python/tiktok_trending_mcp.py`)
- **Apify Actor:** [benthepythondev/tiktok-trending-videos-scraper](https://apify.com/benthepythondev/tiktok-trending-videos-scraper) (Actor ID `xTi66Hd6ZkCF0wIO2`, 542 total runs, 176/176 succeeded in 30d, build `1.0.16`)
- **Hosted Apify MCP:** `https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper`
- **REST Endpoint:** `POST https://api.apify.com/v2/acts/benthepythondev~tiktok-trending-videos-scraper/run-sync-get-dataset-items?clean=true&format=json`
- **Companion templates:** [n8n and Make.com workflow templates](https://github.com/benthepythondev00/tiktok-trending-videos-scraper-n8n-make-templates)
- **License:** MIT (`LICENSE`)
- **Author:** [benthepythondev00](https://github.com/benthepythondev00)
- **Last verified:** 2026-12-25 (live Apify run `mJBMW115v2ZUqyFo5`, dataset `Sb0OUgpkibl9FUOuL`, 5 US Comedy Explore videos)

## Why use this instead of building a custom TikTok Explore scraper?

| Requirement | DIY TikTok Scraper | TikTok Trending Videos Scraper on Apify |
|---|---|---|
| Login and cookies | Maintaining session cookies or Creative Center sessions | No TikTok login, no cookies, no TikTok account required |
| Geo-targeted Explore feed | Sourcing per-country residential proxies and handling geo-redirects | Each country code (`US`, `GB`, `DE`, `JP`, `BR`, ...) is fetched through an address in that country |
| Creative Center limits | Creative Center caps anonymous visitors to top 3 hashtags and drops trending video lists | Reads TikTok's live Explore feed directly across 21 categories with up to 2,000 videos per feed |
| Engagement metrics | Manual math and missing save counts | Every row includes exact `play_count`, `like_count`, `comment_count`, `share_count`, `save_count`, and computed `engagement_rate` |
| Pricing predictability | Uncapped residential proxy bandwidth and browser compute | Pay-per-event: $3.00 per 1,000 trending videos on Free ($2.55 on Business/Gold+), $0 for unanswered feeds |

This project is an independent open-source wrapper and is not affiliated with TikTok or ByteDance.

## What tools does this MCP server provide?

| Tool | Purpose | Key arguments |
|---|---|---|
| `get_tiktok_trending_videos` | Fetch live Explore trending videos for 1 to 20 country codes and 21 categories without login | `countries`, `categories`, `maxVideosPerFeed`, `maxTotalChargeUsd` |
| `find_viral_tiktok_videos` | Filter and rank breakout viral videos by views, engagement rate, ad exclusion, creator follower cap, and hashtag | `countries`, `categories`, `minPlayCount` (default `1000000`), `minEngagementRate` (default `0.05`), `excludeAds` (default `true`), `maxAuthorFollowers`, `hashtag` |
| `discover_trending_sounds_and_hashtags` | Aggregate recurring sounds (`music_id`, `music_title`, `music_url`), hashtags, and creators with video counts and total plays | `countries`, `categories`, `maxVideosPerFeed`, `topN` (default `10`) |
| `compare_country_tiktok_trends` | Compare median/max views, median engagement rate, and cross-country overlapping sounds and hashtags across 2+ countries | `countries` (min 2), `categories`, `maxVideosPerFeed` |

## Quick start (2 minutes)

1. Get your Apify API token from [Apify Console Integrations](https://console.apify.com/settings/integrations) and inspect the Actor on [Apify Store](https://apify.com/benthepythondev/tiktok-trending-videos-scraper).
2. Clone this repository (zero `npm install` or `pip install` needed):

```bash
git clone https://github.com/benthepythondev00/tiktok-trending-videos-scraper-mcp.git
cd tiktok-trending-videos-scraper-mcp
```

3. Run the offline test suite to verify both runtimes:

```bash
node --test tests/test_wrapper.mjs
python3 -m unittest discover -s tests -p "test_*.py" -v
```

4. Add the server to your MCP client using the copy-paste configs below (or connect directly to the hosted Apify MCP endpoint without cloning).

## Copy-paste MCP client configs

Ready-to-use config files live in `configs/`.

### Claude Desktop (`configs/claude-desktop.json`)

```json
{
  "mcpServers": {
    "tiktok-trending-videos-scraper": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/tiktok-trending-videos-scraper-mcp/src/server.mjs"],
      "env": {
        "APIFY_TOKEN": "YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

### Claude Code (`configs/claude-code.md`)

Local stdio wrapper:

```bash
claude mcp add tiktok-trending-videos-scraper \
  -e APIFY_TOKEN=YOUR_APIFY_TOKEN \
  -- node "/ABSOLUTE/PATH/TO/tiktok-trending-videos-scraper-mcp/src/server.mjs"
```

Or hosted Apify MCP (Streamable HTTP, no local clone):

```bash
claude mcp add --transport http tiktok-trending-videos-scraper \
  "https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper" \
  --header "Authorization: Bearer YOUR_APIFY_TOKEN"
```

### Cursor (`configs/cursor.mcp.json`) and Windsurf (`configs/windsurf.mcp.json`)

```json
{
  "mcpServers": {
    "tiktok-trending-videos-scraper": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/tiktok-trending-videos-scraper-mcp/src/server.mjs"],
      "env": {
        "APIFY_TOKEN": "YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

### VS Code (`configs/vscode.mcp.json`)

Copy `configs/vscode.mcp.json` into `.vscode/mcp.json`. VS Code prompts for `APIFY_TOKEN` securely instead of storing it in plaintext.

### Codex CLI (`configs/codex-cli.toml`)

```toml
[mcp_servers.tiktok-trending-videos-scraper]
command = "node"
args = ["/ABSOLUTE/PATH/TO/tiktok-trending-videos-scraper-mcp/src/server.mjs"]

[mcp_servers.tiktok-trending-videos-scraper.env]
APIFY_TOKEN = "YOUR_APIFY_TOKEN"
```

### ChatGPT Responses API (`configs/chatgpt-responses-api.json`) and OpenAI Agents SDK (`configs/openai-agents-sdk.py`)

Both connect directly to `https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper` using `Authorization: Bearer YOUR_APIFY_TOKEN`.

## Live sample output (verified 2026-12-25)

The full 5-video JSON dataset from live Apify run `mJBMW115v2ZUqyFo5` (dataset `Sb0OUgpkibl9FUOuL`, US Comedy Explore feed) is committed in `examples/live-sample-videos.json`. Excerpt for video `7705901887534419220`:

```json
{
  "country": "US",
  "category": "Comedy",
  "rank": 5,
  "video_id": "7705901887534419220",
  "url": "https://www.tiktok.com/@tillyoddyblack/video/7705901887534419220",
  "play_count": 9600000,
  "like_count": 989700,
  "comment_count": 8827,
  "share_count": 16100,
  "save_count": 36700,
  "engagement_rate": 0.1095,
  "hashtags": ["movie", "spoiler", "thatfriend", "relatable", "cinema"],
  "is_ad": false,
  "author_username": "tillyoddyblack",
  "author_followers": 1400000,
  "music_title": "original sound",
  "music_original": true
}
```

## Apify pay-per-event pricing

Verified from [TikTok Trending Videos Scraper on Apify](https://apify.com/benthepythondev/tiktok-trending-videos-scraper) on 2026-12-25:

| Apify Plan | Per Trending Video (`apify-default-dataset-item`) | Per 1,000 Videos | Run Start (`apify-actor-start`, 512 MB) |
|---|---|---|---|
| Free | $0.003 | $3.00 | $0.005 |
| Starter / Bronze | $0.00285 | $2.85 | $0.00475 |
| Scale / Silver | $0.0027 | $2.70 | $0.0045 |
| Business / Gold+ | $0.00255 | $2.55 | $0.00425 |

Feeds TikTok does not answer incur $0 in result charges, and the run's key-value store `TRENDS` summary record is free.

## Frequently asked questions

### Does this MCP server require a TikTok account or cookies?
No. The underlying Apify Actor reads TikTok's public Explore feed per country without any TikTok login, cookies, or Creative Center session.

### Which Explore categories are supported?
All 21 TikTok Explore categories: `All`, `Singing & Dancing`, `Comedy`, `Sports`, `Anime & Comics`, `Relationship`, `Shows`, `Lipsync`, `Daily Life`, `Beauty Care`, `Games`, `Society`, `Outfit`, `Cars`, `Food`, `Animals`, `Family`, `Drama`, `Fitness & Health`, `Education`, and `Technology`.

### Are there n8n and Make.com templates for the same Actor?
Yes. See the companion MIT repository: [benthepythondev00/tiktok-trending-videos-scraper-n8n-make-templates](https://github.com/benthepythondev00/tiktok-trending-videos-scraper-n8n-make-templates).
