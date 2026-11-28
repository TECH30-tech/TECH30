"use client";

import { useMemo, useState } from "react";
import { MemberStatus, type Profile } from "@prisma/client";

type AdminProfile = Pick<Profile, "id" | "name" | "email" | "memberId" | "status" | "isAdmin" | "isOwner"> & {
  createdAt: string;
};

interface Props {
  profiles: AdminProfile[];
  currentUserId: string;
  isOwner: boolean;
}

type Tab = MemberStatus;

const TAB_LABELS: Record<Tab, string> = {
  [MemberStatus.pending]: "Pending",
  [MemberStatus.probationary]: "Probationary",
  [MemberStatus.member]: "Members",
};

const BUTTONS: Record<Tab, { label: string; target: MemberStatus }[]> = {
  [MemberStatus.pending]: [
    { label: "Approve as member", target: MemberStatus.member },
    { label: "Approve as probationary", target: MemberStatus.probationary },
  ],
  [MemberStatus.probationary]: [
    { label: "Make member", target: MemberStatus.member },
    { label: "Remove access", target: MemberStatus.pending },
  ],
  [MemberStatus.member]: [
    { label: "Make probationary", target: MemberStatus.probationary },
    { label: "Remove access", target: MemberStatus.pending },
  ],
};

export function AdminClient({ profiles, currentUserId, isOwner }: Props) {
  const [rows, setRows] = useState<AdminProfile[]>(profiles);
  const [tab, setTab] = useState<Tab>(MemberStatus.pending);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => r.status === tab)
      .filter((r) => {
        if (!q) return true;
        return (
          r.name?.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.memberId?.toLowerCase().includes(q) ||
          false
        );
      });
  }, [rows, tab, search]);

  const counts = useMemo(() => {
    return {
      [MemberStatus.pending]: rows.filter((r) => r.status === MemberStatus.pending).length,
      [MemberStatus.probationary]: rows.filter((r) => r.status === MemberStatus.probationary).length,
      [MemberStatus.member]: rows.filter((r) => r.status === MemberStatus.member).length,
    };
  }, [rows]);

  async function updateStatus(id: string, target: MemberStatus, label: string) {
    if (label === "Remove access") {
      const ok = window.confirm("Remove access? This moves the user back to Pending.");
      if (!ok) return;
    }

    const previous = rows.find((r) => r.id === id)?.status ?? null;
    setBusyId(id);
    setFeedback(null);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: target } : r)));

    try {
      const res = await fetch(`/api/admin/members/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: target }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Update failed");
      }
      setFeedback({ type: "ok", text: "Updated." });
    } catch (err) {
      if (previous !== null) {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: previous } : r)));
      }
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Update failed. Please retry.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function updateAdmin(id: string, targetAdmin: boolean) {
    if (!targetAdmin) {
      const ok = window.confirm("Revoke admin access from this user?");
      if (!ok) return;
    }

    const previous = rows.find((r) => r.id === id)?.isAdmin ?? false;
    setBusyId(id);
    setFeedback(null);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, isAdmin: targetAdmin } : r)));

    try {
      const res = await fetch(`/api/admin/members/${id}/admin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAdmin: targetAdmin }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Update failed");
      }
      setFeedback({ type: "ok", text: targetAdmin ? "Admin granted." : "Admin revoked." });
    } catch (err) {
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, isAdmin: previous } : r)));
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Update failed. Please retry.",
      });
    } finally {
      setBusyId(null);
    }
  }

  function canManageAdmin(row: AdminProfile) {
    return (
      isOwner &&
      row.id !== currentUserId &&
      !row.isOwner &&
      row.status !== MemberStatus.pending
    );
  }

  function canChangeStatus(row: AdminProfile) {
    return row.id !== currentUserId && !row.isOwner;
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0a0a0a",
        color: "#e9e7e0",
        fontFamily: "var(--font-space-mono), ui-monospace, monospace",
        padding: "120px 40px 80px",
      }}
    >
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <h1
          style={{
            fontFamily: "var(--font-anton), Anton, sans-serif",
            fontSize: 64,
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          Access Control
        </h1>
        <p style={{ opacity: 0.5, marginBottom: 36 }}>APPROVE, PROMOTE OR REVOKE STATUS</p>

        <div style={{ marginBottom: 24 }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name / email / member id"
            style={{
              width: "100%",
              background: "transparent",
              border: "1px solid rgba(233,231,224,0.18)",
              color: "#e9e7e0",
              fontFamily: "var(--font-space-mono), ui-monospace, monospace",
              fontSize: 13,
              letterSpacing: "0.08em",
              padding: "14px 16px",
              outline: "none",
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            gap: 2,
            borderBottom: "1px solid rgba(233,231,224,0.1)",
            marginBottom: 28,
          }}
        >
          {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                background: "transparent",
                border: "none",
                borderBottom: tab === t ? "2px solid #e9e7e0" : "2px solid transparent",
                color: tab === t ? "#e9e7e0" : "rgba(233,231,224,0.4)",
                fontFamily: "var(--font-space-mono), ui-monospace, monospace",
                fontSize: 11,
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                padding: "10px 16px",
                cursor: "none",
                marginBottom: -1,
              }}
            >
              {TAB_LABELS[t]} <span style={{ opacity: 0.5 }}>({counts[t]})</span>
            </button>
          ))}
        </div>

        {feedback && (
          <div
            style={{
              marginBottom: 18,
              fontSize: 11,
              letterSpacing: "0.12em",
              color: feedback.type === "ok" ? "rgba(233,231,224,0.7)" : "oklch(0.70 0.20 32)",
            }}
          >
            {feedback.text}
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filtered.length === 0 && (
            <div style={{ opacity: 0.35, fontSize: 12, letterSpacing: "0.1em", padding: "24px 0" }}>
              No {TAB_LABELS[tab].toLowerCase()} users.
            </div>
          )}
          {filtered.map((r) => (
            <div
              key={r.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: 16,
                border: "1px solid rgba(233,231,224,0.12)",
                opacity: busyId === r.id ? 0.5 : 1,
                transition: "opacity 0.2s",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
                    {r.name || "Unnamed"}
                  </span>
                  {r.isOwner && (
                    <span
                      style={{
                        fontSize: 8,
                        letterSpacing: "0.16em",
                        padding: "2px 6px",
                        border: "1px solid rgba(233,231,224,0.35)",
                        color: "rgba(233,231,224,0.7)",
                      }}
                    >
                      OWNER
                    </span>
                  )}
                  {!r.isOwner && r.isAdmin && (
                    <span
                      style={{
                        fontSize: 8,
                        letterSpacing: "0.16em",
                        padding: "2px 6px",
                        border: "1px solid rgba(233,231,224,0.18)",
                        color: "rgba(233,231,224,0.5)",
                      }}
                    >
                      ADMIN
                    </span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    opacity: 0.5,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {r.email} {r.memberId ? `· ${r.memberId}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                {canChangeStatus(r) && BUTTONS[tab].map((b) => (
                  <button
                    key={b.label}
                    disabled={busyId === r.id}
                    onClick={() => updateStatus(r.id, b.target, b.label)}
                    style={{
                      background: b.label === "Remove access" ? "transparent" : "#e9e7e0",
                      color: b.label === "Remove access" ? "rgba(233,231,224,0.7)" : "#07070a",
                      border: "1px solid rgba(233,231,224,0.25)",
                      fontFamily: "var(--font-space-mono), ui-monospace, monospace",
                      fontSize: 10,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      padding: "10px 14px",
                      cursor: "none",
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {b.label}
                  </button>
                ))}
                {!canChangeStatus(r) && (
                  <span
                    style={{
                      fontSize: 9,
                      letterSpacing: "0.14em",
                      color: "rgba(233,231,224,0.35)",
                      alignSelf: "center",
                      padding: "0 8px",
                    }}
                  >
                    {r.id === currentUserId ? "YOU" : "PROTECTED"}
                  </span>
                )}
                {canManageAdmin(r) && (
                  <button
                    disabled={busyId === r.id}
                    onClick={() => updateAdmin(r.id, !r.isAdmin)}
                    style={{
                      background: "transparent",
                      color: r.isAdmin ? "oklch(0.70 0.20 32)" : "rgba(233,231,224,0.7)",
                      border: "1px solid rgba(233,231,224,0.25)",
                      fontFamily: "var(--font-space-mono), ui-monospace, monospace",
                      fontSize: 10,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      padding: "10px 14px",
                      cursor: "none",
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {r.isAdmin ? "Revoke admin" : "Make admin"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
