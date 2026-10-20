const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function computeSha256(filePath) {
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function makeReleaseInfo() {
  const rootDir = path.resolve(__dirname, '..');
  const releaseDir = path.join(rootDir, 'release');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));
  const version = pkg.version || '1.0.0';

  if (!fs.existsSync(releaseDir)) {
    console.warn(`[make-release-info] Directory ${releaseDir} does not exist yet. Skipping.`);
    return;
  }

  const installerName = `VELA-Setup-${version}.exe`;
  const portableName = `VELA-Portable-${version}.exe`;
  const installerPath = path.join(releaseDir, installerName);
  const portablePath = path.join(releaseDir, portableName);

  const checksumLines = [];
  let installerInfo = null;
  let portableInfo = null;

  if (fs.existsSync(installerPath)) {
    const hash = computeSha256(installerPath);
    const stat = fs.statSync(installerPath);
    checksumLines.push(`${hash}  ${installerName}`);
    installerInfo = {
      file: installerName,
      size: formatBytes(stat.size),
      sizeBytes: stat.size,
      sha256: hash,
    };

    // Create plain copy VELA-Setup.exe (version-agnostic direct download)
    const plainCopyPath = path.join(releaseDir, 'VELA-Setup.exe');
    fs.copyFileSync(installerPath, plainCopyPath);
    console.log(`[make-release-info] Created direct download copy: ${plainCopyPath}`);
  } else {
    console.warn(`[make-release-info] ${installerName} not found in release folder.`);
  }

  if (fs.existsSync(portablePath)) {
    const hash = computeSha256(portablePath);
    const stat = fs.statSync(portablePath);
    checksumLines.push(`${hash}  ${portableName}`);
    portableInfo = {
      file: portableName,
      size: formatBytes(stat.size),
      sizeBytes: stat.size,
      sha256: hash,
    };
  } else {
    console.warn(`[make-release-info] ${portableName} not found in release folder.`);
  }

  // 1. Write SHA256SUMS.txt
  if (checksumLines.length > 0) {
    const shaPath = path.join(releaseDir, 'SHA256SUMS.txt');
    fs.writeFileSync(shaPath, checksumLines.join('\n') + '\n', 'utf-8');
    console.log(`[make-release-info] Generated ${shaPath}`);
  }

  // 2. Write latest.json
  const latestJsonPath = path.join(releaseDir, 'latest.json');
  const metadata = {
    version,
    date: new Date().toISOString(),
    installer: installerInfo,
    portable: portableInfo,
  };
  fs.writeFileSync(latestJsonPath, JSON.stringify(metadata, null, 2), 'utf-8');
  console.log(`[make-release-info] Generated ${latestJsonPath}`);
}

makeReleaseInfo();
