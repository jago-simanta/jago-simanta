import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { api, uploadFile, REACTIONS, Post, User } from './api';
import { PollBlock, PostExtras, CommentsBlock } from './phase3';
import { VideoPlayer, ChannelSubscribe, FavoriteButton, EmojiPicker, parseJson } from './phase4';
import { Icon, BrandIcon } from './icons';
import { openSheet } from './nav';
import { ConfirmSheet } from './fbsheets';
import { currentLang, t } from './i18n';

export const toast = (msg: string) => window.dispatchEvent(new CustomEvent('js-toast', { detail: msg }));
export const errMsg = (e: any) => toast(e?.message || 'সমস্যা হয়েছে');

export function Avatar({ user, size, online, ring }: { user?: any; size?: number; online?: boolean; ring?: boolean }) {
  const s = size || 40;
  const url = user?.avatar_url || user?.author_avatar || user?.other_avatar || '';
  const name = user?.name || user?.author_name || user?.other_name || '?';
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [url]);
  // Facebook: blue ring = has an unseen story, green dot = active now.
  const showRing = ring ?? !!(user?.has_story || user?.author_has_story);
  const showDot = online ?? !!(user?.online || user?.author_online
    || (user?.last_active_at && Date.now() - new Date(user.last_active_at).getTime() < 5 * 60 * 1000));
  const inner = (url && !failed) ? (
    <span className="avatar avatar-img" style={{ width: s, height: s }} aria-label={name}>
      <span aria-hidden>{name.slice(0, 1)}</span>
      <img src={url} alt="" loading="eager" decoding="async"
        onError={() => setFailed(true)} />
    </span>)
    : <span className="avatar" style={{ width: s, height: s }}>{name.slice(0, 1)}</span>;
  if (!showRing && !showDot) return inner;
  return <span className={'avatar-wrap' + (showRing ? ' story-ring' : '')}
    style={{ width: s, height: s }}>{inner}
    {showDot && <span className="avatar-dot" aria-label="অনলাইন" />}</span>;
}
/* Parse server timestamps correctly in every shape: SQLite UTC
   "YYYY-MM-DD HH:MM:SS", ISO with Z/offset, or epoch-ish strings. */
export function parseServerDate(iso: any): Date {
  const raw = String(iso || '').trim();
  if (!raw) return new Date(NaN);
  const norm = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)
    ? raw.replace(' ', 'T') + 'Z'
    : /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw) && !/(Z|[+-]\d{2}:?\d{2})$/.test(raw)
      ? raw + 'Z' : raw;
  return new Date(norm);
}
export const Empty = ({ text }: { text: string }) => <div className="card empty">{text}</div>;

