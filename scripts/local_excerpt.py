"""Thin local-only adapter reusing USTC-Know primitives and SQLite FTS5 BM25.

No custom tokenizers, custom stopword lists, or hand-tuned scoring rules.
Every returned excerpt is strictly verified via ustc_know.knowledge.evidence.check_evidence.
"""

from __future__ import annotations

import re
import sqlite3
from contextlib import closing
from dataclasses import replace

from ustc_know.knowledge.answer import STOP, candidate_windows
from ustc_know.knowledge.answer import answer as native_answer
from ustc_know.knowledge.evidence import Evidence, check_evidence, clean, paragraphs
from ustc_know.knowledge.extract import extract as extract_knowledge
from ustc_know.retrieval.analyzer import fts_token, normalize, terms

_EXT_SUFFIX = re.compile(r"\.(?:pdf|docx?|xlsx?|pptx?|html?|txt|csv|md)$", re.IGNORECASE)


def _query_terms(question: str) -> list[str]:
    """Reuse USTC-Know's analyzer terms() and native STOP set."""
    return list(dict.fromkeys(t for t in terms(question) if len(t) >= 2 and t not in STOP))


def _fts_phrase(token: str) -> str:
    return '"' + fts_token(token).replace('"', '""') + '"'


def _context_windows(record):
    """Group adjacent physical lines before ranking. Keep exact offsets including line breaks."""
    body = record["body"]
    block = None
    title = normalize(record.get("title", ""))
    for line in candidate_windows(record, 400):
        # Repeated page headers are often a shorter copy of the document title.
        if title.startswith(normalize(line.quote)) and len(line.quote) > 1:
            continue
        if block:
            # A wrapped line, a skipped heading or a new long paragraph starts a new block.
            gap = body[block.end : line.start]
            if (
                line.start >= block.end
                and not gap.strip()
                and len(block.quote) < 180
                and line.end - block.start <= 400
            ):
                block = replace(block, end=line.end, quote=body[block.start : line.end])
                continue
            yield block
        block = line
    if block:
        yield block


def _verified(record, spans):
    # Know verifies individual physical lines; a block spans multiple lines.
    for e in spans:
        lines = re.findall(r"[^\r\n]*(?:\r\n|\r|\n|$)", e.quote)
        offset = e.start
        for i, line in enumerate(lines):
            text = line.rstrip("\r\n")
            if text and not check_evidence(
                record,
                Evidence(
                    e.document_id, e.body_sha256, e.paragraph + i, offset, offset + len(text), text
                ),
            ):
                raise ValueError("invalid citation")
            offset += len(line)
        if record["body"][e.start : e.end] != e.quote:
            raise ValueError("invalid block")
    return [e.__dict__ for e in spans]


def _bm25_windows(record: dict, question: str, max_items: int) -> list[dict]:
    """Rank USTC-Know candidate_windows with standard SQLite FTS5 BM25 over USTC-Know terms()."""
    raw_terms = _query_terms(question)
    if not raw_terms:
        return []
    windows = list(_context_windows(record))
    if not windows:
        return []

    expr = " OR ".join(_fts_phrase(t) for t in raw_terms[:48])
    win_terms: list[set[str]] = []
    with closing(sqlite3.connect(":memory:")) as conn:
        conn.execute("CREATE VIRTUAL TABLE win USING fts5(body, tokenize='unicode61')")
        rows_to_insert = []
        for i, e in enumerate(windows):
            t_list = terms(clean(e.quote))
            win_terms.append(set(t_list))
            rows_to_insert.append((i, " ".join(map(fts_token, t_list))))
        conn.executemany("INSERT INTO win(rowid, body) VALUES (?, ?)", rows_to_insert)
        rows = conn.execute(
            "SELECT rowid FROM win WHERE win MATCH ? ORDER BY bm25(win) LIMIT ?",
            (expr, max_items * 6),
        ).fetchall()

    # Guard against single incidental bigram false positives on multi-term questions
    # (e.g. an unrelated query matching only one generic term like "要求").
    q_set = set(raw_terms)
    min_hits = 2 if len(q_set) >= 4 else 1

    selected = []
    for (idx,) in rows:
        e = windows[idx]
        if len(q_set & win_terms[idx]) < min_hits:
            continue
        if any(e.quote == x.quote or (e.start < x.end and x.start < e.end) for x in selected):
            continue
        selected.append(e)
        if len(selected) >= max_items:
            break
    return _verified(record, selected)


