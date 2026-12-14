import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";
import type { Song } from "../lib/data";
import { partsToText, textToParts } from "../lib/songs";

type Props = {
  song: Song;
  isNew: boolean;
  status: "imported" | "edited" | "created";
  onSave: (song: Song) => void;
  onCancel: () => void;
  onDelete: () => void;
  onRevert: () => void;
};

export function SongEditor({ song, isNew, status, onSave, onCancel, onDelete, onRevert }: Props) {
  const [title, setTitle] = useState(song.title);
  const [artist, setArtist] = useState(song.artist);
  const [lyrics, setLyrics] = useState(() => partsToText(song.parts));
  const [confirm, setConfirm] = useState<"delete" | "revert" | null>(null);

  const parts = useMemo(() => textToParts(lyrics), [lyrics]);
  const valid = title.trim().length > 0 && parts.length > 0;

  const save = () => {
    if (valid) onSave({ ...song, title: title.trim(), artist: artist.trim(), parts });
  };

  return (
    <form
      className="library-pane song-editor"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && (e.key === "s" || e.key === "Enter")) {
          e.preventDefault();
          save();
        }
      }}
    >
      <div className="editor-head">
        <button type="button" className="icon-btn" title="Voltar" onClick={onCancel}>
          <ArrowLeft size={16} />
        </button>
        <span className="item-title">{isNew ? "Nova música" : "Editar música"}</span>
      </div>
      <div className="editor-fields">
        <input
          className="control"
          autoFocus
          value={title}
          placeholder="Título"
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className="control"
          value={artist}
          placeholder="Artista ou hinário (opcional)"
          onChange={(e) => setArtist(e.target.value)}
        />
        <textarea
          className="control lyrics"
          value={lyrics}
          spellCheck={false}
          placeholder={"Cada parte vira um slide. Separe as partes com uma linha em branco.\n\n[Coro]\nUse uma linha entre colchetes para nomear a parte."}
          onChange={(e) => setLyrics(e.target.value)}
        />
        <p className="hint">
          Linha em branco separa os slides. Opcional: <code>[Coro]</code> ou <code>[Estrofe 1]</code> na
          primeira linha da parte.
        </p>
      </div>
      <div className="bible-footer">
        <span className="row-actions">
          {!isNew &&
            (confirm === "delete" ? (
              <button type="button" className="btn sm danger" onClick={onDelete}>
                Excluir?
              </button>
            ) : (
              <button type="button" className="btn sm" onClick={() => setConfirm("delete")}>
                Excluir
              </button>
            ))}
          {status === "edited" &&
            (confirm === "revert" ? (
              <button type="button" className="btn sm danger" onClick={onRevert}>
                Voltar ao original?
              </button>
            ) : (
              <button type="button" className="btn sm" onClick={() => setConfirm("revert")}>
                Desfazer alterações
              </button>
            ))}
        </span>
        <span className="row-actions">
          <span className="count">{parts.length} slides</span>
          <button type="button" className="btn" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={!valid}>
            Salvar
          </button>
        </span>
      </div>
    </form>
  );
}
