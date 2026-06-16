"use client";
import { useEffect, useState } from "react";
import { PREMADE_SIGILS } from "../lib/sigils";

interface Props {
  isOpen: boolean;
  defaultSigil: boolean[];
  onSave: (sigil: boolean[]) => void;
  onClose: () => void;
}

function randSigil(): boolean[] {
  const bits = Math.floor(Math.random() * 0x8000);
  const cells: boolean[] = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const src = c < 3 ? c : 4 - c;
      cells.push(((bits >> (r * 3 + src)) & 1) === 1);
    }
  }
  return cells;
}

export function SigilEditor({ isOpen, defaultSigil, onSave, onClose }: Props) {
  const [tab, setTab] = useState<"premade" | "generate">("premade");
  const [selected, setSelected] = useState<number | null>(null);
  const [genDraft, setGenDraft] = useState<boolean[]>(() => randSigil());

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add("modal-open");
      setSelected(null);
      setGenDraft(randSigil());
    } else {
      document.body.classList.remove("modal-open");
    }
    return () => document.body.classList.remove("modal-open");
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen, onClose]);

  function handleSave() {
    if (tab === "premade") {
      if (selected === null) return;
      onSave([...PREMADE_SIGILS[selected].cells]);
    } else {
      onSave([...genDraft]);
    }
  }

  const canSave = tab === "generate" || selected !== null;

  return (
    <>
      <div className={`sz-scrim${isOpen ? " sz-show" : ""}`} onClick={onClose} />
      <div
        className={`sz-enroll sz-sig-editor${isOpen ? " sz-show" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Sigil customization"
      >
        <div className="sz-enroll-inner">
          <div className="sz-enroll-top">
            <div className="sz-enroll-title">
              <span className="sz-enroll-dot" /> SIGIL CUSTOMIZATION
            </div>
            <button className="sz-enroll-x" onClick={onClose} aria-label="close">✕</button>
          </div>

          <div className="sz-sig-tabs">
            <button
              className={`sz-sig-tab${tab === "premade" ? " sz-active" : ""}`}
              onClick={() => setTab("premade")}
            >
              PREMADE
            </button>
            <button
              className={`sz-sig-tab${tab === "generate" ? " sz-active" : ""}`}
              onClick={() => setTab("generate")}
            >
              GENERATE
            </button>
          </div>

          <div className="sz-sig-body">
            {tab === "premade" ? (
              <div className="sz-premade-gallery">
                {PREMADE_SIGILS.map((p, idx) => (
                  <button
                    key={p.name}
                    className={`sz-premade-item${selected === idx ? " sz-sel" : ""}`}
                    onClick={() => setSelected(idx)}
                    title={p.name}
                  >
                    <div className="sz-mini-sigil">
                      {p.cells.map((on, i) => (
                        <i key={i} className={on ? "sz-on" : ""} />
                      ))}
                    </div>
                    <span className="sz-premade-name">{p.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="sz-gen-panel">
                <div className="sz-sigil sz-gen-preview">
                  {genDraft.map((on, i) => (
                    <i key={i} className={on ? "sz-on" : ""} />
                  ))}
                </div>
                <div className="sz-gen-controls">
                  <button
                    className="sz-gen-btn"
                    onClick={() => setGenDraft(randSigil())}
                  >
                    REGENERATE →
                  </button>
                  <button
                    className="sz-gen-restore"
                    onClick={() => setGenDraft([...defaultSigil])}
                  >
                    RESTORE DEFAULT
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="sz-enroll-nav">
            <button className="sz-enroll-back" onClick={onClose}>← CANCEL</button>
            <button
              className={`sz-sig-save${!canSave ? " sz-disabled" : ""}`}
              onClick={handleSave}
              disabled={!canSave}
            >
              SAVE SIGIL →
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
