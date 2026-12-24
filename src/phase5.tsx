import React, { useEffect, useRef, useState } from 'react';
import { api, getToken, Post, User } from './api';
import { PostCard, Composer, Avatar, Empty, toast, errMsg } from './components';
import { FbSwitch } from './icons';

// Phase 5: news section, services (prayer/weather/clocks/currency/emergency,
// blood donors, jobs, business directory), WebRTC calls, accessibility,
// creator/business/search/safety/admin extras, share card.
// Honest labels: unavailable data says so; no fake counts, prices or donors.

const dt = (s: any) => (s ? new Date(String(s).endsWith('Z') || String(s).includes('+') ? s : s + 'Z').toLocaleString('bn-BD') : '');
const bnNum = (n: any) => Number(n || 0).toLocaleString('bn-BD');
const nameOf = (u: any) => (u && typeof u === 'object' ? u.name || '' : u || '');
async function copyText(text: string, ok = 'কপি হয়েছে ✅') {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch { toast('কপি করা যায়নি — লেখাটা নিজে কপি করুন'); }
}

/* ---------------- Accessibility (font / motion / contrast / data saver) ---------------- */
export type A11y = { font_size: string; reduce_motion: boolean; high_contrast: boolean; data_saver: boolean };
const A11Y_DEFAULT: A11y = { font_size: 'normal', reduce_motion: false, high_contrast: false, data_saver: false };

export function applyAccessibility(a: Partial<A11y>) {
  const v = { ...A11Y_DEFAULT, ...a };
  const el = document.documentElement;
  el.classList.remove('js-font-small', 'js-font-normal', 'js-font-large', 'js-font-xlarge');
  el.classList.add('js-font-' + (['small', 'normal', 'large', 'xlarge'].includes(v.font_size) ? v.font_size : 'normal'));
  el.classList.toggle('js-reduce-motion', !!v.reduce_motion);
  el.classList.toggle('js-high-contrast', !!v.high_contrast);
  try {
    localStorage.setItem('js_a11y', JSON.stringify(v));
    if (v.data_saver) localStorage.setItem('js_data_saver', '1'); else localStorage.removeItem('js_data_saver');
  } catch { /* storage unavailable */ }
  return v;
}
export const isDataSaver = () => { try { return localStorage.getItem('js_data_saver') === '1'; } catch { return false; } };
export function initAccessibility(me: User | null) {
  try { const raw = localStorage.getItem('js_a11y'); if (raw) applyAccessibility(JSON.parse(raw)); } catch { /* ignore */ }
  if (me) api('/settings/accessibility').then((r) => applyAccessibility(r.settings || r)).catch(() => {});
}

export function AccessibilityPanel() {
  const [a, setA] = useState<A11y>(() => {
    try { return { ...A11Y_DEFAULT, ...JSON.parse(localStorage.getItem('js_a11y') || '{}') }; } catch { return A11Y_DEFAULT; }
  });
  useEffect(() => {
    api('/settings/accessibility').then((r) => setA(applyAccessibility(r.settings || r))).catch(() => {});
  }, []);
  const update = async (patch: Partial<A11y>) => {
    const next = applyAccessibility({ ...a, ...patch });
    setA(next);
    try { await api('/settings/accessibility', 'PUT', next); toast('সেভ হয়েছে ✅'); }
    catch { toast('সার্ভারে সেভ হয়নি — এই ফোনে/ব্রাউজারে সেভ হয়েছে'); }
  };
  const check = (key: 'reduce_motion' | 'high_contrast' | 'data_saver', label: string, hint: string) => (
    <div className="fb-switchrow">
      <span style={{ flex: 1, minWidth: 0 }}>{label}
        <span className="muted" style={{ display: 'block' }}>{hint}</span></span>
      <FbSwitch on={!!a[key]} label={label}
        onChange={(v) => update({ [key]: v } as Partial<A11y>)} />
    </div>
  );
  return <div className="card"><h3>♿ সহজ ব্যবহার (Accessibility)</h3>
    <label>লেখার আকার (Font size)</label>
    <select value={a.font_size} onChange={(e) => update({ font_size: e.target.value })}>
      <option value="small">ছোট</option><option value="normal">সাধারণ</option>
      <option value="large">বড়</option><option value="xlarge">অনেক বড়</option>
    </select>
    {check('reduce_motion', 'নড়াচড়া কমান (Reduce motion)', 'খবরের টিকার ও অ্যানিমেশন বন্ধ থাকবে।')}
    {check('high_contrast', 'বেশি কনট্রাস্ট (High contrast)', 'লেখা আরও গাঢ় ও স্পষ্ট দেখাবে।')}
    {check('data_saver', 'ডেটা সাশ্রয় (Data saver)', 'ভিডিও নিজে থেকে লোড হবে না, ছবি ধীরে ধীরে লোড হবে — মোবাইল ডেটা বাঁচবে।')}
  </div>;
}

/* ---------------- Safety: keyword filter + pending comments ---------------- */
export function SafetyPanel() {
  const [keywords, setKeywords] = useState('');
  const [pending, setPending] = useState<any[] | null>(null);
  const load = () => {
    api('/settings/keyword-filter').then((r) => setKeywords((r.keywords || []).join('\n'))).catch(() => {});
    api('/my/pending-comments').then((r) => setPending(r.comments || [])).catch(() => setPending([]));
  };
  useEffect(() => { load(); }, []);
  const save = async () => {
    try {
      await api('/settings/keyword-filter', 'PUT', { keywords: keywords.split(/[\n,]/).map((x) => x.trim()).filter(Boolean) });
      toast('শব্দ ফিল্টার সেভ হয়েছে ✅');
    } catch (e) { errMsg(e); }
  };
  const moderate = async (id: number, action: 'approve' | 'reject') => {
    try {
      await api(`/comments/${id}/moderate`, 'POST', { action });
      toast(action === 'approve' ? 'মন্তব্য অনুমোদন হয়েছে ✅' : 'মন্তব্য বাতিল হয়েছে');
      load();
    } catch (e) { errMsg(e); }
  };
  return <div className="card"><h3>🛡 নিরাপত্তা (Safety)</h3>
    <label>খারাপ শব্দের ফিল্টার — প্রতি লাইনে একটা শব্দ</label>
    <textarea placeholder={'যেমন:\nখারাপশব্দ'} value={keywords} onChange={(e) => setKeywords(e.target.value)} />
    <p className="muted">এই শব্দ থাকা মন্তব্য আপনার অনুমোদন ছাড়া প্রকাশ হবে না।</p>
    <button className="btn small" onClick={save}>ফিল্টার সেভ করুন</button>
    <h4>⏳ অনুমোদনের অপেক্ষায় মন্তব্য ({pending?.length ?? 0})</h4>
    {pending === null && <p className="muted">লোড হচ্ছে…</p>}
    {pending?.length === 0 && <p className="muted">অপেক্ষায় কোনো মন্তব্য নেই।</p>}
    {(pending || []).map((c: any) => <div key={c.id} className="row" style={{ borderBottom: '1px solid var(--border)', padding: '7px 0' }}>
      <span style={{ flex: 1, minWidth: 0 }}><b>{nameOf(c.author) || c.author_name || 'ব্যবহারকারী'}</b>: {c.body}
        <span className="muted" style={{ display: 'block' }}>{dt(c.created_at)}{c.post_headline || c.headline ? ' · ' + (c.post_headline || c.headline) : ''}</span></span>
      <button className="btn small green" onClick={() => moderate(c.id, 'approve')}>✅ অনুমোদন</button>
      <button className="btn small grey" onClick={() => moderate(c.id, 'reject')}>❌ বাতিল</button>
    </div>)}
  </div>;
}

