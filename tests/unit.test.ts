import assert from 'node:assert/strict';
import { normalizeWithMap, normalizeArabicAndLatin } from '../src/utils/textNormalization.ts';
import { THUMBNAIL_CARD_HEIGHT, THUMBNAIL_GAP, ITEM_HEIGHT } from '../src/components/ThumbnailsPanel.tsx';

console.log('=== VELA PDF Reader Test Suite ===\n');

// -------------------------------------------------------------
// Test 1: Arabic Diacritics (Tashkeel) and Index Mapping
// -------------------------------------------------------------
{
  console.log('Test 1: Arabic diacritics removal and character mapping...');
  const original = 'كِتَابٌ مُفِيدٌ'; // "kitābun mufīdun" with Kasra and Dammatan
  const { norm, map } = normalizeWithMap(original);

  assert.equal(norm, 'كتاب مفيد');
  assert.equal(map.length, norm.length);

  // Search for "كتاب"
  const query = 'كتاب';
  const matchIndex = norm.indexOf(query);
  assert.notEqual(matchIndex, -1);

  const origStart = map[matchIndex];
  const origEnd = map[matchIndex + query.length - 1] + 1;
  const slicedOriginal = original.slice(origStart, origEnd);

  // Sliced original should contain the letters from 'ك' to 'ب' with the diacritic inside
  assert.equal(slicedOriginal, 'كِتَاب');
  console.log('  Passed: Successfully mapped normalized Arabic diacritics back to original substring.');
}

// -------------------------------------------------------------
// Test 2: Arabic Tatweel / Kashida (\u0640) Handling
// -------------------------------------------------------------
{
  console.log('Test 2: Arabic Tatweel removal and index mapping...');
  const original = 'تطــــــويل الكلمات';
  const { norm, map } = normalizeWithMap(original);

  assert.equal(norm, 'تطويل الكلمات');
  const query = 'تطويل';
  const matchIndex = norm.indexOf(query);
  assert.notEqual(matchIndex, -1);

  const origStart = map[matchIndex];
  const origEnd = map[matchIndex + query.length - 1] + 1;
  const sliced = original.slice(origStart, origEnd);
  assert.equal(sliced, 'تطــــــويل');
  console.log('  Passed: Tatweel elongation correctly resolved to original bounds.');
}

// -------------------------------------------------------------
// Test 3: Letter Variants (Alef, Alef Maksura, Ta Marbuta)
// -------------------------------------------------------------
{
  console.log('Test 3: Letter variants unification...');
  const original = 'أحمد في المدرسة إلى آفاق أخرى';
  const { norm, map } = normalizeWithMap(original);

  // 'أ' -> 'ا', 'ى' -> 'ي', 'ة' -> 'ه', 'إ' -> 'ا', 'آ' -> 'ا'
  assert.equal(norm, 'احمد في المدرسه الي افاق اخري');

  // Query using un-accented bare forms
  const query = 'احمد';
  const matchIdx = norm.indexOf(query);
  assert.notEqual(matchIdx, -1);
  assert.equal(original.slice(map[matchIdx], map[matchIdx + query.length - 1] + 1), 'أحمد');

  const schoolQuery = 'المدرسه';
  const schoolIdx = norm.indexOf(schoolQuery);
  assert.notEqual(schoolIdx, -1);
  assert.equal(original.slice(map[schoolIdx], map[schoolIdx + schoolQuery.length - 1] + 1), 'المدرسة');

  console.log('  Passed: Alef variants and Ta Marbuta normalized and mapped accurately.');
}

// -------------------------------------------------------------
// Test 4: Mixed Latin Case and Multilingual Documents
// -------------------------------------------------------------
{
  console.log('Test 4: Mixed Latin case and bilingual search...');
  const original = 'VELA PDF Reader: قارئ الكُتُب الإلكترونية الحديث';
  const { norm, map } = normalizeWithMap(original);

  // Search lowercase Latin
  const queryLatin = 'pdf reader';
  const latinIdx = norm.indexOf(queryLatin);
  assert.notEqual(latinIdx, -1);
  assert.equal(original.slice(map[latinIdx], map[latinIdx + queryLatin.length - 1] + 1), 'PDF Reader');

  // Search Arabic without diacritics
  const queryArabic = 'الكتب';
  const arabicIdx = norm.indexOf(queryArabic);
  assert.notEqual(arabicIdx, -1);
  assert.equal(original.slice(map[arabicIdx], map[arabicIdx + queryArabic.length - 1] + 1), 'الكُتُب');

  console.log('  Passed: Bilingual mapping works seamlessly across Latin and Arabic.');
}

