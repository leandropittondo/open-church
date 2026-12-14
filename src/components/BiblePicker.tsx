import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  type Book,
  type Reading,
  isReferenceQuery,
  parseReference,
  readingTitle,
  searchVerses,
  versionLabel,
  versionOf,
} from "../lib/data";
import { DRAG_TYPE } from "./ServicePanel";

type Props = {
  books: Book[] | null;
  versions: readonly { id: string; label: string }[];
  version: string;
  onVersion: (id: string) => void;
  reading: Reading | null;
  onChange: (reading: Reading) => void;
  onPresent: (reading: Reading) => void;
  onAdd: (reading: Reading) => void;
};

type View = { book: number; chapter: number };

/** One search field: a reference ("jo 3:16", "sl 23") opens that chapter, any other text searches the verses. */
export function BiblePicker(props: Props) {
  const { books, versions, version, reading } = props;
  // Every reading picked here carries the version being shown.
  const withVersion = (r: Reading): Reading => ({ ...r, version });
  const onChange = (r: Reading) => props.onChange(withVersion(r));
  const onPresent = (r: Reading) => props.onPresent(withVersion(r));
  const onAdd = (r: Reading) => props.onAdd(withVersion(r));
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>(() =>
    reading ? { book: reading.book, chapter: reading.chapter } : { book: 42, chapter: 3 },
  );
  const [anchor, setAnchor] = useState<number | null>(null);
  const verseList = useRef<HTMLDivElement>(null);
  const deferred = useDeferredValue(query);

  const parsed = books && query.trim() && isReferenceQuery(books, query) ? parseReference(books, query) : null;
  const wordSearch = !!books && deferred.trim().length >= 3 && !isReferenceQuery(books, deferred);
  const hits = useMemo(
    () => (books && wordSearch ? searchVerses(books, deferred) : []),
    [books, deferred, wordSearch],
  );

  // A reference typed in the field moves the chapter view as you type.
  useEffect(() => {
    if (parsed) setView({ book: parsed.book, chapter: parsed.chapter });
  }, [parsed?.book, parsed?.chapter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Follow the reading when it changes elsewhere (arrow keys past the end of a chapter, a service item).
  useEffect(() => {
    if (!reading) return;
    setView({ book: reading.book, chapter: reading.chapter });
    verseList.current
      ?.querySelector<HTMLElement>(`[data-verse="${reading.from}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [reading]);

  useEffect(() => {
    if (!parsed) return;
    verseList.current
      ?.querySelector<HTMLElement>(`[data-verse="${parsed.from}"]`)
      ?.scrollIntoView({ block: "start" });
  }, [parsed?.book, parsed?.chapter, parsed?.from]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!books) return <p className="empty">Carregando a Bíblia…</p>;
  if (!books.length)
    return (
      <p className="empty">
        Nenhuma Bíblia instalada. Gere public/data/ara.json com scripts/build-data.py (veja o README).
      </p>
    );

  const verses = books[view.book].chapters[view.chapter - 1] ?? [];
  const chapterCount = books[view.book].chapters.length;
  const isSelected = (v: number) =>
    !!reading &&
    versionOf(reading) === version &&
    reading.book === view.book &&
    reading.chapter === view.chapter &&
    v >= reading.from &&
    v <= reading.to;

  const pickVerse = (v: number, extend: boolean) => {
    const base = { book: view.book, chapter: view.chapter };
    if (extend && anchor !== null) {
      onChange({ ...base, from: Math.min(anchor, v), to: Math.max(anchor, v) });
    } else {
      setAnchor(v);
      onChange({ ...base, from: v, to: v });
    }
  };

  const dragReading = (e: React.DragEvent, r: Reading) => {
    e.dataTransfer.effectAllowed = "copy";
    const { book, chapter, from, to } = r;
    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ kind: "reading", book, chapter, from, to, version }));
  };

  const goChapter = (delta: number) => {
    const chapter = view.chapter + delta;
    if (chapter < 1 || chapter > chapterCount) return;
    setView({ ...view, chapter });
    setQuery("");
    setAnchor(null);
    verseList.current?.scrollTo({ top: 0 });
  };

  const showHits = wordSearch && query.trim().length >= 3;

  return (
    <div className="library-pane">
      <div className="library-head">
        <label className="search">
          <Search size={15} />
          <input
            autoFocus
            value={query}
            placeholder="Jo 3:16, Jo 1.3- (até o fim), Sl 23 ou uma palavra"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.stopPropagation();
                setQuery("");
              }
              if (e.key === "Enter" && parsed) {
                setAnchor(parsed.from);
                onChange(parsed);
                if (e.metaKey || e.ctrlKey) onPresent(parsed);
              }
            }}
          />
          {parsed ? (
            <span className="count">{readingTitle(books, parsed)} ↵</span>
          ) : showHits ? (
            <span className="count">{hits.length === 60 ? "60+" : hits.length}</span>
          ) : null}
        </label>
        {versions.length > 1 && (
          <div className="segmented" role="group" aria-label="Versão da Bíblia">
            {versions.map((v) => (
              <button
                key={v.id}
                className={v.id === version ? "is-active" : ""}
                onClick={() => props.onVersion(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {showHits ? (
        <div className="verse-list" ref={verseList}>
          {hits.length === 0 && <p className="empty">Nenhum versículo encontrado.</p>}
          {hits.map((hit) => (
            <div
              key={`${hit.book}:${hit.chapter}:${hit.from}`}
              className="verse-row is-hit"
              onClick={() => {
                setQuery("");
                setAnchor(hit.from);
                onChange(hit);
              }}
              onDoubleClick={() => onPresent(hit)}
              draggable
              onDragStart={(e) => dragReading(e, hit)}
            >
              <span className="verse-ref">{readingTitle(books, hit)}</span>
              <span>{hit.text}</span>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="chapter-head">
            <span className="item-title">
              {books[view.book].name} {view.chapter}
            </span>
            <span className="row-actions">
              <span className="hint">Shift+clique seleciona um intervalo</span>
              <button
                className="icon-btn"
                title="Capítulo anterior"
                disabled={view.chapter <= 1}
                onClick={() => goChapter(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="icon-btn"
                title="Próximo capítulo"
                disabled={view.chapter >= chapterCount}
                onClick={() => goChapter(1)}
              >
                <ChevronRight size={16} />
              </button>
            </span>
          </div>
          <div className="verse-list" ref={verseList}>
            {verses.map((text, i) => (
              <div
                key={i}
                data-verse={i + 1}
                className={`verse-row ${isSelected(i + 1) ? "is-selected" : ""}`}
                onClick={(e) => pickVerse(i + 1, e.shiftKey)}
                onDoubleClick={() =>
                  onPresent({ book: view.book, chapter: view.chapter, from: i + 1, to: i + 1 })
                }
                draggable
                onDragStart={(e) =>
                  // Dragging a verse inside the selection drags the whole selected range.
                  dragReading(
                    e,
                    isSelected(i + 1) && reading
                      ? reading
                      : { book: view.book, chapter: view.chapter, from: i + 1, to: i + 1 },
                  )
                }
              >
                <span className="verse-num">{i + 1}</span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {reading && (
        <div className="pane-footer">
          <span className="item-title">
            {readingTitle(books, reading)} · {versionLabel(reading)}
          </span>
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
