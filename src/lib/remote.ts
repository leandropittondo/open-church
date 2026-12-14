import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export type RemoteCommand =
  | { action: "next" | "prev" | "blank" | "stop" }
  | { action: "present"; item: number }
  | { action: "goto"; index: number };

export type RemoteInfo = { url: string | null; port: number | null };

const TOKEN_KEY = "open-church:remote-token";

function token(): string {
  let t = localStorage.getItem(TOKEN_KEY);
  if (!t) {
    t = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    localStorage.setItem(TOKEN_KEY, t);
  }
  return t;
}

export async function startRemote(): Promise<RemoteInfo | null> {
  if (!isTauri()) return null;
  return invoke<RemoteInfo>("start_remote", { token: token() });
}

export function publishRemoteState(state: unknown) {
  if (isTauri()) void invoke("set_remote_state", { state: JSON.stringify(state) });
}

export function listenRemote(handler: (command: RemoteCommand) => void): () => void {
  if (!isTauri()) return () => {};
  const unlisten = getCurrentWebviewWindow().listen<RemoteCommand>("remote-command", (e) => handler(e.payload));
  return () => void unlisten.then((fn) => fn());
}
