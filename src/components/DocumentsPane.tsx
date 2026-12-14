import { ChevronDown, Plus, Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { type Doc, type DocRef, docRefTitle, parseDocRef, searchDocuments } from "../lib/documents";
import { DRAG_TYPE } from "./ServicePanel";

type Props = {
  docs: Doc[] | null;
  selected: DocRef | null;
  onChange: (r: DocRef) => void;
  onPresent: (r: DocRef) => void;
  onAdd: (r: DocRef) => void;
};

/** IPB Constitution and Westminster Standards: pick a document, search by reference or words. */
export function DocumentsPane({ docs, selected, onChange, onPresent, onAdd }: Props) {
  const [docId, setDocId] = useState(selected?.docId ?? "ci-ipb");
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const list = useRef<HTMLDivElement>(null);

  const doc = docs?.find((d) => d.id === docId) ?? docs?.[0];
  const parsed = docs && query.trim() ? parseDocRef(docs, query, doc?.id) : null;
  const wordSearch = !parsed && deferred.trim().length >= 3;
  const hits = useMemo(
    () => (docs && wordSearch ? searchDocuments(docs, deferred) : []),
    [docs, deferred, wordSearch],
  );

  // A reference typed in the field opens that document at that section.
  useEffect(() => {
    if (!parsed) return;
    setDocId(parsed.docId);
    requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-ref="${parsed.ref}"]`)
        ?.scrollIntoView({ block: "start" }),
    );
  }, [parsed?.docId, parsed?.ref]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selected) setDocId(selected.docId);
  }, [selected]);

  if (!docs) return <p className="empty">Carregando documentos…</p>;
  if (!docs.length || !doc)
    return (
      <p className="empty">
        Nenhum documento instalado. Gere public/data/documents.json com scripts/build-documents.py (veja o README).
      </p>
    );

  const isSelected = (r: DocRef) => selected?.docId === r.docId && selected.ref === r.ref;
  const drag = (e: React.DragEvent, r: DocRef) => {
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData(
      DRAG_TYPE,
      JSON.stringify({ kind: "document", docId: r.docId, ref: r.ref, title: docRefTitle(docs, r) }),
    );
  };
  const row = (r: DocRef, title: string, text: string, ref: string) => (
    <div
      key={`${r.docId}:${r.ref}`}
      data-ref={r.ref}
      className={`doc-row ${isSelected(r) ? "is-selected" : ""}`}
      onClick={() => onChange(r)}
      onDoubleClick={() => onPresent(r)}
      draggable
      onDragStart={(e) => drag(e, r)}
    >
      <span className="doc-ref">{ref}</span>
      <span className="doc-body">
        {title && <span className="doc-title">{title}</span>}
        <span className="doc-text">{text}</span>
      </span>
    </div>
  );

  let lastGroup = "";
  return (
    <div className="library-pane">
      <div className="library-head">
        <label className="search">
          <Search size={15} />
          <input
            autoFocus
            value={query}
            placeholder="Art. 14, CFW 1.1, BC 1 ou uma palavra"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.stopPropagation();
                setQuery("");
              }
              if (e.key === "Enter" && parsed) {
                onChange(parsed);
                if (e.metaKey || e.ctrlKey) onPresent(parsed);
              }
            }}
          />
          {parsed ? (
            <span className="count">{docRefTitle(docs, parsed)} ↵</span>
          ) : wordSearch ? (
            <span className="count">{hits.length === 60 ? "60+" : hits.length}</span>
          ) : null}
        </label>
        <div className="select-wrap doc-select">
          <select className="control" value={doc.id} onChange={(e) => setDocId(e.target.value)}>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.short} · {d.title}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="select-icon" />
        </div>
      </div>

      <div className="verse-list" ref={list}>
        {wordSearch ? (
          <>
            {hits.length === 0 && <p className="empty">Nada encontrado.</p>}
            {hits.map((h) => row({ docId: h.docId, ref: h.ref }, h.section.title, h.section.text, `${h.doc.short} ${h.ref}`))}
          </>
        ) : (
          doc.sections.map((s) => {
            const header = s.group && s.group !== lastGroup ? s.group : null;
            lastGroup = s.group;
            return (
              <div key={s.ref}>
                {header && <div className="section-label doc-group">{header}</div>}
                {row({ docId: doc.id, ref: s.ref }, s.title, s.text, s.ref)}
              </div>
            );
          })
        )}
      </div>

      {selected && (
        <div className="pane-footer">
          <span className="item-title">{docRefTitle(docs, selected)}</span>
          <div className="row-actions">
            <button className="btn" onClick={() => onAdd(selected)}>
              <Plus size={14} /> Adicionar ao culto
            </button>
            <button className="btn primary" onClick={() => onPresent(selected)}>
              Exibir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
