import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './api';
import { openSheet } from './nav';

/* Facebook-style sheets from FACEBOOK-LAYOUT-NOTES-BN.md:
   audience radio sheet (See all -> Only me / Custom / Exclude, blue Done),
   privacy radio sheet, delete/discard confirmation sheet,
   upload progress card on home + black toast. */

export const AUDIENCE_LABEL: Record<string, string> = {
  public: '🌍 সবার জন্য', friends: '👥 বন্ধুদের জন্য', close: '⭐ ঘনিষ্ঠ বন্ধু',
  private: '🔒 শুধু আমি', custom: '🎯 বেছে নেওয়া বন্ধু', exclude: '👥 বন্ধুরা (কেউ বাদ)',
};

function Sheet({ title, onClose, children, desc }: any) {
  const closeRef = useRef<(() => void) | null>(null);
  const close = React.useCallback(() => { closeRef.current?.(); }, []);
  useEffect(() => {
    closeRef.current = openSheet(onClose);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className="fbsheet-back" onClick={close}>
      <div className="fbsheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="fbsheet-grab" />
        <div className="fbsheet-head">
          <button className="fbsheet-backbtn" aria-label="ফিরে যান" onClick={close}>‹</button>
          <b>{title}</b>
          <button className="fbsheet-x" aria-label="বন্ধ করুন" onClick={close}>✕</button></div>
        {desc && <p className="fbsheet-desc">{desc}</p>}
        <div className="fbsheet-body">{children}</div>
      </div>
    </div>, document.body);
}

export function RadioRow({ icon, label, sub, checked, onPick }: any) {
  return (
    <button type="button" role="radio" aria-checked={checked}
      className={'fbradio' + (checked ? ' active' : '')} onClick={onPick}>
      <span className="fbradio-ic">{icon}</span>
      <span className="fbradio-main"><b>{label}</b>{sub && <span className="muted">{sub}</span>}</span>
      <span className={'fbradio-dot' + (checked ? ' on' : '')} />
    </button>
  );
}

function FriendPicker({ picked, setPicked, hint }: any) {
  const [friends, setFriends] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { api('/friends').then((r) => setFriends(r.friends || [])).catch(() => setFriends([])); }, []);
  const toggle = (id: number) => setPicked(picked.includes(id)
    ? picked.filter((x: number) => x !== id) : [...picked, id]);
  const shown = (friends || []).filter((u) => !q || u.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="fbfriendpick">
      <p className="muted" style={{ margin: '4px 2px 8px' }}>{hint}</p>
      <input className="fbsearch-pill" placeholder="🔎 বন্ধু খুঁজুন…" value={q}
        onChange={(e) => setQ(e.target.value)} aria-label="বন্ধু খুঁজুন" />
      {friends === null && <p className="muted">লোড হচ্ছে…</p>}
      {friends !== null && shown.length === 0 &&
        <p className="muted">কোনো বন্ধু পাওয়া যায়নি — আগে বন্ধু যোগ করুন।</p>}
      {shown.map((u) => (
        <label key={u.id} className="fbcomp-pickrow">
          {u.avatar_url
            ? <img className="avatar" style={{ width: 42, height: 42 }} src={u.avatar_url} alt="" />
            : <span className="avatar" style={{ width: 42, height: 42 }}>{(u.name || '?').slice(0, 1)}</span>}
          <span style={{ flex: 1, minWidth: 0 }}><b>{u.name}</b></span>
          <input type="checkbox" style={{ width: 24, height: 24 }}
            checked={picked.includes(u.id)} onChange={() => toggle(u.id)} />
        </label>))}
    </div>
  );
}

/* দর্শক শিট: ✕, "কে দেখতে পারবে?", রেডিও Public/Friends/Close Friends,
   See all -> Only me/Custom/Exclude, নিচে নীল Done. */
