import { useCallback, useEffect, useMemo, useState } from "react";
import { type Song, type SongPart, loadSongs } from "./data";
import { uid } from "./store";

/**
 * The imported library (public/data/songs.json) is read-only. Songs created or edited in the
 * app are stored here and override the imported ones by id; deleted ids are hidden.
 */
type Overrides = { songs: Record<string, Song>; deleted: string[] };

const KEY = "open-church:songs";

function read(): Overrides {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "");
    if (value && typeof value.songs === "object" && Array.isArray(value.deleted)) return value;
  } catch {
    // First run or unreadable data: start empty.
  }
  return { songs: {}, deleted: [] };
}

export function useSongLibrary() {
  const [base, setBase] = useState<Song[] | null>(null);
  const [overrides, setOverrides] = useState<Overrides>(read);

  useEffect(() => {
    void loadSongs().then(setBase);
  }, []);

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(overrides)), [overrides]);

  const songs = useMemo(() => {
    if (!base) return null;
    const deleted = new Set(overrides.deleted);
    const baseIds = new Set(base.map((s) => s.id));
    const created = Object.values(overrides.songs)
      .filter((s) => !baseIds.has(s.id) && !deleted.has(s.id))
      .sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    const merged = base
      .filter((s) => !deleted.has(s.id))
      .map((s) => overrides.songs[s.id] ?? s);
    return [...created, ...merged];
  }, [base, overrides]);

  const baseIds = useMemo(() => new Set((base ?? []).map((s) => s.id)), [base]);

  const save = useCallback((song: Song) => {
    setOverrides((o) => ({ ...o, songs: { ...o.songs, [song.id]: song } }));
  }, []);

  /** Imported songs are hidden; songs created here are simply dropped. */
  const remove = useCallback(
    (id: string) => {
      setOverrides((o) => {
        const { [id]: _, ...songs } = o.songs;
        const hide = baseIds.has(id) && !o.deleted.includes(id);
        return { songs, deleted: hide ? [...o.deleted, id] : o.deleted };
      });
    },
    [baseIds],
  );

  /** Drops local changes to an imported song. */
  const revert = useCallback((id: string) => {
    setOverrides((o) => {
      const { [id]: _, ...songs } = o.songs;
      return { ...o, songs };
    });
  }, []);

  const status = useCallback(
    (id: string): "imported" | "edited" | "created" =>
      !baseIds.has(id) ? "created" : overrides.songs[id] ? "edited" : "imported",
    [baseIds, overrides],
  );

  return { songs, save, remove, revert, status };
}

export function newSongId(): string {
  return `u-${uid()}`;
}

/** Lyrics as plain text: parts separated by a blank line, optional "[Coro]" line naming a part. */
export function partsToText(parts: SongPart[]): string {
  return parts
    .map((p) => (p.label ? `[${p.label}]\n${p.text}` : p.text))
    .join("\n\n");
}

export function textToParts(text: string): SongPart[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trimEnd());
      while (lines.length && !lines[0].trim()) lines.shift();
      const head = lines[0]?.trim().match(/^\[(.*)\]$/);
      const label = head ? head[1].trim() : "";
      if (head) lines.shift();
      return { label, text: lines.join("\n").trim() };
    })
    .filter((p) => p.text);
}
