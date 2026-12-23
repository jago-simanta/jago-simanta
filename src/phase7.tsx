import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { Empty, toast, errMsg } from './components';

// Phase 7: জাগো সীমান্ত চ্যাট, সেবা ঘর (261 সেবা), ইসলামিক, শিক্ষা,
// সাহায্য ও এলাকা, কাছের জায়গা, টাকার হিসাব, ফ্যাক্ট-চেক, পোস্ট অনুবাদ.
// Honest labels everywhere: external links say (বাইরের লিংক), news-based
// services say they have no live data, empty states never invent content.

const bn = (n: any) => Number(n || 0).toLocaleString('bn-BD');
const taka = (n: any) => '৳' + Number(n || 0).toLocaleString('bn-BD', { maximumFractionDigits: 2 });
const dt = (s: any) => (s ? new Date(String(s).length <= 10 ? s + 'T12:00:00' : String(s).endsWith('Z') || String(s).includes('+') ? s : s + 'Z').toLocaleString('bn-BD') : '');
const arr = (r: any, ...keys: string[]): any[] => {
  if (Array.isArray(r)) return r;
  for (const k of keys) if (Array.isArray(r?.[k])) return r[k];
  return [];
};
function useLoad<T = any>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const load = () => {
    if (!path) { setData(null); return; }
    api(path).then((r) => { setData(r); setErr(''); })
      .catch((e: any) => { setData(null); setErr(e?.message || 'লোড করা যায়নি'); });
  };
  useEffect(() => { load(); }, deps);
  return { data, err, load, setData };
}
const LoadErr = ({ err, retry }: { err: string; retry: () => void }) => (
  <div className="card empty">এখন লোড করা যাচ্ছে না ({err})।<br />
    <button className="btn small" style={{ marginTop: 8 }} onClick={retry}>আবার চেষ্টা করুন</button></div>
);
const LoginNote = ({ go, text }: { go: any; text: string }) => (
  <div className="card empty">{text}<br />
    <button className="btn small" style={{ marginTop: 8 }} onClick={() => go('auth')}>লগইন করুন</button></div>
);
function Tabs({ tabs, tab, set }: { tabs: [string, string][]; tab: string; set: (t: string) => void }) {
  return <div className="tabs" role="tablist">{tabs.map(([k, label]) => (
    <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => set(k)}>{label}</button>))}</div>;
}
const ExtBtn = ({ href, label, green }: { href: string; label: string; green?: boolean }) => (
  <a className={'btn small' + (green ? ' green' : ' grey')} href={href} target="_blank" rel="noreferrer"
    style={{ display: 'inline-block', margin: '4px 6px 4px 0' }}>{label} (বাইরের লিংক) ↗</a>
);
const speak = (text: string, lang = 'bn-BD') => {
  try {
    if (!('speechSynthesis' in window)) { toast('এই ব্রাউজারে শোনার সুবিধা নেই'); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.85;
    window.speechSynthesis.speak(u);
  } catch { toast('শোনানো যাচ্ছে না'); }
};

/* ---------------- 🌐 পোস্ট অনুবাদ ---------------- */
// PostCard (components.tsx) has no children/extra slot, so this renders as a
// compact strip under a post (wired under Home feed posts in App.tsx) and is
// also usable standalone with pasted text (inside JagoChatView).
export function TranslateButton({ post }: { post?: any }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState('en');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  const postText = post ? [post.headline, post.title, post.body, post.description].filter(Boolean).join('\n') : '';
  const run = async () => {
    const src = post ? postText : text.trim();
    if (!src) { toast('অনুবাদের জন্য লেখা দিন'); return; }
    setBusy(true); setRes(null);
    try { setRes(await api('/translate-post', 'POST', { post_id: post?.id ?? null, text: src, target })); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div className="p7-translate">
    <button className="btn small grey" onClick={() => setOpen(!open)}>🌐 অনুবাদ</button>
    {open && <div className="card" style={{ marginTop: 8 }}>
      <div className="chips">{([['bn', 'বাংলা'], ['en', 'English'], ['ar', 'العربية']] as const).map(([k, l]) => (
        <button key={k} className={'chip' + (target === k ? ' active' : '')} onClick={() => setTarget(k)}>{l}</button>))}</div>
      {!post && <textarea placeholder="যে লেখা অনুবাদ করতে চান এখানে লিখুন…" value={text} onChange={(e) => setText(e.target.value)} />}
      <button className="btn small" disabled={busy} onClick={run}>{busy ? 'অনুবাদ হচ্ছে…' : '🌐 অনুবাদ করুন'}</button>
      {res && <div style={{ marginTop: 10 }}>
        {res.translated
          ? <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }} dir={target === 'ar' ? 'rtl' : 'ltr'}>{res.translated}</p>
          : <p className="muted">অনুবাদ এখন পাওয়া যাচ্ছে না।</p>}
        <div className="muted">{res.source ? 'উৎস: ' + res.source : ''}{res.cached ? ' · আগের অনুবাদ থেকে' : ''}{res.note ? ' · ' + res.note : ''}</div>
      </div>}
    </div>}
  </div>;
}

/* ---------------- 🤖 জাগো সীমান্ত চ্যাট ---------------- */
const CHAT_SUGGESTIONS = ['আজকের খবর', 'নামাজের সময়', 'আবহাওয়া', 'সেবা ঘর', 'বই খুঁজুন'];
export function JagoChatView({ me, go }: any) {
  const [msgs, setMsgs] = useState<any[]>([{ role: 'bot', text: 'আসসালামু আলাইকুম! আমি জাগো সীমান্ত। খবর, নামাজের সময়, আবহাওয়া, সেবা ঘর, বই — যা জানতে চান লিখুন।' }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>(CHAT_SUGGESTIONS);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => { boxRef.current?.scrollTo(0, boxRef.current.scrollHeight); }, [msgs, busy]);
  const send = async (raw?: string) => {
    const message = (raw ?? input).trim();
    if (!message || busy) return;
    setInput('');
    setMsgs((m) => [...m, { role: 'me', text: message }]);
    setBusy(true);
    try {
      const r = await api('/jago-chat', 'POST', { message });
      setMsgs((m) => [...m, { role: 'bot', text: r.answer || 'দুঃখিত, উত্তর পাওয়া যায়নি।', cards: arr(r, 'cards'), note: r.note, source: r.source }]);
      if (Array.isArray(r.suggestions) && r.suggestions.length) setSuggestions(r.suggestions);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: 'bot', text: 'এখন উত্তর দেওয়া যাচ্ছে না (' + (e?.message || 'সমস্যা হয়েছে') + ')। একটু পরে আবার চেষ্টা করুন।' }]);
    }
    setBusy(false);
  };
  return <div>
    <div className="card"><h2>🤖 জাগো সীমান্ত চ্যাট</h2>
      <p className="muted">লগইন ছাড়াই প্রশ্ন করতে পারবেন। উত্তর আমাদের খবর, সেবা ঘর ও বইঘর থেকে আসে — সব উত্তর সবসময় সঠিক নাও হতে পারে, গুরুত্বপূর্ণ তথ্য যাচাই করে নিন।</p>
      <div className="chatbox" ref={boxRef}>
        {msgs.map((m, i) => <div key={i} className={'msg' + (m.role === 'me' ? ' mine' : '')} style={{ maxWidth: '92%' }}>
          <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
          {m.cards?.length > 0 && <div style={{ marginTop: 8 }}>{m.cards.map((c: any, j: number) => (
            <button key={j} className="p7-chatcard" onClick={() => c.view && go(c.view, c.id)}>
              {c.image && <img loading="lazy" src={c.image} alt="" />}
              <span>{c.title}</span></button>))}</div>}
          {m.source && <div className="muted" style={{ marginTop: 6, fontSize: 12 }}>উৎস: {m.source}</div>}
          {m.note && <div className="muted" style={{ marginTop: 2, fontSize: 12 }}>{m.note}</div>}
        </div>)}
        {busy && <div className="msg">ভাবছি…</div>}
      </div>
      <div className="chips">{suggestions.map((s) => (
        <button key={s} className="chip" disabled={busy} onClick={() => send(s)}>{s}</button>))}</div>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="আপনার প্রশ্ন লিখুন…" value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button className="btn" disabled={busy} onClick={() => send()}>পাঠান</button>
      </div>
    </div>
    <div className="card"><h3>🌐 লেখা অনুবাদ</h3>
      <p className="muted">যেকোনো লেখা বাংলা / English / العربية অনুবাদ করুন। পোস্টের নিচেও 🌐 অনুবাদ বাটন আছে।</p>
      <TranslateButton /></div>
  </div>;
}

/* ---------------- 🏛 সেবা ঘর ---------------- */
const badgeOf = (b: any): [string, string] => {
  const s = String(b || '');
  if (s === 'auto' || s.includes('অটো')) return ['● অটো আপডেট', 'p7-badge-auto'];
  if (s === 'news' || s.includes('খবর')) return ['খবরভিত্তিক', 'p7-badge-news'];
  if (s === 'own' || s === 'written' || s.includes('লেখা')) return ['নিজেদের লেখা', 'p7-badge-own'];
  return [s || 'সেবা', 'p7-badge-own'];
};
function ServiceCard({ s, open }: { s: any; open: (s: any) => void }) {
  const [label, cls] = badgeOf(s.badge);
  return <button className="p7-tool" onClick={() => open(s)}>
    <span className="p7-toolicon">{s.icon || '🛎'}</span>
    <b>{s.name}</b>
    <span className={'p7-badge ' + cls}>{label}</span>
  </button>;
}
/* Owner rule (2026-12-24): Menu has exactly TWO tools — 📚 বইঘর and
   🛎 সেবা ঘর. Every other extra service lives inside সেবা ঘর, grouped
   by category below (261 sebaghar services above + these extras).
   login:true entries need an account, same as before. */
