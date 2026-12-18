"""Local JSON adapter for the installed USTC-Know V2 operator tools.

Only separately prepared, local-only Campus Lumen selections. No release switching,
course corpus, account, network request or model. Strings arrive on stdin.
"""
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

from ustc_know.corpus.snapshot import verify_snapshot
from ustc_know.knowledge.answer import ask
from ustc_know.knowledge.index import Knowledge
from ustc_know.retrieval.contract import Query
from ustc_know.retrieval.sqlite import SQLiteRetrieval, verify_index


def local_catalog(root: Path):
    scope = json.loads((root / "lumen.json").read_bytes())
    sid = scope["snapshot"]
    if (scope["version"] != "campus-public-local-v1" or scope["allowExternalModel"] is not False
            or len(sid) != 64 or not all(c in "0123456789abcdef" for c in sid)):
        raise ValueError("Invalid local scope")
    directory = root / "snapshots" / "full" / sid
    manifest = verify_snapshot(directory)
    docs = [json.loads(line) for line in (directory / "documents.jsonl").read_bytes().splitlines()]
    # Validate the complete index population before running a query, including counts.
    allowed = scope["documents"]
    if not docs or len(allowed) != len(docs) or set(allowed) != {r["document_id"] for r in docs}:
        raise ValueError("Incomplete scope")
    for row in docs:
        url = urlsplit(row["canonical_url"])
        if (row["source_type"] != "public_website" or row["access_note"] or row["parse_status"] != "complete"
                or url.scheme != "https" or not (url.hostname or "").endswith(".ustc.edu.cn")
                or url.username is not None or url.password is not None or url.port or url.query or url.fragment):
            raise ValueError("Outside public selection")
    index = next((root / "indexes" / "full" / sid).glob("*.sqlite"))
    verify_index(index, manifest)
    engine = SQLiteRetrieval(index, sid)
    return engine, manifest, {r["canonical_url"]: r for r in docs}


def invoke(root, request):
    engine, manifest, docs = local_catalog(root)
    sid = manifest["snapshot_id"]
    output = {"snapshot": sid, "count": len(docs), "total": 0, "items": []}
    if request["action"] == "search":
        matches = engine.search(Query(text=request["query"], limit=request["limit"],
                                      sort="relevance" if request["query"] else "newest"))
        output["total"] = matches.total
        by_id = {v["document_id"]: v for v in docs.values()}
        rows = [by_id[hit.document_id] for hit in matches.hits]
    elif request["action"] == "read" and request["snapshot"] == sid:
        rows = [docs[url] for url in request["urls"]]
        knowledge = Knowledge(next((root / "knowledge" / "full" / sid).glob("*.json")), manifest, engine)
    else:
        raise ValueError("Stale request")
    for r in rows:
        item = {k: r[k] for k in ("document_id", "canonical_url", "source_name", "title", "format",
                                  "published_date", "collected_at", "body_sha256")}
        if request["action"] == "read":
            item["body"] = r["body"]
            item["evidence"] = ask(knowledge, r["document_id"], request["query"])["evidence"]
        output["items"].append(item)
    return output


if __name__ == "__main__":
    try:
        print(json.dumps(invoke(Path(sys.argv[1]), json.load(sys.stdin)), ensure_ascii=False))
    except Exception:
        sys.exit(1)  # No queries, paths or document bodies in diagnostics.
