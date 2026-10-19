# VELA PDF Reader

VELA is a fast, distraction-free native desktop PDF reader designed for scholarly reading, research, and long-form literature. Built with Electron, React, and TypeScript, VELA delivers instantaneous page loading, continuous virtualization, bilingual full-text search (with Arabic diacritics and elongation normalization), bookmarks, notes, and persistent library state—with zero network dependencies and 100% offline privacy.

---

## Features

- **Blazing Fast & Low Memory**: Continuous virtualized viewport renders only active pages in the DOM, keeping memory minimal (~50 MB RSS) even on 2,500+ page manuscripts.
- **Native Windows Desktop Experience**: NSIS per-user installer, Start Menu and desktop shortcuts, custom application icon, `.pdf` file association, Windows taskbar Jump Lists, and seamless multi-PDF queueing.
- **100% Offline & Private**: Zero telemetry, zero analytics, zero external API requests. All data stays local on your machine.
- **Advanced Bilingual Search**: Full diacritic (Tashkeel) and Tatweel/Kashida insensitive search for Arabic alongside case-insensitive Latin search.
- **Annotations & Sanctuary**: Contextual notes, highlights, bookmarks, and auto-saved scroll positions per document.

---

## Development

### Prerequisites
- Node.js (v20+ recommended)
- npm or bun

### Setup & Run in Development
```bash
# 1. Install dependencies
npm install

# 2. Start Vite and the Electron desktop window concurrently
npm run dev
# Or on Windows, double-click:
run-desktop.bat
```

---

## Building the Standalone Windows Installer

To build the native Windows installer and portable executable:

```bash
# Automated single-command build
npm run electron:build

# Or for an unpacked test build:
npm run electron:dir
```

On Windows, you can simply double-click:
```
build-windows-app.bat
```

The output executables are created in the `release/` directory:
1. `release/VELA-Setup-1.0.0.exe` — Full Windows NSIS installer (creates Start Menu & Desktop shortcuts).
2. `release/VELA-Portable-1.0.0.exe` — Standalone portable executable requiring no installation.

---

## Data Storage & Backup

- **Windows Installed Location**:
  `%APPDATA%\VELA` (e.g., `C:\Users\<YourUsername>\AppData\Roaming\VELA`)
  - `vela-data.json`: Contains your library, document reading progress, bookmarks, notes, and settings.
  - `vela-recent-docs.json`: Stores recent files list for the tray and Windows Jump List.
  - `window-state.json`: Window dimensions, position, and maximized status.
  - `logs\vela.log`: Main-process crash and error diagnostics (retained locally, max 1 MB).
- **Portable Version**:
  If run from the portable `.exe`, all application data is stored in a `VELA-data` folder created next to the executable, ensuring complete portability on USB drives.

---

## Setting VELA as the Default PDF App in Windows

1. Right-click any `.pdf` file in Windows Explorer.
2. Select **Open with** → **Choose another app**.
3. Select **VELA PDF Reader** from the list.
4. Check the box **"Always use this app to open .pdf files"** and click **OK**.
5. Alternatively, open Windows **Settings** → **Apps** → **Default apps** → search for `.pdf` and choose **VELA**.

---

## Uninstalling Without Losing Data

VELA's NSIS installer is configured with `deleteAppDataOnUninstall: false`. 
When you uninstall VELA via Windows Settings or Control Panel:
- The application binaries and shortcuts are cleanly removed.
- Your reading history, bookmarks, notes, and library in `%APPDATA%\VELA` are **never deleted**, so your notes and progress remain safe if you re-install or upgrade in the future.

---

## Code Signing & Windows SmartScreen

When distributing an unsigned installer, Windows SmartScreen may display an alert ("Windows protected your PC / Unknown Publisher"). Users can click **"More info"** → **"Run anyway"** to launch.

To sign VELA with an Authenticode or EV Certificate in the future, configure the following fields in `electron-builder.json`:

```json
/*
"win": {
  "certificateFile": "path/to/certificate.pfx",
  "certificatePassword": "YOUR_PASSWORD"
  // Or for cloud signing (e.g., Azure Trusted Signing):
  // "azureSignOptions": { ... }
}
*/
```
