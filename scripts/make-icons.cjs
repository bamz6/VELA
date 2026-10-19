const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function makeIcons() {
  const rootDir = path.resolve(__dirname, '..');
  const svgPath = path.join(rootDir, 'public', 'logo.svg');
  const buildDir = path.join(rootDir, 'build');
  const pngPath = path.join(buildDir, 'icon.png');

  if (!fs.existsSync(buildDir)) {
    fs.mkdirSync(buildDir, { recursive: true });
  }

  const svgBuffer = fs.readFileSync(svgPath);

  // Render 1024x1024 with transparent background
  await sharp(svgBuffer)
    .resize(1024, 1024)
    .png()
    .toFile(pngPath);

  console.log(`[make-icons] Created ${pngPath} (1024x1024 PNG with transparent background).`);
}

makeIcons().catch((err) => {
  console.error('[make-icons] Error creating icon:', err);
  process.exit(1);
});
