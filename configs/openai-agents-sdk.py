"""Connect OpenAI Agents SDK to Hosted Apify MCP for TikTok Trending Videos Scraper."""
import asyncio
import os
from agents import Agent, Runner
from agents.mcp import MCPServerStreamableHttp


async def main() -> None:
    token = os.environ["APIFY_TOKEN"]
    async with MCPServerStreamableHttp(
        name="tiktok-trending-videos-scraper",
        params={
            "url": "https://mcp.apify.com/?actors=benthepythondev/tiktok-trending-videos-scraper",
            "headers": {"Authorization": f"Bearer {token}"},
        },
    ) as server:
        agent = Agent(
            name="TikTok Trend Analyst",
            instructions="Use the Apify TikTok Trending Videos Scraper tool to inspect Explore feeds by country and category.",
            mcp_servers=[server],
        )
        result = await Runner.run(
            agent,
            "Fetch 20 trending US Comedy videos and summarize the top 5 by engagement rate.",
        )
        print(result.final_output)


if __name__ == "__main__":
    asyncio.run(main())
