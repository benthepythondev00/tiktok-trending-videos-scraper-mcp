import json
import pathlib
import sys
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "python"))

import tiktok_trending_mcp as mcp  # noqa: E402

SAMPLE = json.loads((REPO_ROOT / "examples" / "live-sample-videos.json").read_text(encoding="utf-8"))


class TestPythonWrapper(unittest.TestCase):
    def test_normalize_actor_input(self) -> None:
        payload, cap = mcp.normalize_actor_input(
            {"countries": ["us", "jp"], "categories": ["All", "Food"], "maxVideosPerFeed": 40, "maxTotalChargeUsd": 2.0}
        )
        self.assertEqual(payload, {"countries": ["US", "JP"], "categories": ["All", "Food"], "maxVideosPerFeed": 40})
        self.assertEqual(cap, 2.0)

        with self.assertRaises(ValueError):
            mcp.normalize_actor_input({"countries": ["123"]})
        with self.assertRaises(ValueError):
            mcp.normalize_actor_input({"categories": ["Invalid"]})

    def test_rpc_initialize_and_tools(self) -> None:
        init = mcp.handle_rpc_message({"jsonrpc": "2.0", "id": 1, "method": "initialize"})
        self.assertEqual(init["result"]["serverInfo"]["name"], "tiktok-trending-videos-scraper-mcp")

        listed = mcp.handle_rpc_message({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
        names = [t["name"] for t in listed["result"]["tools"]]
        self.assertEqual(
            names,
            [
                "get_tiktok_trending_videos",
                "find_viral_tiktok_videos",
                "discover_trending_sounds_and_hashtags",
                "compare_country_tiktok_trends",
            ],
        )

        called = mcp.handle_rpc_message(
            {
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {
                    "name": "discover_trending_sounds_and_hashtags",
                    "arguments": {"countries": ["US"], "categories": ["Comedy"], "topN": 5},
                },
            },
            caller=lambda payload, max_total_charge_usd=None: SAMPLE,
        )
        structured = called["result"]["structuredContent"]
        self.assertEqual(structured["totalVideos"], 5)
        self.assertEqual(len(structured["topSounds"]), 5)

    def test_schema_and_configs_valid_json(self) -> None:
        schema = json.loads((REPO_ROOT / "schema.jsonld").read_text(encoding="utf-8"))
        self.assertEqual(schema["@context"], "https://schema.org")
        self.assertEqual(schema["@graph"][0]["@type"], "SoftwareSourceCode")

        server_json = json.loads((REPO_ROOT / "server.json").read_text(encoding="utf-8"))
        self.assertEqual(server_json["name"], "io.github.benthepythondev00/tiktok-trending-videos-scraper")

        for rel in (
            "glama.json",
            "package.json",
            "configs/claude-desktop.json",
            "configs/cursor.mcp.json",
            "configs/vscode.mcp.json",
            "configs/windsurf.mcp.json",
            "configs/chatgpt-responses-api.json",
        ):
            json.loads((REPO_ROOT / rel).read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
