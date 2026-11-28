"use client";
import { useState, useEffect, useRef } from "react";
import { findMemberByEmail, setCurrentMember } from "../lib/auth";
import { isValidEmail } from "../lib/utils";
import { useScramble } from "../hooks/useScramble";
import { useModalLifecycle } from "../hooks/useModalLifecycle";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onSwitchToRegister?: () => void;
}

export function LoginModal({ isOpen, onClose, onSuccess, onSwitchToRegister }: Props) {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const KICKER = "Enter your frequency";
  const scrambledKicker = useScramble(KICKER, isOpen, 380);
  const scrambledErr = useScramble(err, err, 200);
  const [connectScramKey, setConnectScramKey] = useState(0);
  const scrambledConnect = useScramble("CONNECT →", connectScramKey, 260);

  useModalLifecycle(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setEmail("");
      setErr("");
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  function handleSubmit() {
    if (!isValidEmail(email)) {
      setErr("// INVALID FREQUENCY");
      return;
    }
    const found = findMemberByEmail(email);
    if (!found) {
      setErr("// FREQUENCY NOT REGISTERED");
      return;
    }
    setCurrentMember(found);
    onSuccess();
  }

  return (
    <>
      <div
        className={`sz-scrim${isOpen ? " sz-show" : ""}`}
        onClick={onClose}
      />
      <div
        className={`sz-enroll${isOpen ? " sz-show" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Login"
      >
        <div className="sz-enroll-inner">
          <div className="sz-enroll-top">
            <div className="sz-enroll-title">
              RE-ESTABLISH SIGNAL
            </div>
            <button
              className="sz-enroll-x"
              onClick={onClose}
              aria-label="close"
            >
              ✕
            </button>
          </div>
          <div className="sz-enroll-prog">
            <div className="sz-enroll-step">RETURNING NODE</div>
            <div className="sz-enroll-segs">
              <span className="sz-on" />
            </div>
          </div>
          <div className="sz-enroll-body">
            <div className="sz-enroll-kicker">{scrambledKicker}</div>
            <div className="sz-enroll-field">
              <input
                ref={inputRef}
                type="email"
                placeholder="YOU@SIGNAL"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErr(""); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div className={`sz-enroll-err${err ? " sz-show" : ""}`}>
              {scrambledErr}
            </div>
            <button className="sz-enroll-next" onClick={handleSubmit} onMouseEnter={() => setConnectScramKey((k) => k + 1)}>
              <span>{scrambledConnect}</span>
            </button>
          </div>
          <div className="sz-enroll-nav">
            <button className="sz-enroll-back sz-hide">← BACK</button>
            {onSwitchToRegister ? (
              <button className="sz-enroll-switch" onClick={onSwitchToRegister}>
                New frequency (reister)&nbsp;→
              </button>
            ) : (
              <div className="sz-enroll-hint">SIGNAL AUTHENTICATION</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
