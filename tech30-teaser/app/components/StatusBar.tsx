import { RefObject } from "react";

interface Props {
  statusRef: RefObject<HTMLDivElement | null>;
  statusLine: string;
}

export function StatusBar({ statusRef, statusLine }: Props) {
  return (
    <div
      ref={statusRef}
      style={{
        marginTop: 30,
        display: "flex",
        alignItems: "center",
        gap: 12,
        fontSize: 12,
        letterSpacing: "0.22em",
        textTransform: "uppercase",
        color: "rgba(240,237,230,0.62)",
        clipPath: "inset(0 100% 0 0)",
      }}
    >
      <span
        id="pulse-dot"
        style={{
          width: 8,
          height: 8,
          background: "#e9e7e0",
          borderRadius: "50%",
          flex: "none",
        }}
      />
      <span>{statusLine}</span>
    </div>
  );
}
