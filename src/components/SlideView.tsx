import { useLayoutEffect, useRef } from "react";
import type { Slide } from "../lib/data";

/** Black slide with white text that shrinks until it fits. Used by the projector and the previews. */
export function SlideView({
  slide,
  className = "",
}: {
  slide: Slide | null;
  className?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = frame.current;
    const el = text.current;
    const content = inner.current;
    if (!box || !el || !content) return;
    const fit = () => {
      const h = box.clientHeight;
      const w = box.clientWidth;
      if (!h || !w) return;
      let lo = h * 0.02;
      let hi = h * 0.11;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        el.style.fontSize = `${mid}px`;
        if (
          el.scrollHeight <= el.clientHeight + 1 &&
          el.scrollWidth <= el.clientWidth + 1
        )
          lo = mid;
        else hi = mid;
      }
      el.style.fontSize = `${lo}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [slide?.text, slide?.caption]);

  return (
    <div ref={frame} className={`slide ${className}`}>
      {slide?.image && <img className="slide-image" src={slide.image} alt="" />}
      {slide && !slide.image && (
        <>
          <div ref={text} className="slide-text">
            <div ref={inner}>{slide.text}</div>
          </div>
          {slide.caption && (
            <div className="slide-caption">{slide.caption}</div>
          )}
        </>
      )}
    </div>
  );
}
