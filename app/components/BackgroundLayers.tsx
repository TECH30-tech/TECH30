import { RefObject } from "react";

interface Props {
  coverRef: RefObject<HTMLDivElement | null>;
  scanRef: RefObject<HTMLDivElement | null>;
}

export function BackgroundLayers({ coverRef, scanRef }: Props) {
  return (
    <>
      {/* faint grid */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 0,
          backgroundImage:
            "linear-gradient(to right, rgba(233,231,224,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(233,231,224,0.03) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      {/* grain */}
      <div
        className="t30-grain"
        style={{
          position: "fixed",
          inset: "-50%",
          width: "200%",
          height: "200%",
          pointerEvents: "none",
          zIndex: 60,
          opacity: 0.035,
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          animation: "grainShift 0.6s steps(2) infinite",
        }}
      />

      {/* cover */}
      <div
        ref={coverRef}
        style={{
          position: "fixed",
          left: 0, right: 0, bottom: 0, top: 0,
          zIndex: 65,
          background: "#07070a",
          pointerEvents: "none",
        }}
      />

      {/* scan line */}
      <div
        ref={scanRef}
        style={{
          position: "fixed",
          left: 0, right: 0, top: 0,
          height: 2,
          zIndex: 70,
          background: "#5655527b",
          opacity: 0,
          pointerEvents: "none",
          boxShadow: "0 6px 22px -4px rgba(233,231,224,0.35)",
        }}
      />
    </>
  );
}
