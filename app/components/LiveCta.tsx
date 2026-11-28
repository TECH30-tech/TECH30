import { RefObject, useState } from "react";
import { useScramble } from "../hooks/useScramble";
import { CTA_LABEL, LOGIN_LABEL } from "../lib/homeContent";

interface Props {
  gateRef: RefObject<HTMLDivElement | null>;
  isLoggedIn: boolean;
  onEnter: () => void;
  onLogin: () => void;
}

export function LiveCta({ gateRef, isLoggedIn, onEnter, onLogin }: Props) {
  const [scramKey, setScramKey] = useState(0);
  const label = useScramble(CTA_LABEL, scramKey, 260);

  return (
    <div ref={gateRef} style={{ marginTop: 56, width: "100%", maxWidth: 440 }}>
      <div className="t30-transit-form">
        <button
          type="button"
          className="t30-transit-btn"
          aria-label={CTA_LABEL}
          onClick={onEnter}
          onMouseEnter={() => setScramKey((k) => k + 1)}
        >
          <span>{label}</span>
        </button>
      </div>
      {!isLoggedIn && (
        <button type="button" className="t30-live-login" onClick={onLogin}>
          {LOGIN_LABEL}
        </button>
      )}
    </div>
  );
}
