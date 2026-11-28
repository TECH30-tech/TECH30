import { RefObject } from "react";

interface Props {
  watchCountRef: RefObject<HTMLSpanElement | null>;
}

export function WatchingCounter({ watchCountRef }: Props) {
  return (
    <div className="t30-watching" style={{
      position: "fixed",
      right: 24,
      bottom: 22,
      zIndex: 40,
      fontSize: 11,
      letterSpacing: "0.2em",
      textTransform: "uppercase",
      opacity: 0.4,
      textAlign: "right",
      fontFamily: "'Space Mono', ui-monospace, monospace",
    }}>
      <b>
        <span
          ref={watchCountRef}
          style={{ fontWeight: 700, color: "oklch(0.70 0.20 32)" }}
        >0</span>
      </b>{" "}
      WATCHING THIS PAGE
    </div>
  );
}
