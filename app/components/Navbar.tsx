"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { createClient } from "@/lib/supabase/client";
import { extractInitials } from "../lib/utils";
import { useNavGlField } from "../hooks/useNavGlField";
import { NAV_ITEMS } from "../lib/navItems";

// `minimal` omits the links on home, where the channels rail holds them.
export function Navbar({ isAdmin, minimal }: { isAdmin?: boolean; minimal?: boolean }) {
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
    // Phones scroll the tab row sideways: keep the current page's tab in view.
    const active = document.querySelector<HTMLElement>(".t30-nav-tabs .t30-active");
    const row = active?.parentElement;
    if (active && row && row.scrollWidth > row.clientWidth) {
      row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
    }

    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      const devEmail = document.body.dataset.devAuth;
      updateFromSession(data.session?.user ?? (devEmail ? { email: devEmail } : null));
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

  return (
    <>
      {/* SVG filter defs for noise burst on locked tabs */}
      {!minimal && (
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
      )}

      <nav
        className="t30-nav"
        onMouseMove={onMouseMove}
        onMouseLeave={onMouseLeave}
      >
        {/* WebGL electromagnetic field — cursor-reactive amber glow */}
        {!minimal && <canvas ref={canvasRef} className="t30-nav-canvas" aria-hidden />}

        <div className="t30-nav-left">
          <Link className="t30-nav-tab t30-brand" href="/">
            <span className="t30-nav-brandsig" aria-hidden="true" />
            TECH30
          </Link>
          {!minimal && (
            <div className="t30-nav-tabs">
              {NAV_ITEMS.map(({ label, href }) =>
                href ? (
                  <Link
                    key={label}
                    className={`t30-nav-tab${pathname === href ? " t30-active" : ""}`}
                    href={href}
                  >
                    {label}
                  </Link>
                ) : (
                  <button
                    key={label}
                    type="button"
                    aria-disabled="true"
                    className="t30-nav-tab t30-locked"
                    onMouseEnter={(e) => startNoiseBurst(e.currentTarget)}
                    onMouseLeave={(e) => stopNoiseBurst(e.currentTarget)}
                  >
                    {label}
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="4" y="11" width="16" height="10" rx="1" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                    <span className="t30-tip">ACCESS LOCKED</span>
                  </button>
                )
              )}
            </div>
          )}
        </div>

        <div className="t30-nav-right">
          {isLoggedIn ? (
            <div className="t30-nav-prof-wrap" ref={wrapRef}>
              <button
                className="t30-nav-prof"
                aria-label="profile"
                onClick={() => setDropOpen((v) => !v)}
              >
                <span>{initials}</span>
              </button>
            </div>
          ) : (
            <Link className="t30-nav-signin" href="/login">Sign In</Link>
          )}
        </div>
      </nav>

      {mounted && isLoggedIn && createPortal(
        <div ref={dropRef} className="t30-nav-drop" style={{ display: "none" }}>
          <div className="t30-dd-head">NODE STATUS</div>
          <Link
            href="/profile"
            className={`t30-dd-link${isProfile ? " t30-dd-active" : ""}`}
            onClick={() => setDropOpen(false)}
          >
            View Credential <span>{isProfile ? "●" : "↗"}</span>
          </Link>
          {isAdmin && (
            <Link
              href="/admin"
              className="t30-dd-link"
              onClick={() => setDropOpen(false)}
            >
              Admin <span>↗</span>
            </Link>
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
        </div>,
        document.body
      )}
    </>
  );
}
