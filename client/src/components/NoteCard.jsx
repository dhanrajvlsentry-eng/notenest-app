import { isDarkColour } from '../utils/colours';
import { renderSafeMarkdown } from '../utils/markdown';

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function NoteCard({
  note,
  onTogglePin,
  onEdit,
  onDelete,
  onSelectTag,
}) {
  const dark = isDarkColour(note.colour || '#ffffff');
  const renderedHtml = renderSafeMarkdown(note.content);

  return (
    <article
      className={`note-card ${dark ? 'note-card--dark' : 'note-card--light'}`}
      style={{ backgroundColor: note.colour || '#ffffff' }}
      data-testid={`note-card-${note.id}`}
    >
      <div className="note-card__header">
        <h3 className="note-card__title">{note.title}</h3>
        {note.pinned && (
          <span className="print-only-pin">Pinned</span>
        )}
        <button
          type="button"
          className={`icon-btn pin-btn no-print ${note.pinned ? 'is-pinned' : ''}`}
          onClick={() => onTogglePin(note)}
          title={note.pinned ? 'Unpin note' : 'Pin note to top'}
          aria-label={note.pinned ? 'Unpin note' : 'Pin note to top'}
        >
          {note.pinned ? '📌' : '📍'}
        </button>
      </div>

      <div className="note-card__body">
        {renderedHtml ? (
          <div
            className="markdown-content"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        ) : (
          <p className="note-card__empty">No content</p>
        )}
      </div>

      {Array.isArray(note.tags) && note.tags.length > 0 && (
        <div className="note-card__tags">
          {note.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              className="tag-chip tag-chip--card"
              onClick={() => onSelectTag(tag)}
              title={`Filter by #${tag}`}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      <footer className="note-card__footer">
        <time className="note-card__date" dateTime={note.createdAt}>
          {formatDate(note.createdAt)}
        </time>
        <div className="note-card__actions no-print">
          <button
            type="button"
            className="text-btn"
            onClick={() => onEdit(note)}
          >
            Edit
          </button>
          <button
            type="button"
            className="text-btn text-btn--danger"
            onClick={() => onDelete(note.id)}
          >
            Delete
          </button>
        </div>
      </footer>
    </article>
  );
}
