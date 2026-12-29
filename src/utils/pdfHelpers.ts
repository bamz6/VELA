import type { PDFDocumentProxy } from 'pdfjs-dist';
import { OutlineItem } from '../types';

export interface PDFMetadataResult {
  title?: string;
  author?: string;
}

/**
 * Pure PDF.js helper functions operating only on an already-opened PDFDocumentProxy.
 * Never creates or destroys PDF loading tasks — PDFManager is the single source of truth.
 */
export async function extractPdfMetadata(
  pdfDoc: PDFDocumentProxy
): Promise<PDFMetadataResult> {
  try {
    const metadata = await pdfDoc.getMetadata();
    const info = metadata?.info as Record<string, unknown> | undefined;
    if (!info) return {};
    return {
      title: typeof info.Title === 'string' && info.Title.trim() ? info.Title : undefined,
      author: typeof info.Author === 'string' && info.Author.trim() ? info.Author : undefined,
    };
  } catch {
    return {};
  }
}

export async function parseOutline(
  items: any[],
  pdfDoc: PDFDocumentProxy,
  level = 1
): Promise<OutlineItem[]> {
  const result: OutlineItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let pageNumber = 1;
    try {
      if (typeof item.dest === 'string') {
        const dest = await pdfDoc.getDestination(item.dest);
        if (dest && dest.length > 0) {
          const pageIndex = await pdfDoc.getPageIndex(dest[0]);
          pageNumber = pageIndex + 1;
        }
      } else if (Array.isArray(item.dest) && item.dest.length > 0) {
        const pageIndex = await pdfDoc.getPageIndex(item.dest[0]);
        pageNumber = pageIndex + 1;
      }
    } catch {
      pageNumber = 1;
    }

    const outlineItem: OutlineItem = {
      id: `outline-${level}-${i}-${Math.random().toString(36).substring(2, 6)}`,
      title: item.title || 'Section',
      page: pageNumber,
      level,
      children:
        item.items && item.items.length > 0
          ? await parseOutline(item.items, pdfDoc, level + 1)
          : undefined,
    };
    result.push(outlineItem);
  }
  return result;
}

export async function extractPdfOutline(
  pdfDoc: PDFDocumentProxy
): Promise<OutlineItem[]> {
  try {
    const rawOutline = await pdfDoc.getOutline();
    if (rawOutline && rawOutline.length > 0) {
      return await parseOutline(rawOutline, pdfDoc);
    }
    return [];
  } catch {
    return [];
  }
}

export async function getPageText(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<string> {
  try {
    const page = await pdfDoc.getPage(pageNumber);
    const textContent = await page.getTextContent();
    page.cleanup();
    return textContent.items.map((item: any) => item.str || '').join(' ');
  } catch {
    return '';
  }
}

/**
 * Resolves a PDF link annotation destination (named string or explicit array) to a 1-based page number.
 */
export async function resolvePdfDestinationPage(
  pdfDoc: PDFDocumentProxy,
  dest: string | any[] | null | undefined
): Promise<number | null> {
  if (!dest) return null;
  try {
    let explicitDest: any[] | null = null;
    if (typeof dest === 'string') {
      explicitDest = await pdfDoc.getDestination(dest);
    } else if (Array.isArray(dest)) {
      explicitDest = dest;
    }
    if (!explicitDest || explicitDest.length === 0) return null;

    const ref = explicitDest[0];
    if (typeof ref === 'number' && Number.isInteger(ref)) {
      const pageNum = ref + 1;
      if (pageNum >= 1 && pageNum <= pdfDoc.numPages) return pageNum;
      return null;
    }
    if (ref && typeof ref === 'object') {
      const pageIndex = await pdfDoc.getPageIndex(ref);
      const pageNum = pageIndex + 1;
      if (pageNum >= 1 && pageNum <= pdfDoc.numPages) return pageNum;
    }
    return null;
  } catch {
    return null;
  }
}