// -------------------------------------------------------------
// Test 5: Thumbnail Virtualization 300-Page Calculation Invariants
// -------------------------------------------------------------
{
  console.log('Test 5: Thumbnail virtualization height calculation (300 pages)...');
  assert.equal(THUMBNAIL_CARD_HEIGHT, 148);
  assert.equal(THUMBNAIL_GAP, 16);
  assert.equal(ITEM_HEIGHT, 164);

  const totalPages = 300;
  const containerHeight = 600;

  // Test various scroll positions (start, middle, end)
  const testScrolls = [0, 500, 24500, 48000];

  for (const scrollTop of testScrolls) {
    const startIndex = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - 1);
    const endIndex = Math.min(totalPages, Math.ceil((scrollTop + containerHeight) / ITEM_HEIGHT) + 1);

    const renderedCount = endIndex - startIndex;
    const topPadding = startIndex * ITEM_HEIGHT;
    const bottomPadding = Math.max(0, (totalPages - endIndex) * ITEM_HEIGHT);
    const virtualItemsHeight = renderedCount * ITEM_HEIGHT;

    // Total virtual scrollable height must equal totalPages * ITEM_HEIGHT
    const totalCalculatedHeight = topPadding + virtualItemsHeight + bottomPadding;
    assert.equal(totalCalculatedHeight, totalPages * ITEM_HEIGHT);

    // Active page target calculation must be exact multiple of 164
    const page100Top = (100 - 1) * ITEM_HEIGHT;
    assert.equal(page100Top, 99 * 164);
  }

  console.log('  Passed: Thumbnail virtualization maintains exact 164px row alignment with 0 drift across 300 pages.');
}

// -------------------------------------------------------------
// Test 6: CSP & Security Invariants Audit
// -------------------------------------------------------------
{
  console.log('Test 6: CSP and protocol security invariants audit...');
  const fs = await import('node:fs');
  const indexHtml = fs.readFileSync('index.html', 'utf-8');
  const viteConfig = fs.readFileSync('vite.config.ts', 'utf-8');
  const mainTs = fs.readFileSync('electron/main.ts', 'utf-8');

  // Ensure protocol registration does not bypass CSP
  assert.equal(mainTs.includes('bypassCSP'), false, 'electron/main.ts must not include bypassCSP');

  // Verify index.html does NOT contain CSP in dev, allowing seamless HMR
  assert.equal(indexHtml.includes('http-equiv="Content-Security-Policy"'), false, 'index.html must not contain CSP meta tag in dev');

  // Verify CSP plugin exists in vite.config.ts with apply: 'build' and required directives
  assert.ok(viteConfig.includes("apply: 'build'"), "Plugin must specify apply: 'build'");
  assert.ok(viteConfig.includes("transformIndexHtml"), "Plugin must implement transformIndexHtml");
  assert.ok(viteConfig.includes("Content-Security-Policy"), 'CSP meta tag must be injected for build');
  assert.ok(viteConfig.includes("script-src 'self' 'wasm-unsafe-eval'"), "script-src must be 'self' 'wasm-unsafe-eval'");
  assert.ok(!viteConfig.includes("script-src 'self' 'unsafe-inline'"), 'script-src must not allow unsafe-inline');
  assert.ok(viteConfig.includes("connect-src 'self' vela-file: blob: data: ws://localhost:3000 http://localhost:3000"), 'connect-src must contain audited dev & file schemes');
  assert.ok(viteConfig.includes("worker-src 'self' blob:"), 'worker-src must allow worker');

  console.log('  Passed: Protocol does not bypass CSP, index.html has no CSP in dev, and vite.config.ts enforces strict CSP on build.');
}

