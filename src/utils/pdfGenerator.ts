/**
 * Lightweight, standards-compliant single-page PDF 1.4 generator.
 * Encapsulates an image (DCTDecode/JPEG) onto a vector page at exact dimensions.
 * Zero external dependencies.
 */

export function createSinglePagePdf(
  jpegBytes: Uint8Array,
  pageWidthPt: number,
  pageHeightPt: number,
  imgWidthPx: number,
  imgHeightPx: number
): Uint8Array {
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
  offsets.push(currentOffset);
  pushString('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  offsets.push(currentOffset);
  pushString('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Object 3: Page
  offsets.push(currentOffset);
  pushString(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(2)}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // Object 4: Image XObject (DCTDecode / JPEG)
  offsets.push(currentOffset);
  pushString(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushString('\nendstream\nendobj\n');

  // Object 5: Content stream placing the image to fill the exact page bounds
  const contentStream = `q ${pageWidthPt.toFixed(2)} 0 0 ${pageHeightPt.toFixed(2)} 0 0 cm /Im1 Do Q`;
  const streamLength = encoder.encode(contentStream).byteLength;
  offsets.push(currentOffset);
  pushString(`5 0 obj\n<< /Length ${streamLength} >>\nstream\n${contentStream}\nendstream\nendobj\n`);

  // Cross-reference table (xref)
  const xrefOffset = currentOffset;
  pushString('xref\n0 6\n0000000000 65535 f \n');
  for (const off of offsets) {
    pushString(`${String(off).padStart(10, '0')} 00000 n \n`);
  }

  // Trailer
  pushString(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  // Concatenate parts into single Uint8Array
  let totalLength = 0;
  for (const p of parts) totalLength += p.byteLength;
  const result = new Uint8Array(totalLength);
  let pos = 0;
  for (const p of parts) {
    result.set(p, pos);
    pos += p.byteLength;
  }
  return result;
}