/* ---------------- News section (only news, strict) ---------------- */
export function NewsView({ me, go }: any) {
  const [tab, setTab] = useState<'latest' | 'today' | 'most'>('latest');
  const [cats, setCats] = useState<{ name: string; count: number }[]>([]);
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [ticker, setTicker] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [related, setRelated] = useState<Record<number, Post[]>>({});
  const [speaking, setSpeaking] = useState<number | null>(null);
  const [searchNonce, setSearchNonce] = useState(0);
  const viewed = useRef<Set<number>>(new Set());

  useEffect(() => {
    api('/news/ticker').then((r) => setTicker(r.items || [])).catch(() => setTicker([]));
    api('/news/categories').then((r) => setCats(r.categories || [])).catch(() => setCats([]));
    return () => { try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } };
  }, []);

  const load = async () => {
    setPosts(null); setLoadErr('');
    try {
      let r: any;
      if (tab === 'today') r = await api('/news/today');
      else if (tab === 'most') r = await api('/news/most-read');
      else r = await api('/news?category=' + encodeURIComponent(cat) + '&q=' + encodeURIComponent(q));
      let list: Post[] = (r.posts || []).filter((p: Post) => !p.type || p.type === 'news');
      if (tab !== 'latest') {
        if (cat) list = list.filter((p) => p.category === cat);
        if (q) list = list.filter((p) => JSON.stringify([p.headline, p.body, p.place, p.category]).toLowerCase().includes(q.toLowerCase()));
      }
      setPosts(list);
    } catch (e: any) { setPosts([]); setLoadErr(e?.message || 'খবর লোড করা যায়নি'); }
  };
  useEffect(() => { load(); }, [tab, cat, searchNonce]);

  const countView = (id: number) => {
    if (viewed.current.has(id)) return;
    viewed.current.add(id);
    api(`/news/${id}/view`, 'POST', {}).then((r) => {
      if (r?.views != null) setPosts((prev) => (prev || []).map((p) => (p.id === id ? { ...p, views: r.views } : p)));
    }).catch(() => {});
  };
  const listen = (p: Post) => {
    if (!('speechSynthesis' in window)) { toast('এই ব্রাউজারে শোনার সুবিধা নেই'); return; }
    if (speaking === p.id) { window.speechSynthesis.cancel(); setSpeaking(null); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance([p.headline, p.body].filter(Boolean).join('। '));
    u.lang = 'bn-BD';
    u.onend = () => setSpeaking(null); u.onerror = () => setSpeaking(null);
    setSpeaking(p.id); countView(p.id);
    window.speechSynthesis.speak(u);
  };
  const shareText = async (p: Post) => {
    try { const r = await api(`/posts/${p.id}/share-text`); await copyText(r.text || '', 'শেয়ারের লেখা কপি হয়েছে ✅'); }
    catch (e) { errMsg(e); }
  };
  const showRelated = async (p: Post) => {
    countView(p.id);
    if (related[p.id]) { const next = { ...related }; delete next[p.id]; setRelated(next); return; }
    try { const r = await api(`/news/${p.id}/related`); setRelated({ ...related, [p.id]: r.posts || [] }); }
    catch (e) { errMsg(e); }
  };

  return <div>
    {ticker.length > 0 && <div className="ticker" aria-label="সর্বশেষ শিরোনাম">
      <span className="ticker-label">🔴 সর্বশেষ</span>
      <div className="ticker-viewport"><div className="ticker-track">
        {[...ticker, ...ticker].map((item, i) => (
          <button key={i} className="ticker-item" onClick={() => { setTab('latest'); setCat(''); setQ(item.headline); setSearchNonce((n) => n + 1); }}>
            {item.category ? item.category + ': ' : ''}{item.headline}
          </button>))}
      </div></div>
    </div>}
    <div className="card"><h2>📰 খবর</h2>
      <p className="muted">এখানে শুধু খবরই দেখায় — অন্য পোস্ট নয়।</p>
      <div className="uploadbar">
        <input placeholder="খবরে খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load()} aria-label="খবরে খুঁজুন" />
        <button className="btn small grey" onClick={load}>খুঁজুন</button>
        {me ? <button className="btn" onClick={() => setOpen(!open)}>{open ? '✖ বন্ধ করুন' : '➕ আপলোড'}</button>
          : <button className="btn" onClick={() => go('auth')}>➕ আপলোড</button>}
      </div>
      <div className="tabs" role="tablist" aria-label="খবরের ধরন">
        {([['latest', 'সর্বশেষ'], ['today', 'আজকের খবর'], ['most', 'সবচেয়ে পড়া']] as const).map(([v, label]) => (
          <button key={v} className={tab === v ? 'active' : ''} onClick={() => setTab(v)}>{label}</button>))}
      </div>
      <div className="chips" aria-label="খবরের ক্যাটাগরি">
        <button className={'chip' + (!cat ? ' active' : '')} onClick={() => setCat('')}>সব খবর</button>
        {cats.map((c) => (
          <button key={c.name} className={'chip' + (cat === c.name ? ' active' : '')} onClick={() => setCat(c.name)}>
            {c.name} ({c.count})</button>))}
      </div>
    </div>
    {open && me && <Composer kind="news" onDone={() => { setOpen(false); load(); }} />}
    {posts === null && <Empty text="লোড হচ্ছে…" />}
    {loadErr && posts?.length === 0 && <div className="card empty">
      খবর এখন লোড করা যাচ্ছে না ({loadErr})।<br />
      <button className="btn small" style={{ marginTop: 8 }} onClick={load}>আবার চেষ্টা করুন</button></div>}
    {!loadErr && posts?.length === 0 && <Empty text={
      tab === 'today' ? 'আজ এখনো কোনো খবর প্রকাশ হয়নি। পুরনো খবর আজকের বলে দেখানো হয় না।'
        : q || cat ? 'এই খোঁজে কোনো খবর পাওয়া যায়নি।'
        : 'এখনো কোনো খবর প্রকাশ হয়নি।'} />}
    {(posts || []).map((p) => <div key={p.id}>
      <PostCard post={p} me={me} go={go} onChange={load} />
      <div className="card" style={{ marginTop: -8 }}>
        <div className="row">
          <button className="btn small green" onClick={() => listen(p)}>{speaking === p.id ? '⏹ থামান' : '🔊 শুনুন'}</button>
          <button className="btn small grey" onClick={() => shareText(p)}>📋 শেয়ারের লেখা কপি</button>
          <button className="btn small grey" onClick={() => showRelated(p)}>🔗 সম্পর্কিত খবর</button>
        </div>
        {related[p.id] && (related[p.id].length === 0
          ? <p className="muted">সম্পর্কিত আর খবর নেই।</p>
          : related[p.id].map((r) => <div key={r.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <b>📰 {r.headline}</b>
              <div className="muted">{r.category || ''}{r.place ? ' · 📍' + r.place : ''} · {dt(r.created_at)} · 👁 {r.views}</div>
            </div>))}
      </div>
    </div>)}
  </div>;
}

/* ---------------- Services: prayer / weather / clocks / currency / emergency ---------------- */
const COXS_BAZAR = { lat: 21.4272, lng: 92.0058, label: 'কক্সবাজার (ডিফল্ট জায়গা)' };
const PRAYER_LABELS: [string, string][] = [
  ['fajr', 'ফজর'], ['sunrise', 'সূর্যোদয়'], ['dhuhr', 'যোহর'],
  ['asr', 'আসর'], ['maghrib', 'মাগরিব'], ['isha', 'এশা'],
];
const WEATHER_LABELS = (code: number) =>
  code === 0 ? '☀️ পরিষ্কার আকাশ' : code <= 3 ? '⛅ আংশিক মেঘলা' : code === 45 || code === 48 ? '🌫 কুয়াশা'
    : code >= 51 && code <= 67 ? '🌧 বৃষ্টি' : code >= 71 && code <= 77 ? '❄️ তুষার'
    : code >= 80 && code <= 82 ? '🌦 ঝিরঝির বৃষ্টি' : code >= 95 ? '⛈ বজ্রঝড়' : 'আবহাওয়া';

function Clocks() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const readerTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'স্থানীয়';
  const fmt = (tz: string) => {
    try { return new Intl.DateTimeFormat('bn-BD', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).format(now); }
    catch { return now.toLocaleTimeString('bn-BD'); }
  };
  const day = (tz: string) => {
    try { return new Intl.DateTimeFormat('bn-BD', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now); }
    catch { return ''; }
  };
  return <div className="card"><h3>🕐 ঘড়ি (প্রতি সেকেন্ডে চলছে)</h3>
    <div className="grid2">
      <div><div className="muted">🇧🇩 বাংলাদেশ (ঢাকা)</div>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{fmt('Asia/Dhaka')}</div>
        <div className="muted">{day('Asia/Dhaka')}</div></div>
      <div><div className="muted">📱 আপনার দেশ ({readerTz})</div>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{fmt(readerTz)}</div>
        <div className="muted">{day(readerTz)}{readerTz === 'Asia/Dhaka' ? ' — বাংলাদেশের সাথেই মিলেছে' : ''}</div></div>
    </div>
  </div>;
}

