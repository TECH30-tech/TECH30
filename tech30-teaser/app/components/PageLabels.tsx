import { KICKER } from "../lib/homeContent";

interface Props {
  bottomLine: string;
}

const labelStyle = {
  position: "fixed" as const,
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 40,
  fontSize: 11,
  letterSpacing: "0.34em",
  textTransform: "uppercase" as const,
  opacity: 0.62,
  whiteSpace: "nowrap" as const,
  pointerEvents: "none" as const,
  fontFamily: "'Space Mono', ui-monospace, monospace",
};

export function PageLabels({ bottomLine }: Props) {
  return (
    <>
      <div className="t30-label-top" style={{ ...labelStyle, top: 74 }}>
        {KICKER.join("\u00a0 // \u00a0")}
      </div>
      <div className="t30-label-bottom" style={{ ...labelStyle, bottom: 24 }}>
        {bottomLine}
      </div>
    </>
  );
}
