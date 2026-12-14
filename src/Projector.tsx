import { useEffect, useState } from "react";
import { SlideView } from "./components/SlideView";
import type { Slide } from "./lib/data";
import { listenProjector, sendToMain } from "./lib/projector";

// Keys pressed while the projector window has focus are handled by the main window.
const FORWARDED = new Set(["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "PageDown", "PageUp", " ", "Escape", "b", "B", "."]);

export function Projector() {
  const [slide, setSlide] = useState<Slide | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("projector-root");
    const stop = listenProjector((m) => {
      if (m.type === "show") setSlide(m.slide);
      if (m.type === "clear") setSlide(null);
    });
    const onKey = (e: KeyboardEvent) => {
      if (!FORWARDED.has(e.key)) return;
      e.preventDefault();
      sendToMain({ type: "key", key: e.key });
    };
    window.addEventListener("keydown", onKey);
    sendToMain({ type: "ready" });
    return () => {
      stop();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="projector">
      <SlideView key={slide?.text ?? "empty"} slide={slide} className="slide-live" />
    </div>
  );
}
