import { useEffect, useRef } from 'react';

/* Central mobile back-button / history manager (Facebook-style).
   Every in-app screen (view) and every sheet/modal pushes ONE history
   entry, so the phone back button steps back one screen at a time to
   exactly where the user was — it only leaves the app from home root.
   Scroll position of each screen is saved into its history entry and
   restored on back/forward. */

export type NavEntry = { jsNav: 1; view: string; id?: number; depth: number; scroll: number };
type Sheet = { id: number; onClose: () => void };

let depth = 0;
let curView = 'home';
let curId: number | undefined;
let sheets: Sheet[] = [];
let sheetSeq = 0;
let pendingBack = 0;               // programmatic sheet closes awaiting popstate
let queued: Array<() => void> = []; // navigations waiting for that popstate
let restoreCb: ((view: string, id?: number) => void) | null = null;
let inited = false;

/* Real URLs for every screen (Facebook-style): refresh, deep-link and
   share all land on the same screen; back steps through them. */
export const urlFor = (view: string, id?: number): string => {
  if (view === 'home') return '/';
  if (view === 'post' && id) return '/posts/' + id;
  if (view === 'profile' && id) return '/users/' + id;
  if (view === 'menu') return '/menu';
  if (view === 'settings') return '/settings';
  if (view === 'language') return '/settings/language';
  return '/' + view + (id ? '/' + id : '');
};
/* Parse the current URL into a screen. Legacy /#post-<id> still works. */
export function parseRoute(): { view: string; id?: number } {
  const pm = window.location.hash.match(/^#post-(\d+)$/);
  if (pm) return { view: 'post', id: Number(pm[1]) };
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (!parts.length) return { view: 'home' };
  if (parts[0] === 'posts' && /^\d+$/.test(parts[1] || '')) return { view: 'post', id: Number(parts[1]) };
  if (parts[0] === 'users' && /^\d+$/.test(parts[1] || '')) return { view: 'profile', id: Number(parts[1]) };
  if (parts[0] === 'settings' && parts[1] === 'language') return { view: 'language' };
  if (parts[0].startsWith('@')) return { view: 'home' }; // username handled by App lookup
  const id = /^\d+$/.test(parts[1] || '') ? Number(parts[1]) : undefined;
  return { view: parts[0], id };
}

function saveScroll() {
  const s = window.history.state as any;
  if (s?.jsNav) window.history.replaceState({ ...s, scroll: window.scrollY }, '', window.location.href);
}
function restoreScroll(y: number) {
  const go = () => window.scrollTo(0, y);
  requestAnimationFrame(go);
  setTimeout(go, 120); setTimeout(go, 450); // content loads async; settle position
}

export function initNav(restore: (view: string, id?: number) => void) {
  restoreCb = restore;
  if (inited) return;
  inited = true;
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  // Home is always the root entry: back from a deep link lands home, not out.
  const initial = parseRoute();
  window.history.replaceState({ jsNav: 1, view: 'home', depth: 0, scroll: 0 } as NavEntry, '', '/');
  if (initial.view !== 'home') {
    depth = 1; curView = initial.view; curId = initial.id;
    window.history.pushState({ jsNav: 1, view: initial.view, id: initial.id, depth: 1, scroll: 0 } as NavEntry, '', urlFor(initial.view, initial.id));
    restoreCb?.(initial.view, initial.id);
  }
  window.addEventListener('popstate', (e) => {
    if (pendingBack > 0) { // a sheet was closed in code; this pop just consumes its entry
      pendingBack--;
      const q = queued; queued = []; q.forEach((f) => f());
      return;
    }
    if (sheets.length) { // back button pressed with a sheet/modal open: close top sheet only
      const top = sheets[sheets.length - 1];
      sheets = sheets.slice(0, -1);
      top.onClose();
      return;
    }
    const s = e.state as NavEntry | null;
    if (!s?.jsNav) return; // forward into a sheet entry etc. — nothing to restore
    if (s.depth === depth && s.view === curView && s.id === curId) return;
    depth = s.depth; curView = s.view; curId = s.id;
    restoreCb?.(s.view, s.id);
    restoreScroll(s.scroll || 0);
  });
}

/* Navigate to a screen: pushes one history entry (unless already there). */
export function navigate(view: string, id: number | undefined, apply: (v: string, id?: number) => void) {
  const run = () => {
    if (view === curView && id === curId && depth >= 0 && (window.history.state as any)?.jsNav) {
      window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    saveScroll();
    depth++; curView = view; curId = id;
    window.history.pushState({ jsNav: 1, view, id, depth, scroll: 0 } as NavEntry, '', urlFor(view, id));
    apply(view, id);
    window.scrollTo(0, 0);
  };
  if (pendingBack > 0) queued.push(run); else run();
}

/* Open a sheet/modal: pushes one entry so back closes it first.
   Returns a close() for programmatic closing (✕, backdrop, done). */
export function openSheet(onClose: () => void): () => void {
  const id = ++sheetSeq;
  saveScroll();
  sheets.push({ id, onClose });
  window.history.pushState({ jsSheet: id }, '', window.location.href);
  let done = false;
  return () => {
    if (done) return; done = true;
    const i = sheets.findIndex((s) => s.id === id);
    if (i === -1) { onClose(); return; } // already closed via back button
    sheets.splice(i, 1);
    pendingBack++;
    window.history.back(); // consume the sheet entry; popstate flushes queued nav
    onClose();
  };
}

/* React hook: while `open`, back button calls onClose instead of leaving.
   Returns close() to use for ✕/backdrop/done so no stale entry remains. */
export function useBackClose(open: boolean, onClose: () => void) {
  const closeRef = useRef<(() => void) | null>(null);
  const cbRef = useRef(onClose); cbRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const close = openSheet(() => cbRef.current());
    closeRef.current = close;
    return () => { closeRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return () => { if (closeRef.current) closeRef.current(); else onClose(); };
}

/* Multi-step full-screen flow (e.g. Facebook-style composer):
   while `active`, phone back calls onBack (previous step) instead of
   leaving. Returns consume() for advancing programmatically (Next/Done):
   removes this step's history entry silently, without calling onBack. */
export function useStepBack(active: boolean, onBack: () => void) {
  const consumeRef = useRef<(() => void) | null>(null);
  const cbRef = useRef(onBack); cbRef.current = onBack;
  useEffect(() => {
    if (!active) return;
    const id = ++sheetSeq;
    saveScroll();
    const sheet: Sheet = { id, onClose: () => cbRef.current() };
    sheets.push(sheet);
    window.history.pushState({ jsSheet: id }, '', window.location.href);
    let done = false;
    consumeRef.current = () => {
      if (done) return; done = true;
      const i = sheets.findIndex((x) => x.id === id);
      if (i === -1) return; // already stepped back via back button
      sheets.splice(i, 1);
      pendingBack++;
      window.history.back(); // consume entry; popstate flushes queued nav
    };
    return () => { consumeRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return () => { consumeRef.current?.(); };
}

/* Multi-step flow with ONE history entry: phone back calls onBack();
   return true if handled internally (previous step/panel) — a fresh
   entry is pushed so the next back is intercepted too. Return false
   to let the flow exit. consume() closes programmatically (publish/✕). */
export function useBackStack(onBack: () => boolean) {
  const consumeRef = useRef<(() => void) | null>(null);
  const cbRef = useRef(onBack); cbRef.current = onBack;
  useEffect(() => {
    let alive = true;
    let currentId = 0;
    const register = () => {
      const id = ++sheetSeq; currentId = id;
      saveScroll();
      sheets.push({ id, onClose: () => { if (alive && cbRef.current()) register(); } });
      window.history.pushState({ jsSheet: id }, '', window.location.href);
    };
    register();
    consumeRef.current = () => {
      if (!alive) return; alive = false;
      const i = sheets.findIndex((s) => s.id === currentId);
      if (i === -1) return;
      sheets.splice(i, 1);
      pendingBack++;
      window.history.back();
    };
    return () => { alive = false; consumeRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return () => { consumeRef.current?.(); };
}