export function AudienceSheet({ value, includeIds, excludeIds, allowPrivate = true, onDone, onClose }: {
  value: string; includeIds: number[]; excludeIds: number[]; allowPrivate?: boolean;
  onDone: (v: string, inc: number[], exc: number[]) => void; onClose: () => void;
}) {
  const [v, setV] = useState(value);
  const [inc, setInc] = useState<number[]>(includeIds || []);
  const [exc, setExc] = useState<number[]>(excludeIds || []);
  const [all, setAll] = useState(['private', 'custom', 'exclude'].includes(value));
  const done = () => {
    if (v === 'custom' && !inc.length) { setV('private'); onDone('private', [], []); return; }
    onDone(v, v === 'custom' ? inc : [], v === 'exclude' ? exc : []);
  };
  return (
    <Sheet title="কে দেখতে পারবে?" desc="আপনার পোস্ট কারা দেখতে পারবে বেছে নিন। পরে প্রতিটা পোস্টে আলাদা করে বদলানো যাবে।" onClose={onClose}>
      <div role="radiogroup" aria-label="দর্শক">
        <RadioRow icon="🌍" label="সবার জন্য" sub="সবাই দেখতে পাবেন"
          checked={v === 'public'} onPick={() => setV('public')} />
        <RadioRow icon="👥" label="বন্ধুদের জন্য" sub="শুধু বন্ধুরা দেখতে পাবেন"
          checked={v === 'friends'} onPick={() => setV('friends')} />
        <RadioRow icon="⭐" label="ঘনিষ্ঠ বন্ধু" sub="শুধু ঘনিষ্ঠ বন্ধুরা দেখতে পাবেন"
          checked={v === 'close'} onPick={() => setV('close')} />
        {!all && (
          <button type="button" className="fbradio fbradio-seeall" onClick={() => setAll(true)}>
            <span className="fbradio-ic">▾</span>
            <span className="fbradio-main"><b>সব দেখুন</b></span>
          </button>)}
        {all && <>
          {allowPrivate && <RadioRow icon="🔒" label="শুধু আমি" sub="শুধু আপনি দেখতে পাবেন"
            checked={v === 'private'} onPick={() => setV('private')} />}
          <RadioRow icon="🎯" label="বেছে নেওয়া বন্ধু" sub="শুধু বেছে নেওয়া বন্ধুরা দেখতে পাবেন"
            checked={v === 'custom'} onPick={() => setV('custom')} />
          {v === 'custom' && <FriendPicker picked={inc} setPicked={setInc}
            hint="যাদের বেছে নেবেন শুধু তারাই এই পোস্ট দেখতে পাবেন। কাউকে না বাছলে শুধু আপনি দেখতে পাবেন।" />}
          <RadioRow icon="🚫" label="কাউকে বাদ দিয়ে" sub="বন্ধুরা দেখতে পাবেন, বেছে নেওয়া জন বাদে"
            checked={v === 'exclude'} onPick={() => setV('exclude')} />
          {v === 'exclude' && <FriendPicker picked={exc} setPicked={setExc}
            hint="যাদের বেছে নেবেন তারা এই পোস্ট দেখতে পাবেন না, বাকি বন্ধুরা পাবেন।" />}
        </>}
      </div>
      <button className="fbshare-now" style={{ marginTop: 14 }} onClick={done}>সম্পন্ন</button>
    </Sheet>
  );
}

/* প্রাইভেসি বাছাই শিট (গ্রুপ/ইভেন্ট): রেডিও + নীল Done. */
export function PrivacySheet({ title, value, options, onDone, onClose }: {
  title: string; value: string;
  options: [string, string, string, string][]; // value, icon, label, sub
  onDone: (v: string) => void; onClose: () => void;
}) {
  const [v, setV] = useState(value);
  return (
    <Sheet title={title} onClose={onClose}>
      <div role="radiogroup" aria-label={title}>
        {options.map(([val, icon, label, sub]) => (
          <RadioRow key={val} icon={icon} label={label} sub={sub}
            checked={v === val} onPick={() => setV(val)} />))}
      </div>
      <button className="fbshare-now" style={{ marginTop: 14 }} onClick={() => onDone(v)}>সম্পন্ন</button>
    </Sheet>
  );
}

