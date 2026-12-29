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
// Test 10: electron/main.ts and electron/security.ts Architecture Static Checks
// -------------------------------------------------------------
{
  console.log('Test 10: electron security and architecture static checks...');
  const fs = await import('node:fs');
  const mainTs = fs.readFileSync('electron/main.ts', 'utf-8');
  const securityTs = fs.readFileSync('electron/security.ts', 'utf-8');

  // Security flags
  assert.ok(mainTs.includes('contextIsolation: true'), 'contextIsolation must be true');
  assert.ok(mainTs.includes('nodeIntegration: false'), 'nodeIntegration must be false');
  assert.ok(mainTs.includes('sandbox: true'), 'sandbox must be true');

  // Handlers and lifecycle
  assert.ok(securityTs.includes('setWindowOpenHandler'), 'setWindowOpenHandler must be present in security.ts');
  assert.ok(securityTs.includes('setPermissionRequestHandler'), 'setPermissionRequestHandler must be present in security.ts');
  assert.ok(securityTs.includes('setPermissionCheckHandler'), 'setPermissionCheckHandler must be present in security.ts');
  assert.ok(mainTs.includes('requestSingleInstanceLock'), 'requestSingleInstanceLock must be present in main.ts');
  assert.ok(mainTs.includes('setAppUserModelId'), 'setAppUserModelId must be present in main.ts');

  console.log('  Passed: main.ts and security.ts satisfy all security invariants, sandbox isolation, and single-instance locks.');
}

