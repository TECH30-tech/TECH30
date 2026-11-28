"use client";

import { useEffect, useRef } from "react";

interface Props {
  children: React.ReactNode;
}

export function ProfileShell({ children }: Props) {
  const navigating = useRef(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !navigating.current) {
        navigating.current = true;
        // Hard navigation avoids the soft-nav fetch pile-up that starved the
        // connection pool in dev. See discussion in phase-8b-member-list.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/members");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function onBackdropClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.closest(".t30-card") || navigating.current) {
      return;
    }
    navigating.current = true;
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/members");
  }

  return (
    <div
      onClick={onBackdropClick}
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "120px 40px 80px",
      }}
    >
      {children}
    </div>
  );
}
