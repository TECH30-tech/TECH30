"use client";

import { useEffect, useRef, useState } from "react";
import { copyText } from "./copyText";

export function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    if (!(await copyText(email))) return;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }

  return (
    <>
      <button type="button" className="subs-copy" aria-label="Copy email" data-copied={copied || undefined} onClick={copy}>
        {copied ? (
          "COPIED"
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="9" y="9" width="12" height="12" />
            <path d="M5 15V3h12" />
          </svg>
        )}
      </button>
      <span className="sr-only" aria-live="polite">{copied ? "Email copied" : ""}</span>
    </>
  );
}