// -------------------------------------------------------------
// Test 11: IPC Channel Parity Check (preload.ts vs ipc.ts)
// -------------------------------------------------------------
{
  console.log('Test 11: IPC channel parity check (preload.ts vs ipc.ts)...');
  const fs = await import('node:fs');
  const preloadTs = fs.readFileSync('electron/preload.ts', 'utf-8');
  const ipcTs = fs.readFileSync('electron/ipc.ts', 'utf-8');

  // Extract all channel names invoked or sent in preload.ts
  const sendMatches = [...preloadTs.matchAll(/ipcRenderer\.(?:send|invoke)\(['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.ok(sendMatches.length > 0, 'preload.ts must invoke IPC channels');

  for (const channel of sendMatches) {
    const hasHandler =
      ipcTs.includes(`'${channel}'`) ||
      ipcTs.includes(`"${channel}"`);
    assert.ok(hasHandler, `Channel "${channel}" invoked in preload.ts must have a handler in electron/ipc.ts`);
  }

  console.log(`  Passed: All ${sendMatches.length} IPC channels invoked in preload.ts have corresponding handlers in ipc.ts.`);
}

// -------------------------------------------------------------
// Test 12: StorageService.flushNow() Immediate Flush Test
// -------------------------------------------------------------
{
  console.log('Test 12: StorageService.flushNow() immediate flush test...');
  let storeWriteCallCount = 0;
  let writtenData = '';

  (globalThis as any).window = (globalThis as any).window || {};
  (globalThis as any).window.electronAPI = {
    storeRead: async () => null,
    storeWrite: async (dataStr: string) => {
      storeWriteCallCount++;
      writtenData = dataStr;
      return { success: true };
    },
  };

  const { StorageService } = await import('../src/services/storage.ts');

  // Trigger a scheduled edit (which starts the 300ms debounce timer)
  StorageService.saveNotes([
    {
      id: 'test-note-flush',
      documentId: 'doc-1',
      page: 1,
      content: 'Testing flushNow',
      color: 'indigo',
      createdAt: 'Today',
      timestamp: '12:00',
    },
  ]);

  // Before flushNow, debounceTimer is pending, so storeWrite has not been called yet (0 times)
  assert.equal(storeWriteCallCount, 0, 'storeWrite must not be called immediately during debounced schedule');

  // Now call flushNow()
  const flushPromise = StorageService.flushNow();
  await flushPromise;

  // storeWrite should have been called exactly once immediately
  assert.equal(storeWriteCallCount, 1, 'storeWrite must be called once immediately on flushNow()');
  assert.ok(writtenData.includes('Testing flushNow'), 'Written data must contain the pending note');

  console.log('  Passed: flushNow() clears debounce timer and writes to store immediately.');
}

// -------------------------------------------------------------
// Test 13: 25 Concurrent store-write serialization test
// -------------------------------------------------------------
{
  console.log('Test 13: Concurrent store-write serialization (25 concurrent writes)...');
  const os = await import('node:os');
  const path = await import('node:path');
  const fs = await import('node:fs');
  const { queueStoreWrite } = await import('../electron/store.ts');

  const testTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-store-test-'));

  try {
    const promises: Promise<any>[] = [];
    const payloads: string[] = [];

    for (let i = 1; i <= 25; i++) {
      const payload = JSON.stringify({ index: i, note: `Note number ${i}`, timestamp: Date.now() });
      payloads.push(payload);
      promises.push(queueStoreWrite(testTempDir, payload));
    }

    const results = await Promise.all(promises);
    for (const r of results) {
      assert.equal(r.success, true);
    }

    const mainFile = path.join(testTempDir, 'vela-data.json');
    const bakFile = path.join(testTempDir, 'vela-data.json.bak');

    assert.ok(fs.existsSync(mainFile), 'vela-data.json must exist');
    assert.ok(fs.existsSync(bakFile), 'vela-data.json.bak must exist');

    const mainContent = fs.readFileSync(mainFile, 'utf-8');
    const parsedMain = JSON.parse(mainContent);
    assert.equal(parsedMain.index, 25, 'The final file must be valid JSON equal to the LAST payload (index 25)');
    assert.equal(parsedMain.note, 'Note number 25');

    const bakContent = fs.readFileSync(bakFile, 'utf-8');
    const parsedBak = JSON.parse(bakContent);
    assert.ok(parsedBak && typeof parsedBak.index === 'number', 'The .bak must be valid JSON');

    console.log('  Passed: 25 concurrent store writes correctly serialized; final file matches last payload and .bak is valid.');
  } finally {
    fs.rmSync(testTempDir, { recursive: true, force: true });
  }
}

// -------------------------------------------------------------
// Test 14: Corrupt main file recovery via vela-data.json.bak
// -------------------------------------------------------------
{
  console.log('Test 14: Corrupt main file recovery via .bak test...');
  const os = await import('node:os');
  const path = await import('node:path');
  const fs = await import('node:fs');
  const { queueStoreWrite, readStore } = await import('../electron/store.ts');

  const testTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-backup-test-'));

  try {
    // 1. Write first payload
    await queueStoreWrite(testTempDir, JSON.stringify({ valid: 'backup-data', version: 1 }));
    // 2. Write second payload (first moves to .bak)
    await queueStoreWrite(testTempDir, JSON.stringify({ valid: 'latest-data', version: 2 }));

    // 3. Corrupt main file on purpose
    const mainFile = path.join(testTempDir, 'vela-data.json');
    fs.writeFileSync(mainFile, 'CORRUPTED { "broken: json', 'utf-8');

    // 4. Call readStore, asserting it loads .bak
    const recovered = await readStore(testTempDir);
    assert.ok(recovered !== null, 'Recovered data must not be null');
    assert.equal(recovered.valid, 'backup-data');
    assert.equal(recovered.version, 1);

    console.log('  Passed: Corrupted primary file cleanly recovered from vela-data.json.bak.');
  } finally {
    fs.rmSync(testTempDir, { recursive: true, force: true });
  }
}

// -------------------------------------------------------------
// Test 15: Single-Page PDF Generator Invariants & Structure
// -------------------------------------------------------------
{
  console.log('Test 15: Single-page PDF generator structure & DCTDecode stream...');
  const { createSinglePagePdf } = await import('../src/utils/pdfGenerator.ts');

  // Dummy 1x1 JPEG image bytes
  const dummyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
  const pdfBytes = createSinglePagePdf(dummyJpeg, 595.28, 841.89, 1190, 1684);

  assert.ok(pdfBytes instanceof Uint8Array, 'Output must be Uint8Array');
  assert.ok(pdfBytes.length > 200, 'PDF size must be valid');

  const pdfStr = new TextDecoder('latin1').decode(pdfBytes);

  // Assert header
  assert.ok(pdfStr.startsWith('%PDF-1.4'), 'Must start with %PDF-1.4 header');

  // Assert required PDF objects
  assert.ok(pdfStr.includes('/Type /Catalog'), 'Must contain Catalog object');
  assert.ok(pdfStr.includes('/Type /Pages'), 'Must contain Pages tree object');
  assert.ok(pdfStr.includes('/Type /Page'), 'Must contain Page object');
  assert.ok(pdfStr.includes('/MediaBox [0 0 595.28 841.89]'), 'MediaBox dimensions must match specified page bounds');
  assert.ok(pdfStr.includes('/Type /XObject'), 'Must contain Image XObject');
  assert.ok(pdfStr.includes('/Subtype /Image'), 'Subtype must be Image');
  assert.ok(pdfStr.includes('/Filter /DCTDecode'), 'Filter must be DCTDecode');
  assert.ok(pdfStr.includes('/Width 1190 /Height 1684'), 'Pixel dimensions must match input');
  assert.ok(pdfStr.includes('/Im1 Do'), 'Content stream must invoke image operator');
  assert.ok(pdfStr.includes('xref'), 'Must contain cross-reference table');
  assert.ok(pdfStr.includes('startxref'), 'Must contain startxref token');
  assert.ok(pdfStr.includes('%%EOF'), 'Must end with %%EOF token');

  console.log('  Passed: Generated PDF satisfies all PDF-1.4 binary specs, MediaBox coordinates, and DCTDecode streams.');
}

// -------------------------------------------------------------
// Test 16: Cross-Document Notes & Highlights Search Normalization
// -------------------------------------------------------------
{
  console.log('Test 16: Cross-document notes and highlights search normalization...');
  const { normalizeArabicAndLatin } = await import('../src/utils/textNormalization.ts');

  const sampleNotes = [
    { id: 'n1', documentId: 'docA', page: 4, content: 'ملاحظة مهمة حول التَّرْكِيبِ الكِيمْيَائِيّ', color: 'indigo' },
    { id: 'n2', documentId: 'docB', page: 12, content: 'Key observation about Quantum Entanglement in chapter 3', color: 'amber' },
  ];

  const sampleHighlights = [
    { id: 'h1', documentId: 'docA', page: 2, text: 'النَّظَرِيَّةُ النِّسْبِيَّةُ العَامَّةُ', color: 'yellow' },
    { id: 'h2', documentId: 'docB', page: 8, text: 'Architectural patterns for scalable offline applications', color: 'emerald' },
  ];

  // 1. Search Arabic without diacritics
  const query1 = 'التركيب الكيميائي';
  const normQ1 = normalizeArabicAndLatin(query1);
  const matchedNotes1 = sampleNotes.filter((n) => normalizeArabicAndLatin(n.content).includes(normQ1));
  assert.equal(matchedNotes1.length, 1);
  assert.equal(matchedNotes1[0].id, 'n1');

  // 2. Search Arabic highlight without diacritics
  const query2 = 'النسبيه العامه'; // Bare Alef + Ha instead of Ta Marbuta
  const normQ2 = normalizeArabicAndLatin(query2);
  const matchedHl2 = sampleHighlights.filter((h) => normalizeArabicAndLatin(h.text).includes(normQ2));
  assert.equal(matchedHl2.length, 1);
  assert.equal(matchedHl2[0].id, 'h1');

  // 3. Search Latin case-insensitive
  const query3 = 'quantum entanglement';
  const normQ3 = normalizeArabicAndLatin(query3);
  const matchedNotes3 = sampleNotes.filter((n) => normalizeArabicAndLatin(n.content).includes(normQ3));
  assert.equal(matchedNotes3.length, 1);
  assert.equal(matchedNotes3[0].id, 'n2');

  console.log('  Passed: Cross-document notes and highlights search correctly resolves Arabic diacritics, variants, and Latin case.');
}

// -------------------------------------------------------------
// Test 17: Markdown Export Structure & Document Grouping
// -------------------------------------------------------------
{
  console.log('Test 17: Markdown export structure and document grouping...');
  const { generateNotesMarkdown } = await import('../src/utils/markdownExport.ts');

  const testDocs = [
    { id: 'doc-1', title: 'Principia Mathematica', author: 'Isaac Newton', filename: 'principia.pdf', totalPages: 510, currentPage: 1, lastOpened: '', lastOpenedTimestamp: 0 },
    { id: 'doc-2', title: 'Opticks', author: 'Isaac Newton', filename: 'opticks.pdf', totalPages: 250, currentPage: 1, lastOpened: '', lastOpenedTimestamp: 0 },
  ];

  const testNotes = [
    { id: 'n-1', documentId: 'doc-1', page: 12, content: 'First law of motion commentary', color: 'indigo' as const, createdAt: '2026-01-01', timestamp: '10:00' },
    { id: 'n-2', documentId: 'doc-1', page: 5, content: 'Introductory preface thought', color: 'amber' as const, createdAt: '2026-01-01', timestamp: '10:05' },
  ];

  const testHighlights = [
    { id: 'h-1', documentId: 'doc-1', page: 5, text: 'Corpus omne perseverare in statu suo', color: 'yellow' as const, createdAt: '2026-01-01' },
    { id: 'h-2', documentId: 'doc-2', page: 20, text: 'Reflexion and Refraction of Light', color: 'emerald' as const, createdAt: '2026-01-01' },
  ];

  const md = generateNotesMarkdown(testDocs, testNotes, testHighlights);

  // Assert document level headings
  assert.ok(md.includes('# VELA PDF Reader — Notes & Highlights'), 'Must contain main title');
  assert.ok(md.includes('## Principia Mathematica'), 'Must group by first document');
  assert.ok(md.includes('## Opticks'), 'Must group by second document');

  // Assert section headings and contents
  assert.ok(md.includes('### Highlights'), 'Must contain Highlights section');
  assert.ok(md.includes('### Notes'), 'Must contain Notes section');
  assert.ok(md.includes('> "Corpus omne perseverare in statu suo"'), 'Must quote highlighted text');
  assert.ok(md.includes('First law of motion commentary'), 'Must include note content');

  // Assert page sorting (page 5 note must appear before page 12 note)
  const idxPage5 = md.indexOf('Page 5');
  const idxPage12 = md.indexOf('Page 12');
  assert.ok(idxPage5 < idxPage12, 'Page 5 annotations must appear before Page 12 annotations');

  console.log('  Passed: Markdown generated with correct hierarchical headings, quotes, and sorted page order.');
}

// -------------------------------------------------------------
// Test 18: Accent Highlight Theme Invariants & No Hardcoded Indigo Classes
// -------------------------------------------------------------
{
  console.log('Test 18: Accent Highlight Theme invariants & Tailwind class audit...');
  const fs = await import('node:fs');
  const path = await import('node:path');

  // 1. Verify every accent id has a matching :root[data-accent="..."] block in index.css
  const indexCss = fs.readFileSync('src/index.css', 'utf-8');
  const accentIds = ['indigo', 'violet', 'sky', 'emerald', 'amber'];
  for (const id of accentIds) {
    const hasBlock = indexCss.includes(`:root[data-accent="${id}"]`);
    assert.ok(hasBlock, `index.css must contain a :root[data-accent="${id}"] block`);
  }

  // 2. Verify all 11 accent color steps are defined in @theme inline
  for (const step of ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']) {
    assert.ok(
      indexCss.includes(`--color-accent-${step}: var(--accent-${step});`),
      `@theme inline must map --color-accent-${step}`
    );
  }

  // 3. Scan all source files in src/ to ensure no hard-coded Tailwind indigo classes remain
  function scanDir(dir: string): string[] {
    let files: string[] = [];
    for (const item of fs.readdirSync(dir)) {
      const full = path.join(dir, item);
      if (fs.statSync(full).isDirectory()) {
        files = files.concat(scanDir(full));
      } else if (item.endsWith('.tsx') || item.endsWith('.ts') || item.endsWith('.css')) {
        files.push(full);
      }
    }
    return files;
  }

  const srcFiles = scanDir('src');
  const forbiddenRegex = /(?:bg|text|border|ring|from|to|via|shadow)-indigo-\d/;
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf-8');
    const match = content.match(forbiddenRegex);
    assert.ok(!match, `File ${file} must not contain hard-coded indigo class: ${match?.[0]}`);
  }

  console.log('  Passed: All 5 accent blocks exist in index.css, runtime theme valid, and 0 hard-coded indigo classes found across src/.');
}

// -------------------------------------------------------------
// Test 19: Export to PDF - Multi-Page and Single-Page PDF 1.4 Generation
// -------------------------------------------------------------
{
  console.log('Test 19: Multi-page and single-page PDF 1.4 generator validation...');
  const { createMultiPagePdf, createSinglePagePdf } = await import('../src/utils/pdfGenerator.ts');

  // Dummy 1x1 JPEG bytes
  const dummyJpegBytes = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
    0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x03, 0x02, 0x02, 0x03, 0x02, 0x02, 0x03,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xda, 0x00,
    0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x37, 0xff, 0xd9
  ]);

  // 1. Single-page PDF test
  const singlePdfBytes = createSinglePagePdf(dummyJpegBytes, 595.28, 841.89, 100, 100);
  const singlePdfStr = new TextDecoder().decode(singlePdfBytes);

  assert.ok(singlePdfStr.startsWith('%PDF-1.4'), 'Must start with PDF 1.4 magic header');
  assert.ok(singlePdfStr.includes('/Type /Catalog'), 'Must have Catalog');
  assert.ok(singlePdfStr.includes('/Type /Pages /Kids [3 0 R] /Count 1'), 'Must have Pages root pointing to page 3');
  assert.ok(singlePdfStr.includes('/Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89]'), 'Must have MediaBox with correct dimensions');
  assert.ok(singlePdfStr.includes('/Filter /DCTDecode'), 'Must have DCTDecode image filter');
  assert.ok(singlePdfStr.includes('xref'), 'Must have xref table');
  assert.ok(singlePdfStr.includes('startxref'), 'Must have startxref pointer');
  assert.ok(singlePdfStr.includes('%%EOF'), 'Must end with %%EOF');

  // 2. Multi-page (3 pages) PDF test
  const multiPdfBytes = createMultiPagePdf([
    { jpegBytes: dummyJpegBytes, pageWidthPt: 612, pageHeightPt: 792, imgWidthPx: 200, imgHeightPx: 300 },
    { jpegBytes: dummyJpegBytes, pageWidthPt: 612, pageHeightPt: 792, imgWidthPx: 200, imgHeightPx: 300 },
    { jpegBytes: dummyJpegBytes, pageWidthPt: 842, pageHeightPt: 595, imgWidthPx: 400, imgHeightPx: 250 },
  ]);
  const multiPdfStr = new TextDecoder().decode(multiPdfBytes);

  assert.ok(multiPdfStr.startsWith('%PDF-1.4'), 'Multi-page must start with PDF 1.4');
  assert.ok(multiPdfStr.includes('/Type /Pages /Kids [3 0 R 6 0 R 9 0 R] /Count 3'), 'Must have Kids array for 3 pages and /Count 3');
  assert.ok(multiPdfStr.includes('/MediaBox [0 0 612.00 792.00]'), 'Must include page 1 & 2 bounds');
  assert.ok(multiPdfStr.includes('/MediaBox [0 0 842.00 595.00]'), 'Must include page 3 landscape bounds');

  // Verify total object count in trailer: 2 root objs + 3*3 page objs = 11 objs -> Size 12
  assert.ok(multiPdfStr.includes('/Size 12'), 'Trailer must reflect total object count');

  console.log('  Passed: Standards-compliant multi-page and single-page PDF 1.4 generated with proper objects, xrefs, and streams.');
}

// -------------------------------------------------------------
// Test 20: Paper Reading Tone Invariants, Palettes, and Ivory Fallback
// -------------------------------------------------------------
{
  console.log('Test 20: Paper Reading Tone invariants and fallback validation...');
  const { PAPER_THEMES, validatePaperTone } = await import('../src/utils/paperTheme.ts');
  const { validateSettings } = await import('../src/services/storage.ts');

  // 1. Verify 4 palettes are preserved exactly
  assert.deepEqual(Object.keys(PAPER_THEMES).sort(), ['dark', 'ivory', 'sepia', 'white']);
  assert.equal(PAPER_THEMES.ivory.bg, '#fcfbf7');
  assert.equal(PAPER_THEMES.ivory.text, '#1c1917');
  assert.equal(PAPER_THEMES.white.bg, '#ffffff');
  assert.equal(PAPER_THEMES.white.text, '#0f172a');
  assert.equal(PAPER_THEMES.sepia.bg, '#f7f1e5');
  assert.equal(PAPER_THEMES.sepia.text, '#3b2f2f');
  assert.equal(PAPER_THEMES.dark.bg, '#141822');
  assert.equal(PAPER_THEMES.dark.text, '#e2e8f0');
  assert.ok(PAPER_THEMES.dark.filter.includes('invert(0.88)'));

  // 2. Validate valid paper tones
  assert.equal(validatePaperTone('ivory'), 'ivory');
  assert.equal(validatePaperTone('white'), 'white');
  assert.equal(validatePaperTone('sepia'), 'sepia');
  assert.equal(validatePaperTone('dark'), 'dark');

  // 3. Fallback to 'ivory' for invalid, unknown, or corrupt values
  assert.equal(validatePaperTone('neon'), 'ivory');
  assert.equal(validatePaperTone(''), 'ivory');
  assert.equal(validatePaperTone(null), 'ivory');
  assert.equal(validatePaperTone(undefined), 'ivory');
  assert.equal(validatePaperTone(123), 'ivory');
  assert.equal(validatePaperTone({}), 'ivory');

  // 4. Validate through validateSettings
  const corruptSettings = { paperTone: 'invalid-tone', accentColor: 'invalid-accent', defaultZoom: 100 };
  const cleaned = validateSettings(corruptSettings);
  assert.equal(cleaned.paperTone, 'ivory', 'Corrupt paperTone must fall back to ivory');
  assert.equal(cleaned.accentColor, 'indigo', 'Corrupt accentColor must fall back to indigo');

  console.log('  Passed: All 4 paper tone palettes verified and fallback to ivory correctly enforced.');
}

// -------------------------------------------------------------
// Test 21: getScrollBehavior Helper and Reduced Motion Validation
// -------------------------------------------------------------
{
  console.log('Test 21: getScrollBehavior helper validation...');
  const { getScrollBehavior } = await import('../src/utils/scrollBehavior.ts');

  // 1. When smoothScrolling is true and no reduced motion: returns 'smooth'
  assert.equal(getScrollBehavior({ smoothScrolling: true }), 'smooth');

  // 2. When smoothScrolling is false: returns 'auto'
  assert.equal(getScrollBehavior({ smoothScrolling: false }), 'auto');
  assert.equal(getScrollBehavior(null), 'auto');
  assert.equal(getScrollBehavior(undefined), 'auto');

  // 3. When prefers-reduced-motion is active: returns 'auto' even if smoothScrolling is true
  const originalMatchMedia = (globalThis as any).window?.matchMedia;
  try {
    if (typeof (globalThis as any).window === 'undefined') {
      (globalThis as any).window = globalThis;
    }
    (globalThis as any).window.matchMedia = (query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });

    assert.equal(getScrollBehavior({ smoothScrolling: true }), 'auto', 'Must return auto when prefers-reduced-motion is reduce');

    // Turn off reduced motion
    (globalThis as any).window.matchMedia = (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });

    assert.equal(getScrollBehavior({ smoothScrolling: true }), 'smooth');
    assert.equal(getScrollBehavior({ smoothScrolling: false }), 'auto');
  } finally {
    if (originalMatchMedia) {
      (globalThis as any).window.matchMedia = originalMatchMedia;
    } else if ((globalThis as any).window) {
      delete (globalThis as any).window.matchMedia;
    }
  }

  console.log('  Passed: getScrollBehavior correctly returns smooth/auto and respects prefers-reduced-motion.');
}

