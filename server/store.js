import fs from 'node:fs';
import path from 'node:path';

/**
 * File-backed JSON store for NoteNest notes.
 * Persists notes to a JSON file on disk with zero external database dependencies.
 */
export class NoteStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.notes = this.#load();
  }

  #load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to empty list if file does not exist or is unreadable
    }
    return [];
  }

  #save() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(this.notes, null, 2), 'utf8');
  }

  getAllSorted() {
    return [...this.notes].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  findIndexById(id) {
    return this.notes.findIndex((note) => note.id === id);
  }

  create(note) {
    this.notes.push(note);
    this.#save();
    return note;
  }

  updateById(id, updater) {
    const index = this.findIndexById(id);
    if (index === -1) return null;
    const updated = updater(this.notes[index]);
    this.notes[index] = updated;
    this.#save();
    return updated;
  }

  deleteById(id) {
    const index = this.findIndexById(id);
    if (index === -1) return null;
    const [removed] = this.notes.splice(index, 1);
    this.#save();
    return removed;
  }
}
