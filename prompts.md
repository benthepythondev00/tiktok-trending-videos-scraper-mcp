# Ready-to-use AI Agent Prompts for TikTok Trending Videos Scraper MCP

Copy and paste these prompts into Claude Desktop, Claude Code, Cursor, Windsurf, VS Code, or ChatGPT once connected to `tiktok-trending-videos-scraper`.

## 1. Country trend pulse
> Use `get_tiktok_trending_videos` to fetch 30 trending videos from the US and GB `Comedy` Explore feeds. Return a Markdown table with rank, country, creator `@username`, views, likes, saves, engagement rate, sound title, and video URL.

## 2. Breakout viral hooks (small-to-mid creators)
> Call `find_viral_tiktok_videos` for `countries: ["US"]`, `categories: ["All", "Food"]`, `maxVideosPerFeed: 50`, `minPlayCount: 2000000`, `minEngagementRate: 0.08`, `excludeAds: true`, `maxAuthorFollowers: 500000`. Rank the top 10 breakout videos and summarize the recurring caption hooks.

## 3. Trending sound & hashtag scouting
> Run `discover_trending_sounds_and_hashtags` for `countries: ["US", "DE"]`, `categories: ["Singing & Dancing", "Beauty Care"]`, `maxVideosPerFeed: 60`. List the top 10 sounds with `music_url` and total plays, plus the top 10 hashtags.

## 4. Cross-market comparison
> Use `compare_country_tiktok_trends` for `countries: ["US", "JP", "BR"]`, `categories: ["Games"]`, `maxVideosPerFeed: 40`. Compare median views, median engagement rate, and highlight any sounds or hashtags trending in more than one country.