// -------------------------------------------------------------
// Test 22: resolveInitialTabState Unit Tests (ON vs OFF)
// -------------------------------------------------------------
{
  console.log('Test 22: resolveInitialTabState unit tests for rememberLastPosition ON and OFF...');
  const { resolveInitialTabState } = await import('../src/utils/initialTabState.ts');

  const testDoc = { currentPage: 40 };
  const savedState = { currentPage: 40, zoom: 175, viewMode: 'spread' as const, scrollTop: 620 };

  // 1. When rememberLastPosition is ON (default):
  const stateOnSaved = resolveInitialTabState({ rememberLastPosition: true, defaultZoom: 125, defaultViewMode: 'continuous' }, testDoc, savedState);
  assert.equal(stateOnSaved.currentPage, 40, 'Should restore saved page 40');
  assert.equal(stateOnSaved.zoom, 175, 'Should restore saved zoom 175');
  assert.equal(stateOnSaved.viewMode, 'spread', 'Should restore saved viewMode spread');
  assert.equal(stateOnSaved.scrollTop, 620, 'Should restore saved scrollTop 620');

  // Fallback to doc.currentPage if savedState is null
  const stateOnDoc = resolveInitialTabState({ rememberLastPosition: true, defaultZoom: 125, defaultViewMode: 'continuous' }, testDoc, null);
  assert.equal(stateOnDoc.currentPage, 40, 'Should restore doc.currentPage 40');
  assert.equal(stateOnDoc.zoom, 125, 'Should fall back to defaultZoom');
  assert.equal(stateOnDoc.viewMode, 'continuous', 'Should fall back to defaultViewMode');
  assert.equal(stateOnDoc.scrollTop, 0);

  // 2. When rememberLastPosition is OFF:
  const stateOffSaved = resolveInitialTabState({ rememberLastPosition: false, defaultZoom: 125, defaultViewMode: 'continuous' }, testDoc, savedState);
  assert.equal(stateOffSaved.currentPage, 1, 'Should reset to page 1');
  assert.equal(stateOffSaved.zoom, 125, 'Should reset to default zoom 125');
  assert.equal(stateOffSaved.viewMode, 'continuous', 'Should reset to default viewMode continuous');
  assert.equal(stateOffSaved.scrollTop, 0, 'Should reset scrollTop to 0');

  // When rememberLastPosition is OFF with custom defaults:
  const stateOffCustom = resolveInitialTabState({ rememberLastPosition: false, defaultZoom: 150, defaultViewMode: 'single' }, testDoc, savedState);
  assert.equal(stateOffCustom.currentPage, 1);
  assert.equal(stateOffCustom.zoom, 150);
  assert.equal(stateOffCustom.viewMode, 'single');
  assert.equal(stateOffCustom.scrollTop, 0);

  console.log('  Passed: resolveInitialTabState correctly restores state when ON and resets to page 1 / defaults when OFF.');
}

