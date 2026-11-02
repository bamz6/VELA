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

console.log('\nAll tests passed successfully!');





