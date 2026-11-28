import { RefObject } from "react";

interface Props {
  headlineRef: RefObject<HTMLHeadingElement | null>;
  lines: string[];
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

export function Headline({ headlineRef, lines }: Props) {
  return (
    <h1
      ref={headlineRef}
      id="headline"
      className="headline"
      aria-label={lines.join(" ")}
      style={{
        position: "relative",
        fontFamily: "'Anton', sans-serif",
        fontWeight: 400,
        textTransform: "uppercase",
        lineHeight: 0.92,
        letterSpacing: "0.005em",
        fontSize: "clamp(3.2rem, 13.5vw, 13rem)",
        color: "#e9e7e0",
        maxWidth: "14ch",
      }}
    >
      <span className="ln headline-l1" style={{ height: 180, fontSize: 198 }}>
        <LineContent text={lines[0]} />
      </span>{" "}
      <span className="ln">
        <LineContent text={lines[1]} />
      </span>
    </h1>
  );
}