/* নিশ্চিত শিট: নীল প্রধান বাটন + ধূসর Cancel (মুছা/ড্রাফট ফেলা). */
export function ConfirmSheet({ title, body, confirmLabel, cancelLabel = 'বাতিল', onConfirm, onClose }: {
  title: string; body?: string; confirmLabel: string; cancelLabel?: string;
  onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {body && <p style={{ margin: '2px 2px 14px', lineHeight: 1.55 }}>{body}</p>}
      <button className="fbshare-now" onClick={onConfirm}>{confirmLabel}</button>
      <button className="fbconfirm-cancel" onClick={onClose}>{cancelLabel}</button>
    </Sheet>
  );
}

/* ---- আপলোড প্রগ্রেস কার্ড (হোমে) + কালো টোস্ট ----
   publish শুরু হলে কার্ড "Posting/Uploading…", শেষে "Finishing…" হয়ে
   মিলিয়ে যায়; ব্যর্থ হলে আবার চেষ্টার বাটনসহ থাকে। শতাংশ দেখানো হয় না। */
type ProgressItem = { id: number; label: string; state: 'posting' | 'finishing' | 'failed';
  retry?: () => void };
let progressSeq = 0;
const progressListeners = new Set<(items: ProgressItem[]) => void>();
let progressItems: ProgressItem[] = [];
const emitProgress = () => progressListeners.forEach((fn) => fn([...progressItems]));

export function startUploadProgress(label: string) {
  const id = ++progressSeq;
  progressItems = [{ id, label, state: 'posting' }, ...progressItems];
  emitProgress();
  window.dispatchEvent(new CustomEvent('js-toast', { detail: '⏳ পোস্ট হচ্ছে…' }));
  return {
    finishing() {
      progressItems = progressItems.map((x) => x.id === id ? { ...x, state: 'finishing' as const } : x);
      emitProgress();
      setTimeout(() => { progressItems = progressItems.filter((x) => x.id !== id); emitProgress(); }, 1600);
    },
    failed(retry?: () => void) {
      progressItems = progressItems.map((x) => x.id === id ? { ...x, state: 'failed' as const, retry } : x);
      emitProgress();
    },
    dismiss() { progressItems = progressItems.filter((x) => x.id !== id); emitProgress(); },
  };
}

export function UploadProgressCard() {
  const [items, setItems] = useState<ProgressItem[]>(progressItems);
  useEffect(() => {
    const fn = (next: ProgressItem[]) => setItems(next);
    progressListeners.add(fn);
    return () => { progressListeners.delete(fn); };
  }, []);
  if (!items.length) return null;
  return (
    <div aria-live="polite">
      {items.map((x) => (
        <div key={x.id} className="card fb-upload-card">
          <span className="fb-upload-spin" aria-hidden>{x.state === 'failed' ? '⚠️' : '⏳'}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>{x.state === 'posting' ? 'পোস্ট হচ্ছে / আপলোড হচ্ছে…'
              : x.state === 'finishing' ? 'শেষ হচ্ছে…' : 'পোস্ট হয়নি'}</b>
            <span className="muted" style={{ display: 'block', overflow: 'hidden',
              textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.label}</span>
          </span>
          {x.state === 'failed' && x.retry && (
            <button className="btn small" onClick={() => {
              progressItems = progressItems.filter((y) => y.id !== x.id); emitProgress(); x.retry?.();
            }}>আবার চেষ্টা</button>)}
          {x.state === 'failed' && (
            <button className="btn small grey" aria-label="বন্ধ করুন" onClick={() => {
              progressItems = progressItems.filter((y) => y.id !== x.id); emitProgress();
            }}>✕</button>)}
        </div>))}
    </div>
  );
}
