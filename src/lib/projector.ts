import { isTauri } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import {
  PhysicalPosition,
  PhysicalSize,
  availableMonitors,
  currentMonitor,
  getCurrentWindow,
} from "@tauri-apps/api/window";
import { WebviewWindow, getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { Slide } from "./data";

export type ProjectorMessage =
  | { type: "show"; slide: Slide }
  | { type: "clear" }
  | { type: "ready" }
  | { type: "key"; key: string };

const LABEL = "projector";
const EVENT = "projector";
const channel =
  typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel("open-church");

let current: ProjectorMessage = { type: "clear" };
let browserWindow: Window | null = null;

export function sendToProjector(message: ProjectorMessage) {
  if (message.type === "show" || message.type === "clear") current = message;
  if (isTauri()) void emitTo(LABEL, EVENT, message);
  else channel?.postMessage(message);
}

export function listenProjector(
  handler: (message: ProjectorMessage) => void,
): () => void {
  if (isTauri()) {
    const unlisten = getCurrentWebviewWindow().listen<ProjectorMessage>(EVENT, (e) => handler(e.payload));
    return () => void unlisten.then((fn) => fn());
  }
  const onMessage = (e: MessageEvent<ProjectorMessage>) => handler(e.data);
  channel?.addEventListener("message", onMessage);
  return () => channel?.removeEventListener("message", onMessage);
}

/** Called by the main window: a projector that just loaded asks for the current slide. */
export function answerReady(): () => void {
  return listenProjector((m) => {
    if (m.type === "ready") sendToProjector(current);
  });
}

/** Sent by the projector window to the main window. */
export function sendToMain(message: ProjectorMessage) {
  if (isTauri()) void emitTo("main", EVENT, message);
  else channel?.postMessage(message);
}

export async function isProjectorOpen(): Promise<boolean> {
  if (isTauri()) return (await WebviewWindow.getByLabel(LABEL)) !== null;
  return !!browserWindow && !browserWindow.closed;
}

/** Opens the projector on the second monitor (fullscreen). With one monitor it opens a normal window. */
export async function openProjector(): Promise<void> {
  if (await isProjectorOpen()) return;
  if (!isTauri()) {
    browserWindow = window.open("/#/projector", LABEL, "width=960,height=540");
    return;
  }

  const monitors = await availableMonitors();
  const here = await currentMonitor();
  const target = monitors.find(
    (m) =>
      m.name !== here?.name ||
      m.position.x !== here?.position.x ||
      m.position.y !== here?.position.y,
  );

  const win = new WebviewWindow(LABEL, {
    url: "/#/projector",
    title: "Open Church — Projeção",
    width: 960,
    height: 540,
    backgroundColor: "#000000",
    decorations: !target,
    visible: false,
    focus: false,
  });

  await new Promise<void>((resolve, reject) => {
    void win.once("tauri://created", () => resolve());
    void win.once("tauri://error", (e) => reject(e.payload));
  });

  if (target) {
    await win.setPosition(
      new PhysicalPosition(target.position.x, target.position.y),
    );
    await win.setSize(new PhysicalSize(target.size.width, target.size.height));
    await win.show();
    await win.setFullscreen(true);
  } else {
    await win.show();
  }
  // macOS gives the new fullscreen window the keyboard; the operator keeps working in the main window.
  await getCurrentWindow().setFocus();
}

export async function closeProjector(): Promise<void> {
  if (isTauri()) {
    await (await WebviewWindow.getByLabel(LABEL))?.destroy();
  } else {
    browserWindow?.close();
    browserWindow = null;
  }
}
