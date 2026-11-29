"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GoogleSignIn } from "../components/GoogleSignIn";
import { useScramble } from "../hooks/useScramble";

const MESSAGES: Record<string, string> = {
  missing_code: "The sign-in link was incomplete. Try again.",
  auth_callback: "Google sign-in failed. Try again.",
  access_denied: "You cancelled the Google sign-in.",
  provider_error: "Google returned an error. Try again later.",
  no_session: "We couldn't create your session. Try again.",
  profile_init: "We couldn't set up your profile. Try again.",
  oauth_start: "Could not start Google sign-in. Try again.",
};

export default function LoginForm() {
  const params = useSearchParams();
  const errorCode = params.get("error") || "";
  const redirectTo = params.get("redirectTo") || "/profile";
  const message =
    MESSAGES[errorCode] || (errorCode ? "Something went wrong. Try again." : "");
  const scrambledTitle = useScramble("ESTABLISH SIGNAL", true, 360);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "#0a0a0a",
        color: "#e9e7e0",
        fontFamily: "'Space Mono', ui-monospace, monospace",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          border: "1px solid rgba(233,231,224,0.18)",
          padding: "36px 28px",
        }}
      >
        <div
          style={{
            fontFamily: "Anton, Impact, sans-serif",
            fontSize: 32,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          {scrambledTitle}
        </div>
        <div
          style={{
            fontSize: 11,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            opacity: 0.5,
            marginBottom: 32,
          }}
        >
          One account. One channel. No passwords.
        </div>

        <GoogleSignIn
          label="CONTINUE WITH GOOGLE"
          className="t30-transit-btn"
          style={{ width: "100%" }}
          redirectTo={redirectTo}
        />

        {message && (
          <div
            style={{
              marginTop: 20,
              fontSize: 12,
              color: "oklch(0.78 0.15 220)",
              letterSpacing: "0.08em",
              lineHeight: 1.6,
            }}
          >
            {message}
          </div>
        )}

        <Link
          href="/"
          style={{
            display: "inline-block",
            marginTop: 28,
            fontSize: 11,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "rgba(233,231,224,0.55)",
            textDecoration: "none",
          }}
        >
          ← Return to transmission
        </Link>
      </div>
    </main>
  );
}
