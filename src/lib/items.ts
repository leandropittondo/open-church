import { type Book, type Song, readingKey, readingTitle, versionLabel } from "./data";
import type { ServiceItem } from "./store";

export function itemKey(item: ServiceItem): string {
  if (item.kind === "song") return `song:${item.songId}`;
  if (item.kind === "image") return `image:${item.imageId}`;
  if (item.kind === "document") return `doc:${item.docId}:${item.ref}`;
  if (item.kind === "reading") return readingKey(item);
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
  if (item.kind === "image") return item.title || "Imagem";
  if (item.kind === "document") return item.title;
  return item.title || "Etapa";
}

export function itemKind(item: ServiceItem): string {
  if (item.kind === "song") return "Música";
  if (item.kind === "reading") return `Leitura · ${versionLabel(item)}`;
  if (item.kind === "image") return "Imagem";
  if (item.kind === "document") return "Documento";
  return "Etapa";
}
