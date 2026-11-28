"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { STATUS_LINES, BOTTOM_LINES } from "./lib/homeContent";
import { pickWeighted } from "./lib/utils";
import { getCurrentMember } from "./lib/auth";
import { useBootReveal } from "./hooks/useBootReveal";
import { useHeroGlitch } from "./hooks/useHeroGlitch";
import { useStatusDot } from "./hooks/useStatusDot";
import { BackgroundLayers } from "./components/BackgroundLayers";
import { CornerBrackets } from "./components/CornerBrackets";
import { PageLabels } from "./components/PageLabels";
import { Headline } from "./components/Headline";
import { StatusBar } from "./components/StatusBar";
import { RedactedBars } from "./components/RedactedBars";
import { LiveCta } from "./components/LiveCta";
import { Navbar } from "./components/Navbar";
import { EnrollModal } from "./components/EnrollModal";
import { LoginModal } from "./components/LoginModal";

export default function Home() {
  const router = useRouter();
  const [statusLine, setStatusLine] = useState(STATUS_LINES[0].text);
  const [bottomLine, setBottomLine] = useState(BOTTOM_LINES[0].text);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  useEffect(() => {
    setStatusLine(pickWeighted(STATUS_LINES).text);
    setBottomLine(pickWeighted(BOTTOM_LINES).text);
    setIsLoggedIn(!!getCurrentMember());
  }, []);

  const headlineRef = useRef<HTMLHeadingElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const redactedRef = useRef<HTMLDivElement>(null);
  const gateRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  useBootReveal({ scanRef, coverRef, headlineRef, statusRef, redactedRef, gateRef });
  useHeroGlitch(headlineRef);
  useStatusDot();

  return (
    <>
      <Navbar onRegisterClick={() => setEnrollOpen(true)} />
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
        <LiveCta
          gateRef={gateRef}
          isLoggedIn={isLoggedIn}
          onEnter={() => (isLoggedIn ? router.push("/profile") : setEnrollOpen(true))}
          onLogin={() => setLoginOpen(true)}
        />
      </main>

      <EnrollModal
        isOpen={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        onSwitchToLogin={() => { setEnrollOpen(false); setLoginOpen(true); }}
      />
      <LoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => { setLoginOpen(false); router.push("/profile"); }}
        onSwitchToRegister={() => { setLoginOpen(false); setEnrollOpen(true); }}
      />
    </>
  );
}
