"""Local JSON adapter for the installed USTC-Know V2 operator tools.

Fast read-only SQLite FTS5 access without full-corpus JSONL deserialization on every request.
"""

import json
import os
import sqlite3
import sys
from collections import Counter
from contextlib import closing
from dataclasses import replace
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

from local_excerpt import (
    canonical_title_key,
    extract_excerpts,
    fts_fallback_ids,
    readable_title,
)
from ustc_know.knowledge.index import Knowledge
from ustc_know.retrieval.analyzer import normalize
from ustc_know.retrieval.contract import Query
from ustc_know.retrieval.sqlite import (
    SQLiteRetrieval,
    connect_read,
    finish,
    fts_expression,
    plan_query,
    rank_candidate,
    verify_index_identity,
)


def _open_local(root: Path):
    scope = json.loads((root / "lumen.json").read_bytes())
    sid = scope["snapshot"]
    allow_external = scope.get("allowExternalModel")
    if (
        scope["version"] != "campus-public-local-v1"
        or not isinstance(allow_external, bool)
        or len(sid) != 64
        or not all(c in "0123456789abcdef" for c in sid)
    ):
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


def _ranked_batches(engine: SQLiteRetrieval, query: Query, allowed_ids: frozenset[str]):
    """Run USTC-Know's native ranking strictly over allowed_ids and excluded=0 before counting or slicing."""
    clauses = plan_query(query.text)
    as_of = (query.as_of or date.today()).isoformat()
    values: list[object] = []
    if clauses:
        sql = (
            "SELECT d.id,d.source,d.title,d.format,d.published,d.collected,d.title_norm,d.body_norm,d.body_sha,"
            "-bm25(lex,5.0,1.0) AS score FROM lex JOIN docs d ON lex.rowid=d.rowid WHERE lex MATCH ? AND d.excluded=0"
        )
        values.append(fts_expression(clauses))
    elif not query.text.strip():
        sql = (
            "SELECT d.id,d.source,d.title,d.format,d.published,d.collected,d.title_norm,'' AS body_norm,d.body_sha,"
            "0.0 AS score FROM docs d WHERE d.excluded=0"
        )
    candidates = []
    if clauses or not query.text.strip():
        with closing(connect_read(engine.path)) as conn:
            for row in conn.execute(sql, values):
                if row["id"] not in allowed_ids:
                    continue
                candidate = rank_candidate(dict(row), clauses, query, as_of)
                if candidate is not None:
                    candidates.append(candidate)
    if query.text and not candidates:
        _, ids = fts_fallback_ids(engine, query.text, len(allowed_ids), allowed_ids)
        for start in range(0, len(ids), query.limit):
            yield engine.documents(ids[start : start + query.limit])
        return

    # USTC-Know limits document reads to 100. Reuse one ranked candidate set
    # and its native cursor, independent of the smaller UI page size.
    while True:
        page = finish(engine.context, query, candidates)
        yield engine.documents([hit.document_id for hit in page.hits])
        if page.next_offset is None:
            break
        query = replace(query, offset=page.next_offset)


def _check_public_row(row: dict) -> None:
    url = urlsplit(row["canonical_url"])
    if (
        row["source_type"] != "public_website"
        or row["access_note"]
        or row["parse_status"] != "complete"
        or url.scheme != "https"
        or not (url.hostname or "").endswith(".ustc.edu.cn")
        or url.username is not None
        or url.password is not None
        or url.port
        or url.query
        or url.fragment
    ):
        raise ValueError("Outside public selection")


def _rows_by_urls(
    index_path: Path,
    urls: list[str],
    allowed_ids: frozenset[str],
    document_ids: list[str] | None = None,
) -> list[dict]:
    """Use the existing primary key for current selections. Older clients only have URLs."""
    if document_ids is not None:
        if len(document_ids) != len(urls) or not allowed_ids.issuperset(document_ids):
            raise ValueError("Invalid selection")
        with closing(connect_read(index_path)) as conn:
            rows = []
            for doc_id, url in zip(document_ids, urls):
                match = conn.execute(
                    "SELECT record FROM docs WHERE id=? AND excluded=0", (doc_id,)
                ).fetchone()
                row = json.loads(match[0]) if match else {}
                if row.get("document_id") != doc_id or row.get("canonical_url") != url:
                    raise ValueError("Mismatched campus document")
                rows.append(row)
            return rows

    by_url: dict[str, dict] = {}
    url_set = set(urls)
    with closing(
        sqlite3.connect(index_path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)
    ) as conn:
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


