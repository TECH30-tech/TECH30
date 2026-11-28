export default function ProfileLoading() {
  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0a0a0a",
        color: "#e9e7e0",
        fontFamily: "var(--font-space-mono), ui-monospace, monospace",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "120px 40px 80px",
      }}
    >
      <div
        className="t30-card"
        style={{
          width: 380,
          height: 520,
          background: "rgba(10,10,15,0.6)",
          border: "1px solid rgba(233,231,224,0.12)",
          animation: "pulse 1.6s ease-in-out infinite",
        }}
      />
    </main>
  );
}
