export type SongPart = { label: string; text: string };
export type Song = {
  id: string;
  title: string;
  artist: string;
  parts: SongPart[];
};
export type Book = { name: string; chapters: string[][] };

export type Slide = {
  text: string;
  caption?: string;
  label?: string;
  image?: string;
  /** Operator-only note, never projected: "33 de 36" for a verse. */
  note?: string;
  /** Last verse of its chapter. */
  chapterEnd?: boolean;
};

export type Reading = {
  book: number;
  chapter: number;
  from: number;
  to: number;
  /** Bible version id; readings saved before versions existed are ARA. */
  version?: string;
};

/** Bible versions the app knows. Each is loaded from public/data/<id>.json when that file exists. */
export const BIBLE_VERSIONS = [
  { id: "ara", label: "ARA" },
  { id: "nvi", label: "NVI" },
] as const;

export function versionOf(r: Reading): string {
  return r.version ?? "ara";
}

export function versionLabel(r: Reading): string {
  return BIBLE_VERSIONS.find((v) => v.id === versionOf(r))?.label ?? versionOf(r).toUpperCase();
}

export function readingKey(r: Reading): string {
  return `reading:${versionOf(r)}:${r.book}:${r.chapter}:${r.from}:${r.to}`;
}

// The data files are generated locally (scripts/build-data.py) and are not in the repository.
// A missing file loads as an empty list.
function loadJson<T>(url: string): Promise<T[]> {
  return fetch(url)
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
}

let songsPromise: Promise<Song[]> | null = null;
const biblePromises = new Map<string, Promise<Book[]>>();

export function loadSongs(): Promise<Song[]> {
  songsPromise ??= loadJson<Song>("/data/songs.json");
  return songsPromise;
}

export function loadBible(version = "ara"): Promise<Book[]> {
  if (!biblePromises.has(version)) biblePromises.set(version, loadJson<Book>(`/data/${version}.json`));
  return biblePromises.get(version)!;
}

export function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** One slide per part, numbered "2/7" in the footer. */
export function songSlides(song: Song): Slide[] {
  const n = song.parts.length;
  return song.parts.map((part, i) => ({
    text: part.text,
    label: `${i + 1}`,
    caption: `${i + 1}/${n}`,
  }));
}

export function readingTitle(books: Book[], r: Reading): string {
  const name = books[r.book]?.name ?? "";
  const range = r.from === r.to ? `${r.from}` : `${r.from}-${r.to}`;
  return `${name} ${r.chapter}:${range}`;
}

export function readingSlides(books: Book[], r: Reading): Slide[] {
  const verses = books[r.book]?.chapters[r.chapter - 1] ?? [];
  const name = books[r.book]?.name ?? "";
  const slides: Slide[] = [];
  for (let v = r.from; v <= r.to; v++) {
    const text = verses[v - 1];
    if (!text) continue;
    slides.push({
      text,
      caption: `${name} ${r.chapter}:${v} · ${versionLabel(r)}`,
      note: `${v} de ${verses.length}`,
      chapterEnd: v === verses.length,
      label: `v. ${v}`,
    });
  }
  return slides;
}

/** Parses references such as "jo 3 16", "João 3:16-18", "jo 1.3-" (to the end), "1co 13", "salmos 23". */
export function parseReference(books: Book[], input: string): Reading | null {
  const raw = input.trim().toLowerCase();
  if (/^jó(\s|\d|$)/.test(raw)) input = `job${raw.slice(2)}`;
  const match = normalize(input).match(
    /^(\d?\s*[a-z]+(?:\s+[a-z]+)*)\.?\s*(\d+)?(?:\s*[:.\s]\s*(\d+))?(\s*-\s*(\d+|fim)?)?$/,
  );
  if (!match) return null;
  const key = match[1].replace(/\s+/g, "");
  const book = findBook(books, key);
  if (book < 0) return null;
  const chapters = books[book].chapters;
  const chapter = Math.min(Math.max(Number(match[2] ?? 1), 1), chapters.length);
  const count = chapters[chapter - 1].length;
  const from = Math.min(Math.max(Number(match[3] ?? 1), 1), count);
  // "jo 1:3-" or "jo 1:3-fim" runs to the last verse of the chapter.
  const to = match[4]
    ? match[5] && match[5] !== "fim"
      ? Math.min(Math.max(Number(match[5]), from), count)
      : count
    : match[3]
      ? from
      : count;
  return { book, chapter, from, to };
}

/**
 * True when the query should be read as a reference: it has a number, or it starts like a
 * book name or abbreviation ("sl", "joao"). Anything else is a word search.
 */
export function isReferenceQuery(books: Book[], input: string): boolean {
  const q = normalize(input);
  if (!q) return false;
  if (/\d/.test(q)) return true;
  const key = q.replace(/\s+/g, "");
  if (ALIASES[key]) return true;
  return books.some((b) => normalize(b.name).replace(/\s+/g, "").startsWith(key));
}

export type VerseHit = Reading & { text: string };

/** Verses with the exact phrase first, then verses containing every word, in Bible order. */
export function searchVerses(books: Book[], input: string, limit = 60): VerseHit[] {
  const phrase = normalize(input).replace(/\s+/g, " ");
  const terms = phrase.split(" ").filter((t) => t.length > 1);
  if (!terms.length) return [];
  const exact: VerseHit[] = [];
  const loose: VerseHit[] = [];
  books.forEach((book, b) =>
    book.chapters.forEach((verses, c) =>
      verses.forEach((text, v) => {
        if (exact.length >= limit) return;
        const n = normalize(text);
        const hit = () => ({ book: b, chapter: c + 1, from: v + 1, to: v + 1, text });
        if (n.includes(phrase)) exact.push(hit());
        else if (loose.length < limit && terms.every((t) => n.includes(t))) loose.push(hit());
      }),
    ),
  );
  return [...exact, ...loose].slice(0, limit);
}

// Common Brazilian abbreviations. "jo" is João; Jó is reached with "jó" or "job".
const ALIASES: Record<string, string> = {
  jo: "joao",
  job: "jo",
  gn: "genesis",
  ex: "exodo",
  lv: "levitico",
  nm: "numeros",
  dt: "deuteronomio",
  sl: "salmos",
  pv: "proverbios",
  ec: "eclesiastes",
  ct: "canticos",
  is: "isaias",
  jr: "jeremias",
  mt: "mateus",
  mc: "marcos",
  lc: "lucas",
  at: "atosdosapostolos",
  atos: "atosdosapostolos",
  rm: "romanos",
  gl: "galatas",
  ef: "efesios",
  fp: "filipenses",
  cl: "colossenses",
  hb: "hebreus",
  tg: "tiago",
  ap: "apocalipse",
};

function findBook(books: Book[], rawKey: string): number {
  const names = books.map((b) => normalize(b.name).replace(/\s+/g, ""));
  const key = ALIASES[rawKey] ?? rawKey;
  const exact = names.indexOf(key);
  if (exact >= 0) return exact;
  const prefix = names.findIndex((n) => n.startsWith(key));
  if (prefix >= 0) return prefix;
  // Abbreviations like "jo" -> "joao" are prefixes; "1co" -> "1corintios" too. Fall back to subsequence.
  return names.findIndex((n) => isSubsequence(key, n) && n[0] === key[0]);
}

function isSubsequence(needle: string, hay: string): boolean {
  let i = 0;
  for (const ch of hay) if (ch === needle[i]) i++;
  return i === needle.length;
}
