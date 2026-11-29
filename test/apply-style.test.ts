// Colour rules for /apply, read from the stylesheet itself.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync('app/apply/apply.css', 'utf8');

function token(name: string): string {
  const value = css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1];
  assert.ok(value, name);
  return value;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAGE = '#262b38';
const panel = token('--apply-panel');

test('field borders are at least 3:1 against the panel and the page', () => {
  assert.match(css, /\.apply-input \{[^}]*border: 1px solid var\(--apply-field-line\)/);
  assert.doesNotMatch(css, /\.apply-input:disabled \{[^}]*opacity/);
  for (const colour of [token('--apply-field-line'), token('--apply-error')]) {
    assert.ok(contrast(colour, panel) >= 3, `${colour} on the panel`);
    assert.ok(contrast(colour, PAGE) >= 3, `${colour} on the page`);
  }
});

test('small text is never the error red, and text colours reach 4.5:1', () => {
  assert.doesNotMatch(css, /(?<![-\w])color:\s*(var\(--apply-error\)|#e05a4f)/i);
  for (const colour of [token('--apply-text'), token('--apply-muted')]) {
    assert.ok(contrast(colour, panel) >= 4.5);
    assert.ok(contrast(colour, PAGE) >= 4.5);
  }
});
