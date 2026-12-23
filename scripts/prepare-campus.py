"""Build a private, local-only Campus Lumen selection from an authorized USTC-Know snapshot.

Run with the independent USTC-Know installation. Never rewrites a source index.
No publication or model grant is created.
"""

import argparse
import json
import os
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from ustc_know.corpus.candidate import to_raw
from ustc_know.corpus.snapshot import build_snapshot, verify_snapshot
from ustc_know.knowledge.index import VERSION, Knowledge, build_knowledge
from ustc_know.retrieval.sqlite import (
    INDEX_VERSION,
    SQLiteRetrieval,
    build_index,
    verify_index,
)


def eligible(row):
    url = urlsplit(row["canonical_url"])
    return (
        row["source_type"] == "public_website"
        and not row["access_note"]
        and row["parse_status"] == "complete"
        and bool(row["body"].strip())
        and url.scheme == "https"
        and (url.hostname or "").endswith(".ustc.edu.cn")
        and not (url.query or url.fragment or url.port)
        and url.username is None
        and url.password is None
    )


def prepare(root, snapshot_id, output):
    if output.resolve().is_relative_to(root.resolve()):
        raise ValueError("Choose a separate local destination")
    source = root / "snapshots" / "full" / snapshot_id
    manifest = verify_snapshot(source)
    index = root / "indexes" / "full" / snapshot_id / (INDEX_VERSION + ".sqlite")
    verify_index(index, manifest)
    engine = SQLiteRetrieval(index, snapshot_id)
    knowledge = Knowledge(
        root / "knowledge" / "full" / snapshot_id / (VERSION + ".json"), manifest, engine
    )
    ids = []
    counts = Counter()
    os.umask(0o077)
    output.mkdir(mode=0o700, parents=True, exist_ok=False)
    # Project before indexing so restricted text cannot affect ranking or counts.
    with TemporaryDirectory(dir=output) as temp:
        raw = Path(temp) / "selection.jsonl"
        with raw.open("w", encoding="utf8") as f:
            for line in (source / "documents.jsonl").read_bytes().splitlines():
                row = json.loads(line)
                if not eligible(row):
                    continue
                if knowledge.rows[row["document_id"]]["body_sha256"] != row["body_sha256"]:
                    raise ValueError("Different knowledge version")
                item = to_raw(row)
                item["content_text"] = row["body"].replace("\r\n", "\n").replace("\r", "\n").strip()
                item["access_note"] = item["parse_note"] = None
                item["parent_page_url"] = None
                ids.append(row["document_id"])
                counts[row["format"]] += 1
                f.write(json.dumps(item, ensure_ascii=False) + "\n")
        local = build_snapshot(raw, output / "snapshots", "full")
    local_index = build_index(local, output / "indexes")
    verify_index(local_index, verify_snapshot(local))
    build_knowledge(local, output / "knowledge")
    receipt = {
        "version": "campus-public-local-v1",
        "snapshot": local.name,
        "allowExternalModel": False,
        "documents": ids,
        "parent": snapshot_id,
    }
    (output / "lumen.json").write_text(json.dumps(receipt))
    print(
        json.dumps(
            {
                "snapshot": local.name,
                "input": manifest["document_count"],
                "eligible": len(ids),
                "formats": counts,
                "sources": verify_snapshot(local)["source_count"],
            }
        )
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("root", type=Path)
    cli.add_argument("snapshot_id")
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    prepare(args.root, args.snapshot_id, args.output)
