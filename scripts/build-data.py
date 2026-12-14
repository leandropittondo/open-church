"""Convert a Holyrics song export and the ARA SQLite into the app's JSON data.

Usage: python3 -I scripts/build-data.py <holyrics.json> <ARA.sqlite> <out-dir>
"""

import json
import re
import sqlite3
import sys
from pathlib import Path

LABELS = {"verse": "Estrofe", "versus": "Estrofe", "chorus": "Coro", "other": "Parte"}


def label(description: str) -> str:
    match = re.match(r"(\w+)\s*(\d*)", description.strip())
    if not match:
        return ""
    name = LABELS.get(match.group(1).lower(), match.group(1))
    return f"{name} {match.group(2)}".strip()


def songs(path: Path) -> list:
    out = []
    for song in json.loads(path.read_text(encoding="utf-8")):
        parts = [
            {"label": label(p.get("description") or ""), "text": p["text"].strip()}
            for p in song["lyrics"]["paragraphs"]
            if p.get("text", "").strip()
        ]
        if not parts:
            continue
        out.append(
            {
                "id": str(song["id"]),
                "title": song["title"].strip(),
                "artist": (song.get("artist") or "").strip(),
                "parts": parts,
            }
        )
    out.sort(key=lambda s: s["title"].casefold())
    return out


def bible(path: Path) -> list:
    db = sqlite3.connect(path)
    books = db.execute("select id, name from book order by id").fetchall()
    out = []
    for book_id, name in books:
        chapters: list[list[str]] = []
        rows = db.execute(
            "select chapter, verse, text from verse where book_id = ? order by chapter, verse",
            (book_id,),
        )
        for chapter, verse, text in rows:
            while len(chapters) < chapter:
                chapters.append([])
            verses = chapters[chapter - 1]
            while len(verses) < verse - 1:
                verses.append("")
            verses.append(text.strip())
        out.append({"name": name, "chapters": chapters})
    return out


def main() -> None:
    holyrics, ara, out_dir = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    out_dir.mkdir(parents=True, exist_ok=True)
    s = songs(holyrics)
    b = bible(ara)
    (out_dir / "songs.json").write_text(json.dumps(s, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (out_dir / "ara.json").write_text(json.dumps(b, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    verses = sum(len(c) for book in b for c in book["chapters"])
    print(f"songs: {len(s)}  books: {len(b)}  verses: {verses}")


if __name__ == "__main__":
    main()
