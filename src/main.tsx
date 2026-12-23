import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { initUiTranslation } from './translate';
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
initUiTranslation();

// PWA: offline shell + install prompt capture.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline shell unavailable; app still works online */ });
  });
}
window.addEventListener('beforeinstallprompt', (e: any) => {
  e.preventDefault();
  (window as any).__jsInstallPrompt = e;
  window.dispatchEvent(new CustomEvent('js-installable', { detail: e }));
});
