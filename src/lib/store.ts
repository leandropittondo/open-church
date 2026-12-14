import { useEffect, useState } from "react";
import type { Reading } from "./data";

/** `person` is who leads that part of the service (the roster); `label` is its role in the order ("Prelúdio"). */
type ItemBase = { key: string; person?: string; label?: string };

export type ServiceItem =
  | (ItemBase & { kind: "song"; songId: string })
  | (ItemBase & { kind: "reading" } & Reading)
  | (ItemBase & { kind: "step"; title: string })
  | (ItemBase & { kind: "image"; imageId: string; title: string })
  | (ItemBase & { kind: "document"; docId: string; ref: string; title: string });

export type Service = {
  id: string;
  name: string;
  date: string;
  time?: string;
  items: ServiceItem[];
};

const KEY = "open-church:services";

export function uid(): string {
  return crypto.randomUUID();
}

export function today(): string {
  return isoDate(new Date());
}

export function isoDate(d: Date): string {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function newService(fields: Partial<Service> = {}): Service {
  return { id: uid(), name: "Culto", date: today(), time: "19:00", items: [], ...fields };
}

/** Copies the order of a service to another date, with new item keys. */
export function duplicateService(service: Service, date: string): Service {
  return {
    ...service,
    id: uid(),
    date,
    items: service.items.map((item) => ({ ...item, key: uid() })),
  };
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d + days));
}

function read(): Service[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(parsed) && parsed.length) return parsed;
  } catch {
    // Corrupt storage falls back to a fresh service.
  }
  return [newService()];
}

export function useServices() {
  const [services, setServices] = useState<Service[]>(read);
  useEffect(
    () => localStorage.setItem(KEY, JSON.stringify(services)),
    [services],
  );
  return [services, setServices] as const;
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}
