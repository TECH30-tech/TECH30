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
        className={`t30-scrim${isOpen ? " t30-show" : ""}`}
        onClick={onClose}
      />
      <div
        className={`t30-enroll${isOpen ? " t30-show" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Login"
      >
        <div className="t30-enroll-inner">
          <div className="t30-enroll-top">
            <div className="t30-enroll-title">
              RE-ESTABLISH SIGNAL
            </div>
            <button
              className="t30-enroll-x"
              onClick={onClose}
              aria-label="close"
            >
              ✕
            </button>
          </div>
          <div className="t30-enroll-prog">
            <div className="t30-enroll-step">RETURNING NODE</div>
            <div className="t30-enroll-segs">
              <span className="t30-on" />
            </div>
          </div>
          <div className="t30-enroll-body">
            <div className="t30-enroll-kicker">{scrambledKicker}</div>
            <div className="t30-enroll-field">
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
            <div className={`t30-enroll-err${err ? " t30-show" : ""}`}>
              {scrambledErr}
            </div>
            <button className="t30-enroll-next" onClick={handleSubmit} onMouseEnter={() => setConnectScramKey((k) => k + 1)}>
              <span>{scrambledConnect}</span>
            </button>
          </div>
          <div className="t30-enroll-nav">
            <button className="t30-enroll-back t30-hide">← BACK</button>
            {onSwitchToRegister ? (
              <button className="t30-enroll-switch" onClick={onSwitchToRegister}>
                New frequency (reister)&nbsp;→
              </button>
            ) : (
              <div className="t30-enroll-hint">SIGNAL AUTHENTICATION</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
