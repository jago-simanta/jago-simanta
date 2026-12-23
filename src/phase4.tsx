import React, { useEffect, useRef, useState } from 'react';
import { api, uploadFile, setToken } from './api';
import { AudienceSheet, AUDIENCE_LABEL } from './fbsheets';
import { currentLang, t } from './i18n';

// Phase 4: explore, live, fundraisers, favorites, contacts/birthdays, shop, orders,
// account security, recovery, rich stories, video tools, messenger tools, marketplace/ads/
// creator extras, recommendations, PWA install, keyboard shortcuts.
// Honest labels: no fake counts/money/viewers; config-required things say so plainly.

export const toast4 = (msg: string) => window.dispatchEvent(new CustomEvent('js-toast', { detail: msg }));
export const err4 = (e: any) => toast4(e?.message || 'সমস্যা হয়েছে');
const act = async (fn: () => Promise<any>, ok?: string) => {
  try { const r = await fn(); if (ok) toast4(ok); return r; } catch (e) { err4(e); return null; }
};
const dt = (s: any) => (s ? new Date(String(s).endsWith('Z') || String(s).includes('+') ? s : s + 'Z').toLocaleString('bn-BD') : '');
export const arr = (v: any): any[] => (Array.isArray(v) ? v : v ? [v] : []);
export const parseJson = (v: any, fallback: any) => {
  if (v == null) return fallback;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fallback; }
};
const Empty4 = ({ text }: { text: string }) => <div className="card empty">{text}</div>;
const Avatar4 = ({ user, size = 36 }: any) => user?.avatar_url
  ? <img className="avatar" loading="lazy" style={{ width: size, height: size }} src={user.avatar_url} alt="" />
  : <span className="avatar" style={{ width: size, height: size }}>{(user?.name || '?').slice(0, 1)}</span>;

/* ---------------- Emoji / sticker picker (original built-in set) ---------------- */
export const EMOJIS = ['😊', '😂', '❤️', '👍', '🙏', '🌸', '🎉', '🔥', '😮', '😢', '😡', '🥰', '👏', '💚', '⭐', '📰', '📍', '✅', '🤲', '🌙', '☀️', '🐟', '🌾', '🚣', '🏝️', '🕌', '🇧🇩', '💬', '📸', '🎬'];
export const STICKERS = ['🌸', '💚', '🎉', '⭐', '🔥', '👏', '🤲', '🇧🇩', '🌾', '🐟', '🕌', '❤️', '😂', '🥰', '🙏', '✅'];
export function EmojiPicker({ onPick, stickers }: { onPick: (e: string) => void; stickers?: boolean }) {
  const [open, setOpen] = useState(false);
  return <span style={{ position: 'relative', display: 'inline-block' }}>
    <button type="button" className="btn small grey" title={stickers ? 'স্টিকার বেছে নিন' : 'ইমোজি বেছে নিন'} onClick={() => setOpen(!open)}>{stickers ? '🌸 স্টিকার' : '😊'}</button>
    {open && <span className="emojipop">
      {(stickers ? STICKERS : EMOJIS).map((e) => (
        <button key={e} type="button" className="emojibtn" onClick={() => { onPick(e); setOpen(false); }}>{e}</button>))}
    </span>}
  </span>;
}

/* ---------------- Favorite button ---------------- */
export function FavoriteButton({ type, refId }: { type: string; refId: number }) {
  const [on, setOn] = useState(false);
  return <button title="পছন্দের তালিকায় রাখুন" onClick={async () => {
    const r = await act(() => api('/favorites', 'POST', { type, ref_id: refId }));
    if (r) { const v = r.favorite ?? r.favorited ?? !on; setOn(!!v); toast4(v ? '⭐ পছন্দে যোগ হয়েছে' : 'পছন্দ থেকে সরানো হয়েছে'); }
  }}>{on ? '⭐ পছন্দে আছে' : '⭐ পছন্দ'}</button>;
}

/* ---------------- Video player: quality, captions, trim, cover, remix ---------------- */
export function VideoPlayer({ post, me, onChange }: any) {
  const q = parseJson(post.quality_urls, {}) || {};
  const [src, setSrc] = useState(post.media_url);
  const [capOn, setCapOn] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => setSrc(post.media_url), [post.media_url]);
  const switchQ = (url: string, label: string) => {
    const v = ref.current; const t = v?.currentTime || 0; const wasPlaying = v && !v.paused;
    setSrc(url); toast4(label + ' কোয়ালিটি');
    setTimeout(() => { if (ref.current) { ref.current.currentTime = t; if (wasPlaying) ref.current.play().catch(() => {}); } }, 60);
  };
  const remix = async () => {
    const body = prompt('রিমিক্সে আপনার কথা লিখুন (মূল ভিডিওর উত্তরে আপনার পোস্ট যাবে)');
    if (body === null) return;
    const r = await act(() => api('/posts', 'POST', { type: 'video', body, title: 'রিমিক্স: ' + (post.title || ''), remix_of_id: post.id, media_url: post.media_url, media_kind: 'video', audience: 'public' }), '✅ রিমিক্স পোস্ট হয়েছে');
    if (r && onChange) onChange();
  };
  return <div>
    <video ref={ref} className="post-media" src={src} controls playsInline preload={(() => { try { return localStorage.getItem('js_data_saver') === '1' ? 'none' : 'metadata'; } catch { return 'metadata'; } })()}
      poster={post.cover_url || undefined}
      onLoadedMetadata={(e: any) => { if (post.trim_start) e.target.currentTime = Number(post.trim_start); }}
      onTimeUpdate={(e: any) => { if (post.trim_end && e.target.currentTime >= Number(post.trim_end)) { e.target.pause(); e.target.currentTime = Number(post.trim_start || 0); } }}>
      {post.caption_vtt_url && capOn && <track kind="captions" src={post.caption_vtt_url} srcLang="bn" label="বাংলা" default />}
    </video>
    <div className="row" style={{ marginTop: 6 }}>
      {(q.sd || q.hd) && <>
        <span className="muted">কোয়ালিটি:</span>
        {q.sd && <button className={'btn small ' + (src === q.sd ? 'green' : 'grey')} title="SD কোয়ালিটি" onClick={() => switchQ(q.sd, 'SD')}>SD</button>}
        {q.hd && <button className={'btn small ' + (src === q.hd ? 'green' : 'grey')} title="HD কোয়ালিটি" onClick={() => switchQ(q.hd, 'HD')}>HD</button>}
        <button className={'btn small ' + (src === post.media_url ? 'green' : 'grey')} onClick={() => switchQ(post.media_url, 'মূল')}>মূল</button>
      </>}
      {post.caption_vtt_url && <button className={'btn small ' + (capOn ? 'green' : 'grey')} title="ক্যাপশন চালু/বন্ধ" onClick={() => setCapOn(!capOn)}>💬 ক্যাপশন {capOn ? 'বন্ধ করুন' : 'চালু করুন'}</button>}
      {(post.trim_start || post.trim_end) ? <span className="pill">✂️ {post.trim_start || 0}–{post.trim_end || 'শেষ'} সেকেন্ড</span> : null}
      {post.remix_of_id ? <span className="pill">🎛 রিমিক্স (মূল পোস্ট #{post.remix_of_id})</span> : null}
      {me && post.author_id !== me.id && <button className="btn small grey" title="এই ভিডিওর উত্তরে রিমিক্স পোস্ট করুন" onClick={remix}>🎛 রিমিক্স করুন</button>}
    </div>
  </div>;
}

export function ChannelSubscribe({ userId, me }: any) {
  const [sub, setSub] = useState<boolean | null>(null);
  if (!me || me.id === userId) return null;
  return <button className="btn small" title="এই চ্যানেল সাবস্ক্রাইব করুন" onClick={async () => {
    const r = await act(() => api(`/channels/${userId}/subscribe`, 'POST', {}));
    if (r) { const v = r.subscribed ?? r.subscription ?? !sub; setSub(!!v); toast4(v ? '🔔 চ্যানেল সাবস্ক্রাইব হয়েছে' : 'সাবস্ক্রিপশন বাতিল'); }
  }}>{sub ? '🔔 সাবস্ক্রাইব করা' : '📺 চ্যানেল সাবস্ক্রাইব'}</button>;
}

export function WatchTrending({ me, go }: any) {
  const [items, setItems] = useState<any[] | null>(null);
  const [subs, setSubs] = useState<any[]>([]);
  useEffect(() => {
    api('/watch/trending').then((r: any) => setItems(r.posts || r.videos || r.trending || [])).catch(() => setItems([]));
    if (me) api('/channels/subscriptions').then((r: any) => setSubs(r.channels || r.subscriptions || [])).catch(() => {});
  }, [me]);
  return <div>
    <div className="card"><h3>🔥 ট্রেন্ডিং ভিডিও</h3>
      {items === null && <p className="muted">লোড হচ্ছে…</p>}
      {items?.length === 0 && <p className="muted">এখনো ট্রেন্ডিং ভিডিও নেই — ভিডিও আপলোড হলে এখানে আসবে।</p>}
      <div className="storyrow">{(items || []).slice(0, 10).map((p: any) => (
        <div key={p.id} className="trendcard" onClick={() => go && go('watch')}>
          {(p.cover_url || p.media_url) && <video src={p.media_url} poster={p.cover_url || undefined} preload="metadata" muted playsInline />}
          <b>{p.title || p.headline || 'ভিডিও'}</b>
          <div className="muted">{p.author?.name || p.author_name || ''} · 👁 {p.views ?? 0}</div>
        </div>))}</div>
    </div>
    {me && <div className="card"><h3>📺 আমার সাবস্ক্রিপশন ({subs.length})</h3>
      {subs.length === 0 && <p className="muted">কোনো চ্যানেল সাবস্ক্রাইব করা নেই। ভিডিওর পাশে "চ্যানেল সাবস্ক্রাইব" চাপুন।</p>}
      {subs.map((c: any) => <div key={c.id || c.user_id} className="row" style={{ padding: '4px 0' }}>
        <Avatar4 user={c} size={30} /><b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go && go('profile', c.user_id || c.id)}>{c.name || c.channel_name}</b>
        <span className="muted">{c.subscriber_count != null ? c.subscriber_count + ' সাবস্ক্রাইবার' : ''}</span></div>)}
    </div>}
  </div>;
}

