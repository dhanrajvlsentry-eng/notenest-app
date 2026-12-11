/**
 * Compiles an array of NoteNest notes into a structured Markdown document.
 */
export function compileNotesMarkdown(notes) {
  const lines = [
    '# NoteNest Export',
    '',
    `Exported: ${new Date().toISOString()}`,
    `Total Notes: ${notes.length}`,
    '',
    '---',
    '',
  ];

  notes.forEach((note, index) => {
    const pinnedLabel = note.pinned ? '📌 Pinned' : 'Unpinned';
    const tagsLabel =
      Array.isArray(note.tags) && note.tags.length > 0
        ? note.tags.map((t) => `\`#${t}\``).join(', ')
        : 'None';

    lines.push(`## ${index + 1}. ${note.title}`);
    lines.push('');
    lines.push(`- **Status:** ${pinnedLabel}`);
    lines.push(`- **Created:** ${note.createdAt}`);
    lines.push(`- **Tags:** ${tagsLabel}`);
    lines.push(`- **Colour:** \`${note.colour || '#ffffff'}\``);
    lines.push('');

    if (note.content && note.content.trim()) {
      lines.push(note.content.trim());
    } else {
      lines.push('_No content_');
    }

    lines.push('');
    lines.push('---');
    lines.push('');
  });

  return lines.join('\n');
}

/**
 * Triggers a browser file download containing all notes as a .md file.
 */
export function downloadMarkdownFile(notes) {
  const markdown = compileNotesMarkdown(notes);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);

  const link = document.createElement('a');
  link.href = url;
  link.download = `notenest-export-${dateStamp}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
