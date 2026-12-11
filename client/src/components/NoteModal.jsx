import { useEffect, useState } from 'react';
import { MOOD_COLOURS, isDarkColour } from '../utils/colours';
import { renderSafeMarkdown } from '../utils/markdown';

export default function NoteModal({ initialNote, onClose, onSave }) {
  const isEditing = Boolean(initialNote);
  const [title, setTitle] = useState(initialNote?.title || '');
  const [content, setContent] = useState(initialNote?.content || '');
  const [tagsInput, setTagsInput] = useState(
    Array.isArray(initialNote?.tags) ? initialNote.tags.join(', ') : ''
  );
  const [colour, setColour] = useState(initialNote?.colour || '#ffffff');
  const [pinned, setPinned] = useState(Boolean(initialNote?.pinned));
  const [mode, setMode] = useState('edit');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Title is required.');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setError('');
    setSubmitting(true);
    try {
      await onSave({
        title: trimmedTitle,
        content,
        tags,
        colour,
        pinned,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save note.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-modal-title"
    >
      <div className="modal-card">
        <div className="modal-card__header">
          <h2 id="note-modal-title">
            {isEditing ? 'Edit Note' : 'Create New Note'}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <label className="field">
            <span className="field__label">
              Title <span className="required-mark">*</span>
            </span>
            <input
              type="text"
              className="input"
              placeholder="Give your note a clear title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              required
            />
          </label>

          <div className="field">
            <div className="field__header-row">
              <span className="field__label">Content (Markdown supported)</span>
              <div className="mode-toggle" role="tablist" aria-label="Editor mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'edit'}
                  className={`mode-toggle__btn ${mode === 'edit' ? 'is-active' : ''}`}
                  onClick={() => setMode('edit')}
                >
                  Edit
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'preview'}
                  className={`mode-toggle__btn ${mode === 'preview' ? 'is-active' : ''}`}
                  onClick={() => setMode('preview')}
                >
                  Preview
                </button>
              </div>
            </div>

            {mode === 'edit' ? (
              <textarea
                className="textarea"
                rows={7}
                placeholder="Write in Markdown (# Heading, **bold**, - list, `code`)..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            ) : (
              <div className="markdown-preview-box">
                {content.trim() ? (
                  <div
                    className="markdown-content"
                    dangerouslySetInnerHTML={{
                      __html: renderSafeMarkdown(content),
                    }}
                  />
                ) : (
                  <p className="note-card__empty">Nothing to preview yet.</p>
                )}
              </div>
            )}
          </div>

          <label className="field">
            <span className="field__label">Tags (comma-separated)</span>
            <input
              type="text"
              className="input"
              placeholder="work, ideas, urgent"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
            />
          </label>

          <div className="field">
            <span className="field__label">Mood Colour</span>
            <div className="colour-picker-row">
              <div className="colour-swatches">
                {MOOD_COLOURS.map((preset) => {
                  const selected =
                    colour.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      className={`colour-swatch ${selected ? 'is-selected' : ''}`}
                      style={{
                        backgroundColor: preset.hex,
                        color: isDarkColour(preset.hex) ? '#ffffff' : '#0f172a',
                      }}
                      onClick={() => setColour(preset.hex)}
                      title={preset.label}
                      aria-label={`Select colour ${preset.label}`}
                    >
                      {selected ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
              <label className="custom-colour-label" title="Custom hex colour">
                <span>Custom</span>
                <input
                  type="color"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                />
              </label>
            </div>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            <span>Pin this note to the top</span>
          </label>

          <div className="modal-card__actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={submitting}
            >
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Note'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