/* ---------------- Explore ---------------- */
export function ExploreView({ me, go }: any) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/explore').then(setData).catch((e) => { setErr(e.message); setData({}); }); }, []);
  if (!data) return <Empty4 text="লোড হচ্ছে…" />;
  const posts = data.posts || data.trending_posts || data.trending || [];
  const tags = data.hashtags || data.trending_hashtags || [];
  const groups = data.groups || [];
  const pages = data.pages || [];
  const live = data.live || data.live_rooms || [];
  const recs = data.recommendations || [];
  return <div>
    <div className="card"><h2>🧭 এক্সপ্লোর</h2>
      <p className="muted">এখানে আসল ট্রেন্ডিং পোস্ট, হ্যাশট্যাগ, গ্রুপ, পেজ ও লাইভ — কোনো ভুয়া সংখ্যা নয়।</p>
      {err && <p className="muted">⚠️ {err}</p>}</div>
    <div className="card"><h3>🔥 ট্রেন্ডিং হ্যাশট্যাগ</h3>
      {tags.length === 0 && <p className="muted">এখনো হ্যাশট্যাগ নেই।</p>}
      <div className="row">{tags.map((t: any, i: number) => <button key={i} className="btn small grey" onClick={() => go('search')}>#{t.tag || t.name || t} {t.count != null ? `(${t.count})` : ''}</button>)}</div></div>
    <div className="card"><h3>🔴 এখন লাইভ ({live.length})</h3>
      {live.length === 0 && <p className="muted">এখন কেউ লাইভে নেই।</p>}
      {live.map((l: any) => <div key={l.id} className="row"><b style={{ flex: 1 }}>{l.title}</b>
        <span className="muted">{l.host_name || l.author_name || ''} · 👁 {l.viewer_count ?? l.viewers ?? 0}</span>
        <button className="btn small" onClick={() => go('live')}>দেখুন</button></div>)}
      <button className="btn small green" style={{ marginTop: 8 }} onClick={() => go('live')}>🔴 লাইভে যান</button></div>
    <div className="card"><h3>📈 ট্রেন্ডিং পোস্ট</h3>
      {posts.length === 0 && <p className="muted">এখনো পোস্ট নেই।</p>}
      {posts.map((p: any) => <div key={p.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
        <b>{p.headline || p.title || (p.body || '').slice(0, 80) || 'পোস্ট'}</b>
        <div className="muted">{p.author?.name || p.author_name || ''} · ❤️ {p.reaction_total ?? 0} · 💬 {p.comment_count ?? 0} · 👁 {p.views ?? 0}</div></div>)}</div>
    {recs.length > 0 && <div className="card"><h3>⭐ আপনার জন্য প্রস্তাবিত</h3>
      {recs.map((p: any) => <div key={p.id} style={{ padding: '6px 0' }}><b>{p.headline || p.title || (p.body || '').slice(0, 80)}</b>
        <div className="muted">{p.author?.name || p.author_name || ''}</div></div>)}</div>}
    <div className="grid2">
      <div className="card"><h3>👨‍👩‍👧 গ্রুপ</h3>
        {groups.length === 0 && <p className="muted">গ্রুপ নেই।</p>}
        {groups.map((g: any) => <div key={g.id} className="row"><b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go('groups', g.id)}>{g.name}</b>
          <span className="muted">{g.member_count ?? ''} সদস্য</span></div>)}</div>
      <div className="card"><h3>🚩 পেজ</h3>
        {pages.length === 0 && <p className="muted">পেজ নেই।</p>}
        {pages.map((p: any) => <div key={p.id} className="row"><b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go('pages', p.id)}>{p.name}</b>
          <span className="muted">{p.follower_count ?? ''} ফলোয়ার</span></div>)}</div>
    </div>
  </div>;
}

