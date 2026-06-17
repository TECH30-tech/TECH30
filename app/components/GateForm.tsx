import { RefObject } from "react";

interface Props {
  gateRef: RefObject<HTMLDivElement | null>;
  emailRef: RefObject<HTMLInputElement | null>;
  sent: boolean;
  setSent: (v: boolean) => void;
  onOpen?: (email: string) => void;
  isLoggedIn?: boolean;
  onTransit?: () => void;
}

export function GateForm({ gateRef, emailRef, sent, setSent, onOpen, isLoggedIn, onTransit }: Props) {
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
            opacity: sent ? 0.25 : 0.45,
            marginBottom: 16,
            fontFamily: "'Space Mono', ui-monospace, monospace",
            clipPath: "inset(0 100% 0 0)",
          }}
        >
          Leave a frequency. We will open the channel to you first.
        </div>
      )}
      {isLoggedIn ? (
        <form
          id="form"
          autoComplete="off"
          onSubmit={(e) => { e.preventDefault(); onTransit?.(); }}
          style={{
            display: "flex",
            gap: 0,
            border: "1px solid rgba(233,231,224,0.18)",
          }}
        >
          <button
            type="submit"
            style={{
              width: "100%",
              background: "#e9e7e0",
              color: "#07070a",
              border: "none",
              fontFamily: "'Space Mono', ui-monospace, monospace",
              fontWeight: 700,
              fontSize: 12,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              padding: "15px 22px",
              cursor: "none",
              transition: "opacity 0.2s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.82")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
          >
            Transit
          </button>
        </form>
      ) : !sent ? (
        <form
          id="form"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            if (onOpen) {
              onOpen(emailRef.current?.value || "");
            } else {
              if (!emailRef.current?.checkValidity()) {
                emailRef.current?.reportValidity();
                return;
              }
              setSent(true);
            }
          }}
          style={{
            display: "flex",
            gap: 0,
            border: "1px solid rgba(233,231,224,0.18)",
          }}
        >
          <input
            ref={emailRef}
            type="email"
            id="email"
            placeholder="YOUR.NAME@SIGNAL"
            required
            onFocus={() => {
              if (onOpen) {
                emailRef.current?.blur();
                onOpen(emailRef.current?.value || "");
              }
            }}
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              outline: "none",
              color: "#e9e7e0",
              fontFamily: "'Space Mono', ui-monospace, monospace",
              fontSize: 13,
              letterSpacing: "0.08em",
              padding: "15px 16px",
              cursor: "none",
            }}
          />
          <button
            type="submit"
            style={{
              background: "#e9e7e0",
              color: "#07070a",
              border: "none",
              fontFamily: "'Space Mono', ui-monospace, monospace",
              fontWeight: 700,
              fontSize: 12,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              padding: "0 22px",
              cursor: "none",
              transition: "opacity 0.2s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.82")}
            onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
          >
            Transmit
          </button>
        </form>
      ) : (
        <div
          style={{
            fontSize: 12,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: "oklch(0.78 0.15 220)",
            lineHeight: 1.7,
            textAlign: "left",
            fontFamily: "'Space Mono', ui-monospace, monospace",
          }}
        >
          // RECEIVED. YOU ARE ON THE INTERCEPT LIST.<br />
          // WE ALREADY KNOW WHERE TO REACH YOU.
        </div>
      )}
    </div>
  );
}
