"""Run with the installed USTC-Know project. No live index or network needed."""

import hashlib
import json
import runpy
import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from local_excerpt import extract_excerpts


class Excerpts(unittest.TestCase):
    def test_preserves_flattened_cells_and_following_values(self):
        body = (
            "🎵 排练安排\r\n场地开放时段\r\n星期\r\n开始\r\n结束\r\n"
            "周日\r\n09:00\r\n12:00\r\n请在开始前签到。"
        )
        record = {
            "document_id": "fixture",
            "body": body,
            "title": "排练时间表",
            "body_sha256": hashlib.sha256(body.encode()).hexdigest(),
            "source_name": "合成样例",
            "published_date": None,
            "source_type": "public_website",
            "format": "html",
            "parse_status": "complete",
        }
        for query in ("场地开放时段", "周日场地什么时候开始开放？"):
            spans = extract_excerpts(record, query)["evidence"]
            self.assertIn("星期\r\n开始\r\n结束\r\n周日\r\n09:00\r\n12:00", spans[0]["quote"])
            for span in spans:
                self.assertEqual(span["quote"], body[span["start"] : span["end"]])


class CampusSelection(unittest.TestCase):
    def test_indexed_selection_is_ordered_authorized_and_matches_the_original_urls(self):
        read_rows = runpy.run_path(str(Path(__file__).with_name("know-local.py")))["_rows_by_urls"]
        with TemporaryDirectory() as temp:
            index = Path(temp) / "fixture.sqlite"
            conn = sqlite3.connect(index)
            conn.execute("CREATE TABLE docs(id TEXT PRIMARY KEY, record TEXT, excluded INTEGER)")
            for doc in ("a", "b", "excluded"):
                row = {"canonical_url": "https://example.ustc.edu.cn/" + doc, "document_id": doc}
                conn.execute(
                    "INSERT INTO docs VALUES (?,?,?)", (doc, json.dumps(row), doc == "excluded")
                )
            conn.commit()
            conn.close()
            urls = ["https://example.ustc.edu.cn/b", "https://example.ustc.edu.cn/a"]
            allowed = frozenset(("a", "b"))
            expected = read_rows(index, urls, allowed)
            self.assertEqual(read_rows(index, urls, allowed, ["b", "a"]), expected)
            self.assertEqual([r["document_id"] for r in expected], ["b", "a"])
            with self.assertRaises(ValueError):
                read_rows(index, urls, allowed, ["a", "b"])
            with self.assertRaises(ValueError):
                read_rows(index, urls, frozenset(("a",)), ["b", "a"])
            with self.assertRaises(ValueError):
                read_rows(
                    index,
                    ["https://example.ustc.edu.cn/excluded"],
                    frozenset(("excluded",)),
                    ["excluded"],
                )


if __name__ == "__main__":
    unittest.main()
