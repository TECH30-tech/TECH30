import { RefObject } from "react";
import { redactedBars } from "../lib/constants";

interface Props {
  redactedRef: RefObject<HTMLDivElement | null>;
}

export function RedactedBars({ redactedRef }: Props) {
  return (
    <div
      ref={redactedRef}
      aria-hidden
      style={{
        marginTop: 38,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: 10,
        maxWidth: 540,
      }}
    >
      {redactedBars.map((bar, i) => (
        <span
          key={i}
          style={{
            display: "block",
            width: bar.width,
            height: bar.thin ? 1 : 11,
            background: "#e9e7e0",
            opacity: bar.thin ? 0.22 : 0.14,
            clipPath: "inset(0 100% 0 0)",
            ["--base" as string]: bar.thin ? "0.22" : "0.14",
          }}
        />
      ))}
    </div>
  );
}
