import { type Book, type Song, readingTitle } from "./data";
import type { ServiceItem } from "./store";

export function itemKey(item: ServiceItem): string {
  if (item.kind === "song") return `song:${item.songId}`;
  if (item.kind === "reading")
    return `reading:${item.book}:${item.chapter}:${item.from}:${item.to}`;
  return `step:${item.key}`;
}

export function itemTitle(
  item: ServiceItem,
  songsById: Map<string, Song>,
  books: Book[] | null,
): string {
  if (item.kind === "song")
    return songsById.get(item.songId)?.title ?? "Música removida";
  if (item.kind === "reading")
    return books ? readingTitle(books, item) : "Leitura";
  return item.title || "Etapa";
}

export function itemKind(item: ServiceItem): string {
  if (item.kind === "song") return "Música";
  if (item.kind === "reading") return "Leitura · ARA";
  return "Etapa";
}
