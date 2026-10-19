import * as pdfjsLib from 'pdfjs-dist';
import { OutlineItem } from '../types';

// Configure worker locally from public static directory
if (typeof window !== 'undefined') {
  const base = import.meta.env.BASE_URL || './';
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(`${base}pdf.worker.min.mjs`, window.location.href).href;
}

export interface PDFLoadResult {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  numPages: number;
  outline: OutlineItem[];
  title?: string;
  author?: string;
}

export const PDFService = {
  async loadDocument(data: ArrayBuffer | Uint8Array | string): Promise<PDFLoadResult> {
    const base = import.meta.env.BASE_URL || './';
    const cMapUrl = typeof window !== 'undefined'
      ? new URL(`${base}cmaps/`, window.location.href).href
      : './cmaps/';
    const standardFontDataUrl = typeof window !== 'undefined'
      ? new URL(`${base}standard_fonts/`, window.location.href).href
      : './standard_fonts/';
    const wasmUrl = typeof window !== 'undefined'
      ? new URL(`${base}wasm/`, window.location.href).href
      : './wasm/';

    let loadingTask: any;
    if (typeof data === 'string') {
      const isBlobOrData = data.startsWith('blob:') || data.startsWith('data:');
      if (isBlobOrData) {
        let dataCopy: Uint8Array;
        try {
          const res = await fetch(data);
          if (!res.ok) throw new Error('FILE_NOT_FOUND');
          const buf = await res.arrayBuffer();
          dataCopy = new Uint8Array(buf);
        } catch {
          throw new Error('FILE_NOT_FOUND');
        }

        loadingTask = pdfjsLib.getDocument({
          data: dataCopy,
          cMapUrl,
          cMapPacked: true,
          standardFontDataUrl,
          wasmUrl,
          isEvalSupported: false,
          enableXfa: false,
          maxImageSize: 16 * 1024 * 1024,
        } as any);
      } else {
        loadingTask = pdfjsLib.getDocument({
          url: data,
          disableAutoFetch: true,
          disableStream: false,
          rangeChunkSize: 512 * 1024,
          cMapUrl,
          cMapPacked: true,
          standardFontDataUrl,
          wasmUrl,
          isEvalSupported: false,
          enableXfa: false,
          maxImageSize: 16 * 1024 * 1024,
        } as any);
      }
    } else {
      loadingTask = pdfjsLib.getDocument({
        data: data,
        cMapUrl,
        cMapPacked: true,
        standardFontDataUrl,
        wasmUrl,
        isEvalSupported: false,
        enableXfa: false,
        maxImageSize: 16 * 1024 * 1024,
      } as any);
    }

    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;

    let outline: OutlineItem[] = [];
    let title: string | undefined;
    let author: string | undefined;

    try {
      const metadata = await pdfDoc.getMetadata();
      const info = metadata?.info as Record<string, string> | undefined;
      if (info) {
        title = info.Title;
        author = info.Author;
      }
    } catch {
      // ignore
    }

    try {
      const rawOutline = await pdfDoc.getOutline();
      if (rawOutline && rawOutline.length > 0) {
        outline = await this.parseOutline(rawOutline, pdfDoc);
      }
    } catch {
      // ignore
    }

    return {
      pdfDoc,
      numPages,
      outline,
      title,
      author
    };
  },

  async parseOutline(items: any[], pdfDoc: pdfjsLib.PDFDocumentProxy, level = 1): Promise<OutlineItem[]> {
    const result: OutlineItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let pageNumber = 1;
      if (typeof item.dest === 'string') {
        const dest = await pdfDoc.getDestination(item.dest);
        if (dest) {
          const pageIndex = await pdfDoc.getPageIndex(dest[0]);
          pageNumber = pageIndex + 1;
        }
      } else if (Array.isArray(item.dest) && item.dest.length > 0) {
        const pageIndex = await pdfDoc.getPageIndex(item.dest[0]);
        pageNumber = pageIndex + 1;
      }

      const outlineItem: OutlineItem = {
        id: `outline-${level}-${i}-${Math.random().toString(36).substring(2, 6)}`,
        title: item.title || 'Section',
        page: pageNumber,
        level,
        children: item.items && item.items.length > 0
          ? await this.parseOutline(item.items, pdfDoc, level + 1)
          : undefined
      };
      result.push(outlineItem);
    }
    return result;
  },

  async renderPageToCanvas(
    pdfDoc: pdfjsLib.PDFDocumentProxy,
    pageNumber: number,
    canvas: HTMLCanvasElement,
    scale: number = 1.0
  ): Promise<{ width: number; height: number }> {
    const page = await pdfDoc.getPage(pageNumber);
    const pixelRatio = window.devicePixelRatio || 1;
    const viewport = page.getViewport({ scale: scale * pixelRatio });

    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${viewport.width / pixelRatio}px`;
    canvas.style.height = `${viewport.height / pixelRatio}px`;

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not get 2D context from canvas');

    const renderContext = {
      canvasContext: context,
      viewport: viewport,
    };

    await (page.render(renderContext as any) as any).promise;

    return {
      width: viewport.width / pixelRatio,
      height: viewport.height / pixelRatio,
    };
  },

  async getPageText(pdfDoc: pdfjsLib.PDFDocumentProxy, pageNumber: number): Promise<string> {
    try {
      const page = await pdfDoc.getPage(pageNumber);
      const textContent = await page.getTextContent();
      return textContent.items.map((item: any) => item.str).join(' ');
    } catch {
      return '';
    }
  }
};
