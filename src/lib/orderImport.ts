import { type Book, type Song, isReferenceQuery, normalize, parseReference, readingTitle } from "./data";
import { type Doc, docRefTitle, parseDocRef } from "./documents";
import type { ServiceItem } from "./store";

/**
 * Reads a service order written as plain text, one part per line:
 *   Prelúdio: HNC 228
 *   Leitura Bíblica: Mateus 5.37, CI/IPB Art. 14
 *   Cânticos: “Grande é o Senhor”, “Te Agradeço”
 *   Pública Profissão de Fé e Batismo - Fábio Martins e Talita Martins
 * "Label: content" gives the label; songs (HNC numbers, quoted titles), Bible references and
 * document references become items, anything else becomes a step.
 */
type WithoutKey<T> = T extends unknown ? Omit<T, "key"> : never;
export type ImportedItem = WithoutKey<ServiceItem> & { missing?: string };
export type ImportedLine = { line: string; items: ImportedItem[] };

type Context = { songs: Song[]; books: Book[] | null; docs: Doc[] | null; version: string };

const QUOTE = /[“"«]([^”"»]+)[”"»]/g;

function findHnc(songs: Song[], n: number): Song | undefined {
  const code = `hnc ${String(n).padStart(3, "0")}`;
  return songs.find((s) => normalize(s.title).startsWith(code));
}

function findTitle(songs: Song[], title: string): Song | undefined {
  const t = normalize(title).replace(/[^\p{L}\p{N} ]/gu, "");
  const clean = (s: Song) => normalize(s.title).replace(/^hnc \d+ - /, "").replace(/[^\p{L}\p{N} ]/gu, "");
  return (
    songs.find((s) => clean(s) === t) ??
    songs.find((s) => clean(s).startsWith(t)) ??
    songs.find((s) => clean(s).includes(t))
  );
}

function splitLabel(line: string): { label: string; content: string } {
  const colon = line.indexOf(":");
  // "Leitura Bíblica: ..." but not "Lucas 1:46" (a digit right before the colon).
  if (colon > 0 && colon <= 48 && !/\d\s*$/.test(line.slice(0, colon))) {
    return { label: line.slice(0, colon).trim(), content: line.slice(colon + 1).trim() };
  }
  return { label: "", content: line.trim() };
}

export function parseOrder(text: string, ctx: Context): ImportedLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((line) => ({ line, items: parseLine(line, ctx) }));
}

function parseLine(line: string, ctx: Context): ImportedItem[] {
  const { label, content } = splitLabel(line);
  // Items keep their position in the line; matched text is blanked with spaces so offsets hold.
  const found: { pos: number; item: ImportedItem }[] = [];
  const push = (pos: number, item: ImportedItem) => found.push({ pos, item });
  const blank = (m: string) => " ".repeat(m.length);
  let rest = content;

  // Hymn numbers: "HNC 228", "HNC 21 – “Louvor ao Deus de Abraão”" (the number wins over the title).
  rest = rest.replace(/HNC\s*(\d+)(\s*[–—-]\s*[“"«][^”"»]*[”"»])?/gi, (m: string, num: string, _t: string, pos: number) => {
    const song = findHnc(ctx.songs, Number(num));
    push(pos,
      song
        ? { kind: "song", songId: song.id, label }
        : { kind: "step", title: `HNC ${num}`, label, missing: `Hino HNC ${num} não está na biblioteca` },
    );
    return blank(m);
  });

  // Quoted song titles.
  rest = rest.replace(QUOTE, (m: string, title: string, pos: number) => {
    const song = findTitle(ctx.songs, title);
    push(pos,
      song
        ? { kind: "song", songId: song.id, label }
        : { kind: "step", title: `“${title}”`, label, missing: `Música “${title}” não está na biblioteca` },
    );
    return blank(m);
  });

  // Document references: "CI/IPB Art. 14", "CFW 1.1", "BC 1", "Catecismo Maior P. 5".
  if (ctx.docs?.length) {
    rest = rest.replace(
      /\b(CI|CD|PL)\s*\/\s*IPB\s*,?\s*art\.?\s*\d+º?|\b(CFW|CF)\s*\d+\.\d+|\b(BC|CM|Breve Catecismo|Catecismo Maior)\s*,?\s*(P\.?|pergunta)?\s*\d+/gi,
      (ref: string, ...args: unknown[]) => {
        const r = parseDocRef(ctx.docs!, ref);
        push(args[args.length - 2] as number,
          r
            ? { kind: "document", ...r, title: docRefTitle(ctx.docs!, r), label }
            : { kind: "step", title: ref, label, missing: `Referência “${ref}” não encontrada` },
        );
        return blank(ref);
      },
    );
  }

  // "Sl 23 - Diác. João": who leads this part.
  let person: string | undefined;
  rest = rest.replace(/\s+[–—-]\s+([^\d–—-]*\p{L}[^\d–—-]*)$/u, (m: string, name: string) => {
    person = name.trim();
    return blank(m);
  });

  // Bible references, separated by commas, semicolons or parentheses.
  const leftover: string[] = [];
  for (const piece of rest.matchAll(/[^,;()]+/g)) {
    const p = piece[0].trim();
    if (!p) continue;
    const reading = ctx.books && /\d/.test(p) && isReferenceQuery(ctx.books, p) ? parseReference(ctx.books, p) : null;
    if (reading) push(piece.index, { kind: "reading", ...reading, version: ctx.version, label });
    else leftover.push(p);
  }
  const items = found.sort((a, b) => a.pos - b.pos).map((f) => f.item);

  // "Cântico de Resposta: Por que Ele vive": after the label, an unquoted song title.
  if (!found.length && label) {
    for (const piece of leftover) {
      const song = findTitle(ctx.songs, piece);
      found.push({
        pos: 0,
        item: song
          ? { kind: "song", songId: song.id, label, person }
          : { kind: "step", title: piece, label, person, missing: `“${piece}” não está na biblioteca nem é uma passagem` },
      });
    }
    return found.map((f) => f.item);
  }

  // Nothing to project: the whole line is a step. "Batismo - Fulano e Sicrana" names who leads it.
  if (!items.length) {
    const [title, person] = line.split(/\s+[–—-]\s+/, 2);
    return [{ kind: "step", title: title.trim(), person: person?.trim() || undefined }];
  }
  if (person) for (const item of items) item.person = person;
  // Text that was not a reference stays in the label: "Pregação · Magnificat".
  const extra = leftover.filter((t) => /\p{L}/u.test(t)).join(" ").replace(/\s*[–—-]\s*$/, "").trim();
  if (extra) for (const item of items) item.label = [label, extra].filter(Boolean).join(" · ");
  return items;
}

export function importedTitle(item: ImportedItem, songsById: Map<string, Song>, books: Book[] | null): string {
  if (item.kind === "song") return songsById.get(item.songId)?.title ?? "Música";
  if (item.kind === "reading") return books ? readingTitle(books, item) : "Leitura";
  if (item.kind === "image" || item.kind === "document" || item.kind === "step") return item.title;
  return "";
}