const LOCALES: Record<string, string> = { bn: 'bn-BD', en: 'en-US', ar: 'ar-EG', hi: 'hi-IN', ur: 'ur-PK' };
export const localeOf = (lang: string) => LOCALES[lang] || 'en-US';
export const fmtNum = (n: number) => new Intl.NumberFormat(localeOf(currentLang())).format(n);
/* Localised relative time (Facebook-style): "5m", "৩ ঘণ্টা", "منذ ٥ دقائق"… */
export function relTime(iso: string) {
  const lang = currentLang(); const loc = localeOf(lang);
  const d = parseServerDate(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sec = Math.max(0, (Date.now() - d.getTime()) / 1000);
  try {
    const rtf = new Intl.RelativeTimeFormat(loc, { numeric: 'auto', style: 'narrow' });
    if (sec < 60) return rtf.format(0, 'second');
    if (sec < 3600) return rtf.format(-Math.floor(sec / 60), 'minute');
    if (sec < 86400) return rtf.format(-Math.floor(sec / 3600), 'hour');
    if (sec < 86400 * 7) return rtf.format(-Math.floor(sec / 86400), 'day');
  } catch { /* fall through */ }
  return d.toLocaleDateString(loc);
}

export const REACTION_COLORS: Record<string, string> = {
  like: '#0d2a54', love: '#f33e58', care: '#f7b125', haha: '#f7b125',
  wow: '#f7b125', sad: '#f7b125', angry: '#e9710f',
};
export const postLink = (id: number) => window.location.origin + '/posts/' + id;
export const postShareText = (p: Post) =>
  [p.headline || p.title || (p.body || '').slice(0, 200), postLink(p.id),
   '👉 জাগো সীমান্ত ফেসবুক ফলো করুন: https://www.facebook.com/JagoSimanto'].filter(Boolean).join('\n');

/* Facebook-style bottom sheet: slides over the feed, mobile back button
   closes the sheet first (history entry), feed scroll position untouched. */
export function FbSheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: React.ReactNode; tall?: boolean }) {
  const closeRef = React.useRef<(() => void) | null>(null);
  const close = React.useCallback(() => { closeRef.current?.(); }, []);
  React.useEffect(() => {
    const y = window.scrollY;
    closeRef.current = openSheet(onClose);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      window.scrollTo(0, y);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className="fbsheet-back" onClick={close}>
      <div className={"fbsheet" + (tall ? " fbsheet-tall" : "")} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="fbsheet-grab" />
        <div className="fbsheet-head"><b>{title}</b>
          <button className="fbsheet-x" aria-label="বন্ধ করুন" onClick={close}>✕</button></div>
        <div className="fbsheet-body">{children}</div>
      </div>
    </div>, document.body);
}

/* Facebook-style share sheet: caption + audience + Share now to own feed,
   plus story / Messenger / WhatsApp / WhatsApp Status / group / Facebook. */
export function ShareSheet({ post, me, go, onClose, onShared }:
  { post: Post; me: User | null; go: (v: string, id?: number) => void; onClose: () => void; onShared?: () => void }) {
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState(() =>
    ['public', 'friends', 'private', 'close'].includes(post.audience)
      ? post.audience : 'private');
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<any[] | null>(null);
  const link = postLink(post.id);
  const text = postShareText(post);
  const needLogin = () => { toast('আগে লগইন করুন'); onClose(); go('auth'); };
  const done = (msg: string) => { toast(msg); onShared?.(); onClose(); };
  const shareNow = async (groupId?: number) => {
    if (!me) return needLogin();
    setBusy(true);
    try {
      await api('/posts/' + post.id + '/share', 'POST',
        { note: caption.trim(), audience, ...(groupId ? { group_id: groupId } : {}) });
      done(groupId ? 'গ্রুপে শেয়ার হয়েছে ✅' : 'শেয়ার হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const toStory = async () => {
    if (!me) return needLogin();
    setBusy(true);
    try {
      const body = [caption.trim(), post.headline || post.title || (post.body || '').slice(0, 160), link]
        .filter(Boolean).join('\n').slice(0, 500);
      await api('/stories', 'POST', { body, audience: audience === 'close' ? 'close' : audience,
        ...(post.media_url && post.media_kind !== 'video' ? { media_url: post.media_url } : {}) });
      done('নিজের স্টোরিতে দেওয়া হয়েছে ✅ (২৪ ঘণ্টা থাকবে)');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const openGroups = async () => {
    if (!me) return needLogin();
    try { const r = await api('/groups'); setGroups((r.groups || []).filter((g: any) => g.joined)); }
    catch (e) { errMsg(e); }
  };
  const ext = (url: string) => window.open(url, '_blank', 'noopener');
  const whatsStatus = async () => {
    // WhatsApp has no web URL for Status; the phone share menu offers it.
    const nav: any = navigator;
    if (nav.share) { try { await nav.share({ title: 'Jago Simanta', text, url: link }); } catch { /* user cancelled */ } }
    else {
      try { await navigator.clipboard.writeText(text); toast('লিংক কপি হয়েছে — WhatsApp Status-এ বসিয়ে দিন'); }
      catch { toast('কপি করা যায়নি'); }
    }
  };
  // Real recognizable brand icons with names in a row, like Facebook's
  // share sheet (WhatsApp green, Facebook blue f, Messenger, Telegram…).
  const opt = (brand: string, label: string, fn: () => void) => (
    <button key={label} className="fbshare-opt" onClick={fn} aria-label={label}>
      <span className="fbshare-ic"><BrandIcon name={brand} size={58} /></span>
      <span className="fbshare-label">{label}</span>
    </button>
  );
  return (
    <FbSheet title="শেয়ার করুন" onClose={onClose}>
      <div className="fbshare-who">
        {me ? <><Avatar user={me} size={40} /><div><b>{me.name}</b>
          <div className="fbshare-aud">
            <select aria-label="কারা দেখতে পাবেন" value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="public">🌍 সবার জন্য</option>
              <option value="friends">👥 বন্ধুদের জন্য</option>
              <option value="close">⭐ ঘনিষ্ঠ বন্ধু</option>
              <option value="private">🔒 শুধু আমি</option>
            </select></div></div></>
        : <div><b>শেয়ার করুন</b><div className="muted">নিজের ফিডে শেয়ার করতে লগইন করুন</div></div>}
      </div>
      <textarea className="fbshare-caption" placeholder="কিছু লিখুন…" value={caption}
        onChange={(e) => setCaption(e.target.value)} rows={3} />
      <div className="fbshare-preview">
        {post.media_url && post.media_kind !== 'video' && <img src={post.media_url} alt="" />}
        <div style={{ minWidth: 0 }}>
          <b>{post.headline || post.title || post.author?.name || 'জাগো সীমান্ত'}</b>
          {(post.body || post.description) && <div className="muted fbshare-prevbody">{post.body || post.description}</div>}
          <div className="muted" style={{ wordBreak: 'break-all', fontSize: 12 }}>{link}</div>
        </div>
      </div>
      <button className="fbshare-now" disabled={busy} onClick={() => shareNow()}>
        {busy ? 'অপেক্ষা করুন…' : 'এখনই শেয়ার করুন'}</button>
      <div className="fbshare-row">
        {opt('whatsapp', 'WhatsApp', () => ext('https://wa.me/?text=' + encodeURIComponent(text)))}
        {opt('facebook', 'Facebook', () => ext('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link)))}
        {opt('messenger', 'Messenger', () => ext('fb-messenger://share?link=' + encodeURIComponent(link)))}
        {opt('telegram', 'Telegram', () => ext('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text)))}
        {opt('x', 'X', () => ext('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(link)))}
        {opt('copy', 'লিংক কপি করুন', async () => {
          try { await navigator.clipboard.writeText(link); toast('লিংক কপি হয়েছে ✅'); }
          catch { toast('কপি করা যায়নি'); }
        })}
        {opt('story', 'নিজের স্টোরি', toStory)}
        {opt('group', 'গ্রুপ', openGroups)}
        {opt('status', 'WhatsApp Status', whatsStatus)}
        {opt('more', 'আরও', whatsStatus)}
      </div>
      {groups !== null && <div className="fbshare-groups">
        <b>কোন গ্রুপে শেয়ার করবেন?</b>
        {groups.length === 0
          ? <><p className="muted">আপনি এখনো কোনো গ্রুপে যোগ দেননি।</p>
              <button className="btn small" onClick={() => { onClose(); go('groups'); }}>গ্রুপ দেখুন</button></>
          : groups.map((g) => (
            <button key={g.id} className="fbshare-group" disabled={busy} onClick={() => shareNow(g.id)}>
              <BrandIcon name="group" size={30} /> {g.name}</button>))}
      </div>}
    </FbSheet>
  );
}

export function PostCard({ post, me, go, onChange, detail }: { post: Post; me: User | null; go: (v: string, id?: number) => void; onChange?: () => void; detail?: boolean }) {
  const [p, setP] = useState(post);
  const [showComments, setShowComments] = useState(false);
  const commentsRef = React.useRef<HTMLDivElement | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const pressTimer = React.useRef<any>(null);
  const hoverTimer = React.useRef<any>(null);
  const longPressed = React.useRef(false);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMore, setMenuMore] = useState(false);
  const [interested, setInterested] = useState<boolean | null>(null);
  const [notifOn, setNotifOn] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hidden, setHidden] = useState(false);
  React.useEffect(() => setP(post), [post]);

  const react = async (type: string) => {
    setShowReactions(false);
    try { const r = await api('/posts/' + p.id + '/react', 'POST', { type }); setP(r.post); }
    catch (e) { errMsg(e); }
  };
  // Facebook behaviour: tap = Like on/off (removes current reaction),
  // press-and-hold (or hover on desktop) = reaction bar pops up.
  const likeTap = () => {
    if (longPressed.current) { longPressed.current = false; return; }
    if (!me) return toast('আগে লগইন করুন');
    react(p.my_reaction || 'like');
  };
  const pressStart = () => {
    if (!me) return;
    longPressed.current = false;
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => { longPressed.current = true; setShowReactions(true); }, 400);
  };
  const pressEnd = () => clearTimeout(pressTimer.current);
  const hoverIn = () => {
    if (!me || !window.matchMedia('(hover: hover)').matches) return;
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setShowReactions(true), 350);
  };
  const hoverOut = () => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setShowReactions(false), 350);
  };
  React.useEffect(() => {
    if (!showReactions) return;
    const close = (e: Event) => {
      if (!(e.target as HTMLElement).closest('.fb-like-wrap')) setShowReactions(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [showReactions]);
  const refreshCounts = async () => {
    try { const r = await api('/posts/' + p.id); setP(r.post); } catch { /* keep */ }
  };
  const copyShareText = async () => {
    try { const r = await api('/posts/' + p.id + '/share-text');
      await navigator.clipboard.writeText(r.text || ''); toast('শেয়ারের লেখা কপি হয়েছে ✅'); }
    catch (e) { errMsg(e); }
  };
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try { const r = await api('/posts/' + p.id + '/save', 'POST', {});
      setP((prev) => ({ ...prev, saved: r.saved }));
      toast(r.saved ? 'সেভ হয়েছে 🔖' : 'সেভ বাতিল');
      // Unsaving from the Saved screen removes it from that list at once.
      if (!r.saved && window.location.pathname === '/saved') onChange?.();
    } catch (e) { errMsg(e); }
    setSaving(false);
  };
  const report = async () => {
    const reason = prompt('রিপোর্টের কারণ লিখুন');
    if (!reason) return;
    try { await api('/reports', 'POST', { target_type: 'post', target_id: p.id, reason }); toast('রিপোর্ট পাঠানো হয়েছে'); }
    catch (e) { errMsg(e); }
  };
  const remove = async () => {
    setConfirmDelete(false); setMenuOpen(false);
    try { await api('/posts/' + p.id, 'DELETE');
      toast('রিসাইকেল বিনে পাঠানো হয়েছে 🗑 (সেটিংস থেকে ফেরত আনা যাবে)'); onChange?.(); }
    catch (e) { errMsg(e); }
  };
  const follow = async () => {
    try { const r = await api('/follow', 'POST', { user_id: p.author_id }); setFollowing(r.following); toast(r.following ? 'ফলো করেছেন ✅' : 'আনফলো'); }
    catch (e) { errMsg(e); }
  };

  if (hidden) return <div className="card fb-post-hidden">পোস্টটি লুকানো হয়েছে। <button className="linkbtn" onClick={() => setHidden(false)}>ফিরিয়ে আনুন</button></div>;
  if ((p as any).age_gated) return (
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 34 }}>🔞</div>
      <b>বয়স সীমাবদ্ধ পোস্ট</b>
      <p className="muted">এই পোস্টটি শুধু প্রাপ্তবয়স্কদের জন্য — আপনার বয়স অনুযায়ী এটি দেখানো হচ্ছে না।</p>
      <div className="muted">{p.author?.name || ''}</div>
    </div>
  );
  return (
    <div className="card fb-post">
      <div className="fb-post-head">
        <span className="fb-post-avatar" onClick={() => go('profile', p.author_id)}>
          <Avatar user={p.author || { name: p.page_name || 'জাগো সীমান্ত' }} size={40} />
        </span>
        <div className="fb-post-headmain">
          <div className="fb-post-name">
            <b onClick={() => go('profile', p.author_id)}>{p.page_name || p.author?.name || 'জাগো সীমান্ত'}</b>
            {!detail && me && p.author_id !== me.id && <><span className="fb-dot">·</span>
              <button className="fb-follow" onClick={follow}>{following ? 'ফলো করছেন' : 'ফলো করুন'}</button></>}
          </div>
          <div className="fb-post-meta">
            {p.group_name ? <>{p.group_name} গ্রুপে · </> : null}
            <bdi title={parseServerDate(p.created_at).toLocaleString(localeOf(currentLang()))}>{relTime(p.created_at)}</bdi> <span className="fb-dot">·</span>{' '}
            <span title={p.audience === 'public' ? 'সবার জন্য' : p.audience === 'close' ? 'ঘনিষ্ঠ বন্ধুদের জন্য' : p.audience === 'friends' ? 'বন্ধুদের জন্য' : 'শুধু আমি'} className="fb-aud">
              {p.audience === 'public' ? <Icon name="globe" size={14} /> : p.audience === 'close' ? '⭐' : p.audience === 'friends' ? <Icon name="friends" size={14} /> : 'শুধু আমি'}</span>
            {!detail && p.views > 0 && <> <span className="fb-dot">·</span> <bdi>{fmtNum(p.views)} বার দেখা</bdi></>}
          </div>
        </div>
        {(p.type === 'video' || p.type === 'reel') && <ChannelSubscribe userId={p.author_id} me={me} />}
        <button className="fb-headbtn" title="আরও অপশন" aria-label="আরও অপশন" onClick={() => setMenuOpen(!menuOpen)}><Icon name="dots" size={24} /></button>
        {!detail && <button className="fb-headbtn fb-post-x" title="পোস্ট লুকান" aria-label="পোস্ট লুকান" onClick={() => setHidden(true)}><Icon name="close" size={22} /></button>}
      </div>
      {menuOpen && <><div className="fb-sheet-backdrop" onClick={() => setMenuOpen(false)} />
      <div className="fb-post-menu fb-post-sheet" role="menu" aria-label="পোস্টের অপশন">
        <div className="fbsheet-grab" />
        <button className="fb-sheet-x" aria-label="বন্ধ করুন" onClick={() => setMenuOpen(false)}><Icon name="close" size={22} /></button>
        {me && p.author_id !== me.id && <>
          <button aria-pressed={interested === true} onClick={() => { setInterested(true); toast('আগ্রহী হিসেবে চিহ্ন দেওয়া হয়েছে — এমন পোস্ট বেশি দেখবেন'); }}>আগ্রহী<span className="fb-menu-sub">এমন পোস্ট বেশি দেখুন</span></button>
          <button aria-pressed={interested === false} onClick={() => { setInterested(false); setMenuOpen(false); setHidden(true); toast('আগ্রহী নন — এমন পোস্ট কম দেখবেন'); }}>আগ্রহী নন<span className="fb-menu-sub">এমন পোস্ট কম দেখুন</span></button>
          <button onClick={() => { setMenuOpen(false); setHidden(true); }}>পোস্ট লুকান<span className="fb-menu-sub">এই পোস্ট আর দেখবেন না</span></button>
          <button onClick={() => { setMenuOpen(false); toast('৩০ দিনের জন্য স্নুজ করা হয়েছে'); setHidden(true); }}>{p.author?.name || 'এই ব্যক্তিকে'} ৩০ দিন স্নুজ করুন<span className="fb-menu-sub">সাময়িকভাবে পোস্ট দেখা বন্ধ থাকবে</span></button>
          <button onClick={async () => { setMenuOpen(false); await follow(); }}>{following ? 'আনফলো করুন' : 'আনফলো করুন'}<span className="fb-menu-sub">বন্ধু থাকবেন, পোস্ট কম দেখবেন</span></button>
          <button onClick={() => { setMenuOpen(false); toast('আপনি এই লেখককে ফলো করেন বা পোস্টটি জনপ্রিয় বলে দেখানো হয়েছে'); }}>আমি কেন এই পোস্ট দেখছি?</button>
        </>}
        <button onClick={() => me ? save() : toast('আগে লগইন করুন')}>{p.saved ? 'সেভ বাতিল করুন' : 'পোস্ট সেভ করুন'}<span className="fb-menu-sub">পরে দেখার জন্য সেভ করা তালিকায় থাকবে</span></button>
        <button aria-expanded={menuMore} onClick={() => setMenuMore(!menuMore)}>আরও {menuMore ? '▴' : '▾'}</button>
        {menuMore && <>
          <button aria-pressed={notifOn} onClick={() => { setNotifOn(!notifOn); toast(notifOn ? 'এই পোস্টের নোটিফিকেশন বন্ধ' : 'এই পোস্টের নোটিফিকেশন চালু 🔔'); }}>{notifOn ? 'নোটিফিকেশন বন্ধ করুন' : 'নোটিফিকেশন চালু করুন'}</button>
          <button onClick={async () => { try { await navigator.clipboard.writeText(postLink(p.id)); toast('লিংক কপি হয়েছে ✅'); } catch { toast('কপি করা যায়নি'); } }}>লিংক কপি করুন</button>
          <button onClick={async () => { const code = '<iframe src="' + postLink(p.id) + '" width="500" height="600" style="border:0" loading="lazy"></iframe>';
            try { await navigator.clipboard.writeText(code); toast('Embed কোড কপি হয়েছে ✅'); } catch { toast('কপি করা যায়নি'); } }}>Embed করুন</button>
          <button onClick={copyShareText}>শেয়ারের লেখা কপি করুন</button>
          {me && p.author_id !== me.id && <button onClick={async () => { setMenuOpen(false);
            try { const r = await api('/block', 'POST', { user_id: p.author_id });
              toast(r.blocked ? 'ব্লক করা হয়েছে 🚫' : 'ব্লক খোলা হয়েছে'); if (r.blocked) setHidden(true); }
            catch (e) { errMsg(e); } }}>{p.author?.name || 'এই ব্যক্তিকে'} ব্লক করুন</button>}
          <button onClick={() => { setMenuOpen(false); go('profile', p.author_id); }}>অ্যাকাউন্ট সম্পর্কে</button>
          {me && <FavoriteButton type="post" refId={p.id} />}
          {me && p.author_id !== me.id && <button onClick={report}>রিপোর্ট করুন</button>}
          {me && (p.author_id === me.id || me.role !== 'user') && <button onClick={() => setConfirmDelete(true)}>🗑 রিসাইকেল বিনে পাঠান</button>}
          {me && <PostExtras post={p} me={me} go={go} onChange={onChange} />}
        </>}
      </div></>}
      <div className="fb-post-body" onClick={detail ? undefined : (e) => { if ((e.target as HTMLElement).closest('button,a,input,textarea,select,video,[role="button"]')) return; go('post', p.id); }} style={detail ? undefined : { cursor: 'pointer' }}>
      {p.type === 'news' && <>
        <h2 data-no-i18n>{p.headline}</h2>
      </>}
      {(p.type === 'video' || p.type === 'reel') && p.title && <h3 data-no-i18n>{p.title}</h3>}
      {(p.feeling || p.checkin || p.tagged_users?.length || p.album_name) && <div className="muted">
        {p.feeling && '😊 ' + p.feeling + ' '}{p.checkin && '📍 ' + p.checkin + ' '}
        {!!p.tagged_users?.length && '👥 ' + p.tagged_users.map((t) => t.name).join(', ') + '-এর সাথে '}
        {p.album_name && '🖼 অ্যালবাম: ' + p.album_name}</div>}
      {detail && !!p.ai_label && <span className="pill">🤖 AI লেবেল</span>}
      {(p as any).fb_source === 'page_import' && <span className="pill">📘 ফেসবুক পেজ থেকে</span>}
      {p.pinned ? <span className="pill">📌 পিন করা</span> : null}
      {(p as any).age_gate ? <span className="pill">🔞 প্রাপ্তবয়স্কদের জন্য</span> : null}
      {(p as any).comment_approval ? <span className="pill">⏳ মন্তব্য অনুমোদন লাগবে</span> : null}
      {(p as any).cross_post_of ? <span className="pill">↗ ক্রস-পোস্ট</span> : null}
      {p.bg_color && p.body
        ? <div data-no-i18n style={{ background: p.bg_color, color: '#fff', borderRadius: 12, padding: 22, textAlign: 'center', fontSize: 20, fontWeight: 700, whiteSpace: 'pre-wrap' }}>{p.body}</div>
        : p.body && <p data-no-i18n style={{ whiteSpace: 'pre-wrap' }}>{p.body}</p>}
      <PollBlock post={p} />
      {p.description && <p data-no-i18n className="muted" style={{ whiteSpace: 'pre-wrap' }}>{p.description}</p>}
      {p.hashtags && <p data-no-i18n style={{ color: 'var(--accent2)' }}>{p.hashtags}</p>}
      {(() => { const urls = parseJson((p as any).media_urls, null); return Array.isArray(urls) && urls.length > 1 ? (
        <div className="gallery">{urls.map((u: string) => <img key={u} loading="lazy" src={u} alt="" />)}</div>) : null; })()}
      {p.media_url && (p.media_kind === 'video' || p.type === 'video' || p.type === 'reel'
        ? <VideoPlayer post={p} me={me} onChange={onChange} />
        : !(Array.isArray(parseJson((p as any).media_urls, null)) && parseJson((p as any).media_urls, []).length > 1)
          && <img className="post-media" loading="lazy" src={p.media_url} alt="" />)}
      {(() => { const u = (p as any).link_url || ((p.body || '').match(/https?:\/\/(www\.|m\.)?(facebook\.com|fb\.watch)\/\S+/) || [])[0] || '';
        const isFb = /^https?:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.watch)\//i.test(u);
        if (!isFb) return null;
        const isVideo = /fb\.watch|\/videos\/|\/reel\/|\/watch\/?\?/.test(u);
        const embed = 'https://www.facebook.com/plugins/' + (isVideo ? 'video.php?href=' : 'post.php?href=')
          + encodeURIComponent(u) + (isVideo ? '&show_text=false' : '&show_text=true');
        return <div><span className="pill">📘 ফেসবুক থেকে</span>
          <iframe title="ফেসবুক ভিডিও/পোস্ট" src={embed} loading="lazy" allowFullScreen
            style={{ width: '100%', minHeight: isVideo ? 300 : 420, border: 0, borderRadius: 10, marginTop: 6 }} />
          <a className="linkbtn" href={u} target="_blank" rel="noreferrer">ফেসবুকে খুলুন ↗</a></div>; })()}
      {(p as any).link_url && <a className="linkcard" href={(p as any).link_url} target="_blank" rel="noreferrer">
        {(p as any).link_image && <img loading="lazy" src={(p as any).link_image} alt="" />}
        <span style={{ minWidth: 0 }}><b>{(p as any).link_title || (p as any).link_url}</b>
          {(p as any).link_description && <span className="muted" style={{ display: 'block' }}>{(p as any).link_description}</span>}
          <span className="muted" style={{ wordBreak: 'break-all' }}>🔗 {(p as any).link_url}</span></span></a>}
      {p.shared_post && p.body !== p.shared_post.body && (
        <div className="fb-shared-quote">
          <span className="row"><Avatar user={(p.shared_post as any).author || { name: p.shared_post.author_name, avatar_url: (p.shared_post as any).author_avatar }} size={32} /><b>{p.shared_post.author_name || 'জাগো সীমান্ত'}</b></span>
          {(p.shared_post.headline || p.shared_post.title) &&
            <div><b>{p.shared_post.headline || p.shared_post.title}</b></div>}
          {p.shared_post.body && <div style={{ whiteSpace: 'pre-wrap' }}>{p.shared_post.body}</div>}
          {p.shared_post.media_url && p.shared_post.media_kind !== 'video' &&
            <img loading="lazy" src={p.shared_post.media_url} alt="" />}
          {p.shared_post.media_url && p.shared_post.media_kind === 'video' &&
            <video src={p.shared_post.media_url} controls playsInline preload="metadata" />}
        </div>)}
      {p.music_url && <div className="fbcomp-musicline">🎵 {p.music_label || 'নিজের গান'}
        <audio src={p.music_url} controls preload="none" /></div>}
      {p.captions && <div className="muted">💬 ক্যাপশন: {p.captions}</div>}
      </div>
      {<div className="fb-counts">
        <span>{p.reaction_total > 0
          ? <>{REACTIONS.filter(([t]) => p.reaction_counts[t]).map(([t, ic]) => ic).join('')} {fmtNum(p.reaction_total)}</>
          : <>👍 {fmtNum(0)}</>}</span>
        <span className="fb-counts-right">
          {<button className="linkbtn" onClick={() => {
            if (detail) commentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            else go('post', p.id);
          }}>{fmtNum(p.comment_count)} মন্তব্য</button>}
          {<span>{fmtNum(p.share_count || 0)} শেয়ার</span>}
        </span>
      </div>}
      {!detail && ((p as any).fb_source === 'page_import' || p.type === 'video' || p.type === 'reel') &&
        <a className="btn" style={{ display: 'block', textAlign: 'center', margin: '8px 0' }}
          href="https://www.facebook.com/JagoSimanto" target="_blank" rel="noreferrer">
          ফেসবুকে ফলো করুন</a>}
      <div className="fb-actions">
        <span className="fb-like-wrap" onMouseEnter={hoverIn} onMouseLeave={hoverOut}>
          {showReactions && <span className="fb-reaction-bar" role="menu" aria-label="রিঅ্যাকশন বেছে নিন">
            {REACTIONS.map(([t, ic, label]) => (
              <button key={t} className={p.my_reaction === t ? 'mine' : ''} title={label} aria-label={label}
                onClick={() => react(t)}>{ic}</button>
            ))}
          </span>}
          <button className={p.my_reaction ? 'liked' : ''}
            style={p.my_reaction ? { color: REACTION_COLORS[p.my_reaction] } : undefined}
            onClick={likeTap}
            onPointerDown={pressStart} onPointerUp={pressEnd} onPointerLeave={pressEnd}
            onPointerCancel={pressEnd} onContextMenu={(e) => e.preventDefault()}>
            {p.my_reaction
              ? <>{REACTIONS.find(([t]) => t === p.my_reaction)?.[1]}{' '}
                  {REACTIONS.find(([t]) => t === p.my_reaction)?.[2]}
                  {<span className="fb-pill-count">{fmtNum(p.reaction_total || 0)}</span>}</>
              : <><Icon name="like" size={22} filled /> {t(currentLang(), 'likeAction')}{<span className="fb-pill-count">{fmtNum(p.reaction_total || 0)}</span>}</>}
          </button>
        </span>
        <button onClick={() => {
          if (detail) {
            commentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(() => commentsRef.current
              ?.querySelector<HTMLInputElement>('.fb-comment-bar input')?.focus(), 350);
          } else go('post', p.id);
        }}><Icon name="comment" size={22} filled /> {t(currentLang(), 'comment')}{<span className="fb-pill-count">{fmtNum(p.comment_count || 0)}</span>}</button>
        <button aria-label={t(currentLang(), 'share')} title={t(currentLang(), 'share')} onClick={() => setShowShare(true)}><Icon name="share" size={22} filled /> {t(currentLang(), 'share')}{<span className="fb-pill-count">{fmtNum(p.share_count || 0)}</span>}</button>
      </div>
      {detail && (
        <div ref={commentsRef} className="fb-detail-comments">
          <CommentsBlock post={p} me={me} onChanged={refreshCounts} />
        </div>)}
      {showComments && !detail && (
        <FbSheet tall title={'মন্তব্য' + (p.comment_count ? ' (' + p.comment_count + ')' : '')}
          onClose={() => { setShowComments(false); refreshCounts(); }}>
          <CommentsBlock post={p} me={me} sheet onChanged={refreshCounts} />
        </FbSheet>)}
      {confirmDelete && (
        <ConfirmSheet title="রিসাইকেল বিনে পাঠাবেন?"
          body="পোস্টটি ফিড থেকে সরে রিসাইকেল বিনে যাবে। পরে সেটিংস → রিসাইকেল বিন থেকে ফেরত আনতে পারবেন।"
          confirmLabel="রিসাইকেল বিনে পাঠান"
          onConfirm={remove} onClose={() => setConfirmDelete(false)} />)}
      {showShare && (
        <ShareSheet post={p} me={me} go={go} onClose={() => setShowShare(false)}
          onShared={() => { refreshCounts(); onChange?.(); }} />)}
    </div>
  );
}

// Upload forms differ per type (owner rule).
// Unified spread switches: only platforms fitting the content type show.
export const SPREAD_PLATFORMS: [string, string, string[]][] = [
  ['facebook', '📘 ফেসবুক পেজেও যাবে', ['post', 'photo', 'video', 'reel', 'news']],
  ['youtube', '📺 ইউটিউবেও যাবে', ['video', 'reel']],
  ['tiktok', '🎵 টিকটকেও যাবে', ['video', 'reel']],
  ['instagram', '📸 ইনস্টাগ্রামেও যাবে', ['photo', 'video', 'reel']],
  ['threads', '🧵 থ্রেডসেও যাবে', ['post', 'photo', 'video', 'reel', 'news']],
  ['telegram', '✈️ টেলিগ্রাম চ্যানেলেও যাবে', ['post', 'photo', 'video', 'reel', 'news']],
  ['pinterest', '📌 পিন্টারেস্টেও যাবে', ['photo', 'news']],
  ['linkedin', '💼 লিংকডইন পেজেও যাবে', ['post', 'photo', 'video', 'reel', 'news']],
];
const spreadDefault = () => Object.fromEntries(SPREAD_PLATFORMS.map(([id]) =>
  [id, localStorage.getItem('js_spread_' + id) !== '0'
    && !(id === 'facebook' && localStorage.getItem('js_fb_crosspost') === '0')]));

export function Composer({ kind, groupId, pageId, onDone }: { kind: 'post' | 'video' | 'reel' | 'news' | 'photo'; groupId?: number; pageId?: number; onDone: () => void }) {
  const [f, setF] = useState<any>(() => ({ audience: 'public', spread: spreadDefault() }));
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const pick = async (file?: File) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    try { const r = await uploadFile(file); setF((prev: any) => ({ ...prev, media_url: r.url, media_kind: r.kind })); toast('আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const [previews, setPreviews] = useState<string[]>([]);
  const pickMany = async (files: FileList | null) => {
    if (!files?.length) return;
    setPreviews([...files].map((x) => URL.createObjectURL(x)));
    setBusy(true);
    const urls: string[] = [];
    for (const file of [...files].slice(0, 10)) {
      try { urls.push((await uploadFile(file)).url); } catch (e) { errMsg(e); }
    }
    if (urls.length) {
      setF((prev: any) => ({ ...prev, media_urls: urls, media_url: urls[0], media_kind: 'image' }));
      toast(urls.length + 'টি ছবি আপলোড হয়েছে ✅');
    }
    setBusy(false);
  };
  const pickField = async (field: string, file?: File) => {
    if (!file) return;
    setBusy(true);
    try { const r = await uploadFile(file); setF((prev: any) => ({ ...prev, [field]: r.url })); toast('আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const pickQuality = async (q: 'sd' | 'hd', file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await uploadFile(file);
      setF((prev: any) => ({ ...prev, quality_urls: { ...(prev.quality_urls || {}), [q]: r.url } }));
      toast(q.toUpperCase() + ' ভিডিও আপলোড হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const fetchLink = async () => {
    if (!f.link_url) return;
    setBusy(true);
    try {
      const r = await api('/link-preview', 'POST', { url: f.link_url });
      setF((prev: any) => ({ ...prev, link_url: r.url || prev.link_url, link_title: r.title || '', link_description: r.description || '', link_image: r.image || '' }));
      toast('🔗 লিংকের তথ্য এসেছে');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const submit = async () => {
    setBusy(true);
    try {
      const type = kind === 'post' ? (f.media_kind === 'image' ? 'photo' : f.media_kind === 'video' ? 'video' : 'text') : kind;
      const { _poll, _pollq, _pollopts, ...rest } = f;
      const payload: any = { ...rest, type, group_id: groupId, page_id: pageId };
      if (_poll && _pollq) payload.poll = { question: _pollq, options: String(_pollopts || '').split(',').map((x: string) => x.trim()).filter(Boolean) };
      if (!payload.scheduled_at) delete payload.scheduled_at;
      if (payload.trim_start !== '' && payload.trim_start != null) payload.trim_start = Number(payload.trim_start); else delete payload.trim_start;
      if (payload.trim_end !== '' && payload.trim_end != null) payload.trim_end = Number(payload.trim_end); else delete payload.trim_end;
      if (!payload.link_url) { delete payload.link_url; delete payload.link_title; delete payload.link_description; delete payload.link_image; }
      const r = await api('/posts', 'POST', payload);
      if (r.note) toast(r.note);
      toast('প্রকাশ হয়েছে ✅'); setF({ audience: 'public', spread: f.spread }); setPreview(''); onDone();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const hasContent = kind === 'news' ? !!(f.headline?.trim() && f.body?.trim())
    : kind === 'video' || kind === 'reel' ? !!f.media_url
    : kind === 'photo' ? !!(f.media_url || f.media_urls?.length)
    : !!(f.body?.trim() || f.media_url || f.media_urls?.length || f.link_url?.trim());
  const audience = (
    <select value={f.audience} onChange={(e) => set('audience', e.target.value)}>
      <option value="public">🌍 সবার জন্য</option>
      <option value="friends">👥 বন্ধুদের জন্য</option>
      <option value="private">🔒 শুধু আমি</option>
    </select>
  );
  const fileInput = (accept: string, label: string) => (
    <label className="btn grey" style={{ display: 'inline-block' }}>{label}
      <input type="file" accept={accept} style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} />
    </label>
  );
  return (
    <div className="card">
      {kind === 'news' && <>
        <h3>📰 খবর আপলোড</h3>
        <input placeholder="শিরোনাম (Headline) *" value={f.headline || ''} onChange={(e) => set('headline', e.target.value)} />
        <div className="grid2">
          <select value={f.category || ''} onChange={(e) => set('category', e.target.value)}>
            <option value="">ক্যাটাগরি বেছে নিন</option>
            {['সীমান্ত', 'জাতীয়', 'আন্তর্জাতিক', 'রাজনীতি', 'অর্থনীতি', 'খেলা', 'বিনোদন', 'শিক্ষা', 'স্বাস্থ্য', 'ধর্ম', 'অপরাধ', 'অন্যান্য'].map((c) => <option key={c}>{c}</option>)}
          </select>
          <input placeholder="জায়গা (Place)" value={f.place || ''} onChange={(e) => set('place', e.target.value)} />
        </div>
        <textarea placeholder="বিস্তারিত খবর লিখুন…" value={f.body || ''} onChange={(e) => set('body', e.target.value)} />
        {fileInput('image/*', '🖼 খবরের ছবি দিন')}
      </>}
      {(kind === 'video' || kind === 'reel') && <>
        <h3>{kind === 'reel' ? '🎬 রিল আপলোড' : '📺 ভিডিও আপলোড'}</h3>
        {fileInput('video/*', '🎥 ভিডিও বেছে নিন *')}
        {preview && <video className="post-media" src={preview} controls playsInline style={{ marginTop: 8 }} />}
        <input placeholder="শিরোনাম" value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
        <textarea placeholder="বিবরণ" value={f.description || ''} onChange={(e) => set('description', e.target.value)} />
        <input placeholder="হ্যাশট্যাগ (#jagosimanto #খবর)" value={f.hashtags || ''} onChange={(e) => set('hashtags', e.target.value)} />
      </>}
      {kind === 'photo' && <>
        <h3>🖼 ছবি আপলোড</h3>
        <div className="row">{fileInput('image/*', '🖼 একটা ছবি')}
          <label className="btn grey" style={{ display: 'inline-block' }}>🖼🖼 একাধিক ছবি
            <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => pickMany(e.target.files)} /></label></div>
        {previews.length > 1
          ? <div className="gallery" style={{ marginTop: 8 }}>{previews.map((u) => <img key={u} loading="lazy" src={u} alt="" />)}</div>
          : preview && <img className="post-media" loading="lazy" src={preview} alt="" style={{ marginTop: 8 }} />}
        <textarea placeholder="ছবি সম্পর্কে লিখুন…" value={f.body || ''} onChange={(e) => set('body', e.target.value)} />
      </>}
      {kind === 'post' && <>
        <textarea placeholder="কী ভাবছেন? লিখুন…" value={f.body || ''} onChange={(e) => set('body', e.target.value)} />
        <div className="row">{fileInput('image/*', '🖼 ছবি')}{fileInput('video/*', '🎥 ভিডিও')}
          <label className="btn grey" style={{ display: 'inline-block' }}>🖼🖼 একাধিক ছবি
            <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => pickMany(e.target.files)} /></label>
          <EmojiPicker onPick={(e) => set('body', (f.body || '') + e)} /></div>
        {previews.length > 1 && <div className="gallery" style={{ marginTop: 8 }}>
          {previews.map((u) => <img key={u} loading="lazy" src={u} alt="" />)}</div>}
        <div className="row" style={{ marginTop: 6 }}>
          <input placeholder="🔗 লিংক পোস্ট (https://…)" value={f.link_url || ''} onChange={(e) => set('link_url', e.target.value)} style={{ flex: 1 }} />
          <button type="button" className="btn small grey" disabled={busy} onClick={fetchLink}>লিংকের তথ্য আনুন</button></div>
        {f.link_title && <div className="linkcard">
          {f.link_image && <img loading="lazy" src={f.link_image} alt="" />}
          <span style={{ minWidth: 0 }}><b>{f.link_title}</b>
            {f.link_description && <span className="muted" style={{ display: 'block' }}>{f.link_description}</span>}</span></div>}
        {preview && (f.media_kind === 'video'
          ? <video className="post-media" src={preview} controls style={{ marginTop: 8 }} />
          : <img loading="lazy" className="post-media" src={preview} alt="" style={{ marginTop: 8 }} />)}
      </>}
      {kind !== 'news' && <details style={{ marginTop: 8 }}><summary>➕ আরও অপশন (অনুভূতি, জায়গা, ভোট, খসড়া, সময় নির্ধারণ)</summary>
        <div className="grid2">
          <input placeholder="অনুভূতি (যেমন: খুশি 😊)" value={f.feeling || ''} onChange={(e) => set('feeling', e.target.value)} />
          <input placeholder="চেক-ইন জায়গা 📍" value={f.checkin || ''} onChange={(e) => set('checkin', e.target.value)} />
        </div>
        {kind === 'post' && <div className="row"><span className="muted">রঙিন পটভূমি:</span>
          {['', '#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00'].map((c) => (
            <button key={c || 'none'} type="button" onClick={() => set('bg_color', c)}
              style={{ width: 30, height: 30, borderRadius: '50%', background: c || 'var(--surface)', border: f.bg_color === c ? '3px solid var(--accent)' : '1px solid var(--border)' }} />))}
        </div>}
        {(kind === 'video' || kind === 'reel') && <>
          <input placeholder="ক্যাপশন (Captions)" value={f.captions || ''} onChange={(e) => set('captions', e.target.value)} />
          <div className="row">
            <label className="btn small grey">SD ভিডিও<input type="file" accept="video/*" style={{ display: 'none' }}
              onChange={(e) => pickQuality('sd', e.target.files?.[0])} /></label>
            <label className="btn small grey">HD ভিডিও<input type="file" accept="video/*" style={{ display: 'none' }}
              onChange={(e) => pickQuality('hd', e.target.files?.[0])} /></label>
            <label className="btn small grey">💬 ক্যাপশন ফাইল (.vtt)<input type="file" accept=".vtt,text/vtt" style={{ display: 'none' }}
              onChange={(e) => pickField('caption_vtt_url', e.target.files?.[0])} /></label>
            <label className="btn small grey">🖼 কভার ছবি<input type="file" accept="image/*" style={{ display: 'none' }}
              onChange={(e) => pickField('cover_url', e.target.files?.[0])} /></label>
          </div>
          {(f.quality_urls?.sd || f.quality_urls?.hd || f.caption_vtt_url || f.cover_url) &&
            <p className="muted">{[f.quality_urls?.sd && 'SD ✅', f.quality_urls?.hd && 'HD ✅', f.caption_vtt_url && 'ক্যাপশন ফাইল ✅', f.cover_url && 'কভার ✅'].filter(Boolean).join(' · ')}</p>}
          <div className="grid2">
            <input placeholder="✂️ শুরু (সেকেন্ড)" type="number" min="0" value={f.trim_start ?? ''} onChange={(e) => set('trim_start', e.target.value)} />
            <input placeholder="✂️ শেষ (সেকেন্ড)" type="number" min="0" value={f.trim_end ?? ''} onChange={(e) => set('trim_end', e.target.value)} />
          </div>
        </>}
        {kind === 'post' && <>
          <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={!!f._poll}
            onChange={(e) => set('_poll', e.target.checked)} /> 📊 ভোট (Poll) যোগ করুন</label>
          {f._poll && <><input placeholder="ভোটের প্রশ্ন" value={f._pollq || ''} onChange={(e) => set('_pollq', e.target.value)} />
            <input placeholder="অপশনগুলো কমা দিয়ে (যেমন: হ্যাঁ, না, জানি না)" value={f._pollopts || ''} onChange={(e) => set('_pollopts', e.target.value)} /></>}
        </>}
        <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={!!f.draft}
          onChange={(e) => set('draft', e.target.checked)} /> 📝 খসড়া (draft) হিসেবে সেভ করুন</label>
        <label className="muted">⏰ পরে প্রকাশের সময় (ঐচ্ছিক)</label>
        <input type="datetime-local" value={f.scheduled_at || ''} onChange={(e) => set('scheduled_at', e.target.value)} />
      </details>}
      {(kind === 'news' || kind === 'post') && <div style={{ marginTop: 8 }}>
        <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={!!f.comment_approval}
          onChange={(e) => set('comment_approval', e.target.checked)} /> ⏳ মন্তব্য অনুমোদন লাগবে (আপনি অনুমোদন না দিলে মন্তব্য দেখাবে না)</label>
        <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={!!f.age_gate}
          onChange={(e) => set('age_gate', e.target.checked)} /> 🔞 শুধু প্রাপ্তবয়স্কদের জন্য (18+)</label>
      </div>}
      <div style={{ marginTop: 10, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 12 }}>
        <b style={{ fontSize: 16 }}>🌍 বাইরে ছড়ানো</b>
        <span className="muted" style={{ display: 'block', fontSize: 13, marginBottom: 6 }}>
          চালু থাকলে জাগো সীমান্তের ওই অ্যাকাউন্টেও প্রকাশ হবে (আপনার নামসহ); বন্ধ থাকলে শুধু এখানে।
          সাধারণ ব্যবহারকারীর পোস্ট মালিকের অনুমতির পর বাইরে যাবে।</span>
        {SPREAD_PLATFORMS.filter(([, , kinds]) => kinds.includes(kind === 'post' && f.media_kind === 'video' ? 'video' : kind === 'post' && f.media_kind === 'image' ? 'photo' : kind)).map(([id, label]) => (
          <label key={id} className="row" style={{ padding: '7px 0', cursor: 'pointer', fontSize: 16, minHeight: 44 }}>
            <input type="checkbox" style={{ width: 22, height: 22, flexShrink: 0 }} checked={!!f.spread?.[id]}
              onChange={(e) => { set('spread', { ...f.spread, [id]: e.target.checked });
                localStorage.setItem('js_spread_' + id, e.target.checked ? '1' : '0');
                if (id === 'facebook') localStorage.setItem('js_fb_crosspost', e.target.checked ? '1' : '0'); }} />
            <span style={{ minWidth: 0 }}><b>{label}</b></span>
          </label>))}
      </div>
      <div className="row" style={{ marginTop: 8 }}>{audience}
        <button className="btn" disabled={busy || !hasContent} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : 'প্রকাশ করুন'}</button></div>
    </div>
  );
}

/* Facebook-style loading skeleton (grey shimmer post cards, no spinner text). */
export function SkeletonPosts({ n = 3 }: { n?: number }) {
  return <div aria-busy="true" aria-label="লোড হচ্ছে">{Array.from({ length: n }).map((_, i) => (
    <div key={i} className="card fb-skel"><div className="fb-skel-head"><span className="fb-skel-ava" /><span className="fb-skel-lines"><i /><i className="short" /></span></div><div className="fb-skel-bar" /><div className="fb-skel-bar short" /><div className="fb-skel-media" /></div>))}</div>;
}