/* ---------------- Live ---------------- */
export function LiveView({ me, go }: any) {
  const [rooms, setRooms] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState('public');
  const [audSheet, setAudSheet] = useState(false);
  const [eligibility, setEligibility] = useState<any>(null);
  const [muted, setMuted] = useState(false);
  const [active, setActive] = useState<any>(null);
  const [chat, setChat] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [camOn, setCamOn] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [scheduled, setScheduled] = useState<any[]>([]);
  const [sched, setSched] = useState({ title: '', scheduled_at: '' });
  const [slowSec, setSlowSec] = useState('0');
  const loadScheduled = () => api('/live/scheduled').then((r: any) => setScheduled(r.scheduled || [])).catch(() => setScheduled([]));
  useEffect(() => { loadScheduled(); }, []);
  useEffect(() => {
    if (!active) { setDetail(null); return; }
    const pull = () => api(`/live/${active.id}`).then((r: any) => setDetail(r.live || r)).catch(() => {});
    pull(); const t = setInterval(pull, 5000); return () => clearInterval(t);
  }, [active?.id]);
  const reactLive = async (reaction: string) => {
    if (!active) return;
    const r = await act(() => api(`/live/${active.id}/react`, 'POST', { reaction }));
    if (r) api(`/live/${active.id}`).then((x: any) => setDetail(x.live || x)).catch(() => {});
  };
  const pinChat = async (chatId: number) => {
    if (!active) return;
    if (await act(() => api(`/live/${active.id}/chat/${chatId}/pin`, 'POST', {}), '📌 চ্যাট পিন হয়েছে'))
      api(`/live/${active.id}`).then((x: any) => setDetail(x.live || x)).catch(() => {});
  };
  const deleteChat = async (chatId: number) => {
    if (!active || !confirm('এই চ্যাট বার্তা মুছে ফেলবেন?')) return;
    if (await act(() => api(`/live/${active.id}/chat/${chatId}`, 'DELETE'), 'চ্যাট মুছে ফেলা হয়েছে'))
      api(`/live/${active.id}/chat`).then((x: any) => setChat(x.messages || x.chat || [])).catch(() => {});
  };
  const setSlowMode = async () => {
    if (!active) return;
    if (await act(() => api(`/live/${active.id}/slow-mode`, 'POST', { seconds: Number(slowSec) || 0 }), '🐌 স্লো মোড ঠিক হয়েছে'))
      api(`/live/${active.id}`).then((x: any) => setDetail(x.live || x)).catch(() => {});
  };
  const scheduleLive = async () => {
    if (!sched.title.trim() || !sched.scheduled_at) { toast4('শিরোনাম ও সময় দুটোই দিন'); return; }
    if (await act(() => api('/live/schedule', 'POST', { ...sched, description: description.trim(), audience }), '🗓 লাইভের সময় ঠিক হয়েছে')) {
      setSched({ title: '', scheduled_at: '' }); loadScheduled();
    }
  };
  const reactionList: [string, number][] = (() => {
    const r = detail?.reactions;
    if (!r) return [];
    if (Array.isArray(r)) return r.map((x: any) => [x.reaction || x.type || '❤️', x.count ?? x.c ?? 0]);
    return Object.entries(r).map(([k, v]: any) => [k, typeof v === 'number' ? v : v?.count ?? 0]);
  })();
  const pinnedChat = detail?.pinned_chat;
  const isHost = !!(me && active && (active.host_id === me.id || active.author_id === me.id || detail?.host?.id === me.id || detail?.host_id === me.id));
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const load = () => api('/live').then((r: any) => { setRooms(r.rooms || r.live || []); if (r.eligibility) setEligibility(r.eligibility); }).catch(err4);
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!active) return;
    const pull = () => api(`/live/${active.id}/chat`).then((r: any) => setChat(r.messages || r.chat || [])).catch(() => {});
    pull(); const t = setInterval(pull, 3000); return () => clearInterval(t);
  }, [active?.id]);
  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);
  const camera = async () => {
    if (camOn) { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamOn(false); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = s; setCamOn(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = s; }, 50);
    } catch { toast4('ক্যামেরা চালু করা যায়নি — ব্রাউজারে অনুমতি দিন'); }
  };
  const create = async () => {
    if (title.trim().length < 2) { toast4('লাইভের শিরোনাম দিন'); return; }
    const r = await act(() => api('/live', 'POST',
      { title: title.trim(), description: description.trim(), audience }),
      '🔴 লাইভ রুম তৈরি হয়েছে');
    if (r) {
      if (r.eligibility) setEligibility(r.eligibility);
      load(); if (r.room || r.live) setActive(r.room || r.live);
    }
  };
  const toggleMute = () => {
    const next = !muted; setMuted(next);
    streamRef.current?.getAudioTracks().forEach((tr) => { tr.enabled = !next; });
  };
  const join = async (room: any) => {
    const r = await act(() => api(`/live/${room.id}/join`, 'POST', {}), 'লাইভে যোগ দিয়েছেন');
    setActive({ ...room, ...(r?.room || {}), viewer_count: r?.viewer_count ?? room.viewer_count });
    load();
  };
  const leave = async () => { if (active) await act(() => api(`/live/${active.id}/leave`, 'POST', {})); setActive(null); load(); };
  const end = async () => { if (active && await act(() => api(`/live/${active.id}/end`, 'POST', {}), 'লাইভ শেষ হয়েছে')) { setActive(null); load(); } };
  const sendChat = async () => {
    if (!msg.trim() || !active) return;
    const r = await act(() => api(`/live/${active.id}/chat`, 'POST', { body: msg }));
    if (r) { setMsg(''); api(`/live/${active.id}/chat`).then((x: any) => setChat(x.messages || x.chat || [])).catch(() => {}); }
  };
  return <div>
    <div className="card live-producer">
      <h2>🔴 {t(currentLang(), 'liveProducer')}</h2>
      <p className="muted">⚠️ আসল ভিডিও সম্প্রচার এখনো যুক্ত নয় — স্ট্রিমিং সার্ভার (config) লাগবে।
        এখন লাইভ রুম + নিজের ক্যামেরা প্রিভিউ + চ্যাট + আসল দর্শক সংখ্যা কাজ করে।
        ভুয়া দর্শক/ভুয়া সম্প্রচার দেখানো হয় না।</p>
      {me && eligibility && (
        <div className="live-eligibility" aria-label="লাইভের যোগ্যতা">
          <b>লাইভের যোগ্যতা (ফেসবুকের নিয়ম অনুযায়ী)</b>
          <div>{eligibility.account_age_days >= eligibility.account_age_required ? '✅' : '⬜'}
            {' '}অ্যাকাউন্টের বয়স {eligibility.account_age_days} দিন
            (লাগবে {eligibility.account_age_required} দিন)</div>
          <div>{eligibility.followers >= eligibility.followers_required ? '✅' : '⬜'}
            {' '}ফলোয়ার {eligibility.followers} জন
            (লাগবে {eligibility.followers_required} জন)</div>
          <div className="muted">{eligibility.eligible
            ? '✅ যোগ্যতা পূরণ হয়েছে।'
            : 'যোগ্যতা এখনো পূরণ হয়নি — তবু আমাদের লাইভ রুম/চ্যাট খুলতে পারবেন; আসল সম্প্রচার স্ট্রিমিং সার্ভার যুক্ত হলে যোগ্যতা অনুযায়ী চালু হবে।'}</div>
        </div>)}
      {me ? <div>
        <label className="fb-fieldlabel">{t(currentLang(), 'title')} *</label>
        <input placeholder="লাইভের শিরোনাম" value={title}
          onChange={(e) => setTitle(e.target.value)} />
        <label className="fb-fieldlabel">{t(currentLang(), 'description')}</label>
        <textarea placeholder="লাইভে কী হবে, লিখুন…" value={description} rows={3}
          onChange={(e) => setDescription(e.target.value)} />
        <label className="fb-fieldlabel">👁 {t(currentLang(), 'chooseAudience')}</label>
        <button type="button" className="fb-privacyrow" onClick={() => setAudSheet(true)}>
          <span className="fb-setic">👁</span>
          <span style={{ flex: 1 }}>{AUDIENCE_LABEL[audience] || audience}</span>
          <span className="fb-chev">›</span>
        </button>
        <div className="live-preview">
          {camOn
            ? <video ref={videoRef} autoPlay muted playsInline />
            : <div className="live-preview-empty">
                <span style={{ fontSize: 44 }}>📷</span>
                <b>ক্যামেরা প্রিভিউ</b>
                <span>ক্যামেরা চালু করলে এখানে নিজেকে দেখবেন</span>
              </div>}
          <span className="live-preview-badge">🔴 LIVE</span>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn small grey" title="নিজের ক্যামেরা প্রিভিউ" onClick={camera}>
            {camOn ? '📷 ক্যামেরা বন্ধ করুন' : '📷 ক্যামেরা প্রিভিউ চালু করুন'}</button>
          {camOn && <button className="btn small grey" onClick={toggleMute}>
            {muted ? '🎙 মাইক চালু করুন' : '🔇 মাইক বন্ধ করুন'}</button>}
        </div>
        <button className="fb-bigblue" style={{ marginTop: 12 }} onClick={create}>
          🔴 {t(currentLang(), 'goLive')}</button>
      </div>
        : <button className="btn" onClick={() => go('auth')}>লাইভ করতে লগইন করুন</button>}
      {me && <div style={{ marginTop: 12 }}>
        <h3>🗓 লাইভের সময় আগে থেকে ঠিক করুন</h3>
        <input placeholder="লাইভের শিরোনাম" value={sched.title} onChange={(e) => setSched({ ...sched, title: e.target.value })} />
        <input type="datetime-local" value={sched.scheduled_at} aria-label="লাইভের সময়"
          onChange={(e) => setSched({ ...sched, scheduled_at: e.target.value })} />
        <button className="btn small" onClick={scheduleLive}>সময় ঠিক করুন</button>
      </div>}
      {scheduled.length > 0 && <div style={{ marginTop: 10 }}>
        <h3>⏰ আসন্ন লাইভ ({scheduled.length})</h3>
        {scheduled.map((x: any) => <div key={x.id} style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
          🔴 <b>{x.title}</b> <span className="muted">{dt(x.scheduled_at)}{x.host_name || x.host?.name ? ' · ' + (x.host_name || x.host.name) : ''}</span>
        </div>)}
      </div>}
    </div>
    {active && <div className="card"><h3>🔴 {active.title}</h3>
      <div className="muted">👁 দর্শক: {detail?.viewers ?? active.viewer_count ?? active.viewers ?? 0} জন (আসল সংখ্যা) · {active.host_name || active.author_name || detail?.host?.name || ''}</div>
      <div className="reactions" style={{ marginTop: 8 }} aria-label="লাইভ রিঅ্যাকশন">
        {['❤️', '👍', '😆', '😮', '👏', '🌸'].map((r) => (
          <button key={r} onClick={() => me ? reactLive(r) : toast4('আগে লগইন করুন')}>{r}
            {reactionList.find(([k]) => k === r)?.[1] ? ' ' + reactionList.find(([k]) => k === r)![1] : ''}</button>))}
        {reactionList.filter(([k]) => !['❤️', '👍', '😆', '😮', '👏', '🌸'].includes(k)).map(([k, c]) => (
          <span key={k} className="pill">{k} {c}</span>))}
      </div>
      {pinnedChat && <div className="card" style={{ margin: '8px 0' }}>📌 <b>পিন করা:</b>{' '}
        {typeof pinnedChat === 'object' ? (pinnedChat.body || pinnedChat.text || '') : pinnedChat}
        {typeof pinnedChat === 'object' && (pinnedChat.sender_name || pinnedChat.author_name)
          ? <span className="muted"> — {pinnedChat.sender_name || pinnedChat.author_name}</span> : null}</div>}
      {detail?.slow_mode_seconds ? <div className="muted">🐌 স্লো মোড চালু: প্রতি {detail.slow_mode_seconds} সেকেন্ডে একটা বার্তা</div> : null}
      {isHost && <div className="row" style={{ marginTop: 6 }}>
        <span className="muted">🐌 স্লো মোড (সেকেন্ড, 0 = বন্ধ):</span>
        <input type="number" min="0" style={{ width: 90 }} value={slowSec} onChange={(e) => setSlowSec(e.target.value)} />
        <button className="btn small grey" onClick={setSlowMode}>ঠিক করুন</button>
      </div>}
      <div className="chatbox" style={{ height: '34vh' }}>
        {chat.length === 0 && <div className="empty">চ্যাটে প্রথম বার্তা পাঠান</div>}
        {chat.map((m: any) => <div key={m.id} className="row" style={{ padding: '3px 0' }}>
          <span style={{ flex: 1, minWidth: 0 }}><b>{m.sender_name || m.author_name || m.name}:</b> {m.body}</span>
          {isHost && m.id && <>
            <button className="btn small grey" title="পিন করুন" onClick={() => pinChat(m.id)}>📌</button>
            <button className="btn small grey" title="মুছুন" onClick={() => deleteChat(m.id)}>🗑</button>
          </>}
        </div>)}
      </div>
      {me && <div className="row"><input placeholder="চ্যাটে লিখুন…" value={msg} onChange={(e) => setMsg(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && sendChat()} style={{ flex: 1 }} />
        <EmojiPicker onPick={(e) => setMsg(msg + e)} />
        <button className="btn" onClick={sendChat}>পাঠান</button></div>}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn small grey" onClick={leave}>বেরিয়ে যান</button>
        {me && (active.host_id === me.id || active.author_id === me.id) && <button className="btn small" onClick={end}>⏹ লাইভ শেষ করুন</button>}
      </div></div>}
    <div className="card"><h3>এখন চলমান লাইভ ({rooms.length})</h3>
      {rooms.length === 0 && <p className="muted">এখন কেউ লাইভে নেই।</p>}
      {rooms.map((r: any) => <div key={r.id} className="row" style={{ padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
        <div style={{ flex: 1, minWidth: 0 }}><b>🔴 {r.title}</b>
          <div className="muted">{r.host?.name || r.host_name || r.author_name || ''} · 👁 {r.viewer_count ?? r.viewers ?? 0} দর্শক · {dt(r.created_at)}
            {r.audience && r.audience !== 'public' ? ' · ' + (AUDIENCE_LABEL[r.audience] || r.audience) : ''}</div>
          {r.description && <div className="muted">{r.description}</div>}</div>
        {me ? <button className="btn small green" onClick={() => join(r)}>যোগ দিন</button>
          : <button className="btn small grey" onClick={() => go('auth')}>লগইন করে যোগ দিন</button>}
      </div>)}
    </div>
    {audSheet && (
      <AudienceSheet value={audience} includeIds={[]} excludeIds={[]}
        onClose={() => setAudSheet(false)}
        onDone={(v) => {
          setAudience(v === 'close' || v === 'custom' || v === 'exclude' ? 'private' : v);
          setAudSheet(false);
        }} />)}
  </div>;
}

/* ---------------- Fundraisers ---------------- */
export function FundraisersView({ me, go }: any) {
  const [items, setItems] = useState<any[] | null>(null);
  const [f, setF] = useState<any>({ title: '', description: '', goal_amount: '' });
  const load = () => api('/fundraisers').then((r: any) => setItems(r.fundraisers || [])).catch((e) => { err4(e); setItems([]); });
  useEffect(() => { load(); }, []);
  const create = async () => {
    const r = await act(() => api('/fundraisers', 'POST', { ...f, goal_amount: Number(f.goal_amount) || 0 }), '✅ তহবিল সংগ্রহ তৈরি হয়েছে');
    if (r) { setF({ title: '', description: '', goal_amount: '' }); load(); }
  };
  const donate = async (id: number) => {
    const v = prompt('কত টাকা দিতে চান? (আসল পেমেন্ট এখনো যুক্ত নয় — শুধু ইচ্ছা রেকর্ড হবে)');
    if (!v) return;
    const r = await act(() => api(`/fundraisers/${id}/donate-intent`, 'POST', { amount: Number(v) }));
    if (r) toast4(r.note || 'আপনার দানের ইচ্ছা রেকর্ড হয়েছে — টাকা কাটা হয়নি। পেমেন্ট মাধ্যম যুক্ত হলে আসল দান চালু হবে।');
  };
  return <div>
    <div className="card"><h2>💝 তহবিল সংগ্রহ (Fundraisers)</h2>
      <p className="muted">⚙️ আসল টাকা তোলার জন্য যাচাই করা পেমেন্ট মাধ্যম (bKash/Stripe মার্চেন্ট + KYC) যুক্ত করতে হবে (config-required)। ততদিন সংগৃহীত টাকা সত্যি ৳০ — কোনো ভুয়া সংখ্যা দেখানো হয় না, কারো টাকা কাটা হয় না।</p>
      {me ? <>
        <input placeholder="তহবিলের শিরোনাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <textarea placeholder="কেন টাকা দরকার, বিস্তারিত লিখুন…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <input placeholder="লক্ষ্য (টাকা)" type="number" value={f.goal_amount} onChange={(e) => setF({ ...f, goal_amount: e.target.value })} />
        <button className="btn" onClick={create}>তহবিল তৈরি করুন</button>
      </> : <button className="btn" onClick={() => go('auth')}>তহবিল তৈরি করতে লগইন করুন</button>}
    </div>
    {items === null && <Empty4 text="লোড হচ্ছে…" />}
    {items?.length === 0 && <Empty4 text="এখনো কোনো তহবিল সংগ্রহ নেই।" />}
    {(items || []).map((x: any) => {
      const raised = Number(x.raised_amount ?? x.raised ?? 0); const goal = Number(x.goal_amount ?? x.goal ?? 0);
      const pct = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
      return <div key={x.id} className="card"><h3>💝 {x.title}</h3>
        <p>{x.description}</p>
        <div className="muted">আয়োজক: {x.owner_name || x.author_name || ''} · {dt(x.created_at)}</div>
        <div style={{ height: 10, background: 'var(--btn)', borderRadius: 6, margin: '8px 0' }}>
          <div style={{ height: 10, width: pct + '%', background: 'var(--accent2)', borderRadius: 6 }} /></div>
        <b>সংগৃহীত: ৳{raised}</b> <span className="muted">/ লক্ষ্য ৳{goal} ({pct}%)</span>
        <div className="row" style={{ marginTop: 8 }}>
          {me && <button className="btn small green" onClick={() => donate(x.id)}>💝 দান করতে চাই</button>}
          <FavoriteButton type="fundraiser" refId={x.id} />
        </div>
        <p className="muted">দান বোতামে এখন শুধু ইচ্ছা রেকর্ড হয় — পেমেন্ট যুক্ত না হওয়া পর্যন্ত টাকা লেনদেন হয় না।</p>
      </div>;
    })}
  </div>;
}

/* ---------------- Favorites ---------------- */
export function FavoritesView({ me, go }: any) {
  const [items, setItems] = useState<any[] | null>(null);
  const load = () => api('/favorites').then((r: any) => setItems(r.favorites || r.items || [])).catch((e) => { err4(e); setItems([]); });
  useEffect(() => { load(); }, []);
  const label: any = { post: '📝 পোস্ট', product: '🛒 পণ্য', page: '🚩 পেজ', group: '👨‍👩‍👧 গ্রুপ', user: '👤 মানুষ', fundraiser: '💝 তহবিল', video: '📺 ভিডিও' };
  return <div><div className="card"><h2>⭐ পছন্দের তালিকা</h2>
    <p className="muted">পোস্ট, পণ্য, পেজে ⭐ পছন্দ চাপলে এখানে জমা হবে।</p></div>
    {items === null && <Empty4 text="লোড হচ্ছে…" />}
    {items?.length === 0 && <Empty4 text="পছন্দের তালিকা খালি।" />}
    {(items || []).map((x: any) => <div key={x.id} className="card row">
      {x.image_url && <img loading="lazy" src={x.image_url} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 10 }} />}
      <div style={{ flex: 1, minWidth: 0 }}><span className="pill">{label[x.type] || x.type}</span>{' '}
        <b>{x.title || x.name || x.headline || (x.body || '').slice(0, 70) || ('#' + (x.ref_id ?? x.id))}</b>
        <div className="muted">{x.price != null ? '৳' + x.price + ' · ' : ''}{dt(x.created_at)}</div></div>
      <button className="btn small grey" onClick={async () => {
        const r = await act(() => api('/favorites', 'POST', { type: x.type, ref_id: x.ref_id ?? x.id }), 'পছন্দ থেকে সরানো হয়েছে');
        if (r) load();
      }}>সরান</button>
    </div>)}
  </div>;
}