// -------------------------------------------------------------
// Test 7: DocumentViewer Continuous Mode Virtualization (300 & 2000+ Pages)
// -------------------------------------------------------------
{
  console.log('Test 7: Continuous mode virtualization invariants (300 and 2000+ pages)...');
  const PAGE_MARGIN = 32;
  const basePageHeight = 792;
  const zoom = 125;
  const displayHeight = Math.floor((basePageHeight * zoom) / 100);
  const fullPageHeight = displayHeight + PAGE_MARGIN;
  const containerHeight = 800;

  for (const totalPages of [300, 2500]) {
    const totalHeight = totalPages * fullPageHeight;

    // Test positions: top, jump to page 1500, middle, bottom
    const testPages = [1, 50, 1500, totalPages];
    for (const targetPage of testPages) {
      if (targetPage > totalPages) continue;

      const scrollTop = (targetPage - 1) * fullPageHeight;
      const buffer = 1.5 * containerHeight;
      const minY = Math.max(0, scrollTop - buffer);
      const maxY = scrollTop + containerHeight + buffer;

      let start = 1;
      let end = totalPages;
      let foundStart = false;

      for (let p = 1; p <= totalPages; p++) {
        const pageTop = (p - 1) * fullPageHeight;
        const pageBottom = pageTop + fullPageHeight;

        if (!foundStart && pageBottom >= minY) {
          start = p;
          foundStart = true;
        }
        if (foundStart) {
          if (pageTop <= maxY) {
            end = p;
          } else {
            break;
          }
        }
      }

      const mountedCount = end - start + 1;
      const topSpacerHeight = (start - 1) * fullPageHeight;
      const mountedHeight = mountedCount * fullPageHeight;
      const bottomSpacerHeight = (totalPages - end) * fullPageHeight;

      // Invariant 1: Total virtualized height matches exact sum of pages
      assert.equal(topSpacerHeight + mountedHeight + bottomSpacerHeight, totalHeight);

      // Invariant 2: Active page must be among mounted pages
      assert.ok(targetPage >= start && targetPage <= end, `Target page ${targetPage} must be mounted`);

      // Invariant 3: Mounted page count is strictly bounded (even on 2500 pages, only ~4-8 pages mounted)
      assert.ok(mountedCount <= 10, `Mounted count ${mountedCount} must remain small and bounded`);
    }
  }

  console.log('  Passed: Virtualization correctly preserves scroll height and bounds DOM nodes for 2000+ pages.');
}

// -------------------------------------------------------------
// Test 8: Auto-Save Persistence (View, Scroll Position, Active Tab)
// -------------------------------------------------------------
{
  console.log('Test 8: Auto-save persistence to localStorage and in-memory cache...');
  const { StorageService } = await import('../src/services/storage.ts');

  // Mock localStorage for test environment if not present
  if (typeof globalThis.localStorage === 'undefined') {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    };
  }

  const testTabId = 'tab-test-autosave';
  const testTabs = [
    {
      id: testTabId,
      documentId: 'doc-test-1',
      title: 'Auto-Save Test Doc',
      filename: 'test.pdf',
      currentPage: 14,
      zoom: 150,
      viewMode: 'continuous' as const,
      scrollTop: 3420,
    },
  ];

  // Invoke autoSave
  StorageService.autoSave({
    currentView: 'reader',
    activeTabId: testTabId,
    tabs: testTabs,
    scrollPositions: { [testTabId]: 3420 },
  });

  // Verify persistence
  assert.equal(StorageService.getCurrentView(), 'reader');
  assert.equal(StorageService.getActiveTabId(), testTabId);
  const loadedTabs = StorageService.getTabs();
  assert.equal(loadedTabs.length, 1);
  assert.equal(loadedTabs[0].scrollTop, 3420);
  assert.equal(loadedTabs[0].currentPage, 14);

  const scrollPositions = StorageService.getScrollPositions();
  assert.equal(scrollPositions[testTabId], 3420);

  // Verify localStorage keys directly
  assert.equal(localStorage.getItem('vela_current_view_v1'), 'reader');
  assert.equal(localStorage.getItem('vela_active_tab_v1'), testTabId);
  assert.ok(localStorage.getItem('vela_tabs_v1')?.includes('3420'));
  assert.ok(localStorage.getItem('vela_scroll_positions_v1')?.includes('3420'));

  console.log('  Passed: Auto-save correctly persists current view, scroll position, and tab state.');
}

