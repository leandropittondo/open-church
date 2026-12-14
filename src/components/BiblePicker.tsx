import { Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  type Book,
  type Reading,
  parseReference,
  readingTitle,
} from "../lib/data";

type Props = {
  books: Book[] | null;
  reading: Reading | null;
  onChange: (reading: Reading) => void;
  onPresent: (reading: Reading) => void;
  onAdd: (reading: Reading) => void;
};

const OLD_TESTAMENT = 39;

export function BiblePicker({
  books,
  reading,
  onChange,
  onPresent,
  onAdd,
}: Props) {
  const [query, setQuery] = useState("");
  const [book, setBook] = useState(reading?.book ?? 42);
  const [chapter, setChapter] = useState(reading?.chapter ?? 3);
  const [anchor, setAnchor] = useState<number | null>(null);
  const verseList = useRef<HTMLDivElement>(null);
  const bookList = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bookList.current?.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
  }, [book, books]);

  useEffect(() => {
    if (!reading) return;
    setBook(reading.book);
    setChapter(reading.chapter);
    verseList.current
      ?.querySelector<HTMLElement>(`[data-verse="${reading.from}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [reading]);

  if (!books) return <p className="empty">Carregando a Bíblia…</p>;
  if (!books.length)
    return (
      <p className="empty">
        Nenhuma Bíblia instalada. Gere public/data/ara.json com scripts/build-data.py (veja o README).
      </p>
    );

  const verses = books[book].chapters[chapter - 1] ?? [];
  const parsed = query.trim() ? parseReference(books, query) : null;
  const selected = (v: number) =>
    reading &&
    reading.book === book &&
    reading.chapter === chapter &&
    v >= reading.from &&
    v <= reading.to;

  const pickVerse = (v: number, extend: boolean) => {
    if (extend && anchor !== null) {
      onChange({
        book,
        chapter,
        from: Math.min(anchor, v),
        to: Math.max(anchor, v),
      });
    } else {
      setAnchor(v);
      onChange({ book, chapter, from: v, to: v });
    }
  };

  const pickChapter = (c: number) => {
    setChapter(c);
    setAnchor(null);
    verseList.current?.scrollTo({ top: 0 });
  };

  return (
    <div className="library-pane">
      <label className="search">
        <Search size={15} />
        <input
          value={query}
          placeholder="Referência: Jo 3:16-18, Sl 23, 1Co 13"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && parsed) {
              setAnchor(parsed.from);
              onChange(parsed);
              if (e.metaKey || e.ctrlKey) onPresent(parsed);
            }
          }}
        />
        {parsed && (
          <span className="count">{readingTitle(books, parsed)} ↵</span>
        )}
      </label>

      <div className="bible-grid">
        <div className="bible-books" ref={bookList}>
          {books.map((b, i) => (
            <div key={b.name}>
              {(i === 0 || i === OLD_TESTAMENT) && (
                <div className="eyebrow group">
                  {i === 0 ? "Antigo Testamento" : "Novo Testamento"}
                </div>
              )}
              <button
                className={`list-btn ${i === book ? "is-selected" : ""}`}
                onClick={() => {
                  setBook(i);
                  pickChapter(1);
                }}
              >
                {b.name}
              </button>
            </div>
          ))}
        </div>

        <div className="bible-chapters">
          <div className="eyebrow group">Capítulo</div>
          <div className="chapter-grid">
            {books[book].chapters.map((_, i) => (
              <button
                key={i}
                className={`chip ${i + 1 === chapter ? "is-selected" : ""}`}
                onClick={() => pickChapter(i + 1)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="bible-verses" ref={verseList}>
          <div className="eyebrow group">
            {books[book].name} {chapter} · clique para selecionar, Shift+clique
            para intervalo
          </div>
          {verses.map((text, i) => (
            <div
              key={i}
              data-verse={i + 1}
              className={`verse-row ${selected(i + 1) ? "is-selected" : ""}`}
              onClick={(e) => pickVerse(i + 1, e.shiftKey)}
              onDoubleClick={() =>
                onPresent({ book, chapter, from: i + 1, to: i + 1 })
              }
            >
              <span className="verse-num">{i + 1}</span>
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>

      {reading && (
        <div className="bible-footer">
          <span className="item-title">{readingTitle(books, reading)}</span>
          <div className="row-actions">
            <button className="btn" onClick={() => onAdd(reading)}>
              <Plus size={14} /> Adicionar ao culto
            </button>
            <button className="btn primary" onClick={() => onPresent(reading)}>
              Exibir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