const EXTRA_GROUPS: { title: string; items: [string, string, string, boolean?][] }[] = [
  { title: '📰 খবর ও মিডিয়া', items: [
    ['news', '📰', 'খবর'], ['live', '🔴', 'লাইভ'], ['explore', '🧭', 'এক্সপ্লোর'],
    ['tvradio', '📺', 'লাইভ টিভি ও রেডিও'], ['epaper', '🗞', 'ই-পেপার'],
    ['tips', '🕵️', 'গোপন খবর পাঠান'], ['reporter', '🧑‍💼', 'সাংবাদিক ডেস্ক', true],
    ['editor', '🎨', 'ছবি-ভিডিও এডিটর', true], ['studio11', '🎬', 'নিউজ স্টুডিও'],
    ['design11', '🖼', 'ডিজাইন'], ['factcheck', '📰', 'ফ্যাক্ট-চেক'],
  ] },
  { title: '🕌 ইসলামিক ও দ্বীন', items: [
    ['islamic', '🕌', 'ইসলামিক'], ['mosque', '🕌', 'মসজিদ ও জামাত'],
    ['deen11', '🕌', 'দ্বীন'], ['qurbani11', '🐄', 'কোরবানি ও হজ'],
  ] },
  { title: '🎓 শিক্ষা', items: [
    ['education', '🎓', 'শিক্ষা'], ['schoolexam', '🏫', 'স্কুল ও পরীক্ষা', true],
    ['quiz', '🧠', 'কুইজ', true], ['qa', '❓', 'প্রশ্ন-উত্তর'], ['forum', '🗣', 'ফোরাম'],
  ] },
  { title: '🏥 স্বাস্থ্য ও সাহায্য', items: [
    ['services', '🛎', 'সেবা ও তথ্য'], ['blood', '🩸', 'রক্তদাতা'],
    ['helplocal', '🏥', 'সাহায্য ও এলাকা'], ['emergency', '🚑', 'জরুরি নম্বর'],
    ['sos11', '🚨', 'জরুরি ও এলাকা'], ['healthvault', '💊', 'স্বাস্থ্য ও ভল্ট'],
    ['foodhealth11', '🍽', 'খাবার ও স্বাস্থ্য'], ['access11', '♿', 'সবার জন্য'],
    ['familyvillage', '👨‍👩‍👧', 'পরিবার ও গ্রাম'], ['fundraisers', '💝', 'তহবিল সংগ্রহ'],
  ] },
  { title: '💼 কাজ ও টাকা-পয়সা', items: [
    ['jobs', '🧑‍💼', 'চাকরি'], ['directory', '🏪', 'ব্যবসা ডিরেক্টরি'],
    ['money', '💰', 'টাকার হিসাব', true], ['business9', '🧾', 'দোকান ও কাজ', true],
    ['accounts10', '🕌', 'হিসাব ও ব্যবসা', true], ['bazaar10', '🔨', 'নিলাম ও অফার'],
    ['property', '🏠', 'ভাড়া-জমি-গাড়ি'], ['work11', '🧠', 'কাজের বোর্ড', true],
    ['more10', '🌍', 'চাকরি ও অফলাইন'], ['creator', '⭐', 'ক্রিয়েটর ও আয়', true],
    ['business', '💼', 'বিজনেস', true], ['orders', '📦', 'আমার অর্ডার', true],
  ] },
  { title: '🗺 এলাকা ও ভ্রমণ', items: [
    ['nearby', '🗺', 'কাছের জায়গা'], ['tidetravel', '🏖', 'জোয়ার ও ভ্রমণ'],
    ['org', '🤝', 'এনজিও ও ইউনিয়ন'], ['fish11', '🐟', 'মাছ ও নৌকা'],
  ] },
  { title: '🧰 টুলস ও দরকারি', items: [
    ['jagochat', '🤖', 'জাগো সীমান্ত চ্যাট'], ['tools', '🧰', 'টুলস ও পোস্টার'],
    ['tools10', '🧮', 'টুলস ও শিট'], ['calendar', '🗓', 'ক্যালেন্ডার', true],
    ['calendar10', '🗓', 'বাংলা-হিজরি ক্যালেন্ডার'], ['notes', '📝', 'আমার নোট', true],
    ['cards10', '💌', 'কার্ড ও স্ক্যানার'], ['docs11', '✉️', 'চিঠি ও চুক্তি'],
    ['biodata', '💍', 'বিয়ের বায়োডাটা', true], ['info', 'ℹ️', 'দরকারি তথ্য'],
    ['ai', '🤖', 'জাগো সীমান্ত AI', true], ['favorites', '⭐', 'পছন্দের', true],
    ['callhistory', '📞', 'কলের ইতিহাস', true],
  ] },
  { title: '🎵 বিনোদন ও খেলা', items: [
    ['audio', '🎙', 'অডিও রুম', true], ['podcasts', '🎧', 'পডকাস্ট', true],
    ['music', '🎵', 'গান'], ['musicvoice11', '🎹', 'গান ও কণ্ঠ'],
    ['sports', '🏏', 'খেলার মাঠ'], ['tournament', '🏆', 'টুর্নামেন্ট ও খেলা'],
    ['contest', '📸', 'প্রতিযোগিতা'], ['points', '🏅', 'পয়েন্ট ও ব্যাজ', true],
    ['creative9', '💌', 'কার্ড ও সার্টিফিকেট'], ['life10', '✅', 'কাজ ও স্বাস্থ্য', true],
    ['playread10', '🧩', 'খেলা ও বই'], ['watchparty', '🎬', 'ওয়াচ পার্টি', true],
    ['photos', '🖼', 'ছবি'], ['stories', '⭕', 'স্টোরি'],
  ] },
];
export function SebagharView({ me, go, sub }: any) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  // In-tool content is a real nav level (sub): menu -> সেবা ঘর -> list ->
  // detail, phone back steps detail -> list -> সেবা ঘর -> menu. Extra
  // services opened from here are normal views, so back returns here.
  const seg = String(sub || '').split('/').filter(Boolean);
  const mode: 'tools' | 'list' | 'detail' =
    seg[0] === 'detail' && seg[1] ? 'detail' : seg[0] === 'list' ? 'list' : 'tools';
  const listKind = seg[1] === 'q' ? 'q' : 'cat';
  const listValue = seg.slice(2).join('/');
  const listTitle = mode === 'list'
    ? (listKind === 'q' ? '🔍 “' + listValue + '” খোঁজার ফল' : listValue) : '';
  const [services, setServices] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const loadHome = () => api('/sebaghar').then((r) => { setData(r); setErr(''); })
    .catch((e: any) => setErr(e?.message || 'লোড করা যায়নি'));
  useEffect(() => { loadHome(); }, []);
  useEffect(() => {
    if (mode === 'list') {
      setBusy(true); setServices([]);
      api('/sebaghar?' + listKind + '=' + encodeURIComponent(listValue))
        .then((r) => setServices(arr(r, 'services')))
        .catch((e) => errMsg(e)).finally(() => setBusy(false));
    } else if (mode === 'detail') {
      setBusy(true); setDetail(null);
      api('/sebaghar/' + seg[1]).then(setDetail)
        .catch((e) => errMsg(e)).finally(() => setBusy(false));
      window.scrollTo(0, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub]);
  const openTool = (t: any) => go('sebaghar', undefined,
    'list/cat/' + (t.cat || t.key || t.name));
  const search = () => { if (q.trim()) go('sebaghar', undefined, 'list/q/' + q.trim()); };
  const openService = (s: any) => go('sebaghar', undefined, 'detail/' + s.id);
  const tools = arr(data, 'tools');
  const total = data?.total ?? services.length;
  const svc = detail?.service;
  const [svcBadge, svcBadgeCls] = badgeOf(svc?.badge);
  const isNewsBased = svc && (svc.badge === 'news' || String(svc.badge || '').includes('খবর'));
  return <div>
    <div className="card" style={{ textAlign: 'center' }}>
      <h2>🛎 জাগো সীমান্ত সেবা ঘর</h2>
      <p style={{ margin: '4px 0' }}>আপনার প্রয়োজনীয় সেবা পেতে ক্লিক করুন</p>
      <p className="muted" style={{ margin: 0 }}>{data ? bn(total) + 'টি সেবা আপনার হাতের মুঠোয়' : 'সেবা লোড হচ্ছে…'}</p>
      <div className="row" style={{ marginTop: 10 }}>
        <input style={{ flex: 1 }} placeholder="সেবা খুঁজুন (যেমন: জন্ম নিবন্ধন, পাসপোর্ট)…" value={q}
          onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
        <button className="btn" disabled={busy} onClick={search}>🔍 খুঁজুন</button>
      </div>
    </div>
    {err && !data && <LoadErr err={err} retry={loadHome} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}

    {mode === 'tools' && data && <>
      {tools.length === 0 && <Empty text="এখনো কোনো সেবা যোগ হয়নি।" />}
      <div className="p7-grid">
        {tools.map((t: any, i: number) => (
          <button key={t.name || i} className="p7-tool" disabled={busy} onClick={() => openTool(t)}>
            <span className="p7-toolicon">{t.icon || '🛎'}</span><b>{t.name}</b>
            <span className="muted">{bn(t.count)}টি সেবা</span>
          </button>))}
      </div>
      {EXTRA_GROUPS.map((g) => (
        <div key={g.title} className="card">
          <h3 style={{ marginTop: 0 }}>{g.title}</h3>
          <div className="p7-grid">
            {g.items.map(([v, ic, label, login]) => (
              <button key={v} className="p7-tool" onClick={() => {
                if (login && !me) { toast('আগে লগইন করুন'); go('auth'); } else go(v);
              }}>
                <span className="p7-toolicon">{ic}</span><b>{label}</b>
              </button>))}
          </div>
        </div>))}
      <p className="muted">● অটো আপডেট = নিজে নিজে হালনাগাদ হয় · খবরভিত্তিক = আমাদের প্রকাশিত খবর থেকে আসে, লাইভ তথ্য নয় · নিজেদের লেখা = একবার লেখা তথ্য। সরকারি আবেদন ও টাকা-পয়সার কাজ শেষ হয় সরকারি/প্রদানকারীর নিজের ওয়েবসাইটে।</p>
    </>}

    {mode === 'list' && <div className="card">
      <button className="btn small grey" onClick={() => window.history.back()}>⬅ সব টুল</button>
      <h3 style={{ marginTop: 10 }}>{listTitle} <span className="muted">({bn(services.length)}টি)</span></h3>
      {services.length === 0 && <Empty text="এই খোঁজে কোনো সেবা পাওয়া যায়নি। অন্য নামে খুঁজে দেখুন।" />}
      <div className="p7-grid">{services.map((s: any) => <ServiceCard key={s.id} s={s} open={openService} />)}</div>
    </div>}

    {mode === 'detail' && !svc && <Empty text="সেবা লোড হচ্ছে…" />}
    {mode === 'detail' && svc && <div className="card">
      <button className="btn small grey" onClick={() => window.history.back()}>⬅ ফিরে যান</button>
      <h2 style={{ marginTop: 10 }}>{svc.icon || '🛎'} {svc.name}</h2>
      <span className={'p7-badge ' + svcBadgeCls}>{svcBadge}</span>
      {svc.cat && <span className="pill" style={{ marginLeft: 6 }}>{svc.cat}</span>}
      {isNewsBased && <p className="muted">ℹ️ এটি খবরভিত্তিক সেবা — এখানে লাইভ তথ্য নেই; নিচে এই বিষয়ে আমাদের প্রকাশিত খবর দেখানো হচ্ছে। খবর না থাকলে খালি দেখাবে, ভুয়া তথ্য দেখানো হয় না।</p>}
      {svc.description && <p style={{ whiteSpace: 'pre-wrap' }}>{svc.description}</p>}
      {svc.body && <p style={{ whiteSpace: 'pre-wrap' }}>{svc.body}</p>}
      <div style={{ marginTop: 8 }}>
        {arr(svc, 'links').filter((l: any) => !String(l.url).includes('google.com/search')).map((l: any, i: number) => (
          <span key={i}><ExtBtn href={l.url} label={'🔗 সরাসরি সাইটে যান' + (l.label ? ' — ' + l.label.replace(/^✅\s*/, '') : '')} green />
            {l.note && <span className="muted">{l.note} </span>}</span>))}
        {arr(svc, 'links').every((l: any) => String(l.url).includes('google.com/search')) &&
          <span className="muted">এই সেবার সরাসরি অফিসিয়াল সাইট আমাদের কাছে নেই — নিচে গুগলে খুঁজে মূল সাইটে যান। </span>}
        <ExtBtn href={'https://www.google.com/search?q=' + encodeURIComponent(svc.query || svc.name)} label="🔎 গুগলে খুঁজুন" />
      </div>
      <h3 style={{ marginTop: 16 }}>📰 সম্পর্কিত খবর</h3>
      {arr(detail, 'related_news').length === 0 && <Empty text="এই বিষয়ে এখনো কোনো খবর প্রকাশ হয়নি।" />}
      {arr(detail, 'related_news').map((p: any) => (
        <button key={p.id} className="p7-newsrow" onClick={() => go('news')}>
          {(p.media_url || p.image) && <img loading="lazy" src={p.media_url || p.image} alt="" />}
          <span><b>{p.headline || p.title || p.body || 'খবর'}</b>
            {p.created_at && <span className="muted" style={{ display: 'block' }}>{dt(p.created_at)}</span>}</span>
        </button>))}
    </div>}
  </div>;
}

/* ---------------- 🕌 ইসলামিক ---------------- */
const COXS_BAZAR = { lat: 21.4272, lng: 92.0058, label: 'কক্সবাজার (ডিফল্ট জায়গা)' };
const PRAYER_LABELS: [string, string][] = [
  ['fajr', 'ফজর'], ['sunrise', 'সূর্যোদয়'], ['dhuhr', 'যোহর'],
  ['asr', 'আসর'], ['maghrib', 'মাগরিব'], ['isha', 'এশা'],
];
function Tasbih() {
  const [count, setCount] = useState(0);
  const [target, setTarget] = useState(33);
  const [rounds, setRounds] = useState(0);
  const tap = () => {
    const next = count + 1;
    if (next >= target) {
      setCount(0); setRounds((r) => r + 1);
      try { navigator.vibrate?.(200); } catch { /* ignore */ }
      toast('✅ ' + bn(target) + ' বার পূর্ণ হয়েছে! আলহামদুলিল্লাহ');
    } else setCount(next);
  };
  return <div className="card" style={{ textAlign: 'center' }}>
    <h3>📿 তসবিহ</h3>
    <div className="chips" style={{ justifyContent: 'center' }}>{[33, 99, 100].map((t) => (
      <button key={t} className={'chip' + (target === t ? ' active' : '')}
        onClick={() => { setTarget(t); setCount(0); }}>{bn(t)} বার</button>))}</div>
    <button className="p7-tasbih" onClick={tap} aria-label="তসবিহ গুনুন">
      <span style={{ fontSize: 54, fontWeight: 900 }}>{bn(count)}</span>
      <span className="muted">/ {bn(target)} — এখানে ট্যাপ করুন</span>
    </button>
    <p className="muted">পূর্ণ হয়েছে: {bn(rounds)} বার</p>
    <button className="btn grey" onClick={() => { setCount(0); setRounds(0); }}>↺ আবার শুরু করুন</button>
  </div>;
}
function Zakat() {
  const [f, setF] = useState<any>({});
  const num = (k: string) => Number(f[k]) || 0;
  const total = num('cash') + num('gold') + num('silver') + num('business');
  const nisab = num('nisab');
  const due = total * 0.025;
  const field = (k: string, label: string) => (
    <label className="muted">{label} (টাকা)
      <input type="number" min="0" inputMode="decimal" placeholder="0" value={f[k] || ''}
        onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>);
  return <div className="card"><h3>🧮 যাকাত হিসাব</h3>
    <p className="muted">নগদ টাকা, সোনা-রুপার বর্তমান দাম আর ব্যবসার মালের মূল্য বসান। ঋণ থাকলে তা বাদ দিয়ে হিসাব করুন।</p>
    <div className="grid2">
      {field('cash', '💵 নগদ টাকা ও ব্যাংকে জমা')}
      {field('gold', '🥇 সোনার বর্তমান মূল্য')}
      {field('silver', '🥈 রুপার বর্তমান মূল্য')}
      {field('business', '🏪 ব্যবসার মালের মূল্য')}
      {field('nisab', 'নিসাবের পরিমাণ (ঐচ্ছিক, আজকের দামে)')}
    </div>
    <p>মোট সম্পদ: <b>{taka(total)}</b></p>
    {nisab > 0 && total < nisab
      ? <p>আপনার সম্পদ নিসাবের ({taka(nisab)}) কম — এই হিসাবে যাকাত ফরজ হয় না।</p>
      : <p style={{ fontSize: 20 }}>যাকাত (২.৫%): <b style={{ color: 'var(--accent2)' }}>{taka(due)}</b></p>}
    <p className="muted">নিসাব: সোনা ৮৭.৪৮ গ্রাম অথবা রুপা ৬১২.৩৬ গ্রামের বর্তমান দামের সমান সম্পদ এক চান্দ্র বছর থাকলে যাকাত ফরজ হয়। সোনা-রুপার দাম বদলায়, তাই আজকের দাম জেনে নিসাবের ঘরে বসালে হিসাব ঠিক হবে। এটি সাধারণ হিসাব — নিজের অবস্থা অনুযায়ী আলেমের পরামর্শ নিন।</p>
  </div>;
}
function Ramadan() {
  const [place, setPlace] = useState(COXS_BAZAR);
  const { data: prayer, err, load } = useLoad<any>(
    `/services/prayer?lat=${place.lat}&lng=${place.lng}&tz_offset=${place.label === COXS_BAZAR.label ? 360 : -new Date().getTimezoneOffset()}`,
    [place.lat, place.lng]);
  const myLocation = () => {
    if (!navigator.geolocation) { toast('এই ব্রাউজারে অবস্থান (GPS) সুবিধা নেই'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => setPlace({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'আমার অবস্থান (GPS)' }),
      () => toast('অবস্থান পাওয়া যায়নি — কক্সবাজারের সময়ই দেখাচ্ছে'), { timeout: 10000 });
  };
  return <div className="card"><h3>🌙 রমজান — সেহরি ও ইফতার</h3>
    <p className="muted">জায়গা: {prayer?.place || place.label}{prayer?.date ? ' · ' + prayer.date : ''}</p>
    <button className="btn small green" onClick={myLocation}>📍 আমার অবস্থান অনুযায়ী দেখুন</button>
    {err && <p className="muted">সময় এখন পাওয়া যাচ্ছে না ({err})। <button className="btn small grey" onClick={load}>আবার চেষ্টা করুন</button></p>}
    {!prayer && !err && <p className="muted">লোড হচ্ছে…</p>}
    {prayer?.times && <>
      <div className="grid2" style={{ marginTop: 10 }}>
        <div className="p7-bigtime"><div className="muted">🌅 সেহরি শেষ (ফজরের আজানের আগে)</div>
          <b>{prayer.times.fajr || '—'}</b><div className="muted">ফজর শুরু: {prayer.times.fajr || '—'}</div></div>
        <div className="p7-bigtime"><div className="muted">🌇 ইফতার (মাগরিব)</div>
          <b>{prayer.times.maghrib || '—'}</b><div className="muted">সূর্যাস্তের সাথে সাথে</div></div>
      </div>
      <div className="statgrid" style={{ marginTop: 12 }}>
        {PRAYER_LABELS.map(([k, l]) => <div key={k}>{l}: <b>{prayer.times[k] || '—'}</b></div>)}
      </div>
      <p className="muted">সেহরি ফজরের আজানের আগেই শেষ করতে হয় — সাবধানতার জন্য কয়েক মিনিট আগে শেষ করুন। স্থানীয় মসজিদের ঘোষণাই চূড়ান্ত।</p>
    </>}
  </div>;
}
function Qibla() {
  const KAABA = { lat: 21.4225, lng: 39.8262 };
  const bearingFrom = (lat: number, lng: number) => {
    const rad = Math.PI / 180;
    const dLng = (KAABA.lng - lng) * rad;
    const y = Math.sin(dLng) * Math.cos(KAABA.lat * rad);
    const x = Math.cos(lat * rad) * Math.sin(KAABA.lat * rad)
      - Math.sin(lat * rad) * Math.cos(KAABA.lat * rad) * Math.cos(dLng);
    return (Math.atan2(y, x) / rad + 360) % 360;
  };
  const [bearing, setBearing] = useState(280);
  const [placeLabel, setPlaceLabel] = useState('কক্সবাজার থেকে কিবলা ২৮০° (পশ্চিম দিকে)');
  const [heading, setHeading] = useState<number | null>(null);
  const [compassOn, setCompassOn] = useState(false);
  const [compassMsg, setCompassMsg] = useState('');
  useEffect(() => {
    if (!compassOn) return;
    let got = false;
    const onOrient = (e: any) => {
      let h: number | null = null;
      if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
      else if (typeof e.alpha === 'number') h = (360 - e.alpha) % 360;
      if (h !== null && !Number.isNaN(h)) { got = true; setHeading(h); setCompassMsg(''); }
    };
    window.addEventListener('deviceorientationabsolute', onOrient as any);
    window.addEventListener('deviceorientation', onOrient as any);
    const t = setTimeout(() => {
      if (!got) setCompassMsg('এই ফোন/ব্রাউজারে কম্পাস সেন্সর পাওয়া যাচ্ছে না। উপরের ডিগ্রি অনুযায়ী পশ্চিম দিকে মুখ করুন, অথবা Chrome ব্রাউজারে খুলে আবার চেষ্টা করুন।');
    }, 3000);
    return () => {
      window.removeEventListener('deviceorientationabsolute', onOrient as any);
      window.removeEventListener('deviceorientation', onOrient as any);
      clearTimeout(t);
    };
  }, [compassOn]);
  const startCompass = async () => {
    const DOE: any = (window as any).DeviceOrientationEvent;
    if (!DOE) { setCompassMsg('এই ব্রাউজারে কম্পাস সুবিধা নেই। উপরের ডিগ্রি অনুযায়ী পশ্চিম দিকে মুখ করুন।'); return; }
    if (typeof DOE.requestPermission === 'function') {
      try {
        const r = await DOE.requestPermission();
        if (r !== 'granted') { setCompassMsg('কম্পাসের অনুমতি দেওয়া হয়নি — অনুমতি দিলে তীর ঘুরবে।'); return; }
      } catch { setCompassMsg('কম্পাস চালু করা যায়নি।'); return; }
    }
    setCompassOn(true); setCompassMsg('কম্পাস চালু হচ্ছে… ফোনটা সমান ধরে ধীরে ঘোরান।');
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition(
      (pos) => {
        const b = bearingFrom(pos.coords.latitude, pos.coords.longitude);
        setBearing(Math.round(b));
        setPlaceLabel('আপনার অবস্থান (GPS) থেকে কিবলা ' + bn(Math.round(b)) + '°');
      },
      () => { /* keep Cox's Bazar 280° label */ }, { timeout: 8000 });
  };
  const diff = heading === null ? null : ((bearing - heading + 540) % 360) - 180;
  const matched = diff !== null && Math.abs(diff) <= 5;
  return <div className="card" style={{ textAlign: 'center' }}>
    <h3>🧭 কিবলার দিক</h3>
    <p>{placeLabel}</p>
    <div className={'p7-compass' + (matched ? ' p7-compass-ok' : '')}>
      <div className="p7-compass-n">উত্তর</div>
      <div className="p7-compass-arrow" style={{ transform: `rotate(${diff === null ? bearing : diff}deg)` }}>⬆️🕋</div>
    </div>
    {matched
      ? <p style={{ color: 'var(--accent2)', fontWeight: 800, fontSize: 19 }}>✅ কিবলা মিলেছে!</p>
      : heading !== null
        ? <p className="muted">ফোন ধীরে ঘোরান — তীর সোজা উপরে উঠলেই কিবলা মিলবে। (আর {bn(Math.abs(Math.round(diff || 0)))}° {(diff || 0) > 0 ? 'ডানে' : 'বাঁয়ে'})</p>
        : <p className="muted">তীর কিবলার দিকে দেখাচ্ছে ({bn(bearing)}°)। ফোন ঘোরালে তীরও ঘুরতে কম্পাস চালু করুন।</p>}
    {!compassOn && <button className="btn green" onClick={startCompass}>🧭 কম্পাস চালু করুন</button>}
    {compassMsg && <p className="muted">{compassMsg}</p>}
  </div>;
}
export function IslamicView({ me, go }: any) {
  const [tab, setTab] = useState('quran');
  const { data, err, load } = useLoad<any>('/islamic');
  const [q, setQ] = useState('');
  const [surah, setSurah] = useState<any>(null);
  const [surahErr, setSurahErr] = useState('');
  const openSurah = async (s: any) => {
    if (!s.has_text) { toast('এই সূরার পাঠ শীঘ্রই আসবে'); return; }
    setSurah(null); setSurahErr('');
    try { const r = await api('/islamic/surah/' + s.n); setSurah(r.surah || r); window.scrollTo(0, 0); }
    catch (e: any) { setSurahErr(e?.message || 'পাঠ পাওয়া যায়নি'); }
  };
  const surahs = arr(data, 'surahs').filter((s: any) =>
    !q || String(s.name_bn || '').includes(q) || String(s.n) === q.trim());
  return <div>
    <div className="card"><h2>🕌 ইসলামিক</h2>
      {data?.source_note && <p className="muted">{data.source_note}</p>}</div>
    <Tabs tab={tab} set={setTab} tabs={[['quran', '📖 কুরআন'], ['hadith', '📜 হাদিস'], ['dua', '🤲 দোয়া'],
      ['tasbih', '📿 তসবিহ'], ['zakat', '🧮 যাকাত'], ['ramadan', '🌙 রমজান'], ['hajj', '🕋 হজ গাইড'], ['qibla', '🧭 কিবলা']]} />
    {err && ['quran', 'hadith', 'dua', 'hajj'].includes(tab) && <LoadErr err={err} retry={load} />}

    {tab === 'quran' && (surah || surahErr ? <div className="card">
      <button className="btn small grey" onClick={() => { setSurah(null); setSurahErr(''); }}>⬅ সব সূরা</button>
      {surahErr && <Empty text={'এই সূরার পাঠ এখন পাওয়া যাচ্ছে না (' + surahErr + ')।'} />}
      {surah && <>
        <h2 style={{ textAlign: 'center' }}>{bn(surah.n)}. সূরা {surah.name_bn} <span dir="rtl">{surah.name_ar}</span></h2>
        {surah.arabic && <div className="p7-arabic" dir="rtl" lang="ar">{surah.arabic}</div>}
        {surah.meaning_bn && <><h3>বাংলা অর্থ</h3><p className="booktext">{surah.meaning_bn}</p></>}
        {surah.source && <p className="muted">উৎস: {surah.source}</p>}
      </>}
    </div> : <div className="card"><h3>📖 আল-কুরআন — ১১৪টি সূরা</h3>
      <input placeholder="সূরার নাম বা নম্বর খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
      {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
      {data && surahs.length === 0 && <Empty text="এই নামে কোনো সূরা পাওয়া যায়নি।" />}
      {surahs.map((s: any) => (
        <button key={s.n} className="p7-newsrow" onClick={() => openSurah(s)}>
          <span className="pill">{bn(s.n)}</span>
          <span style={{ flex: 1 }}><b>সূরা {s.name_bn}</b> <span dir="rtl">{s.name_ar}</span>
            <span className="muted" style={{ display: 'block' }}>{bn(s.ayahs)} আয়াত{s.has_text ? ' · পাঠ আছে ✅' : ' · পাঠ শীঘ্রই'}</span></span>
        </button>))}
    </div>)}

    {tab === 'hadith' && <div>
      {!data && !err && <Empty text="লোড হচ্ছে…" />}
      {data && arr(data, 'hadith').length === 0 && <Empty text="এখনো হাদিস যোগ হয়নি।" />}
      {arr(data, 'hadith').map((h: any, i: number) => (
        <div className="card" key={i}><p style={{ whiteSpace: 'pre-wrap' }}>{h.text}</p>
          <p className="muted">{h.book ? '📚 ' + h.book : ''}{h.source ? ' · উৎস: ' + h.source : ''}</p></div>))}
    </div>}
    {tab === 'dua' && <div>
      {!data && !err && <Empty text="লোড হচ্ছে…" />}
      {data && arr(data, 'duas').length === 0 && <Empty text="এখনো দোয়া যোগ হয়নি।" />}
      {arr(data, 'duas').map((d: any, i: number) => (
        <div className="card" key={i}><h3>🤲 {d.title}</h3>
          {d.arabic && <div className="p7-arabic" dir="rtl" lang="ar">{d.arabic}</div>}
          {d.meaning_bn && <p style={{ whiteSpace: 'pre-wrap' }}>{d.meaning_bn}</p>}</div>))}
    </div>}
    {tab === 'tasbih' && <Tasbih />}
    {tab === 'zakat' && <Zakat />}
    {tab === 'ramadan' && <Ramadan />}
    {tab === 'hajj' && <div>
      {!data && !err && <Empty text="লোড হচ্ছে…" />}
      {data && arr(data, 'hajj').length === 0 && <Empty text="হজ গাইড এখনো যোগ হয়নি।" />}
      {arr(data, 'hajj').map((h: any, i: number) => (
        <div className="card" key={i}><h3>🕋 {h.title}</h3>
          <p style={{ whiteSpace: 'pre-wrap' }}>{h.text}</p></div>))}
    </div>}
    {tab === 'qibla' && <Qibla />}
  </div>;
}

/* ---------------- 🎓 শিক্ষা ---------------- */
const doneSetOf = (progress: any): Set<number> => {
  const s = new Set<number>();
  const list = Array.isArray(progress) ? progress : arr(progress, 'done', 'lessons', 'done_lessons');
  list.forEach((p: any) => {
    if (typeof p === 'number') s.add(p);
    else if (p && (p.done === undefined || p.done)) s.add(Number(p.lesson_id ?? p.id));
  });
  return s;
};
function Courses({ me, go }: any) {
  const { data, err, load } = useLoad<any>('/courses');
  const [f, setF] = useState<any>({});
  const [detail, setDetail] = useState<any>(null);
  const [lessonF, setLessonF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const courses = arr(data, 'courses');
  const create = async () => {
    if (!me) { toast('আগে লগইন করুন'); return; }
    if (!f.title?.trim()) { toast('কোর্সের নাম লিখুন'); return; }
    setBusy(true);
    try { await api('/courses', 'POST', f); toast('কোর্স তৈরি হয়েছে ✅'); setF({}); load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const open = async (c: any) => {
    try { setDetail(await api('/courses/' + c.id)); window.scrollTo(0, 0); }
    catch (e) { errMsg(e); }
  };
  const addLesson = async () => {
    if (!lessonF.title?.trim()) { toast('পাঠের নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/courses/' + detail.course.id + '/lessons', 'POST', lessonF);
      toast('পাঠ যোগ হয়েছে ✅'); setLessonF({}); open(detail.course);
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const toggleDone = async (lesson: any, done: boolean) => {
    if (!me) { toast('অগ্রগতি সেভ করতে আগে লগইন করুন'); return; }
    try {
      await api('/courses/' + detail.course.id + '/progress', 'POST', { lesson_id: lesson.id, done });
      open(detail.course);
    } catch (e) { errMsg(e); }
  };
  if (detail?.course) {
    const lessons = arr(detail, 'lessons');
    const done = doneSetOf(detail.progress);
    return <div className="card">
      <button className="btn small grey" onClick={() => setDetail(null)}>⬅ সব কোর্স</button>
      <h2 style={{ marginTop: 10 }}>🎓 {detail.course.title}</h2>
      {detail.course.description && <p style={{ whiteSpace: 'pre-wrap' }}>{detail.course.description}</p>}
      <p className="muted">{bn(lessons.length)}টি পাঠ{me ? ' · শেষ করেছেন ' + bn(lessons.filter((l: any) => done.has(l.id)).length) + 'টি' : ''}</p>
      {lessons.length === 0 && <Empty text="এই কোর্সে এখনো কোনো পাঠ যোগ হয়নি।" />}
      {lessons.map((l: any, i: number) => (
        <div key={l.id} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
          <label className="row" style={{ alignItems: 'flex-start' }}>
            <input type="checkbox" style={{ width: 22, height: 22, flex: '0 0 auto' }}
              checked={done.has(l.id)} onChange={(e) => toggleDone(l, e.target.checked)} />
            <b>{bn(i + 1)}. {l.title}</b>
          </label>
          {(l.body || l.content) && <p style={{ whiteSpace: 'pre-wrap' }}>{l.body || l.content}</p>}
          {l.video_url && <ExtBtn href={l.video_url} label="🎥 ভিডিও পাঠ দেখুন" />}
        </div>))}
      {me ? <details><summary>➕ নতুন পাঠ যোগ করুন</summary>
        <input placeholder="পাঠের নাম *" value={lessonF.title || ''} onChange={(e) => setLessonF({ ...lessonF, title: e.target.value })} />
        <textarea placeholder="পাঠের লেখা…" value={lessonF.body || ''} onChange={(e) => setLessonF({ ...lessonF, body: e.target.value })} />
        <input placeholder="ভিডিও লিংক (ঐচ্ছিক)" value={lessonF.video_url || ''} onChange={(e) => setLessonF({ ...lessonF, video_url: e.target.value })} />
        <button className="btn" disabled={busy} onClick={addLesson}>পাঠ যোগ করুন</button>
      </details> : <p className="muted">পাঠ যোগ করতে ও অগ্রগতি সেভ করতে লগইন করুন।</p>}
    </div>;
  }
  return <div>
    {err && <LoadErr err={err} retry={load} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {data && courses.length === 0 && <Empty text="এখনো কোনো কোর্স নেই। লগইন করে প্রথম কোর্সটি তৈরি করুন।" />}
    {courses.map((c: any) => (
      <div className="card" key={c.id}>
        <h3>🎓 {c.title}</h3>
        {c.description && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{c.description}</p>}
        <p className="muted">{[c.category, c.level, c.lesson_count != null ? bn(c.lesson_count) + 'টি পাঠ' : '', c.teacher_name || c.author_name].filter(Boolean).join(' · ')}</p>
        <button className="btn small" onClick={() => open(c)}>কোর্স খুলুন</button>
      </div>))}
    {me ? <div className="card"><h3>➕ নতুন কোর্স তৈরি করুন</h3>
      <input placeholder="কোর্সের নাম *" value={f.title || ''} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <textarea placeholder="কোর্স সম্পর্কে লিখুন…" value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <div className="grid2">
        <input placeholder="বিষয় (যেমন: গণিত, ইংরেজি)" value={f.category || ''} onChange={(e) => setF({ ...f, category: e.target.value })} />
        <select value={f.level || ''} onChange={(e) => setF({ ...f, level: e.target.value })}>
          <option value="">স্তর বেছে নিন</option><option>শিশু</option><option>প্রাথমিক</option>
          <option>মাধ্যমিক</option><option>উচ্চমাধ্যমিক</option><option>সবার জন্য</option></select>
      </div>
      <button className="btn" disabled={busy} onClick={create}>কোর্স তৈরি করুন</button>
    </div> : <LoginNote go={go} text="কোর্স তৈরি করতে লগইন করুন। কোর্স দেখা সবার জন্য খোলা।" />}
  </div>;
}
function EnglishLearn() {
  const { data, err, load } = useLoad<any>('/education/english');
  const [idx, setIdx] = useState(0);
  const [flip, setFlip] = useState(false);
  const vocab = arr(data, 'vocab', 'words');
  const wod = data?.word_of_day;
  const card = vocab.length ? vocab[((idx % vocab.length) + vocab.length) % vocab.length] : null;
  return <div>
    {err && <LoadErr err={err} retry={load} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {wod && <div className="card" style={{ textAlign: 'center' }}>
      <h3>🌟 আজকের ইংরেজি শব্দ</h3>
      <div style={{ fontSize: 34, fontWeight: 900 }}>{wod.word}</div>
      <p>{wod.meaning_bn || wod.meaning}</p>
      {wod.example && <p className="muted">{wod.example}</p>}
      <button className="btn small green" onClick={() => speak(wod.word + '. ' + (wod.example || ''), 'en-US')}>🔊 শুনুন</button>
    </div>}
    {data && vocab.length === 0 && <Empty text="শব্দের তালিকা এখনো যোগ হয়নি।" />}
    {card && <div className="card" style={{ textAlign: 'center' }}>
      <h3>🃏 শব্দ কার্ড ({bn((((idx % vocab.length) + vocab.length) % vocab.length) + 1)}/{bn(vocab.length)})</h3>
      <button className="p7-flash" onClick={() => setFlip(!flip)}>
        {flip ? <><b style={{ fontSize: 26 }}>{card.meaning_bn || card.meaning}</b>
            <span className="muted">আবার ট্যাপ করলে ইংরেজি শব্দ</span></>
          : <><b style={{ fontSize: 30 }}>{card.word}</b>
            <span className="muted">অর্থ দেখতে ট্যাপ করুন</span></>}
      </button>
      <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
        <button className="btn grey" onClick={() => { setIdx(idx - 1); setFlip(false); }}>⬅ আগের</button>
        <button className="btn green" onClick={() => speak(card.word, 'en-US')}>🔊 শুনুন</button>
        <button className="btn grey" onClick={() => { setIdx(idx + 1); setFlip(false); }}>পরের ➡</button>
      </div>
    </div>}
    {arr(data, 'lessons').map((l: any, i: number) => (
      <div className="card" key={i}><details><summary>📘 {l.title}</summary>
        <p style={{ whiteSpace: 'pre-wrap' }}>{l.body || l.content}</p></details></div>))}
  </div>;
}
const BN_VOWELS = ['অ', 'আ', 'ই', 'ঈ', 'উ', 'ঊ', 'ঋ', 'এ', 'ঐ', 'ও', 'ঔ'];
const BN_CONS = ['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ', 'ছ', 'জ', 'ঝ', 'ঞ', 'ট', 'ঠ', 'ড', 'ঢ', 'ণ', 'ত', 'থ', 'দ', 'ধ', 'ন', 'প', 'ফ', 'ব', 'ভ', 'ম', 'য', 'র', 'ল', 'শ', 'ষ', 'স', 'হ', 'ড়', 'ঢ়', 'য়'];
const BN_NUMS: [string, string][] = [['১', 'এক'], ['২', 'দুই'], ['৩', 'তিন'], ['৪', 'চার'], ['৫', 'পাঁচ'], ['৬', 'ছয়'], ['৭', 'সাত'], ['৮', 'আট'], ['৯', 'নয়'], ['১০', 'দশ'], ['১১', 'এগারো'], ['১২', 'বারো'], ['১৩', 'তেরো'], ['১৪', 'চৌদ্দ'], ['১৫', 'পনেরো'], ['১৬', 'ষোলো'], ['১৭', 'সতেরো'], ['১৮', 'আঠারো'], ['১৯', 'ঊনিশ'], ['২০', 'বিশ']];
function KidsLearn() {
  const grid = (items: string[], lang: string, say?: (x: string) => string) => (
    <div className="p7-letters">{items.map((x) => (
      <button key={x} className="p7-letter" onClick={() => speak(say ? say(x) : x, lang)}>{x}</button>))}</div>);
  return <div>
    <div className="card"><h3>🧒 শিশুদের পড়া</h3>
      <p className="muted">অক্ষরে ট্যাপ করলেই শব্দ শোনা যাবে 🔊</p>
      <h4>স্বরবর্ণ (অ–ঔ)</h4>{grid(BN_VOWELS, 'bn-BD')}
      <h4>ব্যঞ্জনবর্ণ (ক–য়)</h4>{grid(BN_CONS, 'bn-BD')}
      <h4>সংখ্যা (১–২০)</h4>
      <div className="p7-letters">{BN_NUMS.map(([n, w]) => (
        <button key={n} className="p7-letter" onClick={() => speak(w, 'bn-BD')}>{n}<span className="muted" style={{ display: 'block', fontSize: 12 }}>{w}</span></button>))}</div>
      <h4>English A–Z</h4>{grid('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), 'en-US')}
    </div>
  </div>;
}
const TYPING_SAMPLES: [string, string][] = [
  ['বাংলা', 'আমাদের দেশ বাংলাদেশ। সীমান্তের মানুষের কণ্ঠস্বর জাগো সীমান্ত। সত্যের পক্ষে আমরা সবসময় আছি।'],
  ['English', 'Jago Simanto is the voice of the border people. We stand for truth and serve our community every day.'],
];
function TypingPractice() {
  const [which, setWhich] = useState(0);
  const [typed, setTyped] = useState('');
  const [start, setStart] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const sample = TYPING_SAMPLES[which][1];
  const reset = (w = which) => { setWhich(w); setTyped(''); setStart(null); setResult(null); };
  const finish = (value: string) => {
    if (!start) return;
    const minutes = Math.max((Date.now() - start) / 60000, 1 / 60);
    let correct = 0;
    for (let i = 0; i < Math.min(value.length, sample.length); i++) if (value[i] === sample[i]) correct++;
    setResult({
      wpm: Math.round((value.length / 5) / minutes),
      accuracy: value.length ? Math.round((correct / value.length) * 100) : 0,
      seconds: Math.round(minutes * 60),
    });
  };
  const onType = (v: string) => {
    if (result) return;
    if (!start && v.length) setStart(Date.now());
    setTyped(v);
    if (v.length >= sample.length) finish(v);
  };
  return <div className="card"><h3>⌨️ টাইপিং অনুশীলন</h3>
    <div className="chips">{TYPING_SAMPLES.map(([l], i) => (
      <button key={l} className={'chip' + (which === i ? ' active' : '')} onClick={() => reset(i)}>{l}</button>))}</div>
    <p className="p7-typing-sample">{sample.split('').map((ch, i) => (
      <span key={i} style={{ color: i < typed.length ? (typed[i] === ch ? 'var(--accent2)' : 'var(--accent)') : undefined,
        fontWeight: i < typed.length ? 700 : undefined }}>{ch}</span>))}</p>
    <textarea placeholder="এখানে টাইপ করা শুরু করুন — প্রথম অক্ষরেই সময় গোনা শুরু হবে…" value={typed}
      onChange={(e) => onType(e.target.value)} rows={4} />
    <div className="row">
      <button className="btn" disabled={!typed || !!result} onClick={() => finish(typed)}>✅ শেষ করুন</button>
      <button className="btn grey" onClick={() => reset()}>↺ আবার শুরু</button>
      <span className="muted">{bn(typed.length)}/{bn(sample.length)} অক্ষর</span>
    </div>
    {result && <div className="p7-bigtime" style={{ marginTop: 12 }}>
      <div>গতি: <b>{bn(result.wpm)} WPM</b> (মিনিটে শব্দ)</div>
      <div>সঠিক: <b>{bn(result.accuracy)}%</b> · সময়: {bn(result.seconds)} সেকেন্ড</div>
    </div>}
  </div>;
}
export function EducationView({ me, go }: any) {
  const [tab, setTab] = useState('courses');
  return <div>
    <div className="card"><h2>🎓 শিক্ষা</h2>
      <p className="muted">কোর্স, ইংরেজি শেখা, শিশুদের পড়া আর টাইপিং অনুশীলন — সব ফ্রি।</p></div>
    <Tabs tab={tab} set={setTab} tabs={[['courses', '🎓 কোর্স'], ['english', '🇬🇧 ইংরেজি শেখা'],
      ['kids', '🧒 শিশুদের পড়া'], ['typing', '⌨️ টাইপিং অনুশীলন']]} />
    {tab === 'courses' && <Courses me={me} go={go} />}
    {tab === 'english' && <EnglishLearn />}
    {tab === 'kids' && <KidsLearn />}
    {tab === 'typing' && <TypingPractice />}
  </div>;
}

/* ---------------- 🏥 সাহায্য ও এলাকা ---------------- */
type Field = { k: string; label: string; type?: string; options?: [string, string][]; required?: boolean };
function FieldInput({ f, value, set }: { f: Field; value: any; set: (v: any) => void }) {
  if (f.options) return <select aria-label={f.label} value={value || ''} onChange={(e) => set(e.target.value)}>
    <option value="">{f.label}{f.required ? ' *' : ''}</option>
    {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  if (f.type === 'textarea') return <textarea placeholder={f.label + (f.required ? ' *' : '')}
    value={value || ''} onChange={(e) => set(e.target.value)} />;
  return <input type={f.type || 'text'} placeholder={f.label + (f.required ? ' *' : '')}
    value={value || ''} onChange={(e) => set(e.target.value)} />;
}
const itemTitle = (x: any) => x.title || x.name || x.subject || x.provider_name || x.claim || 'তথ্য';
function ItemLines({ x }: { x: any }) {
  const lines: string[] = [];
  if (x.type === 'lost') lines.push('🔍 হারিয়েছে'); if (x.type === 'found') lines.push('✅ পাওয়া গেছে');
  if (x.type === 'doctor') lines.push('🩺 ডাক্তার'); if (x.type === 'legal') lines.push('⚖️ আইনি সাহায্য');
  if (x.category) lines.push('🏷 ' + x.category);
  if (x.subject) lines.push('📚 ' + x.subject);
  if (x.class_level) lines.push('🎒 ' + x.class_level);
  if (x.skills) lines.push('🛠 ' + x.skills);
  if (x.area || x.place || x.location || x.address) lines.push('📍 ' + (x.area || x.place || x.location || x.address));
  if (x.price != null && x.price !== '') lines.push('💰 ' + taka(x.price));
  if (x.date) lines.push('📅 ' + dt(x.date) + (x.time ? ' · ' + x.time : ''));
  if (x.status) lines.push('অবস্থা: ' + x.status);
  if (x.author_name || x.owner_name) lines.push('👤 ' + (x.author_name || x.owner_name));
  if (x.created_at) lines.push(dt(x.created_at));
  return <>
    {(x.details || x.description || x.note) && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{x.details || x.description || x.note}</p>}
    {lines.length > 0 && <div className="muted">{lines.join(' · ')}</div>}
    {x.phone && <a className="btn small green" style={{ display: 'inline-block', marginTop: 8 }} href={'tel:' + x.phone}>📞 কল করুন: {x.phone}</a>}
  </>;
}
// Generic list + post form (posting needs login).
function CrudList({ me, go, path, listKeys, fields, formTitle, empty, submitLabel }: any) {
  const { data, err, load } = useLoad<any>(path);
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const items = arr(data, ...(listKeys || ['items']));
  const submit = async () => {
    if (!me) { toast('আগে লগইন করুন — তারপর পোস্ট করতে পারবেন'); return; }
    for (const fd of fields as Field[]) if (fd.required && !String(f[fd.k] || '').trim()) { toast(fd.label + ' লিখুন'); return; }
    setBusy(true);
    try { await api(path, 'POST', f); toast('প্রকাশ হয়েছে ✅'); setF({}); load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    {err && <LoadErr err={err} retry={load} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {data && items.length === 0 && <Empty text={empty} />}
    {items.map((x: any) => <div className="card" key={x.id}><h3>{itemTitle(x)}</h3><ItemLines x={x} /></div>)}
    <div className="card"><h3>{formTitle}</h3>
      {me ? <>
        {(fields as Field[]).map((fd) => <FieldInput key={fd.k} f={fd} value={f[fd.k]}
          set={(v) => setF({ ...f, [fd.k]: v })} />)}
        <button className="btn" disabled={busy} onClick={submit}>{submitLabel || 'প্রকাশ করুন'}</button>
      </> : <><p className="muted">পোস্ট করতে আগে লগইন করুন। দেখা সবার জন্য খোলা।</p>
        <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></>}
    </div>
  </div>;
}
function Appointments({ me, go }: any) {
  const { data, err, load } = useLoad<any>(me ? '/appointments' : null, [!!me]);
  const [f, setF] = useState<any>({ type: 'doctor' });
  const [busy, setBusy] = useState(false);
  const mine = arr(data, 'appointments', 'items');
  const submit = async () => {
    if (!me) { toast('আগে লগইন করুন — তারপর অ্যাপয়েন্টমেন্ট নিতে পারবেন'); return; }
    if (!f.provider_name?.trim() || !f.phone?.trim()) { toast('নাম আর ফোন নম্বর লিখুন'); return; }
    setBusy(true);
    try { await api('/appointments', 'POST', f); toast('অ্যাপয়েন্টমেন্টের অনুরোধ পাঠানো হয়েছে ✅'); setF({ type: 'doctor' }); load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <div className="card"><h3>⚖️ সরকারি আইনি সহায়তা</h3>
      <p className="muted">জাতীয় আইনি সহায়তা হটলাইনে ফ্রি কল করুন।</p>
      <a className="btn green" href="tel:16430">📞 16430-এ কল করুন</a></div>
    <div className="card"><h3>📅 ডাক্তার / আইনি অ্যাপয়েন্টমেন্ট</h3>
      {me ? <>
        <select aria-label="ধরন" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option value="doctor">🩺 ডাক্তার</option><option value="legal">⚖️ আইনজীবী / আইনি সাহায্য</option></select>
        <input placeholder="ডাক্তার / আইনজীবীর নাম *" value={f.provider_name || ''} onChange={(e) => setF({ ...f, provider_name: e.target.value })} />
        <input placeholder="আপনার ফোন নম্বর *" inputMode="tel" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <div className="grid2">
          <label className="muted">তারিখ<input type="date" value={f.date || ''} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="muted">সময়<input type="time" value={f.time || ''} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
        </div>
        <textarea placeholder="সমস্যা / নোট লিখুন…" value={f.note || ''} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <button className="btn" disabled={busy} onClick={submit}>অ্যাপয়েন্টমেন্টের অনুরোধ পাঠান</button>
        <p className="muted">এটি অনুরোধ মাত্র — ডাক্তার/আইনজীবী ফোনে নিশ্চিত করলে তবেই অ্যাপয়েন্টমেন্ট ঠিক হবে।</p>
      </> : <><p className="muted">অ্যাপয়েন্টমেন্ট নিতে আগে লগইন করুন।</p>
        <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></>}
    </div>
    {me && <>
      <h3 style={{ margin: '4px 2px 10px' }}>আমার অ্যাপয়েন্টমেন্ট</h3>
      {err && <LoadErr err={err} retry={load} />}
      {!data && !err && <Empty text="লোড হচ্ছে…" />}
      {data && mine.length === 0 && <Empty text="এখনো কোনো অ্যাপয়েন্টমেন্ট নেওয়া হয়নি।" />}
      {mine.map((x: any) => <div className="card" key={x.id}><h3>{itemTitle(x)}</h3><ItemLines x={x} /></div>)}
    </>}
  </div>;
}
function FoodShops({ me, go }: any) {
  const { data, err, load } = useLoad<any>('/food-shops');
  const [detail, setDetail] = useState<any>(null);
  const [shopF, setShopF] = useState<any>({});
  const [menuF, setMenuF] = useState<any>({});
  const [orderF, setOrderF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const shops = arr(data, 'shops', 'food_shops', 'items');
  const post = async (path: string, body: any, ok: string, after?: () => void) => {
    if (!me) { toast('আগে লগইন করুন'); return; }
    setBusy(true);
    try { await api(path, 'POST', body); toast(ok); after?.(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const open = async (s: any) => {
    try { setDetail(await api('/food-shops/' + s.id)); window.scrollTo(0, 0); }
    catch (e) { errMsg(e); }
  };
  if (detail?.shop) {
    const shop = detail.shop;
    const menu = arr(detail, 'menu', 'items');
    return <div className="card">
      <button className="btn small grey" onClick={() => setDetail(null)}>⬅ সব দোকান</button>
      <h2 style={{ marginTop: 10 }}>🍽 {shop.name}</h2><ItemLines x={shop} />
      <h3 style={{ marginTop: 16 }}>📋 মেনু</h3>
      {menu.length === 0 && <Empty text="এই দোকানের মেনু এখনো যোগ হয়নি।" />}
      {menu.map((m: any) => <div key={m.id} className="row" style={{ justifyContent: 'space-between', borderTop: '1px solid var(--border)', padding: '8px 0' }}>
        <span><b>{m.name}</b>{m.details ? <span className="muted"> · {m.details}</span> : null}</span>
        <b>{m.price != null ? taka(m.price) : ''}</b></div>)}
      {me ? <>
        <details><summary>➕ মেনুতে খাবার যোগ করুন (দোকানের মালিক)</summary>
          <input placeholder="খাবারের নাম *" value={menuF.name || ''} onChange={(e) => setMenuF({ ...menuF, name: e.target.value })} />
          <input placeholder="দাম (টাকা)" type="number" min="0" value={menuF.price || ''} onChange={(e) => setMenuF({ ...menuF, price: e.target.value })} />
          <input placeholder="বিবরণ (ঐচ্ছিক)" value={menuF.details || ''} onChange={(e) => setMenuF({ ...menuF, details: e.target.value })} />
          <button className="btn" disabled={busy} onClick={() => menuF.name?.trim()
            ? post('/food-shops/' + shop.id + '/menu', menuF, 'মেনু যোগ হয়েছে ✅', () => { setMenuF({}); open(shop); })
            : toast('খাবারের নাম লিখুন')}>মেনু যোগ করুন</button>
        </details>
        <h3 style={{ marginTop: 16 }}>🛵 অর্ডার করুন</h3>
        <textarea placeholder="কী কী নেবেন লিখুন (যেমন: ২টা বিরিয়ানি) *" value={orderF.items || ''} onChange={(e) => setOrderF({ ...orderF, items: e.target.value })} />
        <input placeholder="আপনার ফোন নম্বর *" inputMode="tel" value={orderF.phone || ''} onChange={(e) => setOrderF({ ...orderF, phone: e.target.value })} />
        <input placeholder="পৌঁছে দেওয়ার ঠিকানা" value={orderF.address || ''} onChange={(e) => setOrderF({ ...orderF, address: e.target.value })} />
        <button className="btn green" disabled={busy} onClick={() => orderF.items?.trim() && orderF.phone?.trim()
          ? post('/food-orders', { ...orderF, shop_id: shop.id }, 'অর্ডার পাঠানো হয়েছে ✅ দোকান থেকে ফোনে নিশ্চিত করা হবে', () => setOrderF({}))
          : toast('খাবারের নাম আর ফোন নম্বর লিখুন')}>অর্ডার পাঠান</button>
        <p className="muted">টাকা দোকানেই দিতে হবে — এখানে অনলাইন পেমেন্ট নেই।</p>
      </> : <p className="muted">অর্ডার করতে লগইন করুন, অথবা উপরের নম্বরে কল করুন।</p>}
    </div>;
  }
  return <div>
    {err && <LoadErr err={err} retry={load} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {data && shops.length === 0 && <Empty text="এখনো কোনো খাবারের দোকান যোগ হয়নি।" />}
    {shops.map((s: any) => <div className="card" key={s.id}><h3>🍽 {s.name}</h3><ItemLines x={s} />
      <div><button className="btn small" style={{ marginTop: 8 }} onClick={() => open(s)}>মেনু ও অর্ডার</button></div></div>)}
    <div className="card"><h3>➕ আপনার খাবারের দোকান যোগ করুন</h3>
      {me ? <>
        <input placeholder="দোকানের নাম *" value={shopF.name || ''} onChange={(e) => setShopF({ ...shopF, name: e.target.value })} />
        <input placeholder="জায়গা / ঠিকানা" value={shopF.place || ''} onChange={(e) => setShopF({ ...shopF, place: e.target.value })} />
        <input placeholder="ফোন নম্বর" inputMode="tel" value={shopF.phone || ''} onChange={(e) => setShopF({ ...shopF, phone: e.target.value })} />
        <textarea placeholder="দোকান সম্পর্কে লিখুন…" value={shopF.details || ''} onChange={(e) => setShopF({ ...shopF, details: e.target.value })} />
        <button className="btn" disabled={busy} onClick={() => shopF.name?.trim()
          ? post('/food-shops', shopF, 'দোকান যোগ হয়েছে ✅', () => { setShopF({}); load(); })
          : toast('দোকানের নাম লিখুন')}>দোকান যোগ করুন</button>
      </> : <><p className="muted">দোকান যোগ করতে আগে লগইন করুন।</p>
        <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></>}
    </div>
  </div>;
}
function TicketLinks() {
  const { data, err, load } = useLoad<any>('/ticket-links');
  const links = arr(data, 'links', 'items');
  return <div className="card"><h3>🎫 টিকিট</h3>
    <p className="muted">বাস, ট্রেন, লঞ্চ ও বিমানের টিকিট অফিসিয়াল ওয়েবসাইট থেকে কাটুন — টাকা ওখানেই দিতে হয়, এখানে টিকিট বিক্রি হয় না।</p>
    {err && <p className="muted">লিংক এখন লোড করা যাচ্ছে না ({err})। <button className="btn small grey" onClick={load}>আবার চেষ্টা করুন</button></p>}
    {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
    {data && links.length === 0 && <Empty text="এখনো কোনো টিকিটের লিংক যোগ হয়নি।" />}
    <div>{links.map((l: any, i: number) => (
      <span key={i}><ExtBtn href={l.url} label={'🎫 ' + (l.title || l.label || l.name || 'টিকিট')} green />
        {l.note && <span className="muted">{l.note} </span>}</span>))}</div>
  </div>;
}
export function HelpLocalView({ me, go }: any) {
  const [tab, setTab] = useState('doctor');
  return <div>
    <div className="card"><h2>🏥 সাহায্য ও এলাকা</h2>
      <p className="muted">ডাক্তার-আইনি, টিউশন, খাবার, হোটেল, টিকিট, হারানো-পাওয়া, ক্লাসিফাইড আর স্বেচ্ছাসেবী — এলাকার মানুষের জন্য। পোস্ট করতে লগইন লাগবে, দেখা সবার জন্য খোলা।</p></div>
    <Tabs tab={tab} set={setTab} tabs={[['doctor', '🩺 ডাক্তার/আইনি'], ['tuition', '🧑‍🏫 টিউশন'], ['food', '🍽 খাবার'],
      ['hotel', '🏨 হোটেল'], ['ticket', '🎫 টিকিট'], ['lost', '🔍 হারানো-পাওয়া'],
      ['classified', '📌 ক্লাসিফাইড'], ['volunteer', '🤝 স্বেচ্ছাসেবী']]} />
    {tab === 'doctor' && <Appointments me={me} go={go} />}
    {tab === 'tuition' && <CrudList me={me} go={go} path="/tuition" listKeys={['tuition', 'items', 'posts']}
      formTitle="🧑‍🏫 টিউশনের বিজ্ঞাপন দিন" empty="এখনো কোনো টিউশনের বিজ্ঞাপন নেই।"
      fields={[
        { k: 'title', label: 'শিরোনাম (যেমন: গণিত টিউশন দিতে চাই / শিক্ষক চাই)', required: true },
        { k: 'subject', label: 'বিষয়' }, { k: 'class_level', label: 'শ্রেণি (যেমন: ক্লাস ৯-১০)' },
        { k: 'place', label: 'এলাকা / জায়গা' }, { k: 'phone', label: 'ফোন নম্বর', type: 'tel' },
        { k: 'details', label: 'বিস্তারিত লিখুন…', type: 'textarea' }]} />}
    {tab === 'food' && <FoodShops me={me} go={go} />}
    {tab === 'hotel' && <CrudList me={me} go={go} path="/hotels" listKeys={['hotels', 'items']}
      formTitle="🏨 হোটেল / থাকার জায়গা যোগ করুন" empty="এখনো কোনো হোটেল যোগ হয়নি।"
      fields={[
        { k: 'name', label: 'হোটেলের নাম', required: true }, { k: 'place', label: 'জায়গা / ঠিকানা' },
        { k: 'phone', label: 'ফোন নম্বর', type: 'tel' }, { k: 'price', label: 'রুমের ভাড়া (টাকা, প্রতি রাত)', type: 'number' },
        { k: 'details', label: 'সুবিধা সম্পর্কে লিখুন…', type: 'textarea' }]} />}
    {tab === 'ticket' && <TicketLinks />}
    {tab === 'lost' && <CrudList me={me} go={go} path="/lost-found" listKeys={['items', 'posts', 'lost_found']}
      formTitle="🔍 হারানো / পাওয়া জিনিসের খবর দিন" empty="এখনো হারানো-পাওয়ার কোনো খবর নেই।"
      fields={[
        { k: 'type', label: 'ধরন বেছে নিন', required: true, options: [['lost', '🔍 হারিয়েছে'], ['found', '✅ পাওয়া গেছে']] },
        { k: 'title', label: 'কী জিনিস (যেমন: মানিব্যাগ, মোবাইল)', required: true },
        { k: 'place', label: 'কোথায় হারিয়েছে / পাওয়া গেছে' }, { k: 'date', label: 'তারিখ', type: 'date' },
        { k: 'phone', label: 'যোগাযোগের ফোন নম্বর', type: 'tel' },
        { k: 'details', label: 'বিস্তারিত লিখুন…', type: 'textarea' }]} />}
    {tab === 'classified' && <CrudList me={me} go={go} path="/classifieds" listKeys={['classifieds', 'items', 'posts']}
      formTitle="📌 ক্লাসিফাইড বিজ্ঞাপন দিন" empty="এখনো কোনো ক্লাসিফাইড বিজ্ঞাপন নেই।"
      fields={[
        { k: 'title', label: 'শিরোনাম', required: true },
        { k: 'category', label: 'ক্যাটাগরি বেছে নিন', options: [['কেনাবেচা', '🛒 কেনাবেচা'], ['ভাড়া', '🏠 ভাড়া'], ['চাকরি', '💼 চাকরি'], ['সেবা', '🛠 সেবা'], ['অন্যান্য', '📌 অন্যান্য']] },
        { k: 'price', label: 'দাম (টাকা)', type: 'number' }, { k: 'place', label: 'এলাকা / জায়গা' },
        { k: 'phone', label: 'ফোন নম্বর', type: 'tel' },
        { k: 'details', label: 'বিস্তারিত লিখুন…', type: 'textarea' }]} />}
    {tab === 'volunteer' && <CrudList me={me} go={go} path="/volunteers" listKeys={['volunteers', 'items']}
      formTitle="🤝 স্বেচ্ছাসেবী হিসেবে নাম দিন" empty="এখনো কোনো স্বেচ্ছাসেবী নাম দেননি।"
      fields={[
        { k: 'name', label: 'আপনার নাম', required: true }, { k: 'area', label: 'এলাকা' },
        { k: 'phone', label: 'ফোন নম্বর', type: 'tel' },
        { k: 'skills', label: 'কী কাজে সাহায্য করতে পারবেন (যেমন: রক্তদান, উদ্ধার, পড়ানো)' },
        { k: 'details', label: 'আরও কিছু লিখুন…', type: 'textarea' }]} />}
  </div>;
}

/* ---------------- 🗺 কাছের জায়গা ---------------- */
const PLACE_CATS: [string, string][] = [['', 'সব'], ['মসজিদ', '🕌 মসজিদ'], ['হাসপাতাল', '🏥 হাসপাতাল'],
  ['স্কুল', '🏫 স্কুল'], ['বাজার', '🛒 বাজার'], ['অন্যান্য', '📌 অন্যান্য']];
const haversineKm = (a: any, b: any) => {
  const rad = Math.PI / 180, R = 6371;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
export function NearbyView({ me, go }: any) {
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [myPos, setMyPos] = useState<any>(null);
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const path = '/places?cat=' + encodeURIComponent(cat) + '&q=' + encodeURIComponent(appliedQ);
  const { data, err, load } = useLoad<any>(path, [path]);
  const alerts = useLoad<any>('/weather-alerts');
  const disaster = useLoad<any>('/disaster');
  let places = arr(data, 'places', 'items').map((p: any) => ({
    ...p,
    _dist: myPos && p.lat != null && p.lng != null ? haversineKm(myPos, { lat: Number(p.lat), lng: Number(p.lng) }) : null,
  }));
  if (myPos) places = [...places].sort((a, b) => (a._dist ?? 1e9) - (b._dist ?? 1e9));
  const locate = () => {
    if (!navigator.geolocation) { toast('এই ব্রাউজারে অবস্থান (GPS) সুবিধা নেই'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { setMyPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }); toast('আপনার অবস্থান পাওয়া গেছে — কাছের জায়গা আগে দেখাচ্ছে'); },
      () => toast('অবস্থান পাওয়া যায়নি — ব্রাউজারে অনুমতি দিন'), { timeout: 10000 });
  };
  const fillMyPos = () => {
    if (!navigator.geolocation) { toast('এই ব্রাউজারে অবস্থান (GPS) সুবিধা নেই'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => setF((prev: any) => ({ ...prev, lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) })),
      () => toast('অবস্থান পাওয়া যায়নি — ব্রাউজারে অনুমতি দিন'), { timeout: 10000 });
  };
  const addPlace = async () => {
    if (!me) { toast('আগে লগইন করুন — তারপর জায়গা যোগ করতে পারবেন'); return; }
    if (!f.name?.trim()) { toast('জায়গার নাম লিখুন'); return; }
    setBusy(true);
    try { await api('/places', 'POST', f); toast('জায়গা যোগ হয়েছে ✅'); setF({}); load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const alertList = arr(alerts.data, 'alerts');
  return <div>
    {alertList.length > 0 && <div className="p7-alert" role="alert">
      <b>⚠️ আবহাওয়া সতর্কবার্তা</b>
      {alertList.map((a: any, i: number) => <div key={i}>{a.title || a.text || a.message}{a.area ? ' — ' + a.area : ''}</div>)}
    </div>}
    <div className="card"><h2>🗺 কাছের জায়গা</h2>
      <p className="muted">মসজিদ, হাসপাতাল, স্কুল, বাজার — এলাকার দরকারি জায়গা। মানচিত্র OpenStreetMap-এর (বাইরের লিংক)।</p>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="জায়গা খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && setAppliedQ(q.trim())} />
        <button className="btn" onClick={() => setAppliedQ(q.trim())}>🔍 খুঁজুন</button>
      </div>
      <div className="chips">{PLACE_CATS.map(([k, l]) => (
        <button key={k || 'all'} className={'chip' + (cat === k ? ' active' : '')} onClick={() => setCat(k)}>{l}</button>))}</div>
      <button className="btn small green" onClick={locate}>📍 আমার অবস্থান থেকে কাছের আগে দেখান</button>
      {myPos && <span className="muted"> ✅ অবস্থান অনুযায়ী সাজানো হয়েছে</span>}
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {data && places.length === 0 && <Empty text="এই খোঁজে কোনো জায়গা পাওয়া যায়নি। লগইন করে জায়গাটি যোগ করে দিন।" />}
    {places.map((p: any) => {
      const hasCoords = p.lat != null && p.lng != null && p.lat !== '' && p.lng !== '';
      const osmQ = encodeURIComponent([p.name, p.place || p.address].filter(Boolean).join(', '));
      return <div className="card" key={p.id}>
        <h3>{p.cat === 'মসজিদ' ? '🕌' : p.cat === 'হাসপাতাল' ? '🏥' : p.cat === 'স্কুল' ? '🏫' : p.cat === 'বাজার' ? '🛒' : '📍'} {p.name}</h3>
        <ItemLines x={p} />
        {p._dist !== null && <div className="muted">🚶 আপনার থেকে প্রায় {p._dist < 1 ? bn(Math.round(p._dist * 1000)) + ' মিটার' : p._dist.toLocaleString('bn-BD', { maximumFractionDigits: 1 }) + ' কিমি'}</div>}
        <div style={{ marginTop: 6 }}>
          <ExtBtn href={'https://www.openstreetmap.org/search?query=' + osmQ} label="🗺 মানচিত্রে দেখুন" green />
        </div>
        {hasCoords && <iframe title={p.name + ' মানচিত্র'} className="p7-map" loading="lazy"
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(p.lng) - 0.01}%2C${Number(p.lat) - 0.008}%2C${Number(p.lng) + 0.01}%2C${Number(p.lat) + 0.008}&layer=mapnik&marker=${p.lat}%2C${p.lng}`} />}
      </div>;
    })}
    <div className="card"><h3>➕ নতুন জায়গা যোগ করুন</h3>
      {me ? <>
        <input placeholder="জায়গার নাম *" value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <select aria-label="ধরন" value={f.cat || ''} onChange={(e) => setF({ ...f, cat: e.target.value })}>
          <option value="">ধরন বেছে নিন</option>
          {PLACE_CATS.slice(1).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input placeholder="ঠিকানা / এলাকা" value={f.place || ''} onChange={(e) => setF({ ...f, place: e.target.value })} />
        <input placeholder="ফোন নম্বর (ঐচ্ছিক)" inputMode="tel" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <div className="grid2">
          <input placeholder="অক্ষাংশ lat (ঐচ্ছিক)" value={f.lat || ''} onChange={(e) => setF({ ...f, lat: e.target.value })} />
          <input placeholder="দ্রাঘিমাংশ lng (ঐচ্ছিক)" value={f.lng || ''} onChange={(e) => setF({ ...f, lng: e.target.value })} />
        </div>
        <div className="row">
          <button className="btn grey" onClick={fillMyPos}>📍 আমি এখন যেখানে আছি সেটা বসান</button>
          <button className="btn" disabled={busy} onClick={addPlace}>জায়গা যোগ করুন</button>
        </div>
      </> : <><p className="muted">জায়গা যোগ করতে আগে লগইন করুন।</p>
        <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></>}
    </div>
    <div className="card"><h3>🌪 দুর্যোগে করণীয়</h3>
      {disaster.err && <p className="muted">তথ্য এখন লোড করা যাচ্ছে না ({disaster.err})। জরুরি প্রয়োজনে 999-এ কল করুন।</p>}
      {!disaster.data && !disaster.err && <p className="muted">লোড হচ্ছে…</p>}
      {arr(disaster.data, 'guides').map((g: any, i: number) => (
        <details key={i}><summary>{g.title}</summary>
          <p style={{ whiteSpace: 'pre-wrap' }}>{g.text || g.body}</p></details>))}
      <div>{arr(disaster.data, 'links').map((l: any, i: number) => (
        <span key={i}><ExtBtn href={l.url} label={l.title || l.label || l.name || 'লিংক'} />
          {l.note && <span className="muted">{l.note} </span>}</span>))}</div>
      <p className="muted">🚨 জরুরি প্রয়োজনে <a href="tel:999"><b>999</b></a>-এ কল করুন (ফ্রি)।</p>
    </div>
  </div>;
}

/* ---------------- 💰 টাকার হিসাব ---------------- */
function Bars({ rows, money }: { rows: [string, number][]; money?: boolean }) {
  const max = Math.max(1, ...rows.map(([, v]) => v));
  if (!rows.length) return <p className="muted">এখনো তথ্য নেই।</p>;
  return <div>{rows.map(([label, v]) => (
    <div key={label} className="p7-bar-row">
      <span className="p7-bar-label">{label}</span>
      <span className="p7-bar-track"><span className="p7-bar-fill" style={{ width: Math.max(2, (v / max) * 100) + '%' }} /></span>
      <span className="p7-bar-val">{money ? taka(v) : bn(v)}</span>
    </div>))}</div>;
}
export function MoneyView({ me, go }: any) {
  const [tab, setTab] = useState('expenses');
  const expenses = useLoad<any>(me ? '/expenses' : null, [!!me]);
  const summary = useLoad<any>(me ? '/expenses/summary' : null, [!!me]);
  const goals = useLoad<any>(me ? '/savings-goals' : null, [!!me]);
  const [f, setF] = useState<any>({ kind: 'expense', category: 'খাবার', date: new Date().toISOString().slice(0, 10) });
  const [goalF, setGoalF] = useState<any>({});
  const [addAmt, setAddAmt] = useState<any>({});
  const [emi, setEmi] = useState<any>({});
  const [busy, setBusy] = useState(false);
  if (!me) return <LoginNote go={go} text="টাকার হিসাব শুধু আপনার নিজের — দেখতে আগে লগইন করুন।" />;
  const reloadAll = () => { expenses.load(); summary.load(); };
  const addExpense = async () => {
    if (!f.title?.trim() || !(Number(f.amount) > 0)) { toast('নাম আর টাকার পরিমাণ লিখুন'); return; }
    setBusy(true);
    try { await api('/expenses', 'POST', { ...f, amount: Number(f.amount) }); toast('সেভ হয়েছে ✅'); setF({ ...f, title: '', amount: '' }); reloadAll(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const removeExpense = async (x: any) => {
    if (!confirm('সত্যিই মুছে ফেলবেন?')) return;
    try { await api('/expenses/' + x.id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); reloadAll(); }
    catch (e) { errMsg(e); }
  };
  const addGoal = async () => {
    if (!goalF.title?.trim() || !(Number(goalF.target_amount) > 0)) { toast('লক্ষ্যের নাম আর টাকার পরিমাণ লিখুন'); return; }
    setBusy(true);
    try { await api('/savings-goals', 'POST', { ...goalF, target_amount: Number(goalF.target_amount) }); toast('লক্ষ্য তৈরি হয়েছে ✅'); setGoalF({}); goals.load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const addToGoal = async (g: any) => {
    const amount = Number(addAmt[g.id]);
    if (!(amount > 0)) { toast('টাকার পরিমাণ লিখুন'); return; }
    try { await api('/savings-goals/' + g.id + '/add', 'POST', { amount }); toast('জমা যোগ হয়েছে ✅'); setAddAmt({ ...addAmt, [g.id]: '' }); goals.load(); }
    catch (e) { errMsg(e); }
  };
  const s = summary.data;
  const byCat: [string, number][] = Array.isArray(s?.by_category)
    ? s.by_category.map((c: any) => [c.category || c.name || 'অন্যান্য', Number(c.total ?? c.amount ?? 0)])
    : s?.by_category && typeof s.by_category === 'object'
      ? Object.entries(s.by_category).map(([k, v]: any) => [k, Number(v?.total ?? v ?? 0)]) : [];
  const last30: [string, number][] = Array.isArray(s?.last30)
    ? s.last30.map((d: any) => [String(d.date || d.day || '').slice(5), Number(d.total ?? d.amount ?? 0)]) : [];
  const items = arr(expenses.data, 'expenses', 'items');
  const goalList = arr(goals.data, 'goals', 'savings_goals', 'items');
  const P = Number(emi.principal) || 0, annual = Number(emi.rate) || 0, years = Number(emi.years) || 0;
  const r = annual / 1200, n = Math.round(years * 12);
  const monthly = P > 0 && n > 0 ? (r > 0 ? (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : P / n) : 0;
  return <div>
    <div className="card"><h2>💰 টাকার হিসাব</h2>
      <p className="muted">আপনার আয়-খরচ আর সঞ্চয়ের হিসাব — শুধু আপনিই দেখতে পাবেন।</p>
      {summary.err && <p className="muted">সারসংক্ষেপ লোড করা যাচ্ছে না ({summary.err})।</p>}
      {s && <div className="grid2">
        <div className="p7-bigtime"><div className="muted">এই মাসের খরচ</div><b>{taka(s.month_total)}</b></div>
        <div className="p7-bigtime"><div className="muted">এই মাসের আয়</div><b>{taka(s.income_total)}</b></div>
      </div>}
    </div>
    <Tabs tab={tab} set={setTab} tabs={[['expenses', '🧾 আয়-খরচ'], ['savings', '🐷 সঞ্চয়ের লক্ষ্য'], ['emi', '🏦 কিস্তি হিসাব (EMI)']]} />

    {tab === 'expenses' && <div>
      <div className="card"><h3>➕ আয় / খরচ যোগ করুন</h3>
        <div className="chips">
          <button className={'chip' + (f.kind === 'expense' ? ' active' : '')} onClick={() => setF({ ...f, kind: 'expense' })}>💸 খরচ</button>
          <button className={'chip' + (f.kind === 'income' ? ' active' : '')} onClick={() => setF({ ...f, kind: 'income' })}>💵 আয়</button>
        </div>
        <input placeholder="কীসের জন্য (যেমন: বাজার, বেতন) *" value={f.title || ''} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="grid2">
          <input placeholder="টাকার পরিমাণ *" type="number" min="0" inputMode="decimal" value={f.amount || ''} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <select aria-label="ক্যাটাগরি" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {['খাবার', 'যাতায়াত', 'বাসা ভাড়া', 'চিকিৎসা', 'শিক্ষা', 'মোবাইল/ইন্টারনেট', 'বেতন/আয়', 'অন্যান্য'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <label className="muted">তারিখ<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <button className="btn" disabled={busy} onClick={addExpense}>সেভ করুন</button>
      </div>
      {byCat.length > 0 && <div className="card"><h3>📊 ক্যাটাগরি অনুযায়ী খরচ</h3><Bars rows={byCat} money /></div>}
      {last30.length > 0 && <div className="card"><h3>📈 শেষ ৩০ দিনের খরচ</h3><Bars rows={last30} money /></div>}
      {expenses.err && <LoadErr err={expenses.err} retry={expenses.load} />}
      {!expenses.data && !expenses.err && <Empty text="লোড হচ্ছে…" />}
      {expenses.data && items.length === 0 && <Empty text="এখনো কোনো আয়-খরচ যোগ হয়নি। উপরে প্রথমটি যোগ করুন।" />}
      {items.map((x: any) => (
        <div className="card" key={x.id}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <b>{x.kind === 'income' ? '💵' : '💸'} {x.title}</b>
            <b style={{ color: x.kind === 'income' ? 'var(--accent2)' : 'var(--accent)' }}>
              {x.kind === 'income' ? '+' : '−'}{taka(x.amount)}</b>
          </div>
          <div className="muted">{[x.category, x.date ? dt(x.date) : ''].filter(Boolean).join(' · ')}</div>
          <button className="btn small grey" style={{ marginTop: 6 }} onClick={() => removeExpense(x)}>🗑 মুছুন</button>
        </div>))}
    </div>}

    {tab === 'savings' && <div>
      {goals.err && <LoadErr err={goals.err} retry={goals.load} />}
      {!goals.data && !goals.err && <Empty text="লোড হচ্ছে…" />}
      {goals.data && goalList.length === 0 && <Empty text="এখনো কোনো সঞ্চয়ের লক্ষ্য নেই। নিচে প্রথম লক্ষ্যটি তৈরি করুন।" />}
      {goalList.map((g: any) => {
        const target = Number(g.target_amount ?? g.target ?? g.goal_amount ?? 0);
        const saved = Number(g.saved_amount ?? g.saved ?? g.current_amount ?? 0);
        const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
        return <div className="card" key={g.id}>
          <h3>🐷 {g.title}</h3>
          <div className="p7-progress"><div style={{ width: pct + '%' }} /></div>
          <p className="muted">জমা হয়েছে {taka(saved)} / লক্ষ্য {taka(target)} ({bn(pct)}%){pct >= 100 ? ' 🎉 লক্ষ্য পূর্ণ!' : ''}</p>
          <div className="row">
            <input style={{ flex: 1 }} type="number" min="0" inputMode="decimal" placeholder="আজ কত জমা দিলেন (টাকা)"
              value={addAmt[g.id] || ''} onChange={(e) => setAddAmt({ ...addAmt, [g.id]: e.target.value })} />
            <button className="btn green" onClick={() => addToGoal(g)}>➕ জমা যোগ করুন</button>
          </div>
        </div>;
      })}
      <div className="card"><h3>➕ নতুন সঞ্চয়ের লক্ষ্য</h3>
        <input placeholder="লক্ষ্যের নাম (যেমন: মেয়ের পড়াশোনা, ঘর মেরামত) *" value={goalF.title || ''} onChange={(e) => setGoalF({ ...goalF, title: e.target.value })} />
        <input placeholder="কত টাকা জমাতে চান *" type="number" min="0" inputMode="decimal" value={goalF.target_amount || ''} onChange={(e) => setGoalF({ ...goalF, target_amount: e.target.value })} />
        <button className="btn" disabled={busy} onClick={addGoal}>লক্ষ্য তৈরি করুন</button>
      </div>
    </div>}

    {tab === 'emi' && <div className="card"><h3>🏦 কিস্তি হিসাব (EMI)</h3>
      <p className="muted">ঋণ নিলে প্রতি মাসে কত কিস্তি দিতে হবে, আগেই হিসাব করে দেখুন।</p>
      <label className="muted">ঋণের পরিমাণ (টাকা)
        <input type="number" min="0" inputMode="decimal" placeholder="যেমন: 100000" value={emi.principal || ''} onChange={(e) => setEmi({ ...emi, principal: e.target.value })} /></label>
      <label className="muted">বছরে সুদের হার (%)
        <input type="number" min="0" inputMode="decimal" placeholder="যেমন: 12" value={emi.rate || ''} onChange={(e) => setEmi({ ...emi, rate: e.target.value })} /></label>
      <label className="muted">কত বছরে শোধ করবেন
        <input type="number" min="0" inputMode="decimal" placeholder="যেমন: 3" value={emi.years || ''} onChange={(e) => setEmi({ ...emi, years: e.target.value })} /></label>
      {monthly > 0 ? <div className="p7-bigtime" style={{ marginTop: 10 }}>
        <div>প্রতি মাসের কিস্তি: <b>{taka(Math.round(monthly))}</b></div>
        <div className="muted">মোট দিতে হবে {taka(Math.round(monthly * n))} ({bn(n)} কিস্তিতে) · সুদ মোট {taka(Math.round(monthly * n - P))}</div>
      </div> : <p className="muted">উপরের তিনটি ঘর পূরণ করলেই হিসাব দেখাবে।</p>}
      <p className="muted">এটি আনুমানিক হিসাব — ব্যাংক/সমিতির আসল হিসাব তাদের কাগজ অনুযায়ী হবে।</p>
    </div>}
  </div>;
}

/* ---------------- 📰 ফ্যাক্ট-চেক ---------------- */
const VERDICTS: Record<string, [string, string]> = {
  true: ['✅ সত্য', 'p7-badge-auto'], 'সত্য': ['✅ সত্য', 'p7-badge-auto'],
  false: ['❌ মিথ্যা', 'p7-badge-false'], 'মিথ্যা': ['❌ মিথ্যা', 'p7-badge-false'],
  misleading: ['⚠️ বিভ্রান্তিকর', 'p7-badge-news'], 'বিভ্রান্তিকর': ['⚠️ বিভ্রান্তিকর', 'p7-badge-news'],
  pending: ['⏳ যাচাই চলছে', 'p7-badge-own'], 'যাচাই চলছে': ['⏳ যাচাই চলছে', 'p7-badge-own'],
};
export function FactcheckView({ me, go }: any) {
  const [q, setQ] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const path = '/factchecks' + (appliedQ ? '?q=' + encodeURIComponent(appliedQ) : '');
  const { data, err, load } = useLoad<any>(path, [path]);
  const [f, setF] = useState<any>({});
  const [verdictF, setVerdictF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const items = arr(data, 'factchecks', 'items');
  const isStaff = !!(me && (me.role === 'admin' || me.role === 'moderator'));
  const submit = async () => {
    if (!me) { toast('আগে লগইন করুন — তারপর যাচাইয়ের জন্য পাঠাতে পারবেন'); return; }
    if (!f.claim?.trim()) { toast('যে দাবি/খবর যাচাই করতে চান তা লিখুন'); return; }
    setBusy(true);
    try { await api('/factchecks', 'POST', f); toast('যাচাইয়ের জন্য পাঠানো হয়েছে ✅'); setF({}); load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const giveVerdict = async (x: any) => {
    const vf = verdictF[x.id] || {};
    if (!vf.verdict) { toast('রায় বেছে নিন'); return; }
    setBusy(true);
    try { await api('/factchecks/' + x.id + '/verdict', 'POST', vf); toast('রায় প্রকাশ হয়েছে ✅'); load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <div className="card"><h2>📰 ফ্যাক্ট-চেক (তথ্য যাচাই)</h2>
      <p className="muted">সন্দেহজনক খবর বা দাবি পাঠান — আমাদের দল যাচাই করে সত্য / মিথ্যা / বিভ্রান্তিকর রায় দেবে। যাচাই শেষ না হওয়া পর্যন্ত “যাচাই চলছে” দেখাবে।</p>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="আগের যাচাই খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && setAppliedQ(q.trim())} />
        <button className="btn" onClick={() => setAppliedQ(q.trim())}>🔍 খুঁজুন</button>
      </div>
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {data && items.length === 0 && <Empty text={appliedQ ? 'এই খোঁজে কোনো যাচাই পাওয়া যায়নি।' : 'এখনো কোনো তথ্য যাচাই হয়নি। সন্দেহজনক খবর পেলে নিচে পাঠান।'} />}
    {items.map((x: any) => {
      const [label, cls] = VERDICTS[String(x.verdict || 'pending')] || VERDICTS.pending;
      const vf = verdictF[x.id] || {};
      return <div className="card" key={x.id}>
        <span className={'p7-badge ' + cls}>{label}</span>
        <h3 style={{ marginTop: 8 }}>{x.claim}</h3>
        {x.link && <ExtBtn href={x.link} label="🔗 দাবির লিংক" />}
        {(x.explanation || x.verdict_note) && <p style={{ whiteSpace: 'pre-wrap' }}>{x.explanation || x.verdict_note}</p>}
        <div className="muted">{[x.author_name ? 'পাঠিয়েছেন: ' + x.author_name : '', x.created_at ? dt(x.created_at) : ''].filter(Boolean).join(' · ')}</div>
        {isStaff && <details style={{ marginTop: 8 }}><summary>🛡 রায় দিন (অ্যাডমিন/মডারেটর)</summary>
          <select aria-label="রায়" value={vf.verdict || ''} onChange={(e) => setVerdictF({ ...verdictF, [x.id]: { ...vf, verdict: e.target.value } })}>
            <option value="">রায় বেছে নিন</option>
            <option value="true">✅ সত্য</option><option value="false">❌ মিথ্যা</option>
            <option value="misleading">⚠️ বিভ্রান্তিকর</option><option value="pending">⏳ যাচাই চলছে</option>
          </select>
          <textarea placeholder="কেন এই রায় — প্রমাণসহ লিখুন…" value={vf.explanation || ''}
            onChange={(e) => setVerdictF({ ...verdictF, [x.id]: { ...vf, explanation: e.target.value } })} />
          <button className="btn" disabled={busy} onClick={() => giveVerdict(x)}>রায় প্রকাশ করুন</button>
        </details>}
      </div>;
    })}
    <div className="card"><h3>📩 যাচাইয়ের জন্য পাঠান</h3>
      {me ? <>
        <textarea placeholder="যে দাবি / খবর যাচাই করতে চান লিখুন *" value={f.claim || ''} onChange={(e) => setF({ ...f, claim: e.target.value })} />
        <input placeholder="খবরের লিংক (ঐচ্ছিক)" value={f.link || ''} onChange={(e) => setF({ ...f, link: e.target.value })} />
        <button className="btn" disabled={busy} onClick={submit}>যাচাইয়ের জন্য পাঠান</button>
      </> : <><p className="muted">যাচাইয়ের জন্য পাঠাতে আগে লগইন করুন। আগের যাচাই দেখা সবার জন্য খোলা।</p>
        <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></>}
    </div>
  </div>;
}
