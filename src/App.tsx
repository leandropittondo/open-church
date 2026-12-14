import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Agenda } from "./components/Agenda";
import { BiblePicker } from "./components/BiblePicker";
import { DocumentsPane } from "./components/DocumentsPane";
import { OrderImport } from "./components/OrderImport";
import { RemoteButton } from "./components/RemoteButton";
import { ServicePanel } from "./components/ServicePanel";
import { SongLibrary } from "./components/SongLibrary";
import { type Live, Stage } from "./components/Stage";
import {
  type Book,
  type Reading,
  type Slide,
  BIBLE_VERSIONS,
  loadBible,
  readingKey,
  versionLabel,
  versionOf,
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
import { type Doc, type DocRef, docRefTitle, docSlides, findSection, loadDocuments } from "./lib/documents";
import { loadImage, saveImage } from "./lib/images";
import { useSongLibrary } from "./lib/songs";
import { itemKey, itemKind, itemTitle } from "./lib/items";
import { type RemoteCommand, type RemoteInfo, listenRemote, publishRemoteState, startRemote } from "./lib/remote";
import { type Service, type ServiceItem, formatDate, uid, useServices } from "./lib/store";

type Selection =
  | { kind: "song"; songId: string }
  | { kind: "reading"; reading: Reading }
  | { kind: "image"; imageId: string; title: string }
  | { kind: "document"; docId: string; ref: string };
type Tab = "agenda" | "songs" | "bible" | "docs";

function selectionKey(s: Selection): string {
  if (s.kind === "song") return `song:${s.songId}`;
  if (s.kind === "image") return `image:${s.imageId}`;
  if (s.kind === "document") return `doc:${s.docId}:${s.ref}`;
  return readingKey(s.reading);
}

/** One more verse before or after the reading, within its chapter: the arrows never cross into another chapter. */
function extendReading(books: Book[], r: Reading, delta: number): Reading | null {
  const count = books[r.book]?.chapters[r.chapter - 1]?.length ?? 0;
  if (delta > 0 && r.to < count) return { ...r, to: r.to + 1 };
  if (delta < 0 && r.from > 1) return { ...r, from: r.from - 1 };
  return null;
}

function fromItem(item: ServiceItem): Selection | null {
  if (item.kind === "song") return { kind: "song", songId: item.songId };
  if (item.kind === "reading") return { kind: "reading", reading: item };
  if (item.kind === "image") return { kind: "image", imageId: item.imageId, title: item.title };
  if (item.kind === "document") return { kind: "document", docId: item.docId, ref: item.ref };
  return null;
}

export default function App() {
  const library = useSongLibrary();
  const songs = library.songs;
  // Installed Bible versions by id; `books` (the first one) gives book names for titles.
  const [bibles, setBibles] = useState<Record<string, Book[]> | null>(null);
  const [bibleVersion, setBibleVersion] = useState("ara");
  const [services, setServices] = useServices();
  const [activeId, setActiveId] = useState(() => services[0].id);
  const [tab, setTab] = useState<Tab>("songs");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [bibleReading, setBibleReading] = useState<Reading | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [blank, setBlank] = useState(false);
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [images, setImages] = useState<Map<string, string>>(new Map());
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [docRef, setDocRef] = useState<DocRef | null>(null);
  const [pasting, setPasting] = useState(false);

  useEffect(() => {
    void Promise.all(BIBLE_VERSIONS.map(async (v) => [v.id, await loadBible(v.id)] as const)).then((loaded) =>
      setBibles(Object.fromEntries(loaded.filter(([, b]) => b.length))),
    );
    void loadDocuments().then(setDocs);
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

  // Load the images used by the services (kept in IndexedDB).
  useEffect(() => {
    const ids = services.flatMap((s) => s.items).flatMap((i) => (i.kind === "image" ? [i.imageId] : []));
    const missing = ids.filter((id) => !images.has(id));
    if (!missing.length) return;
    void Promise.all(missing.map(async (id) => [id, await loadImage(id)] as const)).then((loaded) =>
      setImages((prev) => {
        const next = new Map(prev);
        for (const [id, url] of loaded) if (url) next.set(id, url);
        return next;
      }),
    );
  }, [services]); // eslint-disable-line react-hooks/exhaustive-deps

  const books = bibles ? (bibles.ara ?? Object.values(bibles)[0] ?? []) : null;
  const booksFor = useCallback(
    (r: Reading): Book[] | null => (bibles ? (bibles[versionOf(r)] ?? books) : null),
    [bibles, books],
  );

  const resolve = useCallback(
    (s: Selection | null): { title: string; slides: Slide[] } | null => {
      if (!s) return null;
      if (s.kind === "song") {
        const song = songsById.get(s.songId);
        return song ? { title: song.title, slides: songSlides(song) } : null;
      }
      if (s.kind === "document") {
        const found = docs && findSection(docs, s);
        return found ? { title: `${found.doc.short} ${found.section.ref}`, slides: docSlides(found.doc, found.section) } : null;
      }
      if (s.kind === "image") {
        const url = images.get(s.imageId);
        return url ? { title: s.title, slides: [{ text: "", image: url, label: "Imagem" }] } : null;
      }
      const b = booksFor(s.reading);
      return b
        ? {
            title: `${readingTitle(b, s.reading)} · ${versionLabel(s.reading)}`,
            slides: readingSlides(b, s.reading),
          }
        : null;
    },
    [songsById, booksFor, images, docs],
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
      if ((target < 0 || target >= live.slides.length) && selection?.kind === "reading" && selectionKey(selection) === live.key && booksFor(selection.reading)) {
        const next = extendReading(booksFor(selection.reading)!, selection.reading, delta);
        if (next) {
          setBibleReading(next);
          present({ kind: "reading", reading: next }, delta > 0 ? next.to - next.from : 0);
        }
        return;
      }
      const index = Math.min(Math.max(target, 0), live.slides.length - 1);
      if (index !== live.index) void show({ ...live, index });
    },
    [live, show, selection, booksFor, present],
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
        ? { title: live.title, index: live.index, total: live.slides.length, text: slide.text, caption: slide.caption, note: slide.note, chapterEnd: !!slide.chapterEnd }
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
          if (s.kind === "document") setDocRef(s);
          if (s.kind === "reading") {
            setBibleReading(s.reading);
            setBibleVersion(versionOf(s.reading));
          }
        }}
        onPresent={(item) => {
          const s = fromItem(item);
          if (s) present(s);
        }}
        onAddImage={(file, index) => {
          void saveImage(file)
            .then(({ id, url }) => {
              setImages((prev) => new Map(prev).set(id, url));
              const title = file.name.replace(/\.[^.]+$/, "");
              updateService((s) => {
                const items = [...s.items];
                items.splice(index, 0, { key: uid(), kind: "image", imageId: id, title });
                return { ...s, items };
              });
              setSelection({ kind: "image", imageId: id, title });
            })
            .catch((e) => console.error("image", e));
        }}
        onPasteOrder={() => setPasting(true)}
        onOpenLibrary={(next) => {
          setTab(next);
          requestAnimationFrame(() =>
            document.querySelector<HTMLInputElement>(".library .search input")?.focus(),
          );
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
            Bíblia
          </button>
          <button
            className={`tab ${tab === "docs" ? "is-active" : ""}`}
            onClick={() => setTab("docs")}
          >
            Documentos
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
        ) : tab === "docs" ? (
          <DocumentsPane
            docs={docs}
            selected={docRef}
            onChange={(r) => {
              setDocRef(r);
              setSelection({ kind: "document", ...r });
            }}
            onPresent={(r) => {
              setDocRef(r);
              present({ kind: "document", ...r });
            }}
            onAdd={(r) =>
              docs && addItem({ key: uid(), kind: "document", ...r, title: docRefTitle(docs, r) })
            }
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
            books={bibles ? (bibles[bibleVersion] ?? books) : null}
            versions={BIBLE_VERSIONS.filter((v) => bibles?.[v.id])}
            version={bibles?.[bibleVersion] ? bibleVersion : (Object.keys(bibles ?? {})[0] ?? "ara")}
            onVersion={setBibleVersion}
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
      {pasting && (
        <OrderImport
          songs={library.songs ?? []}
          songsById={songsById}
          books={books}
          docs={docs}
          version={bibleVersion}
          hasItems={service.items.length > 0}
          onClose={() => setPasting(false)}
          onImport={(items, mode) => {
            updateService((s) => ({ ...s, items: mode === "replace" ? items : [...s.items, ...items] }));
            setPasting(false);
          }}
        />
      )}
    </div>
  );
}

