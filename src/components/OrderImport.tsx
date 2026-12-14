import { AlertTriangle, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Book, Song } from "../lib/data";
import type { Doc } from "../lib/documents";
import { type ImportedItem, importedTitle, parseOrder } from "../lib/orderImport";
import { type ServiceItem, uid } from "../lib/store";
import { ItemIcon } from "./ServicePanel";

type Props = {
  songs: Song[];
  songsById: Map<string, Song>;
  books: Book[] | null;
  docs: Doc[] | null;
  version: string;
  hasItems: boolean;
  onImport: (items: ServiceItem[], mode: "replace" | "append") => void;
  onClose: () => void;
};

const EXAMPLE = `Prelúdio: HNC 228
Chamada à Adoração: Salmo 113
Leitura Bíblica: Mateus 5.37, CI/IPB Art. 14
Cânticos: “Grande é o Senhor”, “Te Agradeço”`;

/** Paste a service order as text; preview what was understood, then add it to the service. */
export function OrderImport({ songs, songsById, books, docs, version, hasItems, onImport, onClose }: Props) {
  const [text, setText] = useState("");
  const lines = useMemo(() => parseOrder(text, { songs, books, docs, version }), [text, songs, books, docs, version]);
  const items = lines.flatMap((l) => l.items);
  const missing = items.filter((i) => i.missing).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const submit = (mode: "replace" | "append") => {
    if (!items.length) return;
    onImport(
      items.map(({ missing: _, ...item }) => ({ ...item, key: uid() }) as ServiceItem),
      mode,
    );
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal import-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-title">Colar ordem do culto</span>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>
        <div className="import-body">
          <textarea
            className="control import-text"
            autoFocus
            value={text}
            placeholder={EXAMPLE}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(hasItems ? "append" : "replace");
            }}
          />
          <div className="import-preview">
            {lines.length === 0 && (
              <p className="empty">
                Uma parte por linha. Hinos pelo número (HNC 21), cânticos entre aspas, passagens (Salmo 113) e
                documentos (CI/IPB Art. 14, CFW 1.1, BC 1) viram itens que podem ser exibidos.
              </p>
            )}
            {lines.map((l, i) => (
              <div key={i} className="import-line">
                {l.items.map((item, j) => (
                  <ImportRow key={j} item={item} songsById={songsById} books={books} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="pane-footer">
          <span className="item-sub">
            {items.length ? `${items.length} itens` : ""}
            {missing ? ` · ${missing} não encontrados (entram como etapa)` : ""}
          </span>
          <div className="row-actions">
            {hasItems && (
              <button className="btn" disabled={!items.length} onClick={() => submit("replace")}>
                Substituir ordem
              </button>
            )}
            <button className="btn primary" disabled={!items.length} onClick={() => submit(hasItems ? "append" : "replace")}>
              {hasItems ? "Adicionar ao final" : "Criar ordem"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ImportRow({ item, songsById, books }: { item: ImportedItem; songsById: Map<string, Song>; books: Book[] | null }) {
  return (
    <div className={`import-row ${item.missing ? "is-missing" : ""}`}>
      <span className="item-icon">
        {item.missing ? <AlertTriangle size={14} /> : <ItemIcon item={{ ...item, key: "" } as ServiceItem} />}
      </span>
      <span className="item-main">
        <span className="item-title">{importedTitle(item, songsById, books)}</span>
        <span className="item-sub">
          {item.missing ?? ([item.label, item.person].filter(Boolean).join(" · ") || "Etapa")}
        </span>
      </span>
    </div>
  );
}