function ServicesInfo() {
  const [place, setPlace] = useState(COXS_BAZAR);
  const [prayer, setPrayer] = useState<any>(null);
  const [prayerErr, setPrayerErr] = useState('');
  const [weather, setWeather] = useState<any>(null);
  const [weatherErr, setWeatherErr] = useState(false);
  const [currency, setCurrency] = useState<any>(null);
  const [currencyErr, setCurrencyErr] = useState(false);
  const [emergency, setEmergency] = useState<any[] | null>(null);

  const loadPlace = (lat: number, lng: number, tzOffset = 360) => {
    // Default place is Cox's Bazar (Bangladesh, UTC+6=360) — prayer times must
    // be shown in that place's time, not the reader browser's timezone.
    setPrayer(null); setPrayerErr(''); setWeather(null); setWeatherErr(false);
    api(`/services/prayer?lat=${lat}&lng=${lng}&tz_offset=${tzOffset}`)
      .then(setPrayer).catch((e) => setPrayerErr(e?.message || 'নামাজের সময় পাওয়া যায়নি'));
    api(`/services/weather?lat=${lat}&lng=${lng}`)
      .then((r) => { if (r?.unavailable) setWeatherErr(true); else setWeather(r); })
      .catch(() => setWeatherErr(true));
  };
  useEffect(() => {
    loadPlace(COXS_BAZAR.lat, COXS_BAZAR.lng);
    api('/services/currency').then((r) => { if (r?.unavailable) setCurrencyErr(true); else setCurrency(r); })
      .catch(() => setCurrencyErr(true));
    api('/services/emergency').then((r) => setEmergency(r.numbers || r.items || [])).catch(() => setEmergency([]));
  }, []);
  const myLocation = () => {
    if (!navigator.geolocation) { toast('এই ব্রাউজারে অবস্থান (GPS) সুবিধা নেই'); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'আমার অবস্থান (GPS)' };
        setPlace(p); loadPlace(p.lat, p.lng, -new Date().getTimezoneOffset());
      },
      () => toast('অবস্থান পাওয়া যায়নি — ব্রাউজারে অনুমতি দিন, নাহলে কক্সবাজারের তথ্যই দেখাবে'),
      { timeout: 10000 });
  };

  return <div>
    <div className="card"><h3>🕌 নামাজের সময় — {prayer?.place || place.label}</h3>
      <button className="btn small green" onClick={myLocation}>📍 আমার অবস্থান অনুযায়ী দেখুন</button>
      {prayerErr && <p className="muted">নামাজের সময় এখন পাওয়া যাচ্ছে না ({prayerErr})।</p>}
      {!prayer && !prayerErr && <p className="muted">লোড হচ্ছে…</p>}
      {prayer && <>
        <div className="muted">{prayer.date || ''}{prayer.method ? ' · পদ্ধতি: ' + prayer.method : ''}</div>
        <div className="statgrid" style={{ marginTop: 8 }}>
          {PRAYER_LABELS.map(([key, label]) => (
            <div key={key} className={(prayer.next?.key || prayer.next?.name) === key ? 'nextprayer' : ''}>
              {label}: <b>{prayer.times?.[key] || '—'}</b>{(prayer.next?.key || prayer.next?.name) === key ? ' ⏭ পরের' : ''}</div>))}
        </div>
        {prayer.next && <p>⏭ পরের নামাজ: <b>{PRAYER_LABELS.find(([k]) => k === (prayer.next.key || prayer.next.name))?.[1] || prayer.next.name}</b> — {prayer.next.time}</p>}
      </>}
    </div>
    <div className="card"><h3>🌦 আবহাওয়া — {weather?.place || place.label}</h3>
      {weatherErr && <p className="muted">আবহাওয়ার তথ্য এখন পাওয়া যাচ্ছে না — একটু পরে আবার দেখুন। (ভুয়া তাপমাত্রা দেখানো হয় না)</p>}
      {!weather && !weatherErr && <p className="muted">লোড হচ্ছে…</p>}
      {weather?.current && <div>
        <div style={{ fontSize: 30, fontWeight: 800 }}>{Math.round(weather.current.temperature_2m)}°C</div>
        <div>{WEATHER_LABELS(Number(weather.current.weather_code))}</div>
        <div className="muted">💧 আর্দ্রতা: {weather.current.relative_humidity_2m}% · 🌬 বাতাস: {weather.current.wind_speed_10m} km/h</div>
        {weather.daily?.temperature_2m_max && <div className="muted" style={{ marginTop: 6 }}>
          আগামী দিনগুলোর সর্বোচ্চ: {(weather.daily.temperature_2m_max as number[]).slice(0, 5).map((v: number) => Math.round(v) + '°').join(' · ')}</div>}
      </div>}
    </div>
    <Clocks />
    <div className="card"><h3>💵 ডলারের দাম</h3>
      {currencyErr && <p className="muted">ডলারের দাম এখন পাওয়া যাচ্ছে না — একটু পরে আবার দেখুন। (ভুয়া দাম দেখানো হয় না)</p>}
      {!currency && !currencyErr && <p className="muted">লোড হচ্ছে…</p>}
      {currency && <div>
        <div style={{ fontSize: 26, fontWeight: 800 }}>1 USD = ৳{currency.usd_bdt}</div>
        <div className="muted">{currency.source ? 'উৎস: ' + currency.source + ' · ' : ''}{currency.updated_at ? 'হালনাগাদ: ' + dt(currency.updated_at) : ''}</div>
      </div>}
    </div>
    <div className="card"><h3>🚨 জরুরি নম্বর</h3>
      {emergency === null && <p className="muted">লোড হচ্ছে…</p>}
      {emergency?.length === 0 && <p className="muted">জরুরি নম্বর এখন লোড করা যায়নি। বাংলাদেশে জরুরি প্রয়োজনে 999-এ কল করুন।</p>}
      {(emergency || []).map((n: any, i: number) => (
        <div key={i} className="row" style={{ padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
          <span style={{ flex: 1 }}>{n.name}</span>
          <a className="btn small green" href={'tel:' + String(n.number).replace(/[^+\d]/g, '')}>📞 {n.number}</a>
        </div>))}
    </div>
  </div>;
}

/* ---------------- Blood donors ---------------- */
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export function BloodView({ me, go }: any) {
  const [group, setGroup] = useState('');
  const [area, setArea] = useState('');
  const [donors, setDonors] = useState<any[] | null>(null);
  const [f, setF] = useState<any>({ blood_group: 'O+', area: '', phone: '', available: true, note: '' });
  const load = () => api('/blood?group=' + encodeURIComponent(group) + '&area=' + encodeURIComponent(area))
    .then((r) => setDonors(r.donors || [])).catch((e) => { errMsg(e); setDonors([]); });
  useEffect(() => { load(); }, []);
  const register = async () => {
    try { await api('/blood', 'POST', f); toast('রক্তদাতা হিসেবে নাম যুক্ত হয়েছে 🩸'); load(); }
    catch (e) { errMsg(e); }
  };
  const removeMine = async () => {
    if (!confirm('আপনার রক্তদাতা তথ্য মুছে ফেলবেন?')) return;
    try { await api('/blood', 'DELETE'); toast('আপনার তথ্য মুছে ফেলা হয়েছে'); load(); }
    catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card"><h3>🩸 রক্তদাতা খুঁজুন</h3>
      <div className="row">
        <select style={{ flex: 1 }} value={group} onChange={(e) => setGroup(e.target.value)} aria-label="রক্তের গ্রুপ">
          <option value="">সব গ্রুপ</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
        </select>
        <input style={{ flex: 2 }} placeholder="এলাকা (যেমন: উখিয়া)" value={area} onChange={(e) => setArea(e.target.value)} />
        <button className="btn small" onClick={load}>খুঁজুন</button>
      </div>
      <p className="muted">⚠️ গোপনীয়তা: যারা নিজে নাম দিয়েছেন, শুধু তাদের ফোন নম্বরই এখানে সবাই দেখতে পায়। প্রয়োজনে কল করার আগে ভদ্রভাবে পরিচয় দিন।</p>
    </div>
    {donors === null && <Empty text="লোড হচ্ছে…" />}
    {donors?.length === 0 && <Empty text="এই খোঁজে এখনো কোনো রক্তদাতা নেই।" />}
    {(donors || []).map((d: any, i: number) => (
      <div key={d.id || i} className="card row">
        <span style={{ fontSize: 22 }}>🩸</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{nameOf(d.user) || d.name || 'রক্তদাতা'}</b> <span className="pill">{d.blood_group}</span>{' '}
          <span className="pill">{d.available ? '✅ এখন দিতে পারবেন' : '⏸ এখন ব্যস্ত'}</span>
          <div className="muted">📍 {d.area}{d.note ? ' · ' + d.note : ''}</div>
        </div>
        {d.phone && <a className="btn small green" href={'tel:' + String(d.phone).replace(/[^+\d]/g, '')}>📞 কল করুন</a>}
      </div>))}
    <div className="card"><h3>🩸 রক্তদাতা হিসেবে নাম দিন</h3>
      {me ? <>
        <div className="grid2">
          <select value={f.blood_group} onChange={(e) => setF({ ...f, blood_group: e.target.value })} aria-label="আপনার রক্তের গ্রুপ">
            {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
          </select>
          <input placeholder="এলাকা *" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
        </div>
        <input placeholder="মোবাইল নম্বর * (সবাই দেখতে পাবে)" inputMode="tel" value={f.phone}
          onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input placeholder="নোট (ঐচ্ছিক, যেমন: শেষ রক্ত দিয়েছি জানুয়ারিতে)" value={f.note}
          onChange={(e) => setF({ ...f, note: e.target.value })} />
        <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={!!f.available}
          onChange={(e) => setF({ ...f, available: e.target.checked })} /> এখন রক্ত দিতে পারব</label>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" onClick={register}>নাম যুক্ত করুন</button>
          <button className="btn grey" onClick={removeMine}>আমার তথ্য মুছুন</button>
        </div>
      </> : <button className="btn" onClick={() => go('auth')}>নাম দিতে লগইন করুন</button>}
    </div>
  </div>;
}

/* ---------------- Jobs ---------------- */
export function JobsView({ me, go }: any) {
  const [tab, setTab] = useState<'all' | 'mine'>('all');
  const [q, setQ] = useState(''); const [loc, setLoc] = useState('');
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [mine, setMine] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ title: '', company: '', location: '', type: 'full-time', description: '', salary: '' });
  const load = () => api('/jobs?q=' + encodeURIComponent(q) + '&location=' + encodeURIComponent(loc))
    .then((r) => setJobs(r.jobs || [])).catch((e) => { errMsg(e); setJobs([]); });
  const loadMine = () => api('/jobs/mine').then(setMine).catch((e) => { errMsg(e); setMine({ posted: [], applied: [] }); });
  useEffect(() => { load(); }, []);
  useEffect(() => { if (tab === 'mine' && me) loadMine(); }, [tab]);
  const post = async () => {
    try { await api('/jobs', 'POST', f); toast('চাকরির বিজ্ঞপ্তি দেওয়া হয়েছে ✅'); setOpen(false); load(); }
    catch (e) { errMsg(e); }
  };
  const apply = async (job: any) => {
    const message = prompt('আবেদনের বার্তা লিখুন (আপনার যোগ্যতা, ফোন নম্বর)');
    if (message === null) return;
    try { await api(`/jobs/${job.id}/apply`, 'POST', { message }); toast('আবেদন পাঠানো হয়েছে ✅'); load(); }
    catch (e) { errMsg(e); }
  };
  const remove = async (id: number) => {
    if (!confirm('এই চাকরির বিজ্ঞপ্তি মুছে ফেলবেন?')) return;
    try { await api('/jobs/' + id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); load(); loadMine(); }
    catch (e) { errMsg(e); }
  };
  const jobCard = (j: any, extra?: React.ReactNode) => (
    <div key={j.id} className="card">
      <h3>💼 {j.title}</h3>
      <div className="muted">{j.company ? '🏢 ' + j.company + ' · ' : ''}{j.location ? '📍 ' + j.location + ' · ' : ''}
        {j.type || ''}{j.salary ? ' · 💰 ' + j.salary : ''}</div>
      {j.description && <p style={{ whiteSpace: 'pre-wrap' }}>{j.description}</p>}
      <div className="muted">দিয়েছেন: {nameOf(j.poster) || j.poster_name || ''} · {j.applications ?? 0} জন আবেদন করেছেন</div>
      <div className="row" style={{ marginTop: 8 }}>{extra}</div>
    </div>
  );
  return <div>
    <div className="card"><h3>🧑‍💼 চাকরি</h3>
      <div className="row">
        <input style={{ flex: 2 }} placeholder="কাজ খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
        <input style={{ flex: 1 }} placeholder="এলাকা" value={loc} onChange={(e) => setLoc(e.target.value)} />
        <button className="btn small" onClick={load}>খুঁজুন</button>
      </div>
      <div className="tabs">
        <button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>সব চাকরি</button>
        <button className={tab === 'mine' ? 'active' : ''} onClick={() => me ? setTab('mine') : go('auth')}>আমার চাকরি</button>
      </div>
      {me ? <button className="btn" onClick={() => setOpen(!open)}>{open ? '✖ বন্ধ করুন' : '➕ চাকরির বিজ্ঞপ্তি দিন'}</button>
        : <button className="btn" onClick={() => go('auth')}>বিজ্ঞপ্তি দিতে লগইন করুন</button>}
      {open && me && <div style={{ marginTop: 10 }}>
        <input placeholder="পদের নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="grid2">
          <input placeholder="প্রতিষ্ঠান/দোকান" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
          <input placeholder="এলাকা" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
        </div>
        <div className="grid2">
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option value="full-time">পূর্ণকালীন</option><option value="part-time">খণ্ডকালীন</option>
            <option value="contract">চুক্তিভিত্তিক</option><option value="daily">দৈনিক মজুরি</option>
          </select>
          <input placeholder="বেতন (যেমন: মাসে ১৫,০০০ টাকা)" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} />
        </div>
        <textarea placeholder="কাজের বিবরণ, যোগ্যতা…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <button className="btn" onClick={post}>বিজ্ঞপ্তি প্রকাশ করুন</button>
      </div>}
    </div>
    {tab === 'all' && <>
      {jobs === null && <Empty text="লোড হচ্ছে…" />}
      {jobs?.length === 0 && <Empty text="এখনো কোনো চাকরির বিজ্ঞপ্তি নেই।" />}
      {(jobs || []).map((j) => jobCard(j, me
        ? (j.mine_applied
          ? <span className="pill">✅ আবেদন করেছেন</span>
          : <button className="btn small green" onClick={() => apply(j)}>আবেদন করুন</button>)
        : <button className="btn small" onClick={() => go('auth')}>আবেদন করতে লগইন করুন</button>))}
    </>}
    {tab === 'mine' && me && <>
      {!mine && <Empty text="লোড হচ্ছে…" />}
      {mine && <>
        <div className="card"><h3>আমার দেওয়া বিজ্ঞপ্তি ({mine.posted?.length || 0})</h3>
          {(mine.posted || []).length === 0 && <p className="muted">আপনি এখনো কোনো বিজ্ঞপ্তি দেননি।</p>}</div>
        {(mine.posted || []).map((j: any) => jobCard(j, <>
          <button className="btn small grey" onClick={() => remove(j.id)}>🗑 মুছুন</button>
          <div style={{ width: '100%' }}>
            <b>আবেদনকারীরা ({j.applicants?.length || 0}):</b>
            {(j.applicants || []).length === 0 && <div className="muted">এখনো কেউ আবেদন করেনি।</div>}
            {(j.applicants || []).map((a: any, i: number) => (
              <div key={i} style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                <b>{nameOf(a.user) || a.user_name || 'আবেদনকারী'}</b>
                <div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{a.message}</div>
              </div>))}
          </div>
        </>))}
        <div className="card"><h3>আমি আবেদন করেছি ({mine.applied?.length || 0})</h3>
          {(mine.applied || []).length === 0 && <p className="muted">আপনি এখনো কোথাও আবেদন করেননি।</p>}
          {(mine.applied || []).map((j: any) => (
            <div key={j.id} style={{ padding: '5px 0' }}>💼 <b>{j.title}</b> <span className="muted">{j.company || ''} {j.location ? '· 📍' + j.location : ''}</span></div>))}
        </div>
      </>}
    </>}
  </div>;
}

