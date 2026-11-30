// The member's resume link. Checked by the form, the API and again before it is
// rendered. The URL is never fetched. No imports: it ships to the browser.
export const RESUME_URL_MAX = 300;

/** Why a trimmed value is not an acceptable resume link, or null if it is. */
export function resumeUrlError(value: string): string | null {
  if (value.length > RESUME_URL_MAX) return `Resume link must be ${RESUME_URL_MAX} characters or fewer`;
  if (!/^https:\/\//i.test(value)) return 'Resume link must start with https://';
  // URL() would read "https:///path" as the host "path", and drops tabs and newlines.
  if (!/^https:\/\/[^/\\?#]/i.test(value) || /[\u0000- \u007f]/.test(value)) {
    return 'Enter a valid link, for example https://drive.google.com/…';
  }
  try {
    if (new URL(value).hostname) return null;
  } catch {}
  return 'Enter a valid link, for example https://drive.google.com/…';
}

/** The parsed link if it is safe to put in an href, otherwise null. */
export function safeResumeUrl(value: string | null | undefined): URL | null {
  return value && !resumeUrlError(value) ? new URL(value) : null;
}
