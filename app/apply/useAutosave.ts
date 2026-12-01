import { useCallback, useEffect, useRef, useState } from "react";
import { changedFields, type Fields } from "./view";

const DEBOUNCE_MS = 1500;
const RETRY_MS = 5000;

export type SaveStatus = "idle" | "saving" | "saved" | "retrying" | "failed";

interface Handlers {
  onClosed: () => void;
  onAlreadySubmitted: () => void;
  /** The stored draft is newer than this page's: nothing was saved. */
  onDraftChanged: () => void;
  onSignedOut: () => void;
}

/** Saves the draft to the server shortly after the last change, one request at a time. */
export function useAutosave(initial: Fields, initialSavedAt: string | null, handlers: Handlers) {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [savedAt, setSavedAt] = useState(initialSavedAt);
  const latest = useRef(initial);
  const saved = useRef(initial);
  // updated_at of the stored draft this page's text is based on.
  const version = useRef(initialSavedAt);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inFlight = useRef<Promise<void> | null>(null);
  const stopped = useRef(false);
  const handlerRef = useRef(handlers);
  useEffect(() => {
    handlerRef.current = handlers;
  });

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    async function run() {
      // Loops so that changes made during a request are sent after it.
      for (;;) {
        const body = changedFields(latest.current, saved.current);
        if (stopped.current || !Object.keys(body).length) return;
        setStatus("saving");
        const response = await fetch("/api/apply/draft", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, version: version.current }),
          keepalive: true, // finishes even if the page is closing
        }).catch(() => null);
        const json = await response?.json().catch(() => null);

        if (response?.ok && json?.data) {
          saved.current = { ...saved.current, ...body };
          version.current = json.data.submission.updated_at;
          setSavedAt(version.current);
          setStatus("saved");
          continue;
        }
        const code = json?.error?.code;
        if (response?.status === 401) return handlerRef.current.onSignedOut();
        if (code === "applications_closed") return handlerRef.current.onClosed();
        if (code === "already_submitted") return handlerRef.current.onAlreadySubmitted();
        // Stays "saving" until the form has loaded the stored draft and called reset.
        if (code === "draft_changed") return handlerRef.current.onDraftChanged();
        const temporary = !response || response.status === 429 || response.status >= 500;
        setStatus(temporary ? "retrying" : "failed");
        if (temporary) timer.current = setTimeout(() => void flushRef.current(), RETRY_MS);
        return;
      }
    }
    inFlight.current ??= run().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, []);
  const flushRef = useRef(flush);

  const change = useCallback(
    (fields: Fields) => {
      latest.current = fields;
      clearTimeout(timer.current);
      if (!stopped.current) timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [flush],
  );

  /** For submit: no further saves, and wait for the one in progress. */
  const stop = useCallback(async () => {
    stopped.current = true;
    clearTimeout(timer.current);
    await inFlight.current;
  }, []);

  /** Takes a stored draft as this page's saved state, dropping unsent changes. */
  const reset = useCallback((fields: Fields, updatedAt: string) => {
    clearTimeout(timer.current);
    latest.current = saved.current = fields;
    version.current = updatedAt;
    setSavedAt(updatedAt);
    setStatus("idle");
  }, []);

  const resume = useCallback(() => {
    stopped.current = false;
    change(latest.current);
  }, [change]);

  // Save at once when the tab is hidden or the page is left.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  return { status, savedAt, change, stop, resume, reset };
}
