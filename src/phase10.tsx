import React, { useEffect, useRef, useState } from 'react';
import { api, uploadFile } from './api';
import { Empty, toast, errMsg } from './components';

// Phase 10: বাংলা-হিজরি ক্যালেন্ডার, কার্ড ও স্ক্যানার, টুলস ও শিট, কাজ ও স্বাস্থ্য,
// হিসাব ও ব্যবসা, নিলাম ও অফার, খেলা ও বই, চাকরি ও অফলাইন।
// Backend contract অনুযায়ী; আকার অনিশ্চিত জায়গায় defensive parsing (arr/pick)।
// কোনো ভুয়া ডেটা নয় — খালি থাকলে সৎ খালি অবস্থা, আনুমানিক হলে তা লেখা আছে।

const bn = (n: any) => Number(n || 0).toLocaleString('bn-BD');
const taka = (n: any) => '৳' + Number(n || 0).toLocaleString('bn-BD', { maximumFractionDigits: 2 });
const dt = (s: any) => {
  if (!s) return '';
  const str = String(s);
  const d = new Date(str.length <= 10 ? str + 'T12:00:00' : str.endsWith('Z') || str.includes('+') ? str : str + 'Z');
  return isNaN(d.getTime()) ? str : d.toLocaleString('bn-BD');
};
const dOnly = (s: any) => {
  if (!s) return '';
  const d = new Date(String(s).slice(0, 10) + 'T12:00:00');
  return isNaN(d.getTime()) ? String(s) : d.toLocaleDateString('bn-BD');
};
const arr = (r: any, ...keys: string[]): any[] => {
  if (Array.isArray(r)) return r;
  for (const k of keys) if (Array.isArray(r?.[k])) return r[k];
  return [];
};
const pick = (x: any, ...keys: string[]) => {
  for (const k of keys) if (x?.[k] !== undefined && x?.[k] !== null && x?.[k] !== '') return x[k];
  return undefined;
};
const parseMaybe = (v: any, fb: any) => {
  if (v === undefined || v === null || v === '') return fb;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fb; }
};
const isStaff = (me: any) => !!me && me.role !== 'user';
const todayStr = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

function useLoad<T = any>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(!!path);
  const load = () => {
    if (!path) { setData(null); setLoading(false); return; }
    setLoading(true);
    api(path).then((r) => { setData(r); setErr(''); })
      .catch((e: any) => { setData(null); setErr(e?.message || 'লোড করা যায়নি'); })
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, deps);
  return { data, err, loading, load, setData };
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
  return <div className="tabs p10-tabs" role="tablist">{tabs.map(([k, label]) => (
    <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => set(k)}>{label}</button>))}</div>;
}
function Chips({ items, value, set }: { items: [string, string][]; value: string; set: (v: string) => void }) {
  return <div className="chips">{items.map(([k, label]) => (
    <button key={k} className={'chip' + (value === k ? ' active' : '')} onClick={() => set(k)}>{label}</button>))}</div>;
}
function Entries({ obj, labels }: { obj: any; labels?: Record<string, string> }) {
  if (!obj || typeof obj !== 'object') return null;
  const rows = Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object');
  if (!rows.length) return null;
  return <div className="p10-kv">{rows.map(([k, v]) => (
    <div key={k}><span className="muted">{labels?.[k] || k}: </span><b>{String(v)}</b></div>))}</div>;
}
async function act(fn: () => Promise<any>, msg: string, reload?: () => void) {
  try { const r = await fn(); if (msg) toast(msg); reload?.(); return r; }
  catch (e) { errMsg(e); return null; }
}
function Head({ icon, title, sub, tabs, tab, set }: any) {
  return <div className="card"><h2>{icon} {title}</h2><p className="muted">{sub}</p>
    {tabs && <Tabs tabs={tabs} tab={tab} set={set} />}</div>;
}

/* ---------------- canvas / download helpers ---------------- */
function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const canvasBlob = (cv: HTMLCanvasElement, type = 'image/png', q?: number) =>
  new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('ছবি তৈরি করা যায়নি'))), type, q));
