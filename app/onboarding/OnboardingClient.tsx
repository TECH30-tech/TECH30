"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useScramble } from "../hooks/useScramble";

const BRANCH_OPTS = ["CSE", "IT", "ECE", "EEE", "MECH", "CIVIL", "DESIGN", "OTHER"];
const YEAR_OPTS = ["1ST", "2ND", "3RD", "4TH", "ALUMNI"];
const ROLE_OPTS = [
  "WEB DEV",
  "ANDROID",
  "CYBERSEC",
  "UI/UX",
  "ML/AI",
  "GAME DEV",
  "CLOUD",
  "OTHER",
];

interface Props {
  googleName: string;
  profile: {
    name: string;
    branch: string;
    year: number | null;
    role: string;
  };
}

function ChipGroup({
  label,
  opts,
  value,
  onSelect,
}: {
  label: string;
  opts: string[];
  value: string;
  onSelect: (v: string) => void;
}) {
  return (
    <div style={{ marginBottom: 22 }}>
      <div
        style={{
          fontSize: 10,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          opacity: 0.5,
          marginBottom: 10,
        }}
      >
        {label}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {opts.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onSelect(opt === value ? "" : opt)}
            style={{
              padding: "8px 12px",
              fontSize: 11,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              fontFamily: "'Space Mono', ui-monospace, monospace",
              background: value === opt ? "#e9e7e0" : "transparent",
              color: value === opt ? "#0a0a0a" : "#e9e7e0",
              border: "1px solid rgba(233,231,224,0.25)",
              cursor: "pointer",
            }}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function OnboardingClient({ googleName, profile }: Props) {
  const router = useRouter();
  const [name, setName] = useState(profile.name || googleName || "");
  const [branch, setBranch] = useState(profile.branch || "");
  const [year, setYear] = useState(profile.year ? String(profile.year) : "");
  const [role, setRole] = useState(profile.role || "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const title = useScramble("FINALIZE SIGNAL", true, 360);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setSaving(true);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Always sent, so the API refuses a blank name instead of it being dropped.
          name: name.trim(),
          branch: branch || undefined,
          // ALUMNI is stored as year 5.
          year: year === "ALUMNI" ? 5 : parseInt(year, 10) || undefined,
          role: role || undefined,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(json?.error?.message || "Signal interrupted. Try again.");
        setSaving(false);
        return;
      }

      router.push("/profile");
    } catch {
      setErr("Network fault. Try again.");
      setSaving(false);
    }
  }

  const nameMissing = !googleName;

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        color: "#e9e7e0",
        fontFamily: "'Space Mono', ui-monospace, monospace",
      }}
    >
      <form
        onSubmit={handleSave}
        style={{
          width: "100%",
          maxWidth: 460,
          border: "1px solid rgba(233,231,224,0.18)",
          padding: "36px 28px",
        }}
      >
        <div
          style={{
            fontFamily: "Anton, Impact, sans-serif",
            fontSize: 32,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: 11,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            opacity: 0.5,
            marginBottom: 32,
          }}
        >
          {nameMissing
            ? "Tell us what to call you. The rest is optional."
            : "Confirm your details. Everything is optional."}
        </div>

        {nameMissing && (
          <div style={{ marginBottom: 22 }}>
            <label
              style={{
                display: "block",
                fontSize: 10,
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                opacity: 0.5,
                marginBottom: 10,
              }}
            >
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="YOUR DESIGNATION"
              // Not `required`: the browser's own bubble would replace our message.
              aria-required
              autoFocus
              style={{
                width: "100%",
                background: "transparent",
                border: "1px solid rgba(233,231,224,0.18)",
                outline: "none",
                color: "#e9e7e0",
                fontFamily: "'Space Mono', ui-monospace, monospace",
                fontSize: 13,
                letterSpacing: "0.08em",
                padding: "14px 14px",
              }}
            />
          </div>
        )}

        <ChipGroup label="Branch" opts={BRANCH_OPTS} value={branch} onSelect={setBranch} />
        <ChipGroup label="Year" opts={YEAR_OPTS} value={year} onSelect={setYear} />
        <ChipGroup label="Role" opts={ROLE_OPTS} value={role} onSelect={setRole} />

        {err && (
          <div
            style={{
              marginBottom: 16,
              fontSize: 12,
              color: "oklch(0.78 0.15 220)",
              letterSpacing: "0.08em",
            }}
          >
            {err}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="t30-transit-btn"
          style={{ width: "100%" }}
        >
          {saving ? "TRANSMITTING…" : "ENTER THE NETWORK →"}
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => router.push("/profile")}
          style={{
            width: "100%",
            marginTop: 12,
            padding: "14px",
            background: "transparent",
            border: "1px solid rgba(233,231,224,0.1)",
            color: "rgba(233,231,224,0.55)",
            fontFamily: "'Space Mono', ui-monospace, monospace",
            fontSize: 11,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            cursor: "pointer",
          }}
        >
          Skip for now
        </button>
      </form>
    </main>
  );
}
