"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { useBootReveal } from "../hooks/useBootReveal";
import { useHeroGlitch } from "../hooks/useHeroGlitch";
import { BootLayers } from "./BootLayers";
import { ChannelsRail } from "./ChannelsRail";
import { Headline } from "./Headline";
import { GateForm } from "./GateForm";
import { HOME_COPY, type HomePhase } from "../lib/homeContent";

// Empty string when the account has no name; never derived from the email.
function firstNameOf(user: User): string {
  const name = user.user_metadata?.full_name || user.user_metadata?.name;
  return typeof name === "string" ? name.trim().split(/\s+/)[0] : "";
}

export function HomeClient() {
  const [phase, setPhase] = useState<HomePhase>("lost");
  // null means signed out
  const [firstName, setFirstName] = useState<string | null>(null);
  const showLive = useCallback(() => setPhase("live"), []);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      // Dev login (next dev only): signed in, no Google name.
      setFirstName(data.session ? firstNameOf(data.session.user) : document.body.dataset.devAuth ? "" : null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) setFirstName(firstNameOf(session.user));
      if (event === "SIGNED_OUT") setFirstName(null);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const headlineRef = useRef<HTMLHeadingElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const gateRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);

  useBootReveal({ scanRef, coverRef, headlineRef, labelRef, gateRef });
  useHeroGlitch(headlineRef, showLive);

  return (
    <>
      <BootLayers coverRef={coverRef} scanRef={scanRef} />

      <main className="t30-home">
        <section className="t30-home-hero">
          <div ref={labelRef} className="t30-home-label">
            <span className="t30-home-dot" aria-hidden="true" />
            <span>{HOME_COPY[phase].label}</span>
          </div>
          <Headline headlineRef={headlineRef} phase={phase} />
          <p className="sr-only" aria-live="polite">
            {phase === "live" ? HOME_COPY.liveAnnouncement : ""}
          </p>
          <GateForm gateRef={gateRef} firstName={firstName} />
        </section>
        <ChannelsRail />
      </main>
    </>
  );
}
