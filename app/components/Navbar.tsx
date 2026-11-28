"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { createClient } from "@/lib/supabase/client";
import { extractInitials } from "../lib/utils";
import { useNavGlField } from "../hooks/useNavGlField";
import { GoogleSignIn } from "./GoogleSignIn";

export function Navbar({ isAdmin }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [initials, setInitials] = useState("··");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const turbRef = useRef<SVGFETurbulenceElement>(null);
  const dispRef = useRef<SVGFEDisplacementMapElement>(null);
  const noiseAnimRef = useRef<number>(0);
  const noiseStateRef = useRef({ scale: 0, phase: 0, active: false });
  const activeTabRef = useRef<HTMLElement | null>(null);

  const { canvasRef, onMouseMove, onMouseLeave } = useNavGlField();

  function updateFromSession(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null) {
    if (user) {
      const name =
        (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
        (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
        user.email ||
        "";
      setInitials(name ? extractInitials(name) : "··");
      setIsLoggedIn(true);
    } else {
      setInitials("··");
      setIsLoggedIn(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- portal guard, runs once after hydration
    setMounted(true);

    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      updateFromSession(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN") updateFromSession(session?.user ?? null);
      if (event === "SIGNED_OUT") updateFromSession(null);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // SVG turbulence noise burst for locked tabs
  const startNoiseBurst = (el: HTMLElement) => {
    if (activeTabRef.current && activeTabRef.current !== el) {
      activeTabRef.current.classList.remove("t30-noising");
    }
    activeTabRef.current = el;
    el.classList.add("t30-noising");

    const state = noiseStateRef.current;
    state.active = true;
    state.scale = 0;
    state.phase = 0;
    cancelAnimationFrame(noiseAnimRef.current);

    const step = () => {
      if (!state.active) return;
      state.phase += 0.055;
      state.scale =
        state.scale < 13
          ? Math.min(13, state.scale + 2.8)
          : 7 + Math.sin(state.phase * 3.1) * 3;
      const freq = 0.55 + Math.sin(state.phase * 1.7) * 0.18;
      turbRef.current?.setAttribute("baseFrequency", `${freq.toFixed(3)} ${(freq * 0.85).toFixed(3)}`);
      dispRef.current?.setAttribute("scale", state.scale.toFixed(1));
      noiseAnimRef.current = requestAnimationFrame(step);
    };
    noiseAnimRef.current = requestAnimationFrame(step);
  };

  const stopNoiseBurst = (el: HTMLElement) => {
    const state = noiseStateRef.current;
    state.active = false;
    cancelAnimationFrame(noiseAnimRef.current);

    const decay = () => {
      state.scale *= 0.74;
      if (state.scale > 0.4) {
        dispRef.current?.setAttribute("scale", state.scale.toFixed(1));
        noiseAnimRef.current = requestAnimationFrame(decay);
      } else {
        dispRef.current?.setAttribute("scale", "0");
        el.classList.remove("t30-noising");
        activeTabRef.current = null;
      }
    };
    noiseAnimRef.current = requestAnimationFrame(decay);
  };

  // GSAP dropdown open/close
  useEffect(() => {
    const el = dropRef.current;
    if (!el) return;

    if (dropOpen) {
      gsap.killTweensOf(el);
      gsap.set(el, { display: "flex" });
      gsap.fromTo(
        el,
        { opacity: 0, y: -6, scaleY: 0.92, transformOrigin: "top right" },
        { opacity: 1, y: 0, scaleY: 1, duration: 0.26, ease: "power3.out" }
      );
    } else {
      if (el.style.display === "none") return;
      gsap.killTweensOf(el);
      gsap.to(el, {
        opacity: 0,
        y: -4,
        scaleY: 0.95,
        transformOrigin: "top right",
        duration: 0.15,
        ease: "power2.in",
        onComplete: () => gsap.set(el, { display: "none" }),
      });
    }
  }, [dropOpen]);

  // Outside click
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (
        wrapRef.current && !wrapRef.current.contains(e.target as Node) &&
        dropRef.current && !dropRef.current.contains(e.target as Node)
      ) {
        setDropOpen(false);
      }
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setInitials("··");
    setIsLoggedIn(false);
    setDropOpen(false);
    router.push("/");
  }

  const isProfile = pathname === "/profile";
  const isMembers = pathname === "/members";

  return (
    <>
      {/* SVG filter defs for noise burst on locked tabs */}
      <svg width="0" height="0" aria-hidden style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <filter id="t30-static" x="-15%" y="-15%" width="130%" height="130%">
            <feTurbulence
              ref={turbRef}
              type="turbulence"
              baseFrequency="0.55 0.47"
              numOctaves="3"
              seed="7"
              result="turbulence"
            />
            <feDisplacementMap
              ref={dispRef}
              in="SourceGraphic"
              in2="turbulence"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <nav
        className="t30-nav"
        onMouseMove={onMouseMove}
        onMouseLeave={onMouseLeave}
      >
        {/* WebGL electromagnetic field — cursor-reactive amber glow */}
        <canvas ref={canvasRef} className="t30-nav-canvas" aria-hidden />

        <div className="t30-nav-tabs">
          <Link className="t30-nav-tab t30-brand t30-active" href="/">
            <span className="t30-nav-brandsig" />
            TECH30
          </Link>
          <Link
            className={`t30-nav-tab${isMembers ? " t30-active" : ""}`}
            href="/members"
          >
            Members
          </Link>
          <button
            className="t30-nav-tab t30-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Global L.<span className="t30-lock" />
            <span className="t30-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="t30-nav-tab t30-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Hall of Fame<span className="t30-lock" />
            <span className="t30-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="t30-nav-tab t30-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Community<span className="t30-lock" />
            <span className="t30-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="t30-nav-tab t30-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Tech30<span className="t30-lock" />
            <span className="t30-tip">ACCESS LOCKED</span>
          </button>
          <button
            className="t30-nav-tab t30-locked"
            onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
            onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
          >
            Games<span className="t30-lock" />
            <span className="t30-tip">ACCESS LOCKED</span>
          </button>
        </div>

        <div className="t30-nav-right">
          <div className="t30-nav-prof-wrap" ref={wrapRef}>
            <button
              className="t30-nav-prof"
              aria-label="profile"
              onClick={() => setDropOpen((v) => !v)}
            >
              <span>{initials}</span>
            </button>
          </div>
        </div>
      </nav>

      {mounted && createPortal(
        <div ref={dropRef} className="t30-nav-drop" style={{ display: "none" }}>
          <div className="t30-dd-head">NODE STATUS</div>
          {isLoggedIn ? (
            <>
              <a
                href="/profile"
                className={`t30-dd-link${isProfile ? " t30-dd-active" : ""}`}
                onClick={() => setDropOpen(false)}
              >
                View Credential <span>{isProfile ? "●" : "↗"}</span>
              </a>
              {isAdmin && (
                <a
                  href="/admin"
                  className="t30-dd-link"
                  onClick={() => setDropOpen(false)}
                >
                  Admin <span>↗</span>
                </a>
              )}
              <button className="t30-dd-lock">
                Settings <span>LOCKED</span>
              </button>
              <button className="t30-dd-lock">
                Preferences <span>LOCKED</span>
              </button>
              <button onClick={handleSignOut}>
                Sign Out <span>↩</span>
              </button>
            </>
          ) : (
            <>
              <button className="t30-dd-lock">
                View Credential <span>LOCKED</span>
              </button>
              <GoogleSignIn
                label="CONTINUE WITH GOOGLE"
                className="t30-dd-google"
              />
              <a
                href="/login"
                className="t30-dd-link"
                onClick={() => setDropOpen(false)}
              >
                Sign In <span>→</span>
              </a>
            </>
          )}
        </div>,
        document.body
      )}
    </>
  );
}