/* ---------------- Business directory ---------------- */
export function DirectoryView({ me, go }: any) {
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [area, setArea] = useState('');
  const [items, setItems] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ name: '', category: '', area: '', phone: '', description: '' });
  const [reviewFor, setReviewFor] = useState<number | null>(null);
  const [rating, setRating] = useState(5); const [reviewText, setReviewText] = useState('');
  const [reviews, setReviews] = useState<Record<number, any[]>>({});
  const load = () => api('/directory?q=' + encodeURIComponent(q) + '&category=' + encodeURIComponent(cat) + '&area=' + encodeURIComponent(area))
    .then((r) => setItems(r.businesses || [])).catch((e) => { errMsg(e); setItems([]); });
  useEffect(() => { load(); }, []);
  const add = async () => {
    try { await api('/directory', 'POST', f); toast('ব্যবসা যুক্ত হয়েছে ✅'); setOpen(false); load(); }
    catch (e) { errMsg(e); }
  };
  const sendReview = async (id: number) => {
    try {
      await api(`/directory/${id}/review`, 'POST', { rating, text: reviewText });
      toast('মতামত দেওয়া হয়েছে ⭐'); setReviewFor(null); setReviewText(''); load(); showReviews(id, true);
    } catch (e) { errMsg(e); }
  };
  const showReviews = async (id: number, force = false) => {
    if (reviews[id] && !force) { const next = { ...reviews }; delete next[id]; setReviews(next); return; }
    try { const r = await api(`/directory/${id}/reviews`); setReviews({ ...reviews, [id]: r.reviews || [] }); }
    catch (e) { errMsg(e); }
  };
  const stars = (avg: number) => '⭐'.repeat(Math.max(0, Math.min(5, Math.round(avg || 0)))) || '—';
  return <div>
    <div className="card"><h3>🏪 ব্যবসা ডিরেক্টরি</h3>
      <div className="row">
        <input style={{ flex: 2 }} placeholder="দোকান/ব্যবসা খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
        <input style={{ flex: 1 }} placeholder="ধরন" value={cat} onChange={(e) => setCat(e.target.value)} />
        <input style={{ flex: 1 }} placeholder="এলাকা" value={area} onChange={(e) => setArea(e.target.value)} />
        <button className="btn small" onClick={load}>খুঁজুন</button>
      </div>
      {me ? <button className="btn" onClick={() => setOpen(!open)}>{open ? '✖ বন্ধ করুন' : '➕ আমার ব্যবসা যুক্ত করুন'}</button>
        : <button className="btn" onClick={() => go('auth')}>ব্যবসা যুক্ত করতে লগইন করুন</button>}
      {open && me && <div style={{ marginTop: 10 }}>
        <input placeholder="ব্যবসার নাম *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="grid2">
          <input placeholder="ধরন (যেমন: মুদি দোকান, ফার্মেসি)" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
          <input placeholder="এলাকা" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
        </div>
        <input placeholder="ফোন নম্বর" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <textarea placeholder="ব্যবসা সম্পর্কে…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <button className="btn" onClick={add}>যুক্ত করুন</button>
      </div>}
    </div>
    {items === null && <Empty text="লোড হচ্ছে…" />}
    {items?.length === 0 && <Empty text="এখনো কোনো ব্যবসা যুক্ত হয়নি।" />}
    {(items || []).map((b: any) => (
      <div key={b.id} className="card">
        <h3>🏪 {b.name}</h3>
        <div className="muted">{b.category || ''}{b.area ? ' · 📍' + b.area : ''} · মালিক: {nameOf(b.owner) || b.owner_name || ''}</div>
        <div>{b.rating_count ? `${stars(b.rating_avg)} ${Number(b.rating_avg).toFixed(1)} (${b.rating_count} জনের মতামত)` : 'এখনো কোনো মতামত নেই'}</div>
        {b.description && <p style={{ whiteSpace: 'pre-wrap' }}>{b.description}</p>}
        <div className="row">
          {b.phone && <a className="btn small green" href={'tel:' + String(b.phone).replace(/[^+\d]/g, '')}>📞 {b.phone}</a>}
          <button className="btn small grey" onClick={() => showReviews(b.id)}>⭐ মতামত দেখুন</button>
          {me ? <button className="btn small" onClick={() => setReviewFor(reviewFor === b.id ? null : b.id)}>মতামত দিন</button>
            : <button className="btn small" onClick={() => go('auth')}>মতামত দিতে লগইন করুন</button>}
        </div>
        {reviewFor === b.id && <div style={{ marginTop: 10 }}>
          <div className="row" aria-label="রেটিং বেছে নিন">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} className="emojibtn" style={{ opacity: rating >= n ? 1 : .35 }}
                onClick={() => setRating(n)} aria-label={n + ' স্টার'}>⭐</button>))}
            <span className="muted">{rating} / ৫</span>
          </div>
          <textarea placeholder="আপনার অভিজ্ঞতা লিখুন…" value={reviewText} onChange={(e) => setReviewText(e.target.value)} />
          <button className="btn small green" onClick={() => sendReview(b.id)}>মতামত পাঠান</button>
        </div>}
        {reviews[b.id] && (reviews[b.id].length === 0
          ? <p className="muted">এখনো কোনো মতামত নেই।</p>
          : reviews[b.id].map((r: any, i: number) => (
            <div key={r.id || i} style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
              {stars(r.rating)} <b>{nameOf(r.user) || r.user_name || 'ব্যবহারকারী'}</b>
              <div>{r.text}</div><div className="muted">{dt(r.created_at)}</div>
            </div>)))}
      </div>))}
  </div>;
}

