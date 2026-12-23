import { useEffect, useRef } from 'react';

/* Central mobile back-button / history manager (Facebook-style).
   Every in-app screen (view) and every sheet/modal pushes ONE history
   entry, so the phone back button steps back one screen at a time to
   exactly where the user was — it only leaves the app from home root.
   Scroll position of each screen is saved into its history entry and
   restored on back/forward. */

export type NavEntry = { jsNav: 1; view: string; id?: number; sub?: string; depth: number; scroll: number };
type Sheet = { id: number; onClose: () => void };

let depth = 0;
let curView = 'home';
let curId: number | undefined;
let curSub: string | undefined;
let sheets: Sheet[] = [];
let sheetSeq = 0;
let pendingBack = 0;               // programmatic sheet closes awaiting popstate
let queued: Array<() => void> = []; // navigations waiting for that popstate
let restoreCb: ((view: string, id?: number, sub?: string) => void) | null = null;
let inited = false;

/* Real URLs for every screen (Facebook-style): refresh, deep-link and
   share all land on the same screen; back steps through them. */
/* Friendly URL aliases (Facebook-style names people actually type/share)
   map onto the app's internal view names, so /marketplace, /events,
   /messages … never land on a blank screen. */
export const VIEW_ALIASES: Record<string, string> = {
  marketplace: 'market', marketplaces: 'market', shop: 'market',
  videos: 'watch', video: 'watch', gaming: 'games', game: 'games',
  messages: 'messenger', message: 'messenger', chat: 'messenger', inbox: 'messenger',
  notification: 'notifications', group: 'groups', page: 'pages', event: 'events',
  reel: 'reels', story: 'stories', photo: 'photos', friend: 'friends',
  books: 'bookhouse', book: 'bookhouse', serviceshouse: 'sebaghar',
  'service-house': 'sebaghar', 'book-house': 'bookhouse',
  profile: 'profile', me: 'profile', account: 'settings',
  'settings-privacy': 'settings', language: 'language',
  'profile-settings': 'profilesettings', profilesettings: 'profilesettings',
};
export const normalizeView = (view: string): string => VIEW_ALIASES[view] || view;

export const urlFor = (view: string, id?: number, sub?: string): string => {
  const v = normalizeView(view);
  let base: string;
  if (v === 'home') base = '/';
  else if (v === 'post' && id) base = '/posts/' + id;
  else if (v === 'profile' && id) base = '/users/' + id;
  else if (v === 'menu') base = '/menu';
  else if (v === 'settings') base = '/settings';
  else if (v === 'language') base = '/settings/language';
  else base = '/' + v + (id ? '/' + id : '');
  if (sub) base = (base === '/' ? '' : base) + '/' + sub.split('/').map(encodeURIComponent).join('/');
  return base || '/';
};
/* Parse the current URL into a screen. Legacy /#post-<id> still works.
   Extra path segments become `sub` (in-tool content: book/chapter,
   service list/detail) so back steps through them one level at a time. */
export function parseRoute(): { view: string; id?: number; sub?: string } {
  const pm = window.location.hash.match(/^#post-(\d+)$/);
  if (pm) return { view: 'post', id: Number(pm[1]) };
  const parts = window.location.pathname.split('/').filter(Boolean)
    .map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  if (!parts.length) return { view: 'home' };
  const subOf = (rest: string[]) => rest.length ? rest.join('/') : undefined;
  if (parts[0] === 'posts' && /^\d+$/.test(parts[1] || ''))
    return { view: 'post', id: Number(parts[1]), sub: subOf(parts.slice(2)) };
  if (parts[0] === 'post' && /^\d+$/.test(parts[1] || ''))
    return { view: 'post', id: Number(parts[1]), sub: subOf(parts.slice(2)) };
  if (parts[0] === 'users' && /^\d+$/.test(parts[1] || ''))
    return { view: 'profile', id: Number(parts[1]), sub: subOf(parts.slice(2)) };
  if (parts[0] === 'settings' && parts[1] === 'language') return { view: 'language' };
  if (parts[0].startsWith('@')) return { view: 'home' }; // username handled by App lookup
  const view = normalizeView(parts[0]);
  const hasId = /^\d+$/.test(parts[1] || '');
  return { view, id: hasId ? Number(parts[1]) : undefined,
    sub: subOf(parts.slice(hasId ? 2 : 1)) };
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

export function initNav(restore: (view: string, id?: number, sub?: string) => void) {
  restoreCb = restore;
  if (inited) return;
  inited = true;
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  // Home is always the root entry: back from a deep link lands home, not out.
  const initial = parseRoute();
  window.history.replaceState({ jsNav: 1, view: 'home', depth: 0, scroll: 0 } as NavEntry, '', '/');
  if (initial.view !== 'home') {
    // In-tool content (বইঘর/সেবা ঘর) deep links get their real parent chain
    // home -> menu -> tool -> content, so back steps content -> tool ->
    // menu exactly as if the user had tapped through the menu.
    const chain: { view: string; id?: number; sub?: string }[] = [];
    if (initial.view === 'bookhouse' || initial.view === 'sebaghar') {
      chain.push({ view: 'menu' }, { view: initial.view });
      const seg = (initial.sub || '').split('/').filter(Boolean);
      if (initial.view === 'bookhouse' && seg[0] === 'book' && seg[1]) {
        chain.push({ view: initial.view, sub: 'book/' + seg[1] });
        if (seg[2] === 'chapter' && seg[3])
          chain.push({ view: initial.view, sub: initial.sub });
      } else if (initial.sub) chain.push({ view: initial.view, sub: initial.sub });
    } else chain.push(initial);
    chain.forEach((c, i) => {
      depth = i + 1; curView = c.view; curId = c.id; curSub = c.sub;
      window.history.pushState(
        { jsNav: 1, view: c.view, id: c.id, sub: c.sub, depth, scroll: 0 } as NavEntry,
        '', urlFor(c.view, c.id, c.sub));
    });
    restoreCb?.(initial.view, initial.id, initial.sub);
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
    if (s.depth === depth && s.view === curView && s.id === curId && s.sub === curSub) return;
    depth = s.depth; curView = s.view; curId = s.id; curSub = s.sub;
    restoreCb?.(s.view, s.id, s.sub);
    restoreScroll(s.scroll || 0);
  });
}

/* Navigate to a screen: pushes one history entry (unless already there).
   `sub` is in-screen content (book/chapter, service list/detail): each
   sub level is its own entry, so phone back steps one level at a time
   and finally returns to wherever the screen was opened from (menu). */
export function navigate(viewIn: string, id: number | undefined,
  apply: (v: string, id?: number, sub?: string) => void, sub?: string) {
  const view = normalizeView(viewIn);
  const run = () => {
    if (view === curView && id === curId && sub === curSub && depth >= 0
      && (window.history.state as any)?.jsNav) {
      window.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    saveScroll();
    depth++; curView = view; curId = id; curSub = sub;
    window.history.pushState(
      { jsNav: 1, view, id, sub, depth, scroll: 0 } as NavEntry, '', urlFor(view, id, sub));
    apply(view, id, sub);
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