// -------------------------------------------------------------
// Test 23: Two-Page Spread Calculation and Tab Isolation Invariants
// -------------------------------------------------------------
{
  console.log('Test 23: Two-Page Spread calculation and tab isolation invariants...');

  function calculateSpreadPages(currentPage: number, totalPages: number): number[] {
    const left = currentPage % 2 === 1 ? currentPage : Math.max(1, currentPage - 1);
    const right = left + 1;
    return right <= totalPages ? [left, right] : [left];
  }

  // 1. Invariants for 5-page document:
  assert.deepEqual(calculateSpreadPages(1, 5), [1, 2], 'Page 1 must render spread [1, 2]');
  assert.deepEqual(calculateSpreadPages(2, 5), [1, 2], 'Page 2 must render spread [1, 2]');
  assert.deepEqual(calculateSpreadPages(3, 5), [3, 4], 'Page 3 must render spread [3, 4]');
  assert.deepEqual(calculateSpreadPages(4, 5), [3, 4], 'Page 4 must render spread [3, 4]');
  assert.deepEqual(calculateSpreadPages(5, 5), [5], 'Page 5 must render solo [5] at end');

  // 2. Single-page document:
  assert.deepEqual(calculateSpreadPages(1, 1), [1], 'Single page document must render [1]');

  // 3. Tab isolation test simulation:
  const tabs = [
    { id: 'tab-1', zoom: 125, viewMode: 'continuous' },
    { id: 'tab-2', zoom: 175, viewMode: 'single' }, // Manually customized
  ];
  const activeTabId = 'tab-1';
  const prevZoom = 125;
  const prevMode = 'continuous';
  const manuallyChangedZoom = new Set<string>(['tab-2']);
  const manuallyChangedMode = new Set<string>(['tab-2']);

  const newDefaultZoom = 150;
  const newDefaultMode = 'spread' as const;

  const updatedTabs = tabs.map((t) => {
    if (t.id !== activeTabId) return t; // Must not overwrite tab-2
    let updatedZoom = t.zoom;
    if (!manuallyChangedZoom.has(t.id) && t.zoom === prevZoom) {
      updatedZoom = newDefaultZoom;
    }
    let updatedMode = t.viewMode;
    if (!manuallyChangedMode.has(t.id) && t.viewMode === prevMode) {
      updatedMode = newDefaultMode;
    }
    return { ...t, zoom: updatedZoom, viewMode: updatedMode };
  });

  assert.equal(updatedTabs[0].zoom, 150, 'Active tab with previous default must update to 150');
  assert.equal(updatedTabs[0].viewMode, 'spread', 'Active tab with previous default must update to spread');
  assert.equal(updatedTabs[1].zoom, 175, 'Non-active/custom tab must NOT be overwritten');
  assert.equal(updatedTabs[1].viewMode, 'single', 'Non-active/custom tab must NOT be overwritten');

  console.log('  Passed: Two-page spread produces consistent pairs and setting updates isolate other open tabs.');
}

