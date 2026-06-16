"use client";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { genIdentity } from "../lib/identity";
import { registerMember } from "../lib/auth";
import { useScramble } from "../hooks/useScramble";

interface Props {
  isOpen: boolean;
  initialEmail?: string;
  onClose: () => void;
}

type StepKey = "name" | "email" | "branch" | "year" | "role";
type Data = Record<StepKey, string>;

interface TextStep {
  key: StepKey;
  kind: "text";
  it: string;
  ph: string;
  kicker: string;
  last?: boolean;
}
interface ChoiceStep {
  key: StepKey;
  kind: "choice";
  opts: string[];
  kicker: string;
  last?: boolean;
}
type Step = TextStep | ChoiceStep;

const STEPS: Step[] = [
  { key: "name",   kind: "text",   it: "text",  ph: "FULL NAME",  kicker: "State your designation" },
  { key: "email",  kind: "text",   it: "email", ph: "YOU@SIGNAL", kicker: "Confirm your frequency" },
  { key: "branch", kind: "choice", opts: ["CSE","IT","ECE","EEE","MECH","CIVIL","DESIGN","OTHER"], kicker: "Select your division" },
  { key: "year",   kind: "choice", opts: ["1ST","2ND","3RD","4TH","ALUMNI"], kicker: "Transmission year" },
  { key: "role",   kind: "choice", opts: ["WEB DEV","ANDROID","CYBERSEC","UI/UX","ML/AI","GAME DEV","CLOUD","OTHER"], kicker: "Declare your role", last: true },
];

export function EnrollModal({ isOpen, initialEmail = "", onClose }: Props) {
  const router = useRouter();
  const [cur, setCur] = useState(0);
  const [data, setData] = useState<Data>({ name: "", email: initialEmail, branch: "", year: "", role: "" });
  const [inputVal, setInputVal] = useState("");
  const [err, setErr] = useState("");
  const [bodyKey, setBodyKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const prevHeightRef = useRef<number>(0);

  const kickerTrigger = `${cur}|${isOpen ? 1 : 0}`;
  const scrambledKicker = useScramble(STEPS[cur].kicker, kickerTrigger, 380);
  const scrambledErr = useScramble(err, err, 200);

  function captureHeight() {
    if (modalRef.current) {
      prevHeightRef.current = modalRef.current.offsetHeight;
    }
  }

  // FLIP height animation: animate from old height to new height on step change
  useLayoutEffect(() => {
    if (bodyKey === 0 || !prevHeightRef.current) return;
    const el = modalRef.current;
    if (!el) return;

    const from = prevHeightRef.current;
    const to = el.scrollHeight; // Natural new-content height (read before pinning)
    prevHeightRef.current = 0;

    if (Math.abs(from - to) < 2) return;

    el.style.height = `${from}px`; // Pin to old height

    // Double rAF: browser renders pinned height first, then transitions
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.style.height = `${to}px`;
        el.addEventListener("transitionend", () => {
          el.style.height = "";
        }, { once: true });
      });
    });

    return () => { if (modalRef.current) modalRef.current.style.height = ""; };
  }, [bodyKey]);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setData((d) => ({ ...d, email: initialEmail || d.email }));
      setCur(0);
      setErr("");
    }
  }, [isOpen, initialEmail]);

  // body.modal-open
  useEffect(() => {
    if (isOpen) {
      document.body.classList.add("modal-open");
    } else {
      document.body.classList.remove("modal-open");
    }
    return () => document.body.classList.remove("modal-open");
  }, [isOpen]);

  // Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  // Step change: set input, focus, reset animation
  useEffect(() => {
    if (!isOpen) return;
    const step = STEPS[cur];
    if (step.kind === "text") {
      setInputVal(data[step.key] || "");
      setTimeout(() => inputRef.current?.focus(), 60);
    }
    setErr("");
    setBodyKey((k) => k + 1);
  }, [cur, isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  function validate(key: StepKey, val: string): boolean {
    if (key === "name" && val.trim().length < 2) {
      setErr("// DESIGNATION REQUIRED");
      return false;
    }
    if (key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) {
      setErr("// INVALID FREQUENCY");
      return false;
    }
    return true;
  }

  function complete(d: Data) {
    const id = genIdentity(d.name, d.email);
    const rec = {
      name: d.name,
      email: d.email,
      branch: d.branch,
      year: d.year,
      role: d.role,
      issued: Date.now(),
      memberId: id.memberId,
      handle: id.handle,
      cohort: id.cohort,
    };
    registerMember(rec);
    onClose();
    setTimeout(() => router.push("/profile"), 440);
  }

  function handleNext() {
    const step = STEPS[cur];
    if (step.kind !== "text") return;
    if (!validate(step.key, inputVal)) return;
    const newData = { ...data, [step.key]: inputVal.trim() };
    setData(newData);
    if (cur < STEPS.length - 1) {
      captureHeight();
      setCur((c) => c + 1);
    } else {
      complete(newData);
    }
  }

  function handleChip(key: StepKey, val: string) {
    const newData = { ...data, [key]: val };
    setData(newData);
    const curAtClick = cur;
    setTimeout(() => {
      if (curAtClick < STEPS.length - 1) {
        captureHeight();
        setCur(curAtClick + 1);
      } else {
        complete(newData);
      }
    }, 240);
  }

  const step = STEPS[cur];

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
        aria-label="Enrollment"
        ref={modalRef}
      >
        <div className="sz-enroll-inner">
          <div className="sz-enroll-top">
            <div className="sz-enroll-title">
              SECURE ENROLLMENT
            </div>
            <button className="sz-enroll-x" onClick={onClose} aria-label="close">
              ✕
            </button>
          </div>
          <div className="sz-enroll-prog">
            <div className="sz-enroll-step">
              STEP {String(cur + 1).padStart(2, "0")} / 05
            </div>
            <div className="sz-enroll-segs">
              {STEPS.map((_, i) => (
                <span key={i} className={i <= cur ? "sz-on" : ""} />
              ))}
            </div>
          </div>
          <div className="sz-enroll-body" key={bodyKey}>
            <div className="sz-enroll-kicker">{scrambledKicker}</div>
            {step.kind === "text" ? (
              <>
                <div className="sz-enroll-field">
                  <input
                    ref={inputRef}
                    type={step.it}
                    placeholder={step.ph}
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleNext();
                      }
                    }}
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
                <div className={`sz-enroll-err${err ? " sz-show" : ""}`}>
                  {scrambledErr}
                </div>
                <button className="sz-enroll-next" onClick={handleNext}>
                  {step.last ? "TRANSMIT →" : "CONTINUE →"}
                </button>
              </>
            ) : (
              <div className="sz-enroll-chips">
                {step.opts.map((o) => (
                  <button
                    key={o}
                    className={`sz-enroll-chip${data[step.key] === o ? " sz-sel" : ""}`}
                    onClick={() => handleChip(step.key, o)}
                  >
                    {o}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="sz-enroll-nav">
            <button
              className={`sz-enroll-back${cur === 0 ? " sz-hide" : ""}`}
              onClick={() => { if (cur > 0) setCur((c) => c - 1); }}
            >
              ← BACK
            </button>
            <div className="sz-enroll-hint">CHANNEL OPEN · DO NOT BROADCAST</div>
          </div>
        </div>
      </div>
    </>
  );
}
