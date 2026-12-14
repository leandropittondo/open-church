import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Agenda } from "./components/Agenda";
import { BiblePicker } from "./components/BiblePicker";
import { RemoteButton } from "./components/RemoteButton";
import { ServicePanel } from "./components/ServicePanel";
import { SongLibrary } from "./components/SongLibrary";
import { type Live, Stage } from "./components/Stage";
import {
  type Book,
  type Reading,
  type Slide,
  loadBible,
  readingSlides,
  readingTitle,
  songSlides,
} from "./lib/data";
import {
  answerReady,
  closeProjector,
  listenProjector,
  isProjectorOpen,
  openProjector,
  sendToProjector,
} from "./lib/projector";
import { useSongLibrary } from "./lib/songs";
import { itemKey, itemKind, itemTitle } from "./lib/items";
import { type RemoteCommand, type RemoteInfo, listenRemote, publishRemoteState, startRemote } from "./lib/remote";
import { type Service, type ServiceItem, formatDate, uid, useServices } from "./lib/store";

type Selection =
  { kind: "song"; songId: string } | { kind: "reading"; reading: Reading };
type Tab = "agenda" | "songs" | "bible";

function selectionKey(s: Selection): string {
  return s.kind === "song"
    ? `song:${s.songId}`
    : `reading:${s.reading.book}:${s.reading.chapter}:${s.reading.from}:${s.reading.to}`;
}

function extendReading(books: Book[], r: Reading, delta: number): Reading | null {
  const chapters = books[r.book]?.chapters ?? [];
  if (delta > 0) {
    if (r.to < (chapters[r.chapter - 1]?.length ?? 0)) return { ...r, to: r.to + 1 };
    if (r.chapter < chapters.length) return { ...r, chapter: r.chapter + 1, from: 1, to: 1 };
  } else {
    if (r.from > 1) return { ...r, from: r.from - 1 };
    if (r.chapter > 1) {
      const last = chapters[r.chapter - 2].length;
      return { ...r, chapter: r.chapter - 1, from: last, to: last };
    }
  }
  return null;
}

function fromItem(item: ServiceItem): Selection | null {
  if (item.kind === "song") return { kind: "song", songId: item.songId };
  if (item.kind === "reading") return { kind: "reading", reading: item };
  return null;
}

