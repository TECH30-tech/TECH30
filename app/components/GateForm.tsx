import { RefObject, useState } from "react";
import { useScramble } from "../hooks/useScramble";
import { GoogleSignIn } from "./GoogleSignIn";

interface Props {
  gateRef: RefObject<HTMLDivElement | null>;
  isLoggedIn?: boolean;
  onTransit?: () => void;
}

export function GateForm({ gateRef, isLoggedIn, onTransit }: Props) {
  const [scramKey, setScramKey] = useState(0);
  const transitLabel = useScramble("TRANSIT", scramKey, 260);

  return (
    <div
      ref={gateRef}
      style={{ marginTop: 56, width: "100%", maxWidth: 440 }}
    >
      {!isLoggedIn && (
        <div
          className="gate-kicker"
          style={{
            fontSize: 11,
            letterSpacing: "0.26em",
            textTransform: "uppercase",
            opacity: 0.45,
            marginBottom: 16,
            fontFamily: "'Space Mono', ui-monospace, monospace",
            clipPath: "inset(0 100% 0 0)",
          }}
        >
          Sign in once. Your credential is issued automatically.
        </div>
      )}
      {isLoggedIn ? (
        <form
          id="form"
          autoComplete="off"
          className="t30-transit-form"
          onSubmit={(e) => { e.preventDefault(); onTransit?.(); }}
        >
          <button
            type="submit"
            className="t30-transit-btn"
            onMouseEnter={() => setScramKey((k) => k + 1)}
          >
            <span>{transitLabel}</span>
          </button>
        </form>
      ) : (
        <GoogleSignIn
          label="CONTINUE WITH GOOGLE"
          className="t30-transit-btn"
          style={{ width: "100%" }}
        />
      )}
    </div>
  );
}
