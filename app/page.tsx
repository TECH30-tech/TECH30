"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { STATUS_LINES, BOTTOM_LINES } from "./lib/constants";
import { pickWeighted } from "./lib/utils";
import { getCurrentMember } from "./lib/auth";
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
  const watchCountRef = useRef<HTMLSpanElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [capturedEmail, setCapturedEmail] = useState("");

  useBootReveal({ scanRef, coverRef, headlineRef, statusRef, redactedRef, gateRef });
  useHeroGlitch(headlineRef);
  useStatusDot();
  useWatchCounter(watchCountRef);

  return (
    <>
      <Navbar onRegisterClick={() => { setCapturedEmail(emailRef.current?.value || ""); setEnrollOpen(true); }} />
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
          emailRef={emailRef}
          sent={sent}
          setSent={setSent}
          onOpen={(email) => { setCapturedEmail(email); setEnrollOpen(true); }}
          isLoggedIn={isLoggedIn}
          onTransit={() => router.push("/profile")}
        />
      </main>

      <WatchingCounter watchCountRef={watchCountRef} />
      <EnrollModal
        isOpen={enrollOpen}
        initialEmail={capturedEmail}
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
