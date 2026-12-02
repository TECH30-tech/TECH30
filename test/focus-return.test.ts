import assert from 'node:assert/strict';
import test from 'node:test';
import { initialFocusReturn, stepFocusReturn, type FocusReturn } from '@/app/profile/focusReturn';

/** Feeds a list of (covered, saving) renders; returns which of them took the focus. */
function run(steps: [covered: boolean, saving: boolean][]) {
  let state: FocusReturn = initialFocusReturn;
  return steps.map(([covered, saving]) => {
    const next = stepFocusReturn(state, { covered, saving });
    state = next.state;
    return next.focus;
  });
}

test('closing the editor without saving returns the focus at once', () => {
  assert.deepEqual(run([[false, false], [true, false], [false, false]]), [false, false, true]);
});

test('closing the editor and starting a save together waits for the save to end', () => {
  assert.deepEqual(run([[true, false], [false, true], [false, true], [false, false]]), [false, false, false, true]);
});

test('the focus is returned once only', () => {
  assert.deepEqual(run([[true, false], [false, false], [false, true], [false, false]]), [false, true, false, false]);
});

test('no focus while the editor is open or was never open', () => {
  assert.deepEqual(run([[false, false], [false, true], [false, false], [true, false], [true, true]]), [
    false, false, false, false, false,
  ]);
});