/* ---------------- Contacts + birthdays (right rail) ---------------- */
export function ContactsRail({ me, go }: any) {
  const [contacts, setContacts] = useState<any[] | null>(null);
  const [birthdays, setBirthdays] = useState<any[] | null>(null);
  useEffect(() => {
    if (!me) return;
    api('/contacts').then((r: any) => setContacts(r.contacts || r.users || [])).catch(() => setContacts([]));
    api('/birthdays/today').then((r: any) => setBirthdays(r.birthdays || r.users || [])).catch(() => setBirthdays([]));
  }, [me]);
  if (!me) return null;
  return <div>
    <div className="card"><h3>🎂 আজ জন্মদিন</h3>
      {birthdays === null && <p className="muted">লোড হচ্ছে…</p>}
      {birthdays?.length === 0 && <p className="muted">আজ কারো জন্মদিন নেই। (জন্মতারিখ দেওয়া থাকলেই এখানে আসবে)</p>}
      {(birthdays || []).map((u: any) => <div key={u.id} className="row" style={{ padding: '4px 0' }}>
        <Avatar4 user={u} size={30} /><b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go('profile', u.id)}>🎂 {u.name}</b>
        <button className="btn small grey" title="শুভেচ্ছা পাঠান" onClick={() => go('messenger', u.id)}>💬</button></div>)}
    </div>
    <div className="card"><h3>📇 যোগাযোগ (Contacts)</h3>
      {contacts === null && <p className="muted">লোড হচ্ছে…</p>}
      {contacts?.length === 0 && <p className="muted">যোগাযোগ তালিকা খালি — বন্ধু যোগ করলে এখানে আসবে।</p>}
      {(contacts || []).slice(0, 12).map((u: any) => <div key={u.id} className="row" style={{ padding: '4px 0' }}>
        <Avatar4 user={u} size={30} />
        <b style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => go('profile', u.id)}>{u.online ? '🟢 ' : ''}{u.name}</b>
        <button className="btn small grey" title="বার্তা পাঠান" onClick={() => go('messenger', u.id)}>💬</button></div>)}
    </div>
  </div>;
}

/* ---------------- Shop page ---------------- */
export function ShopView({ me, go, sellerId }: any) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!sellerId) return;
    api('/shops/' + sellerId).then(setData).catch((e) => { setErr(e.message); setData({}); });
  }, [sellerId]);
  if (!sellerId) return <Empty4 text="দোকান বেছে নিন — মার্কেটপ্লেসে পণ্যের নিচে দোকানের নামে চাপুন।" />;
  if (!data) return <Empty4 text="লোড হচ্ছে…" />;
  const shop = data.shop || data.seller || {};
  const products = data.products || shop.products || [];
  return <div>
    <button className="btn small grey" onClick={() => go('market')}>⬅ মার্কেটপ্লেস</button>
    <div className="card" style={{ marginTop: 10 }}>
      <h2>🏪 {shop.shop_name || shop.name || data.shop_name || 'দোকান'}</h2>
      {err && <p className="muted">⚠️ {err}</p>}
      <div className="muted">বিক্রেতা: {shop.seller_name || shop.owner_name || shop.name || ''}
        {shop.location ? ' · 📍' + shop.location : ''} · {products.length}টি পণ্য
        {shop.rating ? ' · ⭐ ' + Number(shop.rating).toFixed(1) : ''}</div>
      {shop.description && <p>{shop.description}</p>}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn small grey" onClick={() => go('profile', sellerId)}>👤 বিক্রেতার প্রোফাইল</button>
        {me && me.id !== sellerId && <button className="btn small green" onClick={() => go('messenger', sellerId)}>💬 বিক্রেতাকে বার্তা</button>}
        {me && <FavoriteButton type="shop" refId={sellerId} />}
      </div>
    </div>
    {products.length === 0 && <Empty4 text="এই দোকানে এখনো পণ্য নেই।" />}
    <div className="grid2">{products.map((p: any) => <ProductCard4 key={p.id} p={p} me={me} go={go} />)}</div>
  </div>;
}

export function ProductCard4({ p, me, go, children }: any) {
  const soldOut = p.quantity != null && Number(p.quantity) <= 0;
  const order = async () => {
    const note = prompt('বিক্রেতাকে বার্তা (ঐচ্ছিক)') || '';
    const r = await act(() => api(`/products/${p.id}/order`, 'POST', { note }));
    if (r) toast4(r.note || 'অর্ডার/জিজ্ঞাসা পাঠানো হয়েছে — টাকা কাটা হয়নি');
  };
  return <div className="card">
    {p.video_url ? <video className="post-media" src={p.video_url} controls playsInline preload="metadata" poster={p.image_url || undefined} />
      : p.image_url && <img className="post-media" loading="lazy" src={p.image_url} alt="" />}
    <h3>{p.title} {soldOut && <span className="pill" style={{ background: 'var(--accent)', color: '#fff' }}>বিক্রি শেষ (Sold out)</span>}</h3>
    <b style={{ color: 'var(--accent2)' }}>৳{p.price}</b>
    {p.quantity != null && !soldOut && <span className="muted"> · মজুত: {p.quantity}টি</span>}
    <p className="muted">{p.category} {p.location && '· 📍' + p.location}</p>
    <p>{p.description}</p>
    <div className="muted">{p.review_count ? '⭐ ' + p.rating + ' (' + p.review_count + ' রিভিউ)' : 'এখনো রিভিউ নেই'}</div>
    <div className="row" style={{ marginTop: 6 }}>
      {(p.shop_name || p.seller_name) && <button className="btn small grey" title="দোকান দেখুন" onClick={() => go('shop', p.seller_id)}>
        🏪 {p.shop_name || p.seller_name}</button>}
      {me && p.seller_id !== me.id && !soldOut && <button className="btn small" onClick={order}>অর্ডার/জিজ্ঞাসা করুন</button>}
      {me && p.seller_id === me.id && <span className="pill">আপনার পণ্য</span>}
    </div>
    {children}
  </div>;
}

/* ---------------- Orders ---------------- */
const ORDER_FLOW: [string, string][] = [
  ['pending', '⏳ অপেক্ষায়'], ['confirmed', '✅ নিশ্চিত'], ['shipped', '🚚 পাঠানো হয়েছে'],
  ['delivered', '📦 পৌঁছেছে'], ['cancelled', '❌ বাতিল'], ['refund_requested', '↩️ টাকা ফেরতের আবেদন'],
];
export const orderLabel = (s: string) => ORDER_FLOW.find(([v]) => v === s)?.[1] || s;
export function OrdersView({ me, go }: any) {
  const [data, setData] = useState<any>(null);
  const load = () => api('/orders/mine').then(setData).catch((e) => {
    // fall back to the older combined endpoint
    api('/orders').then(setData).catch(() => { err4(e); setData({ mine: [], received: [] }); });
  });
  useEffect(() => { load(); }, []);
  if (!data) return <Empty4 text="লোড হচ্ছে…" />;
  const mine = data.mine || data.orders || [];
  const received = data.received || [];
  const setStatus = async (id: number, status: string) => {
    const r = await act(() => api(`/orders/${id}/status`, 'POST', { status }), 'অর্ডারের অবস্থা বদল হয়েছে: ' + orderLabel(status));
    if (r) load();
  };
  const refund = async (id: number) => {
    const reason = prompt('টাকা ফেরত চাওয়ার কারণ লিখুন');
    if (!reason) return;
    const r = await act(() => api(`/orders/${id}/refund-request`, 'POST', { reason }));
    if (r) { toast4(r.note || '↩️ টাকা ফেরতের আবেদন পাঠানো হয়েছে'); load(); }
  };
  const Row = ({ o, seller }: any) => <div className="card">
    <div className="row"><b style={{ flex: 1, minWidth: 0 }}>{o.product_title || o.title || ('অর্ডার #' + o.id)}</b>
      <span className="pill">{orderLabel(o.status)}</span></div>
    <div className="muted">৳{o.price ?? o.total ?? ''} · {seller ? 'ক্রেতা: ' + (o.buyer_name || '') : 'বিক্রেতা: ' + (o.seller_name || '')} · {dt(o.created_at)}</div>
    {o.note && <div className="muted">বার্তা: {o.note}</div>}
    {o.refund_reason && <div className="muted">↩️ ফেরতের কারণ: {o.refund_reason}</div>}
    <div className="row" style={{ marginTop: 8 }}>
      {seller && o.status === 'pending' && <button className="btn small green" onClick={() => setStatus(o.id, 'confirmed')}>✅ নিশ্চিত করুন</button>}
      {seller && o.status === 'confirmed' && <button className="btn small green" onClick={() => setStatus(o.id, 'shipped')}>🚚 পাঠানো হয়েছে</button>}
      {seller && o.status === 'shipped' && <button className="btn small green" onClick={() => setStatus(o.id, 'delivered')}>📦 পৌঁছেছে</button>}
      {!['cancelled', 'delivered'].includes(o.status) && <button className="btn small grey" onClick={() => { if (confirm('অর্ডার বাতিল করবেন?')) setStatus(o.id, 'cancelled'); }}>বাতিল</button>}
      {!seller && o.status !== 'refund_requested' && <button className="btn small grey" onClick={() => refund(o.id)}>↩️ টাকা ফেরত চাই</button>}
    </div>
    <p className="muted">অনলাইন পেমেন্ট যুক্ত না হওয়া পর্যন্ত টাকা সরাসরি বিক্রেতার সাথে লেনদেন হয় — ফেরতের আবেদন রেকর্ড হিসেবে থাকে।</p>
  </div>;
  return <div>
    <div className="card"><h2>📦 আমার অর্ডার</h2>
      <button className="btn small grey" onClick={() => go('market')}>🛒 মার্কেটপ্লেসে যান</button></div>
    {mine.length === 0 && <Empty4 text="আপনার কোনো অর্ডার নেই।" />}
    {mine.map((o: any) => <Row key={o.id} o={o} />)}
    <div className="card"><h3>🏪 আমার কাছে আসা অর্ডার ({received.length})</h3></div>
    {received.length === 0 && <Empty4 text="আপনার কাছে কোনো অর্ডার আসেনি।" />}
    {received.map((o: any) => <Row key={'r' + o.id} o={o} seller />)}
  </div>;
}

/* ---------------- PWA install ---------------- */
export function InstallButton() {
  const [promptEv, setPromptEv] = useState<any>((window as any).__jsInstallPrompt || null);
  const [installed, setInstalled] = useState(window.matchMedia?.('(display-mode: standalone)').matches);
  useEffect(() => {
    const h = (e: any) => setPromptEv(e.detail || (window as any).__jsInstallPrompt);
    window.addEventListener('js-installable', h);
    return () => window.removeEventListener('js-installable', h);
  }, []);
  if (installed) return <p className="muted">📱 অ্যাপ হিসেবে ইনস্টল করা আছে ✅</p>;
  return <div>
    <button className="btn small green" title="ফোনে অ্যাপ হিসেবে ইনস্টল করুন" onClick={async () => {
      const ev = promptEv || (window as any).__jsInstallPrompt;
      if (!ev) { toast4('ব্রাউজারের মেনু (⋮) থেকে "Install app / হোম স্ক্রিনে যোগ করুন" চাপুন'); return; }
      ev.prompt();
      const choice = await ev.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') { setInstalled(true); toast4('🎉 ইনস্টল হচ্ছে'); }
    }}>📱 অ্যাপ ইনস্টল করুন</button>
    <p className="muted">ইনস্টল করলে হোম স্ক্রিন থেকে সরাসরি খুলবে, ইন্টারনেট ছাড়াও মূল পেজ দেখা যাবে।</p>
  </div>;
}

