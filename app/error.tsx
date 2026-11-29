"use client";

export default function ErrorScreen({ retry }: { retry: () => void }) {
  return (
    <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 24, padding: 24, textAlign: "center" }}>
      <h1 style={{ fontSize: 14, fontWeight: 400, letterSpacing: "0.16em", textTransform: "uppercase" }}>
        Something went wrong.
      </h1>
      <button type="button" className="t30-cta" onClick={() => retry()}>Try again</button>
    </main>
  );
}
