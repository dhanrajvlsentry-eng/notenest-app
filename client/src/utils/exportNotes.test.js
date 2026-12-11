import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compileNotesMarkdown } from './exportNotes.js';

describe('NoteNest Markdown Export (Step 5)', () => {
  it('compiles titles, dates, tags, pinned status, and content into Markdown', () => {
    const sample = [
      {
        id: '1',
        title: 'Sprint Planning',
        content: '# Goals\n- Ship v1',
        tags: ['work', 'urgent'],
        colour: '#fef3c7',
        pinned: true,
        createdAt: '2026-12-11T10:00:00.000Z',
      },
      {
        id: '2',
        title: 'Grocery List',
        content: '',
        tags: [],
        colour: '#ffffff',
        pinned: false,
        createdAt: '2026-12-10T09:00:00.000Z',
      },
    ];

    const md = compileNotesMarkdown(sample);
    assert.match(md, /# NoteNest Export/);
    assert.match(md, /## 1\. Sprint Planning/);
    assert.match(md, /📌 Pinned/);
    assert.match(md, /2026-12-11T10:00:00\.000Z/);
    assert.match(md, /`#work`, `#urgent`/);
    assert.match(md, /- Ship v1/);
    assert.match(md, /## 2\. Grocery List/);
    assert.match(md, /Unpinned/);
    assert.match(md, /_No content_/);
  });
});
