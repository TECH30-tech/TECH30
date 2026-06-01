"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

const redactedBars = [
  { width: 64, thin: false },
  { width: 120, thin: true },
  { width: 32, thin: false },
  { width: 88, thin: false },
  { width: 56, thin: true },
  { width: 140, thin: false },
  { width: 24, thin: false },
  { width: 96, thin: true },
  { width: 48, thin: false },
];

export default function Home() {
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const redactedRef = useRef<HTMLDivElement>(null);
  const gateRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const watchCountRef = useRef<HTMLSpanElement>(null);
  const [sent, setSent] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  /* ---- boot / reveal sequence ---- */
  useEffect(() => {
    const scan = scanRef.current;
    const cover = coverRef.current;
    const headline = headlineRef.current;
    const status = statusRef.current;
    const redacted = redactedRef.current;
    const gate = gateRef.current;
    if (!scan || !cover || !headline || !status || !redacted || !gate) return;

    const tl = gsap.timeline({ delay: 0.05 });

    /* scan line wipes down + cover follows */
    tl.to(scan, {
      top: "100%",
      opacity: 0,
      duration: 1.25,
      ease: "power2.inOut",
      onStart() {
        gsap.set(scan, { opacity: 0 });
        gsap.to(scan, { opacity: 0.95, duration: 0.09, delay: 0 });
        gsap.to(scan, { opacity: 0, duration: 0.09, delay: 1.16 });
      },
    }, 0);
    tl.to(cover, {
      top: "100%",
      duration: 1.25,
      ease: "power2.inOut",
    }, 0);

    /* headline rise */
    tl.from(headline, {
      autoAlpha: 0,
      y: 10,
      duration: 0.6,
      ease: "power2.out",
    }, 0.46);

    /* status wipe */
    tl.fromTo(status,
      { clipPath: "inset(0 100% 0 0)" },
      { clipPath: "inset(0 0% 0 0)", duration: 0.85, ease: "power2.inOut" },
      0.62
    );

    /* redacted bars wipe + ambient ripple */
    const bars = redacted.querySelectorAll<HTMLElement>("span");
    bars.forEach((bar, i) => {
      const wipeDelay = 0.86 + i * 0.06;
      tl.fromTo(bar,
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: "inset(0 0% 0 0)", duration: 0.5, ease: "power2.inOut" },
        wipeDelay
      );
      const baseOpacity = redactedBars[i].thin ? 0.22 : 0.14;
      const rippleDelay = 2.20 + i * 0.13;
      gsap.to(bar, {
        keyframes: {
          "0%":   { opacity: baseOpacity },
          "7%":   { opacity: 0.52 },
          "16%":  { opacity: baseOpacity },
          "100%": { opacity: baseOpacity },
        },
        duration: 7,
        repeat: -1,
        delay: rippleDelay,
        ease: "none",
      });
    });

    /* gate kicker wipe */
    const kicker = gate.querySelector<HTMLElement>(".gate-kicker");
    const form = gate.querySelector<HTMLElement>("form");
    if (kicker) {
      tl.fromTo(kicker,
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: "inset(0 0% 0 0)", duration: 0.7, ease: "power2.inOut" },
        1.18
      );
    }
    if (form) {
      tl.fromTo(form,
        { scaleY: 0.04, opacity: 0, transformOrigin: "center" },
        { scaleY: 1, opacity: 1, duration: 0.6, ease: "power2.out" },
        1.42
      );
    }
  }, []);

  /* ---- status dot pulse ---- */
  useEffect(() => {
    const dot = document.getElementById("pulse-dot");
    if (!dot) return;
    gsap.to(dot, {
      opacity: 0.25,
      scale: 0.7,
      duration: 0.9,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
    });
  }, []);

  /* ---- watching counter ---- */
  useEffect(() => {
    const el = watchCountRef.current;
    if (!el) return;
    let n = 1200 + Math.floor(Math.random() * 2600);
    const fmt = (v: number) => v.toLocaleString("en-US");
    el.textContent = fmt(n);

    function tick() {
      const r = Math.random();
      if (r < 0.08) n -= 1;
      else if (r < 0.2) n += 2 + Math.floor(Math.random() * 3);
      else n += 1;
      if (el) el.textContent = fmt(n);
      setTimeout(tick, 2600 + Math.random() * 4200);
    }
    const t = setTimeout(tick, 3000);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      {/* faint grid */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 0,
          backgroundImage:
            "linear-gradient(to right, rgba(233,231,224,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(233,231,224,0.03) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      {/* grain */}
      <div
        style={{
          position: "fixed",
          inset: "-50%",
          width: "200%",
          height: "200%",
          pointerEvents: "none",
          zIndex: 60,
          opacity: 0.035,
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          animation: "grainShift 0.6s steps(2) infinite",
        }}
      />

      {/* cover + scan */}
      <div
        ref={coverRef}
        style={{
          position: "fixed",
          left: 0, right: 0, bottom: 0, top: 0,
          zIndex: 65,
          background: "#07070a",
          pointerEvents: "none",
        }}
      />
      <div
        ref={scanRef}
        style={{
          position: "fixed",
          left: 0, right: 0, top: 0,
          height: 2,
          zIndex: 70,
          background: "#e9e7e0",
          opacity: 0,
          pointerEvents: "none",
          boxShadow: "0 6px 22px -4px rgba(233,231,224,0.35)",
        }}
      />

      {/* corners */}
      {(["tl", "tr", "bl", "br"] as const).map((pos) => (
        <div
          key={pos}
          style={{
            position: "fixed",
            width: 20,
            height: 20,
            zIndex: 40,
            opacity: 0.25,
            pointerEvents: "none",
            ...(pos === "tl" ? { top: 22, left: 22 } :
               pos === "tr" ? { top: 22, right: 22 } :
               pos === "bl" ? { bottom: 22, left: 22 } :
                              { bottom: 22, right: 22 }),
          }}
        >
          <span style={{
            position: "absolute",
            background: "#e9e7e0",
            width: 20,
            height: 1,
            top: pos.startsWith("b") ? "auto" : 0,
            bottom: pos.startsWith("b") ? 0 : "auto",
            left: pos.endsWith("r") ? "auto" : 0,
            right: pos.endsWith("r") ? 0 : "auto",
          }} />
          <span style={{
            position: "absolute",
            background: "#e9e7e0",
            width: 1,
            height: 20,
            top: pos.startsWith("b") ? "auto" : 0,
            bottom: pos.startsWith("b") ? 0 : "auto",
            left: pos.endsWith("r") ? "auto" : 0,
            right: pos.endsWith("r") ? 0 : "auto",
          }} />
        </div>
      ))}

      {/* labels */}
      <div style={{
        position: "fixed", left: "50%", transform: "translateX(-50%)",
        zIndex: 40, fontSize: 11, letterSpacing: "0.34em",
        textTransform: "uppercase", opacity: 0.32, whiteSpace: "nowrap",
        pointerEvents: "none", top: 24,
        fontFamily: "'Space Mono', ui-monospace, monospace",
      }}>
        TRANSMISSION 00 &nbsp;//&nbsp; ENCRYPTED FEED &nbsp;//&nbsp; ▮▮▮ KHZ
      </div>
      <div style={{
        position: "fixed", left: "50%", transform: "translateX(-50%)",
        zIndex: 40, fontSize: 11, letterSpacing: "0.34em",
        textTransform: "uppercase", opacity: 0.32, whiteSpace: "nowrap",
        pointerEvents: "none", bottom: 24,
        fontFamily: "'Space Mono', ui-monospace, monospace",
      }}>
        DO NOT ATTEMPT TO RESPOND
      </div>

      {/* main stage */}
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
        {/* headline */}
        <h1
          ref={headlineRef}
          id="headline"
          className="headline"
          style={{
            position: "relative",
            fontFamily: "'Anton', sans-serif",
            fontWeight: 400,
            textTransform: "uppercase",
            lineHeight: 0.92,
            letterSpacing: "0.005em",
            fontSize: "clamp(3.2rem, 13.5vw, 13rem)",
            color: "#e9e7e0",
            maxWidth: "14ch",
          }}
        >
          <span className="ln" data-text="LOST IN" style={{ height: 180, fontSize: 198 }}>LOST IN</span>
          <span className="ln" data-text="TRANSMISSION">TRANSMISSION</span>
        </h1>

        {/* status */}
        <div
          ref={statusRef}
          style={{
            marginTop: 30,
            display: "flex",
            alignItems: "center",
            gap: 12,
            fontSize: 12,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "rgba(240,237,230,0.35)",
            clipPath: "inset(0 100% 0 0)",
          }}
        >
          <span
            id="pulse-dot"
            style={{
              width: 8,
              height: 8,
              background: "#e9e7e0",
              borderRadius: "50%",
              flex: "none",
            }}
          />
          <span>the transmission resumed 4 seconds ago — it has been broadcasting since before you arrived</span>
        </div>

        {/* redacted bars */}
        <div
          ref={redactedRef}
          aria-hidden
          style={{
            marginTop: 38,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "center",
            gap: 10,
            maxWidth: 540,
          }}
        >
          {redactedBars.map((bar, i) => (
            <span
              key={i}
              style={{
                display: "block",
                width: bar.width,
                height: bar.thin ? 1 : 11,
                background: "#e9e7e0",
                opacity: bar.thin ? 0.22 : 0.14,
                clipPath: "inset(0 100% 0 0)",
                ["--base" as string]: bar.thin ? "0.22" : "0.14",
              }}
            />
          ))}
        </div>

        {/* gate */}
        <div
          ref={gateRef}
          style={{ marginTop: 56, width: "100%", maxWidth: 440 }}
        >
          <div
            className="gate-kicker"
            style={{
              fontSize: 11,
              letterSpacing: "0.26em",
              textTransform: "uppercase",
              opacity: sent ? 0.25 : 0.45,
              marginBottom: 16,
              fontFamily: "'Space Mono', ui-monospace, monospace",
              clipPath: "inset(0 100% 0 0)",
            }}
          >
            Leave a frequency. We will open the channel to you first.
          </div>
          {!sent ? (
            <form
              id="form"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                if (!emailRef.current?.checkValidity()) {
                  emailRef.current?.reportValidity();
                  return;
                }
                setSent(true);
              }}
              style={{
                display: "flex",
                gap: 0,
                border: "1px solid rgba(233,231,224,0.18)",
              }}
            >
              <input
                ref={emailRef}
                type="email"
                id="email"
                placeholder="YOUR.NAME@SIGNAL"
                required
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  color: "#e9e7e0",
                  fontFamily: "'Space Mono', ui-monospace, monospace",
                  fontSize: 13,
                  letterSpacing: "0.08em",
                  padding: "15px 16px",
                  cursor: "none",
                }}
              />
              <button
                type="submit"
                style={{
                  background: "#e9e7e0",
                  color: "#07070a",
                  border: "none",
                  fontFamily: "'Space Mono', ui-monospace, monospace",
                  fontWeight: 700,
                  fontSize: 12,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  padding: "0 22px",
                  cursor: "none",
                  transition: "opacity 0.2s ease",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.82")}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
              >
                Transmit
              </button>
            </form>
          ) : (
            <div
              style={{
                fontSize: 12,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: "oklch(0.78 0.15 220)",
                lineHeight: 1.7,
                textAlign: "left",
                fontFamily: "'Space Mono', ui-monospace, monospace",
              }}
            >
              // RECEIVED. YOU ARE ON THE INTERCEPT LIST.<br />
              // WE ALREADY KNOW WHERE TO REACH YOU.
            </div>
          )}
        </div>
      </main>

      {/* watching counter */}
      <div style={{
        position: "fixed",
        right: 24,
        bottom: 48,
        zIndex: 40,
        fontSize: 11,
        letterSpacing: "0.2em",
        textTransform: "uppercase",
        opacity: 0.4,
        textAlign: "right",
        fontFamily: "'Space Mono', ui-monospace, monospace",
      }}>
        <b>
          <span
            ref={watchCountRef}
            style={{ fontWeight: 700, color: "oklch(0.70 0.20 32)" }}
          >0</span>
        </b>{" "}
        WATCHING THIS PAGE
      </div>
    </>
  );
}