/* ---------------- Push notifications ---------------- */
const b64ToBytes = (s: string) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};
export function PushPanel() {
  const [state, setState] = useState('');
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  useEffect(() => {
    if (!supported) { setState('এই ব্রাউজারে পুশ নোটিফিকেশন চলে না।'); return; }
    navigator.serviceWorker.ready.then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setState(sub ? '✅ পুশ নোটিফিকেশন চালু আছে এই ডিভাইসে' : 'পুশ নোটিফিকেশন বন্ধ আছে'))
      .catch(() => setState('অবস্থা জানা যায়নি'));
  }, []);
  const subscribe = async () => {
    try {
      if (!window.isSecureContext) { toast4('পুশ নোটিফিকেশনের জন্য HTTPS (নিরাপদ) ঠিকানা লাগবে'); return; }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast4('নোটিফিকেশনের অনুমতি দেওয়া হয়নি'); return; }
      const keyRes = await api('/push/vapid-public-key');
      const key = keyRes.public_key || keyRes.key || keyRes.vapid_public_key;
      if (!key) { toast4('সার্ভারে পুশ চাবি (VAPID) এখনো বসানো হয়নি — config-required'); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) as BufferSource });
      const json: any = sub.toJSON();
      await api('/push/subscribe', 'POST', { endpoint: json.endpoint, keys: json.keys });
      setState('✅ পুশ নোটিফিকেশন চালু আছে এই ডিভাইসে'); toast4('🔔 পুশ নোটিফিকেশন চালু হয়েছে');
    } catch (e) { err4(e); }
  };
  const unsubscribe = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await api('/push/unsubscribe', 'POST', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
      setState('পুশ নোটিফিকেশন বন্ধ আছে'); toast4('পুশ নোটিফিকেশন বন্ধ হয়েছে');
    } catch (e) { err4(e); }
  };
  return <div>
    <p className="muted">{state}</p>
    <p className="muted">পুশ নোটিফিকেশন শুধু HTTPS ঠিকানায় ও ব্রাউজারের অনুমতি পেলে কাজ করে।</p>
    <div className="row">
      <button className="btn small green" onClick={subscribe} disabled={!supported}>🔔 পুশ চালু করুন</button>
      <button className="btn small grey" onClick={unsubscribe} disabled={!supported}>বন্ধ করুন</button>
    </div>
  </div>;
}

/* ---------------- Account security panel (Phase 4) ---------------- */
export function SecurityPanel({ me, setMe, go }: any) {
  const [status, setStatus] = useState<any>(null);
  const [devices, setDevices] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);
  const [codes, setCodes] = useState<string[]>([]);
  const [pw, setPw] = useState('');
  const [verify, setVerify] = useState<any>(null);
  const [token, setTokenInput] = useState('');
  const [subName, setSubName] = useState('');
  const [profile, setProfile] = useState<any>({ dob: me?.dob || '', gender: me?.gender || '' });
  const [emailPrefs, setEmailPrefs] = useState<any>(() => {
    try { return JSON.parse(localStorage.getItem('js_email_prefs') || '{"news":true,"message":true,"order":true,"weekly":false}'); }
    catch { return { news: true, message: true, order: true, weekly: false }; }
  });
  const load = () => {
    api('/account/status').then((r: any) => setStatus(r.status || r)).catch(() => setStatus({}));
    api('/account/devices').then((r: any) => setDevices(r.devices || [])).catch(() => setDevices([]));
    api('/account/sub-profiles').then((r: any) => setSubs(r.sub_profiles || r.profiles || [])).catch(() => setSubs([]));
  };
  useEffect(() => { load(); }, []);
  const genCodes = async () => {
    const r = await act(() => api('/account/recovery-codes', 'POST', { password: pw }));
    if (r) { setCodes(r.codes || []); setPw(''); toast4('🔑 রিকভারি কোড তৈরি হয়েছে — এখনই লিখে রাখুন, আর দেখানো হবে না'); }
  };
  const switchTo = async (id: number) => {
    const r = await act(() => api(`/account/sub-profiles/${id}/switch`, 'POST', {}));
    if (r) {
      if (r.token) setToken(r.token);
      if (r.user && setMe) setMe(r.user);
      toast4('✅ প্রোফাইল বদল হয়েছে'); if (go) go('home');
    }
  };
  const switchMain = async () => {
    const r = await act(() => api('/account/sub-profiles/switch-main', 'POST', {}));
    if (r) {
      if (r.token) setToken(r.token);
      if (r.user && setMe) setMe(r.user);
      toast4('✅ মূল প্রোফাইলে ফিরেছেন'); if (go) go('home');
    }
  };
  const saveEmailPrefs = async () => {
    localStorage.setItem('js_email_prefs', JSON.stringify(emailPrefs));
    const r = await act(() => api('/account/notif-prefs', 'PUT', { prefs: { email: emailPrefs } }));
    toast4(r ? '✅ ইমেইল নোটিফিকেশন পছন্দ সেভ হয়েছে' : 'এই ডিভাইসে সেভ হয়েছে (সার্ভারে পাঠানো যায়নি)');
  };
  return <div>
    <div className="card"><h3>🛡 অ্যাকাউন্টের অবস্থা</h3>
      {status === null ? <p className="muted">লোড হচ্ছে…</p> : <div>
        <div>অবস্থা: <b>{status.status || me?.status || 'সক্রিয়'}</b>
          {status.email_verified || me?.email_verified ? ' · ✅ ইমেইল যাচাই করা' : ' · ইমেইল যাচাই বাকি'}
          {status.totp_enabled ? ' · ✅ 2FA চালু' : ''}{status.verified || me?.verified ? ' · ✔️ ভেরিফায়েড' : ''}</div>
        {(status.strikes != null || status.warnings != null) &&
          <div className="muted">সতর্কবার্তা/স্ট্রাইক: {status.strikes ?? status.warnings ?? 0}</div>}
        {status.note && <div className="muted">{status.note}</div>}
      </div>}
    </div>

    <div className="card"><h3>🔑 রিকভারি কোড</h3>
      <p className="muted">পাসওয়ার্ড ভুলে গেলে এই কোড দিয়ে নতুন পাসওয়ার্ড বসাতে পারবেন। কোডগুলো কাগজে লিখে নিরাপদ জায়গায় রাখুন — একবারই দেখানো হয়, প্রতিটা কোড একবারই চলে।</p>
      <div className="row"><input type="password" placeholder="নিশ্চিত করতে পাসওয়ার্ড দিন" value={pw}
        onChange={(e) => setPw(e.target.value)} style={{ flex: 1 }} />
        <button className="btn small" onClick={genCodes}>কোড তৈরি করুন</button></div>
      {codes.length > 0 && <div style={{ marginTop: 10 }}>
        <div className="grid2">{codes.map((c) => <code key={c} className="recoverycode">{c}</code>)}</div>
        <button className="btn small green" style={{ marginTop: 8 }} onClick={async () => {
          try { await navigator.clipboard.writeText(codes.join('\n')); toast4('✅ কোড কপি হয়েছে'); }
          catch { toast4('কপি করা যায়নি — লিখে রাখুন'); }
        }}>📋 সব কোড কপি করুন</button>
        <p className="muted">⚠️ এই পেজ বন্ধ করলে কোড আর দেখা যাবে না।</p>
      </div>}
    </div>

    <div className="card"><h3>📧 ইমেইল যাচাই</h3>
      <p className="muted">{me?.email} {me?.email_verified ? '— ✅ যাচাই করা' : '— যাচাই বাকি'}</p>
      <button className="btn small" onClick={async () => {
        const r = await act(() => api('/account/email-verify/request', 'POST', {}));
        if (r) { setVerify(r); toast4(r.note || 'যাচাই কোড পাঠানো হয়েছে'); }
      }}>যাচাই কোড পাঠান</button>
      {verify && <div style={{ marginTop: 8 }}>
        {verify.note && <p className="muted">{verify.note}</p>}
        {verify.delivery && <p className="muted">পাঠানোর মাধ্যম: {verify.delivery}</p>}
        {verify.token && <p>আপনার যাচাই কোড: <b style={{ wordBreak: 'break-all' }}>{verify.token}</b>
          <span className="muted"> (ইমেইল সার্ভার যুক্ত না থাকায় কোড এখানেই দেখানো হচ্ছে)</span></p>}
        <div className="row"><input placeholder="যাচাই কোড বসান" value={token} onChange={(e) => setTokenInput(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small green" onClick={async () => {
            const r = await act(() => api('/auth/email-verify', 'POST', { email: me?.email, token }), '✅ ইমেইল যাচাই হয়েছে');
            if (r) { setVerify(null); load(); }
          }}>যাচাই করুন</button></div>
      </div>}
    </div>

    <div className="card"><h3>📱 বিশ্বস্ত ডিভাইস</h3>
      {devices.length === 0 && <p className="muted">কোনো বিশ্বস্ত ডিভাইস নেই।</p>}
      {devices.map((d: any) => <div key={d.id} className="row" style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
        <span style={{ flex: 1, minWidth: 0 }}>{d.trusted ? '✅' : '📱'} <b>{d.label || d.name || 'ডিভাইস'}</b>
          <span className="muted"> {d.last_seen_at || d.created_at ? '· ' + dt(d.last_seen_at || d.created_at) : ''}</span></span>
        <button className="btn small grey" onClick={async () => {
          if (await act(() => api(`/account/devices/${d.id}/revoke`, 'POST', {}), 'ডিভাইসের অনুমতি বাতিল হয়েছে')) load();
        }}>বাতিল করুন</button></div>)}
      <button className="btn small green" style={{ marginTop: 8 }} onClick={async () => {
        const label = prompt('এই ডিভাইসের নাম দিন', 'আমার ফোন');
        if (!label) return;
        if (await act(() => api('/account/devices/trust', 'POST', { label }), '✅ এই ডিভাইস বিশ্বস্ত করা হয়েছে')) load();
      }}>➕ এই ডিভাইসকে বিশ্বস্ত করুন</button>
    </div>

    <div className="card"><h3>👥 অতিরিক্ত প্রোফাইল (Sub-profiles)</h3>
      <p className="muted">এক অ্যাকাউন্টে আলাদা নামে আরেকটা প্রোফাইল চালাতে পারবেন।</p>
      {subs.length === 0 && <p className="muted">অতিরিক্ত প্রোফাইল নেই।</p>}
      {subs.map((s: any) => <div key={s.id} className="row" style={{ padding: '5px 0' }}>
        <Avatar4 user={s} size={30} /><b style={{ flex: 1 }}>{s.name}</b>
        {s.active ? <span className="pill">চলছে</span>
          : <button className="btn small" onClick={() => switchTo(s.id)}>এই প্রোফাইলে যান</button>}</div>)}
      <div className="row" style={{ marginTop: 8 }}>
        <input placeholder="নতুন প্রোফাইলের নাম" value={subName} onChange={(e) => setSubName(e.target.value)} style={{ flex: 1 }} />
        <button className="btn small green" onClick={async () => {
          if (!subName.trim()) return;
          if (await act(() => api('/account/sub-profiles', 'POST', { name: subName }), '✅ অতিরিক্ত প্রোফাইল তৈরি হয়েছে')) { setSubName(''); load(); }
        }}>তৈরি করুন</button>
        <button className="btn small grey" onClick={switchMain}>মূল প্রোফাইলে ফিরুন</button>
      </div>
    </div>

    <div className="card"><h3>🎂 জন্মতারিখ ও লিঙ্গ</h3>
      <label className="muted">জন্মতারিখ (বন্ধুদের জন্মদিনের শুভেচ্ছার জন্য)</label>
      <input type="date" value={profile.dob || ''} onChange={(e) => setProfile({ ...profile, dob: e.target.value })} />
      <label className="muted">লিঙ্গ</label>
      <select value={profile.gender || ''} onChange={(e) => setProfile({ ...profile, gender: e.target.value })}>
        <option value="">বেছে নিন (ঐচ্ছিক)</option><option value="male">পুরুষ</option>
        <option value="female">মহিলা</option><option value="other">অন্যান্য</option>
        <option value="prefer_not_say">বলতে চাই না</option></select>
      <button className="btn small" onClick={async () => {
        const r = await act(() => api('/profile', 'PUT', { dob: profile.dob, gender: profile.gender }), '✅ সেভ হয়েছে');
        if (r?.user && setMe) setMe(r.user);
      }}>সেভ করুন</button>
    </div>

    <div className="card"><h3>🔔 পুশ নোটিফিকেশন</h3><PushPanel /></div>

    <div className="card"><h3>📧 ইমেইল নোটিফিকেশন পছন্দ</h3>
      {([['news', 'খবরের ইমেইল'], ['message', 'বার্তার ইমেইল'], ['order', 'অর্ডারের ইমেইল'], ['weekly', 'সাপ্তাহিক সারাংশ']] as const).map(([k, label]) => (
        <label key={k} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
          <span>{label}</span>
          <input type="checkbox" style={{ width: 'auto' }} checked={!!emailPrefs[k]}
            onChange={(e) => setEmailPrefs({ ...emailPrefs, [k]: e.target.checked })} /></label>))}
      <button className="btn small green" onClick={saveEmailPrefs}>সংরক্ষণ করুন</button>
      <p className="muted">ইমেইল পাঠানোর সার্ভার যুক্ত হলে এই পছন্দ অনুযায়ী ইমেইল যাবে।</p>
    </div>

    <div className="card"><h3>📱 অ্যাপ ইনস্টল</h3><InstallButton /></div>
  </div>;
}