export function ServicesView({ me, go, initialTab }: any) {
  const [tab, setTab] = useState(initialTab || 'info');
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);
  return <div>
    <div className="card"><h2>🛎 সেবা ও তথ্য</h2>
      <p className="muted">নামাজ, আবহাওয়া, ঘড়ি, ডলারের দাম, জরুরি নম্বর, রক্তদাতা, চাকরি ও ব্যবসা — সব এই অ্যাপের ভিতরে।</p>
      <div className="tabs" role="tablist" aria-label="সেবার ধরন">
        {([['info', '🕌 তথ্য'], ['blood', '🩸 রক্তদাতা'], ['jobs', '🧑‍💼 চাকরি'], ['directory', '🏪 ব্যবসা']] as const).map(([v, label]) => (
          <button key={v} className={tab === v ? 'active' : ''} onClick={() => setTab(v)}>{label}</button>))}
      </div>
      <a className="btn small grey" href="https://jago-simanto.web.app" target="_blank" rel="noreferrer">
        🛎 জাগো সীমান্ত সেবা ঘর (২৬১ সেবা, ওয়েবসাইটে খুলবে)</a>
    </div>
    {tab === 'info' && <ServicesInfo />}
    {tab === 'blood' && <BloodView me={me} go={go} />}
    {tab === 'jobs' && <JobsView me={me} go={go} />}
    {tab === 'directory' && <DirectoryView me={me} go={go} />}
  </div>;
}

/* ---------------- Calls (WebRTC + SSE signaling) ---------------- */
// Start a call from anywhere: dispatchStartCall({id,name}, 'audio'|'video')
// or window.dispatchEvent(new CustomEvent('js-start-call',{detail:{user,kind}}))
export function dispatchStartCall(user: { id: number; name: string }, kind: 'audio' | 'video') {
  window.dispatchEvent(new CustomEvent('js-start-call', { detail: { user, kind } }));
}
export function CallStartButtons({ user }: { user: { id: number; name: string } }) {
  return <>
    <button className="btn small green" aria-label="অডিও কল করুন" onClick={() => dispatchStartCall(user, 'audio')}>📞 অডিও কল</button>
    <button className="btn small green" aria-label="ভিডিও কল করুন" onClick={() => dispatchStartCall(user, 'video')}>🎥 ভিডিও কল</button>
  </>;
}

type CallState =
  | { phase: 'idle' }
  | { phase: 'incoming'; callId: number; fromId: number; fromName: string; kind: string }
  | { phase: 'calling' | 'active'; callId: number; peerName: string; kind: string; since: number };

