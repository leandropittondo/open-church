import { Pencil, Plus, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { type Song, normalize } from "../lib/data";
import { newSongId } from "../lib/songs";
import { DRAG_TYPE } from "./ServicePanel";
import { SongEditor } from "./SongEditor";

type Props = {
  songs: Song[] | null;
  selectedKey: string | null;
  liveKey: string | null;
  onSelect: (song: Song) => void;
  onPresent: (song: Song) => void;
  onAdd: (song: Song) => void;
  onSave: (song: Song) => void;
  onDelete: (id: string) => void;
  onRevert: (id: string) => void;
  status: (id: string) => "imported" | "edited" | "created";
};

type Indexed = { song: Song; head: string; body: string };

export function SongLibrary({
  songs,
  selectedKey,
  liveKey,
  onSelect,
  onPresent,
  onAdd,
  onSave,
  onDelete,
  onRevert,
  status,
}: Props) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ song: Song; isNew: boolean } | null>(null);
  const deferred = useDeferredValue(query);

  const index = useMemo<Indexed[]>(
    () =>
      (songs ?? []).map((song) => ({
        song,
        head: normalize(`${song.title} ${song.artist}`),
        body: normalize(song.parts.map((p) => p.text).join(" ")),
      })),
    [songs],
  );

  const results = useMemo(() => {
    const q = normalize(deferred);
    if (!q) return index.map((i) => i.song);
    const terms = q.split(/\s+/);
    const inHead = index.filter((i) => terms.every((t) => i.head.includes(t)));
    const inBody = index.filter(
      (i) => !inHead.includes(i) && i.body.includes(q),
    );
    return [...inHead, ...inBody].map((i) => i.song);
  }, [index, deferred]);

  if (editing) {
    const close = () => setEditing(null);
    return (
      <SongEditor
        key={editing.song.id}
        song={editing.song}
        isNew={editing.isNew}
        status={editing.isNew ? "created" : status(editing.song.id)}
        onCancel={close}
        onSave={(song) => {
          onSave(song);
          onSelect(song);
          close();
        }}
        onDelete={() => {
          onDelete(editing.song.id);
          close();
        }}
        onRevert={() => {
          onRevert(editing.song.id);
          close();
        }}
      />
    );
  }

  return (
    <div className="library-pane">
      <div className="library-head">
      <label className="search">
        <Search size={15} />
        <input
          autoFocus
          value={query}
          placeholder="Buscar por título, artista ou trecho da letra"
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="count">{songs ? results.length : "…"}</span>
      </label>
      <button
        className="btn"
        title="Nova música"
        onClick={() =>
          setEditing({ song: { id: newSongId(), title: query.trim(), artist: "", parts: [] }, isNew: true })
        }
      >
        <Plus size={15} /> Nova
      </button>
      </div>
      <div className="song-list">
        {results.map((song) => {
          const key = `song:${song.id}`;
          return (
            <div
              key={song.id}
              className={`song-row ${selectedKey === key ? "is-selected" : ""} ${liveKey === key ? "is-live" : ""}`}
              onClick={() => onSelect(song)}
              onDoubleClick={() => onPresent(song)}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "copy";
                e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ kind: "song", songId: song.id }));
              }}
            >
              <span className="item-text">
                <span className="item-title">
                  {song.title}
                  {status(song.id) !== "imported" && (
                    <span className="tag">{status(song.id) === "created" ? "nova" : "editada"}</span>
                  )}
                </span>
                <span className="item-sub">
                  {song.artist ? `${song.artist} · ` : ""}
                  {song.parts.length} partes
                </span>
              </span>
              <span className="row-actions on-hover">
              <button
                className="icon-btn"
                title="Editar música"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditing({ song, isNew: false });
                }}
              >
                <Pencil size={14} />
              </button>
              <button
                className="icon-btn"
                title="Adicionar ao culto"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd(song);
                }}
              >
                <Plus size={15} />
              </button>
              </span>
            </div>
          );
        })}
        {songs && results.length === 0 && (
          <p className="empty">
            {songs.length
              ? "Nenhuma música encontrada."
              : "Biblioteca vazia. Crie uma música em Nova ou importe um export do Holyrics (veja o README)."}
          </p>
        )}
      </div>
    </div>
  );
}
