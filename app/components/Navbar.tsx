"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getCurrentMember, logout } from "../lib/auth";
import { LoginModal } from "./LoginModal";
import { EnrollModal } from "./EnrollModal";

interface Props {
  onRegisterClick?: () => void;
}

export function Navbar({ onRegisterClick }: Props) {
  const pathname = usePathname();
  const [initials, setInitials] = useState("··");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  function readAuth() {
    const m = getCurrentMember();
    if (m?.name) {
      setInitials(
        m.name
          .trim()
          .split(/\s+/)
          .map((w: string) => w[0])
          .slice(0, 2)
          .join("")
          .toUpperCase()
      );
      setIsLoggedIn(true);
    } else {
      setInitials("··");
      setIsLoggedIn(false);
    }
  }

  useEffect(() => {
    readAuth();
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setDropOpen(false);
      }
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  function handleSignOut() {
    logout();
    setInitials("··");
    setIsLoggedIn(false);
    setDropOpen(false);
    // Full reload so profile page clears
    window.location.href = "/";
  }

  function handleRegister() {
    setDropOpen(false);
    if (onRegisterClick) {
      onRegisterClick();
    } else {
      setRegisterOpen(true);
    }
  }

  function handleLogin() {
    setDropOpen(false);
    setLoginOpen(true);
  }

  function handleLoginSuccess() {
    setLoginOpen(false);
    window.location.href = "/profile";
  }

  const isProfile = pathname === "/profile";

  return (
    <>
      <nav className="sz-nav">
        <div className="sz-nav-tabs">
          <a className="sz-nav-tab sz-brand sz-active" href="/">
            <span className="sz-nav-brandsig" />
            SOCIALIZ
          </a>
          <button className="sz-nav-tab sz-locked">
            Global L.<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button className="sz-nav-tab sz-locked">
            Hall of Fame<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button className="sz-nav-tab sz-locked">
            Community<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button className="sz-nav-tab sz-locked">
            Tech30<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
          <button className="sz-nav-tab sz-locked">
            Games<span className="sz-lock" />
            <span className="sz-tip">ACCESS LOCKED</span>
          </button>
        </div>
        <div className="sz-nav-right">
          <div className="sz-nav-prof-wrap" ref={wrapRef}>
            <button
              className="sz-nav-prof"
              aria-label="profile"
              onClick={() => setDropOpen((v) => !v)}
            >
              <span>{initials}</span>
            </button>
            <div className={`sz-nav-drop${dropOpen ? " sz-open" : ""}`}>
              <div className="sz-dd-head">NODE STATUS</div>
              {isLoggedIn ? (
                <>
                  <a
                    href="/profile"
                    className={`sz-dd-link${isProfile ? " sz-dd-active" : ""}`}
                    onClick={() => setDropOpen(false)}
                  >
                    View Credential <span>{isProfile ? "●" : "↗"}</span>
                  </a>
                  <button className="sz-dd-lock">
                    Settings <span>LOCKED</span>
                  </button>
                  <button className="sz-dd-lock">
                    Preferences <span>LOCKED</span>
                  </button>
                  <button onClick={handleSignOut}>
                    Sign Out <span>↩</span>
                  </button>
                </>
              ) : (
                <>
                  <button className="sz-dd-lock">
                    View Credential <span>LOCKED</span>
                  </button>
                  <button onClick={handleRegister}>
                    Register <span>→</span>
                  </button>
                  <button onClick={handleLogin}>
                    Login <span>→</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      <LoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={handleLoginSuccess}
      />

      {/* Only render own EnrollModal when no external register handler */}
      {!onRegisterClick && (
        <EnrollModal
          isOpen={registerOpen}
          onClose={() => setRegisterOpen(false)}
        />
      )}
    </>
  );
}
