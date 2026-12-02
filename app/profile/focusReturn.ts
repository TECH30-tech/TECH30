// The drawer's "Change sigil" button gets the focus back once the sigil editor has closed.
// A save closes the editor and disables the button in the same render, so the focus is owed
// until the button can take it again.
export interface FocusReturn {
  /** The editor was open and has closed; the button has not had the focus back yet. */
  owed: boolean;
  wasCovered: boolean;
}

export const initialFocusReturn: FocusReturn = { owed: false, wasCovered: false };

export function stepFocusReturn(
  state: FocusReturn,
  now: { covered: boolean; saving: boolean },
): { state: FocusReturn; focus: boolean } {
  const owed = state.owed || (state.wasCovered && !now.covered);
  const focus = owed && !now.covered && !now.saving;
  return { state: { owed: owed && !focus, wasCovered: now.covered }, focus };
}