/* ---------------- Password recovery (auth) ---------------- */
export function RecoverForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ email: '', code: '', new_password: '' });
  const submit = async () => {
    const r = await act(() => api('/auth/recover', 'POST', f), '✅ নতুন পাসওয়ার্ড বসেছে — এখন লগইন করুন');
    if (r) onDone();
  };
  return <div>
    <h3>🔑 পাসওয়ার্ড ফিরে পান</h3>
    <p className="muted">সেটিংস থেকে বানানো রিকভারি কোডের একটা বসান। কোড না থাকলে অ্যাডমিনের সাথে যোগাযোগ করুন।</p>
    <input placeholder="ইমেইল" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
    <input placeholder="রিকভারি কোড" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
    <input placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" type="password" value={f.new_password}
      onChange={(e) => setF({ ...f, new_password: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && submit()} />
    <button className="btn" style={{ width: '100%', marginTop: 8 }} onClick={submit}>নতুন পাসওয়ার্ড বসান</button>
  </div>;
}

/* ---------------- Rich stories ---------------- */
const STORY_COLORS = ['#c8102e', '#0a7d3b', '#1565c0', '#6a1b9a', '#ef6c00', '#00838f', '#37474f', '#ad1457'];
export function StoryComposer4({ me, reload }: any) {
  const [f, setF] = useState<any>({ body: '', bg_color: STORY_COLORS[0], sticker: '', question: '', music_label: '', audience: 'public' });
  const [pollOpts, setPollOpts] = useState('');
  const [media, setMedia] = useState('');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const pick = async (file?: File) => {
    if (!file) return;
    const r = await act(() => uploadFile(file), 'আপলোড হয়েছে');
    if (r) setMedia(r.url);
  };
  const submit = async () => {
    const poll_options = pollOpts.split(',').map((x) => x.trim()).filter(Boolean);
    const r = await act(() => api('/stories', 'POST', {
      ...f, media_url: media, poll_options: poll_options.length >= 2 ? poll_options : undefined,
    }), '✅ স্টোরি দেওয়া হয়েছে (২৪ ঘণ্টা থাকবে)');
    if (r) { setF({ body: '', bg_color: STORY_COLORS[0], sticker: '', question: '', music_label: '', audience: 'public' }); setPollOpts(''); setMedia(''); reload?.(); }
  };
  return <div className="card"><h3>🎨 রঙিন স্টোরি বানান</h3>
    <div className="storypreview" style={{ background: f.bg_color }}>
      {f.sticker && <div style={{ fontSize: 44 }}>{f.sticker}</div>}
      <div>{f.body || 'এখানে আপনার লেখা দেখাবে'}</div>
      {f.question && <div className="pill" style={{ background: '#fff', color: '#111' }}>❓ {f.question}</div>}
      {f.music_label && <div>🎵 {f.music_label}</div>}
    </div>
    <textarea placeholder="স্টোরিতে লিখুন…" value={f.body} onChange={(e) => set('body', e.target.value)} />
    <div className="row"><span className="muted">পটভূমির রঙ:</span>
      {STORY_COLORS.map((c) => <button key={c} type="button" title="রঙ বেছে নিন" onClick={() => set('bg_color', c)}
        style={{ width: 32, height: 32, borderRadius: '50%', background: c, border: f.bg_color === c ? '3px solid var(--text)' : '1px solid var(--border)' }} />)}
      <EmojiPicker stickers onPick={(e) => set('sticker', e)} />
      {f.sticker && <button className="btn small grey" onClick={() => set('sticker', '')}>স্টিকার সরান {f.sticker}</button>}
    </div>
    <input placeholder="❓ প্রশ্ন স্টিকার (বন্ধুরা উত্তর দেবে)" value={f.question} onChange={(e) => set('question', e.target.value)} />
    <input placeholder="📊 ভোটের অপশন কমা দিয়ে (যেমন: হ্যাঁ, না)" value={pollOpts} onChange={(e) => setPollOpts(e.target.value)} />
    <input placeholder="🎵 গানের নাম (শুধু নাম দেখাবে)" value={f.music_label} onChange={(e) => set('music_label', e.target.value)} />
    <p className="muted">আসল গান বাজাতে লাইসেন্স করা অডিও লাইব্রেরি লাগবে (config-required) — আপাতত শুধু গানের নাম দেখায়।</p>
    <div className="row">
      <label className="btn grey">🖼 ছবি/ভিডিও<input type="file" accept="image/*,video/*" style={{ display: 'none' }}
        onChange={(e) => pick(e.target.files?.[0])} /></label>
      <select value={f.audience} onChange={(e) => set('audience', e.target.value)} style={{ width: 170 }}>
        <option value="public">🌍 সবার জন্য</option><option value="friends">👥 বন্ধুদের জন্য</option>
        <option value="close">💚 ঘনিষ্ঠ বন্ধু</option></select>
      <button className="btn" onClick={submit}>স্টোরি দিন</button>
    </div>
    {media && <p className="muted">মিডিয়া যুক্ত হয়েছে ✅</p>}
  </div>;
}

export function StoryCard4({ story, me, reload }: any) {
  const s = story;
  const opts = parseJson(s.poll_options, null) || s.poll?.options || null;
  const [voted, setVoted] = useState<number | null>(s.my_poll_vote ?? s.poll?.my_vote ?? null);
  const [counts, setCounts] = useState<any>(s.poll_counts || s.poll?.counts || null);
  const vote = async (i: number) => {
    const r = await act(() => api(`/stories/${s.id}/poll-vote`, 'POST', { option_index: i }), '✅ ভোট দেওয়া হয়েছে');
    if (r) { setVoted(i); if (r.poll_counts || r.counts) setCounts(r.poll_counts || r.counts); reload?.(); }
  };
  const answerQ = async () => {
    const b = prompt('প্রশ্নের উত্তর লিখুন: ' + s.question);
    if (b) await act(() => api(`/stories/${s.id}/reply`, 'POST', { body: b }), '✅ উত্তর পাঠানো হয়েছে');
  };
  return <div>
    {s.bg_color && !s.media_url && <div className="storypreview" style={{ background: s.bg_color }}>
      {s.sticker && <div style={{ fontSize: 40 }}>{s.sticker}</div>}<div>{s.body}</div></div>}
    {s.sticker && s.media_url && <div style={{ fontSize: 34 }}>{s.sticker}</div>}
    {s.music_label && <div className="muted">🎵 {s.music_label}</div>}
    {s.question && <div className="row" style={{ margin: '6px 0' }}>
      <span className="pill">❓ {s.question}</span>
      {me && s.author_id !== me.id && <button className="btn small green" onClick={answerQ}>উত্তর দিন</button>}</div>}
    {Array.isArray(opts) && opts.length > 0 && <div style={{ margin: '6px 0' }}>
      <b>📊 ভোট দিন</b>
      {opts.map((o: any, i: number) => {
        const label = typeof o === 'string' ? o : o.text || o.label;
        const c = counts ? (Array.isArray(counts) ? counts[i] : counts[i] ?? counts[label]) : (typeof o === 'object' ? o.votes : null);
        return <button key={i} className={'btn small ' + (voted === i ? 'green' : 'grey')}
          style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 5 }} onClick={() => me ? vote(i) : toast4('আগে লগইন করুন')}>
          {voted === i ? '✅ ' : ''}{label}{c != null ? ` — ${c} ভোট` : ''}</button>;
      })}
    </div>}
  </div>;
}

/* ---------------- Messenger tools: voice, sticker/GIF, file, requests, encryption, calls ---------------- */
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 100000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptText(pass: string, text: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, new TextEncoder().encode(text));
  return 'enc:v1:' + b64(salt.buffer as ArrayBuffer) + '.' + b64(iv.buffer as ArrayBuffer) + '.' + b64(ct);
}
export async function decryptText(pass: string, payload: string) {
  const [saltB, ivB, ctB] = payload.replace(/^enc:v1:/, '').split('.');
  const key = await deriveKey(pass, unb64(saltB));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(ivB) as BufferSource }, key, unb64(ctB) as BufferSource);
  return new TextDecoder().decode(pt);
}

export function EncryptedBody({ body }: { body: string }) {
  const [out, setOut] = useState('');
  const [pass, setPass] = useState(sessionStorage.getItem('js_e2e_pass') || '');
  if (out) return <span>🔒 {out}</span>;
  return <span>
    <span>🔒 গোপন বার্তা (এনক্রিপ্ট করা)</span>
    <span className="row" style={{ marginTop: 5 }}>
      <input type="password" placeholder="গোপন পাসফ্রেজ" value={pass} style={{ flex: 1, minWidth: 110 }}
        onChange={(e) => setPass(e.target.value)} />
      <button className="btn small grey" onClick={async () => {
        try { setOut(await decryptText(pass, body)); sessionStorage.setItem('js_e2e_pass', pass); }
        catch { toast4('পাসফ্রেজ মেলেনি — সঠিক গোপন শব্দ দিন'); }
      }}>খুলুন</button>
    </span>
  </span>;
}

export function MessageBody4({ m }: any) {
  if (m.unsent) return <i>বার্তা ফেরত নেওয়া হয়েছে</i>;
  const kind = m.kind || (m.media_url ? 'image' : 'text');
  return <span>
    {kind === 'sticker' && <span style={{ fontSize: 52, lineHeight: 1.1 }}>{m.body}</span>}
    {kind === 'encrypted' && <EncryptedBody body={m.body || ''} />}
    {(kind === 'image' || kind === 'gif') && m.media_url &&
      <img className="post-media" loading="lazy" src={m.media_url} alt={kind === 'gif' ? 'GIF' : ''} />}
    {kind === 'voice' && m.media_url && <audio controls src={m.media_url} style={{ maxWidth: '100%' }} />}
    {kind === 'file' && m.media_url &&
      <a href={m.media_url} target="_blank" rel="noreferrer">📎 {m.file_name || 'ফাইল ডাউনলোড করুন'}</a>}
    {!['sticker', 'encrypted'].includes(kind) && m.body && <span data-no-i18n style={{ whiteSpace: 'pre-wrap' }}>{m.body}</span>}
    {kind === 'image' && !m.media_url && m.body}
  </span>;
}

