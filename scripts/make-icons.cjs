const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const pngToIcoModule = require('png-to-ico');
const pngToIco = pngToIcoModule.default || pngToIcoModule;

async function makeIcons() {
  const rootDir = path.resolve(__dirname, '..');
  const svgPath = path.join(rootDir, 'public', 'logo.svg');
  const buildDir = path.join(rootDir, 'build');
  const iconIcoPath = path.join(buildDir, 'icon.ico');
  const iconPngPath = path.join(buildDir, 'icon.png');
  const fileIconIcoPath = path.join(buildDir, 'file-icon.ico');

  if (!fs.existsSync(buildDir)) {
    fs.mkdirSync(buildDir, { recursive: true });
  }

  const rawSvg = fs.readFileSync(svgPath, 'utf-8');

  // Full logo SVG (for 64px, 128px, 256px, 512px)
  const fullSvgBuffer = Buffer.from(rawSvg);

  // Cropped Mark SVG (for 16px, 24px, 32px, 48px, and document file icon)
  // Remove VELA / PDF READER text and center viewBox tightly around document + V-mark
  const markSvg = rawSvg
    .replace(/<text[\s\S]*?<\/text>/g, '') // remove text labels
    .replace('viewBox="0 0 512 512"', 'viewBox="120 85 272 272"');
  const markSvgBuffer = Buffer.from(markSvg);

  const sizes = [16, 24, 32, 48, 64, 128, 256, 512];
  const appPngBuffers = [];
  const filePngBuffers = [];

  for (const size of sizes) {
    // For small sizes (16, 24, 32, 48), use cropped mark for maximum clarity at tiny dimensions
    const isSmall = size <= 48;
    const sourceSvg = isSmall ? markSvgBuffer : fullSvgBuffer;

    const pngBuf = await sharp(sourceSvg)
      .resize(size, size)
      .png()
      .toBuffer();

    if (size <= 256) {
      appPngBuffers.push(pngBuf);
    }

    if (size === 512) {
      // Primary 512px icon.png for macOS/Linux and Electron window
      fs.writeFileSync(iconPngPath, pngBuf);
    }

    // Document-style mark for .pdf file associations (all sizes up to 256)
    const fileMarkBuf = await sharp(markSvgBuffer)
      .resize(size, size)
      .png()
      .toBuffer();

    if (size <= 256) {
      filePngBuffers.push(fileMarkBuf);
    }
  }

  // Generate multi-resolution icon.ico for Windows application
  const appIcoBuffer = await pngToIco(appPngBuffers);
  fs.writeFileSync(iconIcoPath, appIcoBuffer);

  // Generate multi-resolution file-icon.ico for associated .pdf files
  const fileIcoBuffer = await pngToIco(filePngBuffers);
  fs.writeFileSync(fileIconIcoPath, fileIcoBuffer);

  console.log(`[make-icons] Successfully generated:`);
  console.log(`  - ${iconPngPath} (512x512)`);
  console.log(`  - ${iconIcoPath} (16, 24, 32, 48, 64, 128, 256 px)`);
  console.log(`  - ${fileIconIcoPath} (Document icon: 16, 24, 32, 48, 64, 128, 256 px)`);
}

makeIcons().catch((err) => {
  console.error('[make-icons] Error creating icons:', err);
  process.exit(1);
});
