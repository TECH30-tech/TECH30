"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { HOME_COPY, type HomePhase } from "./lib/homeContent";
import { pickWeighted } from "./lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useBootReveal } from "./hooks/useBootReveal";
import { useHeroGlitch } from "./hooks/useHeroGlitch";
import { useStatusDot } from "./hooks/useStatusDot";
import { useWatchCounter } from "./hooks/useWatchCounter";
import { BackgroundLayers } from "./components/BackgroundLayers";
import { CornerBrackets } from "./components/CornerBrackets";
import { PageLabels } from "./components/PageLabels";
import { Headline } from "./components/Headline";
import { StatusBar } from "./components/StatusBar";
import { RedactedBars } from "./components/RedactedBars";
import { GateForm } from "./components/GateForm";
import { WatchingCounter } from "./components/WatchingCounter";
import { Navbar } from "./components/Navbar";

export default function Home() {
  const router = useRouter();
  const [phase, setPhase] = useState<HomePhase>("lost");
  const [lines, setLines] = useState(() => ({
    lost: { status: HOME_COPY.lost.statusLines[0].text, bottom: HOME_COPY.lost.bottomLines[0].text },
    live: { status: HOME_COPY.live.statusLines[0].text, bottom: HOME_COPY.live.bottomLines[0].text },
  }));
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const showLive = useCallback(() => setPhase("live"), []);

  // Random picks run after mount so the server and client first renders match
  useEffect(() => {
    const pick = ({ statusLines, bottomLines }: typeof HOME_COPY.lost) => ({
      status: pickWeighted(statusLines).text,
      bottom: pickWeighted(bottomLines).text,
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines({ lost: pick(HOME_COPY.lost), live: pick(HOME_COPY.live) });
  }, []);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      setIsLoggedIn(!!data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") setIsLoggedIn(true);
      if (event === "SIGNED_OUT") setIsLoggedIn(false);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const headlineRef = useRef<HTMLHeadingElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const redactedRef = useRef<HTMLDivElement>(null);
  const gateRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const watchCountRef = useRef<HTMLSpanElement>(null);

  useBootReveal({ scanRef, coverRef, headlineRef, statusRef, redactedRef, gateRef });
  useHeroGlitch(headlineRef, showLive);
  useStatusDot();
  useWatchCounter(watchCountRef);

  return (
    <>
      <Navbar />
      <BackgroundLayers coverRef={coverRef} scanRef={scanRef} />
      <CornerBrackets />
      <PageLabels kicker={HOME_COPY[phase].kicker} bottomLine={lines[phase].bottom} />

      <main style={{
        position: "relative",
        zIndex: 10,
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "120px 24px",
      }}>
        <Headline headlineRef={headlineRef} lines={HOME_COPY[phase].headline} />
        <p className="sr-only" aria-live="polite">
          {phase === "live" ? HOME_COPY.liveAnnouncement : ""}
        </p>
        <StatusBar statusRef={statusRef} statusLine={lines[phase].status} />
        <RedactedBars redactedRef={redactedRef} />
        <GateForm
          gateRef={gateRef}
          isLoggedIn={isLoggedIn}
          onTransit={() => router.push("/profile")}
        />
      </main>

      <WatchingCounter watchCountRef={watchCountRef} />
    </>
  );
}