async function downloadCanvas(cv: HTMLCanvasElement | null, name: string) {
  if (!cv) return;
  try { downloadBlob(await canvasBlob(cv), name); toast('ডাউনলোড হচ্ছে ⬇️'); } catch (e) { errMsg(e); }
}
function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = () => rej(new Error('ছবি পড়া যায়নি'));
    img.src = src;
  });
}
const fileDataUrl = (file: File) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result)); r.onerror = rej;
  r.readAsDataURL(file);
});
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale, dh = img.height * scale;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); ctx.restore();
}
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of String(text || '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
  }
  return out;
}
const GRADIENTS: [string, string, string][] = [
  ['সবুজ ঈদ', '#0a7d3b', '#063d1e'], ['লাল-সবুজ', '#c62828', '#0a7d3b'],
  ['সোনালি', '#f9a825', '#bf360c'], ['নীল আকাশ', '#1565c0', '#0d2a54'],
  ['বেগুনি', '#6a1b9a', '#311b92'], ['গোলাপি', '#ad1457', '#6a0f3c'],
  ['টিল', '#00838f', '#004d40'], ['রাতের কালো', '#37474f', '#10161a'],
];
function paintGradient(ctx: CanvasRenderingContext2D, w: number, h: number, g: [string, string, string]) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, g[1]); grad.addColorStop(1, g[2]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 26; i++) {
    const x = ((i * 197) % w), y = ((i * 311) % h), r = 14 + ((i * 37) % 60);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

/* ================= 🗓 বাংলা-হিজরি ক্যালেন্ডার ================= */
// স্থানীয় আনুমানিক বাংলা তারিখ (বাংলাদেশের সংশোধিত পঞ্জিকা অনুযায়ী কাছাকাছি)
const BN_MONTHS = ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'];
function banglaDateLocal(d: Date): string {
  // ১৪ এপ্রিল = ১ বৈশাখ ধরে হিসাব (সংশোধিত বাংলা পঞ্জিকা)
  const y = d.getFullYear();
  const startThis = new Date(y, 3, 14);
  const baseYear = d >= startThis ? y : y - 1;
  const start = new Date(baseYear, 3, 14);
  const bnYear = baseYear - 593;
  let days = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - start.getTime()) / 86400000);
  const leap = ((baseYear + 1) % 4 === 0 && (baseYear + 1) % 100 !== 0) || (baseYear + 1) % 400 === 0;
  const lengths = [31, 31, 31, 31, 31, 30, 30, 30, 30, 30, leap ? 30 : 29, 30];
  let m = 0;
  while (m < 11 && days >= lengths[m]) { days -= lengths[m]; m++; }
  return `${bn(days + 1)} ${BN_MONTHS[m]} ${bn(bnYear)} বঙ্গাব্দ`;
}
function hijriDateLocal(d: Date): string {
  try {
    return new Intl.DateTimeFormat('bn-BD-u-ca-islamic', { day: 'numeric', month: 'long', year: 'numeric' }).format(d) + ' হিজরি';
  } catch { return 'হিজরি তারিখ পাওয়া যায়নি'; }
}
const FIXED_DAYS: [number, number, string][] = [
  [1, 1, 'ইংরেজি নববর্ষ'], [2, 21, 'শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস'],
  [3, 17, 'জাতির পিতা বঙ্গবন্ধুর জন্মদিন'], [3, 26, 'স্বাধীনতা দিবস'],
  [4, 14, 'পহেলা বৈশাখ (বাংলা নববর্ষ)'], [5, 1, 'মে দিবস'],
  [8, 15, 'জাতীয় শোক দিবস'], [12, 16, 'বিজয় দিবস'], [12, 25, 'বড়দিন'],
];
export function Calendar10View({ me, go }: any) {
  const [date, setDate] = useState(todayStr());
  const conv = useLoad('/cal10/convert?date=' + date, [date]);
  const [ym, setYm] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1 }; });
  const month = useLoad(`/cal10/month?year=${ym.y}&month=${ym.m}`, [ym.y, ym.m]);
  const events = useLoad('/cal10/events', []);
  const sel = new Date(date + 'T12:00:00');
  const c: any = conv.data || {};
  const greg = pick(c, 'gregorian', 'gregorian_label', 'english') ||
    sel.toLocaleDateString('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const asLabel = (v: any) => (v && typeof v === 'object' ? (v.label || '') : v);
  const bangla = asLabel(pick(c, 'bangla', 'bangla_label', 'bengali')) ||
    (c.bangla_day ? `${bn(c.bangla_day)} ${c.bangla_month || ''} ${bn(c.bangla_year || '')}` : banglaDateLocal(sel));
  const hijri = asLabel(pick(c, 'hijri', 'hijri_label', 'islamic')) ||
    (c.hijri_day ? `${bn(c.hijri_day)} ${c.hijri_month || ''} ${bn(c.hijri_year || '')} হিজরি` : hijriDateLocal(sel));
  const daysInMonth = new Date(ym.y, ym.m, 0).getDate();
  const firstDow = new Date(ym.y, ym.m - 1, 1).getDay();
  const apiDays = arr(month.data, 'days', 'items', 'calendar');
  const dayLabel = (day: number) => {
    const row = apiDays.find((x: any) => Number(pick(x, 'day', 'date_day')) === day ||
      String(pick(x, 'date') || '').slice(8, 10) === String(day).padStart(2, '0'));
    if (row) { const v = pick(row, 'bangla_short', 'bangla_label', 'hijri_short', 'label'); return (v && typeof v === 'object' ? v.label : v) || ''; }
    const d = new Date(ym.y, ym.m - 1, day);
    return banglaDateLocal(d).split(' ').slice(0, 2).join(' ');
  };
  const shiftMonth = (n: number) => setYm((p) => {
    const d = new Date(p.y, p.m - 1 + n, 1);
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  });
  const evList = arr(events.data, 'events', 'items', 'days', 'countdowns');
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const localEvents = FIXED_DAYS.map(([m, d, name]) => {
    let target = new Date(now.getFullYear(), m - 1, d);
    if (target < now) target = new Date(now.getFullYear() + 1, m - 1, d);
    return { name, date: target, left: Math.round((target.getTime() - now.getTime()) / 86400000) };
  }).sort((a, b) => a.left - b.left);
  return <div>
    <Head icon="🗓" title="বাংলা-হিজরি ক্যালেন্ডার"
      sub="ইংরেজি, বাংলা ও হিজরি — তিন তারিখ একসাথে। বাংলা ও হিজরি তারিখ চাঁদ ও পঞ্জিকা অনুযায়ী ১ দিন এদিক-সেদিক হতে পারে (আনুমানিক)।" />
    <div className="card">
      <h3>📅 {date === todayStr() ? 'আজকের তারিখ' : 'বেছে নেওয়া তারিখ'}</h3>
      <div className="p10-statgrid">
        <div className="card p10-stat"><div className="muted">ইংরেজি</div><b>{greg}</b></div>
        <div className="card p10-stat"><div className="muted">বাংলা</div><b>{bangla}</b></div>
        <div className="card p10-stat"><div className="muted">হিজরি</div><b>{hijri}</b></div>
      </div>
      {conv.err && <p className="muted">সার্ভার থেকে তারিখ আসেনি — ফোনের হিসাবেই দেখানো হচ্ছে (আনুমানিক)।</p>}
      <label className="muted">🔄 অন্য তারিখ বদলে দেখুন</label>
      <div className="row">
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
        <button className="btn small grey" onClick={() => setDate(todayStr())}>আজ</button>
        <button className="btn small grey" onClick={() => { const d = new Date(sel); d.setDate(d.getDate() - 1); setDate(d.toISOString().slice(0, 10)); }}>⬅ আগের দিন</button>
        <button className="btn small grey" onClick={() => { const d = new Date(sel); d.setDate(d.getDate() + 1); setDate(d.toISOString().slice(0, 10)); }}>পরের দিন ➡</button>
      </div>
    </div>
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="btn small grey" onClick={() => shiftMonth(-1)}>⬅ আগের মাস</button>
        <b>{new Date(ym.y, ym.m - 1, 1).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' })}</b>
        <button className="btn small grey" onClick={() => shiftMonth(1)}>পরের মাস ➡</button>
      </div>
      <div className="p10-calgrid p10-calhead">
        {['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="p10-calgrid">
        {Array.from({ length: firstDow }).map((_, i) => <div key={'e' + i} />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const ds = `${ym.y}-${String(ym.m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          return <button key={day} className={'p10-calday' + (ds === todayStr() ? ' today' : '') + (ds === date ? ' sel' : '')}
            onClick={() => setDate(ds)}>
            <b>{bn(day)}</b><span>{dayLabel(day)}</span>
          </button>;
        })}
      </div>
      <p className="muted">প্রতিটি ঘরে ইংরেজি তারিখের নিচে বাংলা তারিখ (আনুমানিক)। দিনে চাপ দিলে উপরে তিন তারিখই দেখাবে।</p>
    </div>
    <div className="card">
      <h3>⏳ গুরুত্বপূর্ণ দিন ও কাউন্টডাউন</h3>
      {evList.length > 0 ? evList.map((e: any, i: number) => {
        const left = pick(e, 'days_left', 'days_remaining', 'in_days');
        return <div key={e.id || i} className="p10-row">
          <div style={{ flex: 1, minWidth: 0 }}><b>{pick(e, 'name', 'title') || 'দিন'}</b>
            <div className="muted">{dOnly(pick(e, 'date', 'event_date'))}{e.note ? ' · ' + e.note : ''}</div></div>
          {left !== undefined && <span className="pill">{Number(left) === 0 ? 'আজই 🎉' : bn(left) + ' দিন বাকি'}</span>}
        </div>;
      }) : localEvents.map((e) => (
        <div key={e.name} className="p10-row">
          <div style={{ flex: 1, minWidth: 0 }}><b>{e.name}</b>
            <div className="muted">{e.date.toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' })} · {banglaDateLocal(e.date)}</div></div>
          <span className="pill">{e.left === 0 ? 'আজই 🎉' : bn(e.left) + ' দিন বাকি'}</span>
        </div>))}
      <p className="muted">🌙 রমজান, ঈদ ও অন্যান্য ধর্মীয় দিন চাঁদ দেখার উপর নির্ভর করে — সেগুলোর তারিখ আনুমানিক, চাঁদ দেখা কমিটির ঘোষণাই চূড়ান্ত।</p>
    </div>
  </div>;
}

/* ================= 💌 কার্ড ও স্ক্যানার ================= */
const CARD_TEMPLATES: { k: string; label: string; title: string; msg: string; g: number }[] = [
  { k: 'eid', label: '🌙 ঈদ', title: 'ঈদ মোবারক', msg: 'আপনাকে ও আপনার পরিবারকে ঈদের আন্তরিক শুভেচ্ছা। সুখ, শান্তি আর সুস্থতায় ভরে উঠুক প্রতিটি দিন।', g: 0 },
  { k: 'birthday', label: '🎂 জন্মদিন', title: 'শুভ জন্মদিন', msg: 'জন্মদিনের অনেক অনেক শুভেচ্ছা! আগামী বছরটা হোক সাফল্য আর হাসিতে ভরা।', g: 5 },
  { k: 'boishakh', label: '🌼 পহেলা বৈশাখ', title: 'শুভ নববর্ষ', msg: 'নতুন বছর বয়ে আনুক সুখ, সমৃদ্ধি আর নতুন আশা। শুভ পহেলা বৈশাখ!', g: 1 },
  { k: 'ramadan', label: '🕌 রমজান', title: 'রমজান মোবারক', msg: 'পবিত্র রমজান মাসের শুভেচ্ছা। আল্লাহ আপনার রোজা ও ইবাদত কবুল করুন।', g: 6 },
  { k: 'thanks', label: '🙏 ধন্যবাদ', title: 'অসংখ্য ধন্যবাদ', msg: 'আপনার সাহায্য ও ভালোবাসার জন্য মন থেকে ধন্যবাদ।', g: 3 },
  { k: 'custom', label: '✍️ নিজের মতো', title: 'শুভেচ্ছা', msg: 'আপনার জন্য রইল আন্তরিক শুভেচ্ছা ও ভালোবাসা।', g: 4 },
];
function GreetingCardTab({ me, go }: any) {
  const [tpl, setTpl] = useState(CARD_TEMPLATES[0]);
  const [title, setTitle] = useState(tpl.title);
  const [msg, setMsg] = useState(tpl.msg);
  const [from, setFrom] = useState(me?.name || '');
  const [to, setTo] = useState('');
  const [grad, setGrad] = useState(0);
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const cvRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => { draw(); }, [title, msg, from, to, grad, photo]);
  const draw = async () => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = cv.getContext('2d')!;
    const W = cv.width, H = cv.height;
    paintGradient(ctx, W, H, GRADIENTS[grad]);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 6;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    let y = 190;
    if (photo) {
      try {
        const img = await loadImg(photo);
        ctx.save(); ctx.beginPath(); ctx.arc(W / 2, 240, 130, 0, Math.PI * 2); ctx.clip();
        drawCover(ctx, img, W / 2 - 130, 110, 260, 260); ctx.restore();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(W / 2, 240, 130, 0, Math.PI * 2); ctx.stroke();
        y = 470;
      } catch { /* ছবি না এলে ছবি ছাড়াই কার্ড */ }
    }
    ctx.font = '900 92px "Noto Sans Bengali", sans-serif';
    for (const line of wrapLines(ctx, title, W - 180)) { ctx.fillText(line, W / 2, y); y += 110; }
    y += 26;
    ctx.font = '400 44px "Noto Sans Bengali", sans-serif';
    for (const line of wrapLines(ctx, msg, W - 200).slice(0, 7)) { ctx.fillText(line, W / 2, y); y += 62; }
    ctx.font = '700 46px "Noto Sans Bengali", sans-serif';
    if (to) ctx.fillText('প্রিয় ' + to + ',', W / 2, H - 250);
    if (from) ctx.fillText('— ' + from, W / 2, H - 180);
    ctx.font = '400 34px "Noto Sans Bengali", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('জাগো সীমান্ত · সত্যের সন্ধানে, মানুষের পাশে', W / 2, H - 90);
  };
  const pickTpl = (t: typeof tpl) => { setTpl(t); setTitle(t.title); setMsg(t.msg); setGrad(t.g); };
  const saveRecord = async (imageUrl?: string) => {
    if (!me) return;
    await api('/cards10', 'POST', { template: tpl.k, title, message: msg, from_name: from, to_name: to, image_url: imageUrl || '' })
      .catch(() => { /* রেকর্ড সেভ না হলেও কার্ড ডাউনলোড/পোস্ট আটকাবে না */ });
  };
  const postToFeed = async () => {
    if (!me) { toast('ফিডে পোস্ট করতে আগে লগইন করুন'); go('auth'); return; }
    const cv = cvRef.current; if (!cv) return;
    setBusy(true);
    try {
      const blob = await canvasBlob(cv);
      const up = await uploadFile(new File([blob], 'jago-card.png', { type: 'image/png' }));
      await api('/posts', 'POST', {
        type: 'photo', body: `${title}\n${msg}${from ? '\n— ' + from : ''}`,
        media_url: up.url, media_kind: 'image', audience: 'public',
      });
      await saveRecord(up.url);
      toast('কার্ড ফিডে পোস্ট হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div className="card">
    <h3>💌 শুভেচ্ছা কার্ড বানান</h3>
    <Chips items={CARD_TEMPLATES.map((t) => [t.k, t.label] as [string, string])} value={tpl.k}
      set={(k) => pickTpl(CARD_TEMPLATES.find((t) => t.k === k) || CARD_TEMPLATES[0])} />
    <input placeholder="কার্ডের বড় শিরোনাম" value={title} onChange={(e) => setTitle(e.target.value)} />
    <textarea placeholder="শুভেচ্ছার বার্তা" value={msg} onChange={(e) => setMsg(e.target.value)} />
    <div className="p10-formgrid">
      <input placeholder="কার জন্য (নাম, ঐচ্ছিক)" value={to} onChange={(e) => setTo(e.target.value)} />
      <input placeholder="আপনার নাম" value={from} onChange={(e) => setFrom(e.target.value)} />
    </div>
    <div className="row">
      <label className="btn small grey" style={{ display: 'inline-block' }}>🖼 ছবি যোগ করুন (ঐচ্ছিক)
        <input type="file" accept="image/*" style={{ display: 'none' }}
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await fileDataUrl(f)); }} /></label>
      {photo && <button className="btn small grey" onClick={() => setPhoto('')}>ছবি বাদ দিন</button>}
    </div>
    <div className="row" style={{ marginTop: 6 }}><span className="muted">রং:</span>
      {GRADIENTS.map((g, i) => (
        <button key={g[0]} title={g[0]} aria-label={g[0]} onClick={() => setGrad(i)}
          className="p10-swatch" style={{ background: `linear-gradient(135deg,${g[1]},${g[2]})`, outline: grad === i ? '3px solid var(--accent)' : 'none' }} />))}
    </div>
    <canvas ref={cvRef} width={1080} height={1080} className="p10-canvas" />
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn" onClick={async () => { await downloadCanvas(cvRef.current, 'jago-simanto-card.png'); saveRecord(); }}>⬇️ PNG ডাউনলোড</button>
      <button className="btn green" disabled={busy} onClick={postToFeed}>{busy ? 'অপেক্ষা করুন…' : '📣 ফিডে পোস্ট করুন'}</button>
    </div>
    {!me && <p className="muted">ডাউনলোড লগইন ছাড়াই হবে। ফিডে পোস্ট করতে লগইন লাগবে।</p>}
  </div>;
}
function ScannerTab({ me, go }: any) {
  const [src, setSrc] = useState('');
  const [contrast, setContrast] = useState(130);
  const [bright, setBright] = useState(105);
  const [gray, setGray] = useState(true);
  const [code, setCode] = useState('');
  const [lookup, setLookup] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const hasDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  useEffect(() => { if (src) enhance(); }, [src, contrast, bright, gray]);
  const enhance = async () => {
    const cv = cvRef.current; if (!cv || !src) return;
    try {
      const img = await loadImg(src);
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      cv.width = Math.max(1, Math.round(img.width * scale));
      cv.height = Math.max(1, Math.round(img.height * scale));
      const ctx = cv.getContext('2d')!;
      ctx.filter = `contrast(${contrast}%) brightness(${bright}%)${gray ? ' grayscale(100%)' : ''}`;
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      ctx.filter = 'none';
    } catch (e) { errMsg(e); }
  };
  const downloadPdf = async () => {
    const cv = cvRef.current; if (!cv || !src) return;
    setBusy(true);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const doc = await PDFDocument.create();
      const jpg = await canvasBlob(cv, 'image/jpeg', 0.9);
      const embedded = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      const page = doc.addPage([595, 842]);
      const s = Math.min((595 - 72) / embedded.width, (842 - 72) / embedded.height);
      page.drawImage(embedded, {
        x: (595 - embedded.width * s) / 2, y: (842 - embedded.height * s) / 2,
        width: embedded.width * s, height: embedded.height * s,
      });
      downloadBlob(new Blob([await doc.save() as BlobPart], { type: 'application/pdf' }), 'jago-scan.pdf');
      toast('PDF ডাউনলোড হচ্ছে ⬇️');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const detect = async () => {
    if (!hasDetector) { toast('এই ব্রাউজারে অটো স্ক্যান নেই — কোডটি হাতে লিখুন'); return; }
    if (!src) { toast('আগে ছবি তুলুন বা বেছে নিন'); return; }
    setBusy(true);
    try {
      const img = await loadImg(src);
      const detector = new (window as any).BarcodeDetector();
      const found = await detector.detect(img);
      if (found?.length) { setCode(found[0].rawValue || ''); toast('কোড পাওয়া গেছে ✅'); }
      else toast('ছবিতে কোনো QR/বারকোড পাওয়া যায়নি');
    } catch { toast('অটো স্ক্যান কাজ করেনি — কোডটি হাতে লিখুন'); }
    setBusy(false);
  };
  const doLookup = async () => {
    if (!code.trim()) { toast('কোড লিখুন'); return; }
    setBusy(true); setLookup(null);
    try {
      const r = await api('/scan10/lookup?code=' + encodeURIComponent(code.trim()));
      setLookup(r);
      if (me) api('/scan10', 'POST', { code: code.trim(), kind: 'lookup' }).catch(() => {});
    } catch (e: any) {
      setLookup({ _error: e?.message || 'তথ্য পাওয়া যায়নি' });
    }
    setBusy(false);
  };
  const saveScan = async () => {
    if (!me) { toast('স্ক্যান সেভ করতে আগে লগইন করুন'); go('auth'); return; }
    await act(() => api('/scan10', 'POST', { code: code.trim(), kind: 'document' }), 'স্ক্যানের রেকর্ড সেভ হয়েছে ✅');
  };
  return <div>
    <div className="card">
      <h3>📷 ডকুমেন্ট স্ক্যানার</h3>
      <p className="muted">কাগজের ছবি তুলুন — লেখা স্পষ্ট করে ছবি বা PDF ডাউনলোড করুন।</p>
      <div className="row">
        <label className="btn" style={{ display: 'inline-block' }}>📷 ক্যামেরা দিয়ে তুলুন
          <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }}
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSrc(await fileDataUrl(f)); }} /></label>
        <label className="btn grey" style={{ display: 'inline-block' }}>🖼 ছবি বেছে নিন
          <input type="file" accept="image/*" style={{ display: 'none' }}
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setSrc(await fileDataUrl(f)); }} /></label>
      </div>
      {src && <>
        <canvas ref={cvRef} className="p10-canvas" />
        <label className="muted">স্পষ্টতা (contrast): {bn(contrast)}%</label>
        <input type="range" min={80} max={200} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
        <label className="muted">উজ্জ্বলতা: {bn(bright)}%</label>
        <input type="range" min={70} max={150} value={bright} onChange={(e) => setBright(Number(e.target.value))} />
        <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={gray}
          onChange={(e) => setGray(e.target.checked)} /> সাদা-কালো করুন (কাগজের জন্য ভালো)</label>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" onClick={() => downloadCanvas(cvRef.current, 'jago-scan.png')}>⬇️ ছবি ডাউনলোড</button>
          <button className="btn green" disabled={busy} onClick={downloadPdf}>⬇️ PDF ডাউনলোড</button>
          <button className="btn grey" onClick={saveScan}>💾 রেকর্ড সেভ</button>
        </div>
      </>}
    </div>
    <div className="card">
      <h3>🔳 QR / বারকোড</h3>
      {hasDetector
        ? <p className="muted">উপরে তোলা ছবি থেকে অটো কোড পড়া যাবে।</p>
        : <p className="muted">এই ব্রাউজারে অটো QR/বারকোড পড়ার সুবিধা নেই — কোডের নম্বরটি হাতে লিখে খুঁজুন। (Chrome-এর নতুন সংস্করণে অটো স্ক্যান থাকে।)</p>}
      <div className="row">
        <input placeholder="কোডের নম্বর লিখুন" value={code} onChange={(e) => setCode(e.target.value)} style={{ flex: 1, minWidth: 150 }} />
        {hasDetector && <button className="btn grey" disabled={busy} onClick={detect}>📷 ছবি থেকে পড়ুন</button>}
        <button className="btn" disabled={busy} onClick={doLookup}>🔍 খুঁজুন</button>
      </div>
      {lookup && (lookup._error
        ? <p className="muted">এই কোডের তথ্য পাওয়া যায়নি ({lookup._error})। কোডটি ঠিক আছে কিনা দেখুন।</p>
        : <div style={{ marginTop: 8 }}>
            <b>{pick(lookup, 'name', 'title', 'product_name') || 'তথ্য পাওয়া গেছে'}</b>
            <Entries obj={lookup.result || lookup.item || lookup} labels={{ name: 'নাম', price: 'দাম', brand: 'ব্র্যান্ড', code: 'কোড', description: 'বিবরণ' }} />
          </div>)}
    </div>
  </div>;
}
export function CardsScan10View({ me, go }: any) {
  const [tab, setTab] = useState('card');
  return <div>
    <Head icon="💌" title="কার্ড ও স্ক্যানার" sub="ঈদ-জন্মদিনের শুভেচ্ছা কার্ড বানান, কাগজ স্ক্যান করে PDF করুন, QR/বারকোড খুঁজুন।"
      tabs={[['card', '💌 শুভেচ্ছা কার্ড'], ['scan', '📷 স্ক্যানার']]} tab={tab} set={setTab} />
    {tab === 'card' && <GreetingCardTab me={me} go={go} />}
    {tab === 'scan' && <ScannerTab me={me} go={go} />}
  </div>;
}

/* ================= 🧮 টুলস ও শিট ================= */
function safeCalc(expr: string): number | null {
  const clean = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!/^[0-9+\-*/(). %]+$/.test(clean) || !clean.trim()) return null;
  try {
    const v = Function('"use strict"; return (' + clean.replace(/%/g, '/100') + ')')();
    return typeof v === 'number' && isFinite(v) ? v : null;
  } catch { return null; }
}
const CONVERTERS: Record<string, { label: string; units: [string, string, number][] }> = {
  land: { label: '🏞 জমি', units: [['শতাংশ', 'shotangsho', 435.6], ['কাঠা', 'katha', 720], ['বিঘা', 'bigha', 14400], ['একর', 'acre', 43560], ['বর্গফুট', 'sqft', 1], ['হেক্টর', 'hectare', 107639]] },
  length: { label: '📏 দৈর্ঘ্য', units: [['মিটার', 'm', 1], ['কিলোমিটার', 'km', 1000], ['সেন্টিমিটার', 'cm', 0.01], ['ফুট', 'ft', 0.3048], ['ইঞ্চি', 'inch', 0.0254], ['গজ', 'yard', 0.9144], ['মাইল', 'mile', 1609.34]] },
  weight: { label: '⚖️ ওজন', units: [['কেজি', 'kg', 1], ['গ্রাম', 'g', 0.001], ['মণ', 'mon', 37.3242], ['সের', 'seer', 0.9331], ['পাউন্ড', 'lb', 0.4536], ['টন', 'ton', 1000]] },
};
function CalcToolsTab() {
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('');
  const press = (k: string) => {
    if (k === 'C') { setExpr(''); setResult(''); }
    else if (k === '⌫') setExpr(expr.slice(0, -1));
    else if (k === '=') {
      const v = safeCalc(expr);
      setResult(v === null ? 'হিসাব মিলল না — আবার দেখুন' : '= ' + v.toLocaleString('bn-BD', { maximumFractionDigits: 6 }));
    } else setExpr(expr + k);
  };
  const [dob, setDob] = useState('');
  const [ageOut, setAgeOut] = useState('');
  const calcAge = () => {
    if (!dob) { toast('জন্মতারিখ দিন'); return; }
    const b = new Date(dob + 'T12:00:00'), now = new Date();
    if (b > now) { setAgeOut('জন্মতারিখ ভবিষ্যতের হতে পারে না'); return; }
    let y = now.getFullYear() - b.getFullYear();
    let m = now.getMonth() - b.getMonth();
    let d = now.getDate() - b.getDate();
    if (d < 0) { m--; d += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
    if (m < 0) { y--; m += 12; }
    const totalDays = Math.floor((now.getTime() - b.getTime()) / 86400000);
    setAgeOut(`বয়স: ${bn(y)} বছর ${bn(m)} মাস ${bn(d)} দিন (মোট ${bn(totalDays)} দিন)`);
  };
  const [bmiF, setBmiF] = useState({ w: '', hFt: '', hIn: '' });
  const [bmiOut, setBmiOut] = useState('');
  const calcBmi = () => {
    const w = Number(bmiF.w), h = (Number(bmiF.hFt) * 12 + Number(bmiF.hIn)) * 0.0254;
    if (!w || !h) { toast('ওজন ও উচ্চতা দিন'); return; }
    const bmi = w / (h * h);
    const label = bmi < 18.5 ? 'ওজন কম' : bmi < 25 ? 'স্বাভাবিক ✅' : bmi < 30 ? 'ওজন বেশি' : 'স্থূলতা — ডাক্তারের পরামর্শ নিন';
    setBmiOut(`BMI: ${bmi.toLocaleString('bn-BD', { maximumFractionDigits: 1 })} — ${label} (সাধারণ ধারণা মাত্র, চিকিৎসা নয়)`);
  };
  const [conv, setConv] = useState({ cat: 'land', value: '', from: 'শতাংশ', to: 'কাঠা' });
  const [convOut, setConvOut] = useState('');
  const doConvert = async () => {
    const v = Number(conv.value);
    if (!v && v !== 0) { toast('সংখ্যা দিন'); return; }
    const units = CONVERTERS[conv.cat].units;
    const f = units.find((u) => u[0] === conv.from), t = units.find((u) => u[0] === conv.to);
    if (!f || !t) return;
    const local = (v * f[2]) / t[2];
    setConvOut(`${bn(v)} ${conv.from} = ${local.toLocaleString('bn-BD', { maximumFractionDigits: 6 })} ${conv.to}`);
    try {
      const r = await api('/tools10/convert', 'POST', { category: conv.cat, value: v, from: f[1], to: t[1] });
      const sv = pick(r, 'result', 'value', 'converted');
      if (sv !== undefined && Math.abs(Number(sv) - local) > 0.0001)
        setConvOut(`${bn(v)} ${conv.from} = ${Number(sv).toLocaleString('bn-BD', { maximumFractionDigits: 6 })} ${conv.to} (সার্ভারের হিসাব)`);
    } catch { /* সার্ভার না পেলে ফোনের হিসাবই থাকবে */ }
  };
  const [pct, setPct] = useState({ a: '', b: '', mode: 'of' });
  const [pctOut, setPctOut] = useState('');
  const calcPct = () => {
    const a = Number(pct.a), b = Number(pct.b);
    if (pct.mode === 'of') setPctOut(`${bn(b)}-এর ${bn(a)}% = ${((a / 100) * b).toLocaleString('bn-BD', { maximumFractionDigits: 4 })}`);
    else if (pct.mode === 'what') setPctOut(b === 0 ? 'শূন্য দিয়ে ভাগ হয় না' : `${bn(a)} হলো ${bn(b)}-এর ${((a / b) * 100).toLocaleString('bn-BD', { maximumFractionDigits: 2 })}%`);
    else setPctOut(`${bn(a)} থেকে ${bn(b)}: ${b >= a ? 'বেড়েছে' : 'কমেছে'} ${a === 0 ? '—' : Math.abs(((b - a) / a) * 100).toLocaleString('bn-BD', { maximumFractionDigits: 2 }) + '%'}`);
  };
  const [dd, setDd] = useState({ from: todayStr(), to: todayStr() });
  const [ddOut, setDdOut] = useState('');
  const calcDiff = () => {
    const a = new Date(dd.from + 'T12:00:00'), b = new Date(dd.to + 'T12:00:00');
    const days = Math.round((b.getTime() - a.getTime()) / 86400000);
    setDdOut(days === 0 ? 'একই দিন' : `${bn(Math.abs(days))} দিন ${days > 0 ? 'পরে' : 'আগে'} (প্রায় ${bn(Math.floor(Math.abs(days) / 30))} মাস ${bn(Math.abs(days) % 30)} দিন)`);
  };
  return <div>
    <div className="card">
      <h3>🧮 ক্যালকুলেটর</h3>
      <input value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="যেমন: 250+350×2" inputMode="decimal" />
      {result && <div className="p10-bigresult">{result}</div>}
      <div className="p10-calcgrid">
        {['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '-', '0', '.', '%', '+', '(', ')', '⌫', 'C'].map((k) => (
          <button key={k} className="btn grey" onClick={() => press(k)}>{k}</button>))}
        <button className="btn" style={{ gridColumn: 'span 4' }} onClick={() => press('=')}>= হিসাব করুন</button>
      </div>
    </div>
    <div className="card">
      <h3>🎂 বয়স হিসাব</h3>
      <div className="row"><input type="date" value={dob} onChange={(e) => setDob(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
        <button className="btn" onClick={calcAge}>বয়স দেখুন</button></div>
      {ageOut && <p><b>{ageOut}</b></p>}
      <h3 style={{ marginTop: 16 }}>⚖️ BMI (শরীরের ওজন সূচক)</h3>
      <div className="p10-formgrid">
        <input type="number" placeholder="ওজন (কেজি)" value={bmiF.w} onChange={(e) => setBmiF({ ...bmiF, w: e.target.value })} />
        <div className="row">
          <input type="number" placeholder="ফুট" value={bmiF.hFt} onChange={(e) => setBmiF({ ...bmiF, hFt: e.target.value })} style={{ flex: 1 }} />
          <input type="number" placeholder="ইঞ্চি" value={bmiF.hIn} onChange={(e) => setBmiF({ ...bmiF, hIn: e.target.value })} style={{ flex: 1 }} />
        </div>
      </div>
      <button className="btn" onClick={calcBmi}>BMI দেখুন</button>
      {bmiOut && <p><b>{bmiOut}</b></p>}
    </div>
    <div className="card">
      <h3>🔄 একক বদল (জমি/দৈর্ঘ্য/ওজন)</h3>
      <Chips items={Object.entries(CONVERTERS).map(([k, v]) => [k, v.label] as [string, string])} value={conv.cat}
        set={(cat) => setConv({ cat, value: conv.value, from: CONVERTERS[cat].units[0][0], to: CONVERTERS[cat].units[1][0] })} />
      <div className="p10-formgrid">
        <input type="number" placeholder="সংখ্যা" value={conv.value} onChange={(e) => setConv({ ...conv, value: e.target.value })} />
        <div className="row">
          <select value={conv.from} onChange={(e) => setConv({ ...conv, from: e.target.value })} style={{ flex: 1 }}>
            {CONVERTERS[conv.cat].units.map((u) => <option key={u[0]}>{u[0]}</option>)}</select>
          <span>➡</span>
          <select value={conv.to} onChange={(e) => setConv({ ...conv, to: e.target.value })} style={{ flex: 1 }}>
            {CONVERTERS[conv.cat].units.map((u) => <option key={u[0]}>{u[0]}</option>)}</select>
        </div>
      </div>
      <button className="btn" onClick={doConvert}>বদলে দেখুন</button>
      {convOut && <p><b>{convOut}</b></p>}
      <p className="muted">জমির হিসাব: ১ শতাংশ = ৪৩৫.৬ বর্গফুট, ১ কাঠা = ৭২০ বর্গফুট, ১ বিঘা = ২০ কাঠা। এলাকাভেদে মাপে পার্থক্য থাকতে পারে।</p>
    </div>
    <div className="card">
      <h3>% শতকরা হিসাব</h3>
      <Chips items={[['of', 'কত শতাংশ কত'], ['what', 'কত শতাংশ'], ['change', 'বাড়া-কমা %']]} value={pct.mode}
        set={(mode) => setPct({ ...pct, mode })} />
      <div className="p10-formgrid">
        <input type="number" placeholder={pct.mode === 'of' ? 'শতাংশ (যেমন 15)' : 'প্রথম সংখ্যা'} value={pct.a} onChange={(e) => setPct({ ...pct, a: e.target.value })} />
        <input type="number" placeholder={pct.mode === 'of' ? 'মোট সংখ্যা' : 'দ্বিতীয় সংখ্যা'} value={pct.b} onChange={(e) => setPct({ ...pct, b: e.target.value })} />
      </div>
      <button className="btn" onClick={calcPct}>হিসাব করুন</button>
      {pctOut && <p><b>{pctOut}</b></p>}
      <h3 style={{ marginTop: 16 }}>📅 তারিখের ব্যবধান</h3>
      <div className="p10-formgrid">
        <input type="date" value={dd.from} onChange={(e) => setDd({ ...dd, from: e.target.value })} />
        <input type="date" value={dd.to} onChange={(e) => setDd({ ...dd, to: e.target.value })} />
      </div>
      <button className="btn" onClick={calcDiff}>ব্যবধান দেখুন</button>
      {ddOut && <p><b>{ddOut}</b></p>}
    </div>
  </div>;
}
/* ---- স্প্রেডশিট ---- */
const SHEET_COLS = 8, SHEET_ROWS = 12;
const colName = (c: number) => String.fromCharCode(65 + c);
function cellValue(cells: Record<string, string>, ref: string, depth = 0): number {
  const raw = cells[ref] || '';
  if (depth > 8) return 0;
  if (raw.startsWith('=')) return evalFormula(cells, raw.slice(1), depth + 1) ?? 0;
  const n = Number(raw);
  return isNaN(n) ? 0 : n;
}
function evalFormula(cells: Record<string, string>, f: string, depth = 0): number | null {
  let expr = f.trim().toUpperCase();
  expr = expr.replace(/(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\(([A-H](?:1[0-2]|[1-9])):([A-H](?:1[0-2]|[1-9]))\)/g,
    (_m, fn, a, b) => {
      const c1 = a.charCodeAt(0) - 65, r1 = Number(a.slice(1)), c2 = b.charCodeAt(0) - 65, r2 = Number(b.slice(1));
      const vals: number[] = [];
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++)
        for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++)
          vals.push(cellValue(cells, colName(c) + r, depth));
      const v = fn === 'SUM' ? vals.reduce((s, x) => s + x, 0)
        : fn === 'COUNT' ? vals.length
        : fn === 'MIN' ? Math.min(...vals) : fn === 'MAX' ? Math.max(...vals)
        : vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : 0;
      return '(' + v + ')';
    });
  expr = expr.replace(/([A-H](?:1[0-2]|[1-9]))/g, (_m, ref) => '(' + cellValue(cells, ref, depth) + ')');
  return safeCalc(expr);
}
function SheetTab({ me, go }: any) {
  const [cells, setCells] = useState<Record<string, string>>({});
  const [sel, setSel] = useState('A1');
  const [title, setTitle] = useState('আমার হিসাবের শিট');
  const [sheetId, setSheetId] = useState<number | null>(null);
  const [shareCode, setShareCode] = useState('');
  const [openCode, setOpenCode] = useState('');
  const mine = useLoad(me ? '/sheets10' : null, [me?.id]);
  const display = (ref: string) => {
    const raw = cells[ref] || '';
    if (!raw.startsWith('=')) return raw;
    const v = evalFormula(cells, raw.slice(1));
    return v === null ? '⚠️ ভুল সূত্র' : v.toLocaleString('bn-BD', { maximumFractionDigits: 4 });
  };
  const save = async () => {
    if (!me) { toast('শিট সেভ করতে আগে লগইন করুন'); go('auth'); return; }
    const payload = { title, cells, data: cells };
    const r = sheetId
      ? await act(() => api('/sheets10/' + sheetId, 'PATCH', payload), 'শিট সেভ হয়েছে ✅', mine.load)
      : await act(() => api('/sheets10', 'POST', payload), 'শিট সেভ হয়েছে ✅', mine.load);
    const s = r?.sheet || r;
    if (s?.id) setSheetId(s.id);
    const code = pick(s || {}, 'share_code', 'code');
    if (code) setShareCode(String(code));
  };
  const openSheet = (s: any) => {
    setSheetId(s.id); setTitle(s.title || 'শিট');
    setCells(parseMaybe(pick(s, 'cells', 'data'), {}) || {});
    setShareCode(String(pick(s, 'share_code', 'code') || ''));
    toast('শিট খোলা হয়েছে 📊');
  };
  const openByCode = async () => {
    if (!openCode.trim()) { toast('শেয়ার কোড লিখুন'); return; }
    const code = encodeURIComponent(openCode.trim());
    let r = await act(() => api('/sheets10/shared/' + code), '');
    if (!r) r = await act(() => api('/sheets10/code/' + code), '');
    const s = r?.sheet || r;
    if (s && (s.cells || s.data || s.title)) openSheet(s);
    else if (r) toast('এই কোডে শিট পাওয়া যায়নি');
  };
  const exportCsv = () => {
    const rows: string[] = [];
    for (let r = 1; r <= SHEET_ROWS; r++) {
      const line: string[] = [];
      for (let c = 0; c < SHEET_COLS; c++) {
        const ref = colName(c) + r;
        const raw = cells[ref] || '';
        line.push('"' + String(raw.startsWith('=') ? (evalFormula(cells, raw.slice(1)) ?? '') : raw).replace(/"/g, '""') + '"');
      }
      rows.push(line.join(','));
    }
    downloadBlob(new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }), 'jago-sheet.csv');
    toast('CSV ডাউনলোড হচ্ছে ⬇️');
  };
  return <div>
    <div className="card">
      <h3>📊 স্প্রেডশিট</h3>
      <p className="muted">ঘরে চাপ দিয়ে লিখুন। সূত্র: <b>=SUM(A1:A3)</b>, <b>=AVG(A1:A3)</b>, <b>=A1+B2</b>, <b>=MIN/MAX/COUNT</b>।</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="শিটের নাম" />
      <div className="row">
        <span className="pill">{sel}</span>
        <input value={cells[sel] || ''} placeholder="এই ঘরে লিখুন (সংখ্যা, লেখা বা =সূত্র)"
          onChange={(e) => setCells({ ...cells, [sel]: e.target.value })} style={{ flex: 1, minWidth: 150 }} />
      </div>
      <div className="p10-sheetwrap">
        <table className="p10-sheet">
          <thead><tr><th></th>{Array.from({ length: SHEET_COLS }).map((_, c) => <th key={c}>{colName(c)}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: SHEET_ROWS }).map((_, r) => (
              <tr key={r}><th>{bn(r + 1)}</th>
                {Array.from({ length: SHEET_COLS }).map((_, c) => {
                  const ref = colName(c) + (r + 1);
                  return <td key={c} className={sel === ref ? 'sel' : ''} onClick={() => setSel(ref)}>{display(ref)}</td>;
                })}
              </tr>))}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn" onClick={save}>💾 সেভ করুন</button>
        <button className="btn grey" onClick={exportCsv}>⬇️ CSV ডাউনলোড</button>
        <button className="btn grey" onClick={() => { setCells({}); setSheetId(null); setShareCode(''); }}>🆕 নতুন শিট</button>
      </div>
      {shareCode && <p>🔗 শেয়ার কোড: <b>{shareCode}</b>{' '}
        <button className="btn small grey" onClick={() => { navigator.clipboard?.writeText(shareCode); toast('কোড কপি হয়েছে ✅'); }}>কপি</button>
        <span className="muted"> — এই কোড দিলে অন্যরা শিটটি খুলতে পারবে।</span></p>}
      <div className="row">
        <input placeholder="শেয়ার কোড দিয়ে শিট খুলুন" value={openCode} onChange={(e) => setOpenCode(e.target.value)} style={{ flex: 1, minWidth: 150 }} />
        <button className="btn small" onClick={openByCode}>খুলুন</button>
      </div>
    </div>
    {me && <div className="card">
      <h3>📁 আমার সেভ করা শিট</h3>
      {mine.loading && !mine.data ? <p className="muted">লোড হচ্ছে…</p>
        : mine.err ? <LoadErr err={mine.err} retry={mine.load} />
        : arr(mine.data, 'sheets', 'items').length === 0 ? <p className="muted">এখনো কোনো শিট সেভ করা নেই।</p>
        : arr(mine.data, 'sheets', 'items').map((s: any) => (
          <div key={s.id} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{s.title || 'শিট'}</b>
              <div className="muted">{dt(pick(s, 'updated_at', 'created_at'))}{pick(s, 'share_code', 'code') ? ' · কোড: ' + pick(s, 'share_code', 'code') : ''}</div></div>
            <button className="btn small" onClick={() => openSheet(s)}>খুলুন</button>
            <button className="btn small grey" onClick={() => confirm('শিটটি মুছে ফেলবেন?') &&
              act(() => api('/sheets10/' + s.id, 'DELETE'), 'মুছে ফেলা হয়েছে', mine.load)}>🗑</button>
          </div>))}
    </div>}
  </div>;
}
/* ---- ফর্ম ---- */
type FormField = { label: string; type: string; options: string; required: boolean };
function FormsTab({ me, go }: any) {
  const [title, setTitle] = useState('');
  const [fields, setFields] = useState<FormField[]>([{ label: 'আপনার নাম', type: 'text', options: '', required: true }]);
  const [created, setCreated] = useState<any>(null);
  const [fillCode, setFillCode] = useState('');
  const [fillForm, setFillForm] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const mine = useLoad(me ? '/forms10' : null, [me?.id]);
  const [respFor, setRespFor] = useState<any>(null);
  const create = async () => {
    if (!me) { toast('ফর্ম বানাতে আগে লগইন করুন'); go('auth'); return; }
    if (!title.trim()) { toast('ফর্মের নাম দিন'); return; }
    const clean = fields.filter((f) => f.label.trim()).map((f) => ({
      label: f.label, type: f.type, required: f.required,
      options: f.type === 'choice' ? f.options.split(',').map((x) => x.trim()).filter(Boolean) : undefined,
    }));
    if (!clean.length) { toast('অন্তত একটা প্রশ্ন দিন'); return; }
    const r = await act(() => api('/forms10', 'POST', { title, fields: clean }), 'ফর্ম তৈরি হয়েছে ✅', mine.load);
    if (r) setCreated(r.form || r);
  };
  const loadByCode = async () => {
    if (!fillCode.trim()) { toast('ফর্মের কোড লিখুন'); return; }
    const code = encodeURIComponent(fillCode.trim());
    let r = await act(() => api('/forms10/code/' + code), '');
    if (!r) r = await act(() => api('/forms10/shared/' + code), '');
    const f = r?.form || r;
    if (f && (f.fields || f.title)) { setFillForm(f); setAnswers({}); }
    else if (r) toast('এই কোডে ফর্ম পাওয়া যায়নি');
  };
  const submitFill = async () => {
    const flds = parseMaybe(fillForm.fields, []) as any[];
    for (const f of flds) if (f.required && !answers[f.label]?.trim()) { toast('“' + f.label + '” পূরণ করুন'); return; }
    const code = pick(fillForm, 'code', 'share_code');
    let r = await act(() => api(`/forms10/${fillForm.id}/responses`, 'POST', { answers }), '');
    if (!r && code) r = await act(() => api('/forms10/code/' + encodeURIComponent(String(code)) + '/responses', 'POST', { answers }), '');
    if (r) { toast('উত্তর পাঠানো হয়েছে ✅ ধন্যবাদ!'); setFillForm(null); }
  };
  const showResponses = async (f: any) => {
    const r = await act(() => api(`/forms10/${f.id}/responses`), '');
    if (r) setRespFor({ form: f, list: arr(r, 'responses', 'items') });
  };
  const codeOf = (f: any) => pick(f || {}, 'code', 'share_code', 'public_code');
  return <div>
    <div className="card">
      <h3>📝 ফর্ম বানান</h3>
      <input placeholder="ফর্মের নাম (যেমন: ভর্তির আবেদন)" value={title} onChange={(e) => setTitle(e.target.value)} />
      {fields.map((f, i) => (
        <div key={i} className="p10-item">
          <div className="row">
            <input placeholder={'প্রশ্ন ' + bn(i + 1)} value={f.label} style={{ flex: 1, minWidth: 140 }}
              onChange={(e) => setFields(fields.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
            <select value={f.type} style={{ width: 130 }}
              onChange={(e) => setFields(fields.map((x, j) => j === i ? { ...x, type: e.target.value } : x))}>
              <option value="text">ছোট লেখা</option><option value="textarea">বড় লেখা</option>
              <option value="number">সংখ্যা</option><option value="phone">মোবাইল নম্বর</option>
              <option value="choice">বেছে নেওয়া</option><option value="date">তারিখ</option>
            </select>
            <button className="btn small grey" onClick={() => setFields(fields.filter((_, j) => j !== i))}>🗑</button>
          </div>
          {f.type === 'choice' && <input placeholder="অপশনগুলো কমা দিয়ে (যেমন: হ্যাঁ, না)" value={f.options}
            onChange={(e) => setFields(fields.map((x, j) => j === i ? { ...x, options: e.target.value } : x))} />}
          <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={f.required}
            onChange={(e) => setFields(fields.map((x, j) => j === i ? { ...x, required: e.target.checked } : x))} /> অবশ্যই পূরণ করতে হবে</label>
        </div>))}
      <div className="row">
        <button className="btn small grey" onClick={() => setFields([...fields, { label: '', type: 'text', options: '', required: false }])}>➕ প্রশ্ন যোগ করুন</button>
        <button className="btn" onClick={create}>ফর্ম তৈরি করুন</button>
      </div>
      {created && <p>🔗 ফর্মের কোড: <b>{codeOf(created) || '—'}</b>{' '}
        {codeOf(created) && <button className="btn small grey" onClick={() => { navigator.clipboard?.writeText(String(codeOf(created))); toast('কোড কপি হয়েছে ✅'); }}>কপি</button>}
        <span className="muted"> — এই কোড সবাইকে দিন, তারা নিচের ঘরে কোড দিয়ে ফর্ম পূরণ করবে।</span></p>}
    </div>
    <div className="card">
      <h3>✍️ কোড দিয়ে ফর্ম পূরণ করুন</h3>
      <div className="row">
        <input placeholder="ফর্মের কোড" value={fillCode} onChange={(e) => setFillCode(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
        <button className="btn" onClick={loadByCode}>ফর্ম খুলুন</button>
      </div>
      {fillForm && <div style={{ marginTop: 10 }}>
        <h3>{fillForm.title}</h3>
        {(parseMaybe(fillForm.fields, []) as any[]).map((f: any, i: number) => (
          <div key={i}>
            <label className="muted">{f.label}{f.required ? ' *' : ''}</label>
            {f.type === 'textarea'
              ? <textarea value={answers[f.label] || ''} onChange={(e) => setAnswers({ ...answers, [f.label]: e.target.value })} />
              : f.type === 'choice'
                ? <select value={answers[f.label] || ''} onChange={(e) => setAnswers({ ...answers, [f.label]: e.target.value })}>
                    <option value="">বেছে নিন</option>
                    {(parseMaybe(f.options, []) as string[]).map((o) => <option key={o}>{o}</option>)}
                  </select>
                : <input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'phone' ? 'tel' : 'text'}
                    value={answers[f.label] || ''} onChange={(e) => setAnswers({ ...answers, [f.label]: e.target.value })} />}
          </div>))}
        <button className="btn green" onClick={submitFill}>উত্তর পাঠান</button>
      </div>}
    </div>
    {me && <div className="card">
      <h3>📁 আমার ফর্ম ও উত্তর</h3>
      {mine.loading && !mine.data ? <p className="muted">লোড হচ্ছে…</p>
        : mine.err ? <LoadErr err={mine.err} retry={mine.load} />
        : arr(mine.data, 'forms', 'items').length === 0 ? <p className="muted">এখনো কোনো ফর্ম বানাননি।</p>
        : arr(mine.data, 'forms', 'items').map((f: any) => (
          <div key={f.id} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{f.title}</b>
              <div className="muted">কোড: {codeOf(f) || '—'} · উত্তর: {bn(pick(f, 'response_count', 'responses_count') || 0)}টি</div></div>
            <button className="btn small" onClick={() => showResponses(f)}>উত্তর দেখুন</button>
          </div>))}
      {respFor && <div style={{ marginTop: 10 }}>
        <h3>📋 “{respFor.form.title}”-এর উত্তর ({bn(respFor.list.length)}টি)</h3>
        {respFor.list.length === 0 ? <p className="muted">এখনো কেউ উত্তর দেয়নি।</p>
          : respFor.list.map((r: any, i: number) => (
            <div key={r.id || i} className="p10-item">
              <div className="muted">{dt(r.created_at)}{r.respondent_name || r.name ? ' · ' + (r.respondent_name || r.name) : ''}</div>
              <Entries obj={parseMaybe(pick(r, 'answers', 'data'), {})} />
            </div>))}
      </div>}
    </div>}
  </div>;
}
/* ---- পিটিশন ---- */
function PetitionsTab({ me, go }: any) {
  const list = useLoad('/petitions10', []);
  const [f, setF] = useState({ title: '', body: '', target: '' });
  const items = arr(list.data, 'petitions', 'items');
  return <div>
    <div className="card">
      <h3>✊ পিটিশন (গণস্বাক্ষর)</h3>
      <p className="muted">এলাকার দাবি নিয়ে পিটিশন খুলুন, সবাই স্বাক্ষর করে সমর্থন জানাক। স্বাক্ষরের সংখ্যা আসল হিসাবেই বাড়ে।</p>
      {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
        : list.err ? <LoadErr err={list.err} retry={list.load} />
        : items.length === 0 ? <p className="muted">এখনো কোনো পিটিশন নেই — প্রথমটি আপনিই খুলুন।</p>
        : items.map((p: any) => {
          const signs = Number(pick(p, 'signature_count', 'signatures', 'sign_count') || 0);
          const target = Number(p.target || 0);
          return <div key={p.id} className="p10-item">
            <b>{p.title}</b>
            <p style={{ whiteSpace: 'pre-wrap' }}>{p.body}</p>
            <div className="muted">{p.author_name ? 'খুলেছেন: ' + p.author_name + ' · ' : ''}{dOnly(p.created_at)}</div>
            <div className="p10-bar"><span style={{ width: target ? Math.min(100, (signs / target) * 100) + '%' : '0%' }} /></div>
            <div className="row">
              <span className="pill">✍️ {bn(signs)} স্বাক্ষর{target ? ' / লক্ষ্য ' + bn(target) : ''}</span>
              <button className="btn small green" disabled={!!p.signed_by_me}
                onClick={() => me ? act(() => api(`/petitions10/${p.id}/sign`, 'POST', {}), 'স্বাক্ষর হয়েছে ✅', list.load)
                  : (toast('স্বাক্ষর করতে আগে লগইন করুন'), go('auth'))}>
                {p.signed_by_me ? '✅ স্বাক্ষর করেছেন' : '✍️ স্বাক্ষর করুন'}</button>
            </div>
          </div>;
        })}
    </div>
    <div className="card">
      <h3>➕ নতুন পিটিশন খুলুন</h3>
      <input placeholder="দাবির শিরোনাম" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <textarea placeholder="কেন এই দাবি, বিস্তারিত লিখুন…" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
      <input type="number" placeholder="স্বাক্ষরের লক্ষ্য (যেমন 500)" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} />
      <button className="btn" onClick={() => {
        if (!me) { toast('পিটিশন খুলতে আগে লগইন করুন'); go('auth'); return; }
        if (!f.title.trim()) { toast('শিরোনাম দিন'); return; }
        act(() => api('/petitions10', 'POST', { title: f.title, body: f.body, target: Number(f.target) || undefined }),
          'পিটিশন খোলা হয়েছে ✅', () => { setF({ title: '', body: '', target: '' }); list.load(); });
      }}>পিটিশন খুলুন</button>
    </div>
  </div>;
}
export function Tools10View({ me, go }: any) {
  const [tab, setTab] = useState('calc');
  return <div>
    <Head icon="🧮" title="টুলস ও শিট" sub="ক্যালকুলেটর, বয়স-BMI, জমির হিসাব, স্প্রেডশিট, ফর্ম আর পিটিশন — দরকারি সব টুল এক জায়গায়।"
      tabs={[['calc', '🧮 হিসাবের টুল'], ['sheet', '📊 স্প্রেডশিট'], ['form', '📝 ফর্ম'], ['petition', '✊ পিটিশন']]}
      tab={tab} set={setTab} />
    {tab === 'calc' && <CalcToolsTab />}
    {tab === 'sheet' && <SheetTab me={me} go={go} />}
    {tab === 'form' && <FormsTab me={me} go={go} />}
    {tab === 'petition' && <PetitionsTab me={me} go={go} />}
  </div>;
}

/* ================= ✅ কাজ ও স্বাস্থ্য ================= */
function localList(key: string): any[] {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; }
}
function saveLocalList(key: string, v: any[]) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* জায়গা না থাকলে চুপ */ } }
function TodosTab({ me }: any) {
  const [items, setItems] = useState<any[]>([]);
  const [local, setLocal] = useState(false);
  const [f, setF] = useState({ title: '', due_date: '', priority: 'normal' });
  const load = async () => {
    try { const r = await api('/life10/todos'); setItems(arr(r, 'todos', 'items')); setLocal(false); }
    catch { setItems(localList('js10_todos')); setLocal(true); }
  };
  useEffect(() => { load(); }, [me?.id]);
  const persistLocal = (next: any[]) => { setItems(next); saveLocalList('js10_todos', next); };
  const add = async () => {
    if (!f.title.trim()) { toast('কাজের নাম লিখুন'); return; }
    if (!local) {
      const r = await act(() => api('/life10/todos', 'POST', f), 'কাজ যোগ হয়েছে ✅', load);
      if (r) { setF({ title: '', due_date: '', priority: 'normal' }); return; }
    }
    persistLocal([{ id: Date.now(), ...f, done: 0 }, ...items]);
    setF({ title: '', due_date: '', priority: 'normal' });
    toast('কাজ যোগ হয়েছে ✅ (এই ফোনে সেভ)');
  };
  const toggle = async (t: any) => {
    if (!local) { await act(() => api('/life10/todos/' + t.id, 'PATCH', { done: !t.done }), '', load); return; }
    persistLocal(items.map((x) => x.id === t.id ? { ...x, done: x.done ? 0 : 1 } : x));
  };
  const remove = async (t: any) => {
    if (!local) { await act(() => api('/life10/todos/' + t.id, 'DELETE'), 'মুছে ফেলা হয়েছে', load); return; }
    persistLocal(items.filter((x) => x.id !== t.id));
  };
  const doneCount = items.filter((t) => t.done).length;
  return <div className="card">
    <h3>✅ কাজের তালিকা</h3>
    {local && <p className="muted">সার্ভারে সেভ করা যাচ্ছে না — তালিকাটি এই ফোনেই সেভ থাকছে।</p>}
    <div className="p10-bar"><span style={{ width: items.length ? (doneCount / items.length) * 100 + '%' : '0%' }} /></div>
    <p className="muted">{bn(doneCount)}/{bn(items.length)} কাজ শেষ</p>
    <input placeholder="কী কাজ করতে হবে?" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })}
      onKeyDown={(e) => e.key === 'Enter' && add()} />
    <div className="p10-formgrid">
      <input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
      <select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
        <option value="high">🔴 জরুরি</option><option value="normal">🟡 সাধারণ</option><option value="low">🟢 পরে হলেও চলবে</option>
      </select>
    </div>
    <button className="btn" onClick={add}>➕ কাজ যোগ করুন</button>
    {items.length === 0 ? <p className="muted" style={{ marginTop: 10 }}>তালিকা খালি — প্রথম কাজটি যোগ করুন।</p>
      : items.map((t) => (
        <div key={t.id} className="p10-row">
          <input type="checkbox" className="p10-check" checked={!!t.done} onChange={() => toggle(t)} />
          <div style={{ flex: 1, minWidth: 0, textDecoration: t.done ? 'line-through' : 'none' }}>
            <b>{t.title}</b>
            <div className="muted">{t.priority === 'high' ? '🔴 জরুরি' : t.priority === 'low' ? '🟢 পরে' : '🟡 সাধারণ'}
              {t.due_date ? ' · শেষ তারিখ: ' + dOnly(t.due_date) : ''}</div>
          </div>
          <button className="btn small grey" onClick={() => remove(t)}>🗑</button>
        </div>))}
  </div>;
}
function HabitsTab({ me }: any) {
  const [items, setItems] = useState<any[]>([]);
  const [local, setLocal] = useState(false);
  const [name, setName] = useState('');
  const load = async () => {
    try { const r = await api('/life10/habits'); setItems(arr(r, 'habits', 'items')); setLocal(false); }
    catch { setItems(localList('js10_habits')); setLocal(true); }
  };
  useEffect(() => { load(); }, [me?.id]);
  const persistLocal = (next: any[]) => { setItems(next); saveLocalList('js10_habits', next); };
  const streakOf = (h: any) => {
    if (h.streak !== undefined) return Number(h.streak);
    const days: string[] = parseMaybe(h.checks || h.days, []) || [];
    let s = 0; const d = new Date();
    if (!days.includes(todayStr())) d.setDate(d.getDate() - 1);
    while (days.includes(d.toISOString().slice(0, 10))) { s++; d.setDate(d.getDate() - 1); }
    return s;
  };
  const checkedToday = (h: any) => !!(h.checked_today || h.done_today ||
    (parseMaybe(h.checks || h.days, []) || []).includes(todayStr()));
  const add = async () => {
    if (!name.trim()) { toast('অভ্যাসের নাম লিখুন'); return; }
    if (!local) {
      const r = await act(() => api('/life10/habits', 'POST', { name }), 'অভ্যাস যোগ হয়েছে ✅', load);
      if (r) { setName(''); return; }
    }
    persistLocal([{ id: Date.now(), name, checks: [] }, ...items]); setName('');
    toast('অভ্যাস যোগ হয়েছে ✅ (এই ফোনে সেভ)');
  };
  const check = async (h: any) => {
    if (!local) { await act(() => api(`/life10/habits/${h.id}/check`, 'POST', {}), 'আজকের জন্য হয়ে গেছে 🎉', load); return; }
    const days: string[] = parseMaybe(h.checks, []) || [];
    const next = days.includes(todayStr()) ? days.filter((d) => d !== todayStr()) : [...days, todayStr()];
    persistLocal(items.map((x) => x.id === h.id ? { ...x, checks: next } : x));
  };
  const remove = async (h: any) => {
    if (!confirm('অভ্যাসটি মুছে ফেলবেন?')) return;
    if (!local) { await act(() => api('/life10/habits/' + h.id, 'DELETE'), 'মুছে ফেলা হয়েছে', load); return; }
    persistLocal(items.filter((x) => x.id !== h.id));
  };
  return <div className="card">
    <h3>🔥 অভ্যাস গড়ুন</h3>
    <p className="muted">প্রতিদিন টিক দিন — টানা কত দিন চলছে (স্ট্রিক) দেখা যাবে।</p>
    {local && <p className="muted">সার্ভারে সেভ করা যাচ্ছে না — এই ফোনেই সেভ থাকছে।</p>}
    <div className="row">
      <input placeholder="যেমন: ফজরের নামাজ, ৩০ মিনিট পড়া, হাঁটা" value={name} onChange={(e) => setName(e.target.value)}
        style={{ flex: 1, minWidth: 160 }} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <button className="btn" onClick={add}>➕ যোগ করুন</button>
    </div>
    {items.length === 0 ? <p className="muted" style={{ marginTop: 10 }}>এখনো কোনো অভ্যাস নেই।</p>
      : items.map((h) => (
        <div key={h.id} className="p10-row">
          <div style={{ flex: 1, minWidth: 0 }}><b>{h.name || h.title}</b>
            <div className="muted">🔥 টানা {bn(streakOf(h))} দিন</div></div>
          <button className={'btn small ' + (checkedToday(h) ? 'grey' : 'green')} onClick={() => check(h)}>
            {checkedToday(h) ? '✅ আজ হয়েছে' : 'আজ করেছি'}</button>
          <button className="btn small grey" onClick={() => remove(h)}>🗑</button>
        </div>))}
  </div>;
}
function FocusTab({ me }: any) {
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [mins, setMins] = useState(25);
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [subject, setSubject] = useState('');
  const sessions = useLoad('/life10/focus', [me?.id]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((s) => {
      if (s <= 1) {
        setRunning(false);
        toast(mode === 'focus' ? '🎉 পড়া শেষ! এবার ৫ মিনিট বিশ্রাম নিন' : 'বিশ্রাম শেষ — আবার পড়ায় বসুন 📚');
        try { navigator.vibrate?.(300); } catch { /* vibrate না থাকলে চুপ */ }
        if (mode === 'focus') saveSession(mins);
        return 0;
      }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [running, mode]);
  const saveSession = async (m: number) => {
    await api('/life10/focus', 'POST', { minutes: m, subject }).catch(() => {});
    sessions.load();
  };
  const setPreset = (m: number, md: 'focus' | 'break') => { setMins(m); setMode(md); setLeft(m * 60); setRunning(false); };
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');
  const list = arr(sessions.data, 'sessions', 'items');
  const totalMin = Number(pick(sessions.data || {}, 'total_minutes') ??
    list.reduce((s: number, x: any) => s + Number(x.minutes || 0), 0));
  return <div className="card">
    <h3>🍅 পড়ার টাইমার (পমোডোরো)</h3>
    <p className="muted">২৫ মিনিট মন দিয়ে পড়ুন, তারপর ৫ মিনিট বিশ্রাম — এভাবেই পড়া এগোয়।</p>
    <input placeholder="কী পড়ছেন? (বিষয়, ঐচ্ছিক)" value={subject} onChange={(e) => setSubject(e.target.value)} />
    <div className="row">
      <button className={'btn small ' + (mode === 'focus' && mins === 25 ? '' : 'grey')} onClick={() => setPreset(25, 'focus')}>📚 পড়া ২৫ মিনিট</button>
      <button className={'btn small ' + (mode === 'focus' && mins === 50 ? '' : 'grey')} onClick={() => setPreset(50, 'focus')}>📚 পড়া ৫০ মিনিট</button>
      <button className={'btn small ' + (mode === 'break' ? '' : 'grey')} onClick={() => setPreset(5, 'break')}>☕ বিশ্রাম ৫ মিনিট</button>
    </div>
    <div className="p10-timer">{mm}:{ss}</div>
    <div className="p10-bar"><span style={{ width: (mins ? (1 - left / (mins * 60)) * 100 : 0) + '%' }} /></div>
    <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
      <button className="btn green" onClick={() => { if (left === 0) setLeft(mins * 60); setRunning(!running); }}>
        {running ? '⏸ থামান' : '▶️ শুরু করুন'}</button>
      <button className="btn grey" onClick={() => { setRunning(false); setLeft(mins * 60); }}>↺ আবার শুরু</button>
      {mode === 'focus' && left < mins * 60 && left > 0 &&
        <button className="btn grey" onClick={() => saveSession(Math.max(1, Math.round((mins * 60 - left) / 60)))}>
          💾 এতটুকু পড়া সেভ করুন</button>}
    </div>
    <p className="muted" style={{ textAlign: 'center' }}>মোট পড়া সেভ আছে: <b>{bn(totalMin)} মিনিট</b> ({bn(list.length)} বার)</p>
    {list.slice(0, 8).map((s: any, i: number) => (
      <div key={s.id || i} className="p10-row">
        <div style={{ flex: 1, minWidth: 0 }}>📚 {s.subject || 'পড়া'}<div className="muted">{dt(s.created_at)}</div></div>
        <span className="pill">{bn(s.minutes)} মিনিট</span>
      </div>))}
  </div>;
}
function HealthTab({ me }: any) {
  const data = useLoad('/life10/health', [me?.id]);
  const [f, setF] = useState({ sleep: '', weight: '', mood: 'ভালো 😊' });
  const logs = arr(data.data, 'logs', 'items', 'entries');
  const todayLogs = logs.filter((l: any) => String(pick(l, 'date', 'created_at') || '').slice(0, 10) === todayStr());
  const waterToday = todayLogs.filter((l: any) => l.kind === 'water')
    .reduce((s: number, l: any) => s + Number(l.value || 1), 0);
  const weights = logs.filter((l: any) => l.kind === 'weight').slice(-14);
  const maxW = Math.max(1, ...weights.map((l: any) => Number(l.value || 0)));
  const log = async (kind: string, value: any) => {
    const r = await act(() => api('/life10/health', 'POST', { kind, value, date: todayStr() }), 'সেভ হয়েছে ✅', data.load);
    return r;
  };
  return <div className="card">
    <h3>💧 স্বাস্থ্যের খাতা</h3>
    <p className="muted">🔒 এই তথ্য শুধু আপনার — অন্য কেউ দেখতে পাবে না। এটি সাধারণ হিসাব রাখার জন্য, চিকিৎসার বিকল্প নয়।</p>
    {data.err && <LoadErr err={data.err} retry={data.load} />}
    <h3>💧 আজ পানি খেয়েছেন: {bn(waterToday)} গ্লাস</h3>
    <div className="row">
      {[1, 2].map((n) => <button key={n} className="btn small green" onClick={() => log('water', n)}>+{bn(n)} গ্লাস</button>)}
      <span className="muted">দিনে ৮ গ্লাসের মতো পানি খাওয়া ভালো (সাধারণ পরামর্শ)।</span>
    </div>
    <div className="p10-bar" style={{ marginTop: 8 }}><span style={{ width: Math.min(100, (waterToday / 8) * 100) + '%' }} /></div>
    <div className="p10-formgrid" style={{ marginTop: 14 }}>
      <div>
        <label className="muted">😴 গতরাতে ঘুম (ঘণ্টা)</label>
        <div className="row"><input type="number" step="0.5" value={f.sleep} onChange={(e) => setF({ ...f, sleep: e.target.value })} style={{ flex: 1 }} />
          <button className="btn small" onClick={() => f.sleep && log('sleep', Number(f.sleep))}>সেভ</button></div>
      </div>
      <div>
        <label className="muted">⚖️ ওজন (কেজি)</label>
        <div className="row"><input type="number" step="0.1" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} style={{ flex: 1 }} />
          <button className="btn small" onClick={() => f.weight && log('weight', Number(f.weight))}>সেভ</button></div>
      </div>
    </div>
    <label className="muted">🙂 আজ মন কেমন?</label>
    <Chips items={[['খুব ভালো 😄', 'খুব ভালো 😄'], ['ভালো 😊', 'ভালো 😊'], ['মোটামুটি 😐', 'মোটামুটি 😐'], ['খারাপ 😔', 'খারাপ 😔'], ['অসুস্থ 🤒', 'অসুস্থ 🤒']]}
      value={f.mood} set={(mood) => setF({ ...f, mood })} />
    <button className="btn small" onClick={() => log('mood', f.mood)}>মনের অবস্থা সেভ করুন</button>
    {weights.length > 0 && <div style={{ marginTop: 16 }}>
      <h3>⚖️ ওজনের হিসাব</h3>
      <div className="p10-bars">
        {weights.map((l: any, i: number) => (
          <div key={l.id || i} className="p10-barcol">
            <span>{bn(l.value)}</span>
            <i style={{ height: Math.max(6, (Number(l.value) / maxW) * 90) + 'px' }} />
            <small>{dOnly(pick(l, 'date', 'created_at'))}</small>
          </div>))}
      </div>
    </div>}
    {logs.length > 0 && <div style={{ marginTop: 14 }}>
      <h3>🗒 সাম্প্রতিক হিসাব</h3>
      {logs.slice(-10).reverse().map((l: any, i: number) => (
        <div key={l.id || i} className="p10-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            {l.kind === 'water' ? '💧 পানি' : l.kind === 'sleep' ? '😴 ঘুম' : l.kind === 'weight' ? '⚖️ ওজন' : l.kind === 'mood' ? '🙂 মন' : l.kind}
            <div className="muted">{dOnly(pick(l, 'date', 'created_at'))}</div></div>
          <b>{l.kind === 'water' ? bn(l.value) + ' গ্লাস' : l.kind === 'sleep' ? bn(l.value) + ' ঘণ্টা'
            : l.kind === 'weight' ? bn(l.value) + ' কেজি' : String(l.value)}</b>
        </div>))}
    </div>}
  </div>;
}
export function Life10View({ me, go }: any) {
  const [tab, setTab] = useState('todo');
  if (!me) return <LoginNote go={go} text="কাজের তালিকা, অভ্যাস আর স্বাস্থ্যের হিসাব আপনার নিজের — দেখতে আগে লগইন করুন।" />;
  return <div>
    <Head icon="✅" title="কাজ ও স্বাস্থ্য" sub="কাজের তালিকা, প্রতিদিনের অভ্যাস, পড়ার টাইমার আর স্বাস্থ্যের খাতা।"
      tabs={[['todo', '✅ কাজের তালিকা'], ['habit', '🔥 অভ্যাস'], ['focus', '🍅 পড়ার টাইমার'], ['health', '💧 স্বাস্থ্য']]}
      tab={tab} set={setTab} />
    {tab === 'todo' && <TodosTab me={me} />}
    {tab === 'habit' && <HabitsTab me={me} />}
    {tab === 'focus' && <FocusTab me={me} />}
    {tab === 'health' && <HealthTab me={me} />}
  </div>;
}

/* ================= 🕌 হিসাব ও ব্যবসা ================= */
function LedgersTab({ me }: any) {
  const list = useLoad('/accounts10/ledgers', [me?.id]);
  const [sel, setSel] = useState<any>(null);
  const [nf, setNf] = useState({ name: '', kind: 'mosque', description: '' });
  const detail = useLoad(sel ? '/accounts10/ledgers/' + sel.id : null, [sel?.id]);
  const [memberEmail, setMemberEmail] = useState('');
  const [ef, setEf] = useState({ kind: 'income', amount: '', note: '', date: todayStr(), member_id: '' });
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const report = useLoad(sel ? `/accounts10/ledgers/${sel.id}/report?month=${month}` : null, [sel?.id, month]);
  const ledgers = arr(list.data, 'ledgers', 'items');
  const d: any = detail.data?.ledger || detail.data || sel || {};
  const members = arr(detail.data, 'members') .length ? arr(detail.data, 'members') : arr(d, 'members');
  const entries = arr(detail.data, 'entries').length ? arr(detail.data, 'entries') : arr(d, 'entries');
  const income = Number(pick(d, 'total_income', 'income') ??
    entries.filter((e: any) => e.kind === 'income').reduce((s: number, e: any) => s + Number(e.amount || 0), 0));
  const expense = Number(pick(d, 'total_expense', 'expense') ??
    entries.filter((e: any) => e.kind === 'expense').reduce((s: number, e: any) => s + Number(e.amount || 0), 0));
  const rep: any = report.data?.report || report.data || {};
  return <div>
    <div className="card">
      <h3>🕌 মসজিদ / ক্লাব / সমিতির হিসাব</h3>
      <p className="muted">আয়-ব্যয়ের হিসাব স্বচ্ছভাবে রাখুন — সদস্যরা দেখতে পারবেন, কার কত বাকি তাও জানা যাবে।</p>
      {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
        : list.err ? <LoadErr err={list.err} retry={list.load} />
        : ledgers.length === 0 ? <p className="muted">এখনো কোনো হিসাবের খাতা নেই — নিচে নতুন খুলুন।</p>
        : ledgers.map((l: any) => (
          <div key={l.id} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{l.name}</b>
              <div className="muted">{l.kind === 'mosque' ? '🕌 মসজিদ' : l.kind === 'club' ? '🏏 ক্লাব' : l.kind === 'madrasa' ? '📖 মাদ্রাসা' : '🤝 সমিতি'}
                {l.description ? ' · ' + l.description : ''}</div></div>
            <button className={'btn small ' + (sel?.id === l.id ? '' : 'grey')} onClick={() => setSel(l)}>খুলুন</button>
          </div>))}
      <h3 style={{ marginTop: 14 }}>➕ নতুন হিসাবের খাতা</h3>
      <div className="p10-formgrid">
        <input placeholder="নাম (যেমন: বাইতুল আমান জামে মসজিদ)" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
        <select value={nf.kind} onChange={(e) => setNf({ ...nf, kind: e.target.value })}>
          <option value="mosque">🕌 মসজিদ</option><option value="madrasa">📖 মাদ্রাসা</option>
          <option value="club">🏏 ক্লাব</option><option value="society">🤝 সমিতি</option><option value="other">অন্যান্য</option>
        </select>
      </div>
      <input placeholder="বিবরণ (ঐচ্ছিক)" value={nf.description} onChange={(e) => setNf({ ...nf, description: e.target.value })} />
      <button className="btn" onClick={() => nf.name.trim()
        ? act(() => api('/accounts10/ledgers', 'POST', nf), 'হিসাবের খাতা খোলা হয়েছে ✅',
            () => { setNf({ name: '', kind: 'mosque', description: '' }); list.load(); })
        : toast('নাম দিন')}>খাতা খুলুন</button>
    </div>
    {sel && <div className="card">
      <h3>📒 {d.name || sel.name}</h3>
      <div className="p10-statgrid">
        <div className="card p10-stat"><div className="muted">মোট আয়</div><b>{taka(income)}</b></div>
        <div className="card p10-stat"><div className="muted">মোট ব্যয়</div><b>{taka(expense)}</b></div>
        <div className="card p10-stat"><div className="muted">হাতে আছে</div><b>{taka(income - expense)}</b></div>
      </div>
      <h3>👥 সদস্য ({bn(members.length)} জন)</h3>
      {members.length === 0 ? <p className="muted">এখনো সদস্য যোগ হয়নি।</p>
        : members.map((m: any, i: number) => {
          const due = pick(m, 'due', 'dues', 'balance_due');
          return <div key={m.id || i} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{pick(m, 'name', 'user_name', 'email') || 'সদস্য'}</b>
              <div className="muted">{m.email || ''}{m.role ? ' · ' + m.role : ''}
                {pick(m, 'total_paid', 'paid') !== undefined ? ' · দিয়েছেন: ' + taka(pick(m, 'total_paid', 'paid')) : ''}</div></div>
            {due !== undefined && Number(due) > 0 && <span className="pill">বাকি {taka(due)}</span>}
          </div>;
        })}
      <div className="row">
        <input type="email" placeholder="সদস্যের ইমেইল দিয়ে যোগ করুন" value={memberEmail}
          onChange={(e) => setMemberEmail(e.target.value)} style={{ flex: 1, minWidth: 170 }} />
        <button className="btn small" onClick={() => memberEmail.trim()
          ? act(() => api(`/accounts10/ledgers/${sel.id}/members`, 'POST', { email: memberEmail.trim() }),
              'সদস্য যোগ হয়েছে ✅', () => { setMemberEmail(''); detail.load(); })
          : toast('ইমেইল দিন')}>সদস্য যোগ করুন</button>
      </div>
      <h3 style={{ marginTop: 16 }}>➕ আয় / ব্যয় লিখুন</h3>
      <Chips items={[['income', '💰 আয় (দান/চাঁদা)'], ['expense', '💸 ব্যয়']]} value={ef.kind}
        set={(kind) => setEf({ ...ef, kind })} />
      <div className="p10-formgrid">
        <input type="number" placeholder="টাকার পরিমাণ" value={ef.amount} onChange={(e) => setEf({ ...ef, amount: e.target.value })} />
        <input type="date" value={ef.date} onChange={(e) => setEf({ ...ef, date: e.target.value })} />
        <input placeholder="কীসের জন্য (যেমন: জুমার দান, বিদ্যুৎ বিল)" value={ef.note} onChange={(e) => setEf({ ...ef, note: e.target.value })} />
        <select value={ef.member_id} onChange={(e) => setEf({ ...ef, member_id: e.target.value })}>
          <option value="">কোন সদস্যের (ঐচ্ছিক)</option>
          {members.map((m: any) => <option key={m.id} value={pick(m, 'user_id', 'id')}>{pick(m, 'name', 'user_name', 'email')}</option>)}
        </select>
      </div>
      <button className="btn green" onClick={() => Number(ef.amount) > 0
        ? act(() => api(`/accounts10/ledgers/${sel.id}/entries`, 'POST',
            { kind: ef.kind, amount: Number(ef.amount), note: ef.note, date: ef.date, member_id: ef.member_id ? Number(ef.member_id) : undefined }),
            'হিসাব লেখা হয়েছে ✅', () => { setEf({ ...ef, amount: '', note: '' }); detail.load(); report.load(); })
        : toast('টাকার পরিমাণ দিন')}>হিসাব লিখুন</button>
      <h3 style={{ marginTop: 16 }}>🗒 সাম্প্রতিক হিসাব</h3>
      {entries.length === 0 ? <p className="muted">এখনো কোনো আয়-ব্যয় লেখা হয়নি।</p>
        : entries.slice(0, 20).map((e: any, i: number) => (
          <div key={e.id || i} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}>{e.kind === 'income' ? '💰' : '💸'} {e.note || (e.kind === 'income' ? 'আয়' : 'ব্যয়')}
              <div className="muted">{dOnly(pick(e, 'date', 'created_at'))}{e.member_name ? ' · ' + e.member_name : ''}</div></div>
            <b style={{ color: e.kind === 'income' ? 'var(--accent2)' : 'var(--accent)' }}>
              {e.kind === 'income' ? '+' : '−'}{taka(e.amount)}</b>
          </div>))}
      <h3 style={{ marginTop: 16 }}>📊 মাসের রিপোর্ট</h3>
      <div className="row">
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
        <button className="btn small grey" onClick={report.load}>রিপোর্ট দেখুন</button>
      </div>
      {report.err ? <p className="muted">রিপোর্ট আনা যায়নি ({report.err})।</p>
        : <Entries obj={rep} labels={{ month: 'মাস', total_income: 'মোট আয় (টাকা)', income: 'আয় (টাকা)', total_expense: 'মোট ব্যয় (টাকা)', expense: 'ব্যয় (টাকা)', balance: 'হাতে আছে (টাকা)', entry_count: 'মোট লেখা', member_count: 'সদস্য' }} />}
      <p className="muted">🔎 স্বচ্ছতা: সদস্যরা এই খাতার আয়-ব্যয় দেখতে পারবেন — হিসাব সবার সামনে পরিষ্কার থাকে।</p>
    </div>}
  </div>;
}
function EmployeesTab({ me }: any) {
  const list = useLoad('/accounts10/employees', [me?.id]);
  const [f, setF] = useState({ name: '', phone: '', role: '', salary: '' });
  const [pay, setPay] = useState<Record<number, string>>({});
  const items = arr(list.data, 'employees', 'items');
  return <div className="card">
    <h3>🧑‍💼 কর্মচারী ও বেতন</h3>
    <div className="p10-formgrid">
      <input placeholder="কর্মচারীর নাম" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input placeholder="মোবাইল নম্বর" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      <input placeholder="কাজ (যেমন: বিক্রেতা, ড্রাইভার)" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} />
      <input type="number" placeholder="মাসিক বেতন (টাকা)" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} />
    </div>
    <button className="btn" onClick={() => f.name.trim()
      ? act(() => api('/accounts10/employees', 'POST', { ...f, salary: Number(f.salary) || 0 }), 'কর্মচারী যোগ হয়েছে ✅',
          () => { setF({ name: '', phone: '', role: '', salary: '' }); list.load(); })
      : toast('নাম দিন')}>➕ কর্মচারী যোগ করুন</button>
    {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
      : list.err ? <LoadErr err={list.err} retry={list.load} />
      : items.length === 0 ? <p className="muted" style={{ marginTop: 10 }}>এখনো কোনো কর্মচারী নেই।</p>
      : items.map((e: any) => (
        <div key={e.id} className="p10-item">
          <div className="row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{e.name}</b>
              <div className="muted">{e.role || ''}{e.phone ? ' · 📞 ' + e.phone : ''} · বেতন {taka(e.salary)}/মাস
                {pick(e, 'present_days', 'attendance_count') !== undefined
                  ? ' · এই মাসে উপস্থিত ' + bn(pick(e, 'present_days', 'attendance_count')) + ' দিন' : ''}
                {pick(e, 'paid_total', 'total_paid') !== undefined ? ' · মোট দেওয়া ' + taka(pick(e, 'paid_total', 'total_paid')) : ''}</div></div>
            <button className="btn small grey" onClick={() => confirm('কর্মচারীটি বাদ দেবেন?') &&
              act(() => api('/accounts10/employees/' + e.id, 'DELETE'), 'বাদ দেওয়া হয়েছে', list.load)}>🗑</button>
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <button className={'btn small ' + (e.present_today ? 'grey' : 'green')}
              onClick={() => act(() => api(`/accounts10/employees/${e.id}/attendance`, 'POST', { date: todayStr(), present: !e.present_today }),
                e.present_today ? 'আজ অনুপস্থিত লেখা হয়েছে' : 'আজ উপস্থিত ✅', list.load)}>
              {e.present_today ? '✅ আজ উপস্থিত' : 'আজ উপস্থিত লিখুন'}</button>
            <input type="number" placeholder="বেতন দিন (টাকা)" value={pay[e.id] || ''}
              onChange={(ev) => setPay({ ...pay, [e.id]: ev.target.value })} style={{ width: 150 }} />
            <button className="btn small" onClick={() => Number(pay[e.id]) > 0
              ? act(() => api(`/accounts10/employees/${e.id}/salary`, 'POST', { amount: Number(pay[e.id]), month: todayStr().slice(0, 7) }),
                  'বেতন দেওয়া লেখা হয়েছে ✅', () => { setPay({ ...pay, [e.id]: '' }); list.load(); })
              : toast('টাকার পরিমাণ দিন')}>💵 বেতন দিন</button>
          </div>
        </div>))}
  </div>;
}
function CrmTab({ me }: any) {
  const list = useLoad('/accounts10/customers', [me?.id]);
  const [f, setF] = useState({ name: '', phone: '', note: '', follow_up_date: '' });
  const [noteFor, setNoteFor] = useState<Record<number, string>>({});
  const [q, setQ] = useState('');
  const items = arr(list.data, 'customers', 'items')
    .filter((c: any) => !q || String(c.name || '').includes(q) || String(c.phone || '').includes(q));
  const dueSoon = (c: any) => {
    const d = pick(c, 'follow_up_date', 'next_follow_up');
    return d && String(d).slice(0, 10) <= todayStr();
  };
  return <div className="card">
    <h3>🤝 ক্রেতা CRM</h3>
    <p className="muted">ক্রেতাদের নাম-নম্বর, নোট আর কবে আবার যোগাযোগ করবেন — সব মনে রাখুন।</p>
    <div className="p10-formgrid">
      <input placeholder="ক্রেতার নাম" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input placeholder="মোবাইল নম্বর" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      <input placeholder="নোট (কী কিনেছেন, কী চান)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      <div><label className="muted">আবার যোগাযোগের তারিখ</label>
        <input type="date" value={f.follow_up_date} onChange={(e) => setF({ ...f, follow_up_date: e.target.value })} /></div>
    </div>
    <button className="btn" onClick={() => f.name.trim()
      ? act(() => api('/accounts10/customers', 'POST', f), 'ক্রেতা যোগ হয়েছে ✅',
          () => { setF({ name: '', phone: '', note: '', follow_up_date: '' }); list.load(); })
      : toast('নাম দিন')}>➕ ক্রেতা যোগ করুন</button>
    <input placeholder="🔍 নাম বা নম্বর দিয়ে খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginTop: 12 }} />
    {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
      : list.err ? <LoadErr err={list.err} retry={list.load} />
      : items.length === 0 ? <p className="muted">কোনো ক্রেতা পাওয়া যায়নি।</p>
      : items.map((c: any) => {
        const notes = arr(c, 'notes');
        return <div key={c.id} className="p10-item">
          <div className="row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{c.name}</b>
              {dueSoon(c) && <span className="pill" style={{ marginLeft: 6 }}>📞 আজ যোগাযোগ করুন</span>}
              <div className="muted">{c.phone ? '📞 ' + c.phone + ' · ' : ''}
                {pick(c, 'follow_up_date', 'next_follow_up') ? 'যোগাযোগ: ' + dOnly(pick(c, 'follow_up_date', 'next_follow_up')) : ''}</div>
              {c.note && <div>{c.note}</div>}
              {notes.map((n: any, i: number) => (
                <div key={n.id || i} className="muted">📝 {typeof n === 'string' ? n : n.body || n.note} {n.created_at ? '(' + dOnly(n.created_at) + ')' : ''}</div>))}
            </div>
            {c.phone && <a className="btn small green" href={'tel:' + c.phone}>📞 কল</a>}
            <button className="btn small grey" onClick={() => confirm('ক্রেতাটি বাদ দেবেন?') &&
              act(() => api('/accounts10/customers/' + c.id, 'DELETE'), 'বাদ দেওয়া হয়েছে', list.load)}>🗑</button>
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <input placeholder="নতুন নোট লিখুন" value={noteFor[c.id] || ''}
              onChange={(e) => setNoteFor({ ...noteFor, [c.id]: e.target.value })} style={{ flex: 1, minWidth: 140 }} />
            <button className="btn small" onClick={() => noteFor[c.id]?.trim()
              ? act(() => api(`/accounts10/customers/${c.id}/notes`, 'POST', { body: noteFor[c.id] }), 'নোট সেভ হয়েছে ✅',
                  () => { setNoteFor({ ...noteFor, [c.id]: '' }); list.load(); })
              : toast('নোট লিখুন')}>নোট রাখুন</button>
          </div>
        </div>;
      })}
  </div>;
}
export function Accounts10View({ me, go }: any) {
  const [tab, setTab] = useState('ledger');
  if (!me) return <LoginNote go={go} text="হিসাব-নিকাশ আপনার নিজের — দেখতে আগে লগইন করুন।" />;
  return <div>
    <Head icon="🕌" title="হিসাব ও ব্যবসা" sub="মসজিদ-ক্লাবের স্বচ্ছ হিসাব, কর্মচারীর হাজিরা-বেতন আর ক্রেতাদের খাতা।"
      tabs={[['ledger', '🕌 মসজিদ/ক্লাব হিসাব'], ['employee', '🧑‍💼 কর্মচারী'], ['crm', '🤝 ক্রেতা CRM']]}
      tab={tab} set={setTab} />
    {tab === 'ledger' && <LedgersTab me={me} />}
    {tab === 'employee' && <EmployeesTab me={me} />}
    {tab === 'crm' && <CrmTab me={me} />}
  </div>;
}

/* ================= 🔨 নিলাম ও অফার ================= */
function useNow(stepMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), stepMs); return () => clearInterval(t); }, []);
  return now;
}
function countdownText(endsAt: any, now: number): string {
  if (!endsAt) return '';
  const end = new Date(String(endsAt).endsWith('Z') || String(endsAt).includes('+') ? endsAt : endsAt + 'Z').getTime();
  const diff = end - now;
  if (isNaN(end)) return '';
  if (diff <= 0) return 'সময় শেষ';
  const d = Math.floor(diff / 86400000), h = Math.floor(diff / 3600000) % 24,
    m = Math.floor(diff / 60000) % 60, s = Math.floor(diff / 1000) % 60;
  return (d ? bn(d) + ' দিন ' : '') + bn(h) + ' ঘণ্টা ' + bn(m) + ' মিনিট ' + bn(s) + ' সেকেন্ড বাকি';
}
function AuctionsTab({ me, go }: any) {
  const list = useLoad('/bazaar10/auctions', []);
  const now = useNow();
  const [f, setF] = useState({ title: '', description: '', start_price: '', ends_at: '' });
  const [bid, setBid] = useState<Record<number, string>>({});
  const items = arr(list.data, 'auctions', 'items');
  return <div>
    <div className="card">
      <h3>🔨 নিলাম</h3>
      <p className="muted">সবচেয়ে বেশি দাম যে দেবে, সময় শেষে সেই জিতবে। দাম ও সময় সবার সামনে দেখা যায়।</p>
      {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
        : list.err ? <LoadErr err={list.err} retry={list.load} />
        : items.length === 0 ? <p className="muted">এখন কোনো নিলাম চলছে না — প্রথমটি আপনিই তুলুন।</p>
        : items.map((a: any) => {
          const ended = a.status === 'ended' || a.status === 'closed' ||
            (a.ends_at && countdownText(a.ends_at, now) === 'সময় শেষ');
          const cur = pick(a, 'current_bid', 'highest_bid', 'current_price') ?? a.start_price;
          const winner = pick(a, 'winner_name', 'highest_bidder_name', 'winner');
          return <div key={a.id} className="p10-item">
            {a.image_url && <img className="post-media" loading="lazy" src={a.image_url} alt="" />}
            <b>{a.title}</b>
            {a.description && <p style={{ whiteSpace: 'pre-wrap' }}>{a.description}</p>}
            <div className="muted">{a.seller_name ? 'বিক্রেতা: ' + a.seller_name + ' · ' : ''}
              শুরু {taka(a.start_price)} · ডাক পড়েছে {bn(pick(a, 'bid_count', 'bids_count') || 0)}টি</div>
            <div className="row">
              <span className="pill">💰 এখনকার দাম: {taka(cur)}</span>
              <span className="pill">⏳ {ended ? 'সময় শেষ' : countdownText(a.ends_at, now)}</span>
            </div>
            {ended
              ? <p><b>🏆 {winner ? 'জিতেছেন: ' + winner + ' (' + taka(cur) + ')' : 'কেউ ডাক দেয়নি'}</b></p>
              : <div className="row" style={{ marginTop: 6 }}>
                  <input type="number" placeholder={'আপনার দাম ( ' + taka(Number(cur) + 1) + ' থেকে বেশি)'}
                    value={bid[a.id] || ''} onChange={(e) => setBid({ ...bid, [a.id]: e.target.value })}
                    style={{ flex: 1, minWidth: 150 }} />
                  <button className="btn green" onClick={() => {
                    if (!me) { toast('ডাক দিতে আগে লগইন করুন'); go('auth'); return; }
                    if (!(Number(bid[a.id]) > Number(cur))) { toast('এখনকার দামের চেয়ে বেশি দাম দিন'); return; }
                    act(() => api(`/bazaar10/auctions/${a.id}/bid`, 'POST', { amount: Number(bid[a.id]) }),
                      'আপনার ডাক পড়েছে 🔨', () => { setBid({ ...bid, [a.id]: '' }); list.load(); });
                  }}>🔨 ডাক দিন</button>
                </div>}
          </div>;
        })}
    </div>
    <div className="card">
      <h3>➕ নিলামে তুলুন</h3>
      <input placeholder="জিনিসের নাম" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <textarea placeholder="বিবরণ (অবস্থা, কোথা থেকে নিতে হবে)" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <div className="p10-formgrid">
        <input type="number" placeholder="শুরুর দাম (টাকা)" value={f.start_price} onChange={(e) => setF({ ...f, start_price: e.target.value })} />
        <div><label className="muted">নিলাম শেষের সময়</label>
          <input type="datetime-local" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></div>
      </div>
      <button className="btn" onClick={() => {
        if (!me) { toast('নিলাম তুলতে আগে লগইন করুন'); go('auth'); return; }
        if (!f.title.trim() || !(Number(f.start_price) > 0) || !f.ends_at) { toast('নাম, শুরুর দাম ও শেষের সময় দিন'); return; }
        act(() => api('/bazaar10/auctions', 'POST',
          { title: f.title, description: f.description, start_price: Number(f.start_price), ends_at: new Date(f.ends_at).toISOString() }),
          'নিলাম শুরু হয়েছে 🔨', () => { setF({ title: '', description: '', start_price: '', ends_at: '' }); list.load(); });
      }}>নিলাম শুরু করুন</button>
    </div>
  </div>;
}
function GroupBuyTab({ me, go }: any) {
  const list = useLoad('/bazaar10/groupbuys', []);
  const [f, setF] = useState({ title: '', description: '', price: '', target_qty: '', ends_at: '' });
  const [qty, setQty] = useState<Record<number, string>>({});
  const items = arr(list.data, 'groupbuys', 'items', 'group_buys');
  return <div>
    <div className="card">
      <h3>👥 দলবেঁধে কেনা</h3>
      <p className="muted">অনেকে মিলে কিনলে দাম কমে — লক্ষ্য পূরণ হলেই কেনা নিশ্চিত হয়।</p>
      {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
        : list.err ? <LoadErr err={list.err} retry={list.load} />
        : items.length === 0 ? <p className="muted">এখন কোনো দলবেঁধে কেনা চলছে না।</p>
        : items.map((g: any) => {
          const joined = Number(pick(g, 'joined_qty', 'current_qty', 'joined') || 0);
          const target = Number(pick(g, 'target_qty', 'target') || 0);
          const done = target > 0 && joined >= target;
          return <div key={g.id} className="p10-item">
            <b>{g.title}</b>
            {g.description && <p style={{ whiteSpace: 'pre-wrap' }}>{g.description}</p>}
            <div className="muted">দাম {taka(g.price)} করে{g.ends_at ? ' · শেষ: ' + dt(g.ends_at) : ''}</div>
            <div className="p10-bar"><span style={{ width: target ? Math.min(100, (joined / target) * 100) + '%' : '0%' }} /></div>
            <div className="row">
              <span className="pill">{bn(joined)}/{bn(target)} হয়েছে</span>
              {done && <span className="pill">✅ লক্ষ্য পূরণ হয়েছে</span>}
              {g.joined_by_me && <span className="pill">আপনি যোগ দিয়েছেন</span>}
            </div>
            {!done && <div className="row" style={{ marginTop: 6 }}>
              <input type="number" min="1" placeholder="কয়টা নেবেন" value={qty[g.id] || '1'}
                onChange={(e) => setQty({ ...qty, [g.id]: e.target.value })} style={{ width: 130 }} />
              <button className="btn green" onClick={() => {
                if (!me) { toast('যোগ দিতে আগে লগইন করুন'); go('auth'); return; }
                act(() => api(`/bazaar10/groupbuys/${g.id}/join`, 'POST', { qty: Math.max(1, Number(qty[g.id] || 1)) }),
                  'যোগ দিয়েছেন ✅', list.load);
              }}>👥 যোগ দিন</button>
            </div>}
          </div>;
        })}
    </div>
    <div className="card">
      <h3>➕ নতুন দলবেঁধে কেনা শুরু করুন</h3>
      <input placeholder="কী কেনা হবে" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <textarea placeholder="বিবরণ" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <div className="p10-formgrid">
        <input type="number" placeholder="একটার দাম (টাকা)" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
        <input type="number" placeholder="লক্ষ্য (মোট কয়টা)" value={f.target_qty} onChange={(e) => setF({ ...f, target_qty: e.target.value })} />
        <div><label className="muted">শেষের সময় (ঐচ্ছিক)</label>
          <input type="datetime-local" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></div>
      </div>
      <button className="btn" onClick={() => {
        if (!me) { toast('শুরু করতে আগে লগইন করুন'); go('auth'); return; }
        if (!f.title.trim() || !(Number(f.target_qty) > 0)) { toast('নাম ও লক্ষ্য দিন'); return; }
        act(() => api('/bazaar10/groupbuys', 'POST', {
          title: f.title, description: f.description, price: Number(f.price) || 0,
          target_qty: Number(f.target_qty), ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : undefined,
        }), 'দলবেঁধে কেনা শুরু হয়েছে ✅', () => { setF({ title: '', description: '', price: '', target_qty: '', ends_at: '' }); list.load(); });
      }}>শুরু করুন</button>
    </div>
  </div>;
}
function CouponsTab({ me, go }: any) {
  const list = useLoad(me ? '/bazaar10/coupons' : null, [me?.id]);
  const [f, setF] = useState({ code: '', title: '', discount_percent: '', discount_amount: '', max_uses: '', expires_at: '' });
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemOut, setRedeemOut] = useState<any>(null);
  const items = arr(list.data, 'coupons', 'items');
  return <div>
    <div className="card">
      <h3>🎟 কুপন ব্যবহার করুন</h3>
      <div className="row">
        <input placeholder="কুপন কোড লিখুন" value={redeemCode} onChange={(e) => setRedeemCode(e.target.value)}
          style={{ flex: 1, minWidth: 150, textTransform: 'uppercase' }} />
        <button className="btn green" onClick={async () => {
          if (!me) { toast('কুপন ব্যবহার করতে আগে লগইন করুন'); go('auth'); return; }
          if (!redeemCode.trim()) { toast('কোড লিখুন'); return; }
          const r = await act(() => api('/bazaar10/coupons/redeem', 'POST', { code: redeemCode.trim().toUpperCase() }),
            'কুপন ব্যবহার হয়েছে 🎉', list.load);
          if (r) setRedeemOut(r.coupon || r);
        }}>ব্যবহার করুন</button>
      </div>
      {redeemOut && <p><b>✅ ছাড় পেয়েছেন: {redeemOut.discount_percent ? bn(redeemOut.discount_percent) + '%'
        : redeemOut.discount_amount ? taka(redeemOut.discount_amount) : 'কুপন অনুযায়ী'}</b>
        {redeemOut.title ? ' — ' + redeemOut.title : ''}</p>}
    </div>
    <div className="card">
      <h3>➕ নিজের দোকানের কুপন বানান</h3>
      <div className="p10-formgrid">
        <input placeholder="কোড (যেমন: EID2026)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
        <input placeholder="কীসের ছাড়" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input type="number" placeholder="ছাড় শতাংশ (%)" value={f.discount_percent} onChange={(e) => setF({ ...f, discount_percent: e.target.value })} />
        <input type="number" placeholder="অথবা ছাড় টাকা" value={f.discount_amount} onChange={(e) => setF({ ...f, discount_amount: e.target.value })} />
        <input type="number" placeholder="কতবার ব্যবহার হবে" value={f.max_uses} onChange={(e) => setF({ ...f, max_uses: e.target.value })} />
        <div><label className="muted">মেয়াদ শেষ</label>
          <input type="date" value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} /></div>
      </div>
      <button className="btn" onClick={() => {
        if (!me) { toast('কুপন বানাতে আগে লগইন করুন'); go('auth'); return; }
        if (!f.code.trim()) { toast('কোড দিন'); return; }
        act(() => api('/bazaar10/coupons', 'POST', {
          code: f.code.trim(), title: f.title,
          discount_percent: Number(f.discount_percent) || undefined,
          discount_amount: Number(f.discount_amount) || undefined,
          max_uses: Number(f.max_uses) || undefined, expires_at: f.expires_at || undefined,
        }), 'কুপন তৈরি হয়েছে 🎟', () => { setF({ code: '', title: '', discount_percent: '', discount_amount: '', max_uses: '', expires_at: '' }); list.load(); });
      }}>কুপন বানান</button>
      {me && <>
        <h3 style={{ marginTop: 16 }}>📁 আমার কুপন</h3>
        {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
          : list.err ? <LoadErr err={list.err} retry={list.load} />
          : items.length === 0 ? <p className="muted">এখনো কোনো কুপন বানাননি।</p>
          : items.map((c: any) => (
            <div key={c.id} className="p10-row">
              <div style={{ flex: 1, minWidth: 0 }}><b>{c.code}</b> — {c.title || ''}
                <div className="muted">ছাড়: {c.discount_percent ? bn(c.discount_percent) + '%' : taka(c.discount_amount)}
                  {' · '}ব্যবহার হয়েছে {bn(pick(c, 'used_count', 'uses') || 0)}{c.max_uses ? '/' + bn(c.max_uses) : ''} বার
                  {c.expires_at ? ' · মেয়াদ: ' + dOnly(c.expires_at) : ''}</div></div>
              <button className="btn small grey" onClick={() => { navigator.clipboard?.writeText(c.code); toast('কোড কপি হয়েছে ✅'); }}>কপি</button>
            </div>))}
      </>}
    </div>
  </div>;
}
function ReferralTab({ me, go }: any) {
  const data = useLoad(me ? '/bazaar10/referral' : null, [me?.id]);
  const shops = useLoad('/bazaar10/loyalty', [me?.id]);
  const [applyCode, setApplyCode] = useState('');
  const [shopF, setShopF] = useState({ name: '', description: '', stamps_needed: '10', reward: '' });
  const r: any = data.data || {};
  const myCode = pick(r, 'code', 'referral_code', 'my_code');
  const points = pick(r, 'points', 'total_points') ?? 0;
  const shopList = arr(shops.data, 'shops', 'items', 'programs');
  if (!me) return <LoginNote go={go} text="রেফারেল কোড ও পয়েন্ট দেখতে আগে লগইন করুন।" />;
  return <div>
    <div className="card">
      <h3>🎁 রেফারেল ও পয়েন্ট</h3>
      {data.loading && !data.data ? <p className="muted">লোড হচ্ছে…</p>
        : data.err ? <LoadErr err={data.err} retry={data.load} />
        : <>
          <div className="p10-statgrid">
            <div className="card p10-stat"><div className="muted">আমার পয়েন্ট</div><b>{bn(points)}</b></div>
            <div className="card p10-stat"><div className="muted">আমার কোডে যোগ দিয়েছেন</div>
              <b>{bn(pick(r, 'referred_count', 'referrals') || 0)} জন</b></div>
          </div>
          {myCode && <p>🔗 আমার রেফারেল কোড: <b style={{ fontSize: 20 }}>{myCode}</b>{' '}
            <button className="btn small grey" onClick={() => { navigator.clipboard?.writeText(String(myCode)); toast('কোড কপি হয়েছে ✅'); }}>কপি</button></p>}
          <p className="muted">বন্ধুদের এই কোড দিন — তারা কোডটি ব্যবহার করলে দুজনেই পয়েন্ট পাবেন (নিয়ম সার্ভার অনুযায়ী)। পয়েন্টের টাকার মূল্য নেই, এটি শুধু উৎসাহের জন্য।</p>
          <div className="row">
            <input placeholder="বন্ধুর রেফারেল কোড" value={applyCode} onChange={(e) => setApplyCode(e.target.value)}
              style={{ flex: 1, minWidth: 150, textTransform: 'uppercase' }} />
            <button className="btn green" onClick={() => applyCode.trim()
              ? act(() => api('/bazaar10/referral/apply', 'POST', { code: applyCode.trim().toUpperCase() }),
                  'কোড ব্যবহার হয়েছে 🎉', () => { setApplyCode(''); data.load(); })
              : toast('কোড লিখুন')}>কোড ব্যবহার করুন</button>
          </div>
        </>}
    </div>
    <div className="card">
      <h3>🏪 লয়ালটি কার্ড (দোকানের স্ট্যাম্প)</h3>
      <p className="muted">পছন্দের দোকানের কার্ডে যোগ দিন — প্রতিবার কেনাকাটায় স্ট্যাম্প, পূর্ণ হলেই পুরস্কার।</p>
      {shops.loading && !shops.data ? <p className="muted">লোড হচ্ছে…</p>
        : shops.err ? <LoadErr err={shops.err} retry={shops.load} />
        : shopList.length === 0 ? <p className="muted">এখনো কোনো দোকান লয়ালটি কার্ড চালু করেনি।</p>
        : shopList.map((s: any) => {
          const need = Number(pick(s, 'stamps_needed', 'target_stamps') || 10);
          const have = Number(pick(s, 'my_stamps', 'stamps') || 0);
          return <div key={s.id} className="p10-item">
            <b>{s.name}</b>
            <div className="muted">{s.description || ''}{s.reward ? ' · পুরস্কার: ' + s.reward : ''}</div>
            <div className="p10-stamps">{Array.from({ length: Math.min(need, 20) }).map((_, i) => (
              <span key={i} className={i < have ? 'on' : ''}>{i < have ? '⭐' : '☆'}</span>))}</div>
            <div className="row">
              <span className="pill">{bn(have)}/{bn(need)} স্ট্যাম্প</span>
              {!s.joined
                ? <button className="btn small green" onClick={() =>
                    act(() => api(`/bazaar10/loyalty/${s.id}/join`, 'POST', {}), 'কার্ডে যোগ দিয়েছেন ✅', shops.load)}>যোগ দিন</button>
                : <button className="btn small" onClick={() =>
                    act(() => api(`/bazaar10/loyalty/${s.id}/stamp`, 'POST', {}), 'স্ট্যাম্প পড়েছে ⭐', shops.load)}>⭐ স্ট্যাম্প নিন</button>}
            </div>
          </div>;
        })}
      <h3 style={{ marginTop: 16 }}>➕ আমার দোকানের লয়ালটি কার্ড চালু করুন</h3>
      <div className="p10-formgrid">
        <input placeholder="দোকানের নাম" value={shopF.name} onChange={(e) => setShopF({ ...shopF, name: e.target.value })} />
        <input placeholder="পুরস্কার (যেমন: ১০ স্ট্যাম্পে ১টা ফ্রি চা)" value={shopF.reward} onChange={(e) => setShopF({ ...shopF, reward: e.target.value })} />
        <input type="number" placeholder="কয়টা স্ট্যাম্প লাগবে" value={shopF.stamps_needed} onChange={(e) => setShopF({ ...shopF, stamps_needed: e.target.value })} />
        <input placeholder="বিবরণ (ঐচ্ছিক)" value={shopF.description} onChange={(e) => setShopF({ ...shopF, description: e.target.value })} />
      </div>
      <button className="btn" onClick={() => shopF.name.trim()
        ? act(() => api('/bazaar10/loyalty', 'POST', { ...shopF, stamps_needed: Number(shopF.stamps_needed) || 10 }),
            'লয়ালটি কার্ড চালু হয়েছে 🏪', () => { setShopF({ name: '', description: '', stamps_needed: '10', reward: '' }); shops.load(); })
        : toast('দোকানের নাম দিন')}>চালু করুন</button>
    </div>
  </div>;
}
export function Bazaar10View({ me, go }: any) {
  const [tab, setTab] = useState('auction');
  return <div>
    <Head icon="🔨" title="নিলাম ও অফার" sub="নিলামে ডাক দিন, দলবেঁধে কিনুন, কুপনে ছাড় নিন, রেফারেলে পয়েন্ট জমান।"
      tabs={[['auction', '🔨 নিলাম'], ['groupbuy', '👥 দলবেঁধে কেনা'], ['coupon', '🎟 কুপন'], ['referral', '🎁 রেফারেল ও লয়ালটি']]}
      tab={tab} set={setTab} />
    {tab === 'auction' && <AuctionsTab me={me} go={go} />}
    {tab === 'groupbuy' && <GroupBuyTab me={me} go={go} />}
    {tab === 'coupon' && <CouponsTab me={me} go={go} />}
    {tab === 'referral' && <ReferralTab me={me} go={go} />}
  </div>;
}

/* ================= 🧩 খেলা ও বই ================= */
async function submitScore(me: any, game: string, score: number, extra?: any) {
  if (!me) { toast('স্কোর সেভ করতে লগইন করুন — খেলা এমনিতেই চলবে'); return; }
  try { await api('/games10/score', 'POST', { game, score, ...extra }); toast('স্কোর সেভ হয়েছে 🏆'); }
  catch (e) { errMsg(e); }
}
function Leaderboard({ game }: { game: string }) {
  const data = useLoad('/games10/leaderboard?game=' + game, [game]);
  const list = arr(data.data, 'leaderboard', 'scores', 'items');
  return <div style={{ marginTop: 12 }}>
    <h3>🏆 সেরাদের তালিকা</h3>
    {data.loading && !data.data ? <p className="muted">লোড হচ্ছে…</p>
      : data.err ? <p className="muted">তালিকা আনা যায়নি ({data.err})।</p>
      : list.length === 0 ? <p className="muted">এখনো কেউ স্কোর জমা দেয়নি — প্রথম হোন!</p>
      : list.slice(0, 10).map((s: any, i: number) => (
        <div key={s.id || i} className="p10-row">
          <span className="p10-rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : bn(i + 1)}</span>
          <div style={{ flex: 1, minWidth: 0 }}><b>{pick(s, 'name', 'user_name', 'player') || 'খেলোয়াড়'}</b>
            <div className="muted">{dt(s.created_at)}</div></div>
          <b>{bn(pick(s, 'score', 'points'))}</b>
        </div>))}
  </div>;
}
/* ---- সুডোকু ---- */
function makeSudoku(removeCount: number): { puzzle: number[]; solution: number[] } {
  const base = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const shuffle = (a: number[]) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const nums = shuffle(base);
  const rows = shuffle([0, 1, 2]).flatMap((b) => shuffle([0, 1, 2]).map((r) => b * 3 + r));
  const cols = shuffle([0, 1, 2]).flatMap((b) => shuffle([0, 1, 2]).map((c) => b * 3 + c));
  const solution: number[] = [];
  for (const r of rows) for (const c of cols)
    solution.push(nums[(r * 3 + Math.floor(r / 3) + c) % 9]);
  const puzzle = [...solution];
  const idx = shuffle(Array.from({ length: 81 }, (_, i) => i));
  for (let i = 0; i < removeCount; i++) puzzle[idx[i]] = 0;
  return { puzzle, solution };
}
function SudokuGame({ me }: any) {
  const [level, setLevel] = useState('easy');
  const [game, setGame] = useState(() => makeSudoku(36));
  const [cells, setCells] = useState<number[]>(game.puzzle);
  const [sel, setSel] = useState(-1);
  const [secs, setSecs] = useState(0);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [done]);
  const newGame = (lv: string) => {
    setLevel(lv);
    const g = makeSudoku(lv === 'easy' ? 36 : lv === 'medium' ? 46 : 54);
    setGame(g); setCells(g.puzzle); setSel(-1); setSecs(0); setDone(false); setMsg('');
  };
  const setNum = (n: number) => {
    if (sel < 0 || game.puzzle[sel] !== 0 || done) return;
    const next = [...cells]; next[sel] = n; setCells(next);
  };
  const check = async () => {
    const empty = cells.filter((c) => c === 0).length;
    const wrong = cells.filter((c, i) => c !== 0 && c !== game.solution[i]).length;
    if (empty > 0) { setMsg(`আরও ${bn(empty)}টি ঘর খালি আছে${wrong ? ', ভুল আছে ' + bn(wrong) + 'টি' : ''}।`); return; }
    if (wrong > 0) { setMsg(`❌ ${bn(wrong)}টি ঘর ভুল হয়েছে — আবার দেখুন।`); return; }
    setDone(true);
    const score = Math.max(10, (level === 'easy' ? 300 : level === 'medium' ? 500 : 800) - secs);
    setMsg(`🎉 অভিনন্দন! ${bn(Math.floor(secs / 60))} মিনিট ${bn(secs % 60)} সেকেন্ডে শেষ — স্কোর ${bn(score)}`);
    await submitScore(me, 'sudoku', score, { level, seconds: secs });
  };
  return <div>
    <div className="row">
      <Chips items={[['easy', 'সহজ'], ['medium', 'মাঝারি'], ['hard', 'কঠিন']]} value={level} set={newGame} />
      <span className="pill">⏱ {bn(Math.floor(secs / 60))}:{String(secs % 60).padStart(2, '0')}</span>
      <button className="btn small grey" onClick={() => newGame(level)}>🆕 নতুন খেলা</button>
    </div>
    <p className="muted">প্রতিটি সারি, কলাম ও ৩×৩ বাক্সে ১–৯ একবার করে বসান। খালি ঘরে চাপ দিয়ে নিচের সংখ্যা বেছে নিন।</p>
    <div className="p10-sudoku">
      {cells.map((c, i) => {
        const r = Math.floor(i / 9), col = i % 9;
        const given = game.puzzle[i] !== 0;
        return <button key={i} onClick={() => setSel(i)}
          className={'p10-sucell' + (given ? ' given' : '') + (sel === i ? ' sel' : '')
            + (col % 3 === 2 && col !== 8 ? ' br' : '') + (r % 3 === 2 && r !== 8 ? ' bb' : '')}>
          {c ? bn(c) : ''}
        </button>;
      })}
    </div>
    <div className="p10-numpad">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
        <button key={n} className="btn grey" onClick={() => setNum(n)}>{bn(n)}</button>))}
      <button className="btn grey" onClick={() => setNum(0)}>⌫ মুছুন</button>
      <button className="btn green" style={{ gridColumn: 'span 4' }} onClick={check}>✅ উত্তর মিলিয়ে দেখুন</button>
    </div>
    {msg && <p><b>{msg}</b></p>}
  </div>;
}
/* ---- বাংলা শব্দ খেলা ---- */
const WORDS: [string, string][] = [
  ['বাংলাদেশ', 'আমাদের দেশ'], ['নদী', 'পানি বয়ে যায়'], ['স্কুল', 'পড়ার জায়গা'],
  ['বই', 'পড়ার জিনিস'], ['মাছ', 'পানিতে থাকে'], ['ধান', 'মাঠের ফসল'],
  ['আকাশ', 'মাথার উপরে'], ['বৃষ্টি', 'মেঘ থেকে পড়ে'], ['সূর্য', 'দিনে আলো দেয়'],
  ['চাঁদ', 'রাতে ওঠে'], ['ফুল', 'বাগানে ফোটে'], ['পাখি', 'আকাশে ওড়ে'],
  ['নৌকা', 'নদীতে চলে'], ['গ্রাম', 'শহরের বাইরে'], ['বাজার', 'কেনাকাটার জায়গা'],
  ['মসজিদ', 'নামাজের জায়গা'], ['সীমান্ত', 'দেশের সীমানা'], ['খবর', 'সংবাদ'],
  ['বন্ধু', 'কাছের মানুষ'], ['পরিবার', 'আপনজন'], ['সকাল', 'দিনের শুরু'],
  ['সন্ধ্যা', 'দিনের শেষভাগ'], ['শীত', 'ঠান্ডার ঋতু'], ['গরম', 'উষ্ণ আবহাওয়া'],
];
function WordGame({ me }: any) {
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [guess, setGuess] = useState('');
  const [msg, setMsg] = useState('');
  const [order] = useState(() => [...WORDS].sort(() => Math.random() - 0.5));
  const cur = order[round % order.length];
  const scrambled = React.useMemo(() => {
    const chars = [...cur[0]];
    let s = chars;
    for (let tries = 0; tries < 12 && s.join('') === cur[0]; tries++)
      s = [...chars].sort(() => Math.random() - 0.5);
    return s.join(' ');
  }, [round]);
  const submit = async () => {
    if (guess.trim() === cur[0]) {
      const ns = score + 10;
      setScore(ns); setMsg('🎉 ঠিক হয়েছে! +১০ পয়েন্ট');
      setGuess(''); setRound(round + 1);
      if ((round + 1) % 5 === 0) await submitScore(me, 'word', ns, { rounds: round + 1 });
    } else setMsg('❌ মিলল না — ইঙ্গিত দেখে আবার চেষ্টা করুন।');
  };
  return <div>
    <p className="muted">এলোমেলো অক্ষর সাজিয়ে সঠিক বাংলা শব্দটি বানান।</p>
    <div className="row"><span className="pill">রাউন্ড {bn(round + 1)}</span>
      <span className="pill">⭐ স্কোর {bn(score)}</span></div>
    <div className="p10-word">{scrambled}</div>
    <p className="muted" style={{ textAlign: 'center' }}>💡 ইঙ্গিত: {cur[1]}</p>
    <div className="row">
      <input placeholder="শব্দটি লিখুন" value={guess} onChange={(e) => setGuess(e.target.value)}
        style={{ flex: 1, minWidth: 150 }} onKeyDown={(e) => e.key === 'Enter' && submit()} />
      <button className="btn green" onClick={submit}>জমা দিন</button>
      <button className="btn grey" onClick={() => { setMsg('উত্তর ছিল: ' + cur[0]); setGuess(''); setRound(round + 1); }}>ছেড়ে দিন</button>
    </div>
    {msg && <p><b>{msg}</b></p>}
    <p className="muted">প্রতি ৫ রাউন্ড শেষে স্কোর সেভ হয় (লগইন থাকলে)।</p>
  </div>;
}
/* ---- মেমোরি ম্যাচ ---- */
function MemoryGame({ me }: any) {
  const EMOJIS = ['🐟', '🌾', '🚣', '🕌', '🌙', '⭐', '🍚', '🎣'];
  const [deck, setDeck] = useState<string[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [secs, setSecs] = useState(0);
  const started = deck.length > 0 && matched.length < deck.length;
  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [started]);
  const start = () => {
    setDeck([...EMOJIS, ...EMOJIS].sort(() => Math.random() - 0.5));
    setOpen([]); setMatched([]); setMoves(0); setSecs(0);
  };
  useEffect(() => { start(); }, []);
  const flip = async (i: number) => {
    if (open.includes(i) || matched.includes(i) || open.length === 2) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length === 2) {
      setMoves(moves + 1);
      if (deck[next[0]] === deck[next[1]]) {
        const nm = [...matched, ...next];
        setMatched(nm); setOpen([]);
        if (nm.length === deck.length) {
          const score = Math.max(10, 400 - (moves + 1) * 5 - secs);
          toast('🎉 সব জোড়া মিলেছে! স্কোর ' + bn(score));
          await submitScore(me, 'memory', score, { moves: moves + 1, seconds: secs });
        }
      } else setTimeout(() => setOpen([]), 800);
    }
  };
  return <div>
    <div className="row">
      <span className="pill">চাল {bn(moves)}</span>
      <span className="pill">⏱ {bn(secs)} সেকেন্ড</span>
      <span className="pill">মিলেছে {bn(matched.length / 2)}/{bn(EMOJIS.length)} জোড়া</span>
      <button className="btn small grey" onClick={start}>🆕 নতুন খেলা</button>
    </div>
    <p className="muted">কার্ড উল্টে একই ছবির জোড়া মেলান — কম চালে শেষ করলেই বেশি স্কোর।</p>
    <div className="p10-memory">
      {deck.map((e, i) => {
        const show = open.includes(i) || matched.includes(i);
        return <button key={i} className={'p10-memcard' + (matched.includes(i) ? ' matched' : '')} onClick={() => flip(i)}>
          {show ? e : '❓'}
        </button>;
      })}
    </div>
    {matched.length === deck.length && deck.length > 0 && <p><b>🎉 অভিনন্দন! {bn(moves)} চালে, {bn(secs)} সেকেন্ডে শেষ।</b></p>}
  </div>;
}
/* ---- গণিত যুদ্ধ ---- */
function MathGame({ me }: any) {
  const [playing, setPlaying] = useState(false);
  const [left, setLeft] = useState(60);
  const [q, setQ] = useState<{ text: string; ans: number } | null>(null);
  const [input, setInput] = useState('');
  const [score, setScore] = useState(0);
  const [wrong, setWrong] = useState(0);
  const nextQ = () => {
    const ops = ['+', '-', '×'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let a = 2 + Math.floor(Math.random() * (op === '×' ? 12 : 90));
    let b = 2 + Math.floor(Math.random() * (op === '×' ? 12 : 90));
    if (op === '-' && b > a) [a, b] = [b, a];
    const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    setQ({ text: `${bn(a)} ${op} ${bn(b)} = ?`, ans });
    setInput('');
  };
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setLeft((s) => {
      if (s <= 1) {
        setPlaying(false);
        submitScore(me, 'math', score, { wrong });
        return 0;
      }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [playing, score, wrong]);
  const start = () => { setScore(0); setWrong(0); setLeft(60); setPlaying(true); nextQ(); };
  const answer = () => {
    if (!q || input === '') return;
    if (Number(input) === q.ans) setScore(score + 10);
    else { setWrong(wrong + 1); toast('❌ ভুল — সঠিক উত্তর ' + bn(q.ans)); }
    nextQ();
  };
  return <div>
    <p className="muted">৬০ সেকেন্ডে যত বেশি পারুন অঙ্কের উত্তর দিন — প্রতিটি ঠিক উত্তরে ১০ পয়েন্ট।</p>
    <div className="row">
      <span className="pill">⏱ {bn(left)} সেকেন্ড</span>
      <span className="pill">⭐ স্কোর {bn(score)}</span>
      <span className="pill">ভুল {bn(wrong)}</span>
      {!playing && <button className="btn green" onClick={start}>{left === 0 ? '🆕 আবার খেলুন' : '▶️ শুরু করুন'}</button>}
    </div>
    {playing && q && <>
      <div className="p10-word">{q.text}</div>
      <div className="row">
        <input type="number" inputMode="numeric" placeholder="উত্তর" value={input} autoFocus
          onChange={(e) => setInput(e.target.value)} style={{ flex: 1, minWidth: 130 }}
          onKeyDown={(e) => e.key === 'Enter' && answer()} />
        <button className="btn green" onClick={answer}>জমা দিন</button>
      </div>
    </>}
    {!playing && left === 0 && <p><b>🏁 সময় শেষ! স্কোর {bn(score)} (ভুল {bn(wrong)}টি)।</b></p>}
  </div>;
}
function GamesTab({ me }: any) {
  const [game, setGame] = useState('sudoku');
  return <div className="card">
    <h3>🎮 খেলা</h3>
    <Chips items={[['sudoku', '🔢 সুডোকু'], ['word', '🔤 বাংলা শব্দ'], ['memory', '🃏 মেমোরি ম্যাচ'], ['math', '➗ গণিত যুদ্ধ']]}
      value={game} set={setGame} />
    {game === 'sudoku' && <SudokuGame me={me} />}
    {game === 'word' && <WordGame me={me} />}
    {game === 'memory' && <MemoryGame me={me} />}
    {game === 'math' && <MathGame me={me} />}
    <Leaderboard game={game} />
  </div>;
}
/* ---- নিজের বই ---- */
function EbooksTab({ me, go }: any) {
  const list = useLoad('/books10', []);
  const [f, setF] = useState({ title: '', description: '', chapter_title: '', chapter_body: '' });
  const [reading, setReading] = useState<any>(null);
  const [chapIdx, setChapIdx] = useState(0);
  const [addChap, setAddChap] = useState({ title: '', body: '' });
  const items = arr(list.data, 'books', 'items');
  const open = async (b: any) => {
    const r = await act(() => api('/books10/' + b.id), '');
    const book = r?.book || r || b;
    setReading({ ...b, ...book, chapters: arr(r, 'chapters').length ? arr(r, 'chapters') : arr(book, 'chapters') });
    setChapIdx(0);
  };
  if (reading) {
    const chapters = arr(reading, 'chapters');
    const ch = chapters[chapIdx];
    return <div className="card">
      <button className="btn small grey" onClick={() => setReading(null)}>⬅ সব বই</button>
      <h2 style={{ marginTop: 10 }}>📖 {reading.title}</h2>
      <p className="muted">{reading.author_name ? 'লেখক: ' + reading.author_name + ' · ' : ''}{bn(chapters.length)}টি অধ্যায়</p>
      {reading.description && <p>{reading.description}</p>}
      {chapters.length === 0 ? <p className="muted">এই বইয়ে এখনো কোনো অধ্যায় নেই।</p> : <>
        <Chips items={chapters.map((c: any, i: number) => [String(i), bn(i + 1) + '. ' + (c.title || 'অধ্যায়')] as [string, string])}
          value={String(chapIdx)} set={(v) => setChapIdx(Number(v))} />
        <h3>{ch?.title || 'অধ্যায় ' + bn(chapIdx + 1)}</h3>
        <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9 }}>{pick(ch || {}, 'body', 'content', 'text') || ''}</p>
        <div className="row">
          <button className="btn small grey" disabled={chapIdx === 0} onClick={() => setChapIdx(chapIdx - 1)}>⬅ আগের অধ্যায়</button>
          <button className="btn small" disabled={chapIdx >= chapters.length - 1} onClick={() => setChapIdx(chapIdx + 1)}>পরের অধ্যায় ➡</button>
        </div>
      </>}
      {me && (reading.author_id === me.id || reading.mine) && <div style={{ marginTop: 16 }}>
        <h3>➕ নতুন অধ্যায় যোগ করুন</h3>
        <input placeholder="অধ্যায়ের নাম" value={addChap.title} onChange={(e) => setAddChap({ ...addChap, title: e.target.value })} />
        <textarea placeholder="অধ্যায়ের লেখা…" value={addChap.body} onChange={(e) => setAddChap({ ...addChap, body: e.target.value })}
          style={{ minHeight: 140 }} />
        <button className="btn" onClick={() => addChap.body.trim()
          ? act(() => api(`/books10/${reading.id}/chapters`, 'POST', addChap), 'অধ্যায় যোগ হয়েছে ✅',
              () => { setAddChap({ title: '', body: '' }); open(reading); })
          : toast('অধ্যায়ের লেখা দিন')}>অধ্যায় প্রকাশ করুন</button>
      </div>}
    </div>;
  }
  return <div>
    <div className="card">
      <h3>📚 সবার লেখা বই</h3>
      {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
        : list.err ? <LoadErr err={list.err} retry={list.load} />
        : items.length === 0 ? <p className="muted">এখনো কেউ বই প্রকাশ করেননি — প্রথম বইটি আপনারই হোক!</p>
        : <div className="menugrid">{items.map((b: any) => (
            <button key={b.id} className="p10-bookcard" onClick={() => open(b)}>
              <span style={{ fontSize: 34 }}>📖</span>
              <b>{b.title}</b>
              <span className="muted">{b.author_name || ''}{pick(b, 'chapter_count', 'chapters_count') !== undefined
                ? ' · ' + bn(pick(b, 'chapter_count', 'chapters_count')) + ' অধ্যায়' : ''}</span>
            </button>))}</div>}
    </div>
    <div className="card">
      <h3>✍️ নিজের বই প্রকাশ করুন</h3>
      <input placeholder="বইয়ের নাম" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <input placeholder="বই সম্পর্কে এক লাইন" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <input placeholder="প্রথম অধ্যায়ের নাম" value={f.chapter_title} onChange={(e) => setF({ ...f, chapter_title: e.target.value })} />
      <textarea placeholder="প্রথম অধ্যায়ের লেখা…" value={f.chapter_body} onChange={(e) => setF({ ...f, chapter_body: e.target.value })}
        style={{ minHeight: 140 }} />
      <button className="btn green" onClick={async () => {
        if (!me) { toast('বই প্রকাশ করতে আগে লগইন করুন'); go('auth'); return; }
        if (!f.title.trim()) { toast('বইয়ের নাম দিন'); return; }
        const r = await act(() => api('/books10', 'POST', {
          title: f.title, description: f.description,
          chapters: f.chapter_body.trim() ? [{ title: f.chapter_title || 'প্রথম অধ্যায়', body: f.chapter_body }] : undefined,
          chapter_title: f.chapter_title, chapter_body: f.chapter_body,
        }), 'বই প্রকাশ হয়েছে 📚', list.load);
        if (r) setF({ title: '', description: '', chapter_title: '', chapter_body: '' });
      }}>📚 বই প্রকাশ করুন</button>
    </div>
  </div>;
}
/* ---- মজা ---- */
function FunTab({ me, go }: any) {
  const [kind, setKind] = useState('joke');
  const list = useLoad('/fun10?kind=' + kind, [kind]);
  const [body, setBody] = useState('');
  const items = arr(list.data, 'items', 'posts', 'fun');
  return <div className="card">
    <h3>😂 মজার আসর</h3>
    <Chips items={[['joke', '😂 কৌতুক'], ['proverb', '📜 প্রবাদ'], ['comic', '🎨 কমিকস']]} value={kind} set={setKind} />
    {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
      : list.err ? <LoadErr err={list.err} retry={list.load} />
      : items.length === 0 ? <p className="muted">এখনো কিছু নেই — প্রথমটি আপনিই লিখুন!</p>
      : items.map((p: any, i: number) => (
        <div key={p.id || i} className="p10-item">
          {p.image_url && <img className="post-media" loading="lazy" src={p.image_url} alt="" />}
          <p style={{ whiteSpace: 'pre-wrap', fontSize: 16 }}>{pick(p, 'body', 'text', 'content')}</p>
          <div className="muted">{p.author_name ? '— ' + p.author_name + ' · ' : ''}{dOnly(p.created_at)}
            {pick(p, 'like_count', 'likes') !== undefined ? ' · ❤️ ' + bn(pick(p, 'like_count', 'likes')) : ''}</div>
          {me && p.id && <button className="btn small grey" onClick={() =>
            act(() => api(`/fun10/${p.id}/like`, 'POST', {}), '❤️ ভালো লেগেছে', list.load)}>❤️ ভালো লেগেছে</button>}
        </div>))}
    <h3 style={{ marginTop: 16 }}>✍️ {kind === 'joke' ? 'কৌতুক' : kind === 'proverb' ? 'প্রবাদ' : 'কমিকসের গল্প'} লিখুন</h3>
    <textarea placeholder={kind === 'joke' ? 'মজার কৌতুকটি লিখুন…' : kind === 'proverb' ? 'প্রবাদটি লিখুন…' : 'কমিকসের গল্প/সংলাপ লিখুন…'}
      value={body} onChange={(e) => setBody(e.target.value)} />
    <button className="btn green" onClick={() => {
      if (!me) { toast('লিখতে আগে লগইন করুন'); go('auth'); return; }
      if (!body.trim()) { toast('আগে লিখুন'); return; }
      act(() => api('/fun10', 'POST', { kind, body }), 'প্রকাশ হয়েছে 🎉', () => { setBody(''); list.load(); });
    }}>প্রকাশ করুন</button>
  </div>;
}
/* ---- ওয়ালপেপার ও অডিও ---- */
function WallpaperAudioTab() {
  const [grad, setGrad] = useState(0);
  const [text, setText] = useState('জাগো সীমান্ত');
  const [sub, setSub] = useState('সত্যের সন্ধানে, মানুষের পাশে।');
  const [photo, setPhoto] = useState('');
  const cvRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => { draw(); }, [grad, text, sub, photo]);
  const draw = async () => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = cv.getContext('2d')!;
    const W = cv.width, H = cv.height;
    if (photo) {
      try { drawCover(ctx, await loadImg(photo), 0, 0, W, H); }
      catch { paintGradient(ctx, W, H, GRADIENTS[grad]); }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
    } else paintGradient(ctx, W, H, GRADIENTS[grad]);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = '900 110px "Noto Sans Bengali", sans-serif';
    let y = H * 0.42;
    for (const line of wrapLines(ctx, text, W - 140).slice(0, 4)) { ctx.fillText(line, W / 2, y); y += 130; }
    ctx.font = '400 52px "Noto Sans Bengali", sans-serif';
    for (const line of wrapLines(ctx, sub, W - 160).slice(0, 3)) { ctx.fillText(line, W / 2, y + 30); y += 70; }
  };
  // অডিও এডিটর
  const [audioName, setAudioName] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [volume, setVolume] = useState(100);
  const [fade, setFade] = useState(true);
  const [busy, setBusy] = useState(false);
  const bufRef = useRef<AudioBuffer | null>(null);
  const loadAudio = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AC();
      const buf = await ctx.decodeAudioData(await file.arrayBuffer());
      bufRef.current = buf;
      setAudioName(file.name);
      setAudioUrl(URL.createObjectURL(file));
      setDuration(buf.duration);
      setTrim({ start: 0, end: Math.min(30, Math.floor(buf.duration)) });
      toast('অডিও তৈরি 🎵 এখন কাটুন');
    } catch { toast('এই অডিও ফাইলটি পড়া যায়নি — MP3/WAV চেষ্টা করুন'); }
    setBusy(false);
  };
  const exportWav = async () => {
    const buf = bufRef.current;
    if (!buf) { toast('আগে অডিও ফাইল বেছে নিন'); return; }
    const start = Math.max(0, trim.start), end = Math.min(buf.duration, trim.end || buf.duration);
    if (end <= start) { toast('শেষের সময় শুরুর চেয়ে বড় হতে হবে'); return; }
    setBusy(true);
    try {
      const len = Math.ceil((end - start) * buf.sampleRate);
      const off = new OfflineAudioContext(buf.numberOfChannels, len, buf.sampleRate);
      const src = off.createBufferSource(); src.buffer = buf;
      const gain = off.createGain();
      const vol = volume / 100;
      if (fade) {
        gain.gain.setValueAtTime(0, 0);
        gain.gain.linearRampToValueAtTime(vol, Math.min(1, end - start));
        gain.gain.setValueAtTime(vol, Math.max(0, end - start - 1));
        gain.gain.linearRampToValueAtTime(0, end - start);
      } else gain.gain.value = vol;
      src.connect(gain); gain.connect(off.destination);
      src.start(0, start, end - start);
      const rendered = await off.startRendering();
      downloadBlob(bufferToWav(rendered), 'jago-ringtone.wav');
      toast('রিংটোন ডাউনলোড হচ্ছে ⬇️');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <div className="card">
      <h3>🖼 ওয়ালপেপার বানান</h3>
      <div className="p10-formgrid">
        <input placeholder="বড় লেখা" value={text} onChange={(e) => setText(e.target.value)} />
        <input placeholder="ছোট লেখা" value={sub} onChange={(e) => setSub(e.target.value)} />
      </div>
      <div className="row">
        <label className="btn small grey" style={{ display: 'inline-block' }}>🖼 নিজের ছবি দিন
          <input type="file" accept="image/*" style={{ display: 'none' }}
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await fileDataUrl(f)); }} /></label>
        {photo && <button className="btn small grey" onClick={() => setPhoto('')}>ছবি বাদ দিন</button>}
        <span className="muted">রং:</span>
        {GRADIENTS.map((g, i) => (
          <button key={g[0]} title={g[0]} aria-label={g[0]} onClick={() => { setGrad(i); setPhoto(''); }}
            className="p10-swatch" style={{ background: `linear-gradient(135deg,${g[1]},${g[2]})`, outline: grad === i && !photo ? '3px solid var(--accent)' : 'none' }} />))}
      </div>
      <canvas ref={cvRef} width={1080} height={1920} className="p10-canvas p10-wallpaper" />
      <button className="btn" style={{ marginTop: 10 }} onClick={() => downloadCanvas(cvRef.current, 'jago-wallpaper.png')}>
        ⬇️ ওয়ালপেপার ডাউনলোড (1080×1920)</button>
    </div>
    <div className="card">
      <h3>🎵 রিংটোন / অডিও কাটুন</h3>
      <p className="muted">গান বা অডিওর পছন্দের অংশ কেটে রিংটোন বানান — সব কাজ ফোনেই হয়, ফাইল কোথাও পাঠানো হয় না।</p>
      <label className="btn" style={{ display: 'inline-block' }}>🎵 অডিও ফাইল বেছে নিন
        <input type="file" accept="audio/*" style={{ display: 'none' }} onChange={(e) => loadAudio(e.target.files?.[0])} /></label>
      {audioUrl && <>
        <p className="muted">{audioName} · মোট {bn(Math.floor(duration / 60))} মিনিট {bn(Math.floor(duration % 60))} সেকেন্ড</p>
        <audio controls src={audioUrl} style={{ width: '100%' }} />
        <div className="p10-formgrid">
          <div><label className="muted">শুরু (সেকেন্ড)</label>
            <input type="number" min="0" value={trim.start} onChange={(e) => setTrim({ ...trim, start: Number(e.target.value) })} /></div>
          <div><label className="muted">শেষ (সেকেন্ড)</label>
            <input type="number" min="0" value={trim.end} onChange={(e) => setTrim({ ...trim, end: Number(e.target.value) })} /></div>
        </div>
        <label className="muted">শব্দের জোর: {bn(volume)}%</label>
        <input type="range" min={10} max={200} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
        <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={fade}
          onChange={(e) => setFade(e.target.checked)} /> শুরু-শেষে আস্তে আস্তে শব্দ বাড়া-কমা (fade)</label>
        <button className="btn green" disabled={busy} onClick={exportWav}>
          {busy ? 'তৈরি হচ্ছে…' : '⬇️ কাটা অংশ WAV ডাউনলোড'}</button>
      </>}
    </div>
  </div>;
}
function bufferToWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels, rate = buf.sampleRate, len = buf.length;
  const bytes = 44 + len * ch * 2;
  const ab = new ArrayBuffer(bytes);
  const v = new DataView(ab);
  const wstr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  wstr(0, 'RIFF'); v.setUint32(4, bytes - 8, true); wstr(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  wstr(36, 'data'); v.setUint32(40, len * ch * 2, true);
  const chans: Float32Array[] = [];
  for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, chans[c][i]));
    v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return new Blob([ab], { type: 'audio/wav' });
}
export function PlayRead10View({ me, go }: any) {
  const [tab, setTab] = useState('games');
  return <div>
    <Head icon="🧩" title="খেলা ও বই" sub="সুডোকু, বাংলা শব্দ খেলা, মেমোরি, গণিত যুদ্ধ — আর নিজের বই প্রকাশ ও পড়া।"
      tabs={[['games', '🎮 খেলা'], ['books', '📚 নিজের বই'], ['fun', '😂 মজা'], ['wall', '🖼 ওয়ালপেপার ও অডিও']]}
      tab={tab} set={setTab} />
    {tab === 'games' && <GamesTab me={me} />}
    {tab === 'books' && <EbooksTab me={me} go={go} />}
    {tab === 'fun' && <FunTab me={me} go={go} />}
    {tab === 'wall' && <WallpaperAudioTab />}
  </div>;
}

/* ================= 🌍 চাকরি ও অফলাইন ================= */
const ExtBtn = ({ href, label }: { href: string; label: string }) => (
  <a className="btn small grey" href={href} target="_blank" rel="noreferrer"
    style={{ display: 'inline-block', margin: '4px 6px 4px 0' }}>{label} (সরকারি ওয়েবসাইট) ↗</a>
);
function AbroadJobsTab({ me, go }: any) {
  const list = useLoad('/jobs10/abroad', []);
  const [f, setF] = useState({ title: '', country: '', company: '', salary: '', description: '', contact: '' });
  const items = arr(list.data, 'jobs', 'items');
  return <div>
    <div className="card">
      <h3>✈️ বিদেশে চাকরি</h3>
      <p className="p10-note">⚠️ সাবধান: বিদেশে যাওয়ার আগে অবশ্যই BMET-এর ছাড়পত্র ও বৈধ ভিসা যাচাই করুন।
        অচেনা লোককে টাকা দেবেন না — সরকারি ওয়েবসাইটে নিয়োগকর্তা/এজেন্সি যাচাই করে তবেই এগোন।</p>
      {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
        : list.err ? <LoadErr err={list.err} retry={list.load} />
        : items.length === 0 ? <p className="muted">এখন কোনো বিদেশের চাকরির খবর নেই।</p>
        : items.map((j: any, i: number) => (
          <div key={j.id || i} className="p10-item">
            <b>{j.title}</b>
            <div className="muted">🌍 {j.country || ''}{j.company ? ' · ' + j.company : ''}
              {j.salary ? ' · বেতন: ' + j.salary : ''} · {dOnly(j.created_at)}</div>
            {j.description && <p style={{ whiteSpace: 'pre-wrap' }}>{j.description}</p>}
            {j.contact && <div className="muted">যোগাযোগ: {j.contact}</div>}
            {me && j.id && <button className="btn small green" onClick={() =>
              act(() => api(`/jobs10/abroad/${j.id}/apply`, 'POST', {}), 'আবেদন পাঠানো হয়েছে ✅')}>আবেদন করুন</button>}
          </div>))}
    </div>
    <div className="card">
      <h3>🧭 পাসপোর্ট ও ভিসার সরকারি গাইড</h3>
      <p className="muted">সব কাজ সরকারি ওয়েবসাইট থেকেই করুন — দালালের কাছে যাওয়ার দরকার নেই।</p>
      <div>
        <ExtBtn href="https://www.epassport.gov.bd" label="🛂 ই-পাসপোর্ট আবেদন" />
        <ExtBtn href="https://www.bmet.gov.bd" label="🧑‍💼 BMET (জনশক্তি ব্যুরো)" />
        <ExtBtn href="https://probashi.gov.bd" label="🌍 প্রবাসী কল্যাণ মন্ত্রণালয়" />
        <ExtBtn href="https://mofa.gov.bd" label="🏛 পররাষ্ট্র মন্ত্রণালয়" />
        <ExtBtn href="https://www.immigration.gov.bd" label="🛂 পাসপোর্ট অধিদপ্তর" />
      </div>
      <ol className="p10-steps">
        <li>প্রথমে ই-পাসপোর্টের ওয়েবসাইটে আবেদন করে পাসপোর্ট বানান।</li>
        <li>BMET-তে নিবন্ধন করুন ও প্রশিক্ষণ/ব্রিফিং শেষ করুন।</li>
        <li>বৈধ রিক্রুটিং এজেন্সি বা সরকারি BOESL-এর মাধ্যমে কাজ খুঁজুন।</li>
        <li>ভিসা ও চুক্তিপত্র যাচাই করে BMET ছাড়পত্র নিয়ে তবেই রওনা দিন।</li>
      </ol>
    </div>
    <div className="card">
      <h3>➕ চাকরির খবর দিন</h3>
      <div className="p10-formgrid">
        <input placeholder="কাজের নাম" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input placeholder="দেশ" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} />
        <input placeholder="কোম্পানি" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
        <input placeholder="বেতন" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} />
      </div>
      <textarea placeholder="বিবরণ (যোগ্যতা, সুযোগ-সুবিধা)" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <input placeholder="যোগাযোগ" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} />
      <button className="btn" onClick={() => {
        if (!me) { toast('খবর দিতে আগে লগইন করুন'); go('auth'); return; }
        if (!f.title.trim()) { toast('কাজের নাম দিন'); return; }
        act(() => api('/jobs10/abroad', 'POST', f), 'চাকরির খবর প্রকাশ হয়েছে ✅',
          () => { setF({ title: '', country: '', company: '', salary: '', description: '', contact: '' }); list.load(); });
      }}>প্রকাশ করুন</button>
    </div>
  </div>;
}
function NewsletterTab({ me }: any) {
  const [email, setEmail] = useState(me?.email || '');
  const [name, setName] = useState(me?.name || '');
  const [done, setDone] = useState(false);
  const staff = isStaff(me);
  const subs = useLoad(staff ? '/newsletter10/subscribers' : null, [me?.id]);
  const issues = useLoad(staff ? '/newsletter10/issues' : null, [me?.id]);
  const [issueF, setIssueF] = useState({ title: '', body: '' });
  const [sendNote, setSendNote] = useState('');
  const subList = arr(subs.data, 'subscribers', 'items');
  const issueList = arr(issues.data, 'issues', 'items');
  return <div>
    <div className="card">
      <h3>📬 নিউজলেটার</h3>
      <p className="muted">জাগো সীমান্তের গুরুত্বপূর্ণ খবর ইমেইলে পেতে সাবস্ক্রাইব করুন।</p>
      {done ? <p><b>✅ সাবস্ক্রাইব হয়েছে — ধন্যবাদ!</b></p> : <>
        <div className="p10-formgrid">
          <input placeholder="আপনার নাম" value={name} onChange={(e) => setName(e.target.value)} />
          <input type="email" placeholder="ইমেইল ঠিকানা" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button className="btn green" onClick={async () => {
          if (!/^\S+@\S+\.\S+$/.test(email.trim())) { toast('সঠিক ইমেইল দিন'); return; }
          const r = await act(() => api('/newsletter10/subscribe', 'POST', { email: email.trim(), name }), 'সাবস্ক্রাইব হয়েছে ✅');
          if (r) setDone(true);
        }}>📬 সাবস্ক্রাইব করুন</button>
      </>}
    </div>
    {staff && <div className="card">
      <h3>🛠 নিউজলেটার পরিচালনা (স্টাফ)</h3>
      <h3>👥 সাবস্ক্রাইবার ({bn(subList.length)} জন)</h3>
      {subs.err ? <LoadErr err={subs.err} retry={subs.load} />
        : subList.length === 0 ? <p className="muted">এখনো কেউ সাবস্ক্রাইব করেনি।</p>
        : subList.slice(0, 30).map((s: any, i: number) => (
          <div key={s.id || i} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{s.name || '—'}</b>
              <div className="muted">{s.email} · {dOnly(s.created_at)}</div></div>
          </div>))}
      <h3 style={{ marginTop: 16 }}>✍️ নতুন সংখ্যা লিখুন</h3>
      <input placeholder="সংখ্যার শিরোনাম" value={issueF.title} onChange={(e) => setIssueF({ ...issueF, title: e.target.value })} />
      <textarea placeholder="খবর ও লেখা…" value={issueF.body} onChange={(e) => setIssueF({ ...issueF, body: e.target.value })}
        style={{ minHeight: 140 }} />
      <button className="btn" onClick={() => issueF.title.trim()
        ? act(() => api('/newsletter10/issues', 'POST', issueF), 'সংখ্যা সেভ হয়েছে ✅',
            () => { setIssueF({ title: '', body: '' }); issues.load(); })
        : toast('শিরোনাম দিন')}>সংখ্যা সেভ করুন</button>
      <h3 style={{ marginTop: 16 }}>🗞 সেভ করা সংখ্যা</h3>
      {issues.err ? <LoadErr err={issues.err} retry={issues.load} />
        : issueList.length === 0 ? <p className="muted">এখনো কোনো সংখ্যা লেখা হয়নি।</p>
        : issueList.map((iss: any) => (
          <div key={iss.id} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{iss.title}</b>
              <div className="muted">{dt(iss.created_at)} · {iss.status === 'sent' ? 'পাঠানো হয়েছে' : 'খসড়া'}</div></div>
            <button className="btn small green" onClick={async () => {
              setSendNote('');
              try {
                const r = await api(`/newsletter10/issues/${iss.id}/send`, 'POST', {});
                if (r?.config_required || r?.status === 'config_required')
                  setSendNote('⚠️ ইমেইল পাঠানোর ব্যবস্থা (SMTP) এখনো চালু হয়নি — সংখ্যাটি সেভ আছে, ব্যবস্থা চালু হলেই পাঠানো যাবে। এখন পাঠানো হয়নি।');
                else { toast('নিউজলেটার পাঠানো হয়েছে 📬'); issues.load(); }
              } catch (e: any) {
                setSendNote('⚠️ পাঠানো যায়নি: ' + (e?.message || 'সমস্যা হয়েছে') +
                  ' — ইমেইল পাঠানোর ব্যবস্থা (SMTP) চালু না থাকলে এমন হয়। সংখ্যাটি সেভ আছে।');
              }
            }}>📬 সবার কাছে পাঠান</button>
          </div>))}
      {sendNote && <p className="p10-note">{sendNote}</p>}
    </div>}
    {!staff && <p className="muted">নিউজলেটার লেখা ও পাঠানোর কাজ স্টাফরা করেন।</p>}
  </div>;
}
function OfflineTab({ me, go }: any) {
  const list = useLoad(me ? '/offline10' : null, [me?.id]);
  const [f, setF] = useState({ title: '', url: '' });
  const [cacheInfo, setCacheInfo] = useState('');
  const items = arr(list.data, 'items', 'downloads', 'offline');
  useEffect(() => {
    (async () => {
      try {
        if (!('caches' in window)) { setCacheInfo('এই ব্রাউজারে অফলাইন ক্যাশের সুবিধা নেই।'); return; }
        const keys = await caches.keys();
        let count = 0;
        for (const k of keys) count += (await (await caches.open(k)).keys()).length;
        setCacheInfo(keys.length
          ? `এই ফোনে ${bn(keys.length)}টি ক্যাশে মোট ${bn(count)}টি ফাইল জমা আছে — ইন্টারনেট ছাড়া সেগুলো খুলতে পারে।`
          : 'এই ফোনে এখনো অফলাইন ক্যাশ জমা হয়নি — সাইট কিছুক্ষণ ব্যবহার করলে জমতে শুরু করবে।');
      } catch { setCacheInfo('ক্যাশের তথ্য পড়া যায়নি।'); }
    })();
  }, []);
  if (!me) return <LoginNote go={go} text="অফলাইন ডাউনলোডের তালিকা আপনার নিজের — দেখতে আগে লগইন করুন।" />;
  return <div className="card">
    <h3>⬇️ অফলাইন ডাউনলোড</h3>
    <p className="muted">পরে পড়ার জন্য খবর/পেজের লিংক এখানে জমিয়ে রাখুন।</p>
    <p className="p10-note">ℹ️ সৎ কথা: এই তালিকা শুধু লিংক জমিয়ে রাখে। ইন্টারনেট ছাড়া পেজ খোলা নির্ভর করে
      ফোনের ব্রাউজার ক্যাশের উপর (সার্ভিস ওয়ার্কার) — সব পেজ অফলাইনে খুলবেই এমন নিশ্চয়তা নেই। {cacheInfo}</p>
    <div className="p10-formgrid">
      <input placeholder="নাম (যেমন: আজকের প্রধান খবর)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <input placeholder="লিংক (https://…)" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
    </div>
    <div className="row">
      <button className="btn" onClick={() => f.url.trim()
        ? act(() => api('/offline10', 'POST', { title: f.title || f.url, url: f.url.trim() }), 'তালিকায় যোগ হয়েছে ⬇️',
            () => { setF({ title: '', url: '' }); list.load(); })
        : toast('লিংক দিন')}>➕ তালিকায় রাখুন</button>
      <button className="btn grey" onClick={() =>
        act(() => api('/offline10', 'POST', { title: document.title || 'জাগো সীমান্ত', url: window.location.href }),
          'এই পেজটি তালিকায় রাখা হয়েছে ⬇️', list.load)}>এই পেজটি রাখুন</button>
    </div>
    {list.loading && !list.data ? <p className="muted">লোড হচ্ছে…</p>
      : list.err ? <LoadErr err={list.err} retry={list.load} />
      : items.length === 0 ? <p className="muted" style={{ marginTop: 10 }}>তালিকা খালি।</p>
      : items.map((it: any, i: number) => (
        <div key={it.id || i} className="p10-row">
          <div style={{ flex: 1, minWidth: 0 }}><b>{it.title || it.url}</b>
            <div className="muted" style={{ wordBreak: 'break-all' }}>{it.url} · {dOnly(it.created_at)}</div></div>
          <a className="btn small green" href={it.url} target="_blank" rel="noreferrer">খুলুন ↗</a>
          <button className="btn small grey" onClick={() =>
            act(() => api('/offline10/' + it.id, 'DELETE'), 'বাদ দেওয়া হয়েছে', list.load)}>🗑</button>
        </div>))}
  </div>;
}
function SeoTab() {
  const origin = window.location.origin;
  const links: [string, string, string][] = [
    ['📡 RSS ফিড', '/rss.xml', 'খবরের RSS — অন্য অ্যাপ/ওয়েবসাইটে খবর নেওয়ার জন্য'],
    ['🗺 সাইটম্যাপ', '/sitemap.xml', 'গুগলের জন্য সব পেজের তালিকা'],
  ];
  return <div className="card">
    <h3>🔎 SEO ও RSS</h3>
    <p className="muted">গুগলে খুঁজে পাওয়া ও খবর ছড়িয়ে দেওয়ার লিংকগুলো এখানে।</p>
    {links.map(([label, path, desc]) => (
      <div key={path} className="p10-row">
        <div style={{ flex: 1, minWidth: 0 }}><b>{label}</b>
          <div className="muted">{desc}</div>
          <div className="muted" style={{ wordBreak: 'break-all' }}>{origin + path}</div></div>
        <a className="btn small green" href={path} target="_blank" rel="noreferrer">খুলুন ↗</a>
        <button className="btn small grey" onClick={() => { navigator.clipboard?.writeText(origin + path); toast('লিংক কপি হয়েছে ✅'); }}>কপি</button>
      </div>))}
    <p className="muted">গুগল সার্চ কনসোলে সাইটম্যাপ জমা দিলে খবর গুগলে আসতে সুবিধা হয় — আসতে কয়েক দিন থেকে কয়েক সপ্তাহ লাগতে পারে, প্রথমে আসার নিশ্চয়তা কেউ দিতে পারে না।</p>
  </div>;
}
export function More10View({ me, go }: any) {
  const [tab, setTab] = useState('abroad');
  return <div>
    <Head icon="🌍" title="চাকরি ও অফলাইন" sub="বিদেশে চাকরি ও পাসপোর্ট-ভিসা গাইড, নিউজলেটার, অফলাইন তালিকা আর SEO/RSS।"
      tabs={[['abroad', '✈️ বিদেশে চাকরি'], ['newsletter', '📬 নিউজলেটার'], ['offline', '⬇️ অফলাইন'], ['seo', '🔎 SEO/RSS']]}
      tab={tab} set={setTab} />
    {tab === 'abroad' && <AbroadJobsTab me={me} go={go} />}
    {tab === 'newsletter' && <NewsletterTab me={me} />}
    {tab === 'offline' && <OfflineTab me={me} go={go} />}
    {tab === 'seo' && <SeoTab />}
  </div>;
}
