import { useCallback, useEffect, useRef, useState } from "react";
import { repoKey, type Stats } from "./view";

const DEBOUNCE_MS = 600;
const MAX_ATTEMPTS = 6;

export type Check =
  | { phase: "idle" }
  | { phase: "checking"; key: string; note: string }
  | { phase: "verified"; key: string; stats: Stats; owner: string; isFork: boolean }
  | { phase: "error"; key: string | null; reason: string; retry: boolean };

const REASONS: Record<string, string> = {
  not_found: "Repository not found, or it is private.",
  private: "This repository is private. Make it public.",
  not_contributor: "Your GitHub account has no commits in this repository.",
  github_not_linked: "Link your GitHub account first.",
};

const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Asks the server about the repository: 600 ms after typing stops, or at once on blur. */
export function useRepoCheck(handlers: { onUnlinked: () => void; onSignedOut: () => void }) {
  const [check, setCheck] = useState<Check>({ phase: "idle" });
  const current = useRef<Check>(check);
  const sequence = useRef(0); // a newer sequence number abandons older requests
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const handlerRef = useRef(handlers);
  useEffect(() => {
    handlerRef.current = handlers;
  });

  const set = useCallback((next: Check) => {
    current.current = next;
    setCheck(next);
  }, []);

  const run = useCallback(
    async (url: string, key: string) => {
      const id = ++sequence.current;
      let note = "Reading the repository.";
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        set({ phase: "checking", key, note });
        const response = await fetch("/api/apply/repo-check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ repo_url: url }),
        }).catch(() => null);
        const json = await response?.json().catch(() => null);
        if (id !== sequence.current) return;

        const data = json?.data;
        // Both of these clear by themselves, so wait and ask again.
        if (data?.result === "checking" || response?.status === 429) {
          note = data ? "GitHub is preparing statistics." : "Waiting: too many checks in a row.";
          set({ phase: "checking", key, note });
          await wait(data?.retry_after ?? 12);
          if (id !== sequence.current) return;
          continue;
        }
        if (response?.status === 401) return handlerRef.current.onSignedOut();
        if (data?.result === "verified") {
          return set({ phase: "verified", key, stats: data.stats, owner: data.repo.owner, isFork: data.is_fork });
        }
        if (data?.result === "rate_limited") {
          return set({ phase: "error", key, retry: true, reason: `GitHub is busy. Try again in ${data.retry_after} s.` });
        }
        if (data?.result === "github_not_linked") handlerRef.current.onUnlinked();
        const reason = REASONS[data?.result];
        return set({
          phase: "error",
          key,
          retry: !reason,
          reason: reason ?? json?.error?.message ?? "Could not reach the server.",
        });
      }
      set({ phase: "error", key, retry: true, reason: `${note} Try again in a few minutes.` });
    },
    [set],
  );

  /** Check now. Skips a repository that already has an answer, unless forced. */
  const commit = useCallback(
    (url: string, force = false) => {
      clearTimeout(timer.current);
      if (!url.trim()) return;
      const key = repoKey(url);
      if (!key) {
        sequence.current++;
        return set({ phase: "error", key: null, retry: false, reason: "Use a URL like github.com/owner/repo." });
      }
      const now = current.current;
      const answered = now.phase !== "idle" && now.key === key && !(now.phase === "error" && now.retry);
      if (force || !answered) void run(url.trim(), key);
    },
    [run, set],
  );

  const typed = useCallback(
    (url: string) => {
      clearTimeout(timer.current);
      const now = current.current;
      if (now.phase !== "idle" && now.key && now.key === repoKey(url)) return;
      sequence.current++;
      set({ phase: "idle" });
      timer.current = setTimeout(() => commit(url), DEBOUNCE_MS);
    },
    [commit, set],
  );

  /** For a refusal from submit. */
  const fail = useCallback(
    (reason: string) => {
      sequence.current++;
      set({ phase: "error", key: null, retry: true, reason });
    },
    [set],
  );

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      sequence.current++;
    },
    [],
  );

  return { check, typed, commit, fail };
}
