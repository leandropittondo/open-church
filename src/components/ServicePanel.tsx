import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  ListChecks,
  Music,
  Pencil,
  ClipboardPaste,
  Plus,
  ScrollText,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Book, Song } from "../lib/data";
import { itemKey, itemKind, itemTitle } from "../lib/items";
import { type Service, type ServiceItem, formatDate, uid } from "../lib/store";

type Props = {
  service: Service;
  services: Service[];
  update: (fn: (s: Service) => Service) => void;
  setActiveId: (id: string) => void;
  songsById: Map<string, Song>;
  books: Book[] | null;
  selectedKey: string | null;
  liveKey: string | null;
  onSelect: (item: ServiceItem) => void;
  onPresent: (item: ServiceItem) => void;
  onAddImage: (file: File, index: number) => void;
  onOpenLibrary: (tab: "songs" | "bible") => void;
  onPasteOrder: () => void;
};

/** Drag payload for songs and verses dropped on the service order. */
export const DRAG_TYPE = "application/x-open-church-item";
export type DragItem =
  | { kind: "song"; songId: string }
  | { kind: "reading"; book: number; chapter: number; from: number; to: number; version?: string }
  | { kind: "document"; docId: string; ref: string; title: string };

export function ItemIcon({ item }: { item: ServiceItem }) {
  if (item.kind === "song") return <Music size={14} />;
  if (item.kind === "reading") return <BookOpen size={14} />;
  if (item.kind === "image") return <ImageIcon size={14} />;
  if (item.kind === "document") return <ScrollText size={14} />;
  return <ListChecks size={14} />;
}

