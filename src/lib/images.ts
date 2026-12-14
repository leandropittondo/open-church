import { uid } from "./store";

/**
 * Images shown as slides. They are resized to fit 1920x1080 and kept in IndexedDB as data URLs
 * (localStorage is too small); the service item only stores the id.
 */
const DB = "open-church";
const STORE = "images";
const MAX_W = 1920;
const MAX_H = 1080;

let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function request<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const req = run(d.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
      }),
  );
}

async function resize(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_W / bitmap.width, MAX_H / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.9);
}

export async function saveImage(file: File): Promise<{ id: string; url: string }> {
  const url = await resize(file);
  const id = uid();
  await request("readwrite", (s) => s.put(url, id));
  return { id, url };
}

export function loadImage(id: string): Promise<string | undefined> {
  return request<string | undefined>("readonly", (s) => s.get(id));
}
