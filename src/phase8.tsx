import React, { useEffect, useRef, useState } from 'react';
import { api, uploadFile } from './api';
import { Empty, toast, errMsg } from './components';

// Phase 8: টুলস (পোস্টার/পাসপোর্ট ছবি/সিভি/আইডি কার্ড/PDF/কণ্ঠে লেখা/আঁকা/
// ডকুমেন্ট), খেলার মাঠ, মসজিদ ও জামাত, জরুরি নম্বর, ভাড়া-জমি-গাড়ি,
// বিয়ের বায়োডাটা, জোয়ার ও ভ্রমণ, এনজিও ও ইউনিয়ন, পয়েন্ট ও ব্যাজ,
// প্রতিযোগিতা, গান। Honest empty states everywhere — no fake data.
// PDF merge/split uses pdf-lib (MIT licence, free) loaded on demand;
// images→PDF uses the small hand-written generator below (no library).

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
const isStaff = (me: any) => !!me && (me.role !== 'user' || !!me.admin_role);
const ownerId = (x: any) => x?.user_id ?? x?.owner_id ?? x?.created_by ?? x?.author_id;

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
  return <div className="tabs p8-tabs" role="tablist">{tabs.map(([k, label]) => (
    <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => set(k)}>{label}</button>))}</div>;
}
function Chips({ items, value, set }: { items: [string, string][]; value: string; set: (v: string) => void }) {
  return <div className="chips">{items.map(([k, label]) => (
    <button key={k} className={'chip' + (value === k ? ' active' : '')} onClick={() => set(k)}>{label}</button>))}</div>;
}
const ExtBtn = ({ href, label }: { href: string; label: string }) => (
  <a className="btn small grey" href={href} target="_blank" rel="noreferrer"
    style={{ display: 'inline-block', margin: '4px 6px 4px 0' }}>{label} (বাইরের লিংক) ↗</a>
);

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
// Draw image covering rect (centre crop), optional zoom + offsets (-1..1).
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, zoom = 1, ox = 0, oy = 0) {
  const scale = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * scale, dh = img.height * scale;
  const dx = x + (w - dw) / 2 + ox * Math.max(0, (dw - w) / 2);
  const dy = y + (h - dh) / 2 + oy * Math.max(0, (dh - h) / 2);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh); ctx.restore();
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
const FONT = "'Noto Sans Bengali', system-ui, sans-serif";
async function postCanvasToFeed(cv: HTMLCanvasElement, body: string, go: any) {
  const blob = await canvasBlob(cv, 'image/jpeg', 0.9);
  const up = await uploadFile(new File([blob], 'jago-simanto.jpg', { type: 'image/jpeg' }));
  await api('/posts', 'POST', { type: 'photo', body, media_url: up.url, media_kind: 'image', audience: 'public' });
  toast('ফিডে পোস্ট হয়েছে ✅'); go('home');
}
async function saveCreation(cv: HTMLCanvasElement, kind: string, title: string) {
  const blob = await canvasBlob(cv, 'image/jpeg', 0.9);
  const up = await uploadFile(new File([blob], kind + '.jpg', { type: 'image/jpeg' }));
  await api('/creations', 'POST', { kind, title, image_url: up.url });
  toast('আমার তৈরিতে সেভ হয়েছে ✅');
}
function printOnly() {
  document.body.classList.add('p8-printing');
  const off = () => { document.body.classList.remove('p8-printing'); window.removeEventListener('afterprint', off); };
  window.addEventListener('afterprint', off);
  setTimeout(() => window.print(), 60);
  setTimeout(off, 4000);
}
const PhotoPick = ({ label, onFile }: { label: string; onFile: (f: File) => void }) => (
  <label className="btn grey" style={{ display: 'inline-block', margin: '4px 6px 4px 0' }}>{label}
    <input type="file" accept="image/*" style={{ display: 'none' }}
      onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} /></label>
);

/* ================= 🧰 টুলস ================= */
export function ToolsView({ me, go }: any) {
  const [tab, setTab] = useState('poster');
  return <div>
    <div className="card"><h2>🧰 টুলস ও পোস্টার</h2>
      <p className="muted">পোস্টার, পাসপোর্ট ছবি, সিভি, আইডি কার্ড, PDF টুল, কণ্ঠে লেখা, আঁকা আর ডকুমেন্ট — সব ফ্রি, আপনার ফোনেই তৈরি হয়।</p>
      <Tabs tab={tab} set={setTab} tabs={[
        ['poster', '🖼 পোস্টার'], ['passport', '🪪 পাসপোর্ট ছবি'], ['cv', '📄 সিভি'],
        ['idcard', '🆔 আইডি কার্ড'], ['pdf', '📕 PDF টুল'], ['voice', '🎤 কণ্ঠে লেখা'],
        ['draw', '✏️ আঁকা'], ['docs', '📝 ডকুমেন্ট'],
      ]} />
    </div>
    {tab === 'poster' && <PosterTool me={me} go={go} />}
    {tab === 'passport' && <PassportTool />}
    {tab === 'cv' && <CvTool me={me} go={go} />}
    {tab === 'idcard' && <IdCardTool me={me} />}
    {tab === 'pdf' && <PdfTool />}
    {tab === 'voice' && <VoiceTool />}
    {tab === 'draw' && <DrawTool me={me} go={go} />}
    {tab === 'docs' && <DocumentsTool me={me} go={go} />}
  </div>;
}

/* ---- 🖼 পোস্টার ---- */
function PosterTool({ me, go }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [headline, setHeadline] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [tpl, setTpl] = useState<'1:1' | '9:16' | '16:9'>('1:1');
  const [busy, setBusy] = useState(false);
  const dims = tpl === '1:1' ? [1080, 1080] : tpl === '9:16' ? [1080, 1920] : [1920, 1080];

  useEffect(() => {
    let alive = true;
    (async () => {
      const cv = cvRef.current; if (!cv) return;
      const [W, H] = dims; cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0a7d3b'); g.addColorStop(0.55, '#083d22'); g.addColorStop(1, '#111111');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const photoH = Math.round(H * (tpl === '16:9' ? 0.58 : 0.52));
      if (img) drawCover(ctx, img, 0, 0, W, photoH);
      else {
        ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, 0, W, photoH);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
        ctx.font = `700 ${Math.round(W * 0.045)}px ${FONT}`;
        ctx.fillText('🖼 এখানে আপনার ছবি বসবে', W / 2, photoH / 2);
      }
      ctx.fillStyle = '#c8102e'; ctx.fillRect(0, photoH, W, Math.max(8, H * 0.008));
      // logo + brand
      const logoR = Math.round(Math.min(W, H) * 0.075);
      const logoY = photoH + logoR + Math.round(H * 0.025);
      try {
        const logo = await loadImg('/logo.jpg?v=js2');
        if (!alive) return;
        ctx.save(); ctx.beginPath(); ctx.arc(W / 2, logoY, logoR, 0, Math.PI * 2); ctx.clip();
        drawCover(ctx, logo, W / 2 - logoR, logoY - logoR, logoR * 2, logoR * 2); ctx.restore();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(W / 2, logoY, logoR, 0, Math.PI * 2); ctx.stroke();
      } catch { /* logo না এলে ব্র্যান্ড লেখাই থাকবে */ }
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      let y = logoY + logoR + Math.round(H * 0.055);
      ctx.font = `900 ${Math.round(Math.min(W, H) * 0.072)}px ${FONT}`;
      ctx.fillText('জাগো সীমান্ত', W / 2, y);
      y += Math.round(H * 0.038);
      ctx.font = `600 ${Math.round(Math.min(W, H) * 0.034)}px ${FONT}`;
      ctx.fillStyle = '#ffd54f';
      ctx.fillText('সত্যের সন্ধানে, মানুষের পাশে।', W / 2, y);
      // headline
      const head = headline.trim() || 'আপনার শিরোনাম এখানে লিখুন';
      let size = Math.round(Math.min(W, H) * 0.062);
      let lines: string[] = [];
      while (size > 26) {
        ctx.font = `800 ${size}px ${FONT}`;
        lines = wrapLines(ctx, head, W * 0.88);
        if (lines.length <= (tpl === '9:16' ? 5 : 3)) break;
        size -= 6;
      }
      ctx.fillStyle = '#fff';
      y += Math.round(size * 1.25);
      for (const line of lines.slice(0, 5)) { ctx.fillText(line, W / 2, y); y += Math.round(size * 1.28); }
      if (date) {
        ctx.font = `600 ${Math.round(Math.min(W, H) * 0.032)}px ${FONT}`;
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.fillText('📅 ' + dOnly(date), W / 2, H - Math.round(H * 0.035));
      }
    })();
    return () => { alive = false; };
  }, [img, headline, date, tpl]);

  const pick = async (f: File) => {
    try { setImg(await loadImg(await fileDataUrl(f))); } catch (e) { errMsg(e); }
  };
  const act = async (fn: () => Promise<void>) => {
    if (!cvRef.current) return;
    if (!me) { toast('আগে লগইন করুন'); go('auth'); return; }
    setBusy(true);
    try { await fn(); } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div className="card">
    <h3>🖼 পোস্টার বানান</h3>
    <div className="row">
      <PhotoPick label="🖼 ছবি বেছে নিন" onFile={pick} />
      {img && <button className="btn small grey" onClick={() => setImg(null)}>ছবি সরান</button>}
    </div>
    <input placeholder="শিরোনাম লিখুন *" value={headline} onChange={(e) => setHeadline(e.target.value)} />
    <div className="grid2">
      <label className="muted">তারিখ<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="muted">মাপ (টেমপ্লেট)
        <select value={tpl} onChange={(e) => setTpl(e.target.value as any)}>
          <option value="1:1">⬛ 1:1 (ফেসবুক পোস্ট)</option>
          <option value="9:16">📱 9:16 (স্টোরি/রিলস)</option>
          <option value="16:9">🖥 16:9 (ভিডিও থাম্বনেইল)</option>
        </select></label>
    </div>
    <canvas ref={cvRef} className="p8-canvas" aria-label="পোস্টারের নমুনা" />
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn" onClick={() => downloadCanvas(cvRef.current, 'jago-simanto-poster.png')}>⬇️ PNG ডাউনলোড</button>
      <button className="btn green" disabled={busy}
        onClick={() => act(() => postCanvasToFeed(cvRef.current!, headline.trim() || 'জাগো সীমান্ত পোস্টার', go))}>
        {busy ? 'অপেক্ষা করুন…' : '📣 ফিডে পোস্ট করুন'}</button>
      {me && <button className="btn grey" disabled={busy}
        onClick={() => act(() => saveCreation(cvRef.current!, 'poster', headline.trim() || 'পোস্টার'))}>💾 সেভ করুন</button>}
    </div>
    {!me && <p className="muted">ডাউনলোড লগইন ছাড়াই হবে। ফিডে পোস্ট/সেভ করতে লগইন লাগবে।</p>}
  </div>;
}

/* ---- 🪪 পাসপোর্ট ছবি ---- */
function PassportTool() {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [ox, setOx] = useState(0);
  const [oy, setOy] = useState(0);
  // 35x45mm at ~300dpi = 413x531; sheet of 8 = 4 x 2 with gaps (print 4R/6x4in-ish)
  const CW = 413, CH = 531, GAP = 24;
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    cv.width = CW * 4 + GAP * 5; cv.height = CH * 2 + GAP * 3;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 8; i++) {
      const x = GAP + (i % 4) * (CW + GAP), y = GAP + Math.floor(i / 4) * (CH + GAP);
      if (img) drawCover(ctx, img, x, y, CW, CH, zoom, ox, oy);
      else {
        ctx.fillStyle = '#e8f0fe'; ctx.fillRect(x, y, CW, CH);
        ctx.fillStyle = '#555'; ctx.textAlign = 'center';
        ctx.font = `700 44px ${FONT}`; ctx.fillText('🪪', x + CW / 2, y + CH / 2 - 10);
        ctx.font = `600 30px ${FONT}`; ctx.fillText('ছবি দিন', x + CW / 2, y + CH / 2 + 44);
      }
      ctx.strokeStyle = '#bbb'; ctx.lineWidth = 2; ctx.strokeRect(x, y, CW, CH);
    }
  }, [img, zoom, ox, oy]);
  return <div className="card">
    <h3>🪪 পাসপোর্ট ছবি (35×45 মিমি, এক শিটে ৮ কপি)</h3>
    <p className="muted">সাদা/হালকা পটভূমির সামনে তোলা পরিষ্কার ছবি দিন। মুখ মাঝখানে রাখতে জুম ও সরানোর স্লাইডার ব্যবহার করুন, তারপর শিট ডাউনলোড করে ছাপান।</p>
    <PhotoPick label="🖼 ছবি বেছে নিন" onFile={async (f) => {
      try { setImg(await loadImg(await fileDataUrl(f))); } catch (e) { errMsg(e); }
    }} />
    {img && <>
      <label className="muted">🔍 জুম<input type="range" min="1" max="2.5" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
      <label className="muted">↔️ ডানে-বামে সরান<input type="range" min="-1" max="1" step="0.01" value={ox} onChange={(e) => setOx(Number(e.target.value))} /></label>
      <label className="muted">↕️ উপরে-নিচে সরান<input type="range" min="-1" max="1" step="0.01" value={oy} onChange={(e) => setOy(Number(e.target.value))} /></label>
    </>}
    <canvas ref={cvRef} className="p8-canvas" aria-label="পাসপোর্ট ছবির শিট" />
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn" disabled={!img} onClick={() => downloadCanvas(cvRef.current, 'passport-photo-8copy.png')}>⬇️ ৮ কপির শিট ডাউনলোড (PNG)</button>
    </div>
    <p className="muted">নোট: সরকারি কাজে ছবির নিয়ম (পটভূমি, মুখের মাপ) অফিস অনুযায়ী আলাদা হতে পারে — জমা দেওয়ার আগে নিয়ম দেখে নিন।</p>
  </div>;
}

