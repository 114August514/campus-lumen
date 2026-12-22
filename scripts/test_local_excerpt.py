"""Run with the installed USTC-Know project. No live index or network needed."""
import hashlib
import unittest
from local_excerpt import extract_excerpts


class Excerpts(unittest.TestCase):
    def test_preserves_flattened_cells_and_following_values(self):
        body = ("🎵 排练安排\r\n场地开放时段\r\n星期\r\n开始\r\n结束\r\n"
                "周日\r\n09:00\r\n12:00\r\n请在开始前签到。")
        record = {"document_id": "fixture", "body": body, "title": "排练时间表",
                  "body_sha256": hashlib.sha256(body.encode()).hexdigest(),
                  "source_name": "合成样例", "published_date": None,
                  "source_type": "public_website", "format": "html", "parse_status": "complete"}
        for query in ("场地开放时段", "周日场地什么时候开始开放？"):
            spans = extract_excerpts(record, query)["evidence"]
            self.assertIn("星期\r\n开始\r\n结束\r\n周日\r\n09:00\r\n12:00", spans[0]["quote"])
            for span in spans:
                self.assertEqual(span["quote"], body[span["start"]:span["end"]])


if __name__ == "__main__":
    unittest.main()
