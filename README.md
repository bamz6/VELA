# VELA PDF Reader

VELA is a fast, distraction-free native desktop PDF reader designed for scholarly reading, research, and long-form literature. Built with Electron, React, and TypeScript, VELA delivers instantaneous page loading, continuous virtualization, bilingual full-text search (with Arabic diacritics and elongation normalization), bookmarks, notes, and persistent library state—with zero network dependencies and 100% offline privacy.

---

## Download

- **Latest Windows Installer**: [Download VELA-Setup.exe](https://github.com/itsisleeem/VELA/releases/latest/download/VELA-Setup.exe)
- **All Release Assets**: [GitHub Releases](https://github.com/itsisleeem/VELA/releases/latest) (Includes standalone portable executable and checksums)

---

## Windows SmartScreen Notice

The installer is currently not code-signed with an expensive commercial certificate. When you launch the installer on Windows 10/11, Windows SmartScreen may show:
> **"Windows protected your PC"**

To install:
1. Click **"More info"**
2. Click **"Run anyway"**

VELA is 100% offline, contains zero telemetry or background network calls, and all code is fully open-source.

---

## Verifying the Download Integrity

To verify that your downloaded binary has not been corrupted or altered, compare its SHA-256 hash against `SHA256SUMS.txt`:

```cmd
certutil -hashfile VELA-Setup-1.0.0.exe SHA256
```

Compare the printed hash with the value recorded in `SHA256SUMS.txt` or `latest.json`.

---

## Uninstalling Without Losing Data

VELA's NSIS installer is configured with `deleteAppDataOnUninstall: false`. 
When you uninstall VELA via Windows Settings or Control Panel:
- The application binaries and shortcuts are cleanly removed.
- Your reading history, bookmarks, notes, and library in `%APPDATA%\VELA` are **never deleted**, so your notes and progress remain safe if you re-install or upgrade in the future.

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
3. `release/VELA-Setup.exe` — Direct unversioned installer copy for static website links.
4. `release/SHA256SUMS.txt` — SHA-256 verification hashes.
5. `release/latest.json` — Release metadata and file size specs.

---

## GitHub Release Automation

To publish a new release automatically using the GitHub Actions workflow (`.github/workflows/release.yml`):

```bash
git tag v1.0.0
git push origin v1.0.0
```

---

## Data Storage & Backup Locations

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

## Adding a setting

To add a new user setting to VELA safely without regressions, follow the 5-step lifecycle:

1. **Type**: Define the setting key and value type in `AppSettings` within `src/types/index.ts`.
2. **Default & Validation**: Add its default value to `DEFAULT_SETTINGS` and strict runtime type/fallback handling in `validateSettings` in `src/services/storage.ts`.
3. **Settings Control**: Add the UI control (e.g., toggle, select, buttons) in `src/components/SettingsScreen.tsx` wired to `onUpdateSettings({ [key]: value })`.
4. **Consumer**: Read and apply `settings.<key>` in the viewer, toolbar, or application components outside SettingsScreen (guarded by static scan tests).
5. **Test**: Add automated tests to `tests/unit.test.ts` verifying default behavior, corrupt data recovery, and consumer effect/layout updates.

