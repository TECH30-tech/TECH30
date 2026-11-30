// Render test: an unsafe value must never reach an href.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResumeLink } from '@/app/components/ResumeLink';

const render = (url: string | null | undefined) => renderToStaticMarkup(createElement(ResumeLink, { url }));

test('unsafe or missing links render nothing', () => {
  const unsafe = [
    null,
    undefined,
    '',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'vbscript:msgbox(1)',
    'http://example.com',
    '//example.com/cv',
    '/relative/path',
    'https://',
    'https:///cv',
    `https://example.com/${'a'.repeat(300)}`,
  ];
  for (const url of unsafe) assert.equal(render(url), '', `rendered ${JSON.stringify(url)}`);
});

test('a safe link renders with the safe attributes and its hostname', () => {
  const html = render('https://drive.google.com/file/d/abc');
  assert.match(html, /href="https:\/\/drive\.google\.com\/file\/d\/abc"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer nofollow"/);
  assert.match(html, />drive\.google\.com</);
  assert.equal(html.match(/href=/g)?.length, 1);
});

test('markup characters in a link stay inside the attribute', () => {
  const html = render('https://example.com/"><script>alert(1)</script>');
  assert.ok(!html.includes('<script>'));
});