export function CallProvider({ me }: { me: User }) {
  const [call, setCall] = useState<CallState>({ phase: 'idle' });
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const callRef = useRef<CallState>({ phase: 'idle' });
  const pendingOffer = useRef<Record<number, any>>({});
  const pendingIce = useRef<any[]>([]);
  const ringRef = useRef<{ ctx: AudioContext; timer: any } | null>(null);
  callRef.current = call;

  const signal = (callId: number, type: string, data?: any) =>
    api(`/calls/${callId}/signal`, 'POST', { type, data }).catch(() => {});

  const stopRing = () => {
    if (ringRef.current) { clearInterval(ringRef.current.timer); ringRef.current.ctx.close().catch(() => {}); ringRef.current = null; }
  };
  const startRing = () => {
    stopRing();
    try {
      const ctx = new AudioContext();
      const beep = () => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.05;
        o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.35);
      };
      beep();
      ringRef.current = { ctx, timer: setInterval(beep, 1600) };
    } catch { /* audio not allowed yet — visual modal still shows */ }
  };

  const cleanup = () => {
    stopRing();
    pcRef.current?.close(); pcRef.current = null;
    localRef.current?.getTracks().forEach((t) => t.stop()); localRef.current = null;
    pendingIce.current = []; setMuted(false); setCamOff(false); setSeconds(0);
    setCall({ phase: 'idle' });
  };

  const makePc = (callId: number) => {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pc.onicecandidate = (e) => { if (e.candidate) signal(callId, 'ice', e.candidate.toJSON()); };
    pc.ontrack = (e) => {
      if (remoteVideoRef.current && e.streams[0]) remoteVideoRef.current.srcObject = e.streams[0];
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        stopRing();
        setCall((c) => (c.phase === 'calling' ? { ...c, phase: 'active', since: Date.now() } : c));
      }
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState) && callRef.current.phase !== 'idle') {
        if (pc.connectionState === 'failed') toast('কল সংযোগ হয়নি — কিছু নেটওয়ার্কে কল নাও চলতে পারে (TURN সার্ভার লাগবে)');
      }
    };
    pcRef.current = pc;
    return pc;
  };

  const getMedia = async (kind: string) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === 'video' ? { audio: true, video: true } : { audio: true });
      localRef.current = stream;
      setTimeout(() => { if (localVideoRef.current) localVideoRef.current.srcObject = stream; }, 60);
      return stream;
    } catch {
      toast(kind === 'video'
        ? 'ক্যামেরা/মাইক চালু করা যায়নি — ব্রাউজারে অনুমতি দিন'
        : 'মাইক চালু করা যায়নি — ব্রাউজারে অনুমতি দিন');
      return null;
    }
  };

  const startCall = async (user: { id: number; name: string }, kind: 'audio' | 'video') => {
    if (callRef.current.phase !== 'idle') { toast('আগের কলটা শেষ করুন আগে'); return; }
    const stream = await getMedia(kind);
    if (!stream) return;
    try {
      const r = await api('/calls', 'POST', { callee_id: user.id, kind });
      const callId = r.call?.id ?? r.id;
      if (!callId) throw new Error('কল শুরু করা যায়নি');
      setCall({ phase: 'calling', callId, peerName: user.name, kind, since: Date.now() });
      startRing();
      const pc = makePc(callId);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await signal(callId, 'offer', { sdp: offer.sdp, type: offer.type });
    } catch (e) { errMsg(e); cleanup(); }
  };

  const acceptCall = async () => {
    const c = callRef.current;
    if (c.phase !== 'incoming') return;
    stopRing();
    const stream = await getMedia(c.kind);
    if (!stream) { signal(c.callId, 'reject'); cleanup(); return; }
    setCall({ phase: 'calling', callId: c.callId, peerName: c.fromName, kind: c.kind, since: Date.now() });
    const pc = makePc(c.callId);
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    const offer = pendingOffer.current[c.callId];
    if (offer) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        for (const cand of pendingIce.current) await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        pendingIce.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await signal(c.callId, 'answer', { sdp: answer.sdp, type: answer.type });
      } catch { toast('কল সংযোগ হয়নি — আবার চেষ্টা করুন'); signal(c.callId, 'end'); cleanup(); }
    }
    // If the offer has not arrived yet, the SSE handler completes the answer.
  };

  const endCall = (type: 'end' | 'reject' = 'end') => {
    const c = callRef.current;
    if (c.phase !== 'idle') signal(c.callId, type);
    cleanup();
  };

  useEffect(() => {
    const onStart = (e: any) => {
      const d = e.detail || {};
      const user = d.user || (d.userId ? { id: d.userId, name: d.name || 'ব্যবহারকারী' } : null);
      if (user) startCall(user, d.kind === 'video' ? 'video' : 'audio');
    };
    window.addEventListener('js-start-call', onStart);
    const es = new EventSource('/api/messages/stream?token=' + encodeURIComponent(getToken()));
    es.addEventListener('call', (e: any) => {
      try {
        const d = JSON.parse(e.data);
        const callId = d.call_id ?? d.call?.id;
        if (!callId) return;
        if (callRef.current.phase !== 'idle') { signal(callId, 'busy'); return; }
        const from = d.from || {};
        setCall({
          phase: 'incoming', callId,
          fromId: from.id ?? d.from_id ?? 0,
          fromName: nameOf(from) || d.from_name || 'কেউ একজন',
          kind: d.kind || 'audio',
        });
        startRing();
      } catch { /* ignore malformed event */ }
    });
    es.addEventListener('call-signal', async (e: any) => {
      try {
        const d = JSON.parse(e.data);
        const callId = d.call_id;
        let data = d.data;
        if (typeof data === 'string') { try { data = JSON.parse(data); } catch { /* keep string */ } }
        const c = callRef.current;
        if (d.type === 'offer') {
          pendingOffer.current[callId] = data;
          // Offer arrived after we accepted but before PC had a remote description.
          if (c.phase === 'calling' && c.callId === callId && pcRef.current && !pcRef.current.remoteDescription) {
            const pc = pcRef.current;
            await pc.setRemoteDescription(new RTCSessionDescription(data));
            for (const cand of pendingIce.current) await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            pendingIce.current = [];
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await signal(callId, 'answer', { sdp: answer.sdp, type: answer.type });
          }
        } else if (d.type === 'answer') {
          if (pcRef.current && !pcRef.current.remoteDescription) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data));
            for (const cand of pendingIce.current) await pcRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            pendingIce.current = [];
          }
        } else if (d.type === 'ice') {
          if (pcRef.current?.remoteDescription) await pcRef.current.addIceCandidate(new RTCIceCandidate(data)).catch(() => {});
          else pendingIce.current.push(data);
        } else if (d.type === 'reject') { toast('কল গ্রহণ করা হয়নি'); cleanup(); }
        else if (d.type === 'busy') { toast('তিনি এখন অন্য কলে আছেন (ব্যস্ত)'); cleanup(); }
        else if (d.type === 'end') { toast('কল শেষ হয়েছে'); cleanup(); }
      } catch { /* ignore malformed signal */ }
    });
    return () => { window.removeEventListener('js-start-call', onStart); es.close(); cleanup(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.id]);

  useEffect(() => {
    if (call.phase !== 'active') return;
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - call.since) / 1000)), 1000);
    return () => clearInterval(t);
  }, [call.phase]);

  if (call.phase === 'idle') return null;
  const mmss = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  return <div className="modalback" role="dialog" aria-label="কল">
    <div className="card modalbox callbox">
      {call.phase === 'incoming' ? <>
        <div style={{ fontSize: 44 }}>{call.kind === 'video' ? '🎥' : '📞'}</div>
        <h3>{call.fromName}</h3>
        <p className="muted">{call.kind === 'video' ? 'ভিডিও কল' : 'অডিও কল'} আসছে…</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn green" onClick={acceptCall}>✅ গ্রহণ করুন</button>
          <button className="btn" onClick={() => endCall('reject')}>❌ বাতিল</button>
        </div>
      </> : <>
        <h3>{call.kind === 'video' ? '🎥' : '📞'} {call.peerName}</h3>
        <p className="muted">{call.phase === 'active' ? 'কল চলছে · ' + mmss : 'সংযোগ হচ্ছে…'}</p>
        {call.kind === 'video' && <div className="callvideos">
          <video ref={remoteVideoRef} autoPlay playsInline className="callremote" />
          <video ref={localVideoRef} autoPlay muted playsInline className="calllocal" />
        </div>}
        {call.kind !== 'video' && <video ref={remoteVideoRef} autoPlay playsInline style={{ display: 'none' }} />}
        <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
          <button className="btn small grey" onClick={() => {
            const on = !muted; setMuted(on);
            localRef.current?.getAudioTracks().forEach((t) => { t.enabled = !on; });
          }}>{muted ? '🔇 মাইক বন্ধ আছে' : '🎤 মাইক বন্ধ করুন'}</button>
          {call.kind === 'video' && <button className="btn small grey" onClick={() => {
            const on = !camOff; setCamOff(on);
            localRef.current?.getVideoTracks().forEach((t) => { t.enabled = !on; });
          }}>{camOff ? '📷 ক্যামেরা বন্ধ আছে' : '📷 ক্যামেরা বন্ধ করুন'}</button>}
          <button className="btn" onClick={() => endCall('end')}>📵 কল শেষ করুন</button>
        </div>
      </>}
      <p className="muted" style={{ marginTop: 10 }}>কিছু নেটওয়ার্কে কল নাও চলতে পারে (TURN সার্ভার লাগবে)।</p>
    </div>
  </div>;
}

export function CallHistoryView() {
  const [calls, setCalls] = useState<any[] | null>(null);
  useEffect(() => {
    api('/calls/history').then((r) => setCalls(r.calls || [])).catch((e) => { errMsg(e); setCalls([]); });
  }, []);
  const statusLabel = (s: string) => ({
    completed: '✅ কথা হয়েছে', ended: '✅ শেষ', rejected: '❌ বাতিল', missed: '📵 ধরেননি',
    busy: '⏳ ব্যস্ত ছিল', ringing: '🔔 বাজছিল', active: '📞 চলছিল', failed: '⚠️ সংযোগ হয়নি',
  } as any)[s] || s;
  return <div><div className="card"><h2>📞 কলের ইতিহাস</h2>
    <p className="muted">কারো প্রোফাইল বা মেসেঞ্জার থেকে অডিও/ভিডিও কল করা যায়। কিছু নেটওয়ার্কে কল নাও চলতে পারে (TURN সার্ভার লাগবে)।</p></div>
    {calls === null && <Empty text="লোড হচ্ছে…" />}
    {calls?.length === 0 && <Empty text="এখনো কোনো কল হয়নি।" />}
    {(calls || []).map((c: any) => {
      const other = c.other || {};
      const otherId = other.id ?? c.other_id;
      return <div key={c.id} className="card row" style={{ flexWrap: 'wrap' }}>
        <Avatar user={typeof other === 'object' ? other : null} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{nameOf(other) || c.other_name || 'ব্যবহারকারী'}</b>
          <div className="muted">
            {c.direction === 'outgoing' || c.direction === 'out' ? '↗ আমি কল করেছি' : '↙ আমাকে কল করেছেন'}
            {' · '}{c.kind === 'video' ? '🎥 ভিডিও' : '📞 অডিও'} · {statusLabel(c.status)}
            {c.duration_sec ? ' · ' + Math.floor(c.duration_sec / 60) + ' মি ' + (c.duration_sec % 60) + ' সে' : ''}
          </div>
          <div className="muted">{dt(c.created_at)}</div>
        </div>
        {otherId && <CallStartButtons user={{ id: otherId, name: nameOf(other) || c.other_name || 'ব্যবহারকারী' }} />}
      </div>;
    })}
  </div>;
}