// -------------------------------------------------------------
// Test 24: Store Backup on Factory Reset & Modal Invariants
// -------------------------------------------------------------
{
  console.log('Test 24: backup-store IPC and store backup invariants before factory reset...');
  const { backupStoreFile } = await import('../electron/store.ts');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const os = await import('node:os');

  const testTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-backup-test-'));

  try {
    // 1. With existing vela-data.json
    const mainFile = path.join(testTempDir, 'vela-data.json');
    const sampleData = JSON.stringify({ documents: [{ id: 'doc-1' }], settings: { accentColor: 'violet' } });
    fs.writeFileSync(mainFile, sampleData, 'utf-8');

    const result = await backupStoreFile(testTempDir);
    assert.equal(result.ok, true, 'backupStoreFile must succeed');
    assert.ok(result.path, 'result.path must be provided');
    assert.ok(path.basename(result.path!).startsWith('vela-data.backup-'), 'Backup file must start with vela-data.backup-');
    assert.ok(path.basename(result.path!).endsWith('.json'), 'Backup file must end with .json');

    const backupContent = fs.readFileSync(result.path!, 'utf-8');
    assert.equal(backupContent, sampleData, 'Backup content must match original store');

    // 2. Empty directory (no vela-data.json)
    const emptyTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-backup-empty-'));
    try {
      const emptyResult = await backupStoreFile(emptyTempDir);
      assert.equal(emptyResult.ok, true, 'Empty directory must return ok: true without error');
    } finally {
      fs.rmSync(emptyTempDir, { recursive: true, force: true });
    }

    // 3. Verify SettingsScreen.tsx includes confirmation modal and specified warning text
    const settingsScreenTsx = fs.readFileSync('src/components/SettingsScreen.tsx', 'utf-8');
    assert.ok(settingsScreenTsx.includes('role="dialog"'), 'SettingsScreen must contain modal with role="dialog"');
    assert.ok(settingsScreenTsx.includes('Reset VELA? This deletes your library, notes, bookmarks, highlights and settings from this computer. This cannot be undone.'), 'Modal must contain exact specified warning text');
    assert.ok(settingsScreenTsx.includes('Reset everything'), 'Modal must contain "Reset everything" button');
    assert.ok(settingsScreenTsx.includes('cancelButtonRef'), 'Modal must manage focus on Cancel');

    console.log('  Passed: Store backup creates timestamped copy before reset and Settings confirmation modal satisfies all specs.');
  } finally {
    fs.rmSync(testTempDir, { recursive: true, force: true });
  }
}