export function ServicePanel(props: Props) {
  const { service, update, songsById, books } = props;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [newStep, setNewStep] = useState("");
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; index: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const stepInput = useRef<HTMLInputElement>(null);
  const insertAt = useRef(0);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("mousedown", close);
    window.addEventListener("blur", close);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [menu]);

  const insert = (payload: DragItem, index: number) =>
    update((s) => {
      const items = [...s.items];
      items.splice(index, 0, { ...payload, key: uid() } as ServiceItem);
      return { ...s, items };
    });

  // Where a drop at clientY lands: before the row under the pointer, or after it past its middle.
  const dropPosition = (e: React.DragEvent) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>("[data-index]");
    if (!row) return service.items.length;
    const i = Number(row.dataset.index);
    const r = row.getBoundingClientRect();
    return e.clientY > r.top + r.height / 2 ? i + 1 : i;
  };

  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const row = (e.target as HTMLElement).closest<HTMLElement>("[data-index]");
    const index = row ? Number(row.dataset.index) + 1 : service.items.length;
    setMenu({ x: Math.min(e.clientX, window.innerWidth - 220), y: Math.min(e.clientY, window.innerHeight - 180), index });
  };

  const move = (from: number, to: number) =>
    update((s) => {
      if (to < 0 || to >= s.items.length) return s;
      const items = [...s.items];
      const [it] = items.splice(from, 1);
      items.splice(to, 0, it);
      return { ...s, items };
    });

  const patch = (key: string, fields: Partial<ServiceItem>) =>
    update((s) => ({
      ...s,
      items: s.items.map((i) =>
        i.key === key ? ({ ...i, ...fields } as ServiceItem) : i,
      ),
    }));

  const remove = (key: string) =>
    update((s) => ({ ...s, items: s.items.filter((i) => i.key !== key) }));

  const addStep = () => {
    const title = newStep.trim();
    if (!title) return;
    update((s) => ({
      ...s,
      items: [...s.items, { key: uid(), kind: "step", title }],
    }));
    setNewStep("");
  };

  const sorted = [...props.services].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  return (
    <aside className="sidebar" onContextMenu={openMenu}>
      <div className="panel-head">
        <span className="eyebrow">Ordem do culto</span>
        <button className="btn sm" onClick={props.onPasteOrder} title="Montar a ordem a partir de um texto">
          <ClipboardPaste size={14} /> Colar ordem
        </button>
      </div>

      <div className="service-meta">
        <div className="select-wrap">
          <select
            className="control"
            value={service.id}
            onChange={(e) => props.setActiveId(e.target.value)}
          >
            {sorted.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name || "Culto"} · {formatDate(s.date)}
                {s.time ? `, ${s.time}` : ""}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="select-icon" />
        </div>
      </div>

      <div
        className={`service-list ${dropIndex === service.items.length ? "drop-end" : ""}`}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDropIndex(dropPosition(e));
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropIndex(null);
        }}
        onDrop={(e) => {
          const raw = e.dataTransfer.getData(DRAG_TYPE);
          if (!raw) return;
          e.preventDefault();
          insert(JSON.parse(raw) as DragItem, dropPosition(e));
          setDropIndex(null);
        }}
      >
        {service.items.length === 0 && (
          <p className="empty">
            Arraste músicas e versículos para cá, ou clique com o botão direito para
            adicionar uma imagem.
          </p>
        )}
        {service.items.map((item, index) => {
          const key = itemKey(item);
          if (editing === item.key) {
            return (
              <div key={item.key} className="service-item is-editing">
                <span className="item-index">{index + 1}</span>
                <span className="item-edit">
                  {item.kind === "step" ? (
                    <input
                      autoFocus
                      className="control sm"
                      value={item.title}
                      placeholder="Etapa"
                      onChange={(e) =>
                        patch(item.key, { title: e.target.value })
                      }
                      onKeyDown={(e) => e.key === "Enter" && setEditing(null)}
                    />
                  ) : (
                    <span className="item-title">
                      {itemTitle(item, songsById, books)}
                    </span>
                  )}
                  <input
                    autoFocus={item.kind !== "step"}
                    className="control sm"
                    value={item.person ?? ""}
                    placeholder="Responsável"
                    onChange={(e) =>
                      patch(item.key, { person: e.target.value })
                    }
                    onKeyDown={(e) => e.key === "Enter" && setEditing(null)}
                  />
                </span>
                <button
                  className="icon-btn sm"
                  title="Concluir"
                  onClick={() => setEditing(null)}
                >
                  <Check size={14} />
                </button>
              </div>
            );
          }
          const classes = [
            "service-item",
            item.kind === "step" ? "is-step" : "",
            props.selectedKey === key ? "is-selected" : "",
            props.liveKey === key ? "is-live" : "",
            dragIndex === index ? "is-dragging" : "",
            dropIndex === index ? "drop-before" : "",
          ].join(" ");
          return (
            <div
              key={item.key}
              data-index={index}
              className={classes}
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragEnd={() => setDragIndex(null)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== index) {
                  move(dragIndex, index);
                  setDragIndex(index);
                }
              }}
              onClick={() =>
                item.kind === "step" ? undefined : props.onSelect(item)
              }
              onDoubleClick={() =>
                item.kind === "step"
                  ? setEditing(item.key)
                  : props.onPresent(item)
              }
            >
              <span className="item-index">{index + 1}</span>
              <span className="item-icon">
                <ItemIcon item={item} />
              </span>
              <span className="item-text">
                <span className="item-title">
                  {itemTitle(item, songsById, books)}
                </span>
                <span className="item-sub">
                  {[item.label || itemKind(item), item.person].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="row-actions on-hover">
                <button
                  className="icon-btn sm"
                  title="Editar responsável"
                  onClick={(e) => (e.stopPropagation(), setEditing(item.key))}
                >
                  <Pencil size={13} />
                </button>
                <button
                  className="icon-btn sm"
                  title="Subir"
                  onClick={(e) => (e.stopPropagation(), move(index, index - 1))}
                >
                  <ChevronUp size={14} />
                </button>
                <button
                  className="icon-btn sm"
                  title="Descer"
                  onClick={(e) => (e.stopPropagation(), move(index, index + 1))}
                >
                  <ChevronDown size={14} />
                </button>
                <button
                  className="icon-btn sm"
                  title="Remover"
                  onClick={(e) => (e.stopPropagation(), remove(item.key))}
                >
                  <X size={14} />
                </button>
              </span>
            </div>
          );
        })}
      </div>

      <div className="step-add">
        <input
          ref={stepInput}
          className="control"
          value={newStep}
          placeholder="Adicionar etapa: Oração, Avisos, Sermão…"
          onChange={(e) => setNewStep(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addStep()}
        />
        <button
          className="icon-btn"
          title="Adicionar etapa"
          disabled={!newStep.trim()}
          onClick={addStep}
        >
          <Plus size={15} />
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) props.onAddImage(file, insertAt.current);
          e.target.value = "";
        }}
      />

      {menu && (
        <div
          className="context-menu"
          style={{ left: menu.x, top: menu.y }}
          onMouseDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button
            onClick={() => {
              insertAt.current = menu.index;
              setMenu(null);
              fileInput.current?.click();
            }}
          >
            <ImageIcon size={15} /> Adicionar imagem…
          </button>
          <button
            onClick={() => {
              setMenu(null);
              props.onOpenLibrary("songs");
            }}
          >
            <Music size={15} /> Adicionar música…
          </button>
          <button
            onClick={() => {
              setMenu(null);
              props.onOpenLibrary("bible");
            }}
          >
            <BookOpen size={15} /> Adicionar versículo…
          </button>
          <div className="context-menu-sep" />
          <button
            onClick={() => {
              setMenu(null);
              props.onPasteOrder();
            }}
          >
            <ClipboardPaste size={15} /> Colar ordem do culto…
          </button>
          <button
            onClick={() => {
              setMenu(null);
              stepInput.current?.focus();
            }}
          >
            <ListChecks size={15} /> Adicionar etapa
          </button>
        </div>
      )}
    </aside>
  );
}
