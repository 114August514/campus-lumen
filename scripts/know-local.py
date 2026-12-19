"""Local JSON adapter for the installed USTC-Know V2 operator tools.

Fast read-only SQLite FTS5 access without full-corpus JSONL deserialization on every request.
"""
from collections import Counter
from contextlib import closing
from datetime import date
import json
import sqlite3
import sys
from pathlib import Path
from urllib.parse import urlsplit

from ustc_know.knowledge.index import Knowledge
from ustc_know.retrieval.analyzer import normalize
from ustc_know.retrieval.contract import Query, Result
from ustc_know.retrieval.sqlite import (
    SQLiteRetrieval,
    connect_read,
    finish,
    fts_expression,
    plan_query,
    rank_candidate,
    verify_index_identity,
)
from local_excerpt import canonical_title_key, extract_excerpts, fts_fallback_ids, readable_title


def _open_local(root: Path):
    scope = json.loads((root / "lumen.json").read_bytes())
    sid = scope["snapshot"]
    allow_external = scope.get("allowExternalModel")
    if (scope["version"] != "campus-public-local-v1" or not isinstance(allow_external, bool)
            or len(sid) != 64 or not all(c in "0123456789abcdef" for c in sid)):
        raise ValueError("Invalid local scope")
    directory = root / "snapshots" / "full" / sid
    manifest = json.loads((directory / "manifest.json").read_bytes())
    if manifest.get("snapshot_id") != sid:
        raise ValueError("Snapshot mismatch")
    index = next((root / "indexes" / "full" / sid).glob("*.sqlite"))
    verify_index_identity(index, manifest)
    engine = SQLiteRetrieval(index, sid)
    allowed_ids = frozenset(scope["documents"])
    return engine, manifest, allowed_ids, allow_external, index


def _search_authorized(engine: SQLiteRetrieval, query: Query, allowed_ids: frozenset[str]) -> Result:
    """Run USTC-Know's native ranking strictly over allowed_ids and excluded=0 before counting or slicing."""
    clauses = plan_query(query.text)
    if query.text.strip() and not clauses:
        return Result(engine.context, 0, (), None)
    as_of = (query.as_of or date.today()).isoformat()
    values: list[object] = []
    if clauses:
        sql = (
            "SELECT d.id,d.source,d.title,d.format,d.published,d.collected,d.title_norm,d.body_norm,d.body_sha,"
            "-bm25(lex,5.0,1.0) AS score FROM lex JOIN docs d ON lex.rowid=d.rowid WHERE lex MATCH ? AND d.excluded=0"
        )
        values.append(fts_expression(clauses))
    else:
        sql = (
            "SELECT d.id,d.source,d.title,d.format,d.published,d.collected,d.title_norm,'' AS body_norm,d.body_sha,"
            "0.0 AS score FROM docs d WHERE d.excluded=0"
        )
    candidates = []
    with closing(connect_read(engine.path)) as conn:
        for row in conn.execute(sql, values):
            if row["id"] not in allowed_ids:
                continue
            candidate = rank_candidate(dict(row), clauses, query, as_of)
            if candidate is not None:
                candidates.append(candidate)
    return finish(engine.context, query, candidates)


def _check_public_row(row: dict) -> None:
    url = urlsplit(row["canonical_url"])
    if (row["source_type"] != "public_website" or row["access_note"] or row["parse_status"] != "complete"
            or url.scheme != "https" or not (url.hostname or "").endswith(".ustc.edu.cn")
            or url.username is not None or url.password is not None or url.port or url.query or url.fragment):
        raise ValueError("Outside public selection")


def _rows_by_urls(index_path: Path, urls: list[str], allowed_ids: frozenset[str]) -> list[dict]:
    """Fetch selected authorized public documents directly from the verified SQLite index."""
    by_url: dict[str, dict] = {}
    url_set = set(urls)
    with closing(sqlite3.connect(index_path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)) as conn:
        for (raw,) in conn.execute("SELECT record FROM docs WHERE excluded = 0"):
            # Fast substring pre-filter avoids json.loads on non-matching rows.
            if any(u in raw for u in url_set):
                row = json.loads(raw)
                u = row.get("canonical_url")
                if u in url_set and row.get("document_id") in allowed_ids:
                    by_url[u] = row
                    if len(by_url) == len(url_set):
                        break
    if any(u not in by_url for u in urls):
        raise ValueError("Requested campus document unavailable or outside scope")
    return [by_url[u] for u in urls]


def _dedupe_rows(rows: list[dict], limit: int, allowed_ids: frozenset[str]) -> list[tuple[dict, str]]:
    """Derive readable titles for repeated/generic titles and collapse duplicate copies."""
    authorized = [r for r in rows if r.get("document_id") in allowed_ids]
    title_counts = Counter(normalize(r.get("title") or "") for r in authorized)
    repeated = {t for t, c in title_counts.items() if t and c >= 2}
    seen_body: set[str] = set()
    seen_title: set[tuple[str, str]] = set()
    selected: list[tuple[dict, str]] = []
    for r in authorized:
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
    engine, manifest, allowed_ids, allow_external, index_path = _open_local(root)
    sid = manifest["snapshot_id"]
    output = {"snapshot": sid, "count": len(allowed_ids), "total": 0, "allowExternalModel": allow_external, "items": []}
    if request["action"] == "search":
        raw_query = (request["query"] or "").strip()
        fetch_limit = min(max(request["limit"] * 4, 30), 80)
        matches = _search_authorized(
            engine,
            Query(text=raw_query, limit=fetch_limit, sort="relevance" if raw_query else "newest"),
            allowed_ids,
        )
        if raw_query and matches.total == 0:
            total, hit_ids = fts_fallback_ids(engine, raw_query, fetch_limit, allowed_ids)
            output["total"] = total
            raw_rows = engine.documents(hit_ids)
        else:
            output["total"] = matches.total
            raw_rows = engine.documents([hit.document_id for hit in matches.hits])
        pairs = _dedupe_rows(raw_rows, request["limit"], allowed_ids)
    elif request["action"] == "read" and request["snapshot"] == sid:
        selected_rows = _rows_by_urls(index_path, request["urls"], allowed_ids)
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