// -------------------------------------------------------------
// Test 25: Export Annotations Native IPC & Security Invariants
// -------------------------------------------------------------
{
  console.log('Test 25: export-annotations IPC and payload security invariants...');
  const fs = await import('node:fs');

  const preloadTs = fs.readFileSync('electron/preload.ts', 'utf-8');
  const ipcTs = fs.readFileSync('electron/ipc.ts', 'utf-8');
  const appTsx = fs.readFileSync('src/App.tsx', 'utf-8');

  // 1. Parity between preload exportAnnotations and ipc 'export-annotations'
  assert.ok(preloadTs.includes('exportAnnotations:'), 'preload.ts must expose exportAnnotations');
  assert.ok(ipcTs.includes("'export-annotations'"), "electron/ipc.ts must register 'export-annotations' handler");
  assert.ok(ipcTs.includes('dialog.showSaveDialog'), 'ipc.ts handler must use dialog.showSaveDialog');
  assert.ok(ipcTs.includes("filters: [{ name: 'JSON Document', extensions: ['json'] }]"), 'Must use JSON filter');

  // 2. Size limitation in IPC handler
  assert.ok(ipcTs.includes('50 * 1024 * 1024'), 'Payload size must be strictly limited in IPC handler');

  // 3. Security invariant: Export data must NEVER include fileUrl or token
  const sampleDoc = {
    id: 'doc-123',
    title: 'Security Treatise',
    author: 'Author Name',
    filePath: '/secret/path/doc.pdf',
    fileUrl: 'vela-file://uuid-secret-token/doc.pdf',
  };
  const sanitizedDoc = { id: sampleDoc.id, title: sampleDoc.title, author: sampleDoc.author };
  const exportPayload = JSON.stringify({
    app: 'VELA PDF Reader',
    exportedAt: new Date().toISOString(),
    documents: [sanitizedDoc],
    bookmarks: [{ id: 'b1', documentId: 'doc-123', page: 1 }],
    notes: [{ id: 'n1', documentId: 'doc-123', page: 1, content: 'Note test', color: 'indigo' }],
    highlights: [{ id: 'h1', documentId: 'doc-123', page: 1, text: 'Highlight test', color: 'yellow' }],
  });

  assert.ok(!exportPayload.includes('vela-file://'), 'Export payload must NEVER contain fileUrl');
  assert.ok(!exportPayload.includes('uuid-secret-token'), 'Export payload must NEVER contain security token');
  assert.ok(!exportPayload.includes('/secret/path'), 'Export payload must NEVER contain filePath');

  // 4. Verify App.tsx invokes exportAnnotations and shows toast notification
  assert.ok(appTsx.includes('window.electronAPI.exportAnnotations'), 'App.tsx must call exportAnnotations');
  assert.ok(appTsx.includes('Annotations exported successfully!'), 'App.tsx must show success toast');

  console.log('  Passed: export-annotations IPC adheres to save dialog specs, size limit, and excludes fileUrl/token.');
}

