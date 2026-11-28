"use client";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { genIdentity } from "../lib/identity";
import { registerMember } from "../lib/auth";
import { isValidEmail } from "../lib/utils";
import { useScramble } from "../hooks/useScramble";
import { useModalLifecycle } from "../hooks/useModalLifecycle";

interface Props {
  isOpen: boolean;
  initialEmail?: string;
  onClose: () => void;
  onSwitchToLogin?: () => void;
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

export function EnrollModal({ isOpen, initialEmail = "", onClose, onSwitchToLogin }: Props) {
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
  const [nextScramKey, setNextScramKey] = useState(0);
  const scrambledNext = useScramble(STEPS[cur].last ? "TRANSMIT →" : "CONTINUE →", nextScramKey, 260);

  useModalLifecycle(isOpen, onClose);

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
    const to = el.scrollHeight;
    prevHeightRef.current = 0;

    if (Math.abs(from - to) < 2) return;

    el.style.height = `${from}px`;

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
    if (key === "email" && !isValidEmail(val)) {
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
        className={`t30-scrim${isOpen ? " t30-show" : ""}`}
        onClick={onClose}
      />
      <div
        className={`t30-enroll${isOpen ? " t30-show" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Enrollment"
        ref={modalRef}
      >
        <div className="t30-enroll-inner">
          <div className="t30-enroll-top">
            <div className="t30-enroll-title">
              SECURE ENROLLMENT
            </div>
            <button className="t30-enroll-x" onClick={onClose} aria-label="close">
              ✕
            </button>
          </div>
          <div className="t30-enroll-prog">
            <div className="t30-enroll-step">
              STEP {String(cur + 1).padStart(2, "0")} / 05
            </div>
            <div className="t30-enroll-segs">
              {STEPS.map((_, i) => (
                <span key={i} className={i <= cur ? "t30-on" : ""} />
              ))}
            </div>
          </div>
          <div className="t30-enroll-body" key={bodyKey}>
            <div className="t30-enroll-kicker">{scrambledKicker}</div>
            {step.kind === "text" ? (
              <>
                <div className="t30-enroll-field">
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
                <div className={`t30-enroll-err${err ? " t30-show" : ""}`}>
                  {scrambledErr}
                </div>
                <button className="t30-enroll-next" onClick={handleNext} onMouseEnter={() => setNextScramKey((k) => k + 1)}>
                  <span>{scrambledNext}</span>
                </button>
              </>
            ) : (
              <div className="t30-enroll-chips">
                {step.opts.map((o) => (
                  <button
                    key={o}
                    className={`t30-enroll-chip${data[step.key] === o ? " t30-sel" : ""}`}
                    onClick={() => handleChip(step.key, o)}
                  >
                    {o}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="t30-enroll-nav">
            <button
              className={`t30-enroll-back${cur === 0 ? " t30-hide" : ""}`}
              onClick={() => { if (cur > 0) setCur((c) => c - 1); }}
            >
              ← BACK
            </button>
            {onSwitchToLogin ? (
              <button className="t30-enroll-switch" onClick={onSwitchToLogin}>
                Returning node (Login)&nbsp;→
              </button>
            ) : (
              <div className="t30-enroll-hint">CHANNEL OPEN · DO NOT BROADCAST</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
