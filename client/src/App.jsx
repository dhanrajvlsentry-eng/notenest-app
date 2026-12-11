import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  API_BASE,
  createNote,
  deleteNote,
  fetchNotes,
  updateNote,
} from './api/notesApi';
import NoteCard from './components/NoteCard';
import NoteModal from './components/NoteModal';
import { downloadMarkdownFile } from './utils/exportNotes';
import {
  applySyncEvent,
  removeNoteById,
  sortNotes,
  upsertNote,
} from './utils/noteState';

export default function App() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [syncStatus, setSyncStatus] = useState('connecting');

  const loadNotes = useCallback(async () => {
    try {
      const data = await fetchNotes();
      setNotes(sortNotes(data));
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load notes from server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    const source = new EventSource(`${API_BASE}/events`);

    const handleOpen = () => {
      setSyncStatus('live');
    };

    const handleError = () => {
      setSyncStatus('reconnecting');
    };

    const handleNotesChanged = (event) => {
      try {
        const payload = JSON.parse(event.data);
        setNotes((prev) => applySyncEvent(prev, payload));
      } catch {
        // Ignore malformed SSE event payload
      }
    };

    source.onopen = handleOpen;
    source.onerror = handleError;
    source.addEventListener('notes:changed', handleNotesChanged);

    return () => {
      source.removeEventListener('notes:changed', handleNotesChanged);
      source.onopen = null;
      source.onerror = null;
      source.close();
    };
  }, []);

  const allTags = useMemo(() => {
    const tagSet = new Set();
    for (const note of notes) {
      if (Array.isArray(note.tags)) {
        for (const tag of note.tags) {
          tagSet.add(tag);
        }
      }
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  useEffect(() => {
    if (selectedTag !== 'ALL' && !allTags.includes(selectedTag)) {
      setSelectedTag('ALL');
    }
  }, [allTags, selectedTag]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((note) => {
      const matchesTag =
        selectedTag === 'ALL' ||
        (Array.isArray(note.tags) && note.tags.includes(selectedTag));
      if (!matchesTag) return false;
      if (!q) return true;
      return (
        note.title.toLowerCase().includes(q) ||
        (note.content || '').toLowerCase().includes(q)
      );
    });
  }, [notes, searchQuery, selectedTag]);

  const pinnedNotes = useMemo(
    () => filteredNotes.filter((n) => n.pinned),
    [filteredNotes]
  );
  const regularNotes = useMemo(
    () => filteredNotes.filter((n) => !n.pinned),
    [filteredNotes]
  );

  const handleOpenCreate = () => {
    setEditingNote(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (note) => {
    setEditingNote(note);
    setModalOpen(true);
  };

  const handleSaveNote = async (payload) => {
    if (editingNote) {
      const updated = await updateNote(editingNote.id, payload);
      setNotes((prev) => upsertNote(prev, updated));
    } else {
      const created = await createNote(payload);
      setNotes((prev) => upsertNote(prev, created));
    }
  };

  const handleTogglePin = async (note) => {
    try {
      const updated = await updateNote(note.id, { pinned: !note.pinned });
      setNotes((prev) => upsertNote(prev, updated));
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to toggle pin.');
    }
  };

  const handleDeleteNote = async (id) => {
    try {
      await deleteNote(id);
      setNotes((prev) => removeNoteById(prev, id));
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to delete note.');
    }
  };

  const handleDownloadMarkdown = () => {
    downloadMarkdownFile(notes);
  };

  const handleExportPdf = () => {
    window.print();
  };

  return (
    <div className="app-shell">
      <header className="app-header no-print">
        <div className="brand">
          <span className="brand__logo" aria-hidden="true">
            🪶
          </span>
          <div>
            <div className="brand__title-row">
              <h1 className="brand__title">NoteNest</h1>
              <span
                className={`sync-pill sync-pill--${syncStatus}`}
                title="Real-time Server-Sent Events sync status"
              >
                <span className="sync-pill__dot" aria-hidden="true" />
                {syncStatus === 'live'
                  ? 'Live Sync'
                  : syncStatus === 'reconnecting'
                    ? 'Reconnecting'
                    : 'Connecting'}
              </span>
            </div>
            <p className="brand__subtitle">
              Real-time Markdown notes &amp; mood board
            </p>
          </div>
        </div>

        <div className="header-controls">
          <div className="search-box">
            <span className="search-box__icon" aria-hidden="true">
              🔍
            </span>
            <input
              type="search"
              className="search-box__input"
              placeholder="Search title or content..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search notes"
            />
          </div>

          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleDownloadMarkdown}
            disabled={notes.length === 0}
            title={
              notes.length === 0
                ? 'Create a note first to export'
                : 'Download all notes as a Markdown (.md) file'
            }
          >
            Download All (.md)
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleExportPdf}
            disabled={notes.length === 0}
            title={
              notes.length === 0
                ? 'Create a note first to export'
                : 'Print or save clean notes view as PDF'
            }
          >
            Save as PDF
          </button>

          <button
            type="button"
            className="btn btn--primary"
            onClick={handleOpenCreate}
          >
            + New Note
          </button>
        </div>
      </header>

      <div className="print-only-header">
        <h1>NoteNest Export</h1>
        <p>Exported on {new Date().toLocaleString()}</p>
      </div>

      {allTags.length > 0 && (
        <nav className="tag-filter-bar no-print" aria-label="Filter by tag">
          <button
            type="button"
            className={`tag-chip ${selectedTag === 'ALL' ? 'is-active' : ''}`}
            onClick={() => setSelectedTag('ALL')}
          >
            All ({notes.length})
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`tag-chip ${selectedTag === tag ? 'is-active' : ''}`}
              onClick={() =>
                setSelectedTag((curr) => (curr === tag ? 'ALL' : tag))
              }
            >
              #{tag}
            </button>
          ))}
        </nav>
      )}

      {error && (
        <div className="banner-error no-print" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="text-btn"
            onClick={() => setError('')}
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="main-content">
        {loading ? (
          <p className="empty-state">Loading your notes...</p>
        ) : filteredNotes.length === 0 ? (
          <div className="empty-state">
            <h2>
              {notes.length === 0
                ? 'Your nest is empty'
                : 'No notes match your filter'}
            </h2>
            <p>
              {notes.length === 0
                ? 'Click "+ New Note" to jot down your first idea.'
                : 'Try clearing your search query or selecting "All" tags.'}
            </p>
            {(searchQuery || selectedTag !== 'ALL') && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedTag('ALL');
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <>
            {pinnedNotes.length > 0 && (
              <section className="notes-section" aria-label="Pinned notes">
                <h2 className="section-heading">Pinned</h2>
                <div className="masonry-grid">
                  {pinnedNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      onTogglePin={handleTogglePin}
                      onEdit={handleOpenEdit}
                      onDelete={handleDeleteNote}
                      onSelectTag={setSelectedTag}
                    />
                  ))}
                </div>
              </section>
            )}

            {regularNotes.length > 0 && (
              <section className="notes-section" aria-label="Other notes">
                {pinnedNotes.length > 0 && (
                  <h2 className="section-heading">Notes</h2>
                )}
                <div className="masonry-grid">
                  {regularNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      onTogglePin={handleTogglePin}
                      onEdit={handleOpenEdit}
                      onDelete={handleDeleteNote}
                      onSelectTag={setSelectedTag}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {modalOpen && (
        <NoteModal
          initialNote={editingNote}
          onClose={() => setModalOpen(false)}
          onSave={handleSaveNote}
        />
      )}
    </div>
  );
}
