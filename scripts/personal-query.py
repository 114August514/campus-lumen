"""One private, in-memory search session. Never emit raw tool data or signed links."""

import json
import re
import sys
import uuid
from pathlib import Path
from urllib.parse import urlsplit

from agent_reach.channels import get_channel
from agent_reach.runtime.dispatch import cooldown, run_action
from agent_reach.runtime.result import ReachError

CONFIG = Path(__file__).resolve().parents[1] / "data" / "personal-platforms.json"
SITES = {row["id"]: row for row in json.loads(CONFIG.read_text(encoding="utf-8"))}


# Adapter capabilities. Page sizes control one call, not how many results a user may read.
PAGES = {"bilibili": 20, "51job": 20, "weixin": 10, "indeed": 10, "linkedin": 10}
# These search commands expose a growing result window rather than a page cursor.
WINDOWS = {
    "xiaohongshu": 100,
    "boss": 100,
    "zhihu": 1000,
    "weibo": 50,
    "douyin": 30,
    "1point3acres": 50,
    "google-scholar": 20,
    "wanfang": 20,
    "cnki": 20,
    "reddit": 100,
    "twitter": None,
    "nowcoder": None,
    "douban": None,
}


def extra_search(site, query, limit, page):
    """Use the installed Reach-owned bridge for adapters without a native command."""
    from agent_reach.backends.opencli import opencli_items
    from agent_reach.runtime import bridge, browser
    from agent_reach.runtime.browser_binding import query_slot
    from agent_reach.runtime.run import run_cmd

    with query_slot(site):
        browser.ensure_running()
        profile = browser.bound_context()
        if not profile or not bridge.require_compatible():
            return {"ok": False, "error": {"code": "NEED_SETUP"}}
        options = {"douban": ["--type", "book"], "nowcoder": ["--type", "post"]}.get(site, [])
        if site in ("51job", "weixin"):
            options += ["--page", str(page)]
        if site == "indeed":
            options += ["--start", str((page - 1) * limit)]
        out = run_cmd(
            ["opencli", site, "search", query, *options, "--limit", str(limit), "-f", "json"],
            timeout=45,
            env={
                "OPENCLI_PROFILE": profile,
                "OPENCLI_WINDOW": "background",
                "OPENCLI_CDP_ENDPOINT": "",
                "OPENCLI_CDP_TARGET": "",
            },
        )
        rows = json.loads(out)
        if isinstance(rows, dict) and rows.get("ok") is False:
            return {"ok": False, "error": {"code": "UNAVAILABLE"}}
        return {"ok": True, "items": opencli_items(rows)}


def safe_url(site, value):
    if not isinstance(value, str):
        return None
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.port:
        return None
    if not any(url.hostname == d or url.hostname.endswith("." + d) for d in site["domains"]):
        return None
    # Signed query parameters are for the local adapter only.
    if not url.path.strip("/") or url.hostname.endswith(".sogou.com"):
        return None
    return "https://" + url.hostname + url.path


def plain(value):
    return re.sub(r"https?://\S+", "[链接]", str(value or "").strip())


def search(site, query, limit, page):
    if cooldown(site):
        return {"error": "RATE_LIMITED"}
    if SITES[site]["adapter"] != "agent-reach":
        return extra_search(site, query, limit, page)
    if site == "bilibili":
        # Agent Reach's unified search drops --page. Use its existing CLI backend directly.
        from agent_reach.channels.bilibili import _bili_json, _cli_video_item

        data = _bili_json(
            ["search", query, "--type", "video", "--page", str(page), "-n", str(limit)], 45
        )
        return {"ok": True, "items": [_cli_video_item(v) for v in data]}
    if site == "linkedin":
        from agent_reach.runtime.browser_binding import query_slot

        with query_slot(site):
            rows = get_channel(site)._opencli(
                ["search", query, "--limit", str(limit), "--start", str((page - 1) * limit)],
                60,
                empty_is_error=False,
            )
        return {"ok": True, "items": rows}
    return run_action(
        get_channel(site),
        "search",
        {"query": query, "limit": limit},
        timeout=60,
        only_backend="opencli",
    )


