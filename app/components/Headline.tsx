import { RefObject } from "react";

interface Props {
  headlineRef: RefObject<HTMLHeadingElement | null>;
}

export function Headline({ headlineRef }: Props) {
  return (
    <h1
      ref={headlineRef}
      id="headline"
      className="headline"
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
      <span className="ln headline-l1" data-text="LOST IN" style={{ height: 180, fontSize: 198 }}>LOST IN</span>
      <span className="ln" data-text="TRANSMISSION">TRANSMISSION</span>
    </h1>
  );
}
