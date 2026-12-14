import { Check, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Book, Song } from "../lib/data";
import { itemTitle } from "../lib/items";
import {
  type Service,
  addDays,
  duplicateService,
  isoDate,
  newService,
  today,
} from "../lib/store";
import { DateField } from "./DateField";
import { ItemIcon } from "./ServicePanel";

type Props = {
  services: Service[];
  setServices: (fn: (prev: Service[]) => Service[]) => void;
  activeId: string;
  setActiveId: (id: string) => void;
  songsById: Map<string, Song>;
  books: Book[] | null;
};

type Draft = { id: string | null; name: string; date: string; time: string };

function dateParts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return {
    day: String(d),
    month: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
    weekday: date.toLocaleDateString("pt-BR", { weekday: "long" }),
  };
}

function nextSunday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return isoDate(d);
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function summary(s: Service): string {
  const songs = s.items.filter((i) => i.kind === "song").length;
  const readings = s.items.filter((i) => i.kind === "reading").length;
  const steps = s.items.filter((i) => i.kind === "step").length;
  const out = [
    songs && plural(songs, "música", "músicas"),
    readings && plural(readings, "leitura", "leituras"),
    steps && plural(steps, "etapa", "etapas"),
  ].filter(Boolean);
  return out.length ? out.join(" · ") : "Ordem vazia";
}

export function Agenda({ services, setServices, activeId, setActiveId, songsById, books }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const now = today();
  const byDate = (a: Service, b: Service) =>
    (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""));
  const upcoming = services.filter((s) => s.date >= now).sort(byDate);
  const past = services.filter((s) => s.date < now).sort((a, b) => byDate(b, a));
  const nextId = upcoming[0]?.id;

  const saveDraft = () => {
    if (!draft) return;
    const fields = { name: draft.name.trim() || "Culto", date: draft.date || now, time: draft.time };
    if (draft.id) {
      const id = draft.id;
      setServices((prev) => prev.map((s) => (s.id === id ? { ...s, ...fields } : s)));
    } else {
      const created = newService(fields);
      setServices((prev) => [...prev, created]);
      setActiveId(created.id);
    }
    setDraft(null);
  };

  const remove = (id: string) => {
    setServices((prev) => {
      const rest = prev.filter((s) => s.id !== id);
      return rest.length ? rest : [newService()];
    });
    setConfirmDelete(null);
  };

  const duplicate = (s: Service) => {
    const copy = duplicateService(s, addDays(s.date, 7));
    setServices((prev) => [...prev, copy]);
    setActiveId(copy.id);
  };

  const form = (
    <form
      className="agenda-form"
      onSubmit={(e) => {
        e.preventDefault();
        saveDraft();
      }}
    >
      <input
        className="control"
        autoFocus
        value={draft?.name ?? ""}
        placeholder="Nome do culto"
        onChange={(e) => setDraft((d) => d && { ...d, name: e.target.value })}
      />
      <div className="agenda-form-row">
        <DateField value={draft?.date ?? ""} onChange={(date) => setDraft((d) => d && { ...d, date })} />
        <input
          className="control time"
          type="time"
          value={draft?.time ?? ""}
          onChange={(e) => setDraft((d) => d && { ...d, time: e.target.value })}
        />
        <button type="button" className="btn" onClick={() => setDraft(null)}>
          Cancelar
        </button>
        <button type="submit" className="btn primary">
          <Check size={14} /> {draft?.id ? "Salvar" : "Criar"}
        </button>
      </div>
    </form>
  );

  const card = (s: Service) => {
    if (draft?.id === s.id)
      return (
        <div key={s.id} className="agenda-card is-editing">
          {form}
        </div>
      );
    const p = dateParts(s.date);
    const active = s.id === activeId;
    return (
      <div
        key={s.id}
        className={`agenda-card ${active ? "is-active" : ""} ${s.date < now ? "is-past" : ""}`}
        onClick={() => setActiveId(s.id)}
      >
        <div className="agenda-row">
          <div className="agenda-date">
            <span className="agenda-day">{p.day}</span>
            <span className="agenda-month">{p.month}</span>
          </div>
          <div className="item-text">
            <span className="agenda-title">
              <span className="item-title">{s.name || "Culto"}</span>
              {s.date === now ? (
                <span className="badge live">Hoje</span>
              ) : s.id === nextId ? (
                <span className="badge">Próximo</span>
              ) : null}
            </span>
            <span className="item-sub agenda-when">
              {p.weekday}
              {s.time ? `, ${s.time}` : ""} · {summary(s)}
            </span>
          </div>
          <span className="row-actions on-hover" onClick={(e) => e.stopPropagation()}>
            <button
              className="icon-btn"
              title="Editar nome, data e hora"
              onClick={() => setDraft({ id: s.id, name: s.name, date: s.date, time: s.time ?? "" })}
            >
              <Pencil size={14} />
            </button>
            <button className="icon-btn" title="Duplicar para a semana seguinte" onClick={() => duplicate(s)}>
              <Copy size={14} />
            </button>
            {confirmDelete === s.id ? (
              <button className="btn sm danger" onClick={() => remove(s.id)}>
                Excluir?
              </button>
            ) : (
              <button className="icon-btn" title="Excluir culto" onClick={() => setConfirmDelete(s.id)}>
                <Trash2 size={14} />
              </button>
            )}
          </span>
        </div>
        {active && (
          <div className="agenda-detail">
            {s.items.length ? (
              <ol className="agenda-order">
                {s.items.map((item) => (
                  <li key={item.key}>
                    <ItemIcon item={item} />
                    <span className="agenda-order-title">{itemTitle(item, songsById, books)}</span>
                    {item.person && <span className="agenda-person">{item.person}</span>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="agenda-empty">
                Monte a ordem no painel à esquerda: adicione músicas, leituras e etapas.
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="library-pane">
      <div className="pane-toolbar">
        <span className="hint">Clique em um culto para abrir a ordem dele à esquerda.</span>
        <button
          className="btn primary"
          onClick={() => setDraft({ id: null, name: "Culto", date: nextSunday(), time: "19:00" })}
        >
          <Plus size={14} /> Novo culto
        </button>
      </div>
      <div className="agenda-list" onMouseLeave={() => setConfirmDelete(null)}>
        {draft && !draft.id && <div className="agenda-card is-editing">{form}</div>}
        <div className="section-label">Próximos</div>
        {upcoming.length ? upcoming.map(card) : <p className="empty">Nenhum culto agendado.</p>}
        {past.length > 0 && <div className="section-label">Anteriores</div>}
        {past.map(card)}
      </div>
    </div>
  );
}