export function MessageForward({ msg, convs }: any) {
  const [open, setOpen] = useState(false);
  return <span style={{ display: 'inline-block' }}>
    <button className="btn small grey" title="অন্য কথোপকথনে পাঠান (ফরোয়ার্ড)" onClick={() => setOpen(!open)}>↪️ ফরোয়ার্ড</button>
    {open && <span className="emojipop" style={{ width: 220 }}>
      {(convs || []).length === 0 && <span className="muted">কথোপকথন নেই</span>}
      {(convs || []).map((c: any) => <button key={c.id} type="button" className="btn small grey"
        style={{ display: 'block', width: '100%', textAlign: 'left', margin: '3px 0' }}
        onClick={async () => {
          const r = await act(() => api(`/messages/${msg.id}/forward`, 'POST', { conversation_id: c.id }), '✅ ফরোয়ার্ড হয়েছে');
          if (r) setOpen(false);
        }}>{c.is_group ? '👨‍👩‍👧 ' + (c.title || 'গ্রুপ') : c.other_name}</button>)}
    </span>}
  </span>;
}

export function MessageRequests({ reload }: any) {
  const [reqs, setReqs] = useState<any[]>([]);
  const load = () => api('/message-requests').then((r: any) => setReqs(r.requests || r.message_requests || [])).catch(() => setReqs([]));
  useEffect(() => { load(); }, []);
  if (!reqs.length) return null;
  return <div className="card"><h3>📩 বার্তার অনুরোধ ({reqs.length})</h3>
    <p className="muted">অপরিচিতদের বার্তা এখানে আসে — গ্রহণ করলেই কথোপকথন শুরু হবে।</p>
    {reqs.map((r: any) => <div key={r.id} className="row" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
      <Avatar4 user={r.sender || r} size={32} />
      <div style={{ flex: 1, minWidth: 0 }}><b>{r.sender_name || r.name || r.sender?.name || 'কেউ একজন'}</b>
        <div className="muted" style={{ wordBreak: 'break-word' }}>{r.last_body || r.body || ''}</div></div>
      <button className="btn small green" onClick={async () => {
        if (await act(() => api(`/message-requests/${r.id}/accept`, 'POST', {}), '✅ গ্রহণ করেছেন')) { load(); reload?.(); }
      }}>গ্রহণ করুন</button>
      <button className="btn small grey" onClick={async () => {
        if (await act(() => api(`/message-requests/${r.id}/decline`, 'POST', {}), 'অনুরোধ বাতিল')) load();
      }}>বাতিল</button>
    </div>)}
  </div>;
}

export function CallButtons() {
  const [open, setOpen] = useState('');
  const [camOn, setCamOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);
  const preview = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: open === 'video', audio: true });
      streamRef.current = s; setCamOn(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = s; }, 50);
    } catch { toast4('ক্যামেরা/মাইক চালু করা যায়নি — অনুমতি দিন'); }
  };
  const stop = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamOn(false); setOpen(''); };
  return <span>
    <button className="btn small grey" title="অডিও কল" onClick={() => setOpen('audio')}>📞 কল</button>{' '}
    <button className="btn small grey" title="ভিডিও কল" onClick={() => setOpen('video')}>🎥 ভিডিও কল</button>
    {open && <span className="card" style={{ display: 'block', marginTop: 8 }}>
      <b>{open === 'video' ? '🎥 ভিডিও কল' : '📞 অডিও কল'}</b>
      <p className="muted">⚙️ আসল কল এখনো যুক্ত হয়নি — কল সার্ভার (WebRTC/TURN) বসাতে হবে (config-required)। নিচে শুধু নিজের ক্যামেরা/মাইক পরীক্ষা করতে পারবেন, অন্য পাশে কিছু যাবে না।</p>
      {camOn && open === 'video' && <video ref={videoRef} autoPlay muted playsInline className="post-media" />}
      {camOn && open === 'audio' && <p>🎙 মাইক চালু আছে (শুধু পরীক্ষা)</p>}
      <span className="row">
        {!camOn ? <button className="btn small green" onClick={preview}>নিজের {open === 'video' ? 'ক্যামেরা' : 'মাইক'} পরীক্ষা করুন</button>
          : <button className="btn small" onClick={stop}>⏹ বন্ধ করুন</button>}
        <button className="btn small grey" onClick={stop}>বন্ধ করুন</button>
      </span>
    </span>}
  </span>;
}

export function MessengerTools({ active, onSent }: any) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [encOn, setEncOn] = useState(false);
  const [pass, setPass] = useState(sessionStorage.getItem('js_e2e_pass') || '');
  const [encText, setEncText] = useState('');
  const recRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const send = async (payload: any) => {
    const r = await act(() => api(`/conversations/${active}/messages`, 'POST', payload));
    if (r?.message && onSent) onSent(r.message);
    return r;
  };
  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const file = new File([blob], 'voice-' + Date.now() + '.webm', { type: blob.type });
        const up = await act(() => uploadFile(file));
        if (up) await send({ body: '', kind: 'voice', media_url: up.url });
      };
      recRef.current = rec; rec.start(); setRecording(true); setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch { toast4('মাইক চালু করা যায়নি — ব্রাউজারে অনুমতি দিন'); }
  };
  const stopRec = () => { clearInterval(timerRef.current); setRecording(false); recRef.current?.stop(); };
  const pickFile = async (file: File | undefined, kind: string) => {
    if (!file) return;
    const up = await act(() => uploadFile(file), 'আপলোড হয়েছে');
    if (up) await send({ body: '', kind, media_url: up.url, file_name: file.name });
  };
  const sendEncrypted = async () => {
    if (!pass || !encText.trim()) { toast4('গোপন পাসফ্রেজ ও বার্তা দুটোই দিন'); return; }
    try {
      const body = await encryptText(pass, encText);
      sessionStorage.setItem('js_e2e_pass', pass);
      const r = await send({ body, kind: 'encrypted' });
      if (r) { setEncText(''); toast4('🔒 গোপন বার্তা পাঠানো হয়েছে'); }
    } catch { toast4('এনক্রিপ্ট করা যায়নি'); }
  };
  if (!active) return null;
  return <div style={{ marginTop: 8 }}>
    <div className="row">
      {!recording
        ? <button className="btn small grey" title="ভয়েস বার্তা রেকর্ড করুন" onClick={startRec}>🎙 ভয়েস</button>
        : <button className="btn small" title="রেকর্ড বন্ধ করে পাঠান" onClick={stopRec}>⏹ থামান ও পাঠান ({seconds}সে)</button>}
      <EmojiPicker stickers onPick={(e) => send({ body: e, kind: 'sticker' })} />
      <label className="btn small grey" title="GIF ছবি পাঠান">🎞 GIF<input type="file" accept="image/gif" style={{ display: 'none' }}
        onChange={(e) => pickFile(e.target.files?.[0], 'gif')} /></label>
      <label className="btn small grey" title="ফাইল/ডকুমেন্ট পাঠান">📎 ফাইল<input type="file" style={{ display: 'none' }}
        onChange={(e) => pickFile(e.target.files?.[0], 'file')} /></label>
      <button className={'btn small ' + (encOn ? 'green' : 'grey')} title="গোপন (এনক্রিপ্ট করা) বার্তা"
        onClick={() => setEncOn(!encOn)}>🔒 গোপন বার্তা</button>
      <CallButtons />
    </div>
    {encOn && <div className="card" style={{ marginTop: 8 }}>
      <b>🔒 গোপন বার্তা (End-to-end encryption)</b>
      <p className="muted">আপনি ও যাকে পাঠাচ্ছেন — দুজনে একই গোপন পাসফ্রেজ জানলেই বার্তা খুলবে। বার্তা আপনার ফোনেই এনক্রিপ্ট হয়ে যায়, সার্ভার পড়তে পারে না। পাসফ্রেজ ভুলে গেলে বার্তা আর খোলা যাবে না। পাসফ্রেজটা অন্য মাধ্যমে (সামনাসামনি/ফোনে) জানিয়ে দিন — এখানে পাঠাবেন না।</p>
      <input type="password" placeholder="গোপন পাসফ্রেজ (দুজনের জানা শব্দ)" value={pass} onChange={(e) => setPass(e.target.value)} />
      <div className="row"><input placeholder="গোপন বার্তা লিখুন…" value={encText} onChange={(e) => setEncText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && sendEncrypted()} style={{ flex: 1 }} />
        <button className="btn small green" onClick={sendEncrypted}>🔒 পাঠান</button></div>
    </div>}
  </div>;
}

/* ---------------- Marketplace location filter ---------------- */
export function MarketLocationFilter({ me, onLocation }: any) {
  const [loc, setLoc] = useState('');
  return <div className="row" style={{ marginTop: 6 }}>
    <input placeholder="📍 এলাকা দিয়ে খুঁজুন (যেমন: উখিয়া)" value={loc} onChange={(e) => setLoc(e.target.value)} style={{ flex: 1 }} />
    <button className="btn small" onClick={() => onLocation(loc)}>এলাকায় খুঁজুন</button>
    {me?.location && <button className="btn small green" title="আপনার এলাকার কাছের পণ্য"
      onClick={() => { setLoc(me.location); onLocation(me.location); }}>📍 আমার এলাকার কাছে ({me.location})</button>}
    {loc && <button className="btn small grey" onClick={() => { setLoc(''); onLocation(''); }}>সব এলাকা</button>}
  </div>;
}

/* ---------------- Ads: targeting fields + pacing/invoice ---------------- */
export function AdFields4({ value, onChange }: any) {
  const v = value || {};
  const set = (k: string, val: any) => onChange({ ...v, [k]: val });
  const pickCarousel = async (files: FileList | null) => {
    if (!files?.length) return;
    const urls: string[] = [...(v.carousel_urls || [])];
    for (const file of [...files].slice(0, 5)) {
      const r = await act(() => uploadFile(file));
      if (r) urls.push(r.url);
    }
    set('carousel_urls', urls); toast4('🖼 ক্যারোসেল ছবি যোগ হয়েছে (' + urls.length + 'টি)');
  };
  return <details style={{ marginTop: 6 }}><summary>🎯 বিজ্ঞাপনের জায়গা ও দর্শক বেছে নিন (Targeting)</summary>
    <label className="muted">কোথায় দেখাবে (Placement)</label>
    <select value={v.placement || 'feed'} onChange={(e) => set('placement', e.target.value)}>
      <option value="feed">📰 ফিডে</option><option value="reels">🎬 রিলসে</option>
      <option value="watch">📺 ভিডিওতে</option><option value="market">🛒 মার্কেটপ্লেসে</option>
      <option value="search">🔍 খোঁজার ফলাফলে</option></select>
    <label className="btn grey" style={{ display: 'inline-block', margin: '6px 0' }}>🖼 ক্যারোসেল ছবি (একাধিক)
      <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={(e) => pickCarousel(e.target.files)} /></label>
    {(v.carousel_urls || []).length > 0 && <div className="storyrow">
      {v.carousel_urls.map((u: string) => <img key={u} loading="lazy" src={u} alt="" style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 10 }} />)}</div>}
    <div className="grid2">
      <input placeholder="বয়স কমপক্ষে" type="number" value={v.target_age_min || ''} onChange={(e) => set('target_age_min', Number(e.target.value) || '')} />
      <input placeholder="বয়স সর্বোচ্চ" type="number" value={v.target_age_max || ''} onChange={(e) => set('target_age_max', Number(e.target.value) || '')} />
    </div>
    <select value={v.target_gender || ''} onChange={(e) => set('target_gender', e.target.value)}>
      <option value="">সব লিঙ্গ</option><option value="male">পুরুষ</option><option value="female">মহিলা</option></select>
    <input placeholder="এলাকা (যেমন: কক্সবাজার)" value={v.target_location || ''} onChange={(e) => set('target_location', e.target.value)} />
    <input placeholder="আগ্রহ (কমা দিয়ে, যেমন: খবর, খেলা, মাছ)" value={v.target_interests || ''} onChange={(e) => set('target_interests', e.target.value)} />
    <p className="muted">পেমেন্ট মাধ্যম যুক্ত না হওয়া পর্যন্ত বিজ্ঞাপন চালু হয় না — এগুলো খসড়া হিসেবে সেভ থাকে।</p>
  </details>;
}

