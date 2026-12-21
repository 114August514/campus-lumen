"""One local, explicitly requested read. Never emit raw tool data or signed links."""
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

from agent_reach.channels import get_channel
from agent_reach.runtime.dispatch import run_action
from agent_reach.runtime.result import ReachError

CONFIG = Path(__file__).resolve().parents[1] / "data" / "personal-platforms.json"
SITES = {row["id"]: row for row in json.loads(CONFIG.read_text(encoding="utf-8"))}


def extra_search(site, query):
    """Use the installed Reach-owned bridge for adapters without a native command."""
    from agent_reach.backends.opencli import opencli_items
    from agent_reach.runtime import browser, bridge
    from agent_reach.runtime.browser_binding import query_slot
    from agent_reach.runtime.run import run_cmd
    with query_slot(site):
        browser.ensure_running()
        profile = browser.bound_context()
        if not profile or not bridge.require_compatible():
            return {"ok": False, "error": {"code": "NEED_SETUP"}}
        options = {"douban": ["--type", "book"], "nowcoder": ["--type", "post"]}.get(site, [])
        out = run_cmd(["opencli", site, "search", query, *options, "--limit", "3", "-f", "json"],
                      timeout=45, env={"OPENCLI_PROFILE": profile, "OPENCLI_WINDOW": "background",
                                       "OPENCLI_CDP_ENDPOINT": "", "OPENCLI_CDP_TARGET": ""})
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


def plain(value, size):
    text = str(value or "").strip()
    text = re.sub(r"https?://\S+", "[链接]", text)
    return text[:size]


def search(site, query, detail):
    spec = SITES[site]
    backend = "bili-cli" if site == "bilibili" else "opencli"
    if spec["adapter"] == "agent-reach":
        result = run_action(get_channel(site), "jobs" if site == "linkedin" else "search",
                            {"query": query, "limit": 3}, timeout=45, only_backend=backend)
    else:
        result = extra_search(site, query)
    if not result["ok"]:
        return {"error": result["error"]["code"]}
    items = []
    for row in result["items"][:3]:
        title = plain(row.get("title") or row.get("text"), 180)
        if not title:
            continue
        url = safe_url(spec, row.get("url"))
        item = {"title": title, "url": url, "date": plain(row.get("published_at"), 60)}
        if detail and not items and spec["detail"] and url:
            # The original link, including any private parameters, stays inside this process.
            try:
                data = run_action(get_channel(site), "read", {"target": row["url"]},
                                  timeout=45, only_backend=backend)
                if data["ok"] and data["items"]:
                    doc = data["items"][0]
                    if row.get("allowExternalModel") is False or doc.get("allowExternalModel") is False:
                        item["allowExternalModel"] = False
                    item["excerpt"] = plain(doc.get("text"), 2400)
                    item["date"] = plain(doc.get("published_at"), 60) or item["date"]
                elif not data["ok"]:
                    item["error"] = data["error"]["code"]
            except Exception:
                item["error"] = "UNAVAILABLE"
        items.append(item)
    return {"items": items}


def read_selected(req):
    site = req["site"]
    spec = SITES[site]
    url = req["url"]
    if not spec["verified"] or not spec["detail"] or safe_url(spec, url) != url:
        raise ValueError()
    ch = get_channel(site)
    if not ch.can_handle(url):
        raise ValueError()
    if req.get("login") is True:
        if not ch.login_url:
            return {"error": "NEED_SETUP"}
        from agent_reach.runtime import browser
        from agent_reach.runtime.browser_binding import exclusive_browser
        with exclusive_browser():
            browser.start(ch.login_url)
        return {"opened": True}
    result = run_action(ch, "read", {"target": url}, timeout=45,
                        only_backend="bili-cli" if site == "bilibili" else "opencli")
    if not result["ok"]:
        return {"error": result["error"]["code"]}
    if not result["items"]:
        return {"error": "NOT_FOUND"}
    doc = result["items"][0]
    return {"items": [{"title": plain(doc.get("title"), 180) or spec["name"], "url": url,
                       "date": plain(doc.get("published_at"), 60), "excerpt": plain(doc.get("text"), 2400),
                       "allowExternalModel": doc.get("allowExternalModel") is not False}]}


if __name__ == "__main__":
    try:
        req = json.load(sys.stdin)
        if req.get("approved") is not True:
            raise ValueError()
        if "url" in req:
            output = read_selected(req)
        else:
            query = req["query"].strip()
            if not 2 <= len(query) <= 120 or query.startswith("-"):
                raise ValueError()
            output = search(req["site"], query, req.get("detail") is True)
    except ReachError as exc:
        output = {"error": exc.code}
    except Exception:
        output = {"error": "UNAVAILABLE"}
    print(json.dumps(output, ensure_ascii=False))
