import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Music,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import { useState } from "react";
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
};

export function ItemIcon({ item }: { item: ServiceItem }) {
  if (item.kind === "song") return <Music size={14} />;
  if (item.kind === "reading") return <BookOpen size={14} />;
  return <ListChecks size={14} />;
}

export function ServicePanel(props: Props) {
  const { service, update, songsById, books } = props;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [newStep, setNewStep] = useState("");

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
    <aside className="sidebar">
      <div className="panel-head">
        <span className="eyebrow">Culto</span>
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
                {formatDate(s.date)} · {s.name}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="select-icon" />
        </div>
        <input
          className="control"
          value={service.name}
          placeholder="Nome do culto"
          onChange={(e) => update((s) => ({ ...s, name: e.target.value }))}
        />
        <div className="service-fields">
          <input
            className="control"
            type="date"
            value={service.date}
            onChange={(e) =>
              update((s) => ({ ...s, date: e.target.value || s.date }))
            }
          />
          <input
            className="control time"
            type="time"
            value={service.time ?? ""}
            onChange={(e) => update((s) => ({ ...s, time: e.target.value }))}
          />
        </div>
      </div>

      <div className="service-list">
        {service.items.length === 0 && (
          <p className="empty">
            Monte a ordem do culto: músicas, leituras e etapas como oração e
            avisos.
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
          ].join(" ");
          return (
            <div
              key={item.key}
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
                  {item.person
                    ? `${itemKind(item)} · ${item.person}`
                    : itemKind(item)}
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
    </aside>
  );
}
