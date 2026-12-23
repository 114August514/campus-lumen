"""Local, short-lived document conversion. Uses the installed Know parsers, never a model."""

import hashlib
import json
import sys
import tempfile
from pathlib import Path

from local_excerpt import extract_excerpts
from ustc_know.knowledge.parsing import Budget, parse_file


def run():
    if sys.argv[1] == "extract":
        data = json.load(sys.stdin)
        output = []
        limit = 3 if len(data["files"]) > 2 else 4
        for d in data["files"]:
            text = d["text"]
            sha = hashlib.sha256(text.encode("utf-8")).hexdigest()
            if sha != d["versionId"]:
                raise ValueError("changed text")
            row = {
                "body": text,
                "document_id": sha,
                "body_sha256": sha,
                "source_name": "本机文件",
                "source_type": "local_import",
                "title": d["title"],
                "published_date": None,
                "format": d["format"],
                "parse_status": d["status"],
            }
            output.append(extract_excerpts(row, data["question"], max_items=limit))
        return output
    fmt = sys.argv[1]
    if fmt not in ("pdf", "docx", "pptx", "xlsx", "txt", "md", "csv"):
        raise ValueError("unsupported")
    raw = sys.stdin.buffer.read(10 * 1024 * 1024 + 1)
    if not raw or len(raw) > 10 * 1024 * 1024:
        raise ValueError("size")
    if fmt in ("txt", "md", "csv"):
        body = raw.decode("utf-8-sig")
        if "\x00" in body:
            raise ValueError("binary")
        status = "partial" if len(body) > 120000 else "complete"
        body = body[:120000]
    else:
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / ("document." + fmt)
            path.write_bytes(raw)
            parsed = parse_file(
                path, fmt, Budget(chars=120000, bytes=10485760, seconds=30, ocr_pages=3)
            )
            body, status = parsed.body, parsed.status
    if not body.strip() or status not in ("complete", "partial"):
        raise ValueError("no text")
    return {"text": body, "status": status, "versionId": hashlib.sha256(body.encode()).hexdigest()}


if __name__ == "__main__":
    try:
        print(json.dumps(run(), ensure_ascii=False))
    except Exception:
        sys.exit(1)
