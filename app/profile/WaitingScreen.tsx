"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function WaitingScreen() {
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/");
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "120px 40px 80px",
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
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 32 }}>
          <Link className="t30-btn" href="/">
            <span>Home</span>
          </Link>
          <button type="button" className="t30-btn" onClick={signOut}>
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </main>
  );
}
