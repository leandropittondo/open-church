"""Convert a Bible JSON in the thiagobodruk/biblia format into the app's format.

Input: [{"abbrev", "name", "chapters": [[verse, ...], ...]}] for the 66 books.
Usage: python3 -I scripts/convert-bible-json.py <nvi.json> public/data/nvi.json
"""

import json
import sys
from pathlib import Path


def main() -> None:
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    books = json.loads(source.read_text(encoding="utf-8-sig"))
    out = [
        {"name": b["name"], "chapters": [[v.strip() for v in ch] for ch in b["chapters"]]}
        for b in books
    ]
    if len(out) != 66:
        raise SystemExit(f"expected 66 books, got {len(out)}")
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(out)} books, {sum(len(c) for b in out for c in b['chapters'])} verses -> {target}")


if __name__ == "__main__":
    main()