/* ---- 📄 সিভি ---- */
const CV_FIELDS: [string, string, boolean][] = [
  ['name', 'পুরো নাম *', false], ['phone', 'মোবাইল নম্বর', false], ['email', 'ইমেইল', false],
  ['address', 'ঠিকানা', false], ['objective', 'লক্ষ্য (Objective)', true],
  ['education', 'শিক্ষাগত যোগ্যতা (প্রতি লাইনে একটা)', true],
  ['experience', 'কাজের অভিজ্ঞতা (প্রতি লাইনে একটা)', true],
  ['skills', 'দক্ষতা (কমা দিয়ে লিখুন)', true],
];
function CvTool({ me, go }: any) {
  const [f, setF] = useState<any>({});
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, err, loading, load } = useLoad(me ? '/cvs' : null, [me?.id]);
  const cvs = arr(data, 'cvs', 'items');
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const save = async () => {
    if (!f.name?.trim()) { toast('নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/cvs', 'POST', { title: title.trim() || f.name + ' — সিভি', data: f });
      toast('সিভি সেভ হয়েছে ✅'); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const open = (cv: any) => {
    let d = cv.data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = {}; } }
    setF(d || {}); setTitle(cv.title || ''); toast('সিভি খোলা হয়েছে 📄');
    window.scrollTo(0, 0);
  };
  const del = async (cv: any) => {
    if (!confirm('সত্যিই এই সিভি মুছে ফেলবেন?')) return;
    try { await api('/cvs/' + cv.id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); load(); } catch (e) { errMsg(e); }
  };
  const lines = (s: any) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
  return <div>
    <div className="card">
      <h3>📄 সিভি বানান</h3>
      {CV_FIELDS.map(([k, label, multi]) => multi
        ? <textarea key={k} placeholder={label} value={f[k] || ''} onChange={(e) => set(k, e.target.value)} />
        : <input key={k} placeholder={label} value={f[k] || ''} onChange={(e) => set(k, e.target.value)} />)}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={printOnly}>🖨 ছাপান / PDF সেভ</button>
        {me
          ? <><input placeholder="সেভের নাম (ঐচ্ছিক)" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
            <button className="btn green" disabled={busy} onClick={save}>{busy ? 'অপেক্ষা করুন…' : '💾 সেভ করুন'}</button></>
          : <button className="btn grey" onClick={() => go('auth')}>সেভ করতে লগইন করুন</button>}
      </div>
      <p className="muted">🖨 বোতামে ফোনের প্রিন্টের পর্দা আসবে — সেখান থেকে "PDF হিসেবে সেভ" বেছে নিলেই PDF হয়ে যাবে।</p>
    </div>
    <div className="card p8-print-target p8-cv">
      <h2>{f.name || 'আপনার নাম'}</h2>
      <div className="muted p8-cv-contact">
        {[f.phone && '📞 ' + f.phone, f.email && '✉️ ' + f.email, f.address && '📍 ' + f.address].filter(Boolean).join('  ·  ') || 'মোবাইল · ইমেইল · ঠিকানা'}
      </div>
      {f.objective && <><h3>লক্ষ্য</h3><p>{f.objective}</p></>}
      {lines(f.education).length > 0 && <><h3>শিক্ষাগত যোগ্যতা</h3><ul>{lines(f.education).map((l, i) => <li key={i}>{l}</li>)}</ul></>}
      {lines(f.experience).length > 0 && <><h3>কাজের অভিজ্ঞতা</h3><ul>{lines(f.experience).map((l, i) => <li key={i}>{l}</li>)}</ul></>}
      {f.skills && <><h3>দক্ষতা</h3><p>{f.skills}</p></>}
      {!f.objective && !f.education && !f.experience && !f.skills &&
        <p className="muted">উপরে তথ্য লিখলেই এখানে সিভির নমুনা দেখা যাবে।</p>}
    </div>
    {me && <div className="card">
      <h3>💾 আমার সেভ করা সিভি</h3>
      {err && <LoadErr err={err} retry={load} />}
      {!err && loading && <div className="muted">লোড হচ্ছে…</div>}
      {!err && !loading && cvs.length === 0 && <Empty text="এখনো কোনো সিভি সেভ করা নেই।" />}
      {cvs.map((cv: any) => <div key={cv.id} className="row p8-listrow">
        <span style={{ flex: 1, minWidth: 0 }}><b>{cv.title || 'সিভি'}</b>
          <span className="muted" style={{ display: 'block' }}>{dt(cv.updated_at || cv.created_at)}</span></span>
        <button className="btn small" onClick={() => open(cv)}>খুলুন</button>
        <button className="btn small grey" onClick={() => del(cv)}>🗑</button>
      </div>)}
    </div>}
  </div>;
}

/* ---- 🆔 আইডি কার্ড ---- */
function IdCardTool({ me }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState(me?.name || '');
  const [role, setRole] = useState('');
  const [org, setOrg] = useState('জাগো সীমান্ত');
  const [qrText, setQrText] = useState('');
  const [busy, setBusy] = useState(false);
  const qr = qrText.trim() || [name, role, org].filter(Boolean).join(' | ') || 'জাগো সীমান্ত';

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const cv = cvRef.current; if (!cv) return;
      const W = 1012, H = 638; cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, '#0a7d3b'); g.addColorStop(1, '#c8102e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, 128);
      try {
        const logo = await loadImg('/logo.jpg?v=js2');
        if (!alive) return;
        ctx.save(); ctx.beginPath(); ctx.arc(76, 64, 46, 0, Math.PI * 2); ctx.clip();
        drawCover(ctx, logo, 30, 18, 92, 92); ctx.restore();
      } catch { /* ignore */ }
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
      ctx.font = `900 52px ${FONT}`; ctx.fillText(org || 'জাগো সীমান্ত', 140, 66);
      ctx.font = `600 30px ${FONT}`; ctx.fillText('সত্যের সন্ধানে, মানুষের পাশে।', 140, 108);
      // photo
      if (img) drawCover(ctx, img, 48, 176, 300, 380);
      else {
        ctx.fillStyle = '#e8f0fe'; ctx.fillRect(48, 176, 300, 380);
        ctx.fillStyle = '#555'; ctx.textAlign = 'center';
        ctx.font = `700 80px ${FONT}`; ctx.fillText('👤', 198, 380);
        ctx.font = `600 30px ${FONT}`; ctx.fillText('ছবি দিন', 198, 440);
      }
      ctx.strokeStyle = '#0a7d3b'; ctx.lineWidth = 4; ctx.strokeRect(48, 176, 300, 380);
      ctx.textAlign = 'left'; ctx.fillStyle = '#111';
      ctx.font = `900 56px ${FONT}`;
      wrapLines(ctx, name || 'আপনার নাম', 400).slice(0, 2).forEach((l, i) => ctx.fillText(l, 386, 250 + i * 64));
      ctx.font = `700 40px ${FONT}`; ctx.fillStyle = '#c8102e';
      ctx.fillText(role || 'পদবি', 386, 400);
      ctx.font = `600 32px ${FONT}`; ctx.fillStyle = '#444';
      ctx.fillText(org || '', 386, 452);
      // QR from server matrix
      try {
        const r = await api('/qr?text=' + encodeURIComponent(qr));
        if (!alive) return;
        const matrix: any[] = Array.isArray(r.matrix) ? r.matrix : [];
        const n = matrix.length;
        if (n > 0) {
          const box = 190, x0 = W - box - 40, y0 = H - box - 40, cell = box / n;
          ctx.fillStyle = '#fff'; ctx.fillRect(x0 - 8, y0 - 8, box + 16, box + 16);
          ctx.fillStyle = '#111';
          matrix.forEach((row: any, yy: number) => {
            const cells = Array.isArray(row) ? row : String(row).split('');
            cells.forEach((v: any, xx: number) => {
              if (v === 1 || v === true || v === '1' || v === '#')
                ctx.fillRect(x0 + xx * cell, y0 + yy * cell, cell + 0.6, cell + 0.6);
            });
          });
        }
      } catch { /* QR না এলে কার্ড বাকিটা ঠিক থাকবে */ }
      ctx.fillStyle = '#0a7d3b'; ctx.fillRect(0, H - 26, W, 26);
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [img, name, role, org, qr]);

  return <div className="card">
    <h3>🆔 আইডি কার্ড বানান</h3>
    <PhotoPick label="🖼 ছবি বেছে নিন" onFile={async (f) => {
      try { setImg(await loadImg(await fileDataUrl(f))); } catch (e) { errMsg(e); }
    }} />
    <input placeholder="নাম *" value={name} onChange={(e) => setName(e.target.value)} />
    <div className="grid2">
      <input placeholder="পদবি (যেমন: প্রতিবেদক)" value={role} onChange={(e) => setRole(e.target.value)} />
      <input placeholder="প্রতিষ্ঠান" value={org} onChange={(e) => setOrg(e.target.value)} />
    </div>
    <input placeholder="QR কোডে যা থাকবে (খালি রাখলে নাম-পদবি-প্রতিষ্ঠান)" value={qrText} onChange={(e) => setQrText(e.target.value)} />
    <canvas ref={cvRef} className="p8-canvas" aria-label="আইডি কার্ডের নমুনা" />
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn" onClick={() => downloadCanvas(cvRef.current, 'id-card.png')}>⬇️ PNG ডাউনলোড</button>
      {me && <button className="btn grey" disabled={busy} onClick={async () => {
        if (!cvRef.current) return;
        setBusy(true);
        try { await saveCreation(cvRef.current, 'idcard', name || 'আইডি কার্ড'); } catch (e) { errMsg(e); }
        setBusy(false);
      }}>{busy ? 'অপেক্ষা করুন…' : '💾 সেভ করুন'}</button>}
    </div>
    <p className="muted">নোট: এটি নিজের বানানো পরিচয় কার্ড — সরকারি আইডি কার্ড নয়, সরকারি কাজে চলবে না।</p>
  </div>;
}

/* ---- 📕 PDF টুল ---- */
// Hand-written minimal PDF: one JPEG image per A4 page (DCTDecode XObject).
async function imagesToPdf(files: File[]): Promise<Blob> {
  const pages: { bytes: Uint8Array; w: number; h: number }[] = [];
  for (const file of files) {
    const img = await loadImg(await fileDataUrl(file));
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * scale));
    cv.height = Math.max(1, Math.round(img.height * scale));
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await canvasBlob(cv, 'image/jpeg', 0.88);
    pages.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height });
  }
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (u: Uint8Array) => { chunks.push(u); len += u.length; };
  const pushStr = (s: string) => push(enc.encode(s));
  const obj = (num: number, body: () => void) => {
    offsets[num] = len; pushStr(`${num} 0 obj\n`); body(); pushStr('\nendobj\n');
  };
  const PW = 595, PH = 842, M = 36; // A4 points + margin
  const total = 2 + pages.length * 3;
  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => pushStr('<< /Type /Catalog /Pages 2 0 R >>'));
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(2, () => pushStr(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`));
  pages.forEach((p, i) => {
    const pageNum = 3 + i * 3, contentNum = pageNum + 1, imgNum = pageNum + 2;
    const s = Math.min((PW - M * 2) / p.w, (PH - M * 2) / p.h);
    const dw = Math.round(p.w * s), dh = Math.round(p.h * s);
    const x = Math.round((PW - dw) / 2), y = Math.round((PH - dh) / 2);
    obj(pageNum, () => pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] ` +
      `/Resources << /XObject << /Im${i} ${imgNum} 0 R >> >> /Contents ${contentNum} 0 R >>`));
    const stream = `q ${dw} 0 0 ${dh} ${x} ${y} cm /Im${i} Do Q`;
    obj(contentNum, () => pushStr(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`));
    obj(imgNum, () => {
      pushStr(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
      push(p.bytes);
      pushStr('\nendstream');
    });
  });
  const xrefAt = len;
  let xref = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= total; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  pushStr(xref + `trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
function parsePageRange(text: string, count: number): number[] {
  const out: number[] = [];
  for (const part of text.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]);
      for (let p = Math.min(a, b); p <= Math.max(a, b); p++) if (p >= 1 && p <= count) out.push(p - 1);
    } else if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p >= 1 && p <= count) out.push(p - 1);
    }
  }
  return [...new Set(out)];
}
function PdfTool() {
  const [tab, setTab] = useState('img');
  const [busy, setBusy] = useState(false);
  const [imgFiles, setImgFiles] = useState<File[]>([]);
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [splitFile, setSplitFile] = useState<File | null>(null);
  const [splitInfo, setSplitInfo] = useState('');
  const [range, setRange] = useState('');
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { toast(e?.message || 'PDF তৈরি করা যায়নি — ফাইলটা ঠিক আছে কিনা দেখুন'); }
    setBusy(false);
  };
  const fileList = (files: File[], clear: () => void) => files.length > 0 && (
    <div style={{ margin: '8px 0' }}>
      {files.map((f, i) => <div key={i} className="muted">📄 {i + 1}. {f.name} ({Math.max(1, Math.round(f.size / 1024)).toLocaleString('bn-BD')} KB)</div>)}
      <button className="btn small grey" style={{ marginTop: 6 }} onClick={clear}>তালিকা খালি করুন</button>
    </div>);
  return <div className="card">
    <h3>📕 PDF টুল</h3>
    <Tabs tab={tab} set={setTab} tabs={[['img', '🖼 ছবি → PDF'], ['merge', '🔗 PDF জোড়া দিন'], ['split', '✂️ PDF ভাগ করুন']]} />
    {tab === 'img' && <>
      <p className="muted">এক বা একাধিক ছবি বেছে নিন — প্রতি ছবি এক পৃষ্ঠা করে A4 PDF হবে। সব কাজ আপনার ফোনেই হয়, ছবি কোথাও পাঠানো হয় না।</p>
      <label className="btn grey" style={{ display: 'inline-block' }}>🖼 ছবি বেছে নিন
        <input type="file" accept="image/*" multiple style={{ display: 'none' }}
          onChange={(e) => { setImgFiles([...(e.target.files || [])]); e.target.value = ''; }} /></label>
      {fileList(imgFiles, () => setImgFiles([]))}
      <div style={{ marginTop: 10 }}>
        <button className="btn" disabled={busy || imgFiles.length === 0} onClick={() => run(async () => {
          downloadBlob(await imagesToPdf(imgFiles), 'jago-simanto.pdf');
          toast('PDF ডাউনলোড হচ্ছে ⬇️');
        })}>{busy ? 'তৈরি হচ্ছে…' : '⬇️ PDF বানিয়ে ডাউনলোড করুন'}</button>
      </div>
    </>}
    {tab === 'merge' && <>
      <p className="muted">দুই বা তার বেশি PDF বেছে নিন — তালিকার ক্রমে জোড়া লেগে একটা PDF হবে। পাসওয়ার্ড দেওয়া PDF জোড়া দেওয়া যাবে না।</p>
      <label className="btn grey" style={{ display: 'inline-block' }}>📕 PDF ফাইল বেছে নিন
        <input type="file" accept="application/pdf,.pdf" multiple style={{ display: 'none' }}
          onChange={(e) => { setMergeFiles([...(e.target.files || [])]); e.target.value = ''; }} /></label>
      {fileList(mergeFiles, () => setMergeFiles([]))}
      <div style={{ marginTop: 10 }}>
        <button className="btn" disabled={busy || mergeFiles.length < 2} onClick={() => run(async () => {
          const { PDFDocument } = await import('pdf-lib');
          const out = await PDFDocument.create();
          for (const f of mergeFiles) {
            const src = await PDFDocument.load(await f.arrayBuffer());
            const copied = await out.copyPages(src, src.getPageIndices());
            copied.forEach((p) => out.addPage(p));
          }
          downloadBlob(new Blob([await out.save() as BlobPart], { type: 'application/pdf' }), 'merged.pdf');
          toast('জোড়া দেওয়া PDF ডাউনলোড হচ্ছে ⬇️');
        })}>{busy ? 'জোড়া দেওয়া হচ্ছে…' : '🔗 জোড়া দিয়ে ডাউনলোড করুন'}</button>
        {mergeFiles.length === 1 && <span className="muted"> আরও অন্তত একটা PDF লাগবে।</span>}
      </div>
    </>}
    {tab === 'split' && <>
      <p className="muted">একটা PDF বেছে নিয়ে কোন পৃষ্ঠাগুলো আলাদা করবেন লিখুন — যেমন: 1-3, 5 (১ থেকে ৩ আর ৫ নম্বর পৃষ্ঠা)। পাসওয়ার্ড দেওয়া PDF ভাগ করা যাবে না।</p>
      <label className="btn grey" style={{ display: 'inline-block' }}>📕 PDF ফাইল বেছে নিন
        <input type="file" accept="application/pdf,.pdf" style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0] || null;
            setSplitFile(f); setSplitInfo(''); e.target.value = '';
            if (f) run(async () => {
              const { PDFDocument } = await import('pdf-lib');
              const doc = await PDFDocument.load(await f.arrayBuffer());
              setSplitInfo(`এই PDF-এ মোট ${bn(doc.getPageCount())}টি পৃষ্ঠা আছে।`);
            });
          }} /></label>
      {splitFile && <div className="muted" style={{ margin: '8px 0' }}>📄 {splitFile.name}{splitInfo && ' — ' + splitInfo}</div>}
      <input placeholder="পৃষ্ঠা লিখুন (যেমন: 1-3, 5)" value={range} onChange={(e) => setRange(e.target.value)} />
      <div style={{ marginTop: 6 }}>
        <button className="btn" disabled={busy || !splitFile || !range.trim()} onClick={() => run(async () => {
          const { PDFDocument } = await import('pdf-lib');
          const src = await PDFDocument.load(await splitFile!.arrayBuffer());
          const idx = parsePageRange(range, src.getPageCount());
          if (idx.length === 0) { toast('ঠিকমতো পৃষ্ঠা নম্বর লিখুন (যেমন: 1-3, 5)'); return; }
          const out = await PDFDocument.create();
          const copied = await out.copyPages(src, idx);
          copied.forEach((p) => out.addPage(p));
          downloadBlob(new Blob([await out.save() as BlobPart], { type: 'application/pdf' }), 'split.pdf');
          toast('আলাদা করা PDF ডাউনলোড হচ্ছে ⬇️');
        })}>{busy ? 'ভাগ করা হচ্ছে…' : '✂️ ভাগ করে ডাউনলোড করুন'}</button>
      </div>
    </>}
  </div>;
}

