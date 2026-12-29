import * as pdfjsLib from 'pdfjs-dist';
import {
  parseOutline,
  extractPdfMetadata,
  extractPdfOutline,
  getPageText,
  resolvePdfDestinationPage,
} from '../utils/pdfHelpers';

if (typeof window !== 'undefined') {
  const base = import.meta.env.BASE_URL || './';
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(`${base}pdf.worker.min.mjs`, window.location.href).href;
}

export type PDFSource = string | ArrayBuffer | Uint8Array;

export interface PDFEntry {
  loadingTask: any;
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  source: PDFSource;
}

export const PDFManager = {
  instances: new Map<string, { loadingTask: any; pdfDoc: pdfjsLib.PDFDocumentProxy; source: PDFSource }>(),
  loadingPromises: new Map<string, Promise<pdfjsLib.PDFDocumentProxy>>(),

  // Pure helpers operating on already-opened PDFDocumentProxy instances
  parseOutline,
  extractMetadata: extractPdfMetadata,
  extractOutline: extractPdfOutline,
  getPageText,
  resolveDestinationPage: resolvePdfDestinationPage,

  // Resolve cMapUrl and standardFontDataUrl relative to the current location (works in dev and file://)
  getCMapUrl(): string {
    if (typeof window !== 'undefined') {
      const base = import.meta.env.BASE_URL || './';
      return new URL(`${base}cmaps/`, window.location.href).href;
    }
    return './cmaps/';
  },

  getStandardFontDataUrl(): string {
    if (typeof window !== 'undefined') {
      const base = import.meta.env.BASE_URL || './';
      return new URL(`${base}standard_fonts/`, window.location.href).href;
    }
    return './standard_fonts/';
  },

  getWasmUrl(): string {
    if (typeof window !== 'undefined') {
      const base = import.meta.env.BASE_URL || './';
      return new URL(`${base}wasm/`, window.location.href).href;
    }
    return './wasm/';
  },

  async open(
    docId: string,
    source: PDFSource,
    onPassword?: (updatePassword: (pw: string) => void, reason: number) => void
  ): Promise<pdfjsLib.PDFDocumentProxy> {
    const existing = this.instances.get(docId);
    if (existing) {
      return existing.pdfDoc;
    }

    if (this.loadingPromises.has(docId)) {
      return this.loadingPromises.get(docId)!;
    }

    const promise = (async () => {
      try {
        const cMapUrl = this.getCMapUrl();
        const standardFontDataUrl = this.getStandardFontDataUrl();
        const wasmUrl = this.getWasmUrl();

        let loadingTask: any;

        if (typeof source === 'string') {
          const isBlobOrData = source.startsWith('blob:') || source.startsWith('data:');
          if (isBlobOrData) {
            // Blob and data URLs do not support HTTP Range requests in browsers (causes status 0 error).
            // Fetch bytes as ArrayBuffer so pdf.js can load data without range requests.
            let dataCopy: Uint8Array;
            try {
              const res = await fetch(source);
              if (!res.ok) {
                throw new Error('FILE_NOT_FOUND');
              }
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
            // Stream from disk using HTTP Range requests (206 partial content)
            // Low RAM: loads only the chunks needed (256KB-1MB)
            loadingTask = pdfjsLib.getDocument({
              url: source,
              disableAutoFetch: true,
              disableStream: false,
              rangeChunkSize: 512 * 1024, // 512 KB chunks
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
          // ArrayBuffer fallback: duplicate buffer slice to prevent detachment issues
          let dataCopy: Uint8Array;
          if (source instanceof ArrayBuffer) {
            dataCopy = new Uint8Array(source.slice(0));
          } else {
            const slice = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
            dataCopy = new Uint8Array(slice);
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
        }

        if (onPassword) {
          loadingTask.onPassword = onPassword;
        }

        const pdfDoc = await loadingTask.promise;
        this.instances.set(docId, { loadingTask, pdfDoc, source });
        return pdfDoc;
      } finally {
        this.loadingPromises.delete(docId);
      }
    })();

    this.loadingPromises.set(docId, promise);
    return promise;
  },

  get(docId: string): pdfjsLib.PDFDocumentProxy | undefined {
    return this.instances.get(docId)?.pdfDoc;
  },

  getSource(docId: string): PDFSource | undefined {
    return this.instances.get(docId)?.source;
  },

  async close(docId: string): Promise<void> {
    const entry = this.instances.get(docId);
    if (entry) {
      this.instances.delete(docId);
      try {
        if (typeof (entry.pdfDoc as any).destroy === 'function') {
          await (entry.pdfDoc as any).destroy();
        } else if (typeof entry.pdfDoc.cleanup === 'function') {
          await entry.pdfDoc.cleanup();
        }
      } catch (err) {
        console.warn(`[PDFManager] Error cleaning up pdfDoc for ${docId}:`, err);
      }
      try {
        if (typeof entry.loadingTask?.destroy === 'function') {
          await entry.loadingTask.destroy();
        }
      } catch (err) {
        console.warn(`[PDFManager] Error destroying loadingTask for ${docId}:`, err);
      }

      // If source was a vela-file URL with an opaque token, revoke it from main process
      if (typeof entry.source === 'string' && entry.source.startsWith('vela-file://')) {
        const token = entry.source.replace('vela-file://', '').split('/')[0].split('?')[0];
        (window as any).electronAPI?.revokeFileToken?.(token);
      }
    }
  },

  // Prune inactive documents from memory when switching tabs
  async pruneInactive(keepDocIds: string[] | string): Promise<void> {
    const keepSet = new Set(Array.isArray(keepDocIds) ? keepDocIds : [keepDocIds]);
    const toClose: string[] = [];
    for (const id of this.instances.keys()) {
      if (!keepSet.has(id)) {
        toClose.push(id);
      }
    }
    await Promise.all(toClose.map((id) => this.close(id)));
  },

  async closeAll(): Promise<void> {
    const docIds = Array.from(this.instances.keys());
    await Promise.all(docIds.map((id) => this.close(id)));
  }
};
