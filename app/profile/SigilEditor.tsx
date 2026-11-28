"use client";
import { useEffect, useState } from "react";
import { PREMADE_SIGILS } from "../lib/sigils";
import { useModalLifecycle } from "../hooks/useModalLifecycle";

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

  useModalLifecycle(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setSelected(null);
      setGenDraft(randSigil());
    }
  }, [isOpen]);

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
      <div className={`t30-scrim${isOpen ? " t30-show" : ""}`} onClick={onClose} />
      <div
        className={`t30-enroll t30-sig-editor${isOpen ? " t30-show" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Sigil customization"
      >
        <div className="t30-enroll-inner">
          <div className="t30-enroll-top">
            <div className="t30-enroll-title">
              <span className="t30-enroll-dot" /> SIGIL CUSTOMIZATION
            </div>
            <button className="t30-enroll-x" onClick={onClose} aria-label="close">✕</button>
          </div>

          <div className="t30-sig-tabs-wrap">
            <div className="t30-sig-tabs">
              <button
                className={`t30-sig-tab${tab === "premade" ? " t30-active" : ""}`}
                onClick={() => setTab("premade")}
              >
                PREMADE
              </button>
              <button
                className={`t30-sig-tab${tab === "generate" ? " t30-active" : ""}`}
                onClick={() => setTab("generate")}
              >
                GENERATE
              </button>
            </div>
          </div>

          <div className="t30-sig-body">
            {tab === "premade" ? (
              <div className="t30-premade-gallery">
                {PREMADE_SIGILS.map((p, idx) => (
                  <button
                    key={p.name}
                    className={`t30-premade-item${selected === idx ? " t30-sel" : ""}`}
                    onClick={() => setSelected(idx)}
                    title={p.name}
                  >
                    <div className="t30-mini-sigil">
                      {p.cells.map((on, i) => (
                        <i key={i} className={on ? "t30-on" : ""} />
                      ))}
                    </div>
                    <span className="t30-premade-name">{p.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="t30-gen-panel">
                <div className="t30-sigil t30-gen-preview">
                  {genDraft.map((on, i) => (
                    <i key={i} className={on ? "t30-on" : ""} />
                  ))}
                </div>
                <div className="t30-gen-controls">
                  <button
                    className="t30-gen-btn"
                    onClick={() => setGenDraft(randSigil())}
                  >
                    REGENERATE →
                  </button>
                  <button
                    className="t30-gen-restore"
                    onClick={() => setGenDraft([...defaultSigil])}
                  >
                    RESTORE DEFAULT
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="t30-enroll-nav">
            <button className="t30-enroll-back" onClick={onClose}>← CANCEL</button>
            <button
              className={`t30-sig-save${!canSave ? " t30-disabled" : ""}`}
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
