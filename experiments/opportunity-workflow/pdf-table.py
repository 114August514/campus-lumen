"""One-off acceptance fixture adapter for a pinned public PDF, outside the app."""

import sys
from hashlib import sha256
from io import BytesIO
from pathlib import Path

import pdfplumber


def extract(path: Path) -> str:
    raw = path.read_bytes()
    if (
        sha256(raw).hexdigest()
        != "54e2df38cd068ff228ea532834da2f022ab41c8d1f28f292302638d76ffa7fc7"
    ):
        raise ValueError("The Westlake PDF differs from the reviewed public version")
    result = []
    numbers = []
    with pdfplumber.open(BytesIO(raw)) as pdf:
        for page in pdf.pages:
            tables = page.extract_tables()
            if len(tables) != 1:
                raise ValueError("Expected one ruled position table per page")
            for index, row in enumerate(tables[0]):
                cells = [" ".join((cell or "").split()) for cell in row]
                if len(cells) != 8 or any("|" in cell for cell in cells):
                    raise ValueError("Ambiguous table layout")
                result.append("| " + " | ".join(cells) + " |")
                if index == 0:
                    result.append("| " + " | ".join(["---"] * 8) + " |")
                else:
                    numbers.append(int(cells[0]))
            result.append("")
    if numbers != list(range(1, 56)):
        raise ValueError("Unexpected position numbers")
    return "\n".join(result).strip()


if __name__ == "__main__":
    print(extract(Path(sys.argv[1])))
