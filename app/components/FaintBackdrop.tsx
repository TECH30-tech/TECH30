const FLAKE_COUNT = 28;

// Deterministic, SSR-safe snowflake values so the markup is identical on
// server and client (no hydration mismatch).
function flakes() {
  return Array.from({ length: FLAKE_COUNT }, (_, i) => {
    const left = (i * 37) % 100;
    const duration = 5 + (i % 7);
    const delay = -((i * 0.7) % 10);
    const size = 2 + (i % 3);
    const opacity = 0.25 + ((i * 7) % 50) / 100;
    const drift = ((i * 11) % 30) - 15;
    return { left, duration, delay, size, opacity, drift };
  });
}

// Faint homepage-style backdrop for pages that don't need the full boot reveal.
// Grid plus lightweight CSS-only snow. No grain, no canvas, no JS loop.
export function FaintBackdrop() {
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

      {/* snow */}
      <div
        className="t30-snow"
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 60,
          overflow: "hidden",
        }}
      >
        {flakes().map((f, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${f.left}vw`,
              top: -8,
              width: f.size,
              height: f.size,
              borderRadius: "50%",
              background: "rgba(233,231,224,0.92)",
              opacity: f.opacity,
              animation: `snowFall ${f.duration}s linear infinite`,
              animationDelay: `${f.delay}s`,
              ["--snow-drift" as string]: `${f.drift}px`,
            }}
          />
        ))}
      </div>
    </>
  );
}
