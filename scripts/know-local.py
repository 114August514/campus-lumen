"""Local JSON adapter for the installed USTC-Know V2 operator tools.

Fast read-only SQLite FTS5 access without full-corpus JSONL deserialization on every request.
"""
from collections import Counter
from contextlib import closing
import json
import sqlite3
import sys
from pathlib import Path
from urllib.parse import urlsplit

from ustc_know.knowledge.index import Knowledge
from ustc_know.retrieval.analyzer import normalize
from ustc_know.retrieval.contract import Query
from ustc_know.retrieval.sqlite import SQLiteRetrieval, verify_index_identity
from local_excerpt import canonical_title_key, extract_excerpts, fts_fallback_ids, readable_title


def _open_local(root: Path):
    scope = json.loads((root / "lumen.json").read_bytes())
    sid = scope["snapshot"]
    if (scope["version"] != "campus-public-local-v1" or scope["allowExternalModel"] is not False
            or len(sid) != 64 or not all(c in "0123456789abcdef" for c in sid)):
        raise ValueError("Invalid local scope")
    directory = root / "snapshots" / "full" / sid
    manifest = json.loads((directory / "manifest.json").read_bytes())
    if manifest.get("snapshot_id") != sid:
        raise ValueError("Snapshot mismatch")
    index = next((root / "indexes" / "full" / sid).glob("*.sqlite"))
    verify_index_identity(index, manifest)
    engine = SQLiteRetrieval(index, sid)
    return engine, manifest, len(scope["documents"]), index


def _check_public_row(row: dict) -> None:
    url = urlsplit(row["canonical_url"])
    if (row["source_type"] != "public_website" or row["access_note"] or row["parse_status"] != "complete"
            or url.scheme != "https" or not (url.hostname or "").endswith(".ustc.edu.cn")
            or url.username is not None or url.password is not None or url.port or url.query or url.fragment):
        raise ValueError("Outside public selection")


def _rows_by_urls(index_path: Path, urls: list[str]) -> list[dict]:
    """Fetch selected documents directly from the verified SQLite index."""
    by_url: dict[str, dict] = {}
    with closing(sqlite3.connect(index_path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)) as conn:
        for (raw,) in conn.execute("SELECT record FROM docs"):
            # Fast substring pre-filter avoids json.loads on non-matching rows.
            if any(u in raw for u in urls):
                row = json.loads(raw)
                u = row.get("canonical_url")
                if u in urls:
                    by_url[u] = row
                    if len(by_url) == len(urls):
                        break
    return [by_url[u] for u in urls]


def _dedupe_rows(rows: list[dict], limit: int) -> list[tuple[dict, str]]:
    """Derive readable titles for repeated/generic titles and collapse duplicate copies."""
    title_counts = Counter(normalize(r.get("title") or "") for r in rows)
    repeated = {t for t, c in title_counts.items() if t and c >= 2}
    seen_body: set[str] = set()
    seen_title: set[tuple[str, str]] = set()
    selected: list[tuple[dict, str]] = []
    for r in rows:
        _check_public_row(r)
        if r["body_sha256"] in seen_body:
            continue
        title = readable_title(r, repeated)
        title_key = (canonical_title_key(title), normalize(r.get("source_name") or ""))
        if title_key in seen_title:
            continue
        seen_body.add(r["body_sha256"])
        seen_title.add(title_key)
        selected.append((r, title))
        if len(selected) >= limit:
            break
    return selected


def invoke(root: Path, request: dict):
    engine, manifest, doc_count, index_path = _open_local(root)
    sid = manifest["snapshot_id"]
    output = {"snapshot": sid, "count": doc_count, "total": 0, "items": []}
    if request["action"] == "search":
        raw_query = (request["query"] or "").strip()
        fetch_limit = min(max(request["limit"] * 4, 30), 80)
        matches = engine.search(Query(text=raw_query, limit=fetch_limit,
                                      sort="relevance" if raw_query else "newest"))
        if raw_query and matches.total == 0:
            total, hit_ids = fts_fallback_ids(engine, raw_query, fetch_limit)
            output["total"] = total
            raw_rows = engine.documents(hit_ids)
        else:
            output["total"] = matches.total
            raw_rows = engine.documents([hit.document_id for hit in matches.hits])
        pairs = _dedupe_rows(raw_rows, request["limit"])
    elif request["action"] == "read" and request["snapshot"] == sid:
        selected_rows = _rows_by_urls(index_path, request["urls"])
        for r in selected_rows:
            _check_public_row(r)
        pairs = [(r, readable_title(r)) for r in selected_rows]
        knowledge = Knowledge(next((root / "knowledge" / "full" / sid).glob("*.json")), manifest, engine)
    else:
        raise ValueError("Stale request")

    max_ev = 3 if len(pairs) > 2 else 4
    for r, display_title in pairs:
        item = {k: r[k] for k in ("document_id", "canonical_url", "source_name", "format",
                                  "published_date", "collected_at", "body_sha256")}
        item["title"] = display_title
        if request["action"] == "read":
            item["body"] = r["body"]
            doc_know = knowledge.rows.get(r["document_id"])
            res = extract_excerpts(r, request["query"], knowledge=doc_know, max_items=max_ev)
            item["evidence"] = res["evidence"]
            item["coverage"] = res["coverage"]
            item["missing"] = res["missing"]
        output["items"].append(item)
    return output


if __name__ == "__main__":
    try:
        print(json.dumps(invoke(Path(sys.argv[1]), json.load(sys.stdin)), ensure_ascii=False))
    except Exception:
        sys.exit(1)
