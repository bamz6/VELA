import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Note, Highlight } from '../types';
import { createSinglePagePdf } from './pdfGenerator';

const HIGHLIGHT_FILL_COLORS: Record<string, string> = {
  yellow: 'rgba(250, 204, 21, 0.45)',
  indigo: 'rgba(99, 102, 241, 0.35)',
  emerald: 'rgba(16, 185, 129, 0.35)',
  rose: 'rgba(244, 63, 94, 0.35)',
};

const NOTE_THEMES: Record<string, { border: string; accent: string; bg: string; badgeBg: string; text: string }> = {
  indigo: { border: '#818cf8', accent: '#4f46e5', bg: '#ffffff', badgeBg: '#e0e7ff', text: '#1e1b4b' },
  amber: { border: '#fbbf24', accent: '#d97706', bg: '#ffffff', badgeBg: '#fef3c7', text: '#451a03' },
  emerald: { border: '#34d399', accent: '#059669', bg: '#ffffff', badgeBg: '#d1fae5', text: '#064e3b' },
  rose: { border: '#fb7185', accent: '#e11d48', bg: '#ffffff', badgeBg: '#ffe4e6', text: '#4c0519' },
  purple: { border: '#c084fc', accent: '#9333ea', bg: '#ffffff', badgeBg: '#f3e8ff', text: '#3b0764' },
};

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }
  return lines;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1];
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export interface ExportWithNotesOptions {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  documentTitle: string;
  notes: Note[];
  highlights: Highlight[];
}

export async function exportCurrentPageWithNotes(
  options: ExportWithNotesOptions
): Promise<{ success: boolean; filePath?: string; canceled?: boolean; error?: string }> {
  const { pdfDoc, pageNumber, documentTitle, notes, highlights } = options;

  try {
    const page = await pdfDoc.getPage(pageNumber);
    // Render at high-DPI (scale 2.0) for crisp typography
    const scale = 2.0;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Failed to create canvas rendering context');
    }

    // 1. Render base PDF page
    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    } as any).promise;

    const pageNotes = notes.filter((n) => n.page === pageNumber);
    const pageHighlights = highlights.filter((h) => h.page === pageNumber);

    // 2. Overlay highlights onto page
    if (pageHighlights.length > 0) {
      ctx.save();
      for (const hl of pageHighlights) {
        const fillColor = HIGHLIGHT_FILL_COLORS[hl.color] || HIGHLIGHT_FILL_COLORS.yellow;
        ctx.fillStyle = fillColor;

        if (hl.rects && hl.rects.length > 0) {
          for (const r of hl.rects) {
            const rx = Math.max(0, r.x * canvas.width);
            const ry = Math.max(0, r.y * canvas.height);
            const rw = Math.min(canvas.width - rx, r.width * canvas.width);
            const rh = Math.min(canvas.height - ry, r.height * canvas.height);
            ctx.fillRect(rx, ry, rw, rh);
          }
        }
      }
      ctx.restore();
    }

    // 3. Overlay notes onto page
    if (pageNotes.length > 0) {
      ctx.save();
      const margin = 20 * scale;
      const cardWidth = Math.min(320 * scale, canvas.width * 0.42);
      let cardY = margin;
      const cardX = canvas.width - cardWidth - margin;

      // Header watermark badge
      ctx.font = `600 ${11 * scale}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.textAlign = 'right';
      ctx.fillText(
        `VELA Annotations • Page ${pageNumber} (${pageNotes.length} ${pageNotes.length === 1 ? 'note' : 'notes'})`,
        canvas.width - margin,
        cardY - 6 * scale
      );

      for (const note of pageNotes) {
        const theme = NOTE_THEMES[note.color] || NOTE_THEMES.indigo;

        // Calculate card height based on text lines
        ctx.font = `${12 * scale}px system-ui, -apple-system, sans-serif`;
        const contentWidth = cardWidth - 32 * scale;
        const lines = wrapText(ctx, note.content, contentWidth);
        const lineHeight = 18 * scale;
        const textHeight = lines.length * lineHeight;
        const cardHeight = Math.max(72 * scale, 36 * scale + textHeight + 16 * scale);

        // Avoid drawing off-screen if too many notes
        if (cardY + cardHeight > canvas.height - margin) {
          break;
        }

        // Draw card shadow
        ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
        ctx.shadowBlur = 10 * scale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 4 * scale;

        // Card background
        ctx.fillStyle = theme.bg;
        ctx.beginPath();
        ctx.roundRect(cardX, cardY, cardWidth, cardHeight, 8 * scale);
        ctx.fill();

        // Reset shadow
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;

        // Card border
        ctx.lineWidth = 1.5 * scale;
        ctx.strokeStyle = theme.border;
        ctx.stroke();

        // Left accent bar
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.roundRect(cardX, cardY, 5 * scale, cardHeight, [8 * scale, 0, 0, 8 * scale]);
        ctx.fill();

        // Note header badge
        ctx.fillStyle = theme.badgeBg;
        ctx.beginPath();
        ctx.roundRect(cardX + 14 * scale, cardY + 10 * scale, 58 * scale, 16 * scale, 4 * scale);
        ctx.fill();

        ctx.font = `bold ${9 * scale}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = theme.accent;
        ctx.textAlign = 'center';
        ctx.fillText('NOTE', cardX + 14 * scale + 29 * scale, cardY + 21 * scale);

        // Note timestamp
        if (note.timestamp || note.createdAt) {
          ctx.font = `${10 * scale}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = '#64748b';
          ctx.textAlign = 'left';
          ctx.fillText(note.timestamp || note.createdAt, cardX + 78 * scale, cardY + 22 * scale);
        }

        // Note body text
        ctx.font = `${12 * scale}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = 'left';
        let lineY = cardY + 44 * scale;
        for (const line of lines) {
          ctx.fillText(line, cardX + 16 * scale, lineY);
          lineY += lineHeight;
        }

        cardY += cardHeight + 14 * scale;
      }
      ctx.restore();
    }

    // 4. Convert canvas to JPEG bytes
    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
    const jpegBytes = dataUrlToBytes(jpegDataUrl);

    // 5. Generate PDF
    const pageWidthPt = viewport.width / scale;
    const pageHeightPt = viewport.height / scale;
    const pdfBytes = createSinglePagePdf(
      jpegBytes,
      pageWidthPt,
      pageHeightPt,
      canvas.width,
      canvas.height
    );

    const safeDocName = (documentTitle || 'document')
      .replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]/g, '_')
      .slice(0, 40);
    const filename = `${safeDocName}-page-${pageNumber}-notes.pdf`;

    // 6. Save via Electron or Browser
    if (window.electronAPI?.savePdfDialog) {
      const base64 = bytesToBase64(pdfBytes);
      const res = await window.electronAPI.savePdfDialog(filename, base64);
      return res;
    } else {
      // Browser fallback: trigger file download
      const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return { success: true, filePath: filename };
    }
  } catch (err: any) {
    console.error('[pdfExport] Export with notes failed:', err);
    return { success: false, error: err?.message || String(err) };
  }
}