/* ---- 🎤 কণ্ঠে লেখা ---- */
function VoiceTool() {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const recRef = useRef<any>(null);
  useEffect(() => () => { try { recRef.current?.stop(); } catch { /* ignore */ } }, []);
  const start = () => {
    if (!SR) return;
    try {
      const rec = new SR();
      rec.lang = 'bn-BD'; rec.interimResults = true; rec.continuous = true;
      let finalText = text ? text.replace(/\s+$/, '') + ' ' : '';
      rec.onresult = (e: any) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript + ' ';
          else interim += r[0].transcript;
        }
        setText(finalText + interim);
      };
      rec.onerror = (e: any) => {
        setListening(false);
        toast(e?.error === 'not-allowed' ? 'মাইক্রোফোনের অনুমতি লাগবে — ব্রাউজারের সেটিংসে অনুমতি দিন' : 'শোনা যাচ্ছে না, আবার চেষ্টা করুন');
      };
      rec.onend = () => setListening(false);
      recRef.current = rec; rec.start(); setListening(true);
    } catch { toast('শোনা শুরু করা যায়নি'); }
  };
  const stop = () => { try { recRef.current?.stop(); } catch { /* ignore */ } setListening(false); };
  const speak = () => {
    if (!('speechSynthesis' in window)) { toast('এই ব্রাউজারে শোনানোর সুবিধা নেই'); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'bn-BD'; u.rate = 0.9;
    window.speechSynthesis.speak(u);
  };
  return <div className="card">
    <h3>🎤 কণ্ঠে লেখা (বাংলা)</h3>
    {!SR
      ? <div className="p8-note">⚠️ এই ব্রাউজারে কণ্ঠে লেখার সুবিধা নেই। Chrome ব্রাউজারে খুললে সাধারণত কাজ করে। নিচের বাক্সে নিজে লিখেও কপি/শুনতে পারবেন।</div>
      : <p className="muted">🎤 বোতাম চেপে বাংলায় বলুন, লেখা নিজে নিজে উঠবে। মাইক্রোফোনের অনুমতি চাইলে "Allow/অনুমতি" দিন। ভুল হলে বাক্সে ঠিক করে নিন।</p>}
    <textarea placeholder="এখানে লেখা উঠবে… নিজেও লিখতে পারেন" value={text} onChange={(e) => setText(e.target.value)}
      style={{ minHeight: 140 }} />
    <div className="row">
      {SR && (listening
        ? <button className="btn" onClick={stop}>⏹ থামান (শুনছি…)</button>
        : <button className="btn green" onClick={start}>🎤 বলা শুরু করুন</button>)}
      <button className="btn grey" disabled={!text.trim()} onClick={async () => {
        try { await navigator.clipboard.writeText(text); toast('কপি হয়েছে ✅'); }
        catch { toast('কপি করা যায়নি — লেখা সিলেক্ট করে কপি করুন'); }
      }}>📋 কপি করুন</button>
      <button className="btn grey" disabled={!text.trim()} onClick={speak}>🔊 শুনুন</button>
      {text && <button className="btn grey" onClick={() => setText('')}>🗑 খালি করুন</button>}
    </div>
  </div>;
}

/* ---- ✏️ আঁকা ---- */
function DrawTool({ me, go }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState('#c8102e');
  const [brush, setBrush] = useState(6);
  const [eraser, setEraser] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    cv.width = 900; cv.height = 900;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 900);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }, []);
  const pos = (e: React.PointerEvent) => {
    const cv = cvRef.current!;
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) };
  };
  const down = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drawing.current = true; last.current = pos(e);
    move(e);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    const cv = cvRef.current!; const ctx = cv.getContext('2d')!;
    const p = pos(e);
    ctx.strokeStyle = eraser ? '#ffffff' : color;
    ctx.lineWidth = eraser ? brush * 4 : brush;
    ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last.current = p;
  };
  const up = () => { drawing.current = false; last.current = null; };
  const clear = () => {
    if (!confirm('পুরো আঁকা মুছে ফেলবেন?')) return;
    const cv = cvRef.current!; const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
  };
  const act = async (fn: () => Promise<void>) => {
    if (!me) { toast('আগে লগইন করুন'); go('auth'); return; }
    setBusy(true);
    try { await fn(); } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div className="card">
    <h3>✏️ আঁকা</h3>
    <div className="row">
      {['#111111', '#c8102e', '#0a7d3b', '#1565c0', '#ef6c00', '#6a1b9a', '#f9a825', '#ec407a'].map((c) => (
        <button key={c} type="button" aria-label={'রঙ ' + c} onClick={() => { setColor(c); setEraser(false); }}
          className="p8-swatch" style={{ background: c, outline: !eraser && color === c ? '3px solid var(--accent2)' : '1px solid var(--border)' }} />
      ))}
      <input type="color" aria-label="নিজের রঙ বেছে নিন" value={color}
        onChange={(e) => { setColor(e.target.value); setEraser(false); }} className="p8-colorinput" />
      <button className={'btn small ' + (eraser ? '' : 'grey')} onClick={() => setEraser(!eraser)}>🧽 রাবার</button>
    </div>
    <label className="muted">তুলির মোটা-চিকন<input type="range" min="2" max="30" step="1" value={brush} onChange={(e) => setBrush(Number(e.target.value))} /></label>
    <canvas ref={cvRef} className="p8-canvas p8-draw" aria-label="আঁকার জায়গা"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn" onClick={() => downloadCanvas(cvRef.current, 'drawing.png')}>⬇️ PNG ডাউনলোড</button>
      <button className="btn green" disabled={busy}
        onClick={() => act(() => postCanvasToFeed(cvRef.current!, '✏️ আমার আঁকা ছবি', go))}>
        {busy ? 'অপেক্ষা করুন…' : '📣 ফিডে পোস্ট করুন'}</button>
      {me && <button className="btn grey" disabled={busy}
        onClick={() => act(() => saveCreation(cvRef.current!, 'drawing', 'আমার আঁকা ছবি'))}>💾 সেভ করুন</button>}
      <button className="btn grey" onClick={clear}>🗑 সব মুছুন</button>
    </div>
  </div>;
}

/* ---- 📝 ডকুমেন্ট ---- */
function DocumentsTool({ me, go }: any) {
  const [tab, setTab] = useState('mine');
  const mine = useLoad(me ? '/documents' : null, [me?.id]);
  const shared = useLoad(me ? '/documents/shared' : null, [me?.id]);
  const [edit, setEdit] = useState<any>(null); // {id?, title, body}
  const [view, setView] = useState<any>(null);
  const [shareName, setShareName] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  if (!me) return <LoginNote go={go} text="📝 ডকুমেন্ট লিখতে ও সেভ রাখতে লগইন করুন।" />;
  const docs = arr(mine.data, 'documents', 'items');
  const sharedDocs = arr(shared.data, 'documents', 'shared', 'items');
  const save = async () => {
    if (!edit?.title?.trim()) { toast('ডকুমেন্টের নাম লিখুন'); return; }
    setBusy(true);
    try {
      if (edit.id) await api('/documents/' + edit.id, 'PATCH', { title: edit.title, body: edit.body || '' });
      else await api('/documents', 'POST', { title: edit.title, body: edit.body || '' });
      toast('ডকুমেন্ট সেভ হয়েছে ✅'); setEdit(null); mine.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const del = async (d: any) => {
    if (!confirm('সত্যিই এই ডকুমেন্ট মুছে ফেলবেন?')) return;
    try { await api('/documents/' + d.id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); mine.load(); } catch (e) { errMsg(e); }
  };
  const share = async (d: any) => {
    const username = (shareName[d.id] || '').trim().replace(/^@/, '');
    if (!username) { toast('যাকে পাঠাবেন তার ইউজারনেম লিখুন'); return; }
    try {
      await api('/documents/' + d.id + '/share', 'POST', { username });
      toast('শেয়ার হয়েছে ✅'); setShareName({ ...shareName, [d.id]: '' });
    } catch (e) { errMsg(e); }
  };
  const docRow = (d: any, own: boolean) => (
    <div key={d.id} className="card">
      <b>📝 {d.title || 'নামহীন ডকুমেন্ট'}</b>
      <div className="muted">
        {own ? dt(d.updated_at || d.created_at) : 'পাঠিয়েছেন: ' + (d.owner_name || d.shared_by_name || d.author_name || 'একজন ব্যবহারকারী')}
      </div>
      <p className="p8-clamp">{String(d.body || '').slice(0, 220) || '(খালি)'}</p>
      <div className="row">
        <button className="btn small" onClick={() => { setView(d); setEdit(null); }}>👁 খুলুন / ছাপান</button>
        {own && <button className="btn small grey" onClick={() => { setEdit({ id: d.id, title: d.title || '', body: d.body || '' }); setView(null); }}>✏️ ঠিক করুন</button>}
        {own && <button className="btn small grey" onClick={() => del(d)}>🗑 মুছুন</button>}
      </div>
      {own && <div className="row" style={{ marginTop: 8 }}>
        <input placeholder="শেয়ার করতে ইউজারনেম লিখুন (@ছাড়া)" value={shareName[d.id] || ''}
          onChange={(e) => setShareName({ ...shareName, [d.id]: e.target.value })} style={{ flex: 1, minWidth: 150 }} />
        <button className="btn small green" onClick={() => share(d)}>↗ শেয়ার করুন</button>
      </div>}
    </div>
  );
  return <div>
    <div className="card">
      <h3>📝 ডকুমেন্ট</h3>
      <Tabs tab={tab} set={setTab} tabs={[['mine', '📁 আমার ডকুমেন্ট'], ['shared', '📥 আমাকে পাঠানো']]} />
      {tab === 'mine' && !edit && !view &&
        <button className="btn" onClick={() => setEdit({ title: '', body: '' })}>➕ নতুন ডকুমেন্ট লিখুন</button>}
    </div>
    {edit && <div className="card">
      <h3>{edit.id ? '✏️ ডকুমেন্ট ঠিক করুন' : '➕ নতুন ডকুমেন্ট'}</h3>
      <input placeholder="ডকুমেন্টের নাম *" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
      <textarea placeholder="এখানে লিখুন…" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })}
        style={{ minHeight: 220 }} />
      <div className="row">
        <button className="btn" disabled={busy} onClick={save}>{busy ? 'সেভ হচ্ছে…' : '💾 সেভ করুন'}</button>
        <button className="btn grey" onClick={() => setEdit(null)}>বাতিল</button>
      </div>
    </div>}
    {view && <>
      <div className="card p8-print-target">
        <h2>📝 {view.title || 'নামহীন ডকুমেন্ট'}</h2>
        <div className="muted">{dt(view.updated_at || view.created_at)}</div>
        <div className="p8-docbody">{view.body || '(খালি)'}</div>
      </div>
      <div className="card row">
        <button className="btn" onClick={printOnly}>🖨 ছাপান / PDF সেভ</button>
        <button className="btn grey" onClick={() => setView(null)}>⬅ তালিকায় ফিরুন</button>
      </div>
    </>}
    {!edit && !view && tab === 'mine' && <>
      {mine.err && <LoadErr err={mine.err} retry={mine.load} />}
      {!mine.err && mine.loading && <div className="card empty">লোড হচ্ছে…</div>}
      {!mine.err && !mine.loading && docs.length === 0 && <Empty text="এখনো কোনো ডকুমেন্ট নেই — উপরে ➕ বোতামে প্রথমটা লিখুন।" />}
      {docs.map((d: any) => docRow(d, true))}
    </>}
    {!edit && !view && tab === 'shared' && <>
      {shared.err && <LoadErr err={shared.err} retry={shared.load} />}
      {!shared.err && shared.loading && <div className="card empty">লোড হচ্ছে…</div>}
      {!shared.err && !shared.loading && sharedDocs.length === 0 && <Empty text="কেউ এখনো আপনাকে কোনো ডকুমেন্ট পাঠাননি।" />}
      {sharedDocs.map((d: any) => docRow(d, false))}
    </>}
  </div>;
}

