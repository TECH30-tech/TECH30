import { RefObject } from "react";
import { HOME_COPY, type HomePhase } from "../lib/homeContent";

interface Props {
  headlineRef: RefObject<HTMLHeadingElement | null>;
  phase: HomePhase;
}

// React owns all text, including the glitch overlays; useHeroGlitch only animates these elements.
function LineContent({ text }: { text: string }) {
  return (
    <>
      <span>{text}</span>
      <span className="glitch-layer" data-layer="a" aria-hidden="true">{text}</span>
      <span className="glitch-layer" data-layer="b" aria-hidden="true">{text}</span>
    </>
  );
}

export function Headline({ headlineRef, phase }: Props) {
  const lines = HOME_COPY[phase].headline;
  return (
    <h1
      ref={headlineRef}
      id="headline"
      className="headline"
      data-phase={phase}
      aria-label={lines.join(" ").trim()}
    >
      {/* keyed by position: the glitch hook holds these elements across the text swap */}
      {lines.map((line, i) => (
        <span key={i} className="ln">
          <LineContent text={line} />
        </span>
      ))}
    </h1>
  );
}
