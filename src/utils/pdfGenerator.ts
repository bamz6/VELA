/**
 * Lightweight, standards-compliant multi-page and single-page PDF 1.4 generator.
 * Encapsulates rendered canvas pages (DCTDecode/JPEG) onto vector pages at exact dimensions.
 * Zero external dependencies.
 */

export interface PDFPageDefinition {
  jpegBytes: Uint8Array;
  pageWidthPt: number;
  pageHeightPt: number;
  imgWidthPx: number;
  imgHeightPx: number;
}

/**
 * Builds a standards-compliant multi-page PDF 1.4 document containing the provided image pages.
 */
export function createMultiPagePdf(pages: PDFPageDefinition[]): Uint8Array {
  if (!pages || pages.length === 0) {
    throw new Error('At least one page is required to generate a PDF');
  }

  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let currentOffset = 0;

  const encoder = new TextEncoder();

  function pushString(str: string) {
    const encoded = encoder.encode(str);
    parts.push(encoded);
    currentOffset += encoded.byteLength;
  }

  function pushBytes(bytes: Uint8Array) {
    parts.push(bytes);
    currentOffset += bytes.byteLength;
  }

  // PDF Header
  pushString('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object 1: Catalog
  offsets[1] = currentOffset;
  pushString('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages root
  const pageKids: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const pageObjId = 3 + i * 3;
    pageKids.push(`${pageObjId} 0 R`);
  }
  offsets[2] = currentOffset;
  pushString(`2 0 obj\n<< /Type /Pages /Kids [${pageKids.join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  // Generate objects for each page
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const pageObjId = 3 + i * 3;
    const imgObjId = 3 + i * 3 + 1;
    const contentObjId = 3 + i * 3 + 2;

    // Page object
    offsets[pageObjId] = currentOffset;
    pushString(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.pageWidthPt.toFixed(2)} ${p.pageHeightPt.toFixed(2)}] /Resources << /XObject << /Im1 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    // Image XObject (DCTDecode / JPEG)
    offsets[imgObjId] = currentOffset;
    pushString(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.imgWidthPx} /Height ${p.imgHeightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.byteLength} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushString('\nendstream\nendobj\n');

    // Content stream placing the image to fill the exact page bounds
    const contentStream = `q ${p.pageWidthPt.toFixed(2)} 0 0 ${p.pageHeightPt.toFixed(2)} 0 0 cm /Im1 Do Q`;
    const streamLength = encoder.encode(contentStream).byteLength;
    offsets[contentObjId] = currentOffset;
    pushString(`${contentObjId} 0 obj\n<< /Length ${streamLength} >>\nstream\n${contentStream}\nendstream\nendobj\n`);
  }

  const totalObjs = 2 + pages.length * 3;
  const xrefOffset = currentOffset;
  pushString(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id++) {
    const off = offsets[id];
    pushString(`${String(off).padStart(10, '0')} 00000 n \n`);
  }

  // Trailer
  pushString(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  // Concatenate parts into single Uint8Array
  let totalLength = 0;
  for (const part of parts) totalLength += part.byteLength;
  const result = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of parts) {
    result.set(part, pos);
    pos += part.byteLength;
  }
  return result;
}

/**
 * Creates a single-page PDF encapsulating an image.
 */
export function createSinglePagePdf(
  jpegBytes: Uint8Array,
  pageWidthPt: number,
  pageHeightPt: number,
  imgWidthPx: number,
  imgHeightPx: number
): Uint8Array {
  return createMultiPagePdf([
    {
      jpegBytes,
      pageWidthPt,
      pageHeightPt,
      imgWidthPx,
      imgHeightPx,
    },
  ]);
}