/* ---------------- Creator extras ---------------- */
export function CreatorPanel5() {
  const [insights, setInsights] = useState<any[] | null>(null);
  const [best, setBest] = useState<any>(null);
  const [rows, setRows] = useState<{ body: string; scheduled_at: string }[]>([{ body: '', scheduled_at: '' }]);
  useEffect(() => {
    api('/creator/post-insights').then((r) => setInsights(r.posts || [])).catch(() => setInsights([]));
    api('/creator/best-time').then(setBest).catch(() => setBest(null));
  }, []);
  const bulk = async () => {
    const items = rows.filter((r) => r.body.trim() && r.scheduled_at);
    if (!items.length) { toast('লেখা ও সময় দুটোই দিন'); return; }
    try {
      const r = await api('/creator/bulk-schedule', 'POST', { items });
      toast(r.note || items.length + 'টি পোস্ট সময় নির্ধারণ হয়েছে ✅');
      setRows([{ body: '', scheduled_at: '' }]);
    } catch (e) { errMsg(e); }
  };
  const crossPost = async (postId: number, target: 'page_id' | 'group_id') => {
    const v = prompt(target === 'page_id' ? 'কোন পেজে যাবে? পেজের আইডি দিন' : 'কোন গ্রুপে যাবে? গ্রুপের আইডি দিন');
    if (!v || !Number(v)) return;
    try {
      await api(`/posts/${postId}/cross-post`, 'POST', { [target]: Number(v) });
      toast('ক্রস-পোস্ট হয়েছে ✅');
    } catch (e) { errMsg(e); }
  };
  const maxHour = Math.max(1, ...(best?.hours || []).map((h: any) => h.count || 0));
  return <div>
    <div className="card"><h3>📊 পোস্টের ফলাফল (Insights)</h3>
      {insights === null && <p className="muted">লোড হচ্ছে…</p>}
      {insights?.length === 0 && <p className="muted">এখনো পোস্ট নেই — পোস্ট করলে ফলাফল এখানে আসবে।</p>}
      {!!insights?.length && <div className="tablewrap"><table>
        <thead><tr><th>পোস্ট</th><th>ধরন</th><th>👁 দেখা</th><th>❤️ রিঅ্যাকশন</th><th>💬 মন্তব্য</th><th>↗ শেয়ার</th><th>ক্রস-পোস্ট</th></tr></thead>
        <tbody>{insights.map((p: any) => <tr key={p.id}>
          <td>{p.headline || p.title || '(লেখা পোস্ট)'}</td><td>{p.type}</td>
          <td>{p.views ?? 0}</td><td>{p.reactions ?? 0}</td><td>{p.comments ?? 0}</td><td>{p.shares ?? 0}</td>
          <td><div className="row">
            <button className="btn small grey" onClick={() => crossPost(p.id, 'page_id')}>🚩 পেজে</button>
            <button className="btn small grey" onClick={() => crossPost(p.id, 'group_id')}>👨‍👩‍👧 গ্রুপে</button>
          </div></td>
        </tr>)}</tbody></table></div>}
    </div>
    <div className="card"><h3>⏰ পোস্টের সেরা সময়</h3>
      {!best && <p className="muted">তথ্য এখন পাওয়া যাচ্ছে না।</p>}
      {best && <>
        <p>{best.best_hour != null
          ? <>আপনার পোস্টে সবচেয়ে বেশি সাড়া পড়ে <b>{best.best_hour}:00</b> টার দিকে।</>
          : 'এখনো যথেষ্ট তথ্য নেই — আরও পোস্ট হলে সেরা সময় বোঝা যাবে।'}</p>
        <div className="hourbars" aria-label="ঘণ্টা অনুযায়ী সাড়া">
          {(best.hours || []).map((h: any) => (
            <div key={h.hour} className="hourbar" title={h.hour + ':00 — ' + (h.count || 0)}>
              <div className={'hourfill' + (h.hour === best.best_hour ? ' best' : '')}
                style={{ height: Math.max(3, Math.round(((h.count || 0) / maxHour) * 70)) + 'px' }} />
              <span>{h.hour}</span>
            </div>))}
        </div>
        <p className="muted">নিচের সংখ্যা ঘণ্টা (0 = রাত ১২টা, 12 = দুপুর)।</p>
      </>}
    </div>
    <div className="card"><h3>🗓 একসাথে অনেক পোস্টের সময় ঠিক করুন</h3>
      {rows.map((r, i) => <div key={i} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 8, marginBottom: 8 }}>
        <textarea placeholder={'পোস্ট ' + (i + 1) + ' লিখুন…'} value={r.body}
          onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))} />
        <input type="datetime-local" value={r.scheduled_at} aria-label="প্রকাশের সময়"
          onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, scheduled_at: e.target.value } : x)))} />
      </div>)}
      <div className="row">
        <button className="btn small grey" onClick={() => setRows([...rows, { body: '', scheduled_at: '' }])}>➕ আরেকটা যোগ করুন</button>
        <button className="btn" onClick={bulk}>সবগুলোর সময় ঠিক করুন</button>
      </div>
    </div>
  </div>;
}

/* ---------------- Business extras: customers + catalog CSV import ---------------- */
export function BusinessPanel5() {
  const [customers, setCustomers] = useState<any[] | null>(null);
  const [f, setF] = useState<any>({ id: null, name: '', phone: '', email: '', label: '', notes: '' });
  const [csv, setCsv] = useState('');
  const load = () => api('/business/customers')
    .then((r) => setCustomers(r.customers || r.items || []))
    .catch(() => setCustomers([]));
  useEffect(() => { load(); }, []);
  const save = async () => {
    try {
      if (f.id) await api('/business/customers/' + f.id, 'PUT', f);
      else await api('/business/customers', 'POST', f);
      toast('ক্রেতার তথ্য সেভ হয়েছে ✅');
      setF({ id: null, name: '', phone: '', email: '', label: '', notes: '' });
      load();
    } catch (e) { errMsg(e); }
  };
  const remove = async (id: number) => {
    if (!confirm('এই ক্রেতার তথ্য মুছে ফেলবেন?')) return;
    try { await api('/business/customers/' + id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); load(); }
    catch (e) { errMsg(e); }
  };
  const importCsv = async () => {
    if (!csv.trim()) { toast('আগে CSV লেখা দিন বা ফাইল বেছে নিন'); return; }
    try {
      const r = await api('/business/catalog/import', 'POST', { csv });
      toast(r.note || ((r.imported ?? r.count ?? '') + 'টি পণ্য যুক্ত হয়েছে ✅'));
      setCsv('');
    } catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card"><h3>👥 আমার ক্রেতারা (Customers)</h3>
      {customers === null && <p className="muted">লোড হচ্ছে…</p>}
      {customers?.length === 0 && <p className="muted">এখনো কোনো ক্রেতার তথ্য সেভ করা নেই।</p>}
      {(customers || []).map((c: any) => (
        <div key={c.id} className="row" style={{ padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{c.name}</b>{c.label ? <span className="pill" style={{ marginLeft: 6 }}>{c.label}</span> : null}
            <div className="muted">{c.phone || ''}{c.email ? ' · ' + c.email : ''}{c.notes ? ' · ' + c.notes : ''}</div>
          </div>
          {c.phone && <a className="btn small green" href={'tel:' + String(c.phone).replace(/[^+\d]/g, '')}>📞</a>}
          <button className="btn small grey" onClick={() => setF({ ...c })}>✏️ বদলান</button>
          <button className="btn small grey" onClick={() => remove(c.id)}>🗑</button>
        </div>))}
      <h4>{f.id ? 'ক্রেতার তথ্য বদলান' : 'নতুন ক্রেতা যোগ করুন'}</h4>
      <input placeholder="নাম *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <div className="grid2">
        <input placeholder="ফোন" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input placeholder="ইমেইল" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </div>
      <div className="grid2">
        <input placeholder="লেবেল (যেমন: নিয়মিত, পাইকারি)" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
        <input placeholder="নোট" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </div>
      <div className="row">
        <button className="btn" onClick={save}>{f.id ? 'বদল সেভ করুন' : 'ক্রেতা যোগ করুন'}</button>
        {f.id && <button className="btn grey" onClick={() => setF({ id: null, name: '', phone: '', email: '', label: '', notes: '' })}>বাতিল</button>}
      </div>
    </div>
    <div className="card"><h3>📥 পণ্যের তালিকা CSV দিয়ে যুক্ত করুন</h3>
      <p className="muted">প্রতি লাইনে একটা পণ্য: নাম,দাম,বিবরণ — যেমন: চাল ৫ কেজি,450,মিনিকেট চাল। প্রথম লাইনে শিরোনাম (title,price,description) থাকলেও চলবে।</p>
      <textarea placeholder={'title,price,description\nচাল ৫ কেজি,450,মিনিকেট'} value={csv}
        onChange={(e) => setCsv(e.target.value)} style={{ minHeight: 110 }} />
      <div className="row">
        <label className="btn grey">📄 CSV ফাইল বেছে নিন
          <input type="file" accept=".csv,text/csv,text/plain" style={{ display: 'none' }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) { setCsv(await file.text()); toast('ফাইল পড়া হয়েছে — এখন "যুক্ত করুন" চাপুন'); }
            }} /></label>
        <button className="btn" onClick={importCsv}>পণ্য যুক্ত করুন</button>
      </div>
    </div>
  </div>;
}

/* ---------------- Search extras: people filters + nearby ---------------- */
export function SearchPanel5({ go }: any) {
  const [f, setF] = useState({ q: '', city: '', workplace: '' });
  const [people, setPeople] = useState<any[] | null>(null);
  const [place, setPlace] = useState('');
  const [nearby, setNearby] = useState<any>(null);
  const searchPeople = async () => {
    try {
      const r = await api('/search/people?q=' + encodeURIComponent(f.q)
        + '&city=' + encodeURIComponent(f.city) + '&workplace=' + encodeURIComponent(f.workplace));
      setPeople(r.users || r.people || []);
    } catch (e) { errMsg(e); setPeople([]); }
  };
  const searchNearby = async () => {
    try { setNearby(await api('/search/nearby?place=' + encodeURIComponent(place))); }
    catch (e) { errMsg(e); setNearby({ people: [], groups: [], events: [] }); }
  };
  const personRow = (u: any) => (
    <div key={u.id} className="row" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
      <Avatar user={u} size={34} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <b style={{ cursor: 'pointer' }} onClick={() => go('profile', u.id)}>{u.name}</b>
        <div className="muted">{[u.city, u.workplace, u.location].filter(Boolean).join(' · ')}</div>
      </div>
    </div>
  );
  return <div>
    <div className="card"><h3>👥 মানুষ খুঁজুন (শহর / কর্মস্থল দিয়ে)</h3>
      <div className="row">
        <input style={{ flex: 2 }} placeholder="নাম" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <input style={{ flex: 1 }} placeholder="শহর" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
        <input style={{ flex: 1 }} placeholder="কর্মস্থল" value={f.workplace} onChange={(e) => setF({ ...f, workplace: e.target.value })} />
        <button className="btn small" onClick={searchPeople}>খুঁজুন</button>
      </div>
      {people?.length === 0 && <p className="muted">এই খোঁজে কেউ পাওয়া যায়নি।</p>}
      {(people || []).map(personRow)}
    </div>
    <div className="card"><h3>📍 কাছাকাছি খুঁজুন</h3>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="জায়গার নাম (যেমন: উখিয়া, টেকনাফ)" value={place}
          onChange={(e) => setPlace(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && searchNearby()} />
        <button className="btn small" onClick={searchNearby}>খুঁজুন</button>
      </div>
      {nearby && <>
        <h4>👥 মানুষ ({nearby.people?.length || 0})</h4>
        {(nearby.people || []).length === 0 && <p className="muted">এই জায়গার কেউ পাওয়া যায়নি।</p>}
        {(nearby.people || []).map(personRow)}
        <h4>👨‍👩‍👧 গ্রুপ ({nearby.groups?.length || 0})</h4>
        {(nearby.groups || []).length === 0 && <p className="muted">এই জায়গার কোনো গ্রুপ নেই।</p>}
        {(nearby.groups || []).map((g: any) => (
          <div key={g.id} style={{ padding: '5px 0' }}>
            <b style={{ cursor: 'pointer' }} onClick={() => go('groups', g.id)}>{g.name}</b>
            <span className="muted"> {g.description || ''}</span></div>))}
        <h4>📅 ইভেন্ট ({nearby.events?.length || 0})</h4>
        {(nearby.events || []).length === 0 && <p className="muted">এই জায়গায় কোনো ইভেন্ট নেই।</p>}
        {(nearby.events || []).map((ev: any) => (
          <div key={ev.id} style={{ padding: '5px 0' }}>
            <b>{ev.title}</b> <span className="muted">{ev.location || ''} {ev.starts_at ? '· ' + dt(ev.starts_at) : ''}</span></div>))}
      </>}
    </div>
  </div>;
}

/* ---------------- Share card (profile link + share text; no QR) ---------------- */
export function ShareCard({ userId }: { userId: number }) {
  const [card, setCard] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api('/share-card?user_id=' + userId).then(setCard).catch(() => setFailed(true));
  }, [userId]);
  if (failed) return null;
  if (!card) return <div className="card"><p className="muted">শেয়ার কার্ড লোড হচ্ছে…</p></div>;
  return <div className="card"><h3>🔗 প্রোফাইল শেয়ার করুন</h3>
    <div><b>{card.name}</b></div>
    <div className="muted" style={{ wordBreak: 'break-all' }}>{card.url}</div>
    {card.share_text && <p style={{ whiteSpace: 'pre-wrap' }}>{card.share_text}</p>}
    <div className="row">
      <button className="btn small" onClick={() => copyText(card.url || '', 'প্রোফাইলের লিংক কপি হয়েছে ✅')}>🔗 লিংক কপি করুন</button>
      <button className="btn small green" onClick={() => copyText(card.share_text || card.url || '', 'শেয়ারের লেখা কপি হয়েছে ✅')}>📋 শেয়ারের লেখা কপি</button>
    </div>
    <p className="muted">QR কোড এখনো যুক্ত হয়নি — লিংক কপি করে যেখানে খুশি পাঠান।</p>
  </div>;
}