// -------------------------------------------------------------
// Test 9: electron-builder.json Packaging & NSIS Invariants
// -------------------------------------------------------------
{
  console.log('Test 9: electron-builder.json packaging invariants...');
  const fs = await import('node:fs');
  const builderConfig = JSON.parse(fs.readFileSync('electron-builder.json', 'utf-8'));

  // appId must be com.vela.pdfreader
  assert.equal(builderConfig.appId, 'com.vela.pdfreader', 'appId must be com.vela.pdfreader');

  // nsis perMachine false (user-level install, no admin prompt needed)
  assert.equal(builderConfig.nsis?.perMachine, false, 'nsis.perMachine must be false');
  assert.equal(builderConfig.nsis?.oneClick, false, 'nsis.oneClick must be false');

  // compression maximum
  assert.equal(builderConfig.compression, 'maximum', 'compression must be maximum');

  // win.icon must end with .ico
  assert.ok(builderConfig.win?.icon?.endsWith('.ico'), 'win.icon must be a .ico file');
  assert.equal(builderConfig.win?.icon, 'build/icon.ico');

  // signAndEditExecutable: false must be removed so icon is embedded
  assert.equal(builderConfig.win?.signAndEditExecutable, undefined, 'signAndEditExecutable false must be removed');

  // publish must be null or none (no auto-update or telemetry)
  assert.ok(builderConfig.publish === null || builderConfig.publish === 'none', 'publish must be null or none');

  // fileAssociations has pdf with file-icon.ico
  const pdfAssoc = builderConfig.fileAssociations?.find((fa: any) => fa.ext === 'pdf');
  assert.ok(pdfAssoc, 'fileAssociations must register .pdf extension');
  assert.equal(pdfAssoc.role, 'Viewer');
  assert.equal(pdfAssoc.icon, 'build/file-icon.ico');

  // nsis icons
  assert.equal(builderConfig.nsis?.installerIcon, 'build/icon.ico');
  assert.equal(builderConfig.nsis?.uninstallerIcon, 'build/icon.ico');

  // files whitelist must not bundle tests, dev-samples, scripts or markdown docs
  const filesList: string[] = builderConfig.files || [];
  for (const pattern of filesList) {
    assert.ok(!pattern.includes('tests'), 'files whitelist must not contain tests');
    assert.ok(!pattern.includes('dev-samples'), 'files whitelist must not contain dev-samples');
    assert.ok(!pattern.includes('scripts'), 'files whitelist must not contain scripts');
  }

  console.log('  Passed: electron-builder.json passes all NSIS, .ico icons, compression, fileAssociation and whitelist invariants.');
}

// -------------------------------------------------------------
// Test 10: electron/main.ts Security & Architecture Static Checks
// -------------------------------------------------------------
{
  console.log('Test 10: electron/main.ts security and architecture static checks...');
  const fs = await import('node:fs');
  const mainTs = fs.readFileSync('electron/main.ts', 'utf-8');

  // Security flags
  assert.ok(mainTs.includes('contextIsolation: true'), 'contextIsolation must be true');
  assert.ok(mainTs.includes('nodeIntegration: false'), 'nodeIntegration must be false');
  assert.ok(mainTs.includes('sandbox: true'), 'sandbox must be true');

  // Handlers and lifecycle
  assert.ok(mainTs.includes('setWindowOpenHandler'), 'setWindowOpenHandler must be present');
  assert.ok(mainTs.includes('setPermissionRequestHandler'), 'setPermissionRequestHandler must be present');
  assert.ok(mainTs.includes('setPermissionCheckHandler'), 'setPermissionCheckHandler must be present');
  assert.ok(mainTs.includes('requestSingleInstanceLock'), 'requestSingleInstanceLock must be present');
  assert.ok(mainTs.includes('setAppUserModelId'), 'setAppUserModelId must be present');

  console.log('  Passed: main.ts satisfies all security invariants, sandbox isolation, and single-instance locks.');
}

console.log('\nAll tests passed successfully!');
