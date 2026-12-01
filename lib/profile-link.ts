// A profile link. Checked by the form and the API. No imports: it ships to the browser.
export const LINK_MAX = 200;

/** Why a trimmed link cannot be saved, or null if it can. `row` is the number the user sees. */
export function linkError(value: string, row: number): string | null {
  if (value.length > LINK_MAX) return `Link ${row} must be ${LINK_MAX} characters or fewer`;
  if (/^https:\/\//i.test(value) && URL.canParse(value)) return null;
  return `Link ${row} must be a valid address that starts with https://`;
}
