"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

interface Props {
  label?: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  onMouseEnter?: () => void;
}

export function GoogleSignIn({
  label = "CONTINUE WITH GOOGLE",
  className = "",
  style,
  disabled = false,
  onMouseEnter,
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleSignIn() {
    if (busy || disabled) return;
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/api/auth/callback`,
        },
      });
      if (error) {
        // Falls back to login screen with a readable code.
        router.push(`/login?error=oauth_start`);
      }
    } finally {
      // The redirect usually happens before this runs; reset just in case.
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignIn}
      onMouseEnter={onMouseEnter}
      disabled={busy || disabled}
      className={className}
      style={style}
      aria-busy={busy}
    >
      {busy ? "HANDSHAKE…" : label}
    </button>
  );
}
