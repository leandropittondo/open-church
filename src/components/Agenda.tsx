import { Copy, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Book, Song } from "../lib/data";
import { itemTitle } from "../lib/items";
import {
  type Service,
  addDays,
  duplicateService,
  newService,
  today,
} from "../lib/store";
import { ItemIcon } from "./ServicePanel";

type Props = {
  services: Service[];
  setServices: (fn: (prev: Service[]) => Service[]) => void;
  activeId: string;
  setActiveId: (id: string) => void;
  songsById: Map<string, Song>;
  books: Book[] | null;
};

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return {
    day: String(d).padStart(2, "0"),
    month: date
      .toLocaleDateString("pt-BR", { month: "short" })
      .replace(".", ""),
    weekday: date.toLocaleDateString("pt-BR", { weekday: "long" }),
  };
}

export function Agenda({
  services,
  setServices,
  activeId,
  setActiveId,
  songsById,
  books,
}: Props) {
  const [date, setDate] = useState(today());
  const [time, setTime] = useState("19:00");
  const [name, setName] = useState("Culto");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const add = (service: Service) => {
    setServices((prev) => [...prev, service]);
    setActiveId(service.id);
  };

  const remove = (id: string) => {
    setServices((prev) => {
      const rest = prev.filter((s) => s.id !== id);
      return rest.length ? rest : [newService()];
    });
    setConfirmDelete(null);
  };

  const now = today();
  const upcoming = services
    .filter((s) => s.date >= now)
    .sort((a, b) =>
      (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")),
    );
  const past = services
    .filter((s) => s.date < now)
    .sort((a, b) => b.date.localeCompare(a.date));

  const card = (s: Service) => {
    const p = parts(s.date);
    return (
      <div
        key={s.id}
        className={`agenda-card ${s.id === activeId ? "is-selected" : ""}`}
        onClick={() => setActiveId(s.id)}
      >
        <div className="agenda-date">
          <span className="agenda-day">{p.day}</span>
          <span className="agenda-month">{p.month}</span>
        </div>
        <div className="agenda-body">
          <div className="agenda-head">
            <span className="item-text">
              <span className="item-title">{s.name || "Culto"}</span>
              <span className="item-sub">
                {p.weekday}
                {s.time ? ` · ${s.time}` : ""} · {s.items.length}{" "}
                {s.items.length === 1 ? "item" : "itens"}
              </span>
            </span>
            <span
              className="row-actions on-hover"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="icon-btn sm"
                title="Duplicar para a semana seguinte"
                onClick={() => add(duplicateService(s, addDays(s.date, 7)))}
              >
                <Copy size={13} />
              </button>
              {confirmDelete === s.id ? (
                <button className="btn sm danger" onClick={() => remove(s.id)}>
                  Excluir?
                </button>
              ) : (
                <button
                  className="icon-btn sm"
                  title="Excluir culto"
                  onClick={() => setConfirmDelete(s.id)}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </span>
          </div>
          {s.items.length > 0 && (
            <ol className="agenda-order">
              {s.items.map((item) => (
                <li key={item.key}>
                  <ItemIcon item={item} />
                  <span className="agenda-order-title">
                    {itemTitle(item, songsById, books)}
                  </span>
                  {item.person && (
                    <span className="agenda-person">{item.person}</span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="library-pane">
      <div className="agenda-new">
        <input
          className="control"
          value={name}
          placeholder="Nome"
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="control date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value || today())}
        />
        <input
          className="control time"
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
        <button
          className="btn primary"
          onClick={() =>
            add(newService({ name: name.trim() || "Culto", date, time }))
          }
        >
          <Plus size={14} /> Agendar
        </button>
      </div>
      <div className="agenda-list" onMouseLeave={() => setConfirmDelete(null)}>
        <div className="eyebrow group">Próximos</div>
        {upcoming.length ? (
          upcoming.map(card)
        ) : (
          <p className="empty">Nenhum culto agendado.</p>
        )}
        {past.length > 0 && <div className="eyebrow group">Anteriores</div>}
        {past.map(card)}
      </div>
    </div>
  );
}
