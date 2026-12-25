# Claude Code setup

## Option A: Local zero-dependency Node.js stdio wrapper (MIT)

```bash
claude mcp add tiktok-trending-videos-scraper \
  -e APIFY_TOKEN=YOUR_APIFY_TOKEN \
  -- node "/ABSOLUTE/PATH/TO/tiktok-trending-videos-scraper-mcp/src/server.mjs"
```

## Option B: Local zero-dependency Python stdio wrapper (MIT)

```bash
claude mcp add tiktok-trending-videos-scraper \
  -e APIFY_TOKEN=YOUR_APIFY_TOKEN \
  -- python3 "/ABSOLUTE/PATH/TO/tiktok-trending-videos-scraper-mcp/python/tiktok_trending_mcp.py"
```

## Option C: Hosted Apify MCP (Streamable HTTP, no local clone)

```bash
claude mcp add --transport http tiktok-trending-videos-scraper \
  "https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper" \
  --header "Authorization: Bearer YOUR_APIFY_TOKEN"
```
