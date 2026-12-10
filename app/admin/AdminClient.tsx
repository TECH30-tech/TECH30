"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MemberStatus, type Profile } from "@prisma/client";
import type { RecentAward } from "./page";

type AdminProfile = Pick<Profile, "id" | "name" | "email" | "memberId" | "status" | "isAdmin" | "isOwner"> & {
  createdAt: string;
};

interface Props {
  profiles: AdminProfile[];
  currentUserId: string;
  isOwner: boolean;
  recentAwards: RecentAward[];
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

export function AdminClient({ profiles, currentUserId, isOwner, recentAwards }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState<AdminProfile[]>(profiles);
  const [tab, setTab] = useState<Tab>(MemberStatus.pending);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [awardTarget, setAwardTarget] = useState<AdminProfile | null>(null);
  const [points, setPoints] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [awarding, setAwarding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminProfile | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string>("");
  const [deleting, setDeleting] = useState(false);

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
    const previousAdmin = rows.find((r) => r.id === id)?.isAdmin ?? false;
    setBusyId(id);
    setFeedback(null);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: target, isAdmin: target === MemberStatus.pending ? false : r.isAdmin } : r)));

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
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: previous, isAdmin: previousAdmin } : r)));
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

  function canAwardPoints(row: AdminProfile) {
    return (
      (row.status === MemberStatus.member || row.status === MemberStatus.probationary) &&
      row.id !== currentUserId
    );
  }

  function canDelete(row: AdminProfile) {
    return row.status === MemberStatus.pending && row.id !== currentUserId && !row.isOwner;
  }

  function clearError() {
    setFeedback((f) => (f?.type === "err" ? null : f));
  }

  function openAwardDialog(row: AdminProfile) {
    setAwardTarget(row);
    setPoints("10");
    setReason("");
    setFeedback(null);
  }

  function closeAwardDialog() {
    setAwardTarget(null);
    setPoints("");
    setReason("");
    clearError();
  }

  function openDeleteDialog(row: AdminProfile) {
    setDeleteTarget(row);
    setDeleteConfirm("");
    setFeedback(null);
  }

  function closeDeleteDialog() {
    setDeleteTarget(null);
    setDeleteConfirm("");
    clearError();
  }

  async function submitDelete() {
    if (!deleteTarget) return;
    if (deleteConfirm.trim().toLowerCase() !== "delete") {
      setFeedback({ type: "err", text: 'Type "delete" to confirm.' });
      return;
    }

    setDeleting(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/members/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Delete failed");
      }
      setRows((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setFeedback({ type: "ok", text: `${deleteTarget.name || "User"} deleted.` });
      closeDeleteDialog();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Delete failed. Please retry.",
      });
    } finally {
      setDeleting(false);
    }
  }

  async function submitAward() {
    if (!awardTarget) return;

    const parsedPoints = Number(points);
    if (!Number.isFinite(parsedPoints) || parsedPoints === 0) {
      setFeedback({ type: "err", text: "Enter a non-zero number of points." });
      return;
    }
    if (parsedPoints < -100 || parsedPoints > 100) {
      setFeedback({ type: "err", text: "Points must be between -100 and +100." });
      return;
    }
    if (reason.trim().length === 0 || reason.trim().length > 120) {
      setFeedback({ type: "err", text: "Reason is required (max 120 characters)." });
      return;
    }

    setAwarding(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/admin/members/${awardTarget.id}/points`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ points: parsedPoints, reason: reason.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Award failed");
      }
      setFeedback({ type: "ok", text: `Awarded ${parsedPoints > 0 ? "+" : ""}${parsedPoints} to ${awardTarget.name || "member"}.` });
      closeAwardDialog();
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Award failed. Please retry.",
      });
    } finally {
      setAwarding(false);
    }
  }

  // Rendered once: inside the open dialog, otherwise on the page.
  const feedbackLine = feedback && (
    <div
      role={feedback.type === "ok" ? "status" : "alert"}
      style={{
        marginBottom: 18,
        fontSize: 11,
        letterSpacing: "0.12em",
        color: feedback.type === "ok" ? "rgba(233,231,224,0.7)" : "oklch(0.70 0.20 32)",
      }}
    >
      {feedback.text}
    </div>
  );

  return (
    <main
      className="t30-admin"
      style={{
        minHeight: "100vh",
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

        {!awardTarget && !deleteTarget && feedbackLine}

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
                {canAwardPoints(r) && (
                  <button
                    disabled={busyId === r.id}
                    onClick={() => openAwardDialog(r)}
                    style={{
                      background: "transparent",
                      color: "#7ec8e3",
                      border: "1px solid rgba(126,200,227,0.35)",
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
                    Award points
                  </button>
                )}
                {canDelete(r) && (
                  <button
                    disabled={busyId === r.id}
                    onClick={() => openDeleteDialog(r)}
                    style={{
                      background: "transparent",
                      color: "oklch(0.70 0.20 32)",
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
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <section style={{ marginTop: 64 }}>
          <h2
            style={{
              fontSize: 12,
              letterSpacing: "0.2em",
              opacity: 0.4,
              marginBottom: 18,
              borderBottom: "1px solid rgba(233,231,224,0.1)",
              paddingBottom: 10,
              textTransform: "uppercase",
            }}
          >
            Recent awards <span style={{ opacity: 0.6 }}>({recentAwards.length})</span>
          </h2>

          {recentAwards.length === 0 ? (
            <div style={{ opacity: 0.35, fontSize: 12, letterSpacing: "0.1em", padding: "24px 0" }}>
              No points awarded yet.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {recentAwards.map((a) => (
                <div
                  key={a.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "12px 14px",
                    border: "1px solid rgba(233,231,224,0.08)",
                    fontSize: 11,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-anton), Anton, sans-serif",
                      fontSize: 16,
                      color: a.points >= 0 ? "#e9e7e0" : "oklch(0.70 0.20 32)",
                      minWidth: 44,
                    }}
                  >
                    {a.points > 0 ? "+" : ""}
                    {a.points}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, letterSpacing: "0.04em" }}>
                      {a.targetName || "Unnamed"}
                    </div>
                    <div style={{ opacity: 0.5, marginTop: 2 }}>{a.reason}</div>
                  </div>
                  <div style={{ opacity: 0.4, textAlign: "right" }}>
                    <div>by {a.awardedByName || "Admin"}</div>
                    <div>{new Date(a.createdAt).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {awardTarget && (
        <div
          onClick={closeAwardDialog}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              background: "#0a0a0a",
              border: "1px solid rgba(233,231,224,0.18)",
              padding: "28px",
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-anton), Anton, sans-serif",
                fontSize: 28,
                textTransform: "uppercase",
                marginBottom: 4,
              }}
            >
              Award points
            </h2>
            <p style={{ opacity: 0.5, fontSize: 12, marginBottom: 22 }}>
              {awardTarget.name || "Unnamed"} {awardTarget.memberId ? `· ${awardTarget.memberId}` : ""}
            </p>

            <div style={{ marginBottom: 18 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  opacity: 0.5,
                  marginBottom: 8,
                  textTransform: "uppercase",
                }}
              >
                Points (-100 to +100)
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                {[5, 10, 25, -5].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPoints(String(preset))}
                    style={{
                      background: Number(points) === preset ? "#e9e7e0" : "transparent",
                      color: Number(points) === preset ? "#07070a" : "inherit",
                      border: "1px solid rgba(233,231,224,0.25)",
                      fontFamily: "inherit",
                      fontSize: 11,
                      padding: "8px 12px",
                      cursor: "pointer",
                    }}
                  >
                    {preset > 0 ? "+" : ""}
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="number"
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                placeholder="custom"
                style={{
                  width: "100%",
                  background: "rgba(233,231,224,0.05)",
                  border: "1px solid rgba(233,231,224,0.15)",
                  color: "inherit",
                  padding: "10px 12px",
                  fontFamily: "inherit",
                  fontSize: 13,
                  outline: "none",
                }}
              />
            </div>

            <div style={{ marginBottom: 22 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  opacity: 0.5,
                  marginBottom: 8,
                  textTransform: "uppercase",
                }}
              >
                Reason
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="what the points are for"
                maxLength={120}
                style={{
                  width: "100%",
                  background: "rgba(233,231,224,0.05)",
                  border: "1px solid rgba(233,231,224,0.15)",
                  color: "inherit",
                  padding: "10px 12px",
                  fontFamily: "inherit",
                  fontSize: 13,
                  outline: "none",
                }}
              />
            </div>

            {feedbackLine}

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={closeAwardDialog}
                disabled={awarding}
                style={{
                  background: "transparent",
                  border: "1px solid rgba(233,231,224,0.25)",
                  color: "inherit",
                  fontFamily: "inherit",
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  padding: "10px 14px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitAward}
                disabled={awarding}
                style={{
                  background: "#7ec8e3",
                  border: "1px solid #7ec8e3",
                  color: "#07070a",
                  fontFamily: "inherit",
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  padding: "10px 14px",
                  cursor: "pointer",
                }}
              >
                {awarding ? "Saving..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
)}

      {deleteTarget && (
        <div
          onClick={closeDeleteDialog}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              background: "#0a0a0a",
              border: "1px solid rgba(233,231,224,0.18)",
              padding: "28px",
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-anton), Anton, sans-serif",
                fontSize: 28,
                textTransform: "uppercase",
                marginBottom: 4,
                color: "oklch(0.70 0.20 32)",
              }}
            >
              Delete user
            </h2>
            <p style={{ opacity: 0.5, fontSize: 12, marginBottom: 22 }}>
              {deleteTarget.name || "Unnamed"} {deleteTarget.memberId ? `· ${deleteTarget.memberId}` : ""}
            </p>
            <p style={{ fontSize: 11, lineHeight: 1.6, marginBottom: 18 }}>
              This permanently removes the profile, points history, tickets and all related data.
              Type <strong>delete</strong> below to confirm.
            </p>

            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="delete"
              style={{
                width: "100%",
                background: "rgba(233,231,224,0.05)",
                border: "1px solid rgba(233,231,224,0.15)",
                color: "inherit",
                padding: "10px 12px",
                fontFamily: "inherit",
                fontSize: 13,
                outline: "none",
                marginBottom: 22,
              }}
            />

            {feedbackLine}

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={closeDeleteDialog}
                disabled={deleting}
                style={{
                  background: "transparent",
                  border: "1px solid rgba(233,231,224,0.25)",
                  color: "inherit",
                  fontFamily: "inherit",
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  padding: "10px 14px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitDelete}
                disabled={deleting}
                style={{
                  background: "oklch(0.70 0.20 32)",
                  border: "1px solid oklch(0.70 0.20 32)",
                  color: "#07070a",
                  fontFamily: "inherit",
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  padding: "10px 14px",
                  cursor: "pointer",
                }}
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
