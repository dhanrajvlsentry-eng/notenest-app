import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applySyncEvent, removeNoteById, upsertNote } from './noteState.js';

describe('Live Sync State Deduplication', () => {
  const baseNote = {
    id: 'note-1',
    title: 'Sync Test',
    content: 'Hello',
    tags: ['sync'],
    colour: '#ffffff',
    pinned: false,
    createdAt: '2026-12-11T10:00:00.000Z',
  };

  it('prevents duplicates when POST response and SSE created event both arrive', () => {
    // Case 1: SSE created event arrives before POST /notes resolves
    let state = applySyncEvent([], { type: 'created', note: baseNote });
    state = upsertNote(state, baseNote);
    assert.equal(state.length, 1);

    // Case 2: POST /notes resolves before SSE created event arrives
    let state2 = upsertNote([], baseNote);
    state2 = applySyncEvent(state2, { type: 'created', note: baseNote });
    assert.equal(state2.length, 1);
  });

  it('replaces existing note on update events without creating duplicates', () => {
    const initial = [baseNote];
    const updatedNote = { ...baseNote, title: 'Updated Title', pinned: true };
    const next = applySyncEvent(initial, { type: 'updated', note: updatedNote });

    assert.equal(next.length, 1);
    assert.equal(next[0].title, 'Updated Title');
    assert.equal(next[0].pinned, true);
  });

  it('removes note on deleted event cleanly and idempotently', () => {
    const initial = [baseNote];
    const afterDelete = applySyncEvent(initial, {
      type: 'deleted',
      id: 'note-1',
    });
    assert.equal(afterDelete.length, 0);

    const afterDuplicateDelete = removeNoteById(afterDelete, 'note-1');
    assert.equal(afterDuplicateDelete.length, 0);
  });
});
