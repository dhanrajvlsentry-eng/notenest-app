import DOMPurify from 'dompurify';
import { marked } from 'marked';

marked.setOptions({
  gfm: true,
  breaks: true,
});

function getPurifier(customWindow) {
  const targetWindow =
    customWindow || (typeof window !== 'undefined' ? window : null);
  if (!targetWindow) {
    throw new Error('DOM window is required to sanitize Markdown HTML.');
  }
  return typeof DOMPurify.sanitize === 'function'
    ? DOMPurify
    : DOMPurify(targetWindow);
}

/**
 * Parses Markdown to HTML and strictly sanitizes against XSS payloads.
 */
export function renderSafeMarkdown(markdownText, customWindow) {
  const source = typeof markdownText === 'string' ? markdownText : '';
  if (!source.trim()) return '';

  const rawHtml = marked.parse(source);
  const purifier = getPurifier(customWindow);

  const sanitized = purifier.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
  });

  return sanitized;
}