/* ================= 🏏 খেলার মাঠ ================= */
export function SportsView({ me, go }: any) {
  const [sport, setSport] = useState('all');
  const { data, err, loading, load } = useLoad('/sports');
  const [fav, setFav] = useState<any>({ sport: 'cricket', team: '' });
  const [match, setMatch] = useState<any>({ sport: 'cricket' });
  const [results, setResults] = useState<Record<number, any>>({});
  const [busy, setBusy] = useState(false);
  const matches = arr(data, 'matches', 'items').filter((m: any) => sport === 'all' || m.sport === sport);
  const myFav = data?.favorite || data?.my_favorite || null;
  const sportLabel = (s: string) => (s === 'football' ? '⚽ ফুটবল' : '🏏 ক্রিকেট');
  const predict = async (m: any, choice: string) => {
    if (!me) { toast('আগে লগইন করুন'); go('auth'); return; }
    try {
      await api(`/sports/matches/${m.id}/predict`, 'POST', { prediction: choice, choice });
      toast('আপনার অনুমান সেভ হয়েছে ✅'); load();
    } catch (e) { errMsg(e); }
  };
  const saveFav = async () => {
    if (!fav.team.trim()) { toast('প্রিয় দলের নাম লিখুন'); return; }
    setBusy(true);
    try { await api('/sports/favorite', 'POST', fav); toast('প্রিয় দল সেভ হয়েছে ✅'); load(); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const addMatch = async () => {
    if (!match.team1?.trim() || !match.team2?.trim()) { toast('দুই দলের নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/sports/matches', 'POST', { ...match, starts_at: match.starts_at || match.match_time || '' });
      toast('ম্যাচ যোগ হয়েছে ✅'); setMatch({ sport: match.sport }); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const saveResult = async (m: any) => {
    const r = results[m.id] || {};
    setBusy(true);
    try {
      await api(`/sports/matches/${m.id}/result`, 'POST', {
        score1: r.score1 ?? m.score1 ?? '', score2: r.score2 ?? m.score2 ?? '',
        status: r.status || 'finished', result: r.result || '',
      });
      toast('ফলাফল সেভ হয়েছে ✅'); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const predLabel = (m: any, c: string) => c === 'team1' ? m.team1 : c === 'team2' ? m.team2 : 'ড্র';
  return <div>
    <div className="card">
      <h2>🏏 খেলার মাঠ</h2>
      <p className="muted">ম্যাচের সূচি ও ফলাফল, আর কে জিতবে আপনার অনুমান। সরাসরি স্কোর দেখতে নিচের বাইরের লিংক ব্যবহার করুন।</p>
      <Chips value={sport} set={setSport} items={[['all', 'সব খেলা'], ['cricket', '🏏 ক্রিকেট'], ['football', '⚽ ফুটবল']]} />
      <div>
        <ExtBtn href="https://www.espncricinfo.com/live-cricket-score" label="🏏 লাইভ ক্রিকেট স্কোর (ESPNcricinfo)" />
        <ExtBtn href="https://www.fifa.com/en/tournaments" label="⚽ ফুটবল খবর (FIFA)" />
      </div>
      {myFav && <p>⭐ আপনার প্রিয় দল: <b>{myFav.team || myFav.team_name}</b> ({sportLabel(myFav.sport || 'cricket')})</p>}
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!err && loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!err && !loading && matches.length === 0 &&
      <Empty text="এখনো কোনো ম্যাচ যোগ হয়নি। ম্যাচ যোগ হলে এখানেই সূচি ও ফলাফল দেখা যাবে।" />}
    {matches.map((m: any) => {
      const finished = m.status === 'finished' || m.result || (m.score1 != null && m.score1 !== '');
      const myPred = m.my_prediction || m.my_choice;
      return <div key={m.id} className="card">
        <span className="pill">{sportLabel(m.sport)}</span>{' '}
        <span className="pill">{finished ? '✅ শেষ হয়েছে' : '⏳ আসন্ন/চলমান'}</span>
        <h3 style={{ textAlign: 'center' }}>{m.team1} <span className="muted">বনাম</span> {m.team2}</h3>
        {(m.score1 != null && m.score1 !== '') &&
          <div className="p8-score">{m.team1} {bn(m.score1)} — {bn(m.score2)} {m.team2}</div>}
        {m.result && <p style={{ textAlign: 'center' }}><b>🏆 {m.result}</b></p>}
        <div className="muted" style={{ textAlign: 'center' }}>
          {[m.starts_at || m.match_time ? '🕐 ' + dt(m.starts_at || m.match_time) : '', m.venue ? '📍 ' + m.venue : '', m.tournament || ''].filter(Boolean).join(' · ')}
        </div>
        {!finished && <>
          <p className="muted" style={{ marginBottom: 4 }}>🔮 কে জিতবে? আপনার অনুমান দিন:</p>
          <div className="row">
            {['team1', 'draw', 'team2'].map((c) => (
              <button key={c} className={'btn small ' + (myPred === c ? 'green' : 'grey')}
                onClick={() => predict(m, c)}>
                {myPred === c ? '✅ ' : ''}{predLabel(m, c)}
                {m.prediction_counts?.[c] != null ? ` (${bn(m.prediction_counts[c])})` : ''}
              </button>))}
          </div>
          {myPred && <div className="muted">আপনার অনুমান: <b>{predLabel(m, myPred)}</b></div>}
        </>}
        {isStaff(me) && <details style={{ marginTop: 10 }}>
          <summary>🛠 ফলাফল বসান (কর্মীদের জন্য)</summary>
          <div className="grid2">
            <input placeholder={m.team1 + ' — স্কোর'} value={results[m.id]?.score1 ?? ''}
              onChange={(e) => setResults({ ...results, [m.id]: { ...results[m.id], score1: e.target.value } })} />
            <input placeholder={m.team2 + ' — স্কোর'} value={results[m.id]?.score2 ?? ''}
              onChange={(e) => setResults({ ...results, [m.id]: { ...results[m.id], score2: e.target.value } })} />
          </div>
          <input placeholder="ফলাফল লিখুন (যেমন: বাংলাদেশ ৫ উইকেটে জিতেছে)" value={results[m.id]?.result ?? ''}
            onChange={(e) => setResults({ ...results, [m.id]: { ...results[m.id], result: e.target.value } })} />
          <button className="btn small" disabled={busy} onClick={() => saveResult(m)}>ফলাফল সেভ করুন</button>
        </details>}
      </div>;
    })}
    {me
      ? <div className="card">
          <h3>⭐ আমার প্রিয় দল</h3>
          <div className="grid2">
            <select value={fav.sport} onChange={(e) => setFav({ ...fav, sport: e.target.value })}>
              <option value="cricket">🏏 ক্রিকেট</option><option value="football">⚽ ফুটবল</option>
            </select>
            <input placeholder="দলের নাম (যেমন: বাংলাদেশ)" value={fav.team} onChange={(e) => setFav({ ...fav, team: e.target.value })} />
          </div>
          <button className="btn" disabled={busy} onClick={saveFav}>সেভ করুন</button>
        </div>
      : <LoginNote go={go} text="🔮 অনুমান দিতে ও প্রিয় দল সেভ রাখতে লগইন করুন।" />}
    {isStaff(me) && <div className="card">
      <h3>➕ ম্যাচ যোগ করুন (কর্মীদের জন্য)</h3>
      <div className="grid2">
        <select value={match.sport} onChange={(e) => setMatch({ ...match, sport: e.target.value })}>
          <option value="cricket">🏏 ক্রিকেট</option><option value="football">⚽ ফুটবল</option>
        </select>
        <input placeholder="টুর্নামেন্ট (ঐচ্ছিক)" value={match.tournament || ''} onChange={(e) => setMatch({ ...match, tournament: e.target.value })} />
      </div>
      <div className="grid2">
        <input placeholder="দল ১ *" value={match.team1 || ''} onChange={(e) => setMatch({ ...match, team1: e.target.value })} />
        <input placeholder="দল ২ *" value={match.team2 || ''} onChange={(e) => setMatch({ ...match, team2: e.target.value })} />
      </div>
      <div className="grid2">
        <label className="muted">ম্যাচের সময়<input type="datetime-local" value={match.starts_at || ''}
          onChange={(e) => setMatch({ ...match, starts_at: e.target.value })} /></label>
        <input placeholder="মাঠ/জায়গা" value={match.venue || ''} onChange={(e) => setMatch({ ...match, venue: e.target.value })} />
      </div>
      <button className="btn" disabled={busy} onClick={addMatch}>ম্যাচ যোগ করুন</button>
    </div>}
  </div>;
}

/* ================= 🕌 মসজিদ ও জামাত ================= */
const JAMAAT: [string, string][] = [
  ['fajr', 'ফজর'], ['dhuhr', 'যোহর'], ['asr', 'আসর'],
  ['maghrib', 'মাগরিব'], ['isha', 'এশা'], ['jummah', 'জুমা'],
];
const jamaatVal = (m: any, k: string) => m[k + '_jamaat'] || m[k] || '';
export function MosqueView({ me, go }: any) {
  const [q, setQ] = useState('');
  const [area, setArea] = useState('');
  const { data, err, loading, load } = useLoad('/mosques');
  const [f, setF] = useState<any>({});
  const [editId, setEditId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const all = arr(data, 'mosques', 'items');
  const list = all.filter((m: any) =>
    (!q || String(m.name || '').toLowerCase().includes(q.toLowerCase())) &&
    (!area || String(m.area || m.address || '').toLowerCase().includes(area.toLowerCase())));
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const submit = async () => {
    if (!f.name?.trim()) { toast('মসজিদের নাম লিখুন'); return; }
    setBusy(true);
    try {
      if (editId) await api('/mosques/' + editId, 'PATCH', f);
      else await api('/mosques', 'POST', f);
      toast(editId ? 'ঠিক করা হয়েছে ✅' : 'মসজিদ যোগ হয়েছে ✅');
      setF({}); setEditId(null); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const startEdit = (m: any) => {
    const next: any = { name: m.name || '', area: m.area || '', address: m.address || '', imam: m.imam || '', phone: m.phone || '' };
    JAMAAT.forEach(([k]) => { next[k + '_jamaat'] = jamaatVal(m, k); });
    setF(next); setEditId(m.id); window.scrollTo(0, 0);
  };
  return <div>
    <div className="card">
      <h2>🕌 মসজিদ ও জামাত</h2>
      <p className="muted">এলাকার মসজিদ ও জামাতের সময়। সময় বদলাতে পারে — মসজিদে গিয়ে নিশ্চিত হয়ে নিন।</p>
      <div className="grid2">
        <input placeholder="🔍 মসজিদের নাম খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
        <input placeholder="📍 এলাকা খুঁজুন" value={area} onChange={(e) => setArea(e.target.value)} />
      </div>
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!err && loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!err && !loading && list.length === 0 &&
      <Empty text={all.length === 0 ? 'এখনো কোনো মসজিদ যোগ হয়নি। লগইন করে আপনার এলাকার মসজিদ যোগ করুন।' : 'এই খোঁজে কোনো মসজিদ মিলল না।'} />}
    {list.map((m: any) => <div key={m.id} className="card">
      <h3>🕌 {m.name}</h3>
      <div className="muted">
        {[m.area && '📍 ' + m.area, m.address, m.imam && 'ইমাম: ' + m.imam].filter(Boolean).join(' · ')}
      </div>
      {m.phone && <div><a className="btn small green" href={'tel:' + String(m.phone).replace(/[^+\d]/g, '')}>📞 {m.phone}</a></div>}
      <div className="tablewrap" style={{ marginTop: 8 }}>
        <table>
          <thead><tr>{JAMAAT.map(([k, label]) => <th key={k}>{label}</th>)}</tr></thead>
          <tbody><tr>{JAMAAT.map(([k]) => <td key={k}><b>{jamaatVal(m, k) || '—'}</b></td>)}</tr></tbody>
        </table>
      </div>
      {me && (ownerId(m) === me.id || isStaff(me)) &&
        <button className="btn small grey" style={{ marginTop: 8 }} onClick={() => startEdit(m)}>✏️ সময়/তথ্য ঠিক করুন</button>}
    </div>)}
    {me
      ? <div className="card">
          <h3>{editId ? '✏️ মসজিদের তথ্য ঠিক করুন' : '➕ মসজিদ যোগ করুন'}</h3>
          <input placeholder="মসজিদের নাম *" value={f.name || ''} onChange={(e) => set('name', e.target.value)} />
          <div className="grid2">
            <input placeholder="এলাকা (যেমন: উখিয়া)" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
            <input placeholder="ঠিকানা" value={f.address || ''} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div className="grid2">
            <input placeholder="ইমামের নাম (ঐচ্ছিক)" value={f.imam || ''} onChange={(e) => set('imam', e.target.value)} />
            <input placeholder="যোগাযোগের নম্বর (ঐচ্ছিক)" value={f.phone || ''} onChange={(e) => set('phone', e.target.value)} />
          </div>
          <p className="muted">জামাতের সময় লিখুন (যেমন: ৫:১৫):</p>
          <div className="p8-formgrid">
            {JAMAAT.map(([k, label]) => (
              <label key={k} className="muted">{label}
                <input placeholder="সময়" value={f[k + '_jamaat'] || ''} onChange={(e) => set(k + '_jamaat', e.target.value)} /></label>))}
          </div>
          <div className="row">
            <button className="btn" disabled={busy} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : editId ? 'সেভ করুন' : 'যোগ করুন'}</button>
            {editId && <button className="btn grey" onClick={() => { setEditId(null); setF({}); }}>বাতিল</button>}
          </div>
        </div>
      : <LoginNote go={go} text="➕ আপনার এলাকার মসজিদ যোগ করতে লগইন করুন।" />}
  </div>;
}

/* ================= 🚑 জরুরি নম্বর ================= */
export function EmergencyView({ me, go }: any) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [area, setArea] = useState('');
  const { data, err, loading, load } = useLoad('/emergency-directory');
  const [f, setF] = useState<any>({ category: 'অন্যান্য' });
  const [busy, setBusy] = useState(false);
  const all = arr(data, 'entries', 'items', 'directory');
  const cats = [...new Set(all.map((x: any) => x.category).filter(Boolean))] as string[];
  const list = all.filter((x: any) =>
    (cat === 'all' || x.category === cat) &&
    (!q || String(x.name || '').toLowerCase().includes(q.toLowerCase())) &&
    (!area || String(x.area || '').toLowerCase().includes(area.toLowerCase())));
  const isNational = (x: any) => x.is_national || x.seeded || x.national || x.source === 'national';
  const submit = async () => {
    if (!f.name?.trim() || !f.phone?.trim()) { toast('নাম ও নম্বর লিখুন'); return; }
    setBusy(true);
    try {
      await api('/emergency-directory', 'POST', f);
      toast('যোগ হয়েছে ✅'); setF({ category: 'অন্যান্য' }); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <div className="card">
      <h2>🚑 জরুরি নম্বর</h2>
      <p className="muted">জরুরি প্রয়োজনে নম্বরে চাপ দিলেই কল যাবে। <b>জাতীয়</b> লেখা নম্বরগুলো সরকারি/জাতীয় সেবার; এলাকার নম্বরগুলো ব্যবহারকারীদের দেওয়া — কল করার আগে যাচাই করে নিন।</p>
      <div className="grid2">
        <input placeholder="🔍 নাম খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
        <input placeholder="📍 এলাকা খুঁজুন" value={area} onChange={(e) => setArea(e.target.value)} />
      </div>
      <Chips value={cat} set={setCat} items={[['all', 'সব'], ...cats.map((c) => [c, c] as [string, string])]} />
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!err && loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!err && !loading && list.length === 0 && <Empty text="এই খোঁজে কোনো নম্বর মিলল না।" />}
    {list.map((x: any) => <div key={x.id} className="card">
      <div className="row">
        <span style={{ flex: 1, minWidth: 0 }}>
          <b>{x.name}</b>{' '}
          {isNational(x)
            ? <span className="p8-badge p8-badge-national">🇧🇩 জাতীয়</span>
            : <span className="p8-badge p8-badge-local">👥 এলাকার (ব্যবহারকারীর দেওয়া)</span>}
          <span className="muted" style={{ display: 'block' }}>
            {[x.category, x.area && '📍 ' + x.area, x.note].filter(Boolean).join(' · ')}
          </span>
        </span>
        <a className="btn green" href={'tel:' + String(x.phone || '').replace(/[^+\d]/g, '')}>📞 {x.phone}</a>
      </div>
    </div>)}
    {me
      ? <div className="card">
          <h3>➕ এলাকার জরুরি নম্বর যোগ করুন</h3>
          <p className="muted">শুধু সঠিক ও সবার কাজে লাগে এমন নম্বর দিন (হাসপাতাল, ফায়ার সার্ভিস, থানা, অ্যাম্বুলেন্স ইত্যাদি)। ভুল নম্বর দিলে মানুষ বিপদে পড়তে পারে।</p>
          <input placeholder="নাম * (যেমন: উখিয়া উপজেলা স্বাস্থ্য কমপ্লেক্স)" value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <div className="grid2">
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {['হাসপাতাল', 'অ্যাম্বুলেন্স', 'ফায়ার সার্ভিস', 'পুলিশ/থানা', 'বিদ্যুৎ', 'অন্যান্য'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => setF({ ...f, area: e.target.value })} />
          </div>
          <div className="grid2">
            <input placeholder="নম্বর *" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            <input placeholder="নোট (ঐচ্ছিক)" value={f.note || ''} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </div>
          <button className="btn" disabled={busy} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : 'যোগ করুন'}</button>
        </div>
      : <LoginNote go={go} text="➕ এলাকার জরুরি নম্বর যোগ করতে লগইন করুন।" />}
  </div>;
}

/* ================= 🏠 ভাড়া-জমি-গাড়ি ================= */
const PROP_CATS: [string, string][] = [['rent', '🏠 বাসা ভাড়া'], ['land', '🌾 জমি'], ['vehicle', '🚗 গাড়ি']];
export function PropertyView({ me, go }: any) {
  const [cat, setCat] = useState('rent');
  const [q, setQ] = useState('');
  const [area, setArea] = useState('');
  const { data, err, loading, load } = useLoad('/property-listings');
  const [f, setF] = useState<any>({ category: 'rent' });
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const all = arr(data, 'listings', 'items');
  const list = all.filter((x: any) =>
    (x.category || 'rent') === cat &&
    (!q || String(x.title || '').toLowerCase().includes(q.toLowerCase())) &&
    (!area || String(x.area || '').toLowerCase().includes(area.toLowerCase())));
  const pick = async (file?: File) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file)); setBusy(true);
    try { const r = await uploadFile(file); setF((p: any) => ({ ...p, photo_url: r.url })); toast('ছবি আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const submit = async () => {
    if (!f.title?.trim()) { toast('শিরোনাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/property-listings', 'POST', { ...f, price: f.price ? Number(f.price) : null });
      toast('বিজ্ঞাপন প্রকাশ হয়েছে ✅'); setF({ category: cat }); setPreview(''); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const del = async (x: any) => {
    if (!confirm('সত্যিই এই বিজ্ঞাপন মুছে ফেলবেন?')) return;
    try { await api('/property-listings/' + x.id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); load(); } catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card">
      <h2>🏠 ভাড়া-জমি-গাড়ি</h2>
      <p className="muted">বাসা ভাড়া, জমি আর গাড়ির বিজ্ঞাপন। কেনা-বেচা/ভাড়ার আগে নিজে দেখে-শুনে নিশ্চিত হোন — জাগো সীমান্ত লেনদেনের দায় নেয় না।</p>
      <Tabs tab={cat} set={(c) => { setCat(c); setF((p: any) => ({ ...p, category: c })); }} tabs={PROP_CATS} />
      <div className="grid2">
        <input placeholder="🔍 খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
        <input placeholder="📍 এলাকা খুঁজুন" value={area} onChange={(e) => setArea(e.target.value)} />
      </div>
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!err && loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!err && !loading && list.length === 0 &&
      <Empty text="এই বিভাগে এখনো কোনো বিজ্ঞাপন নেই।" />}
    {list.map((x: any) => <div key={x.id} className="card">
      {(x.photo_url || x.image_url) && <img className="post-media" loading="lazy" src={x.photo_url || x.image_url} alt="" />}
      <h3>{x.title}</h3>
      {x.price != null && x.price !== '' && <div className="p8-price">{taka(x.price)}{cat === 'rent' ? ' / মাস' : ''}</div>}
      <div className="muted">{[x.area && '📍 ' + x.area, dt(x.created_at)].filter(Boolean).join(' · ')}</div>
      {x.description && <p style={{ whiteSpace: 'pre-wrap' }}>{x.description}</p>}
      <div className="row">
        {x.contact_phone && <a className="btn small green" href={'tel:' + String(x.contact_phone).replace(/[^+\d]/g, '')}>📞 {x.contact_phone}</a>}
        {x.contact_name && <span className="muted">যোগাযোগ: {x.contact_name}</span>}
        {me && (ownerId(x) === me.id || isStaff(me)) &&
          <button className="btn small grey" onClick={() => del(x)}>🗑 মুছুন</button>}
      </div>
    </div>)}
    {me
      ? <div className="card">
          <h3>➕ বিজ্ঞাপন দিন ({PROP_CATS.find(([k]) => k === cat)?.[1]})</h3>
          <input placeholder="শিরোনাম * (যেমন: উখিয়ায় ২ রুমের বাসা ভাড়া)" value={f.title || ''} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <div className="grid2">
            <input placeholder={cat === 'rent' ? 'মাসিক ভাড়া (টাকা)' : 'দাম (টাকা)'} type="number" min="0"
              value={f.price || ''} onChange={(e) => setF({ ...f, price: e.target.value })} />
            <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => setF({ ...f, area: e.target.value })} />
          </div>
          <textarea placeholder="বিস্তারিত লিখুন (রুম, সুবিধা, শর্ত…)" value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <div className="grid2">
            <input placeholder="যোগাযোগের নাম" value={f.contact_name || ''} onChange={(e) => setF({ ...f, contact_name: e.target.value })} />
            <input placeholder="যোগাযোগের নম্বর" value={f.contact_phone || ''} onChange={(e) => setF({ ...f, contact_phone: e.target.value })} />
          </div>
          <div className="row">
            <label className="btn grey" style={{ display: 'inline-block' }}>🖼 ছবি দিন
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
            {preview && <img src={preview} alt="" className="p8-thumb" />}
          </div>
          <button className="btn" disabled={busy} onClick={submit} style={{ marginTop: 8 }}>
            {busy ? 'অপেক্ষা করুন…' : 'প্রকাশ করুন'}</button>
        </div>
      : <LoginNote go={go} text="➕ বিজ্ঞাপন দিতে লগইন করুন।" />}
  </div>;
}

/* ================= 💍 বিয়ের বায়োডাটা ================= */
export function BiodataView({ me, go }: any) {
  const [tab, setTab] = useState('browse');
  const [gender, setGender] = useState('all');
  const [q, setQ] = useState('');
  const browse = useLoad(me ? '/biodata' : null, [me?.id]);
  const mine = useLoad(me ? '/biodata/mine' : null, [me?.id]);
  const [f, setF] = useState<any>({ gender: 'male', show_phone: false });
  const [busy, setBusy] = useState(false);
  const [sentIds, setSentIds] = useState<number[]>([]);
  useEffect(() => {
    const b = mine.data?.biodata || mine.data?.mine || null;
    if (b) setF({ ...b, show_phone: !!b.show_phone });
  }, [mine.data]);
  if (!me) return <LoginNote go={go} text="💍 বিয়ের বায়োডাটা দেখতে ও দিতে লগইন করুন।" />;
  const all = arr(browse.data, 'biodata', 'items', 'list');
  const list = all.filter((b: any) =>
    (gender === 'all' || b.gender === gender) &&
    (!q || [b.name, b.area, b.district, b.profession].join(' ').toLowerCase().includes(q.toLowerCase())));
  const received = arr(mine.data, 'interests_received', 'received');
  const sent = arr(mine.data, 'interests_sent', 'sent');
  const ageOf = (b: any) => {
    if (b.age) return bn(b.age) + ' বছর';
    if (!b.dob) return '';
    const years = Math.floor((Date.now() - new Date(b.dob).getTime()) / (365.25 * 24 * 3600 * 1000));
    return years > 0 && years < 120 ? bn(years) + ' বছর' : '';
  };
  const interest = async (b: any) => {
    try {
      await api(`/biodata/${b.id}/interest`, 'POST', {});
      setSentIds([...sentIds, b.id]);
      toast('আগ্রহ পাঠানো হয়েছে ✅ তিনি রাজি হলে যোগাযোগের সুযোগ পাবেন।');
      mine.load();
    } catch (e) { errMsg(e); }
  };
  const respond = async (it: any, status: string) => {
    try {
      await api(`/biodata/interests/${it.id}/respond`, 'POST', { status, action: status });
      toast(status === 'accepted' ? 'রাজি হয়েছেন ✅' : 'না করে দিয়েছেন');
      mine.load(); browse.load();
    } catch (e) { errMsg(e); }
  };
  const saveMine = async () => {
    if (!f.name?.trim()) { toast('নাম লিখুন'); return; }
    if (f.dob) {
      const years = (Date.now() - new Date(f.dob).getTime()) / (365.25 * 24 * 3600 * 1000);
      if (years < 18) { toast('বায়োডাটা দিতে বয়স অন্তত ১৮ বছর হতে হবে'); return; }
    }
    setBusy(true);
    try {
      await api('/biodata', 'POST', { ...f, show_phone: !!f.show_phone });
      toast('আপনার বায়োডাটা সেভ হয়েছে ✅'); mine.load(); browse.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const card = (b: any, own = false) => (
    <div key={b.id} className="card">
      <div className="row">
        {(b.photo_url || b.image_url)
          ? <img src={b.photo_url || b.image_url} alt="" className="p8-avatar-lg" />
          : <span className="p8-avatar-lg p8-avatar-empty">{b.gender === 'female' ? '👩' : '👨'}</span>}
        <span style={{ flex: 1, minWidth: 0 }}>
          <b>{b.name || 'নাম দেওয়া নেই'}</b>
          <span className="muted" style={{ display: 'block' }}>
            {[b.gender === 'female' ? 'মেয়ে' : b.gender === 'male' ? 'ছেলে' : '', ageOf(b),
              b.area && '📍 ' + b.area, b.district].filter(Boolean).join(' · ')}
          </span>
        </span>
      </div>
      <div className="p8-kv">
        {[['শিক্ষা', b.education], ['পেশা', b.profession], ['উচ্চতা', b.height],
          ['বৈবাহিক অবস্থা', b.marital_status], ['ধর্ম', b.religion]].filter(([, v]) => v)
          .map(([k, v]) => <div key={k as string}><span className="muted">{k}:</span> <b>{v}</b></div>)}
      </div>
      {b.about && <p style={{ whiteSpace: 'pre-wrap' }}>{b.about}</p>}
      {b.expectation && <p className="muted">💭 যেমন জীবনসঙ্গী চাই: {b.expectation}</p>}
      {!own && (b.phone && b.show_phone
        ? <a className="btn small green" href={'tel:' + String(b.phone).replace(/[^+\d]/g, '')}>📞 {b.phone}</a>
        : <span className="muted">🔒 মোবাইল নম্বর লুকানো — আগ্রহ পাঠালে তিনি রাজি হলে নম্বর পাবেন।</span>)}
      {!own && ownerId(b) !== me.id && (
        <div style={{ marginTop: 8 }}>
          <button className="btn small" disabled={sentIds.includes(b.id)} onClick={() => interest(b)}>
            {sentIds.includes(b.id) ? '✅ আগ্রহ পাঠানো হয়েছে' : '💌 আগ্রহ জানান'}</button>
        </div>)}
    </div>
  );
  return <div>
    <div className="card">
      <h2>💍 বিয়ের বায়োডাটা</h2>
      <div className="p8-note">🔞 শুধু ১৮ বছর বা তার বেশি বয়সীদের জন্য। কারও সঙ্গে যোগাযোগের আগে পরিবারসহ ভালো করে যাচাই করুন, অচেনা কাউকে টাকা পাঠাবেন না।</div>
      <Tabs tab={tab} set={setTab} tabs={[
        ['browse', '👀 বায়োডাটা দেখুন'], ['mine', '📝 আমার বায়োডাটা'],
        ['received', `📥 আগ্রহ এসেছে${received.length ? ' (' + bn(received.length) + ')' : ''}`],
        ['sent', '📤 আমি পাঠিয়েছি'],
      ]} />
    </div>
    {tab === 'browse' && <>
      <div className="card">
        <Chips value={gender} set={setGender} items={[['all', 'সবাই'], ['female', '👩 মেয়ে'], ['male', '👨 ছেলে']]} />
        <input placeholder="🔍 এলাকা / জেলা / পেশা দিয়ে খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {browse.err && <LoadErr err={browse.err} retry={browse.load} />}
      {!browse.err && browse.loading && <div className="card empty">লোড হচ্ছে…</div>}
      {!browse.err && !browse.loading && list.length === 0 &&
        <Empty text="এখনো কোনো বায়োডাটা নেই। আপনারটা দিলে অন্যরা দেখতে পাবেন।" />}
      {list.map((b: any) => card(b))}
    </>}
    {tab === 'mine' && <div className="card">
      <h3>📝 আমার বায়োডাটা</h3>
      <p className="muted">সত্য তথ্য দিন। জন্মতারিখ ঠিকমতো দিন — বয়স ১৮-এর কম হলে বায়োডাটা দেওয়া যাবে না।</p>
      <input placeholder="পুরো নাম *" value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <div className="grid2">
        <select value={f.gender || 'male'} onChange={(e) => setF({ ...f, gender: e.target.value })}>
          <option value="male">👨 ছেলে</option><option value="female">👩 মেয়ে</option>
        </select>
        <label className="muted">জন্মতারিখ<input type="date" value={String(f.dob || '').slice(0, 10)}
          onChange={(e) => setF({ ...f, dob: e.target.value })} /></label>
      </div>
      <div className="grid2">
        <input placeholder="এলাকা (যেমন: উখিয়া)" value={f.area || ''} onChange={(e) => setF({ ...f, area: e.target.value })} />
        <input placeholder="জেলা" value={f.district || ''} onChange={(e) => setF({ ...f, district: e.target.value })} />
      </div>
      <div className="grid2">
        <input placeholder="শিক্ষাগত যোগ্যতা" value={f.education || ''} onChange={(e) => setF({ ...f, education: e.target.value })} />
        <input placeholder="পেশা" value={f.profession || ''} onChange={(e) => setF({ ...f, profession: e.target.value })} />
      </div>
      <div className="grid2">
        <input placeholder="উচ্চতা (যেমন: ৫ ফুট ৬ ইঞ্চি)" value={f.height || ''} onChange={(e) => setF({ ...f, height: e.target.value })} />
        <select value={f.marital_status || ''} onChange={(e) => setF({ ...f, marital_status: e.target.value })}>
          <option value="">বৈবাহিক অবস্থা বেছে নিন</option>
          {['অবিবাহিত', 'বিবাহিত', 'তালাকপ্রাপ্ত', 'বিধবা/বিপত্নীক'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <input placeholder="ধর্ম (ঐচ্ছিক)" value={f.religion || ''} onChange={(e) => setF({ ...f, religion: e.target.value })} />
      <textarea placeholder="নিজের সম্পর্কে লিখুন" value={f.about || ''} onChange={(e) => setF({ ...f, about: e.target.value })} />
      <textarea placeholder="যেমন জীবনসঙ্গী চান" value={f.expectation || ''} onChange={(e) => setF({ ...f, expectation: e.target.value })} />
      <input placeholder="মোবাইল নম্বর" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      <label className="row">
        <input type="checkbox" style={{ width: 'auto' }} checked={!!f.show_phone}
          onChange={(e) => setF({ ...f, show_phone: e.target.checked })} />
        📞 আমার নম্বর সবাইকে দেখান (বন্ধ রাখলে শুধু আপনি রাজি হলেই নম্বর পাবেন)
      </label>
      <button className="btn" disabled={busy} onClick={saveMine} style={{ marginTop: 8 }}>
        {busy ? 'সেভ হচ্ছে…' : '💾 বায়োডাটা সেভ করুন'}</button>
    </div>}
    {tab === 'received' && <>
      {mine.err && <LoadErr err={mine.err} retry={mine.load} />}
      {!mine.err && received.length === 0 && <Empty text="এখনো কেউ আপনার বায়োডাটায় আগ্রহ জানাননি।" />}
      {received.map((it: any) => <div key={it.id} className="card">
        <b>💌 {it.from_name || it.sender_name || it.name || 'একজন ব্যবহারকারী'}</b>
        <span className="muted" style={{ display: 'block' }}>
          {[it.from_area || it.area, dt(it.created_at),
            it.status === 'accepted' ? '✅ আপনি রাজি হয়েছেন' : it.status === 'rejected' ? '❌ আপনি না করেছেন' : '⏳ আপনার উত্তরের অপেক্ষায়']
            .filter(Boolean).join(' · ')}
        </span>
        {it.message && <p>{it.message}</p>}
        {(!it.status || it.status === 'pending') && <div className="row" style={{ marginTop: 8 }}>
          <button className="btn small green" onClick={() => respond(it, 'accepted')}>✅ রাজি আছি</button>
          <button className="btn small grey" onClick={() => respond(it, 'rejected')}>❌ না</button>
        </div>}
        {it.status === 'accepted' && (it.from_phone || it.phone) &&
          <a className="btn small green" href={'tel:' + String(it.from_phone || it.phone).replace(/[^+\d]/g, '')}>
            📞 {it.from_phone || it.phone}</a>}
      </div>)}
    </>}
    {tab === 'sent' && <>
      {mine.err && <LoadErr err={mine.err} retry={mine.load} />}
      {!mine.err && sent.length === 0 && <Empty text="আপনি এখনো কারও বায়োডাটায় আগ্রহ পাঠাননি।" />}
      {sent.map((it: any) => <div key={it.id} className="card">
        <b>📤 {it.to_name || it.target_name || it.name || 'বায়োডাটা'}</b>
        <span className="muted" style={{ display: 'block' }}>
          {[dt(it.created_at),
            it.status === 'accepted' ? '✅ তিনি রাজি হয়েছেন' : it.status === 'rejected' ? '❌ তিনি না করেছেন' : '⏳ উত্তরের অপেক্ষায়']
            .filter(Boolean).join(' · ')}
        </span>
        {it.status === 'accepted' && (it.to_phone || it.phone) &&
          <a className="btn small green" href={'tel:' + String(it.to_phone || it.phone).replace(/[^+\d]/g, '')}>
            📞 {it.to_phone || it.phone}</a>}
      </div>)}
    </>}
  </div>;
}

/* ================= 🌊 জোয়ার ও ভ্রমণ ================= */
export function TideTravelView({ me, go }: any) {
  const [tab, setTab] = useState('tide');
  return <div>
    <div className="card">
      <h2>🏖 জোয়ার ও ভ্রমণ</h2>
      <Tabs tab={tab} set={setTab} tabs={[['tide', '🌊 জোয়ার-ভাটা'], ['travel', '🏖 ভ্রমণ']]} />
    </div>
    {tab === 'tide' ? <TideTab me={me} go={go} /> : <TravelTab me={me} go={go} />}
  </div>;
}
function TideTab({ me, go }: any) {
  const [place, setPlace] = useState('teknaf');
  const tides = useLoad('/tides?place=' + place, [place]);
  const boats = useLoad('/boat-info');
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const rows = arr(tides.data, 'tides', 'items', 'times');
  const boatList = arr(boats.data, 'boats', 'boat_info', 'items');
  const addBoat = async () => {
    if (!f.route?.trim() && !(f.from_place && f.to_place)) { toast('নৌকার রুট লিখুন'); return; }
    setBusy(true);
    try {
      await api('/boat-info', 'POST', f);
      toast('নৌকার তথ্য যোগ হয়েছে ✅'); setF({}); boats.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <div className="card">
      <h3>🌊 জোয়ার-ভাটার সময়</h3>
      <Chips value={place} set={setPlace} items={[['teknaf', 'টেকনাফ'], ['cox', "কক্সবাজার"]]} />
      <div className="p8-note">⚠️ এই সময়গুলো <b>আনুমানিক</b> — আবহাওয়া ও নদীর অবস্থায় বদলাতে পারে। নৌকায় ওঠার আগে ঘাটে/মাঝির কাছে নিশ্চিত হয়ে নিন।</div>
      {tides.err && <LoadErr err={tides.err} retry={tides.load} />}
      {!tides.err && tides.loading && <div className="muted">লোড হচ্ছে…</div>}
      {!tides.err && !tides.loading && rows.length === 0 &&
        <Empty text="এখন জোয়ার-ভাটার সময় দেখানো যাচ্ছে না। নিচের সরকারি লিংকে দেখুন।" />}
      {rows.length > 0 && <div className="tablewrap">
        <table>
          <thead><tr><th>তারিখ</th><th>সময়</th><th>জোয়ার/ভাটা</th><th>পানির উচ্চতা</th></tr></thead>
          <tbody>{rows.map((t: any, i: number) => (
            <tr key={i}>
              <td>{dOnly(t.date || t.time || t.at) || '—'}</td>
              <td><b>{t.time_label || (String(t.time || '').includes('T') ? dt(t.time) : t.time) || '—'}</b></td>
              <td>{t.type === 'high' || t.kind === 'high' ? '🌊 জোয়ার (উঁচু পানি)' : t.type === 'low' || t.kind === 'low' ? '🏖 ভাটা (নিচু পানি)' : t.type || t.kind || '—'}</td>
              <td>{t.height != null ? bn(t.height) + ' মি.' : '—'}</td>
            </tr>))}
          </tbody>
        </table>
      </div>}
      {tides.data?.note && <p className="muted">{tides.data.note}</p>}
      <div style={{ marginTop: 8 }}>
        <ExtBtn href={tides.data?.official_url || 'https://www.biwta.gov.bd'} label="🏛 সরকারি তথ্য (BIWTA)" />
      </div>
    </div>
    <div className="card">
      <h3>⛵ নৌকা/ট্রলারের তথ্য</h3>
      {boats.err && <LoadErr err={boats.err} retry={boats.load} />}
      {!boats.err && boats.loading && <div className="muted">লোড হচ্ছে…</div>}
      {!boats.err && !boats.loading && boatList.length === 0 &&
        <Empty text="এখনো নৌকার তথ্য যোগ হয়নি।" />}
      {boatList.map((b: any) => <div key={b.id} className="p8-listrow">
        <span style={{ flex: 1, minWidth: 0 }}>
          <b>⛵ {b.route || [b.from_place, b.to_place].filter(Boolean).join(' → ')}</b>
          <span className="muted" style={{ display: 'block' }}>
            {[b.time && '🕐 ' + b.time, b.fare != null && b.fare !== '' && 'ভাড়া: ' + taka(b.fare), b.note]
              .filter(Boolean).join(' · ')}
          </span>
        </span>
        {b.phone && <a className="btn small green" href={'tel:' + String(b.phone).replace(/[^+\d]/g, '')}>📞 {b.phone}</a>}
      </div>)}
      <p className="muted">সময় ও ভাড়া বদলাতে পারে — ঘাটে গিয়ে নিশ্চিত হোন।</p>
    </div>
    {isStaff(me)
      ? <div className="card">
          <h3>➕ নৌকার তথ্য যোগ করুন (কর্মীদের জন্য)</h3>
          <input placeholder="রুট * (যেমন: টেকনাফ → সেন্টমার্টিন)" value={f.route || ''} onChange={(e) => setF({ ...f, route: e.target.value })} />
          <div className="grid2">
            <input placeholder="ছাড়ার সময়" value={f.time || ''} onChange={(e) => setF({ ...f, time: e.target.value })} />
            <input placeholder="ভাড়া (টাকা)" type="number" min="0" value={f.fare || ''} onChange={(e) => setF({ ...f, fare: e.target.value })} />
          </div>
          <div className="grid2">
            <input placeholder="যোগাযোগের নম্বর" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            <input placeholder="নোট" value={f.note || ''} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </div>
          <button className="btn" disabled={busy} onClick={addBoat}>যোগ করুন</button>
        </div>
      : !me && <LoginNote go={go} text="নৌকার তথ্য কর্মীরা যোগ করেন।" />}
  </div>;
}
function TravelTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/travel');
  const itineraries = useLoad(me ? '/travel/itineraries' : null, [me?.id]);
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [review, setReview] = useState<any>({ rating: 5, body: '' });
  const [place, setPlace] = useState<any>({});
  const [preview, setPreview] = useState('');
  const [trip, setTrip] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const places = arr(data, 'places', 'items').filter((p: any) =>
    !q || [p.name, p.area].join(' ').toLowerCase().includes(q.toLowerCase()));
  const myTrips = arr(itineraries.data, 'itineraries', 'items');
  const stars = (n: any) => {
    const r = Math.round(Number(n) || 0);
    return r > 0 ? '⭐'.repeat(Math.min(5, r)) + ' ' + bn(Number(n).toFixed(1)) : 'এখনো রেটিং নেই';
  };
  const open = async (p: any) => {
    setDetail(p); setReviews([]);
    try {
      const r = await api('/travel/places/' + p.id);
      setDetail(r.place || p);
      setReviews(arr(r, 'reviews'));
    } catch (e) { errMsg(e); }
    window.scrollTo(0, 0);
  };
  const sendReview = async () => {
    if (!me) { toast('আগে লগইন করুন'); go('auth'); return; }
    setBusy(true);
    try {
      await api(`/travel/places/${detail.id}/reviews`, 'POST', { rating: Number(review.rating), body: review.body });
      toast('মতামত দেওয়া হয়েছে ✅'); setReview({ rating: 5, body: '' });
      open(detail); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const pick = async (file?: File) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file)); setBusy(true);
    try { const r = await uploadFile(file); setPlace((p: any) => ({ ...p, photo_url: r.url })); toast('ছবি আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const addPlace = async () => {
    if (!place.name?.trim()) { toast('জায়গার নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/travel/places', 'POST', place);
      toast('জায়গা যোগ হয়েছে ✅'); setPlace({}); setPreview(''); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const addTrip = async () => {
    if (!trip.title?.trim()) { toast('ভ্রমণ পরিকল্পনার নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/travel/itineraries', 'POST', trip);
      toast('ভ্রমণ পরিকল্পনা সেভ হয়েছে ✅'); setTrip({}); itineraries.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  if (detail) return <div>
    <div className="card">
      <button className="btn small grey" onClick={() => setDetail(null)}>⬅ সব জায়গা</button>
      {(detail.photo_url || detail.image_url) &&
        <img className="post-media" loading="lazy" src={detail.photo_url || detail.image_url} alt="" style={{ marginTop: 10 }} />}
      <h2>🏖 {detail.name}</h2>
      <div>{stars(detail.rating ?? detail.avg_rating)}{detail.review_count ? ` (${bn(detail.review_count)}টি মতামত)` : ''}</div>
      <div className="muted">{[detail.area && '📍 ' + detail.area, detail.best_time && '🗓 ভালো সময়: ' + detail.best_time].filter(Boolean).join(' · ')}</div>
      {detail.description && <p style={{ whiteSpace: 'pre-wrap' }}>{detail.description}</p>}
      {detail.how_to_go && <p>🚌 <b>কীভাবে যাবেন:</b> {detail.how_to_go}</p>}
    </div>
    <div className="card">
      <h3>💬 ভ্রমণকারীদের মতামত</h3>
      {reviews.length === 0 && <div className="muted">এখনো কেউ মতামত দেননি — প্রথম মতামতটা আপনার হোক।</div>}
      {reviews.map((r: any) => <div key={r.id} className="p8-listrow">
        <span style={{ flex: 1, minWidth: 0 }}>
          <b>{r.author_name || r.name || 'ভ্রমণকারী'}</b> {stars(r.rating)}
          <span style={{ display: 'block' }}>{r.body}</span>
          <span className="muted">{dt(r.created_at)}</span>
        </span>
      </div>)}
      {me
        ? <div style={{ marginTop: 10 }}>
            <label className="muted">আপনার রেটিং
              <select value={review.rating} onChange={(e) => setReview({ ...review, rating: e.target.value })}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'⭐'.repeat(n)} ({bn(n)})</option>)}
              </select></label>
            <textarea placeholder="আপনার অভিজ্ঞতা লিখুন…" value={review.body}
              onChange={(e) => setReview({ ...review, body: e.target.value })} />
            <button className="btn" disabled={busy} onClick={sendReview}>মতামত দিন</button>
          </div>
        : <button className="btn small" onClick={() => go('auth')}>মতামত দিতে লগইন করুন</button>}
    </div>
  </div>;
  return <div>
    <div className="card">
      <h3>🏖 ঘোরার জায়গা</h3>
      <input placeholder="🔍 জায়গা / এলাকা খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!err && loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!err && !loading && places.length === 0 && <Empty text="এখনো কোনো ঘোরার জায়গা যোগ হয়নি।" />}
    <div className="p8-grid">
      {places.map((p: any) => (
        <button key={p.id} className="p8-placecard" onClick={() => open(p)}>
          {(p.photo_url || p.image_url)
            ? <img loading="lazy" src={p.photo_url || p.image_url} alt="" />
            : <span className="p8-placeicon">🏖</span>}
          <b>{p.name}</b>
          <span className="muted">{p.area ? '📍 ' + p.area : ''}</span>
          <span>{stars(p.rating ?? p.avg_rating)}</span>
        </button>))}
    </div>
    {me
      ? <>
          <div className="card">
            <h3>➕ ঘোরার জায়গা যোগ করুন</h3>
            <input placeholder="জায়গার নাম *" value={place.name || ''} onChange={(e) => setPlace({ ...place, name: e.target.value })} />
            <div className="grid2">
              <input placeholder="এলাকা" value={place.area || ''} onChange={(e) => setPlace({ ...place, area: e.target.value })} />
              <input placeholder="যাওয়ার ভালো সময়" value={place.best_time || ''} onChange={(e) => setPlace({ ...place, best_time: e.target.value })} />
            </div>
            <textarea placeholder="জায়গাটা সম্পর্কে লিখুন" value={place.description || ''} onChange={(e) => setPlace({ ...place, description: e.target.value })} />
            <input placeholder="কীভাবে যাবেন" value={place.how_to_go || ''} onChange={(e) => setPlace({ ...place, how_to_go: e.target.value })} />
            <div className="row">
              <label className="btn grey" style={{ display: 'inline-block' }}>🖼 ছবি দিন
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
              {preview && <img src={preview} alt="" className="p8-thumb" />}
            </div>
            <button className="btn" disabled={busy} onClick={addPlace} style={{ marginTop: 8 }}>যোগ করুন</button>
          </div>
          <div className="card">
            <h3>🗓 আমার ভ্রমণ পরিকল্পনা</h3>
            {myTrips.length === 0 && <div className="muted">এখনো কোনো পরিকল্পনা সেভ করা নেই।</div>}
            {myTrips.map((t: any) => <div key={t.id} className="p8-listrow">
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>🗓 {t.title}</b>
                <span className="muted" style={{ display: 'block' }}>
                  {[t.days && bn(t.days) + ' দিন', t.start_date && dOnly(t.start_date)].filter(Boolean).join(' · ')}
                </span>
                {t.plan && <span style={{ display: 'block', whiteSpace: 'pre-wrap' }}>{t.plan}</span>}
              </span>
            </div>)}
            <input placeholder="পরিকল্পনার নাম * (যেমন: সেন্টমার্টিন ভ্রমণ)" value={trip.title || ''}
              onChange={(e) => setTrip({ ...trip, title: e.target.value })} />
            <div className="grid2">
              <input placeholder="কয় দিন" type="number" min="1" value={trip.days || ''}
                onChange={(e) => setTrip({ ...trip, days: e.target.value })} />
              <label className="muted">শুরুর তারিখ<input type="date" value={trip.start_date || ''}
                onChange={(e) => setTrip({ ...trip, start_date: e.target.value })} /></label>
            </div>
            <textarea placeholder="দিন অনুযায়ী পরিকল্পনা লিখুন…" value={trip.plan || ''}
              onChange={(e) => setTrip({ ...trip, plan: e.target.value })} />
            <button className="btn" disabled={busy} onClick={addTrip}>পরিকল্পনা সেভ করুন</button>
          </div>
        </>
      : <LoginNote go={go} text="➕ জায়গা যোগ করতে ও ভ্রমণ পরিকল্পনা সেভ রাখতে লগইন করুন।" />}
  </div>;
}

/* ================= 🤝 এনজিও ও ইউনিয়ন ================= */
const ORG_KINDS: [string, string][] = [['ngo', '🤝 এনজিও'], ['union', '🏛 ইউনিয়ন পরিষদ'], ['helpline', '☎️ হেল্পলাইন']];
export function OrgView({ me, go }: any) {
  const [kind, setKind] = useState('ngo');
  const [q, setQ] = useState('');
  const { data, err, loading, load } = useLoad('/org-directory');
  const [f, setF] = useState<any>({ kind: 'ngo' });
  const [busy, setBusy] = useState(false);
  const all = arr(data, 'orgs', 'items', 'directory');
  const list = all.filter((o: any) =>
    (o.kind || 'ngo') === kind &&
    (!q || [o.name, o.area, o.services].join(' ').toLowerCase().includes(q.toLowerCase())));
  const submit = async () => {
    if (!f.name?.trim()) { toast('নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/org-directory', 'POST', f);
      toast('যোগ হয়েছে ✅'); setF({ kind }); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <div className="card">
      <h2>🤝 এনজিও ও ইউনিয়ন</h2>
      <p className="muted">এলাকার এনজিও, ইউনিয়ন পরিষদ আর হেল্পলাইনের তথ্য। তথ্য ব্যবহারকারীদের দেওয়া হতে পারে — যাওয়ার আগে ফোনে নিশ্চিত হোন।</p>
      <Tabs tab={kind} set={(k) => { setKind(k); setF((p: any) => ({ ...p, kind: k })); }} tabs={ORG_KINDS} />
      <input placeholder="🔍 নাম / এলাকা / সেবা খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!err && loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!err && !loading && list.length === 0 && <Empty text="এই বিভাগে এখনো কিছু যোগ হয়নি।" />}
    {list.map((o: any) => <div key={o.id} className="card">
      <h3>{ORG_KINDS.find(([k]) => k === (o.kind || 'ngo'))?.[1].split(' ')[0]} {o.name}</h3>
      <div className="muted">{[o.area && '📍 ' + o.area, o.address].filter(Boolean).join(' · ')}</div>
      {o.services && <p>🛎 <b>সেবা:</b> {o.services}</p>}
      {o.description && <p style={{ whiteSpace: 'pre-wrap' }}>{o.description}</p>}
      <div className="row">
        {o.phone && <a className="btn small green" href={'tel:' + String(o.phone).replace(/[^+\d]/g, '')}>📞 {o.phone}</a>}
        {o.email && <a className="btn small grey" href={'mailto:' + o.email}>✉️ {o.email}</a>}
        {o.website && <ExtBtn href={o.website} label="🌐 ওয়েবসাইট" />}
      </div>
    </div>)}
    {me
      ? <div className="card">
          <h3>➕ যোগ করুন ({ORG_KINDS.find(([k]) => k === kind)?.[1]})</h3>
          <input placeholder="নাম *" value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <div className="grid2">
            <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => setF({ ...f, area: e.target.value })} />
            <input placeholder="ঠিকানা" value={f.address || ''} onChange={(e) => setF({ ...f, address: e.target.value })} />
          </div>
          <div className="grid2">
            <input placeholder="ফোন নম্বর" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            <input placeholder="ইমেইল (ঐচ্ছিক)" value={f.email || ''} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </div>
          <input placeholder="কী কী সেবা পাওয়া যায়" value={f.services || ''} onChange={(e) => setF({ ...f, services: e.target.value })} />
          <textarea placeholder="বিস্তারিত (ঐচ্ছিক)" value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <button className="btn" disabled={busy} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : 'যোগ করুন'}</button>
        </div>
      : <LoginNote go={go} text="➕ এনজিও/ইউনিয়নের তথ্য যোগ করতে লগইন করুন।" />}
  </div>;
}

/* ================= 🏅 পয়েন্ট ও ব্যাজ ================= */
export function PointsView({ me, go }: any) {
  const mine = useLoad(me ? '/points' : null, [me?.id]);
  const board = useLoad('/points/leaderboard');
  if (!me) return <LoginNote go={go} text="🏅 আপনার পয়েন্ট ও ব্যাজ দেখতে লগইন করুন।" />;
  const d = mine.data || {};
  const badges = arr(d, 'badges');
  const breakdown = arr(d, 'breakdown', 'history', 'events');
  const leaders = arr(board.data, 'leaderboard', 'items', 'users');
  const points = d.points ?? d.total ?? d.balance ?? 0;
  const level = d.level ?? d.level_name ?? '';
  const nextAt = d.next_level_at ?? d.next_level_points;
  return <div>
    <div className="card" style={{ textAlign: 'center' }}>
      <h2>🏅 পয়েন্ট ও ব্যাজ</h2>
      {mine.err && <LoadErr err={mine.err} retry={mine.load} />}
      {!mine.err && mine.loading && <div className="muted">লোড হচ্ছে…</div>}
      {!mine.err && !mine.loading && <>
        <div className="p8-bigpoints">{bn(points)}</div>
        <div className="muted">আপনার পয়েন্ট</div>
        {level !== '' && <div style={{ marginTop: 6 }}><span className="pill">🏆 লেভেল: {typeof level === 'number' ? bn(level) : level}</span></div>}
        {nextAt != null && Number(nextAt) > Number(points) &&
          <div className="muted" style={{ marginTop: 6 }}>পরের লেভেলে যেতে আরও {bn(Number(nextAt) - Number(points))} পয়েন্ট লাগবে।</div>}
      </>}
      <div className="p8-note" style={{ textAlign: 'left', marginTop: 12 }}>
        ℹ️ পয়েন্ট শুধু সম্মান ও উৎসাহের জন্য — এর কোনো টাকার মূল্য নেই, টাকায় বদলানো যায় না। পোস্ট, মন্তব্য আর ভালো কাজে পয়েন্ট বাড়ে।
      </div>
    </div>
    <div className="card">
      <h3>🎖 আমার ব্যাজ</h3>
      {badges.length === 0 && <Empty text="এখনো কোনো ব্যাজ পাননি। সক্রিয় থাকলেই ব্যাজ আসবে।" />}
      <div className="p8-badgegrid">
        {badges.map((b: any, i: number) => (
          <div key={b.id ?? i} className={'p8-badgecard' + (b.earned === false ? ' p8-badge-locked' : '')}>
            <span className="p8-badgeicon">{b.icon || '🏅'}</span>
            <b>{b.label || b.name || b.title || 'ব্যাজ'}</b>
            {typeof b.progress === 'number' && b.target && <span className="muted">{bn(b.progress)}/{bn(b.target)}</span>}
            {b.description && <span className="muted">{b.description}</span>}
            {b.earned === false && <span className="muted">🔒 এখনো পাননি</span>}
            {b.earned_at && <span className="muted">{dOnly(b.earned_at)}</span>}
          </div>))}
      </div>
    </div>
    {breakdown.length > 0 && <div className="card">
      <h3>🧾 পয়েন্টের হিসাব</h3>
      {breakdown.map((x: any, i: number) => (
        <div key={x.id ?? i} className="p8-listrow">
          <span style={{ flex: 1, minWidth: 0 }}>
            {x.reason || x.label || x.action || 'পয়েন্ট'}
            <span className="muted" style={{ display: 'block' }}>{dt(x.created_at)}</span>
          </span>
          <b className={Number(x.points ?? x.amount) >= 0 ? 'p8-plus' : 'p8-minus'}>
            {Number(x.points ?? x.amount) >= 0 ? '+' : ''}{bn(x.points ?? x.amount)}
          </b>
        </div>))}
    </div>}
    <div className="card">
      <h3>🏆 সেরাদের তালিকা</h3>
      {board.err && <LoadErr err={board.err} retry={board.load} />}
      {!board.err && board.loading && <div className="muted">লোড হচ্ছে…</div>}
      {!board.err && !board.loading && leaders.length === 0 && <Empty text="এখনো কারও পয়েন্ট হয়নি।" />}
      {leaders.map((u: any, i: number) => (
        <div key={u.id ?? u.user_id ?? i} className="p8-listrow">
          <span className="p8-rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : bn(i + 1)}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>{u.name || u.user_name || 'ব্যবহারকারী'}</b>
            {(u.level != null && u.level !== '') &&
              <span className="muted" style={{ display: 'block' }}>লেভেল {typeof u.level === 'number' ? bn(u.level) : u.level}</span>}
          </span>
          <b>{bn(u.points ?? u.total ?? 0)} পয়েন্ট</b>
        </div>))}
    </div>
  </div>;
}

/* ================= 📸 প্রতিযোগিতা ================= */
export function ContestView({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/contests');
  const [detail, setDetail] = useState<any>(null);
  const [entries, setEntries] = useState<any[]>([]);
  const [f, setF] = useState<any>({ category: 'photo' });
  const [entry, setEntry] = useState<any>({});
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [voted, setVoted] = useState<number[]>([]);
  const contests = arr(data, 'contests', 'items');
  const open = async (c: any) => {
    setDetail(c); setEntries([]);
    try {
      const r = await api('/contests/' + c.id);
      setDetail(r.contest || c);
      setEntries(arr(r, 'entries'));
    } catch (e) { errMsg(e); }
    window.scrollTo(0, 0);
  };
  const create = async () => {
    if (!f.title?.trim()) { toast('প্রতিযোগিতার নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/contests', 'POST', f);
      toast('প্রতিযোগিতা শুরু হয়েছে ✅'); setF({ category: 'photo' }); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const pick = async (file?: File) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file)); setBusy(true);
    try { const r = await uploadFile(file); setEntry((p: any) => ({ ...p, photo_url: r.url })); toast('ছবি আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const enter = async () => {
    if (!entry.photo_url && !entry.video_url?.trim()) { toast('ছবি দিন অথবা ভিডিওর লিংক দিন'); return; }
    setBusy(true);
    try {
      await api(`/contests/${detail.id}/entries`, 'POST', entry);
      toast('আপনার অংশগ্রহণ জমা হয়েছে ✅'); setEntry({}); setPreview('');
      open(detail);
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const vote = async (e: any) => {
    if (!me) { toast('আগে লগইন করুন'); go('auth'); return; }
    try {
      await api(`/contests/entries/${e.id}/vote`, 'POST', {});
      setVoted([...voted, e.id]);
      setEntries(entries.map((x) => x.id === e.id ? { ...x, votes: Number(x.votes || 0) + 1 } : x));
      toast('ভোট দেওয়া হয়েছে ✅');
    } catch (err2) { errMsg(err2); }
  };
  if (detail) {
    const deadline = detail.deadline || detail.ends_at;
    const over = deadline ? new Date(deadline).getTime() < Date.now() : !!detail.finished;
    const sorted = [...entries].sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0));
    const winner = entries.find((e) => e.is_winner || e.winner) ||
      (detail.winner_entry_id ? entries.find((e) => e.id === detail.winner_entry_id) : null);
    const top = over && sorted.length > 0 ? (winner || sorted[0]) : null;
    return <div>
      <div className="card">
        <button className="btn small grey" onClick={() => { setDetail(null); load(); }}>⬅ সব প্রতিযোগিতা</button>
        <h2>📸 {detail.title}</h2>
        <div className="muted">
          {[detail.category === 'talent' ? '🎤 প্রতিভা' : '📸 ছবি',
            deadline && (over ? '⏰ শেষ হয়েছে: ' : '⏰ শেষ সময়: ') + dt(deadline),
            bn(entries.length) + 'টি অংশগ্রহণ'].filter(Boolean).join(' · ')}
        </div>
        {detail.description && <p style={{ whiteSpace: 'pre-wrap' }}>{detail.description}</p>}
        {detail.prize && <p>🎁 <b>পুরস্কার:</b> {detail.prize}</p>}
      </div>
      {top && <div className="card p8-winner">
        <div style={{ fontSize: 40 }}>🏆</div>
        <h3>{winner ? 'বিজয়ী' : 'সর্বোচ্চ ভোট পেয়েছেন'}: {top.author_name || top.name || 'অংশগ্রহণকারী'}</h3>
        <div>🗳 {bn(top.votes || 0)} ভোট{top.caption ? ' · ' + top.caption : ''}</div>
        {!winner && <div className="muted">চূড়ান্ত বিজয়ী ঘোষণা আয়োজক করবেন।</div>}
      </div>}
      {entries.length === 0
        ? <Empty text="এখনো কেউ অংশ নেননি — প্রথম অংশগ্রহণটা আপনার হোক।" />
        : <div className="p8-grid">
            {sorted.map((e: any) => (
              <div key={e.id} className="card p8-entrycard">
                {(e.photo_url || e.image_url) && <img loading="lazy" src={e.photo_url || e.image_url} alt="" />}
                {e.video_url && <div style={{ marginBottom: 6 }}>
                  <ExtBtn href={e.video_url} label="🎬 ভিডিও দেখুন" /></div>}
                <b>{e.author_name || e.name || 'অংশগ্রহণকারী'}</b>
                {e.caption && <span className="muted" style={{ display: 'block' }}>{e.caption}</span>}
                <span>🗳 {bn(e.votes || 0)} ভোট</span>
                {!over && <button className="btn small" disabled={voted.includes(e.id)} onClick={() => vote(e)}>
                  {voted.includes(e.id) ? '✅ ভোট দিয়েছেন' : '❤️ ভোট দিন'}</button>}
              </div>))}
          </div>}
      {!over && (me
        ? <div className="card">
            <h3>➕ অংশ নিন</h3>
            <div className="row">
              <label className="btn grey" style={{ display: 'inline-block' }}>🖼 ছবি দিন
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
              {preview && <img src={preview} alt="" className="p8-thumb" />}
            </div>
            <input placeholder="অথবা প্রতিভার ভিডিওর লিংক (https://…)" value={entry.video_url || ''}
              onChange={(e) => setEntry({ ...entry, video_url: e.target.value })} />
            <input placeholder="ছবি/ভিডিও সম্পর্কে এক লাইন" value={entry.caption || ''}
              onChange={(e) => setEntry({ ...entry, caption: e.target.value })} />
            <button className="btn" disabled={busy} onClick={enter}>{busy ? 'অপেক্ষা করুন…' : 'জমা দিন'}</button>
            <p className="muted">শুধু নিজের তোলা ছবি/নিজের প্রতিভার ভিডিও দিন। অন্যের কাজ নিজের বলে দিলে বাদ পড়তে পারেন।</p>
          </div>
        : <LoginNote go={go} text="➕ অংশ নিতে ও ভোট দিতে লগইন করুন।" />)}
    </div>;
  }
  return <div>
    <div className="card">
      <h2>📸 প্রতিযোগিতা</h2>
      <p className="muted">ছবি আর প্রতিভার প্রতিযোগিতা — অংশ নিন, ভোট দিন, বিজয়ী হোন।</p>
    </div>
    {err && <LoadErr err={err} retry={load} />}
    {!err && loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!err && !loading && contests.length === 0 && <Empty text="এখনো কোনো প্রতিযোগিতা চলছে না।" />}
    {contests.map((c: any) => {
      const deadline = c.deadline || c.ends_at;
      const over = deadline ? new Date(deadline).getTime() < Date.now() : !!c.finished;
      return <div key={c.id} className="card">
        <span className="pill">{c.category === 'talent' ? '🎤 প্রতিভা' : '📸 ছবি'}</span>{' '}
        <span className="pill">{over ? '⏰ শেষ হয়েছে' : '🟢 চলছে'}</span>
        <h3>{c.title}</h3>
        {c.description && <p className="p8-clamp">{c.description}</p>}
        <div className="muted">
          {[deadline && 'শেষ সময়: ' + dt(deadline),
            c.entry_count != null && bn(c.entry_count) + 'টি অংশগ্রহণ',
            c.prize && '🎁 ' + c.prize].filter(Boolean).join(' · ')}
        </div>
        <button className="btn small" style={{ marginTop: 8 }} onClick={() => open(c)}>👁 দেখুন ও অংশ নিন</button>
      </div>;
    })}
    {me
      ? <div className="card">
          <h3>➕ নতুন প্রতিযোগিতা শুরু করুন</h3>
          <input placeholder="প্রতিযোগিতার নাম * (যেমন: সেরা সীমান্তের ছবি)" value={f.title || ''}
            onChange={(e) => setF({ ...f, title: e.target.value })} />
          <div className="grid2">
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              <option value="photo">📸 ছবি প্রতিযোগিতা</option>
              <option value="talent">🎤 প্রতিভা প্রতিযোগিতা</option>
            </select>
            <label className="muted">শেষ সময়<input type="datetime-local" value={f.deadline || ''}
              onChange={(e) => setF({ ...f, deadline: e.target.value })} /></label>
          </div>
          <textarea placeholder="নিয়ম ও বিস্তারিত লিখুন" value={f.description || ''}
            onChange={(e) => setF({ ...f, description: e.target.value })} />
          <input placeholder="পুরস্কার (ঐচ্ছিক)" value={f.prize || ''} onChange={(e) => setF({ ...f, prize: e.target.value })} />
          <button className="btn" disabled={busy} onClick={create}>{busy ? 'অপেক্ষা করুন…' : 'শুরু করুন'}</button>
        </div>
      : <LoginNote go={go} text="➕ প্রতিযোগিতা শুরু করতে লগইন করুন।" />}
  </div>;
}

/* ================= 🎵 গান ================= */
export function MusicView({ me, go }: any) {
  const tracksQ = useLoad('/music/tracks');
  const playlistsQ = useLoad(me ? '/music/playlists' : null, [me?.id]);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [idx, setIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [q, setQ] = useState('');
  const [up, setUp] = useState<any>({});
  const [plName, setPlName] = useState('');
  const [addTo, setAddTo] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const tracks = arr(tracksQ.data, 'tracks', 'items').filter((t: any) =>
    !q || [t.title, t.artist].join(' ').toLowerCase().includes(q.toLowerCase()));
  const playlists = arr(playlistsQ.data, 'playlists', 'items');
  const current = idx >= 0 ? queue[idx] : null;
  const trackUrl = (t: any) => t?.audio_url || t?.url || t?.media_url || '';

  const playAt = (list: any[], i: number) => {
    if (!list[i]) return;
    setQueue(list); setIdx(i);
    const t = list[i];
    api(`/music/tracks/${t.id}/play`, 'POST', {}).catch(() => { /* গোনা না হলেও গান চলবে */ });
  };
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !current) return;
    a.src = trackUrl(current);
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, [current?.id, idx]);
  const step = (dir: 1 | -1) => {
    if (queue.length === 0) return;
    let next: number;
    if (shuffle && queue.length > 1) {
      do { next = Math.floor(Math.random() * queue.length); } while (next === idx);
    } else {
      next = idx + dir;
      if (next >= queue.length) next = 0;
      if (next < 0) next = queue.length - 1;
    }
    playAt(queue, next);
  };
  const onEnded = () => {
    if (repeat && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setPlaying(false));
    } else if (queue.length > 1) step(1);
    else setPlaying(false);
  };
  const toggle = () => {
    const a = audioRef.current; if (!a) return;
    if (a.paused) a.play().then(() => setPlaying(true)).catch(() => toast('গান চালানো যাচ্ছে না'));
    else { a.pause(); setPlaying(false); }
  };
  const pickAudio = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await uploadFile(file);
      setUp((p: any) => ({ ...p, audio_url: r.url, title: p.title || file.name.replace(/\.[^.]+$/, '') }));
      toast('অডিও আপলোড হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const upload = async () => {
    if (!up.audio_url) { toast('আগে অডিও ফাইল বেছে নিন'); return; }
    if (!up.title?.trim()) { toast('গানের নাম লিখুন'); return; }
    setBusy(true);
    try {
      await api('/music/tracks', 'POST', up);
      toast('গান প্রকাশ হয়েছে ✅'); setUp({}); tracksQ.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const createPlaylist = async () => {
    if (!plName.trim()) { toast('প্লেলিস্টের নাম লিখুন'); return; }
    try {
      await api('/music/playlists', 'POST', { name: plName.trim(), title: plName.trim() });
      toast('প্লেলিস্ট তৈরি হয়েছে ✅'); setPlName(''); playlistsQ.load();
    } catch (e) { errMsg(e); }
  };
  const addTrack = async (t: any) => {
    const pid = addTo[t.id];
    if (!pid) { toast('কোন প্লেলিস্টে রাখবেন বেছে নিন'); return; }
    try {
      await api(`/music/playlists/${pid}/tracks`, 'POST', { track_id: t.id });
      toast('প্লেলিস্টে যোগ হয়েছে ✅'); playlistsQ.load();
    } catch (e) { errMsg(e); }
  };
  const playPlaylist = (pl: any) => {
    const list = arr(pl, 'tracks', 'items');
    if (list.length === 0) { toast('এই প্লেলিস্টে এখনো গান নেই'); return; }
    playAt(list, 0);
    toast('▶️ ' + (pl.name || pl.title || 'প্লেলিস্ট') + ' চলছে');
  };
  const delPlaylist = async (pl: any) => {
    if (!confirm('সত্যিই এই প্লেলিস্ট মুছে ফেলবেন?')) return;
    try { await api('/music/playlists/' + pl.id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); playlistsQ.load(); }
    catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card">
      <h2>🎵 গান</h2>
      <input placeholder="🔍 গান / শিল্পী খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
    </div>
    {current && <div className="card p8-player">
      <div className="p8-nowplaying">🎵 {current.title || 'নামহীন গান'}</div>
      <div className="muted">{[current.artist, queue.length > 1 && `তালিকায় ${bn(idx + 1)}/${bn(queue.length)}`].filter(Boolean).join(' · ')}</div>
      <audio ref={audioRef} controls preload="none" onEnded={onEnded}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} style={{ width: '100%', marginTop: 8 }} />
      <div className="row" style={{ justifyContent: 'center', marginTop: 6 }}>
        <button className="btn small grey" onClick={() => step(-1)} aria-label="আগের গান">⏮ আগের</button>
        <button className="btn small" onClick={toggle}>{playing ? '⏸ থামান' : '▶️ চালান'}</button>
        <button className="btn small grey" onClick={() => step(1)} aria-label="পরের গান">পরের ⏭</button>
        <button className={'btn small ' + (shuffle ? 'green' : 'grey')} onClick={() => setShuffle(!shuffle)}>
          🔀 এলোমেলো{shuffle ? ' ✅' : ''}</button>
        <button className={'btn small ' + (repeat ? 'green' : 'grey')} onClick={() => setRepeat(!repeat)}>
          🔁 আবার{repeat ? ' ✅' : ''}</button>
      </div>
    </div>}
    {!current && <audio ref={audioRef} style={{ display: 'none' }} />}
    {tracksQ.err && <LoadErr err={tracksQ.err} retry={tracksQ.load} />}
    {!tracksQ.err && tracksQ.loading && <div className="card empty">লোড হচ্ছে…</div>}
    {!tracksQ.err && !tracksQ.loading && tracks.length === 0 &&
      <Empty text="এখনো কোনো গান আপলোড হয়নি।" />}
    {tracks.map((t: any, i: number) => (
      <div key={t.id} className="card">
        <div className="row">
          <button className="btn small" onClick={() => playAt(tracks, i)} aria-label="চালান">▶️</button>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>{t.title || 'নামহীন গান'}</b>
            <span className="muted" style={{ display: 'block' }}>
              {[t.artist, t.plays != null && '▶ ' + bn(t.plays) + ' বার শোনা হয়েছে',
                t.uploader_name && 'আপলোড: ' + t.uploader_name].filter(Boolean).join(' · ')}
            </span>
          </span>
        </div>
        {me && playlists.length > 0 && <div className="row" style={{ marginTop: 8 }}>
          <select value={addTo[t.id] || ''} onChange={(e) => setAddTo({ ...addTo, [t.id]: e.target.value })}
            style={{ flex: 1, minWidth: 140 }}>
            <option value="">প্লেলিস্ট বেছে নিন</option>
            {playlists.map((pl: any) => <option key={pl.id} value={pl.id}>{pl.name || pl.title}</option>)}
          </select>
          <button className="btn small grey" onClick={() => addTrack(t)}>➕ প্লেলিস্টে রাখুন</button>
        </div>}
      </div>))}
    {me
      ? <>
          <div className="card">
            <h3>🎧 আমার প্লেলিস্ট</h3>
            {playlistsQ.err && <LoadErr err={playlistsQ.err} retry={playlistsQ.load} />}
            {!playlistsQ.err && playlists.length === 0 && <div className="muted">এখনো প্লেলিস্ট বানাননি।</div>}
            {playlists.map((pl: any) => (
              <div key={pl.id} className="p8-listrow">
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>🎧 {pl.name || pl.title}</b>
                  <span className="muted" style={{ display: 'block' }}>
                    {bn(arr(pl, 'tracks', 'items').length || pl.track_count || 0)}টি গান</span>
                </span>
                <button className="btn small" onClick={() => playPlaylist(pl)}>▶️ চালান</button>
                <button className="btn small grey" onClick={() => delPlaylist(pl)}>🗑</button>
              </div>))}
            <div className="row" style={{ marginTop: 8 }}>
              <input placeholder="নতুন প্লেলিস্টের নাম" value={plName} onChange={(e) => setPlName(e.target.value)}
                style={{ flex: 1, minWidth: 140 }} />
              <button className="btn" onClick={createPlaylist}>➕ বানান</button>
            </div>
          </div>
          <div className="card">
            <h3>⬆️ গান আপলোড করুন</h3>
            <div className="p8-note">⚠️ শুধু <b>নিজের গাওয়া/বানানো</b> অথবা <b>অনুমতি থাকা</b> অডিও আপলোড করুন। অন্যের গান অনুমতি ছাড়া আপলোড করলে মুছে দেওয়া হতে পারে।</div>
            <label className="btn grey" style={{ display: 'inline-block' }}>🎵 অডিও ফাইল বেছে নিন
              <input type="file" accept="audio/*" style={{ display: 'none' }}
                onChange={(e) => { pickAudio(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {up.audio_url && <span className="muted"> ✅ অডিও তৈরি</span>}
            <input placeholder="গানের নাম *" value={up.title || ''} onChange={(e) => setUp({ ...up, title: e.target.value })} />
            <input placeholder="শিল্পীর নাম" value={up.artist || ''} onChange={(e) => setUp({ ...up, artist: e.target.value })} />
            <button className="btn" disabled={busy} onClick={upload}>{busy ? 'অপেক্ষা করুন…' : 'প্রকাশ করুন'}</button>
          </div>
        </>
      : <LoginNote go={go} text="⬆️ গান আপলোড ও প্লেলিস্ট বানাতে লগইন করুন। শোনা সবার জন্য খোলা।" />}
  </div>;
}
