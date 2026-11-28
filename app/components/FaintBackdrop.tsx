const FLAKE_COUNT = 28;

interface Props {
  atmosphere?: "snow" | "grain";
}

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

// Faint backdrop for pages that don't need the full homepage boot reveal.
// Grid plus either lightweight CSS-only snow or the homepage grain.
export function FaintBackdrop({ atmosphere = "snow" }: Props) {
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

      {atmosphere === "grain" ? (
        <div
          className="t30-grain"
          aria-hidden="true"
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
      ) : (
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
      )}
    </>
  );
}