def _unique_rows(batches, allowed_ids: frozenset[str]):
    """Deduplicate across native batches, before counting visible rows."""
    seen_body, seen_title, seen_url = set(), set(), set()
    for batch in batches:
        authorized = [r for r in batch if r.get("document_id") in allowed_ids]
        counts = Counter(normalize(r.get("title") or "") for r in authorized)
        repeated = {t for t, c in counts.items() if t and c >= 2}
        for row in authorized:
            _check_public_row(row)
            url, digest = row["canonical_url"], row["body_sha256"]
            if url in seen_url or digest in seen_body:
                continue
            title = readable_title(row, repeated)
            key = (canonical_title_key(title), normalize(row.get("source_name") or ""))
            if key in seen_title:
                continue
            seen_title.add(key)
            seen_body.add(digest)
            seen_url.add(url)
            yield row, title


def invoke(root: Path, request: dict):
    engine, manifest, allowed_ids, allow_external, index_path = _open_local(root)
    sid = manifest["snapshot_id"]
    # A separate grant for this public snapshot never grants access to other snapshots.
    selected_public = os.environ.get("CAMPUS_LUMEN_PUBLIC_MODEL_SNAPSHOT") == sid
    output = {
        "snapshot": sid,
        "count": len(allowed_ids),
        "total": 0,
        "allowExternalModel": allow_external,
        "items": [],
    }
    if request["action"] == "search" and request.get("selected"):
        if request.get("snapshot") != sid:
            return output
        rows = _rows_by_urls(
            index_path, request["selected"], allowed_ids, request.get("documentIds")
        )
        for row in rows:
            _check_public_row(row)
        pairs = [(row, readable_title(row)) for row in rows]
        output["total"] = len(pairs)
    elif request["action"] == "search":
        raw_query = (request["query"] or "").strip()
        if request.get("snapshot", sid) != sid:
            return output  # The server rejects the changed snapshot before appending.
        offset = request.get("offset", 0)
        query = Query(text=raw_query, limit=100, sort="relevance" if raw_query else "newest")
        rows = _unique_rows(_ranked_batches(engine, query, allowed_ids), allowed_ids)
        pairs = []
        count = 0
        for index, pair in enumerate(rows):
            count = index + 1
            if index < offset:
                continue
            if len(pairs) == request["limit"]:
                output["nextOffset"] = index
                output["total"] = None
                break
            pairs.append(pair)
        else:
            output["total"] = count
    elif request["action"] == "read" and request["snapshot"] == sid:
        selected_rows = _rows_by_urls(
            index_path, request["urls"], allowed_ids, request.get("documentIds")
        )
        for r in selected_rows:
            _check_public_row(r)
        pairs = [(r, readable_title(r)) for r in selected_rows]
        knowledge = Knowledge(
            next((root / "knowledge" / "full" / sid).glob("*.json")), manifest, engine
        )
    else:
        raise ValueError("Stale request")

    max_ev = 3 if len(pairs) > 2 else 4
    for r, display_title in pairs:
        item = {
            k: r[k]
            for k in (
                "document_id",
                "canonical_url",
                "source_name",
                "format",
                "published_date",
                "collected_at",
                "body_sha256",
            )
        }
        # Both entry paths checked the public row and the local selection above.
        item["allowExternalModel"] = (allow_external or selected_public) and r.get(
            "allowExternalModel", True
        ) is True
        item["title"] = display_title
        if request["action"] == "read":
            item["body"] = r["body"]
            doc_know = knowledge.rows.get(r["document_id"])
            res = extract_excerpts(r, request["query"], knowledge=doc_know, max_items=max_ev)
            item["evidence"] = res["evidence"]
            item["coverage"] = res["coverage"]
            item["missing"] = res["missing"]
        output["items"].append(item)
    output["allowExternalModel"] = any(item["allowExternalModel"] for item in output["items"])
    return output


if __name__ == "__main__":
    try:
        print(json.dumps(invoke(Path(sys.argv[1]), json.load(sys.stdin)), ensure_ascii=False))
    except Exception:
        sys.exit(1)
