import { DocumentItem, Note, Highlight } from '../types';

/**
 * Generates a clean, well-formatted Markdown document containing all user notes
 * and highlights, organized logically by document and sorted by page number.
 */
export function generateNotesMarkdown(
  documents: DocumentItem[],
  notes: Note[],
  highlights: Highlight[]
): string {
  const lines: string[] = [];

  const now = new Date();
  const dateFormatted = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  lines.push('# VELA PDF Reader — Notes & Highlights');
  lines.push(`*Exported on ${dateFormatted}*`);
  lines.push('');
  lines.push(
    `**Collection Summary:** ${documents.length} volumes in library · ${notes.length} notes · ${highlights.length} highlights`
  );
  lines.push('');
  lines.push('---');
  lines.push('');

  // Map documents by ID
  const docMap = new Map<string, DocumentItem>();
  for (const d of documents) {
    docMap.set(d.id, d);
  }

  // Find all unique document IDs
  const docIds = new Set<string>();
  for (const n of notes) docIds.add(n.documentId);
  for (const h of highlights) docIds.add(h.documentId);
  for (const d of documents) docIds.add(d.id);

  // Group and sort documents (only those with notes or highlights)
  const groupedDocs = Array.from(docIds)
    .map((id) => {
      const doc = docMap.get(id);
      const docNotes = notes.filter((n) => n.documentId === id);
      const docHighlights = highlights.filter((h) => h.documentId === id);
      return {
        id,
        title: doc?.title || 'Untitled Document',
        author: doc?.author || '',
        filename: doc?.filename || '',
        totalPages: doc?.totalPages || 0,
        notes: docNotes.sort((a, b) => a.page - b.page),
        highlights: docHighlights.sort((a, b) => a.page - b.page),
      };
    })
    .filter((d) => d.notes.length > 0 || d.highlights.length > 0)
    .sort((a, b) => a.title.localeCompare(b.title));

  if (groupedDocs.length === 0) {
    lines.push('_No notes or highlights recorded yet._');
    lines.push('');
    return lines.join('\n');
  }

  for (const doc of groupedDocs) {
    lines.push(`## ${doc.title}`);
    if (doc.author) {
      lines.push(`**Author:** ${doc.author}  `);
    }
    if (doc.filename) {
      lines.push(`**File:** \`${doc.filename}\`  `);
    }
    if (doc.totalPages) {
      lines.push(`**Total Pages:** ${doc.totalPages}  `);
    }
    lines.push('');

    // Highlights section
    if (doc.highlights.length > 0) {
      lines.push(`### Highlights (${doc.highlights.length})`);
      lines.push('');
      for (const h of doc.highlights) {
        const colorLabel = h.color.charAt(0).toUpperCase() + h.color.slice(1);
        lines.push(`- **Page ${h.page}** *(${colorLabel})*`);
        lines.push(`  > "${h.text}"`);
        if (h.createdAt) {
          const dateStr = new Date(h.createdAt).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          });
          lines.push(`  *Added: ${dateStr}*`);
        }
        lines.push('');
      }
    }

    // Notes section
    if (doc.notes.length > 0) {
      lines.push(`### Notes (${doc.notes.length})`);
      lines.push('');
      for (const n of doc.notes) {
        const colorLabel = n.color.charAt(0).toUpperCase() + n.color.slice(1);
        const timeLabel = n.timestamp || (n.createdAt ? new Date(n.createdAt).toLocaleDateString() : '');
        lines.push(`- **Page ${n.page}** *(${colorLabel}${timeLabel ? ` · ${timeLabel}` : ''})*`);
        const indented = n.content
          .split('\n')
          .map((line) => `  ${line}`)
          .join('\n');
        lines.push(indented);
        lines.push('');
      }
    }

    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Exports all notes and highlights as a Markdown (.md) file via native save dialog or web download.
 */
export async function exportAllNotesMarkdown(
  documents: DocumentItem[],
  notes: Note[],
  highlights: Highlight[]
): Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }> {
  try {
    const markdown = generateNotesMarkdown(documents, notes, highlights);
    const dateStr = new Date().toISOString().slice(0, 10);
    const defaultName = `VELA-Notes-Export-${dateStr}.md`;

    if (window.electronAPI?.saveTextDialog) {
      return await window.electronAPI.saveTextDialog(defaultName, markdown, [
        { name: 'Markdown Document', extensions: ['md', 'markdown'] },
        { name: 'Plain Text', extensions: ['txt'] },
      ]);
    } else {
      // Browser fallback: trigger blob download
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = defaultName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return { success: true, filePath: defaultName };
    }
  } catch (err: any) {
    console.error('[markdownExport] Failed to export notes:', err);
    return { success: false, error: err?.message || String(err) };
  }
}
