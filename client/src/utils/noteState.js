/**
 * Sorts notes with pinned notes first, then by createdAt descending.
 */
export function sortNotes(notes) {
  return [...notes].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/**
 * Inserts or updates a note by ID without ever creating duplicate entries.
 */
export function upsertNote(notes, incoming) {
  if (!incoming || !incoming.id) return notes;

  let replaced = false;
  const next = [];
  const seen = new Set();

  for (const existing of notes) {
    if (seen.has(existing.id)) continue;
    seen.add(existing.id);

    if (existing.id === incoming.id) {
      next.push(incoming);
      replaced = true;
    } else {
      next.push(existing);
    }
  }

  if (!replaced) {
    next.unshift(incoming);
  }

  return sortNotes(next);
}

/**
 * Removes a note by ID cleanly.
 */
export function removeNoteById(notes, id) {
  if (!id) return notes;
  return notes.filter((note) => note.id !== id);
}

/**
 * Applies a real-time sync payload (created/updated/deleted) idempotently.
 */
export function applySyncEvent(notes, payload) {
  if (!payload || typeof payload !== 'object') return notes;

  if (
    (payload.type === 'created' ||
      payload.type === 'updated' ||
      payload.type === 'note_created' ||
      payload.type === 'note_updated') &&
    payload.note
  ) {
    return upsertNote(notes, payload.note);
  }

  if (
    (payload.type === 'deleted' || payload.type === 'note_deleted') &&
    payload.id
  ) {
    return removeNoteById(notes, payload.id);
  }

  return notes;
}