def extract_excerpts(record: dict, question: str, *, knowledge=None, max_items: int = 4) -> dict:
    """Try strict USTC-Know native answer first; fall back to standard SQLite FTS5 BM25.

    Clearly distinguishes strict native coverage ("full") from BM25 partial recall ("partial").
    """
    q_text = (question or "").strip()
    if not q_text:
        return {"evidence": [], "coverage": "none", "missing": []}

    know = knowledge if knowledge is not None else extract_knowledge(record)
    native = native_answer(record, q_text, knowledge=know)
    if native.get("evidence"):
        # Even a strict match may be just a heading in a flattened table.
        anchors = native["evidence"]
        spans = [
            e
            for e in _context_windows(record)
            if any(e.start <= a["start"] and a["end"] <= e.end for a in anchors)
        ]
        cov = native.get("coverage")
        return {
            "evidence": _verified(record, spans[:max_items]) or anchors[:max_items],
            "coverage": cov if cov in ("full", "multi_part", "partial", "none") else "full",
            "missing": [str(m) for m in (native.get("missing") or [])][:8],
        }

    ranked = _bm25_windows(record, q_text, max_items)
    if not ranked:
        return {"evidence": [], "coverage": "none", "missing": []}
    return {
        "evidence": ranked,
        "coverage": "partial",
        "missing": [],
    }


def fts_fallback_ids(
    engine, query: str, limit: int, allowed_ids: frozenset[str] | None = None
) -> tuple[int, list[str]]:
    """Query the existing USTC-Know SQLite FTS5 index with OR BM25 strictly over allowed_ids."""
    raw_terms = _query_terms(query)
    if not raw_terms:
        return 0, []
    expr = " OR ".join(_fts_phrase(t) for t in raw_terms[:48])
    with closing(
        sqlite3.connect(engine.path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)
    ) as conn:
        rows = conn.execute(
            "SELECT d.id FROM lex JOIN docs d ON lex.rowid=d.rowid "
            "WHERE d.excluded=0 AND lex MATCH ? ORDER BY bm25(lex, 5.0, 1.0), d.id",
            (expr,),
        ).fetchall()
    authorized = (
        [r[0] for r in rows] if allowed_ids is None else [r[0] for r in rows if r[0] in allowed_ids]
    )
    return len(authorized), authorized[:limit]


def canonical_title_key(title: str) -> str:
    """Normalize title and strip file extension so .doc/.pdf copies of the same guide collapse."""
    return normalize(_EXT_SUFFIX.sub("", title or ""))


def readable_title(row: dict, repeated_titles: set[str] | None = None) -> str:
    """Derive a concrete title lead when raw title is blank, equals source_name, or repeats across docs."""
    raw_title = " ".join((row.get("title") or "").split())
    source = " ".join((row.get("source_name") or "").split())
    norm_title = normalize(raw_title)
    is_generic = (
        not norm_title
        or norm_title == normalize(source)
        or (repeated_titles is not None and norm_title in repeated_titles)
    )
    if not is_generic:
        return raw_title
    for e in paragraphs(row):
        line = " ".join(clean(e.quote).split()).strip(" -–—|·•:：")
        norm_line = normalize(line)
        if len(line) < 10 or norm_line == norm_title or norm_line == normalize(source):
            continue
        lead = line[:64].rstrip("，,；;：:") + ("…" if len(line) > 64 else "")
        return f"{raw_title} · {lead}" if raw_title else lead
    return raw_title or source or "未命名校内资料"
