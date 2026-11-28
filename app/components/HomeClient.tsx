"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { STATUS_LINES, BOTTOM_LINES } from "../lib/constants";
import { pickWeighted } from "../lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useBootReveal } from "../hooks/useBootReveal";
import { useHeroGlitch } from "../hooks/useHeroGlitch";
import { useStatusDot } from "../hooks/useStatusDot";
import { useWatchCounter } from "../hooks/useWatchCounter";
import { BackgroundLayers } from "./BackgroundLayers";
import { CornerBrackets } from "./CornerBrackets";
import { PageLabels } from "./PageLabels";
import { Headline } from "./Headline";
import { StatusBar } from "./StatusBar";
import { RedactedBars } from "./RedactedBars";
import { GateForm } from "./GateForm";
import { WatchingCounter } from "./WatchingCounter";

export function HomeClient() {
  const router = useRouter();
  const [statusLine] = useState(() => pickWeighted(STATUS_LINES).text);
  const [bottomLine] = useState(() => pickWeighted(BOTTOM_LINES).text);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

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
  useHeroGlitch(headlineRef);
  useStatusDot();
  useWatchCounter(watchCountRef);

  return (
    <>
      <BackgroundLayers coverRef={coverRef} scanRef={scanRef} />
      <CornerBrackets />
      <PageLabels bottomLine={bottomLine} />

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
        <Headline headlineRef={headlineRef} />
        <StatusBar statusRef={statusRef} statusLine={statusLine} />
        <RedactedBars redactedRef={redactedRef} />
        <GateForm
          gateRef={gateRef}
          isLoggedIn={isLoggedIn}
          onTransit={() => router.push("/profile")}
        />
        <WatchingCounter watchCountRef={watchCountRef} />
      </main>
    </>
  );
}
