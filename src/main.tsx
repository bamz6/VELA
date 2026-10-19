// Offline typography font weights (latin subsets)
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';

import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';

import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';

// Ensure window.fetch getter/setter compatibility
try {
  const originalFetch = window.fetch;
  let currentFetch = originalFetch;
  Object.defineProperty(window, 'fetch', {
    configurable: true,
    enumerable: true,
    get: () => currentFetch,
    set: (fn) => {
      currentFetch = fn;
    },
  });
} catch {}

import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import 'pdfjs-dist/web/pdf_viewer.css';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