export default function App() {
  const library = useSongLibrary();
  const songs = library.songs;
  const [books, setBooks] = useState<Book[] | null>(null);
  const [services, setServices] = useServices();
  const [activeId, setActiveId] = useState(() => services[0].id);
  const [tab, setTab] = useState<Tab>("songs");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [bibleReading, setBibleReading] = useState<Reading | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [blank, setBlank] = useState(false);
  const [projectorOpen, setProjectorOpen] = useState(false);

  useEffect(() => {
    void loadBible().then(setBooks);
    return answerReady();
  }, []);

  useEffect(() => {
    const check = () => void isProjectorOpen().then(setProjectorOpen);
    check();
    const timer = setInterval(check, 1500);
    return () => clearInterval(timer);
  }, []);

  const songsById = useMemo(
    () => new Map((songs ?? []).map((s) => [s.id, s])),
    [songs],
  );

  const resolve = useCallback(
    (s: Selection | null): { title: string; slides: Slide[] } | null => {
      if (!s) return null;
      if (s.kind === "song") {
        const song = songsById.get(s.songId);
        return song ? { title: song.title, slides: songSlides(song) } : null;
      }
      return books
        ? {
            title: readingTitle(books, s.reading),
            slides: readingSlides(books, s.reading),
          }
        : null;
    },
    [songsById, books],
  );

  const current = resolve(selection);
  const selectedKey = selection ? selectionKey(selection) : null;

  const show = useCallback(
    async (next: Live | null, nextBlank = blank) => {
      setLive(next);
      if (next && !(await isProjectorOpen())) {
        await openProjector().catch((e) => console.error("projector", e));
        setProjectorOpen(true);
      }
      const slide = next?.slides[next.index];
      sendToProjector(
        slide && !nextBlank ? { type: "show", slide } : { type: "clear" },
      );
    },
    [blank],
  );

  const present = useCallback(
    (s: Selection, index = 0) => {
      const data = resolve(s);
      if (!data || !data.slides.length) return;
      // A focused text field (e.g. the song search) would swallow the arrow keys.
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      setSelection(s);
      void show({
        key: selectionKey(s),
        title: data.title,
        slides: data.slides,
        index,
      });
    },
    [resolve, show],
  );

  const step = useCallback(
    (delta: number) => {
      if (!live) return;
      const target = live.index + delta;
      // A reading continues past its range: next/previous verse, then the next/previous chapter.
      if ((target < 0 || target >= live.slides.length) && selection?.kind === "reading" && selectionKey(selection) === live.key && books) {
        const next = extendReading(books, selection.reading, delta);
        if (next) {
          const count = next.to - next.from + 1;
          const sameChapter = next.chapter === selection.reading.chapter;
          setBibleReading(next);
          present({ kind: "reading", reading: next }, delta > 0 ? (sameChapter ? count - 1 : 0) : 0);
        }
        return;
      }
      const index = Math.min(Math.max(target, 0), live.slides.length - 1);
      if (index !== live.index) void show({ ...live, index });
    },
    [live, show, selection, books, present],
  );

  const toggleBlank = useCallback(() => {
    const next = !blank;
    setBlank(next);
    void show(live, next);
  }, [blank, live, show]);

  /** Esc: ends the presentation and closes the projector window. */
  const stop = useCallback(async () => {
    setLive(null);
    setBlank(false);
    sendToProjector({ type: "clear" });
    await closeProjector();
    setProjectorOpen(false);
  }, []);

  // Keep the live slides in step with edits to the song on screen.
  useEffect(() => {
    if (!live?.key.startsWith("song:")) return;
    const song = songsById.get(live.key.slice(5));
    if (!song) return;
    const slides = songSlides(song);
    if (slides.length === live.slides.length && slides.every((sl, i) => sl.text === live.slides[i].text && sl.caption === live.slides[i].caption) && song.title === live.title) return;
    void show({ ...live, title: song.title, slides, index: Math.min(live.index, Math.max(slides.length - 1, 0)) });
  }, [songsById]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleKey = useCallback(
    (key: string): boolean => {
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(key)) step(1);
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(key)) step(-1);
      else if (key === "b" || key === "B" || key === ".") toggleBlank();
      else if (key === "Escape") void stop();
      else return false;
      return true;
    },
    [step, toggleBlank, stop],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select")) return;
      if (handleKey(e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    // Keys pressed while the projector window has focus.
    const unlisten = listenProjector((m) => {
      if (m.type === "key") handleKey(m.key);
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      unlisten();
    };
  }, [handleKey]);

  const service = services.find((s) => s.id === activeId) ?? services[0];
  const updateService = (fn: (s: Service) => Service) =>
    setServices((prev) => prev.map((s) => (s.id === service.id ? fn(s) : s)));

  const addItem = (item: ServiceItem) => updateService((s) => ({ ...s, items: [...s.items, item] }));

  // Phone remote: publish the state the phone shows and run the commands it sends.
  const [remoteInfo, setRemoteInfo] = useState<RemoteInfo | null>(null);
  useEffect(() => {
    void startRemote().then(setRemoteInfo).catch((e) => console.error("remote", e));
  }, []);

  useEffect(() => {
    const slide = live?.slides[live.index];
    publishRemoteState({
      projectorOpen,
      blank,
      live: live && slide
        ? { title: live.title, index: live.index, total: live.slides.length, text: slide.text, caption: slide.caption }
        : null,
      slides: live?.slides.map((sl, i) => ({ label: sl.label || `${i + 1}`, text: sl.text })) ?? [],
      service: {
        name: service.name,
        date: formatDate(service.date),
        time: service.time,
        items: service.items.map((item) => ({
          title: itemTitle(item, songsById, books),
          kind: itemKind(item),
          person: item.person,
          presentable: item.kind !== "step",
          live: live?.key === itemKey(item),
        })),
      },
    });
  }, [live, blank, projectorOpen, service, songsById, books]);

  const onRemote = useRef<(c: RemoteCommand) => void>(() => {});
  onRemote.current = (c) => {
    if (c.action === "next") step(1);
    else if (c.action === "prev") step(-1);
    else if (c.action === "blank") toggleBlank();
    else if (c.action === "stop") void stop();
    else if (c.action === "goto" && live) void show({ ...live, index: Math.min(Math.max(c.index, 0), live.slides.length - 1) });
    else if (c.action === "present") {
      const item = service.items[c.item];
      const sel = item && fromItem(item);
      if (sel) present(sel);
    }
  };
  useEffect(() => listenRemote((c) => onRemote.current(c)), []);

  const toggleProjector = async () => {
    if (projectorOpen) await closeProjector();
    else await openProjector();
    setProjectorOpen(await isProjectorOpen());
    sendToProjector(
      live && !blank
        ? { type: "show", slide: live.slides[live.index] }
        : { type: "clear" },
    );
  };

  return (
    <div className="app">
      <header className="titlebar" data-tauri-drag-region>
        <span className="brand" data-tauri-drag-region>
          Open Church
        </span>
        <span className="titlebar-right" data-tauri-drag-region>
          <span className="titlebar-status" data-tauri-drag-region>
            {projectorOpen ? "Projeção aberta" : "Projeção fechada"}
            {blank && " · Tela preta"}
          </span>
          <RemoteButton info={remoteInfo} />
        </span>
      </header>

      <ServicePanel
        service={service}
        services={services}
        update={updateService}
        setActiveId={setActiveId}
        songsById={songsById}
        books={books}
        selectedKey={selectedKey}
        liveKey={live?.key ?? null}
        onSelect={(item) => {
          const s = fromItem(item);
          if (!s) return;
          setSelection(s);
          if (s.kind === "reading") setBibleReading(s.reading);
        }}
        onPresent={(item) => {
          const s = fromItem(item);
          if (s) present(s);
        }}
      />

      <main className="library">
        <div className="tabs">
          <button
            className={`tab ${tab === "agenda" ? "is-active" : ""}`}
            onClick={() => setTab("agenda")}
          >
            Agenda
          </button>
          <button
            className={`tab ${tab === "songs" ? "is-active" : ""}`}
            onClick={() => setTab("songs")}
          >
            Músicas
          </button>
          <button
            className={`tab ${tab === "bible" ? "is-active" : ""}`}
            onClick={() => setTab("bible")}
          >
            Bíblia ARA
          </button>
        </div>
        {tab === "agenda" ? (
          <Agenda
            services={services}
            setServices={setServices}
            activeId={service.id}
            setActiveId={setActiveId}
            songsById={songsById}
            books={books}
          />
        ) : tab === "songs" ? (
          <SongLibrary
            songs={songs}
            selectedKey={selectedKey}
            liveKey={live?.key ?? null}
            onSelect={(song) => setSelection({ kind: "song", songId: song.id })}
            onPresent={(song) => present({ kind: "song", songId: song.id })}
            onAdd={(song) =>
              addItem({ key: uid(), kind: "song", songId: song.id })
            }
            onSave={library.save}
            onDelete={library.remove}
            onRevert={library.revert}
            status={library.status}
          />
        ) : (
          <BiblePicker
            books={books}
            reading={bibleReading}
            onChange={(reading) => {
              setBibleReading(reading);
              setSelection({ kind: "reading", reading });
            }}
            onPresent={(reading) => {
              setBibleReading(reading);
              present({ kind: "reading", reading });
            }}
            onAdd={(reading) =>
              addItem({ key: uid(), kind: "reading", ...reading })
            }
          />
        )}
      </main>

      <Stage
        title={current?.title ?? null}
        slides={current?.slides ?? []}
        selectedKey={selectedKey}
        live={live}
        blank={blank}
        projectorOpen={projectorOpen}
        onGoLive={(index) => selection && present(selection, index)}
        onStep={step}
        onToggleBlank={toggleBlank}
        onToggleProjector={() => void toggleProjector()}
      />
    </div>
  );
}

