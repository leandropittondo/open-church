import { CalendarDays } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import { ptBR } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { isoDate } from "../lib/store";

function parse(iso: string): Date | undefined {
  const [y, m, d] = iso.split("-").map(Number);
  return y ? new Date(y, m - 1, d) : undefined;
}

/** Date button with a calendar popover. Value is an ISO date (yyyy-mm-dd). */
export function DateField({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const selected = parse(value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!popover.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const toggle = () => {
    const r = button.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 6, left: r.left });
    setOpen((v) => !v);
  };

  return (
    <>
      <button type="button" ref={button} className="control date-field" onClick={toggle}>
        <CalendarDays size={15} />
        <span>
          {selected
            ? selected.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
            : "Escolher data"}
        </span>
      </button>
      {open && (
        <div ref={popover} className="date-popover" style={pos}>
          <DayPicker
            mode="single"
            locale={ptBR}
            selected={selected}
            defaultMonth={selected}
            onSelect={(d) => {
              if (d) onChange(isoDate(d));
              setOpen(false);
            }}
          />
        </div>
      )}
    </>
  );
}
