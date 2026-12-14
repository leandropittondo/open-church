export type SongPart = { label: string; text: string };
export type Song = {
  id: string;
  title: string;
  artist: string;
  parts: SongPart[];
};
export type Book = { name: string; chapters: string[][] };

export type Slide = { text: string; caption?: string; label?: string };

export type Reading = {
  book: number;
  chapter: number;
  from: number;
  to: number;
};

// The data files are generated locally (scripts/build-data.py) and are not in the repository.
// A missing file loads as an empty list.
function loadJson<T>(url: string): Promise<T[]> {
  return fetch(url)
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
}

let songsPromise: Promise<Song[]> | null = null;
let biblePromise: Promise<Book[]> | null = null;

export function loadSongs(): Promise<Song[]> {
  songsPromise ??= loadJson<Song>("/data/songs.json");
  return songsPromise;
}

export function loadBible(): Promise<Book[]> {
  biblePromise ??= loadJson<Book>("/data/ara.json");
  return biblePromise;
}

export function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/**
 * One slide per part. The caption names the stanza: the Holyrics label when there is one,
 * otherwise a text that repeats is the chorus ("Coro") and the others are numbered stanzas.
 */
export function songSlides(song: Song): Slide[] {
  const count = new Map<string, number>();
  for (const p of song.parts) count.set(p.text, (count.get(p.text) ?? 0) + 1);
  const named = new Map<string, string>();
  let stanza = 0;
  return song.parts.map((part, i) => {
    let label = part.label;
    if (!label) {
      label = named.get(part.text) ?? "";
      if (!label) {
        label = (count.get(part.text) ?? 0) > 1 ? "Coro" : `Estrofe ${++stanza}`;
        named.set(part.text, label);
      }
    }
    return { text: part.text, label, caption: `${label} · ${i + 1}/${song.parts.length}` };
  });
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
      caption: `${name} ${r.chapter}:${v} · ARA`,
      label: `v. ${v}`,
    });
  }
  return slides;
}

/** Parses references such as "jo 3 16", "João 3:16-18", "1co 13", "salmos 23". */
export function parseReference(books: Book[], input: string): Reading | null {
  const raw = input.trim().toLowerCase();
  if (/^jó(\s|\d|$)/.test(raw)) input = `job${raw.slice(2)}`;
  const match = normalize(input).match(
    /^(\d?\s*[a-z]+(?:\s+[a-z]+)*)\.?\s*(\d+)?(?:\s*[:.\s]\s*(\d+))?(?:\s*-\s*(\d+))?$/,
  );
  if (!match) return null;
  const key = match[1].replace(/\s+/g, "");
  const book = findBook(books, key);
  if (book < 0) return null;
  const chapters = books[book].chapters;
  const chapter = Math.min(Math.max(Number(match[2] ?? 1), 1), chapters.length);
  const count = chapters[chapter - 1].length;
  const from = Math.min(Math.max(Number(match[3] ?? 1), 1), count);
  const to = match[4]
    ? Math.min(Math.max(Number(match[4]), from), count)
    : match[3]
      ? from
      : count;
  return { book, chapter, from, to };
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
