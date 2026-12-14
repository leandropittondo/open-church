import {
  ChevronLeft,
  ChevronRight,
  MonitorOff,
  MonitorPlay,
  Square,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { Slide } from "../lib/data";
import { SlideView } from "./SlideView";

export type Live = {
  key: string;
  title: string;
  slides: Slide[];
  index: number;
};

type Props = {
  title: string | null;
  slides: Slide[];
  selectedKey: string | null;
  live: Live | null;
  blank: boolean;
  projectorOpen: boolean;
  onGoLive: (index: number) => void;
  onStep: (delta: number) => void;
  onToggleBlank: () => void;
  onToggleProjector: () => void;
};

export function Stage(props: Props) {
  const { live, slides, selectedKey } = props;
  const liveSlide = live && !props.blank ? live.slides[live.index] : null;
  const isLiveSelection = !!live && live.key === selectedKey;
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isLiveSelection) return;
    grid.current
      ?.querySelector(".slide-card.is-live")
      ?.scrollIntoView({ block: "nearest" });
  }, [isLiveSelection, live?.index]);

  return (
    <section className="stage">
      <div className="live-panel">
        <div className="panel-head">
          <span className="eyebrow">
            {live ? <span className="live-dot" /> : null}
            {live ? "Ao vivo" : "Projeção"}
          </span>
          <button
            className={`btn sm ${props.projectorOpen ? "" : "primary"}`}
            onClick={props.onToggleProjector}
          >
            {props.projectorOpen ? (
              <MonitorOff size={14} />
            ) : (
              <MonitorPlay size={14} />
            )}
            {props.projectorOpen ? "Fechar projeção" : "Abrir projeção"}
          </button>
        </div>
        <SlideView slide={liveSlide} className="slide-preview" />
        <div className="live-controls">
          <span className="live-title">
            {live
              ? `${live.title} · ${live.slides[live.index]?.note ? `versículo ${live.slides[live.index].note}` : `${live.index + 1}/${live.slides.length}`}`
              : "Nada no ar"}
            {live?.slides[live.index]?.chapterEnd && <span className="badge warn">Último versículo do capítulo</span>}
          </span>
          <div className="row-actions">
            <button
              className="icon-btn"
              title="Anterior (←)"
              disabled={!live}
              onClick={() => props.onStep(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              className="icon-btn"
              title="Próximo (→ ou espaço)"
              disabled={!live}
              onClick={() => props.onStep(1)}
            >
              <ChevronRight size={16} />
            </button>
            <button
              className={`btn sm ${props.blank ? "danger" : ""}`}
              title="Tela preta (B)"
              onClick={props.onToggleBlank}
            >
              <Square size={12} fill="currentColor" />{" "}
              {props.blank ? "Tela preta ativa" : "Tela preta"}
            </button>
          </div>
        </div>
      </div>

      <div className="slides-panel">
        <div className="panel-head">
          <span className="eyebrow">{props.title ?? "Slides"}</span>
          {props.title && (
            <span className="hint">Clique para exibir · ← → para navegar</span>
          )}
        </div>
        {slides.length === 0 ? (
          <p className="empty">
            Selecione uma música ou leitura para ver os slides.
          </p>
        ) : (
          <div className="slide-grid" ref={grid}>
            {slides.map((slide, i) => {
              const isLive = isLiveSelection && live.index === i;
              return (
                <button
                  key={i}
                  className={`slide-card ${isLive ? "is-live" : ""}`}
                  onClick={() => props.onGoLive(i)}
                >
                  <span className="slide-card-label">
                    {slide.label || `${i + 1}`}
                    {slide.chapterEnd && " · fim do capítulo"}
                  </span>
                  {slide.image ? (
                    <img className="slide-card-image" src={slide.image} alt="" />
                  ) : (
                    <span className="slide-card-text">{slide.text}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