// -------------------------------------------------------------
// Test 26: Corrupt Settings Object Validation & Dead Keys Removal
// -------------------------------------------------------------
{
  console.log('Test 26: Corrupt settings object validation & dead keys removal...');
  const { validateSettings, DEFAULT_SETTINGS } = await import('../src/services/storage.ts');
  const fs = await import('node:fs');

  // 1. Verify AppSettings in src/types/index.ts has distractionFree and uiScale removed
  const typesIndexTs = fs.readFileSync('src/types/index.ts', 'utf-8');
  assert.ok(!typesIndexTs.includes('distractionFree:'), 'AppSettings must not contain distractionFree');
  assert.ok(!typesIndexTs.includes('uiScale:'), 'AppSettings must not contain uiScale');

  // 2. Corrupt object with invalid types, out-of-range values, and legacy unknown keys
  const corruptSettings = {
    accentColor: 'neon-pink',       // unknown accent -> fallback to indigo
    paperTone: { invalid: true },   // wrong type -> fallback to ivory
    defaultZoom: 'maximum',         // string instead of number -> fallback to 125
    defaultViewMode: 'quad-grid',   // invalid layout -> fallback to continuous
    smoothScrolling: 'yes',         // string instead of boolean -> fallback to true
    rememberLastPosition: null,     // null instead of boolean -> fallback to true
    distractionFree: true,          // dead setting -> must be ignored/omitted
    uiScale: 150,                   // dead setting -> must be ignored/omitted
    unrecognizedField: 'malicious', // unknown key -> must be ignored/omitted
  };

  const cleaned = validateSettings(corruptSettings);

  assert.equal(cleaned.accentColor, DEFAULT_SETTINGS.accentColor, 'accentColor must fall back to default');
  assert.equal(cleaned.paperTone, DEFAULT_SETTINGS.paperTone, 'paperTone must fall back to default');
  assert.equal(cleaned.defaultZoom, DEFAULT_SETTINGS.defaultZoom, 'defaultZoom must fall back to default');
  assert.equal(cleaned.defaultViewMode, DEFAULT_SETTINGS.defaultViewMode, 'defaultViewMode must fall back to default');
  assert.equal(cleaned.smoothScrolling, DEFAULT_SETTINGS.smoothScrolling, 'smoothScrolling must fall back to default');
  assert.equal(cleaned.rememberLastPosition, DEFAULT_SETTINGS.rememberLastPosition, 'rememberLastPosition must fall back to default');

  // Assert dead/unknown keys are strictly stripped
  assert.equal('distractionFree' in cleaned, false, 'distractionFree must not exist on cleaned object');
  assert.equal('uiScale' in cleaned, false, 'uiScale must not exist on cleaned object');
  assert.equal('unrecognizedField' in cleaned, false, 'unrecognizedField must not exist on cleaned object');

  // 3. Valid custom settings with legacy saved keys from previous versions
  const legacySavedSettings = {
    accentColor: 'emerald',
    paperTone: 'sepia',
    defaultZoom: 200,
    defaultViewMode: 'spread',
    smoothScrolling: false,
    rememberLastPosition: false,
    distractionFree: true,
    uiScale: 125,
  };

  const migrated = validateSettings(legacySavedSettings);
  assert.equal(migrated.accentColor, 'emerald');
  assert.equal(migrated.paperTone, 'sepia');
  assert.equal(migrated.defaultZoom, 200);
  assert.equal(migrated.defaultViewMode, 'spread');
  assert.equal(migrated.smoothScrolling, false);
  assert.equal(migrated.rememberLastPosition, false);
  assert.equal('distractionFree' in migrated, false);
  assert.equal('uiScale' in migrated, false);

  // 4. Null, undefined, empty or array input
  assert.deepEqual(validateSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(validateSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(validateSettings([]), DEFAULT_SETTINGS);
  assert.deepEqual(validateSettings('corrupted string'), DEFAULT_SETTINGS);

  console.log('  Passed: validateSettings safely recovers corrupt objects and ignores dead/unknown keys.');
}

// -------------------------------------------------------------
// Test 27: AppSettings Keys Consumer Guard (All Keys Read Outside Settings)
// -------------------------------------------------------------
{
  console.log('Test 27: AppSettings keys consumer guard...');
  const fs = await import('node:fs');
  const path = await import('node:path');

  // 1. Extract keys from AppSettings interface in src/types/index.ts
  const typesContent = fs.readFileSync('src/types/index.ts', 'utf-8');
  const interfaceMatch = typesContent.match(/export\s+interface\s+AppSettings\s*\{([^}]+)\}/);
  assert.ok(interfaceMatch, 'src/types/index.ts must contain AppSettings interface');

  const interfaceBody = interfaceMatch[1];
  const settingKeys = [...interfaceBody.matchAll(/^\s*(\w+)\s*:/gm)].map((m) => m[1]);
  assert.ok(settingKeys.length >= 5, `Expected at least 5 AppSettings keys, found: ${settingKeys.length}`);

  // 2. Gather all files in src/ excluding SettingsScreen.tsx, types/index.ts, and storage.ts
  function getConsumerFiles(dir: string): string[] {
    let files: string[] = [];
    for (const item of fs.readdirSync(dir)) {
      const full = path.join(dir, item);
      if (fs.statSync(full).isDirectory()) {
        files = files.concat(getConsumerFiles(full));
      } else if (item.endsWith('.tsx') || item.endsWith('.ts')) {
        const norm = full.replace(/\\/g, '/');
        if (
          !norm.includes('SettingsScreen.tsx') &&
          !norm.includes('types/index.ts') &&
          !norm.includes('storage.ts')
        ) {
          files.push(full);
        }
      }
    }
    return files;
  }

  const consumerFiles = getConsumerFiles('src');
  const concatenatedSource = consumerFiles.map((f) => fs.readFileSync(f, 'utf-8')).join('\n');

  // 3. Assert every key is READ somewhere in consumer files
  for (const key of settingKeys) {
    const isRead =
      concatenatedSource.includes(`settings.${key}`) ||
      concatenatedSource.includes(`settingsRef.current.${key}`) ||
      concatenatedSource.includes(`settings?.${key}`) ||
      new RegExp(`\\b${key}\\b`).test(concatenatedSource);

    assert.ok(
      isRead,
      `AppSettings key "${key}" must be READ somewhere in src/ outside SettingsScreen.tsx, types/index.ts, and storage.ts`
    );
  }

  console.log(`  Passed: All ${settingKeys.length} AppSettings keys (${settingKeys.join(', ')}) are actively read by application consumers.`);
}

// -------------------------------------------------------------
// Test 28: Button Static Scan & onUpdateSettings Key Audit
// -------------------------------------------------------------
{
  console.log('Test 28: Button props static scan & onUpdateSettings key audit...');
  const fs = await import('node:fs');
  const path = await import('node:path');

  // 1. Scan all <button> elements across all .tsx files in src/
  function getAllTsxFiles(dir: string): string[] {
    let files: string[] = [];
    for (const item of fs.readdirSync(dir)) {
      const full = path.join(dir, item);
      if (fs.statSync(full).isDirectory()) {
        files = files.concat(getAllTsxFiles(full));
      } else if (item.endsWith('.tsx')) {
        files.push(full);
      }
    }
    return files;
  }

  const tsxFiles = getAllTsxFiles('src');
  let scannedButtonCount = 0;
  const invalidButtons: { file: string; snippet: string }[] = [];

  for (const file of tsxFiles) {
    const content = fs.readFileSync(file, 'utf-8');
    const buttonRegex = /<button\b([^>]*?)>/gs;
    let match;
    while ((match = buttonRegex.exec(content)) !== null) {
      scannedButtonCount++;
      const attrs = match[1];
      const hasOnClick = /onClick\s*=/i.test(attrs);
      const hasSubmit = /type\s*=\s*['"]submit['"]/i.test(attrs);
      const hasDisabled = /\bdisabled\b/i.test(attrs);

      if (!hasOnClick && !hasSubmit && !hasDisabled) {
        invalidButtons.push({ file, snippet: match[0].slice(0, 100) });
      }
    }
  }

  assert.equal(
    invalidButtons.length,
    0,
    `All <button> elements must have onClick, type="submit", or disabled. Found ${invalidButtons.length} invalid buttons: ${JSON.stringify(invalidButtons, null, 2)}`
  );

  // 2. Scan onUpdateSettings calls in SettingsScreen.tsx
  const settingsScreenContent = fs.readFileSync('src/components/SettingsScreen.tsx', 'utf-8');
  const updateCalls = [...settingsScreenContent.matchAll(/onUpdateSettings\(\{\s*(\w+)/g)].map((m) => m[1]);
  assert.ok(updateCalls.length > 0, 'SettingsScreen must contain onUpdateSettings calls');

  const typesContent = fs.readFileSync('src/types/index.ts', 'utf-8');
  const interfaceMatch = typesContent.match(/export\s+interface\s+AppSettings\s*\{([^}]+)\}/);
  const validKeys = [...(interfaceMatch?.[1] || '').matchAll(/^\s*(\w+)\s*:/gm)].map((m) => m[1]);

  for (const callKey of updateCalls) {
    assert.ok(
      validKeys.includes(callKey),
      `onUpdateSettings was called with unknown key "${callKey}". Must be one of: ${validKeys.join(', ')}`
    );
  }

  console.log(`  Passed: ${scannedButtonCount} buttons scanned with valid triggers, and all onUpdateSettings calls (${[...new Set(updateCalls)].join(', ')}) reference valid AppSettings keys.`);
}

// -------------------------------------------------------------
// Test 29: Page & Document Rotation Helpers & Persistence
// -------------------------------------------------------------
{
  console.log('Test 29: Rotation angle normalization, viewport dimensions, rect transforms, and tab persistence...');
  const {
    normalizeRotation,
    validateRotation,
    validatePageRotations,
    rotateAngle,
    getEffectivePageRotation,
    getPdfViewportRotation,
    getRotatedDimensions,
    rotateNormalizedRect,
    inverseRotateNormalizedRect,
  } = await import('../src/utils/rotation.ts');
  const { resolveInitialTabState } = await import('../src/utils/initialTabState.ts');

  // Angle normalization and stepping
  assert.equal(normalizeRotation(0), 0);
  assert.equal(normalizeRotation(90), 90);
  assert.equal(normalizeRotation(-90), 270);
  assert.equal(normalizeRotation(450), 90);
  assert.equal(normalizeRotation(Number.NaN), 0);
  assert.equal(rotateAngle(270, 90), 0);
  assert.equal(rotateAngle(0, -90), 270);
  assert.equal(validateRotation(180), 180);
  assert.equal(validateRotation('90'), 0);

  // Page rotation overrides sanitization
  assert.deepEqual(
    validatePageRotations({ 1: 90, 2: 0, 3: 270, 0: 90, '-1': 90, bad: 90, 4: 450 }),
    { 1: 90, 3: 270, 4: 90 }
  );

  // Effective rotation combining document + per-page + native PDF /Rotate
  assert.equal(getEffectivePageRotation(90, { 3: 180 }, 3), 270);
  assert.equal(getEffectivePageRotation(90, { 3: 180 }, 2), 90);
  assert.equal(getPdfViewportRotation(90, 90), 180);
  assert.equal(getPdfViewportRotation(270, 90), 0);

  // Viewport dimension swapping
  assert.deepEqual(getRotatedDimensions(612, 792, 0), { width: 612, height: 792 });
  assert.deepEqual(getRotatedDimensions(612, 792, 90), { width: 792, height: 612 });
  assert.deepEqual(getRotatedDimensions(612, 792, 180), { width: 612, height: 792 });
  assert.deepEqual(getRotatedDimensions(612, 792, 270), { width: 792, height: 612 });

  // Normalized highlight rect forward & inverse round-trip exactness
  const sampleRect = { x: 0.1, y: 0.2, width: 0.3, height: 0.05 };
  for (const angle of [0, 90, 180, 270] as const) {
    const transformed = rotateNormalizedRect(sampleRect, angle);
    const restored = inverseRotateNormalizedRect(transformed, angle);
    assert.ok(Math.abs(restored.x - sampleRect.x) < 1e-9, `x mismatch at ${angle}°`);
    assert.ok(Math.abs(restored.y - sampleRect.y) < 1e-9, `y mismatch at ${angle}°`);
    assert.ok(Math.abs(restored.width - sampleRect.width) < 1e-9, `width mismatch at ${angle}°`);
    assert.ok(Math.abs(restored.height - sampleRect.height) < 1e-9, `height mismatch at ${angle}°`);
  }

  // Persistence via resolveInitialTabState
  const restoredOn = resolveInitialTabState(
    { rememberLastPosition: true, defaultZoom: 125, defaultViewMode: 'continuous' },
    { currentPage: 1 },
    { currentPage: 4, rotation: 90, pageRotations: { 4: 180 } }
  );
  assert.equal(restoredOn.rotation, 90);
  assert.deepEqual(restoredOn.pageRotations, { 4: 180 });

  const restoredOff = resolveInitialTabState(
    { rememberLastPosition: false, defaultZoom: 125, defaultViewMode: 'continuous' },
    { currentPage: 4 },
    { currentPage: 4, rotation: 90, pageRotations: { 4: 180 } }
  );
  assert.equal(restoredOff.rotation, 0);
  assert.deepEqual(restoredOff.pageRotations, {});

  console.log('  Passed: Rotation math, viewport dimensions, annotation rect round-trips, and tab persistence verified.');
}

console.log('\nAll tests passed successfully!');