class Search:
    def __init__(self, site, query):
        self.site, self.query = site, query
        self.targets = {}
        self.seen = set()
        self.page = 1
        self.more = True

    def load(self):
        if not self.more:
            return {"items": [], "more": "end"}
        site, spec = self.site, SITES[self.site]
        maximum = WINDOWS.get(site)
        limit = PAGES.get(site, min(self.page * 20, maximum) if maximum else self.page * 20)
        result = search(site, self.query, limit, self.page)
        if not result.get("ok"):
            error = result.get("error", "UNAVAILABLE")
            return {"error": error.get("code") if isinstance(error, dict) else error}
        items = []
        for row in result["items"]:
            raw = row.get("raw") if isinstance(row.get("raw"), dict) else {}
            summary = plain(row.get("text") or raw.get("summary") or raw.get("snippet"))
            title = plain(row.get("title")) or summary
            url = safe_url(spec, row.get("url"))
            date = plain(row.get("published_at") or raw.get("publish_time"))
            key = url or (title, date)
            if not title or key in self.seen:
                continue
            self.seen.add(key)
            item = {"title": title, "url": url, "date": date}
            if summary and summary != title:
                item["summary"] = summary
            if spec["detail"] and url:
                # Signed targets stay in this process, never in a browser result or log.
                handle = str(uuid.uuid4())
                self.targets[handle] = (
                    row["url"],
                    row.get("allowExternalModel") is not False
                    and raw.get("allowExternalModel") is not False,
                )
                item["itemId"] = handle
            items.append(item)
        more = "page" if site in PAGES else "expand" if site in WINDOWS else "unsupported"
        if not items or (more == "expand" and (len(result["items"]) < limit or limit == maximum)):
            more = "end"
        self.more = more in ("page", "expand")
        self.page += 1
        return {"items": items, "more": more}

    def read(self, item_id):
        target, permitted = self.targets[item_id]
        result = read_selected({"site": self.site, "url": target}, from_list=True)
        if result.get("items"):
            item = result["items"][0]
            item["itemId"] = item_id
            item["allowExternalModel"] &= permitted
        return result


def read_selected(req, from_list=False):
    site = req["site"]
    spec = SITES[site]
    url = req["url"]
    public = safe_url(spec, url)
    if (
        not spec["detail"]
        or not public
        or (not from_list and (not spec["verified"] or public != url))
    ):
        raise ValueError()
    ch = get_channel(site)
    if not ch.can_handle(url):
        raise ValueError()
    if not from_list and req.get("login") is True:
        if not ch.login_url:
            return {"error": "NEED_SETUP"}
        from agent_reach.runtime import browser
        from agent_reach.runtime.browser_binding import exclusive_browser

        with exclusive_browser():
            browser.start(ch.login_url)
        return {"opened": True}
    result = run_action(
        ch,
        "read",
        {"target": url},
        timeout=45,
        only_backend="bili-cli" if site == "bilibili" else "opencli",
    )
    if not result["ok"]:
        return {"error": result["error"]["code"]}
    if not result["items"]:
        return {"error": "NOT_FOUND"}
    doc = result["items"][0]
    raw = doc.get("raw") if isinstance(doc.get("raw"), dict) else {}
    return {
        "items": [
            {
                "title": plain(doc.get("title")) or spec["name"],
                "url": public,
                "date": plain(doc.get("published_at")),
                "excerpt": plain(doc.get("text")),
                "allowExternalModel": doc.get("allowExternalModel") is not False
                and raw.get("allowExternalModel") is not False,
            }
        ]
    }


def main():
    session = None
    for line in sys.stdin:
        try:
            req = json.loads(line)
            if req.get("approved") is not True:
                raise ValueError()
            if "url" in req:
                output = read_selected(req)
            elif session is None:
                query = req["query"].strip()
                if not 2 <= len(query) <= 120 or query.startswith("-"):
                    raise ValueError()
                session = Search(req["site"], query)
                output = session.load()
            elif session.site != req["site"]:
                raise ValueError()
            elif req["action"] == "more":
                output = session.load()
            elif req["action"] == "read":
                output = session.read(req["itemId"])
            else:
                raise ValueError()
        except ReachError as exc:
            output = {"error": exc.code}
        except Exception:
            output = {"error": "UNAVAILABLE"}
        print(json.dumps(output, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