/* ---------------- Admin extras: platform config, health, CSV export ---------------- */
export function AdminPanel5() {
  const [cfg, setCfg] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const load = () => {
    api('/admin/platform-config').then((r) => {
      const c = r.config || r;
      setCfg({ ...c, blocked_keywords_text: Array.isArray(c.blocked_keywords)
        ? c.blocked_keywords.join('\n') : (c.blocked_keywords || '') });
    }).catch((e) => { errMsg(e); setCfg({}); });
    api('/admin/health').then(setHealth).catch(() => setHealth(null));
  };
  useEffect(() => { load(); }, []);
  const save = async () => {
    try {
      const { blocked_keywords_text, ...rest } = cfg;
      await api('/admin/platform-config', 'PUT', {
        ...rest,
        blocked_keywords: String(blocked_keywords_text || '').split(/[\n,]/).map((x: string) => x.trim()).filter(Boolean),
      });
      toast('প্ল্যাটফর্ম সেটিংস সেভ হয়েছে ✅');
    } catch (e) { errMsg(e); }
  };
  const exportCsv = async (name: string) => {
    try {
      const res = await fetch('/api/admin/export/' + name + '.csv', {
        headers: { Authorization: 'Bearer ' + getToken() },
      });
      if (!res.ok) throw new Error('এই তালিকা এখন পাওয়া যাচ্ছে না');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name + '.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('CSV ডাউনলোড হয়েছে ✅');
    } catch (e) { errMsg(e); }
  };
  const fmtBytes = (n: number) => n > 1048576 ? (n / 1048576).toLocaleString('bn-BD', { maximumFractionDigits: 1 }) + ' MB'
    : n > 1024 ? (n / 1024).toLocaleString('bn-BD', { maximumFractionDigits: 1 }) + ' KB' : bnNum(n) + ' B';
  const fmtUptime = (s: number) => {
    s = Math.floor(s || 0);
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return (d ? bnNum(d) + ' দিন ' : '') + bnNum(h) + ' ঘণ্টা ' + bnNum(m) + ' মিনিট';
  };
  return <div>
    <div className="card"><h3>⚙️ প্ল্যাটফর্ম সেটিংস</h3>
      {!cfg && <p className="muted">লোড হচ্ছে…</p>}
      {cfg && <>
        <label>সাইটের নাম</label>
        <input value={cfg.site_name || ''} onChange={(e) => setCfg({ ...cfg, site_name: e.target.value })} />
        <label>স্লোগান (Tagline)</label>
        <input value={cfg.tagline || ''} onChange={(e) => setCfg({ ...cfg, tagline: e.target.value })} />
        <label className="row"><input type="checkbox" style={{ width: 'auto' }}
          checked={cfg.registration_open !== false && cfg.registration_open !== 0}
          onChange={(e) => setCfg({ ...cfg, registration_open: e.target.checked })} />
          নতুন অ্যাকাউন্ট খোলা চালু আছে</label>
        <label className="row"><input type="checkbox" style={{ width: 'auto' }}
          checked={!!cfg.maintenance_mode}
          onChange={(e) => setCfg({ ...cfg, maintenance_mode: e.target.checked })} />
          🔧 মেরামত চলছে (Maintenance mode) — সাধারণ ব্যবহারকারী নোটিশ দেখবে</label>
        <label>📣 ঘোষণা (সবার উপরে দেখাবে, খালি রাখলে দেখাবে না)</label>
        <textarea value={cfg.announcement || ''} onChange={(e) => setCfg({ ...cfg, announcement: e.target.value })} />
        <label>🚫 নিষিদ্ধ শব্দ (প্রতি লাইনে একটা)</label>
        <textarea value={cfg.blocked_keywords_text || ''}
          onChange={(e) => setCfg({ ...cfg, blocked_keywords_text: e.target.value })} />
        <button className="btn" onClick={save}>সেটিংস সেভ করুন</button>
      </>}
    </div>
    <div className="card"><h3>🩺 সার্ভারের অবস্থা (Health)</h3>
      {!health && <p className="muted">তথ্য এখন পাওয়া যাচ্ছে না।</p>}
      {health && <>
        <div className="statgrid">
          <div>🗄 ডেটাবেসের আকার: <b>{fmtBytes(health.db_size_bytes)}</b></div>
          <div>⏱ সার্ভার চলছে: <b>{fmtUptime(health.uptime_sec)}</b></div>
        </div>
        {!!health.tables?.length && <div className="tablewrap" style={{ marginTop: 8 }}><table>
          <thead><tr><th>টেবিল</th><th>রেকর্ড</th></tr></thead>
          <tbody>{health.tables.map((t: any) => (
            <tr key={t.name}><td>{t.name}</td><td>{bnNum(t.count)}</td></tr>))}</tbody>
        </table></div>}
      </>}
      <h4>📥 CSV ডাউনলোড</h4>
      <div className="row">
        <button className="btn small grey" onClick={() => exportCsv('users')}>👥 ব্যবহারকারীদের তালিকা (users.csv)</button>
        <button className="btn small grey" onClick={() => exportCsv('content')}>📰 কনটেন্টের তালিকা (content.csv)</button>
      </div>
    </div>
  </div>;
}
