import { RefObject } from "react";
import Link from "next/link";
import { GoogleSignIn } from "./GoogleSignIn";

interface Props {
  gateRef: RefObject<HTMLDivElement | null>;
  firstName: string | null;
}

export function GateForm({ gateRef, firstName }: Props) {
  const signedIn = firstName !== null;

  return (
    <div ref={gateRef} className="t30-cta-row">
      {signedIn ? (
        <Link href="/profile" className="t30-cta">ENTER →</Link>
      ) : (
        <GoogleSignIn label="CONTINUE WITH GOOGLE →" className="t30-cta" />
      )}
      <span className="t30-cta-note">
        {!signedIn ? "SIGN IN TO ENTER" : firstName ? `WELCOME BACK, ${firstName}` : "WELCOME BACK"}
      </span>
    </div>
  );
}
