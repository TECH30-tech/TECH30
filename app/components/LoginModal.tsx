"use client";
import { useState, useEffect, useRef } from "react";
import { findMemberByEmail, setCurrentMember } from "../lib/auth";
import { useScramble } from "../hooks/useScramble";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function LoginModal({ isOpen, onClose, onSuccess }: Props) {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const KICKER = "Enter your frequency";
  const scrambledKicker = useScramble(KICKER, isOpen, 380);
  const scrambledErr = useScramble(err, err, 200);

  useEffect(() => {
    if (isOpen) {
      setEmail("");
      setErr("");
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  // body.modal-open for blur effect
  useEffect(() => {
    if (isOpen) {
      document.body.classList.add("modal-open");
    } else {
      document.body.classList.remove("modal-open");
    }
    return () => document.body.classList.remove("modal-open");
  }, [isOpen]);

  function handleSubmit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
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
            <button className="sz-enroll-next" onClick={handleSubmit}>
              CONNECT →
            </button>
          </div>
          <div className="sz-enroll-nav">
            <button className="sz-enroll-back sz-hide">← BACK</button>
            <div className="sz-enroll-hint">SIGNAL AUTHENTICATION</div>
          </div>
        </div>
      </div>
    </>
  );
}