export function AdsPacingInvoice({ campaign }: any) {
  const [pacing, setPacing] = useState<any>(null);
  const [invoice, setInvoice] = useState<any>(null);
  return <div style={{ marginTop: 6 }}>
    <div className="row">
      <button className="btn small grey" onClick={async () => {
        const r = await act(() => api(`/ads/campaigns/${campaign.id}/pacing`));
        if (r) setPacing(r.pacing || r);
      }}>📊 বাজেট খরচের গতি (Pacing)</button>
      <button className="btn small grey" onClick={async () => {
        const r = await act(() => api(`/ads/invoice?campaign_id=${campaign.id}`));
        if (r) setInvoice(r.invoice || r);
      }}>🧾 ইনভয়েস দেখুন</button>
    </div>
    {pacing && <div className="card" style={{ marginTop: 8 }}>
      <b>📊 Pacing</b>
      <div className="muted">বাজেট: ৳{pacing.budget ?? campaign.budget} · খরচ হয়েছে: ৳{pacing.spent ?? 0}
        {pacing.daily_spent != null ? ` · আজ: ৳${pacing.daily_spent}` : ''}
        {pacing.impressions != null ? ` · দেখানো: ${pacing.impressions}` : ''}
        {pacing.clicks != null ? ` · ক্লিক: ${pacing.clicks}` : ''}</div>
      {pacing.note && <div className="muted">{pacing.note}</div>}
      <div style={{ height: 10, background: 'var(--btn)', borderRadius: 6, marginTop: 6 }}>
        <div style={{ height: 10, borderRadius: 6, background: 'var(--accent2)',
          width: Math.min(100, pacing.budget ? Math.round(((pacing.spent || 0) / pacing.budget) * 100) : 0) + '%' }} /></div>
    </div>}
    {invoice && <div className="card" style={{ marginTop: 8 }}>
      <b>🧾 ইনভয়েস {invoice.invoice_no || invoice.id || ''}</b>
      <div className="muted">ক্যাম্পেইন: {invoice.campaign_name || campaign.name} · পরিমাণ: ৳{invoice.amount ?? invoice.total ?? 0}
        · অবস্থা: {invoice.status || 'খসড়া'} {invoice.created_at ? '· ' + dt(invoice.created_at) : ''}</div>
      {(invoice.lines || []).map((l: any, i: number) => <div key={i} className="muted">{l.label || l.description}: ৳{l.amount}</div>)}
      <div className="muted">{invoice.note || 'পেমেন্ট মাধ্যম যুক্ত না হওয়া পর্যন্ত আসল বিল কাটা হয় না।'}</div>
    </div>}
  </div>;
}

/* ---------------- Creator: eligibility, payout settings, wallet, AI insights ---------------- */
export function CreatorPhase4() {
  const [elig, setElig] = useState<any>(null);
  const [wallet, setWallet] = useState<any>(null);
  const [f, setF] = useState<any>({ payout_method: '', payout_details: '', tax_id: '', legal_name: '', address: '' });
  useEffect(() => {
    api('/creator/eligibility').then(setElig).catch(() => setElig({}));
    api('/wallet').then(setWallet).catch(() => setWallet({}));
  }, []);
  const items = elig?.items || elig?.eligibility || elig?.criteria || [];
  const insights: string[] = elig?.insights || wallet?.insights || [];
  return <div>
    <div className="card"><h3>✅ আয়ের যোগ্যতা (Eligibility)</h3>
      {elig === null && <p className="muted">লোড হচ্ছে…</p>}
      {elig && items.length === 0 && <p className="muted">যোগ্যতার তথ্য এখনো আসেনি।</p>}
      {items.map((it: any, i: number) => {
        const cur = Number(it.current ?? it.value ?? 0); const need = Number(it.required ?? it.target ?? 0);
        const pct = need > 0 ? Math.min(100, Math.round((cur / need) * 100)) : (it.ok ? 100 : 0);
        return <div key={i} style={{ margin: '8px 0' }}>
          <div className="row"><span style={{ flex: 1 }}>{it.ok || pct >= 100 ? '✅' : '⬜'} {it.label}</span>
            <span className="muted">{cur}{need ? ' / ' + need : ''} ({pct}%)</span></div>
          <div style={{ height: 9, background: 'var(--btn)', borderRadius: 6 }}>
            <div style={{ height: 9, width: pct + '%', background: 'var(--accent2)', borderRadius: 6 }} /></div>
        </div>;
      })}
      {elig?.eligible != null && <p>{elig.eligible ? '🎉 আপনি যোগ্য হয়েছেন' : 'এখনো যোগ্য হননি — উপরের তালিকা পূরণ করুন। আয়ের সিদ্ধান্ত প্ল্যাটফর্মের যাচাইয়ের ওপর নির্ভর করে।'}</p>}
    </div>
    <div className="card"><h3>👛 ওয়ালেট</h3>
      {wallet === null ? <p className="muted">লোড হচ্ছে…</p> : <>
        <p>ব্যালেন্স: <b>৳{wallet.balance ?? 0}</b>
          {wallet.pending != null ? ` · অপেক্ষায়: ৳${wallet.pending}` : ''}
          {wallet.total_earned != null ? ` · মোট আয়: ৳${wallet.total_earned}` : ''}</p>
        <p className="muted">{wallet.note || 'শুধু যাচাই করা আসল আয়ই এখানে যোগ হয় — শুরুতে ৳০।'}</p>
        {(wallet.transactions || []).map((t: any) => <div key={t.id} className="muted">
          ৳{t.amount} — {t.source || t.type || ''} — {t.status || ''} {t.created_at ? dt(t.created_at) : ''}</div>)}
      </>}
    </div>
    <div className="card"><h3>🏦 পেআউট সেটিংস ও KYC</h3>
      <select value={f.payout_method} onChange={(e) => setF({ ...f, payout_method: e.target.value })}>
        <option value="">পেমেন্ট মাধ্যম বেছে নিন</option><option>বিকাশ (bKash)</option>
        <option>নগদ (Nagad)</option><option>ব্যাংক অ্যাকাউন্ট</option></select>
      <input placeholder="নম্বর / অ্যাকাউন্ট তথ্য" value={f.payout_details} onChange={(e) => setF({ ...f, payout_details: e.target.value })} />
      <input placeholder="আইনগত নাম (NID অনুযায়ী)" value={f.legal_name} onChange={(e) => setF({ ...f, legal_name: e.target.value })} />
      <input placeholder="ট্যাক্স আইডি / TIN (থাকলে)" value={f.tax_id} onChange={(e) => setF({ ...f, tax_id: e.target.value })} />
      <input placeholder="ঠিকানা" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
      <button className="btn" onClick={async () => {
        const r = await act(() => api('/creator/payout-settings', 'POST', f));
        if (r) toast4(r.note || '✅ পেআউট সেটিংস সেভ হয়েছে');
      }}>সেভ করুন</button>
      <p className="muted">টাকা পাঠানোর আগে পরিচয় যাচাই (KYC) লাগতে পারে। পেমেন্ট মাধ্যম যুক্ত না হওয়া পর্যন্ত টাকা পাঠানো হয় না।</p>
    </div>
    {insights.length > 0 && <div className="card"><h3>🤖 AI অন্তর্দৃষ্টি</h3>
      {insights.map((s, i) => <div key={i}>• {s}</div>)}
      <p className="muted">এগুলো আপনার আসল পরিসংখ্যান থেকে বানানো পরামর্শ।</p></div>}
  </div>;
}

export function BusinessInsights() {
  const [lines, setLines] = useState<string[] | null>(null);
  useEffect(() => {
    api('/recommendations').then((r: any) => setLines(r.insights || r.business_insights || [])).catch(() => setLines([]));
  }, []);
  return <div className="card"><h3>🤖 AI ব্যবসায়িক অন্তর্দৃষ্টি</h3>
    {lines === null && <p className="muted">লোড হচ্ছে…</p>}
    {lines?.length === 0 && <p className="muted">এখনো অন্তর্দৃষ্টি বানানোর মতো তথ্য নেই — পেজ/পণ্যে কার্যকলাপ বাড়লে এখানে পরামর্শ আসবে।</p>}
    {(lines || []).map((s, i) => <div key={i}>• {s}</div>)}
  </div>;
}

/* ---------------- Recommendations ---------------- */
export function RecommendationsSection({ go }: any) {
  const [items, setItems] = useState<any[] | null>(null);
  useEffect(() => {
    api('/recommendations').then((r: any) => setItems(r.posts || r.recommendations || r.items || []))
      .catch(() => setItems([]));
  }, []);
  if (items !== null && items.length === 0) return null;
  return <div className="card"><h3>⭐ আপনার জন্য প্রস্তাবিত</h3>
    {items === null && <p className="muted">লোড হচ্ছে…</p>}
    {(items || []).slice(0, 6).map((p: any) => <div key={p.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
      <b>{p.headline || p.title || (p.body || '').slice(0, 80) || 'পোস্ট'}</b>
      <div className="muted">{p.author?.name || p.author_name || ''} · ❤️ {p.reaction_total ?? 0} · 💬 {p.comment_count ?? 0}</div>
    </div>)}
    <button className="btn small grey" style={{ marginTop: 8 }} onClick={() => go && go('explore')}>🧭 এক্সপ্লোরে আরও দেখুন</button>
  </div>;
}

/* ---------------- Keyboard shortcuts ---------------- */
export function useKeyboardShortcuts(go: (v: string, id?: number) => void, openHelp: () => void) {
  const lastG = useRef(0);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '?') { openHelp(); return; }
      if (e.key === '/') { e.preventDefault(); go('search'); return; }
      if (e.key === 'g') { lastG.current = Date.now(); return; }
      if (Date.now() - lastG.current < 900) {
        if (e.key === 'h') go('home');
        else if (e.key === 'n') go('news');
        else if (e.key === 'r') go('reels');
        else if (e.key === 'e') go('explore');
        else if (e.key === 'm') go('messenger');
        lastG.current = 0;
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [go, openHelp]);
}

export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return <div className="modalback" onClick={onClose}>
    <div className="card modalbox" onClick={(e) => e.stopPropagation()}>
      <h3>⌨️ কিবোর্ড শর্টকাট</h3>
      <table><tbody>
        <tr><td><b>g তারপর h</b></td><td>হোম</td></tr>
        <tr><td><b>g তারপর n</b></td><td>খবর</td></tr>
        <tr><td><b>g তারপর r</b></td><td>রিলস</td></tr>
        <tr><td><b>g তারপর e</b></td><td>এক্সপ্লোর</td></tr>
        <tr><td><b>g তারপর m</b></td><td>মেসেঞ্জার</td></tr>
        <tr><td><b>/</b></td><td>খুঁজুন</td></tr>
        <tr><td><b>?</b></td><td>এই সাহায্য</td></tr>
      </tbody></table>
      <button className="btn" style={{ marginTop: 10 }} onClick={onClose}>বন্ধ করুন</button>
    </div>
  </div>;
}
