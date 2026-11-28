export function WaitingScreen() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "120px 40px 80px",
        background: "#07070a",
        color: "#e9e7e0",
        fontFamily: "var(--font-space-mono), ui-monospace, monospace",
      }}
    >
      <div style={{ textAlign: "center", maxWidth: 420 }}>
        <div
          style={{
            fontFamily: "var(--font-anton), Anton, sans-serif",
            fontSize: "clamp(42px, 10vw, 72px)",
            textTransform: "uppercase",
            lineHeight: 0.95,
            marginBottom: 18,
          }}
        >
          Standing By
        </div>
        <p style={{ fontSize: 12, letterSpacing: "0.12em", opacity: 0.55, lineHeight: 1.7 }}>
          Your account is pending approval.
          <br />
          You will be notified once access is granted.
        </p>
      </div>
    </main>
  );
}
