export function CornerBrackets() {
  return (
    <>
      {(["tl", "tr", "bl", "br"] as const).map((pos) => (
        <div
          key={pos}
          style={{
            position: "fixed",
            width: 20,
            height: 20,
            zIndex: 40,
            opacity: 0.25,
            pointerEvents: "none",
            ...(pos === "tl" ? { top: 22, left: 22 } :
               pos === "tr" ? { top: 22, right: 22 } :
               pos === "bl" ? { bottom: 22, left: 22 } :
                              { bottom: 22, right: 22 }),
          }}
        >
          <span style={{
            position: "absolute",
            background: "#e9e7e0",
            width: 20,
            height: 1,
            top: pos.startsWith("b") ? "auto" : 0,
            bottom: pos.startsWith("b") ? 0 : "auto",
            left: pos.endsWith("r") ? "auto" : 0,
            right: pos.endsWith("r") ? 0 : "auto",
          }} />
          <span style={{
            position: "absolute",
            background: "#e9e7e0",
            width: 1,
            height: 20,
            top: pos.startsWith("b") ? "auto" : 0,
            bottom: pos.startsWith("b") ? 0 : "auto",
            left: pos.endsWith("r") ? "auto" : 0,
            right: pos.endsWith("r") ? 0 : "auto",
          }} />
        </div>
      ))}
    </>
  );
}
