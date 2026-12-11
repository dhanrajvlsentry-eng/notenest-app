import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { JSDOM } from 'jsdom';
import { renderSafeMarkdown } from './markdown.js';

describe('Markdown XSS Sanitization (Step 4)', () => {
  const { window } = new JSDOM('');

  it('renders standard Markdown headings, lists, bold, italics, code, and links', () => {
    const md = [
      '# Heading One',
      '',
      '- **Bold item**',
      '- *Italic item*',
      '- `inline code`',
      '',
      '```js',
      'const x = 42;',
      '```',
      '',
      '[Example](https://example.com)',
    ].join('\n');

    const html = renderSafeMarkdown(md, window);
    assert.match(html, /<h1>Heading One<\/h1>/);
    assert.match(html, /<strong>Bold item<\/strong>/);
    assert.match(html, /<em>Italic item<\/em>/);
    assert.match(html, /<code>inline code<\/code>/);
    assert.match(html, /<pre><code class="language-js">const x = 42;/);
    assert.match(html, /<a href="https:\/\/example\.com">Example<\/a>/);
  });

  it('strips <script>alert(1)</script> completely', () => {
    const html = renderSafeMarkdown(
      'Hello <script>alert(1)</script> World',
      window
    );
    assert.doesNotMatch(html, /<script/i);
    assert.doesNotMatch(html, /alert\(1\)/i);
    assert.match(html, /Hello/);
    assert.match(html, /World/);
  });

  it('strips <img src=x onerror=alert(1)> event handler XSS payload', () => {
    const html = renderSafeMarkdown(
      'Check image: <img src=x onerror=alert(1)>',
      window
    );
    assert.doesNotMatch(html, /onerror/i);
    assert.doesNotMatch(html, /alert\(1\)/i);
  });

  it('neutralizes javascript: URI links and inline onclick handlers', () => {
    const html = renderSafeMarkdown(
      '[Click me](javascript:alert(1)) <div onclick="alert(1)">Hi</div>',
      window
    );
    assert.doesNotMatch(html, /javascript:/i);
    assert.doesNotMatch(html, /onclick/i);
  });
});
