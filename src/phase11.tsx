import React, { useEffect, useRef, useState } from 'react';
import { api, uploadFile } from './api';
import { Empty, toast, errMsg } from './components';
import { QrCard } from './phase6';

// Phase 11: নিউজ স্টুডিও, ডিজাইন, চিঠি ও চুক্তি, দ্বীন, কোরবানি ও হজ,
// খাবার ও স্বাস্থ্য, জরুরি ও এলাকা, মাছ ও নৌকা, গান ও কণ্ঠ, কাজের বোর্ড, সবার জন্য।
// Backend contract (studio11/design11/letters11/agreements11/deen11/qurbani11/
// menu11/clinic11/sos11/issues11/fish11/music11/voice11/notes11/mind11/
// kanban11/labels11/access11) অনুযায়ী; আকার অনিশ্চিত জায়গায় defensive
// parsing (arr/pick)। কোনো ভুয়া ডেটা নয় — খালি থাকলে সৎ খালি অবস্থা,
// ক্যামেরা/মাইক/লোকেশন না চললে সৎ বার্তা (HTTPS লাগতে পারে)।

const bn = (n: any) => Number(n || 0).toLocaleString('bn-BD');
const taka = (n: any) => '৳' + Number(n || 0).toLocaleString('bn-BD', { maximumFractionDigits: 2 });
const dt = (s: any) => {
  if (!s) return '';
  const str = String(s);
  const d = new Date(str.length <= 10 ? str + 'T12:00:00' : str.endsWith('Z') || str.includes('+') ? str : str + 'Z');
  return isNaN(d.getTime()) ? str : d.toLocaleString('bn-BD');
};
const arr = (r: any, ...keys: string[]): any[] => {
  if (Array.isArray(r)) return r;
  for (const k of keys) if (Array.isArray(r?.[k])) return r[k];
  if (Array.isArray(r?.items)) return r.items;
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
// uploadFile শুধু {url,kind} দেয়; contract-এর media_id-র পাশাপাশি media_url-ও পাঠাই।
const mediaFields = (up: any) => ({ media_id: up?.id ?? up?.url, media_url: up?.url });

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
async function act(fn: () => Promise<any>, msg: string, reload?: () => void) {
  try { const r = await fn(); if (msg) toast(msg); reload?.(); return r; }
  catch (e) { errMsg(e); return null; }
}
function Head({ icon, title, sub, tabs, tab, set }: any) {
  return <div className="card"><h2>{icon} {title}</h2><p className="muted">{sub}</p>
    {tabs && <Tabs tabs={tabs} tab={tab} set={set} />}</div>;
}
const Note = ({ children }: any) => <div className="p10-note">{children}</div>;

/* ---------------- canvas / download / print helpers ---------------- */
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
function drawCover(ctx: CanvasRenderingContext2D, img: any, x: number, y: number, w: number, h: number) {
  const iw = img.videoWidth || img.width || w, ih = img.videoHeight || img.height || h;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale, dh = ih * scale;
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
const FONT = "'Noto Sans Bengali', system-ui, sans-serif";
const GRADIENTS: [string, string, string][] = [
  ['সবুজ', '#0a7d3b', '#063d1e'], ['লাল-সবুজ', '#c62828', '#0a7d3b'],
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
function printOnly() {
  document.body.classList.add('p11-printing');
  const off = () => { document.body.classList.remove('p11-printing'); window.removeEventListener('afterprint', off); };
  window.addEventListener('afterprint', off);
  setTimeout(() => window.print(), 60);
}
async function postCanvasToFeed(cv: HTMLCanvasElement | null, body: string, go: any) {
  if (!cv) return;
  const blob = await canvasBlob(cv, 'image/jpeg', 0.9);
  const up = await uploadFile(new File([blob], 'jago-simanto.jpg', { type: 'image/jpeg' }));
  await api('/posts', 'POST', { type: 'photo', body, media_url: up.url, media_kind: 'image', audience: 'public' });
  toast('ফিডে পোস্ট হয়েছে ✅'); go('home');
}
const Swatches = ({ value, set }: { value: number; set: (i: number) => void }) => (
  <div className="row">{GRADIENTS.map((g, i) => (
    <button key={g[0]} type="button" title={g[0]} aria-label={g[0]} onClick={() => set(i)}
      className="p10-swatch" style={{ background: `linear-gradient(135deg,${g[1]},${g[2]})`, outline: value === i ? '3px solid var(--accent)' : 'none' }} />))}
  </div>
);

/* ================= 🎬 নিউজ স্টুডিও ================= */
export function Studio11View({ me, go }: any) {
  const [tab, setTab] = useState('tele');
  return <div>
    <Head icon="🎬" title="নিউজ স্টুডিও" sub="টেলিপ্রম্পটার দিয়ে খবর পড়ুন, ক্যামেরা ও গ্রিন স্ক্রিনে ভিডিও রেকর্ড করুন।"
      tabs={[['tele', '🎙 টেলিপ্রম্পটার'], ['camera', '🎥 ক্যামেরা ও গ্রিন স্ক্রিন']]} tab={tab} set={setTab} />
    {tab === 'tele' && <Teleprompter me={me} go={go} />}
    {tab === 'camera' && <StudioCamera me={me} go={go} />}
  </div>;
}
function Teleprompter({ me, go }: any) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(3);
  const [font, setFont] = useState(30);
  const [mirror, setMirror] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const scripts = useLoad(me ? '/studio11/scripts' : null, [me?.id]);
  const items = arr(scripts.data, 'scripts');

  useEffect(() => {
    if (!playing) return;
    let raf = 0; let last = performance.now();
    const step = (now: number) => {
      const el = boxRef.current;
      if (el) el.scrollTop += (speed * 14 * (now - last)) / 1000;
      last = now; raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const save = () => {
    if (!text.trim()) return toast('আগে স্ক্রিপ্ট লিখুন');
    act(() => api('/studio11/scripts', 'POST', { title: title.trim() || 'স্ক্রিপ্ট', text }), 'স্ক্রিপ্ট সেভ হয়েছে ✅', scripts.load);
  };
  return <div>
    <div className="card">
      <h3>🎙 টেলিপ্রম্পটার</h3>
      <input placeholder="স্ক্রিপ্টের শিরোনাম" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea placeholder="এখানে খবরের স্ক্রিপ্ট লিখুন বা পেস্ট করুন…" value={text} rows={5}
        onChange={(e) => setText(e.target.value)} />
      <div className="row">
        <button className="btn" onClick={() => { if (!text.trim()) return toast('আগে স্ক্রিপ্ট লিখুন'); setPlaying(!playing); }}>
          {playing ? '⏸ থামান' : '▶️ চালান'}</button>
        <button className="btn grey" onClick={() => { setPlaying(false); if (boxRef.current) boxRef.current.scrollTop = 0; }}>⏮ শুরু থেকে</button>
        <button className="btn grey" onClick={() => setMirror(!mirror)}>{mirror ? '🪞 আয়না বন্ধ করুন' : '🪞 আয়না (Mirror)'}</button>
        {me && <button className="btn green" onClick={save}>💾 স্ক্রিপ্ট সেভ করুন</button>}
      </div>
      <label className="muted">গতি: {bn(speed)}</label>
      <input type="range" min={1} max={10} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
      <label className="muted">লেখার আকার: {bn(font)}</label>
      <input type="range" min={18} max={64} value={font} onChange={(e) => setFont(Number(e.target.value))} />
      <div ref={boxRef} className="p11-tele">
        <div style={{ fontSize: font, transform: mirror ? 'scaleX(-1)' : 'none' }}>
          {text.trim() ? text : 'স্ক্রিপ্ট লিখলে এখানে বড় করে দেখাবে — ▶️ চালান চাপলে লেখা নিজে নিজে উঠবে।'}
        </div>
      </div>
    </div>
    {!me && <LoginNote go={go} text="স্ক্রিপ্ট সেভ করে রাখতে লগইন করুন। লগইন ছাড়াও টেলিপ্রম্পটার চলবে।" />}
    {me && <div className="card"><h3>📜 আমার স্ক্রিপ্ট</h3>
      {scripts.err ? <LoadErr err={scripts.err} retry={scripts.load} />
        : scripts.loading ? <p className="muted">লোড হচ্ছে…</p>
        : items.length === 0 ? <p className="muted">এখনো কোনো স্ক্রিপ্ট সেভ করা নেই।</p>
        : items.map((s: any) => <div key={s.id} className="p10-item">
            <b>{pick(s, 'title') || 'স্ক্রিপ্ট'}</b> <span className="muted">{dt(pick(s, 'created_at', 'updated_at'))}</span>
            <div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{String(pick(s, 'text', 'body') || '').slice(0, 160)}</div>
            <div className="row" style={{ marginTop: 6 }}>
              <button className="btn small" onClick={() => { setTitle(pick(s, 'title') || ''); setText(pick(s, 'text', 'body') || ''); setPlaying(false); if (boxRef.current) boxRef.current.scrollTop = 0; toast('স্ক্রিপ্ট বসানো হয়েছে'); }}>📥 টেলিপ্রম্পটারে বসান</button>
              <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/studio11/scripts/' + s.id, 'DELETE'), 'মুছে ফেলা হয়েছে', scripts.load); }}>🗑 মুছুন</button>
            </div></div>)}
    </div>}
  </div>;
}
function StudioCamera({ me, go }: any) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const [on, setOn] = useState(false);
  const [chroma, setChroma] = useState(false);
  const [bg, setBg] = useState('#0d2a54');
  const [bgName, setBgName] = useState('');
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState('');
  const [busy, setBusy] = useState(false);
  const stateRef = useRef({ chroma, bg });
  stateRef.current = { chroma, bg };

  const stopAll = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null; setOn(false); setRecording(false);
  };
  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  // গ্রিন স্ক্রিন: সবুজ অংশ স্বচ্ছ করে পেছনে রঙ/ছবি বসানো হয়
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const draw = () => {
      const v = videoRef.current, cv = canvasRef.current;
      if (v && cv && v.readyState >= 2) {
        const ctx = cv.getContext('2d')!;
        const { chroma: ch, bg: bgc } = stateRef.current;
        if (ch) {
          if (bgImgRef.current) drawCover(ctx, bgImgRef.current, 0, 0, cv.width, cv.height);
          else { ctx.fillStyle = bgc; ctx.fillRect(0, 0, cv.width, cv.height); }
          const tmp = document.createElement('canvas');
          tmp.width = cv.width; tmp.height = cv.height;
          const tctx = tmp.getContext('2d')!;
          drawCover(tctx, v as any, 0, 0, cv.width, cv.height);
          const img = tctx.getImageData(0, 0, cv.width, cv.height);
          const d = img.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (g > 90 && g > r * 1.25 && g > b * 1.25) d[i + 3] = 0;
          }
          tctx.putImageData(img, 0, 0);
          ctx.drawImage(tmp, 0, 0);
        } else {
          drawCover(ctx, v as any, 0, 0, cv.width, cv.height);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [on]);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      return toast('এই ব্রাউজারে ক্যামেরা চলবে না — HTTPS লিংকে Chrome দিয়ে খুলুন');
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true })
        .catch(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } }));
      streamRef.current = s;
      if (videoRef.current) { videoRef.current.srcObject = s; await videoRef.current.play().catch(() => {}); }
      setOn(true); toast('ক্যামেরা চালু হয়েছে 🎥');
    } catch { toast('ক্যামেরার অনুমতি পাওয়া যায়নি — ব্রাউজারের অনুমতি দিন (HTTPS লাগতে পারে)'); }
  };
  const record = () => {
    const cv = canvasRef.current;
    if (!on || !cv) return toast('আগে ক্যামেরা চালু করুন');
    if (typeof MediaRecorder === 'undefined') return toast('এই ব্রাউজারে রেকর্ড করা যাবে না');
    try {
      const stream: MediaStream = (cv as any).captureStream(25);
      streamRef.current?.getAudioTracks().forEach((t) => stream.addTrack(t));
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'video/webm' });
        if (clip) URL.revokeObjectURL(clip);
        setClip(URL.createObjectURL(blob)); setRecording(false);
        toast('রেকর্ড হয়েছে ✅ নিচে দেখুন ও ডাউনলোড করুন');
      };
      recRef.current = rec; rec.start(); setRecording(true);
    } catch { toast('রেকর্ড শুরু করা যায়নি'); }
  };
  const postClip = async () => {
    if (!clip) return;
    setBusy(true);
    try {
      const blob = await (await fetch(clip)).blob();
      const up = await uploadFile(new File([blob], 'studio-clip.webm', { type: blob.type || 'video/webm' }));
      await api('/posts', 'POST', { type: 'video', title: 'জাগো সীমান্ত স্টুডিও', media_url: up.url, media_kind: 'video', audience: 'public' });
      toast('ফিডে ভিডিও পোস্ট হয়েছে ✅'); go('home');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div className="card">
    <h3>🎥 ক্যামেরা ও গ্রিন স্ক্রিন</h3>
    <Note>ক্যামেরা ও মাইক চালাতে ব্রাউজারের অনুমতি লাগবে এবং সাইটটি <b>HTTPS</b> (নিরাপদ লিংক) হতে হবে। গ্রিন স্ক্রিনের জন্য পেছনে সবুজ কাপড়/দেয়াল রাখুন — সবুজ অংশ বদলে আপনার বেছে নেওয়া রঙ বা ছবি বসবে।</Note>
    <video ref={videoRef} playsInline muted style={{ display: 'none' }} />
    <canvas ref={canvasRef} width={640} height={360} className="p10-canvas" style={{ background: '#111' }} />
    {!on && <p className="muted">ক্যামেরা এখনো চালু হয়নি।</p>}
    <div className="row" style={{ marginTop: 8 }}>
      {!on
        ? <button className="btn" onClick={start}>🎥 ক্যামেরা চালু করুন</button>
        : <button className="btn grey" onClick={stopAll}>⏹ ক্যামেরা বন্ধ করুন</button>}
      <button className="btn grey" onClick={() => setChroma(!chroma)}>{chroma ? '🟩 গ্রিন স্ক্রিন বন্ধ' : '🟩 গ্রিন স্ক্রিন চালু'}</button>
      {on && !recording && <button className="btn" onClick={record}>🔴 রেকর্ড করুন</button>}
      {recording && <button className="btn" onClick={() => recRef.current?.stop()}>⏹ রেকর্ড থামান</button>}
    </div>
    {chroma && <div style={{ marginTop: 8 }}>
      <label className="muted">পেছনের রঙ বেছে নিন</label>
      <div className="row">
        <input type="color" value={bg} onChange={(e) => { setBg(e.target.value); bgImgRef.current = null; setBgName(''); }}
          style={{ width: 64, height: 44, padding: 2 }} />
        <label className="btn grey" style={{ display: 'inline-block' }}>🖼 পেছনে ছবি দিন
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            try { bgImgRef.current = await loadImg(await fileDataUrl(f)); setBgName(f.name); toast('পেছনের ছবি বসেছে ✅'); }
            catch (err) { errMsg(err); }
          }} /></label>
        {bgName && <span className="muted">{bgName}</span>}
      </div>
    </div>}
    {clip && <div style={{ marginTop: 10 }}>
      <video className="post-media" src={clip} controls playsInline />
      <div className="row" style={{ marginTop: 8 }}>
        <a className="btn green" href={clip} download="jago-simanto-studio.webm">⬇️ ভিডিও ডাউনলোড</a>
        {me
          ? <button className="btn" disabled={busy} onClick={postClip}>{busy ? 'অপেক্ষা করুন…' : '📺 ফিডে পোস্ট করুন'}</button>
          : <button className="btn grey" onClick={() => go('auth')}>ফিডে পোস্ট করতে লগইন করুন</button>}
      </div>
    </div>}
  </div>;
}

/* ================= 🖼 ডিজাইন ================= */
export function Design11View({ me, go }: any) {
  const [tab, setTab] = useState('thumbnail');
  const [applied, setApplied] = useState<any>(null);
  return <div>
    <Head icon="🖼" title="ডিজাইন" sub="ভিডিওর থাম্বনেইল, লোগো আর ভিজিটিং কার্ড বানান — ডাউনলোড, সেভ ও ফিডে পোস্ট করুন।"
      tabs={[['thumbnail', '🖼 থাম্বনেইল'], ['logo', '🦅 লোগো'], ['card', '💳 ভিজিটিং কার্ড'], ['saved', '💾 আমার ডিজাইন']]}
      tab={tab} set={setTab} />
    {tab === 'thumbnail' && <ThumbnailMaker me={me} go={go} applied={applied?.kind === 'thumbnail' ? applied : null} />}
    {tab === 'logo' && <LogoMaker me={me} go={go} applied={applied?.kind === 'logo' ? applied : null} />}
    {tab === 'card' && <CardMaker me={me} go={go} applied={applied?.kind === 'card' ? applied : null} />}
    {tab === 'saved' && <SavedDesigns me={me} go={go} open={(kind: string, data: any) => { setApplied({ kind, data, at: Date.now() }); setTab(kind); }} />}
  </div>;
}
function DesignActions({ me, go, canvasRef, kind, title, data }: any) {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!canvasRef.current) return;
    setBusy(true);
    try {
      const blob = await canvasBlob(canvasRef.current, 'image/jpeg', 0.9);
      const up = await uploadFile(new File([blob], kind + '.jpg', { type: 'image/jpeg' }));
      await api('/design11/creations', 'POST', { kind, title: title || 'ডিজাইন', data: { ...data, image_url: up.url } });
      toast('আমার ডিজাইনে সেভ হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div className="row" style={{ marginTop: 10 }}>
    <button className="btn green" onClick={() => downloadCanvas(canvasRef.current, 'jago-' + kind + '.png')}>⬇️ PNG ডাউনলোড</button>
    {me ? <>
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'অপেক্ষা করুন…' : '💾 সেভ করুন'}</button>
      <button className="btn grey" disabled={busy} onClick={() => act(() => postCanvasToFeed(canvasRef.current, title || 'জাগো সীমান্ত ডিজাইন', go), '')}>📺 ফিডে পোস্ট</button>
    </> : <button className="btn grey" onClick={() => go('auth')}>সেভ/পোস্ট করতে লগইন করুন</button>}
  </div>;
}
function ThumbnailMaker({ me, go, applied }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [title, setTitle] = useState('বড় খবর এখানে লিখুন');
  const [sub, setSub] = useState('');
  const [logo, setLogo] = useState('জাগো সীমান্ত');
  const [grad, setGrad] = useState(1);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const d = applied?.data; if (!d) return;
    if (d.title) setTitle(d.title); if (d.sub !== undefined) setSub(d.sub);
    if (d.logo) setLogo(d.logo); if (typeof d.grad === 'number') setGrad(d.grad);
  }, [applied?.at]);
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = cv.getContext('2d')!;
    if (photo) { drawCover(ctx, photo, 0, 0, 1280, 720); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, 1280, 720); }
    else paintGradient(ctx, 1280, 720, GRADIENTS[grad]);
    ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 648, 1280, 72);
    ctx.fillStyle = '#fff'; ctx.font = `800 40px ${FONT}`; ctx.textAlign = 'left';
    ctx.fillText('🦅 ' + (logo || 'জাগো সীমান্ত'), 36, 698);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 14;
    let size = 110;
    ctx.font = `900 ${size}px ${FONT}`;
    let lines = wrapLines(ctx, title, 1160);
    while ((lines.length > 3 || lines.some((l) => ctx.measureText(l).width > 1160)) && size > 44) {
      size -= 8; ctx.font = `900 ${size}px ${FONT}`; lines = wrapLines(ctx, title, 1160);
    }
    const startY = 330 - ((lines.length - 1) * size * 1.25) / 2;
    lines.forEach((l, i) => ctx.fillText(l, 640, startY + i * size * 1.25));
    if (sub) { ctx.font = `700 46px ${FONT}`; ctx.fillStyle = '#ffe082'; ctx.fillText(sub, 640, startY + lines.length * size * 1.25 + 20); }
    ctx.shadowBlur = 0;
  }, [title, sub, logo, grad, photo]);
  return <div className="card">
    <h3>🖼 থাম্বনেইল (1280×720)</h3>
    <input placeholder="বড় শিরোনাম" value={title} onChange={(e) => setTitle(e.target.value)} />
    <input placeholder="ছোট লেখা (ঐচ্ছিক)" value={sub} onChange={(e) => setSub(e.target.value)} />
    <input placeholder="লোগোর নাম" value={logo} onChange={(e) => setLogo(e.target.value)} />
    <label className="muted">পেছনের রঙ</label>
    <Swatches value={grad} set={(i) => { setGrad(i); setPhoto(null); }} />
    <div className="row" style={{ marginTop: 8 }}>
      <label className="btn grey" style={{ display: 'inline-block' }}>🖼 পেছনে ছবি দিন
        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          try { setPhoto(await loadImg(await fileDataUrl(f))); } catch (err) { errMsg(err); }
        }} /></label>
      {photo && <button className="btn small grey" onClick={() => setPhoto(null)}>ছবি বাদ দিন</button>}
    </div>
    <canvas ref={cvRef} width={1280} height={720} className="p10-canvas" />
    <DesignActions me={me} go={go} canvasRef={cvRef} kind="thumbnail" title={title} data={{ title, sub, logo, grad }} />
  </div>;
}
const LOGO_ICONS = ['🦅', '📰', '🎙', '📺', '🌾', '⛵', '🕌', '⭐', '🔥', '💡'];
function LogoMaker({ me, go, applied }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [name, setName] = useState('জাগো সীমান্ত');
  const [tagline, setTagline] = useState('সত্যের সন্ধানে, মানুষের পাশে।');
  const [icon, setIcon] = useState('🦅');
  const [grad, setGrad] = useState(0);
  useEffect(() => {
    const d = applied?.data; if (!d) return;
    if (d.name) setName(d.name); if (d.tagline !== undefined) setTagline(d.tagline);
    if (d.icon) setIcon(d.icon); if (typeof d.grad === 'number') setGrad(d.grad);
  }, [applied?.at]);
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = cv.getContext('2d')!;
    paintGradient(ctx, 800, 800, GRADIENTS[grad]);
    ctx.beginPath(); ctx.arc(400, 320, 190, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = '#f9a825'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = '190px serif';
    ctx.fillText(icon || '🦅', 400, 395);
    ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10;
    let size = 84; ctx.font = `900 ${size}px ${FONT}`;
    while (ctx.measureText(name).width > 720 && size > 34) { size -= 6; ctx.font = `900 ${size}px ${FONT}`; }
    ctx.fillText(name, 400, 620);
    if (tagline) { ctx.font = `600 36px ${FONT}`; ctx.fillStyle = '#ffe082'; ctx.fillText(tagline, 400, 685); }
    ctx.shadowBlur = 0;
  }, [name, tagline, icon, grad]);
  return <div className="card">
    <h3>🦅 লোগো (800×800)</h3>
    <input placeholder="নাম" value={name} onChange={(e) => setName(e.target.value)} />
    <input placeholder="স্লোগান" value={tagline} onChange={(e) => setTagline(e.target.value)} />
    <label className="muted">আইকন বেছে নিন</label>
    <div className="row">{LOGO_ICONS.map((ic) => (
      <button key={ic} type="button" onClick={() => setIcon(ic)}
        style={{ fontSize: 28, padding: '6px 10px', borderRadius: 12, cursor: 'pointer', background: 'var(--btn)', border: icon === ic ? '3px solid var(--accent)' : '1px solid var(--border)' }}>{ic}</button>))}
      <input placeholder="নিজের ইমোজি" value={icon} onChange={(e) => setIcon(e.target.value.slice(0, 4))} style={{ width: 110 }} />
    </div>
    <label className="muted">রঙ</label>
    <Swatches value={grad} set={setGrad} />
    <canvas ref={cvRef} width={800} height={800} className="p10-canvas" style={{ maxWidth: 420, marginLeft: 'auto', marginRight: 'auto' }} />
    <DesignActions me={me} go={go} canvasRef={cvRef} kind="logo" title={name} data={{ name, tagline, icon, grad }} />
  </div>;
}
function CardMaker({ me, go, applied }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [f, setF] = useState({ name: '', role: '', org: 'জাগো সীমান্ত', phone: '', area: '' });
  const [grad, setGrad] = useState(0);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  useEffect(() => {
    const d = applied?.data; if (!d) return;
    setF({ name: d.name || '', role: d.role || '', org: d.org || 'জাগো সীমান্ত', phone: d.phone || '', area: d.area || '' });
    if (typeof d.grad === 'number') setGrad(d.grad);
  }, [applied?.at]);
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1050, 600);
    paintGradient(ctx, 1050, 190, GRADIENTS[grad]);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    ctx.font = `900 58px ${FONT}`; ctx.fillText('🦅 ' + (f.org || 'জাগো সীমান্ত'), 48, 118);
    ctx.fillStyle = '#111';
    let size = 72; ctx.font = `900 ${size}px ${FONT}`;
    const nm = f.name || 'আপনার নাম';
    while (ctx.measureText(nm).width > 950 && size > 36) { size -= 6; ctx.font = `900 ${size}px ${FONT}`; }
    ctx.fillText(nm, 48, 310);
    ctx.fillStyle = '#c8102e'; ctx.font = `700 44px ${FONT}`;
    if (f.role) ctx.fillText(f.role, 48, 385);
    ctx.fillStyle = '#333'; ctx.font = `600 42px ${FONT}`;
    if (f.phone) ctx.fillText('📞 ' + f.phone, 48, 475);
    if (f.area) ctx.fillText('📍 ' + f.area, 48, 540);
    ctx.fillStyle = GRADIENTS[grad][1]; ctx.fillRect(0, 568, 1050, 32);
  }, [f, grad]);
  return <div className="card">
    <h3>💳 ভিজিটিং কার্ড</h3>
    <div className="p10-formgrid">
      <input placeholder="নাম *" value={f.name} onChange={(e) => set('name', e.target.value)} />
      <input placeholder="পদবি (যেমন: সাংবাদিক)" value={f.role} onChange={(e) => set('role', e.target.value)} />
      <input placeholder="প্রতিষ্ঠান" value={f.org} onChange={(e) => set('org', e.target.value)} />
      <input placeholder="মোবাইল নম্বর" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
      <input placeholder="এলাকা / ঠিকানা" value={f.area} onChange={(e) => set('area', e.target.value)} />
    </div>
    <label className="muted">রঙ</label>
    <Swatches value={grad} set={setGrad} />
    <canvas ref={cvRef} width={1050} height={600} className="p10-canvas" />
    <DesignActions me={me} go={go} canvasRef={cvRef} kind="card" title={f.name || 'ভিজিটিং কার্ড'} data={{ ...f, grad }} />
  </div>;
}
function SavedDesigns({ me, go, open }: any) {
  const [kind, setKind] = useState('');
  const list = useLoad(me ? '/design11/creations' + (kind ? '?kind=' + kind : '') : null, [me?.id, kind]);
  const items = arr(list.data, 'creations');
  if (!me) return <LoginNote go={go} text="আপনার সেভ করা ডিজাইন দেখতে লগইন করুন।" />;
  const kindLabel: any = { thumbnail: '🖼 থাম্বনেইল', logo: '🦅 লোগো', card: '💳 ভিজিটিং কার্ড' };
  return <div className="card">
    <h3>💾 আমার ডিজাইন</h3>
    <Chips items={[['', 'সব'], ['thumbnail', '🖼 থাম্বনেইল'], ['logo', '🦅 লোগো'], ['card', '💳 কার্ড']]} value={kind} set={setKind} />
    {list.err ? <LoadErr err={list.err} retry={list.load} />
      : list.loading ? <p className="muted">লোড হচ্ছে…</p>
      : items.length === 0 ? <p className="muted">এখনো কোনো ডিজাইন সেভ করা নেই। থাম্বনেইল/লোগো/কার্ড বানিয়ে 💾 সেভ করুন চাপুন।</p>
      : items.map((c: any) => {
          const data = parseMaybe(c.data, {});
          const img = pick(c, 'image_url') || data?.image_url;
          return <div key={c.id} className="p10-item">
            <span className="pill">{kindLabel[c.kind] || c.kind}</span> <b>{pick(c, 'title') || 'ডিজাইন'}</b>
            <span className="muted"> {dt(pick(c, 'created_at'))}</span>
            {img && <img className="post-media" loading="lazy" src={img} alt="" style={{ marginTop: 8 }} />}
            <div className="row" style={{ marginTop: 6 }}>
              {kindLabel[c.kind] && <button className="btn small" onClick={() => open(c.kind, data)}>✏️ আবার খুলুন</button>}
              <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/design11/creations/' + c.id, 'DELETE'), 'মুছে ফেলা হয়েছে', list.load); }}>🗑 মুছুন</button>
            </div></div>;
        })}
  </div>;
}

/* ================= ✉️ চিঠি ও চুক্তি ================= */
export function Docs11View({ me, go }: any) {
  const [tab, setTab] = useState('letters');
  return <div>
    <Head icon="✉️" title="চিঠি ও চুক্তি" sub="চিঠি ও চুক্তির নমুনা পূরণ করে ছাপান, আর ফারায়েজ (উত্তরাধিকার) হিসাব দেখুন।"
      tabs={[['letters', '✉️ চিঠি'], ['agreements', '📜 চুক্তি'], ['faraid', '⚖️ ফারায়েজ হিসাব']]} tab={tab} set={setTab} />
    {tab === 'letters' && <TemplateDocs me={me} go={go} base="/letters11" kindLabel="চিঠি" />}
    {tab === 'agreements' && <TemplateDocs me={me} go={go} base="/agreements11" kindLabel="চুক্তি" agreement />}
    {tab === 'faraid' && <FaraidCalc />}
  </div>;
}
function normalizeFields(tpl: any): { key: string; label: string }[] {
  const raw = parseMaybe(tpl?.fields, tpl?.fields);
  const out: { key: string; label: string }[] = [];
  if (Array.isArray(raw)) {
    for (const f of raw) {
      if (typeof f === 'string') out.push({ key: f, label: f });
      else if (f && typeof f === 'object') {
        const key = pick(f, 'key', 'name', 'field');
        if (key) out.push({ key: String(key), label: String(pick(f, 'label', 'title') || key) });
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) out.push({ key: k, label: typeof v === 'string' ? v : k });
  }
  // নমুনার লেখায় থাকা বাকি [ঘর]গুলোও যোগ করা হয়, যাতে কোনোটা বাদ না থাকে
  const body = String(tpl?.body || '');
  for (const m of body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}|\{\s*([^{}]+?)\s*\}|\[\s*([^\[\]]+?)\s*\]/g)) {
    const k = (m[1] || m[2] || m[3] || '').trim();
    if (k && k.length <= 60 && !out.some((f) => f.key === k)) out.push({ key: k, label: k });
  }
  return out;
}
function fillTemplate(body: string, values: Record<string, string>) {
  let out = String(body || '');
  for (const [k, v] of Object.entries(values)) {
    if (!v) continue;
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp('\\{\\{\\s*' + esc + '\\s*\\}\\}|\\{\\s*' + esc + '\\s*\\}|\\[\\s*' + esc + '\\s*\\]', 'g'), v);
  }
  return out;
}
function TemplateDocs({ me, go, base, kindLabel, agreement }: any) {
  const templates = useLoad(base + '/templates', [base]);
  const drafts = useLoad(me ? base + '/drafts' : null, [me?.id, base]);
  const tpls = arr(templates.data, 'templates');
  const draftItems = arr(drafts.data, 'drafts');
  const [selId, setSelId] = useState<any>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const sel = tpls.find((t: any) => String(t.id) === String(selId)) || null;
  const fields = sel ? normalizeFields(sel) : [];

  const choose = (t: any) => {
    setSelId(t.id); setValues({}); setPreview('');
    setDraftTitle(pick(t, 'title') || kindLabel);
  };
  const makePreview = () => {
    if (!sel) return toast('আগে একটি নমুনা বেছে নিন');
    setPreview(fillTemplate(String(pick(sel, 'body', 'text') || ''), values));
  };
  const saveDraft = () => {
    const body = preview || (sel ? fillTemplate(String(pick(sel, 'body', 'text') || ''), values) : '');
    if (!body.trim()) return toast('আগে নমুনা বেছে পূরণ করুন');
    act(() => api(base + '/drafts', 'POST', { kind: pick(sel, 'kind') || (agreement ? 'agreement' : 'letter'), title: draftTitle.trim() || kindLabel, body }),
      'খসড়া সেভ হয়েছে ✅', drafts.load);
  };
  return <div>
    {agreement && <Note>⚠️ এগুলো সাধারণ নমুনা মাত্র — আইনি পরামর্শ নয়। বড় অঙ্কের বা জমি-সংক্রান্ত চুক্তিতে অবশ্যই আইনজীবী/দলিল লেখকের পরামর্শ নিন এবং প্রয়োজনে রেজিস্ট্রি করুন।</Note>}
    <div className="card">
      <h3>{agreement ? '📜' : '✉️'} {kindLabel}র নমুনা বেছে নিন</h3>
      {templates.err ? <LoadErr err={templates.err} retry={templates.load} />
        : templates.loading ? <p className="muted">লোড হচ্ছে…</p>
        : tpls.length === 0 ? <p className="muted">এখনো কোনো নমুনা দেওয়া হয়নি।</p>
        : <div className="row">{tpls.map((t: any) => (
            <button key={t.id} className={'btn small ' + (String(selId) === String(t.id) ? '' : 'grey')} onClick={() => choose(t)}>
              {pick(t, 'title', 'name') || kindLabel}</button>))}</div>}
      {sel && <div style={{ marginTop: 10 }}>
        {fields.length === 0 && <p className="muted">এই নমুনায় পূরণের ঘর নেই — সরাসরি প্রিভিউ দেখুন।</p>}
        <div className="p10-formgrid">
          {fields.map((f) => (
            <label key={f.key}><span className="muted">{f.label}</span>
              <input value={values[f.key] || ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} /></label>))}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" onClick={makePreview}>👁 প্রিভিউ দেখুন</button>
        </div>
      </div>}
    </div>
    {preview && <div>
      <div className="card p11-print-target">
        <h3>{draftTitle || kindLabel}</h3>
        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9, fontSize: 16 }}>{preview}</div>
      </div>
      <div className="card">
        <input placeholder="খসড়ার শিরোনাম" value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
        <div className="row">
          <button className="btn" onClick={printOnly}>🖨 ছাপান / PDF সেভ</button>
          <button className="btn grey" onClick={() => { downloadBlob(new Blob([preview], { type: 'text/plain;charset=utf-8' }), 'jago-simanto.txt'); toast('ডাউনলোড হচ্ছে ⬇️'); }}>⬇️ লেখা ডাউনলোড</button>
          <button className="btn grey" onClick={() => act(async () => { await navigator.clipboard.writeText(preview); }, 'কপি হয়েছে ✅')}>📋 কপি করুন</button>
          {me
            ? <button className="btn green" onClick={saveDraft}>💾 খসড়া সেভ করুন</button>
            : <button className="btn grey" onClick={() => go('auth')}>খসড়া সেভ করতে লগইন করুন</button>}
        </div>
      </div>
    </div>}
    {!me && <LoginNote go={go} text={`আপনার সেভ করা ${kindLabel}র খসড়া দেখতে লগইন করুন।`} />}
    {me && <div className="card"><h3>💾 আমার খসড়া</h3>
      {drafts.err ? <LoadErr err={drafts.err} retry={drafts.load} />
        : drafts.loading ? <p className="muted">লোড হচ্ছে…</p>
        : draftItems.length === 0 ? <p className="muted">এখনো কোনো খসড়া সেভ করা নেই।</p>
        : draftItems.map((d: any) => <div key={d.id} className="p10-item">
            <b>{pick(d, 'title') || kindLabel}</b> <span className="muted">{dt(pick(d, 'created_at', 'updated_at'))}</span>
            <div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{String(pick(d, 'body', 'text') || '').slice(0, 200)}</div>
            <div className="row" style={{ marginTop: 6 }}>
              <button className="btn small" onClick={() => { setPreview(String(pick(d, 'body', 'text') || '')); setDraftTitle(pick(d, 'title') || kindLabel); window.scrollTo(0, 0); }}>👁 খুলুন</button>
              <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api(base + '/drafts/' + d.id, 'DELETE'), 'মুছে ফেলা হয়েছে', drafts.load); }}>🗑 মুছুন</button>
            </div></div>)}
    </div>}
  </div>;
}
function FaraidCalc() {
  const [f, setF] = useState<any>({ estate: '', spouse: '', sons: 0, daughters: 0, father: false, mother: false });
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const calc = async () => {
    if (!Number(f.estate)) return toast('সম্পত্তির পরিমাণ (টাকা) লিখুন');
    setBusy(true);
    try {
      const r = await api('/agreements11/faraid', 'POST', {
        estate: Number(f.estate), spouse: f.spouse || null,
        sons: Number(f.sons) || 0, daughters: Number(f.daughters) || 0,
        father: !!f.father, mother: !!f.mother,
      });
      setResult(r);
    } catch (e) { errMsg(e); setResult(null); }
    setBusy(false);
  };
  const shares = arr(result, 'shares');
  return <div className="card">
    <h3>⚖️ ফারায়েজ হিসাব (উত্তরাধিকার)</h3>
    <Note>এটি শিক্ষামূলক হিসাব — মৃতের ঋণ, ওসিয়ত ও দাফন-কাফনের খরচ বাদ দিয়ে বাকি সম্পত্তির হিসাব দিন। চূড়ান্ত বণ্টনের আগে অবশ্যই মুফতি/আলেম ও প্রয়োজনে আইনজীবীর কাছে যাচাই করুন।</Note>
    <label className="muted">মোট সম্পত্তি (টাকা)</label>
    <input type="number" min="0" placeholder="যেমন: 1000000" value={f.estate} onChange={(e) => set('estate', e.target.value)} />
    <label className="muted">স্বামী/স্ত্রী জীবিত আছেন কি?</label>
    <select value={f.spouse} onChange={(e) => set('spouse', e.target.value)}>
      <option value="">কেউ নেই</option>
      <option value="husband">স্বামী জীবিত</option>
      <option value="wife">স্ত্রী জীবিত</option>
    </select>
    <div className="p10-formgrid">
      <label><span className="muted">ছেলের সংখ্যা</span>
        <input type="number" min="0" value={f.sons} onChange={(e) => set('sons', e.target.value)} /></label>
      <label><span className="muted">মেয়ের সংখ্যা</span>
        <input type="number" min="0" value={f.daughters} onChange={(e) => set('daughters', e.target.value)} /></label>
    </div>
    <div className="row" style={{ margin: '8px 0' }}>
      <label className="row"><input type="checkbox" className="p10-check" checked={f.father} onChange={(e) => set('father', e.target.checked)} /> বাবা জীবিত</label>
      <label className="row"><input type="checkbox" className="p10-check" checked={f.mother} onChange={(e) => set('mother', e.target.checked)} /> মা জীবিত</label>
    </div>
    <button className="btn" disabled={busy} onClick={calc}>{busy ? 'হিসাব হচ্ছে…' : '⚖️ হিসাব করুন'}</button>
    {result && <div style={{ marginTop: 12 }}>
      {shares.length === 0
        ? <p className="muted">হিসাব পাওয়া যায়নি — তথ্য ঠিক আছে কি দেখুন।</p>
        : <div style={{ overflowX: 'auto' }}><table>
            <thead><tr><th>সম্পর্ক</th><th>অংশ</th><th>পরিমাণ</th></tr></thead>
            <tbody>{shares.map((s: any, i: number) => (
              <tr key={i}><td><b>{pick(s, 'label', 'relation') || '—'}</b></td>
                <td>{pick(s, 'fraction') !== undefined ? String(pick(s, 'fraction')) : '—'}</td>
                <td>{pick(s, 'amount') !== undefined ? taka(pick(s, 'amount')) : '—'}</td></tr>))}
            </tbody></table></div>}
      {result.note && <p className="muted" style={{ marginTop: 8 }}>{result.note}</p>}
    </div>}
  </div>;
}

/* ================= 🕌 দ্বীন ================= */
const PRAYERS: [string, string][] = [
  ['fajr', '🌅 ফজর'], ['dhuhr', '☀️ যোহর'], ['asr', '🌤 আসর'], ['maghrib', '🌇 মাগরিব'], ['isha', '🌙 এশা'],
];
export function Deen11View({ me, go }: any) {
  const [tab, setTab] = useState('namaz');
  return <div>
    <Head icon="🕌" title="দ্বীন" sub="নামাজের হিসাব, কুরআন খতম, সকাল-সন্ধ্যার যিকির ও জানাজার খবর।"
      tabs={[['namaz', '🕌 নামাজ'], ['khatam', '📖 কুরআন খতম'], ['azkar', '📿 যিকির'], ['janaza', '🤲 জানাজা']]}
      tab={tab} set={setTab} />
    {tab === 'namaz' && <NamazTracker me={me} go={go} />}
    {tab === 'khatam' && <KhatamPlan me={me} go={go} />}
    {tab === 'azkar' && <AzkarList />}
    {tab === 'janaza' && <JanazaList me={me} go={go} />}
  </div>;
}
function NamazTracker({ me, go }: any) {
  const [date, setDate] = useState(todayStr());
  const data = useLoad(me ? '/deen11/namaz?date=' + date : null, [me?.id, date]);
  if (!me) return <LoginNote go={go} text="নামাজের হিসাব রাখতে লগইন করুন — আপনার হিসাব শুধু আপনিই দেখবেন।" />;
  const prayers = data.data?.prayers || {};
  const streak = pick(data.data, 'streak', 'streak_days');
  const toggle = async (prayer: string, done: boolean) => {
    const r = await act(() => api('/deen11/namaz', 'POST', { date, prayer, done }), done ? 'আলহামদুলিল্লাহ ✅' : 'বাদ দেওয়া হয়েছে');
    if (r) data.load();
  };
  const doneCount = PRAYERS.filter(([k]) => prayers[k]).length;
  return <div className="card">
    <h3>🕌 নামাজের হিসাব</h3>
    <label className="muted">তারিখ</label>
    <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <p className="muted">লোড হচ্ছে…</p>
      : <>
          <p className="muted">এই দিনে {bn(doneCount)}/{bn(5)} ওয়াক্ত পড়া হয়েছে
            {streak !== undefined && <> · 🔥 টানা <b>{bn(streak)}</b> দিন</>}</p>
          {PRAYERS.map(([k, label]) => (
            <label key={k} className="p10-row" style={{ cursor: 'pointer' }}>
              <input type="checkbox" className="p10-check" checked={!!prayers[k]}
                onChange={(e) => toggle(k, e.target.checked)} />
              <b style={{ fontSize: 17 }}>{label}</b>
              {prayers[k] && <span className="pill">✅ পড়া হয়েছে</span>}
            </label>))}
        </>}
  </div>;
}
function KhatamPlan({ me, go }: any) {
  const data = useLoad(me ? '/deen11/khatam' : null, [me?.id]);
  const [perDay, setPerDay] = useState('');
  const [pages, setPages] = useState('');
  if (!me) return <LoginNote go={go} text="কুরআন খতমের পরিকল্পনা রাখতে লগইন করুন।" />;
  const d: any = data.data || {};
  const plan = d.plan || {};
  const progress = Number(pick(d, 'progress_pages', 'progress') ?? pick(plan, 'progress_pages', 'progress') ?? 0);
  const total = Number(pick(d, 'total_pages') ?? pick(plan, 'total_pages') ?? 604);
  const percent = Number(pick(d, 'percent') ?? (total ? Math.min(100, Math.round((progress / total) * 100)) : 0));
  const per = Number(pick(plan, 'per_day', 'pages_per_day') ?? pick(d, 'per_day') ?? 0);
  const left = Math.max(0, total - progress);
  const daysLeft = per > 0 ? Math.ceil(left / per) : null;
  return <div className="card">
    <h3>📖 কুরআন খতম</h3>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <p className="muted">লোড হচ্ছে…</p>
      : <>
          <p><b>{bn(progress)}</b> / {bn(total)} পৃষ্ঠা পড়া হয়েছে ({bn(percent)}%)
            {per > 0 && <> · প্রতিদিন {bn(per)} পৃষ্ঠা</>}
            {daysLeft !== null && left > 0 && <> · এই গতিতে আরও প্রায় {bn(daysLeft)} দিন</>}
            {left === 0 && progress > 0 && <> · 🎉 খতম সম্পূর্ণ, আলহামদুলিল্লাহ!</>}</p>
          <div className="p10-bar"><span style={{ width: Math.min(100, percent) + '%' }} /></div>
          <p className="muted">মোট পৃষ্ঠা মদিনা মুসহাফ অনুযায়ী {bn(604)} ধরা হয়েছে — আপনার কুরআনের পৃষ্ঠা ভিন্ন হলে হিসাব কাছাকাছি হবে।</p>
        </>}
    <label className="muted">প্রতিদিন কত পৃষ্ঠা পড়বেন?</label>
    <div className="row">
      <input type="number" min="1" placeholder="যেমন: 10" value={perDay} onChange={(e) => setPerDay(e.target.value)} style={{ flex: 1 }} />
      <button className="btn" onClick={() => {
        if (!Number(perDay)) return toast('পৃষ্ঠার সংখ্যা লিখুন');
        act(() => api('/deen11/khatam', 'POST', { per_day: Number(perDay) }), 'পরিকল্পনা সেভ হয়েছে ✅', data.load);
      }}>পরিকল্পনা সেভ করুন</button>
    </div>
    <label className="muted">আজ কত পৃষ্ঠা পড়লেন?</label>
    <div className="row">
      <input type="number" min="1" placeholder="যেমন: 5" value={pages} onChange={(e) => setPages(e.target.value)} style={{ flex: 1 }} />
      <button className="btn green" onClick={() => {
        if (!Number(pages)) return toast('পৃষ্ঠার সংখ্যা লিখুন');
        act(() => api('/deen11/khatam/progress', 'POST', { pages: Number(pages) }), 'আলহামদুলিল্লাহ, যোগ হয়েছে ✅', () => { setPages(''); data.load(); });
      }}>➕ যোগ করুন</button>
    </div>
  </div>;
}
function AzkarList() {
  const [period, setPeriod] = useState('morning');
  const data = useLoad('/deen11/azkar', []);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const items = arr(data.data, 'azkar').filter((a: any) => {
    const p = String(pick(a, 'period', 'time') || '').toLowerCase();
    return period === 'morning' ? (p.includes('morn') || p.includes('সকাল') || p === 'fajr') : (p.includes('even') || p.includes('সন্ধ্যা') || p === 'maghrib');
  });
  return <div className="card">
    <h3>📿 সকাল-সন্ধ্যার যিকির</h3>
    <Chips items={[['morning', '🌅 সকালের যিকির'], ['evening', '🌇 সন্ধ্যার যিকির']]} value={period} set={setPeriod} />
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <p className="muted">লোড হচ্ছে…</p>
      : items.length === 0 ? <p className="muted">এই সময়ের যিকির এখনো দেওয়া হয়নি।</p>
      : items.map((a: any, i: number) => {
          const key = period + '-' + (a.id ?? i);
          const target = Number(pick(a, 'count', 'repeat') || 1);
          const c = counts[key] || 0;
          return <div key={key} className="p10-item">
            <b>{pick(a, 'title', 'name') || 'যিকির'}</b>
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9, fontSize: 17 }}>{pick(a, 'text', 'body', 'arabic')}</div>
            {pick(a, 'meaning', 'translation') && <div className="muted">{pick(a, 'meaning', 'translation')}</div>}
            <div className="row" style={{ marginTop: 8 }}>
              <button className={'btn ' + (c >= target ? 'green' : '')} style={{ minWidth: 150 }}
                onClick={() => setCounts({ ...counts, [key]: c + 1 })}>
                {c >= target ? '✅ সম্পূর্ণ' : '📿 গুনুন'} {bn(Math.min(c, target))}/{bn(target)}</button>
              {c > 0 && <button className="btn small grey" onClick={() => setCounts({ ...counts, [key]: 0 })}>↺ আবার শুরু</button>}
            </div></div>;
        })}
  </div>;
}
function JanazaList({ me, go }: any) {
  const data = useLoad('/deen11/janaza', []);
  const items = arr(data.data, 'janaza', 'announcements');
  const [f, setF] = useState<any>({});
  const [showForm, setShowForm] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const submit = () => {
    if (!f.name?.trim() || !f.datetime) return toast('মরহুমের নাম ও জানাজার সময় দিন');
    act(() => api('/deen11/janaza', 'POST', f), 'জানাজার খবর প্রকাশ হয়েছে 🤲', () => { setF({}); setShowForm(false); data.load(); });
  };
  return <div>
    <div className="card">
      <h3>🤲 জানাজার খবর</h3>
      <p className="muted">ইন্না লিল্লাহি ওয়া ইন্না ইলাইহি রাজিউন। এলাকার জানাজার সময় ও জায়গা এখানে জানুন।</p>
      {me
        ? <button className="btn grey" onClick={() => setShowForm(!showForm)}>{showForm ? 'ফর্ম বন্ধ করুন' : '➕ জানাজার খবর দিন'}</button>
        : <button className="btn grey" onClick={() => go('auth')}>খবর দিতে লগইন করুন</button>}
      {showForm && me && <div style={{ marginTop: 10 }}>
        <input placeholder="মরহুম/মরহুমার নাম *" value={f.name || ''} onChange={(e) => set('name', e.target.value)} />
        <div className="p10-formgrid">
          <input placeholder="মসজিদ / জানাজার জায়গা" value={f.mosque || ''} onChange={(e) => set('mosque', e.target.value)} />
          <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
        </div>
        <label className="muted">জানাজার তারিখ ও সময় *</label>
        <input type="datetime-local" value={f.datetime || ''} onChange={(e) => set('datetime', e.target.value)} />
        <textarea placeholder="অন্য তথ্য (ঐচ্ছিক)" value={f.note || ''} onChange={(e) => set('note', e.target.value)} />
        <button className="btn" onClick={submit}>প্রকাশ করুন</button>
      </div>}
    </div>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text="এখন কোনো জানাজার খবর নেই।" />
      : items.map((j: any) => <div key={j.id} className="card">
          <b style={{ fontSize: 17 }}>🤲 {pick(j, 'name')}</b>
          <div className="muted">
            {pick(j, 'mosque') && <>🕌 {pick(j, 'mosque')} </>}
            {pick(j, 'area') && <>· 📍 {pick(j, 'area')} </>}
            {pick(j, 'datetime', 'time') && <>· 🕐 {dt(pick(j, 'datetime', 'time'))}</>}
          </div>
          {pick(j, 'note') && <p style={{ whiteSpace: 'pre-wrap' }}>{pick(j, 'note')}</p>}
          {me && (j.owner_id === me.id || j.user_id === me.id || isStaff(me)) &&
            <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/deen11/janaza/' + j.id, 'DELETE'), 'মুছে ফেলা হয়েছে', data.load); }}>🗑 মুছুন</button>}
        </div>)}
  </div>;
}

/* ================= 🐄 কোরবানি ও হজ ================= */
export function Qurbani11View({ me, go }: any) {
  const [tab, setTab] = useState('listings');
  return <div>
    <Head icon="🐄" title="কোরবানি ও হজ" sub="কোরবানির ভাগ বুক করুন, হজ-উমরাহর প্যাকেজ দেখুন।"
      tabs={[['listings', '🐄 কোরবানির ভাগ'], ['my', '📋 আমার বুকিং'], ['hajj', '🕋 হজ ও উমরাহ']]} tab={tab} set={setTab} />
    <Note>💵 এখানে কোনো টাকা লেনদেন হয় না — বুকিং মানে শুধু নাম লেখানো। টাকা ও বাকি কথা সরাসরি আয়োজক/এজেন্সির সঙ্গে যাচাই করে ঠিক করুন।</Note>
    {tab === 'listings' && <QurbaniListings me={me} go={go} />}
    {tab === 'my' && <MyBookings me={me} go={go} />}
    {tab === 'hajj' && <HajjPackages me={me} go={go} />}
  </div>;
}
function QurbaniListings({ me, go }: any) {
  const data = useLoad('/qurbani11/listings', []);
  const items = arr(data.data, 'listings');
  const [f, setF] = useState<any>({});
  const [showForm, setShowForm] = useState(false);
  const [bookId, setBookId] = useState<any>(null);
  const [bf, setBf] = useState<any>({ shares: 1 });
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const submit = () => {
    if (!f.title?.trim()) return toast('শিরোনাম লিখুন');
    act(() => api('/qurbani11/listings', 'POST', {
      ...f, price_per_share: Number(f.price_per_share) || 0, shares_total: Number(f.shares_total) || 7,
    }), 'কোরবানির ভাগের খবর প্রকাশ হয়েছে ✅', () => { setF({}); setShowForm(false); data.load(); });
  };
  const book = (id: any) => {
    if (!bf.name?.trim() || !bf.phone?.trim()) return toast('নাম ও মোবাইল নম্বর দিন');
    act(() => api('/qurbani11/listings/' + id + '/book', 'POST', { shares: Number(bf.shares) || 1, name: bf.name, phone: bf.phone }),
      'বুকিং হয়েছে ✅ আয়োজক যোগাযোগ করবেন ইনশাআল্লাহ', () => { setBookId(null); setBf({ shares: 1 }); data.load(); });
  };
  return <div>
    <div className="card">
      {me
        ? <button className="btn grey" onClick={() => setShowForm(!showForm)}>{showForm ? 'ফর্ম বন্ধ করুন' : '➕ কোরবানির ভাগের খবর দিন'}</button>
        : <button className="btn grey" onClick={() => go('auth')}>খবর দিতে লগইন করুন</button>}
      {showForm && me && <div style={{ marginTop: 10 }}>
        <input placeholder="শিরোনাম (যেমন: বড় গরু, ৭ ভাগ) *" value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
        <div className="p10-formgrid">
          <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
          <input placeholder="প্রতি ভাগের দাম (টাকা)" type="number" min="0" value={f.price_per_share || ''} onChange={(e) => set('price_per_share', e.target.value)} />
          <input placeholder="মোট ভাগ (যেমন: 7)" type="number" min="1" value={f.shares_total || ''} onChange={(e) => set('shares_total', e.target.value)} />
          <input placeholder="যোগাযোগের নম্বর" value={f.contact || ''} onChange={(e) => set('contact', e.target.value)} />
        </div>
        <textarea placeholder="বিস্তারিত (গরুর ওজন, জবাইয়ের জায়গা ইত্যাদি)" value={f.note || ''} onChange={(e) => set('note', e.target.value)} />
        <button className="btn" onClick={submit}>প্রকাশ করুন</button>
      </div>}
    </div>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text="এখনো কোরবানির ভাগের কোনো খবর নেই।" />
      : items.map((l: any) => {
          const total = Number(pick(l, 'shares_total') || 0);
          const booked = Number(pick(l, 'shares_booked') || 0);
          const left = Math.max(0, total - booked);
          return <div key={l.id} className="card">
            <b style={{ fontSize: 17 }}>🐄 {pick(l, 'title')}</b>
            <div className="muted">
              {pick(l, 'area') && <>📍 {pick(l, 'area')} · </>}
              প্রতি ভাগ {taka(pick(l, 'price_per_share', 'price'))} · মোট {bn(total)} ভাগ, বুক হয়েছে {bn(booked)}, <b>বাকি {bn(left)} ভাগ</b>
            </div>
            <div className="p10-bar"><span style={{ width: (total ? Math.min(100, (booked / total) * 100) : 0) + '%' }} /></div>
            {pick(l, 'note', 'description') && <p style={{ whiteSpace: 'pre-wrap' }}>{pick(l, 'note', 'description')}</p>}
            {pick(l, 'contact') && <div className="muted">📞 {pick(l, 'contact')}</div>}
            {left > 0
              ? <button className="btn green" style={{ marginTop: 8 }} onClick={() => setBookId(bookId === l.id ? null : l.id)}>✅ ভাগ বুক করুন</button>
              : <span className="pill" style={{ marginTop: 8 }}>সব ভাগ বুক হয়ে গেছে</span>}
            {bookId === l.id && <div style={{ marginTop: 10 }}>
              <div className="p10-formgrid">
                <label><span className="muted">কয় ভাগ?</span>
                  <input type="number" min="1" max={left} value={bf.shares} onChange={(e) => setBf({ ...bf, shares: e.target.value })} /></label>
                <input placeholder="আপনার নাম *" value={bf.name || ''} onChange={(e) => setBf({ ...bf, name: e.target.value })} />
                <input placeholder="মোবাইল নম্বর *" value={bf.phone || ''} onChange={(e) => setBf({ ...bf, phone: e.target.value })} />
              </div>
              <p className="muted">মোট দাম: {taka((Number(bf.shares) || 0) * Number(pick(l, 'price_per_share', 'price') || 0))} (টাকা সরাসরি আয়োজককে দেবেন)</p>
              <button className="btn" onClick={() => book(l.id)}>বুকিং নিশ্চিত করুন</button>
            </div>}
          </div>;
        })}
  </div>;
}
function MyBookings({ me, go }: any) {
  const data = useLoad(me ? '/qurbani11/my-bookings' : null, [me?.id]);
  const items = arr(data.data, 'bookings');
  if (!me) return <LoginNote go={go} text="আপনার বুকিং দেখতে লগইন করুন।" />;
  if (data.err) return <LoadErr err={data.err} retry={data.load} />;
  if (data.loading) return <div className="card empty">লোড হচ্ছে…</div>;
  if (!items.length) return <Empty text="আপনার এখনো কোনো বুকিং নেই। 🐄 কোরবানির ভাগ ট্যাব থেকে বুক করুন।" />;
  return <div>{items.map((b: any, i: number) => (
    <div key={b.id ?? i} className="card">
      <b>🐄 {pick(b, 'title', 'listing_title') || 'কোরবানির ভাগ'}</b>
      <div className="muted">
        {bn(pick(b, 'shares') || 1)} ভাগ
        {pick(b, 'price_per_share') !== undefined && <> · প্রতি ভাগ {taka(pick(b, 'price_per_share'))}</>}
        {pick(b, 'area') && <> · 📍 {pick(b, 'area')}</>}
        {pick(b, 'status') && <> · অবস্থা: {pick(b, 'status')}</>}
        {pick(b, 'created_at') && <> · {dt(pick(b, 'created_at'))}</>}
      </div>
      {pick(b, 'contact') && <div className="muted">📞 আয়োজক: {pick(b, 'contact')}</div>}
    </div>))}</div>;
}
function HajjPackages({ me, go }: any) {
  const data = useLoad('/qurbani11/hajj', []);
  const items = arr(data.data, 'packages', 'hajj');
  const [f, setF] = useState<any>({});
  const [showForm, setShowForm] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const submit = () => {
    if (!f.title?.trim()) return toast('প্যাকেজের শিরোনাম লিখুন');
    act(() => api('/qurbani11/hajj', 'POST', { ...f, price: Number(f.price) || 0, days: Number(f.days) || 0 }),
      'প্যাকেজ প্রকাশ হয়েছে ✅', () => { setF({}); setShowForm(false); data.load(); });
  };
  return <div>
    <div className="card">
      {me
        ? <button className="btn grey" onClick={() => setShowForm(!showForm)}>{showForm ? 'ফর্ম বন্ধ করুন' : '➕ হজ/উমরাহ প্যাকেজ দিন (এজেন্সি)'}</button>
        : <button className="btn grey" onClick={() => go('auth')}>প্যাকেজ দিতে লগইন করুন</button>}
      {showForm && me && <div style={{ marginTop: 10 }}>
        <div className="p10-formgrid">
          <input placeholder="এজেন্সির নাম" value={f.agency || ''} onChange={(e) => set('agency', e.target.value)} />
          <input placeholder="প্যাকেজের শিরোনাম *" value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
          <input placeholder="দাম (টাকা)" type="number" min="0" value={f.price || ''} onChange={(e) => set('price', e.target.value)} />
          <input placeholder="কত দিন" type="number" min="0" value={f.days || ''} onChange={(e) => set('days', e.target.value)} />
          <input placeholder="যোগাযোগের নম্বর" value={f.contact || ''} onChange={(e) => set('contact', e.target.value)} />
        </div>
        <textarea placeholder="বিস্তারিত (হোটেল, খাবার, বিমান ইত্যাদি)" value={f.details || ''} onChange={(e) => set('details', e.target.value)} />
        <button className="btn" onClick={submit}>প্রকাশ করুন</button>
      </div>}
    </div>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text="এখনো কোনো হজ/উমরাহ প্যাকেজ দেওয়া হয়নি।" />
      : items.map((p: any) => <div key={p.id} className="card">
          <b style={{ fontSize: 17 }}>🕋 {pick(p, 'title')}</b>
          <div className="muted">
            {pick(p, 'agency') && <>{pick(p, 'agency')} · </>}
            {pick(p, 'price') !== undefined && <>{taka(pick(p, 'price'))} · </>}
            {pick(p, 'days') ? <>{bn(pick(p, 'days'))} দিন</> : null}
          </div>
          {pick(p, 'details', 'description') && <p style={{ whiteSpace: 'pre-wrap' }}>{pick(p, 'details', 'description')}</p>}
          {pick(p, 'contact') && <div className="muted">📞 {pick(p, 'contact')} — টাকা দেওয়ার আগে এজেন্সির লাইসেন্স যাচাই করুন।</div>}
        </div>)}
  </div>;
}

/* ================= 🍽 খাবার ও স্বাস্থ্য ================= */
export function FoodHealth11View({ me, go }: any) {
  const [tab, setTab] = useState('menu');
  return <div>
    <Head icon="🍽" title="খাবার ও স্বাস্থ্য" sub="রেস্টুরেন্টের মেনু ও টেবিল বুকিং, ডাক্তারের টোকেন, ওষুধের অর্ডার।"
      tabs={[['menu', '🍽 রেস্টুরেন্ট মেনু'], ['clinic', '🏥 ডাক্তারের টোকেন'], ['pharmacy', '💊 ওষুধের অর্ডার']]}
      tab={tab} set={setTab} />
    {tab === 'menu' && <RestaurantMenu me={me} go={go} />}
    {tab === 'clinic' && <ClinicToken me={me} go={go} />}
    {tab === 'pharmacy' && <Pharmacy me={me} go={go} />}
  </div>;
}
function RestaurantMenu({ me, go }: any) {
  const mine = useLoad(me ? '/menu11/restaurants' : null, [me?.id]);
  const restaurants = arr(mine.data, 'restaurants');
  const [f, setF] = useState<any>({});
  const [selId, setSelId] = useState<any>(null);
  const [itemF, setItemF] = useState<any>({});
  const [code, setCode] = useState('');
  const [pub, setPub] = useState<any>(null);
  const [pubErr, setPubErr] = useState('');
  const [bf, setBf] = useState<any>({ people: 2 });
  const bookings = useLoad(me ? '/menu11/bookings' : null, [me?.id]);
  const bookingItems = arr(bookings.data, 'bookings');
  const sel = restaurants.find((r: any) => String(r.id) === String(selId)) || null;
  const items = useLoad(selId ? '/menu11/restaurants/' + selId + '/items' : null, [selId]);
  const menuItems = arr(items.data, 'items');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });

  const createRest = () => {
    if (!f.name?.trim()) return toast('রেস্টুরেন্টের নাম লিখুন');
    act(() => api('/menu11/restaurants', 'POST', f), 'রেস্টুরেন্ট যোগ হয়েছে ✅', () => { setF({}); mine.load(); });
  };
  const addItem = () => {
    if (!itemF.name?.trim()) return toast('খাবারের নাম লিখুন');
    act(() => api('/menu11/restaurants/' + selId + '/items', 'POST', { ...itemF, price: Number(itemF.price) || 0 }),
      'খাবার যোগ হয়েছে ✅', () => { setItemF({}); items.load(); });
  };
  const openPublic = async () => {
    if (!code.trim()) return toast('মেনুর কোড লিখুন');
    setPubErr('');
    try { setPub(await api('/menu11/public/' + encodeURIComponent(code.trim()))); }
    catch (e: any) { setPub(null); setPubErr(e?.message || 'মেনু পাওয়া যায়নি'); }
  };
  const pubRest = pub?.restaurant || pub;
  const pubItems = arr(pub, 'items', 'menu');
  const book = () => {
    const rid = pick(pubRest, 'id');
    if (!rid) return toast('আগে কোড দিয়ে মেনু খুলুন');
    if (!bf.name?.trim() || !bf.phone?.trim() || !bf.datetime) return toast('নাম, মোবাইল ও সময় দিন');
    act(() => api('/menu11/bookings', 'POST', { restaurant_id: rid, name: bf.name, phone: bf.phone, people: Number(bf.people) || 1, datetime: bf.datetime }),
      'টেবিল বুকিং হয়েছে ✅', () => { setBf({ people: 2 }); bookings.load(); });
  };
  const renderItems = (list: any[], canDelete: boolean) => list.length === 0
    ? <p className="muted">মেনুতে এখনো কোনো খাবার নেই।</p>
    : list.map((it: any) => <div key={it.id} className="p10-row">
        <div style={{ flex: 1, minWidth: 0 }}><b>{pick(it, 'name')}</b>
          {pick(it, 'category') && <span className="muted"> · {pick(it, 'category')}</span>}</div>
        <b>{taka(pick(it, 'price'))}</b>
        {canDelete && <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/menu11/items/' + it.id, 'DELETE'), 'মুছে ফেলা হয়েছে', items.load); }}>🗑</button>}
      </div>);
  return <div>
    <div className="card">
      <h3>🔎 কোড দিয়ে মেনু দেখুন</h3>
      <p className="muted">রেস্টুরেন্টের টেবিলে থাকা QR স্ক্যান করুন বা মেনুর কোডটি লিখুন।</p>
      <div className="row">
        <input placeholder="মেনুর কোড" value={code} onChange={(e) => setCode(e.target.value)} style={{ flex: 1 }} />
        <button className="btn" onClick={openPublic}>মেনু খুলুন</button>
      </div>
      {pubErr && <p className="muted">মেনু পাওয়া যায়নি ({pubErr}) — কোড ঠিক আছে কি দেখুন।</p>}
      {pub && pubRest && <div style={{ marginTop: 10 }}>
        <b style={{ fontSize: 18 }}>🍽 {pick(pubRest, 'name')}</b>
        <div className="muted">{pick(pubRest, 'area') && <>📍 {pick(pubRest, 'area')} </>}{pick(pubRest, 'phone') && <>· 📞 {pick(pubRest, 'phone')}</>}</div>
        {renderItems(pubItems, false)}
        <h4>🪑 টেবিল বুক করুন</h4>
        <div className="p10-formgrid">
          <input placeholder="আপনার নাম *" value={bf.name || ''} onChange={(e) => setBf({ ...bf, name: e.target.value })} />
          <input placeholder="মোবাইল নম্বর *" value={bf.phone || ''} onChange={(e) => setBf({ ...bf, phone: e.target.value })} />
          <label><span className="muted">কতজন?</span>
            <input type="number" min="1" value={bf.people} onChange={(e) => setBf({ ...bf, people: e.target.value })} /></label>
          <label><span className="muted">তারিখ ও সময় *</span>
            <input type="datetime-local" value={bf.datetime || ''} onChange={(e) => setBf({ ...bf, datetime: e.target.value })} /></label>
        </div>
        <button className="btn green" onClick={book}>টেবিল বুক করুন</button>
      </div>}
    </div>
    {!me && <LoginNote go={go} text="নিজের রেস্টুরেন্টের মেনু বানাতে ও বুকিং দেখতে লগইন করুন।" />}
    {me && <div className="card">
      <h3>🏪 আমার রেস্টুরেন্ট</h3>
      <div className="p10-formgrid">
        <input placeholder="রেস্টুরেন্টের নাম *" value={f.name || ''} onChange={(e) => set('name', e.target.value)} />
        <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
        <input placeholder="মোবাইল নম্বর" value={f.phone || ''} onChange={(e) => set('phone', e.target.value)} />
      </div>
      <button className="btn" onClick={createRest}>➕ রেস্টুরেন্ট যোগ করুন</button>
      {mine.err ? <LoadErr err={mine.err} retry={mine.load} />
        : mine.loading ? <p className="muted">লোড হচ্ছে…</p>
        : restaurants.length === 0 ? <p className="muted">এখনো কোনো রেস্টুরেন্ট যোগ করেননি।</p>
        : <div className="row" style={{ marginTop: 10 }}>{restaurants.map((r: any) => (
            <button key={r.id} className={'btn small ' + (String(selId) === String(r.id) ? '' : 'grey')}
              onClick={() => setSelId(r.id)}>🍽 {pick(r, 'name')}</button>))}</div>}
      {sel && <div style={{ marginTop: 12 }}>
        <b>{pick(sel, 'name')}</b>
        {pick(sel, 'code') && <div style={{ textAlign: 'center', margin: '8px 0' }}>
          <QrCard text={String(pick(sel, 'code'))} caption={'মেনুর কোড: ' + pick(sel, 'code') + ' — এই QR টেবিলে রাখুন, ক্রেতা স্ক্যান করে কোডটি বসালেই মেনু দেখবে'} />
        </div>}
        {items.err ? <LoadErr err={items.err} retry={items.load} />
          : items.loading ? <p className="muted">লোড হচ্ছে…</p>
          : renderItems(menuItems, true)}
        <h4>➕ খাবার যোগ করুন</h4>
        <div className="p10-formgrid">
          <input placeholder="খাবারের নাম *" value={itemF.name || ''} onChange={(e) => setItemF({ ...itemF, name: e.target.value })} />
          <input placeholder="দাম (টাকা)" type="number" min="0" value={itemF.price || ''} onChange={(e) => setItemF({ ...itemF, price: e.target.value })} />
          <input placeholder="ধরন (যেমন: ভাত, মাছ, চা)" value={itemF.category || ''} onChange={(e) => setItemF({ ...itemF, category: e.target.value })} />
        </div>
        <button className="btn green" onClick={addItem}>খাবার যোগ করুন</button>
      </div>}
    </div>}
    {me && <div className="card"><h3>🪑 টেবিল বুকিং</h3>
      {bookings.err ? <LoadErr err={bookings.err} retry={bookings.load} />
        : bookings.loading ? <p className="muted">লোড হচ্ছে…</p>
        : bookingItems.length === 0 ? <p className="muted">এখনো কোনো বুকিং নেই।</p>
        : bookingItems.map((b: any, i: number) => <div key={b.id ?? i} className="p10-item">
            <b>{pick(b, 'restaurant_name', 'restaurant') || 'রেস্টুরেন্ট'}</b> — {pick(b, 'name')}
            <div className="muted">{bn(pick(b, 'people') || 1)} জন · 🕐 {dt(pick(b, 'datetime'))}
              {pick(b, 'phone') && <> · 📞 {pick(b, 'phone')}</>}
              {pick(b, 'status') && <> · অবস্থা: {pick(b, 'status')}</>}</div>
          </div>)}
    </div>}
  </div>;
}
function ClinicToken({ me, go }: any) {
  const clinics = useLoad('/clinic11/clinics', []);
  const list = arr(clinics.data, 'clinics');
  const [f, setF] = useState<any>({});
  const [selId, setSelId] = useState<any>(null);
  const [tf, setTf] = useState<any>({});
  const [myToken, setMyToken] = useState<any>(null);
  const queue = useLoad(selId ? '/clinic11/clinics/' + selId + '/queue' : null, [selId]);
  const sel = list.find((c: any) => String(c.id) === String(selId)) || null;
  const q: any = queue.data || {};
  const qItems = arr(q, 'queue', 'tokens');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const create = () => {
    if (!f.name?.trim()) return toast('চেম্বার/ক্লিনিকের নাম লিখুন');
    act(() => api('/clinic11/clinics', 'POST', f), 'চেম্বার যোগ হয়েছে ✅', () => { setF({}); clinics.load(); });
  };
  const takeToken = async () => {
    if (!tf.name?.trim()) return toast('রোগীর নাম লিখুন');
    const r = await act(() => api('/clinic11/clinics/' + selId + '/token', 'POST', tf), 'টোকেন পেয়েছেন ✅');
    if (r) { setMyToken(r); queue.load(); }
  };
  return <div>
    <div className="card">
      <h3>🏥 ডাক্তারের চেম্বার বেছে নিন</h3>
      {clinics.err ? <LoadErr err={clinics.err} retry={clinics.load} />
        : clinics.loading ? <p className="muted">লোড হচ্ছে…</p>
        : list.length === 0 ? <p className="muted">এখনো কোনো চেম্বার যোগ হয়নি।</p>
        : list.map((c: any) => <div key={c.id} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{pick(c, 'name')}</b>
              <div className="muted">{pick(c, 'doctor') && <>🧑‍⚕️ {pick(c, 'doctor')} </>}{pick(c, 'area') && <>· 📍 {pick(c, 'area')}</>}</div></div>
            <button className={'btn small ' + (String(selId) === String(c.id) ? '' : 'grey')}
              onClick={() => { setSelId(c.id); setMyToken(null); }}>টোকেন নিন</button>
          </div>)}
    </div>
    {sel && <div className="card">
      <h3>🎟 {pick(sel, 'name')}</h3>
      {queue.err ? <LoadErr err={queue.err} retry={queue.load} />
        : queue.loading ? <p className="muted">লোড হচ্ছে…</p>
        : <p>এখন চলছে টোকেন নম্বর: <b style={{ fontSize: 20 }}>{pick(q, 'now_serving', 'current') !== undefined ? bn(pick(q, 'now_serving', 'current')) : '—'}</b>
            {' '}· অপেক্ষায় আছেন: <b>{bn(pick(q, 'waiting', 'waiting_count') ?? qItems.length)}</b> জন</p>}
      {qItems.length > 0 && <div>{qItems.map((t: any, i: number) => (
        <div key={t.id ?? i} className="p10-row">
          <span className="pill">টোকেন {bn(pick(t, 'token_no', 'number') ?? i + 1)}</span>
          <span>{pick(t, 'name') || ''}</span>
          {pick(t, 'status') && <span className="muted">{pick(t, 'status')}</span>}
        </div>))}</div>}
      <div className="p10-formgrid" style={{ marginTop: 10 }}>
        <input placeholder="রোগীর নাম *" value={tf.name || ''} onChange={(e) => setTf({ ...tf, name: e.target.value })} />
        <input placeholder="মোবাইল নম্বর" value={tf.phone || ''} onChange={(e) => setTf({ ...tf, phone: e.target.value })} />
      </div>
      <div className="row">
        <button className="btn green" onClick={takeToken}>🎟 টোকেন নিন</button>
        <button className="btn grey" onClick={queue.load}>🔄 অবস্থা দেখুন</button>
        {me && <button className="btn" onClick={() => act(() => api('/clinic11/clinics/' + selId + '/call-next', 'POST', {}),
          'পরের রোগীকে ডাকা হয়েছে 📢', queue.load)}>📢 পরের রোগী ডাকুন (চেম্বারের জন্য)</button>}
      </div>
      {myToken && <div className="p11-bigresult">
        আপনার টোকেন নম্বর: {bn(pick(myToken, 'token_no', 'number'))}
        {pick(myToken, 'position') !== undefined && <div style={{ fontSize: 16 }}>আপনার আগে আরও {bn(pick(myToken, 'position'))} জন আছেন</div>}
      </div>}
    </div>}
    {me
      ? <div className="card"><h3>➕ নিজের চেম্বার যোগ করুন</h3>
          <div className="p10-formgrid">
            <input placeholder="চেম্বার/ক্লিনিকের নাম *" value={f.name || ''} onChange={(e) => set('name', e.target.value)} />
            <input placeholder="ডাক্তারের নাম" value={f.doctor || ''} onChange={(e) => set('doctor', e.target.value)} />
            <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
          </div>
          <button className="btn" onClick={create}>চেম্বার যোগ করুন</button>
        </div>
      : <LoginNote go={go} text="নিজের চেম্বার যোগ করতে লগইন করুন। টোকেন নিতে লগইন লাগবে না।" />}
  </div>;
}
const ORDER_STATUS: [string, string][] = [
  ['pending', '⏳ অপেক্ষায়'], ['accepted', '✅ গৃহীত'], ['ready', '📦 তৈরি'],
  ['delivered', '🚚 পৌঁছে গেছে'], ['cancelled', '❌ বাতিল'],
];
const statusLabel = (s: any) => ORDER_STATUS.find(([k]) => k === s)?.[1] || String(s || '');
function Pharmacy({ me, go }: any) {
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [reg, setReg] = useState<any>({});
  const orders = useLoad(me ? '/clinic11/pharmacy/orders' : null, [me?.id]);
  const inbox = useLoad(me ? '/clinic11/pharmacy/inbox' : null, [me?.id]);
  const myOrders = arr(orders.data, 'orders');
  const inboxItems = arr(inbox.data, 'orders', 'inbox');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const pickPrescription = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { const up = await uploadFile(file); setF((p: any) => ({ ...p, _up: up })); toast('প্রেসক্রিপশনের ছবি আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const order = () => {
    if (!f.items_text?.trim()) return toast('কোন ওষুধ লাগবে লিখুন');
    const payload: any = { pharmacy_name: f.pharmacy_name || '', items_text: f.items_text, address: f.address || '', phone: f.phone || '' };
    if (f._up) { payload.prescription_media_id = f._up.id ?? f._up.url; payload.prescription_url = f._up.url; }
    act(() => api('/clinic11/pharmacy/orders', 'POST', payload), 'ওষুধের অর্ডার পাঠানো হয়েছে ✅',
      () => { setF({}); orders.load(); });
  };
  const renderOrder = (o: any, pharmacist: boolean) => (
    <div key={o.id} className="p10-item">
      <b>{pick(o, 'pharmacy_name') || 'ফার্মেসি'}</b>
      <span className="pill" style={{ marginLeft: 6 }}>{statusLabel(pick(o, 'status'))}</span>
      <div style={{ whiteSpace: 'pre-wrap' }}>{pick(o, 'items_text', 'items')}</div>
      <div className="muted">
        {pick(o, 'address') && <>📍 {pick(o, 'address')} </>}
        {pick(o, 'phone') && <>· 📞 {pick(o, 'phone')} </>}
        {pick(o, 'created_at') && <>· {dt(pick(o, 'created_at'))}</>}
      </div>
      {pick(o, 'prescription_url', 'prescription_media_url', 'prescription_media_id') &&
        <img className="post-media" loading="lazy" src={pick(o, 'prescription_url', 'prescription_media_url', 'prescription_media_id')} alt="প্রেসক্রিপশন" style={{ marginTop: 6 }} />}
      {pharmacist && <div className="row" style={{ marginTop: 6 }}>
        <select defaultValue={pick(o, 'status') || 'pending'} style={{ width: 'auto' }}
          onChange={(e) => act(() => api('/clinic11/pharmacy/orders/' + o.id, 'PATCH', { status: e.target.value }),
            'অবস্থা বদলানো হয়েছে ✅', () => { inbox.load(); orders.load(); })}>
          {ORDER_STATUS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select></div>}
    </div>);
  if (!me) return <LoginNote go={go} text="ওষুধের অর্ডার করতে লগইন করুন — আপনার ঠিকানা ও প্রেসক্রিপশন শুধু ফার্মেসি দেখবে।" />;
  return <div>
    <div className="card">
      <h3>💊 ওষুধের অর্ডার করুন</h3>
      <Note>প্রেসক্রিপশন ছাড়া যেসব ওষুধ বিক্রি নিষেধ, সেগুলো ফার্মেসি দিতে পারবে না। জরুরি হলে কাছের ফার্মেসি/হাসপাতালে যান।</Note>
      <input placeholder="ফার্মেসির নাম (জানা থাকলে)" value={f.pharmacy_name || ''} onChange={(e) => set('pharmacy_name', e.target.value)} />
      <textarea placeholder="কোন ওষুধ, কতগুলো — লিখুন *" value={f.items_text || ''} onChange={(e) => set('items_text', e.target.value)} />
      <div className="row">
        <label className="btn grey" style={{ display: 'inline-block' }}>📷 প্রেসক্রিপশনের ছবি দিন
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pickPrescription(e.target.files?.[0])} /></label>
        {f._up && <span className="pill">✅ ছবি দেওয়া হয়েছে</span>}
      </div>
      <div className="p10-formgrid">
        <input placeholder="বাড়ির ঠিকানা" value={f.address || ''} onChange={(e) => set('address', e.target.value)} />
        <input placeholder="মোবাইল নম্বর" value={f.phone || ''} onChange={(e) => set('phone', e.target.value)} />
      </div>
      <button className="btn green" disabled={busy} onClick={order}>{busy ? 'অপেক্ষা করুন…' : '💊 অর্ডার পাঠান'}</button>
    </div>
    <div className="card"><h3>📋 আমার অর্ডার</h3>
      {orders.err ? <LoadErr err={orders.err} retry={orders.load} />
        : orders.loading ? <p className="muted">লোড হচ্ছে…</p>
        : myOrders.length === 0 ? <p className="muted">এখনো কোনো অর্ডার করেননি।</p>
        : myOrders.map((o: any) => renderOrder(o, false))}
    </div>
    <div className="card">
      <h3>🏪 ফার্মেসির জন্য</h3>
      <div className="p10-formgrid">
        <input placeholder="ফার্মেসির নাম" value={reg.name || ''} onChange={(e) => setReg({ ...reg, name: e.target.value })} />
        <input placeholder="এলাকা" value={reg.area || ''} onChange={(e) => setReg({ ...reg, area: e.target.value })} />
      </div>
      <button className="btn grey" onClick={() => {
        if (!reg.name?.trim()) return toast('ফার্মেসির নাম লিখুন');
        act(() => api('/clinic11/pharmacy/register', 'POST', reg), 'ফার্মেসি নিবন্ধন হয়েছে ✅', () => { setReg({}); inbox.load(); });
      }}>ফার্মেসি নিবন্ধন করুন</button>
      <h4>📥 আসা অর্ডার</h4>
      {inbox.err ? <p className="muted">অর্ডারের বাক্স এখন খোলা যাচ্ছে না ({inbox.err})। ফার্মেসি নিবন্ধন করা থাকলে আবার চেষ্টা করুন।</p>
        : inbox.loading ? <p className="muted">লোড হচ্ছে…</p>
        : inboxItems.length === 0 ? <p className="muted">এখনো কোনো অর্ডার আসেনি।</p>
        : inboxItems.map((o: any) => renderOrder(o, true))}
    </div>
  </div>;
}

/* ================= 🚨 জরুরি ও এলাকা ================= */
export function SosIssues11View({ me, go }: any) {
  const [tab, setTab] = useState('sos');
  return <div>
    <Head icon="🚨" title="জরুরি ও এলাকা" sub="বিপদে SOS পাঠান, আর এলাকার সমস্যা জানান।"
      tabs={[['sos', '🚨 SOS জরুরি'], ['issues', '📍 এলাকার সমস্যা']]} tab={tab} set={setTab} />
    {tab === 'sos' && <SosPanel me={me} go={go} />}
    {tab === 'issues' && <IssuesPanel me={me} go={go} />}
  </div>;
}
function SosPanel({ me, go }: any) {
  const contacts = useLoad(me ? '/sos11/contacts' : null, [me?.id]);
  const history = useLoad(me ? '/sos11/history' : null, [me?.id]);
  const received = useLoad(me ? '/sos11/received' : null, [me?.id]);
  const contactItems = arr(contacts.data, 'contacts');
  const historyItems = arr(history.data, 'alerts', 'history');
  const receivedItems = arr(received.data, 'alerts', 'received');
  const [f, setF] = useState<any>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const send = (lat: any, lng: any) => {
    setBusy(true);
    api('/sos11/alert', 'POST', { lat, lng, note })
      .then(() => { toast('🚨 SOS পাঠানো হয়েছে — আপনার জরুরি যোগাযোগের মানুষদের জানানো হয়েছে'); setNote(''); history.load(); })
      .catch((e) => errMsg(e))
      .finally(() => setBusy(false));
  };
  const sos = () => {
    if (!me) return go('auth');
    if (!confirm('আপনার জরুরি যোগাযোগের মানুষদের কাছে SOS পাঠাবেন?')) return;
    if (!navigator.geolocation) {
      toast('এই ফোনে লোকেশন পাওয়া যাচ্ছে না — লোকেশন ছাড়াই পাঠানো হচ্ছে');
      return send(null, null);
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => send(pos.coords.latitude, pos.coords.longitude),
      () => { toast('লোকেশন পাওয়া যায়নি — লোকেশন ছাড়াই SOS পাঠানো হচ্ছে'); send(null, null); },
      { timeout: 8000 });
  };
  const addContact = () => {
    const payload: any = f.contact_user_id ? { contact_user_id: Number(f.contact_user_id) } : { name: f.name, phone: f.phone };
    if (!payload.contact_user_id && !payload.name?.trim()) return toast('যোগাযোগের মানুষের নাম লিখুন');
    act(() => api('/sos11/contacts', 'POST', payload), 'জরুরি যোগাযোগ যোগ হয়েছে ✅', () => { setF({}); contacts.load(); });
  };
  const renderAlert = (a: any, i: number) => (
    <div key={a.id ?? i} className="p10-item">
      🚨 <b>{pick(a, 'sender_name', 'name') || 'SOS'}</b>
      <span className="muted"> {dt(pick(a, 'created_at'))}</span>
      {pick(a, 'note') && <div style={{ whiteSpace: 'pre-wrap' }}>{pick(a, 'note')}</div>}
      {pick(a, 'lat') !== undefined && pick(a, 'lng') !== undefined && pick(a, 'lat') !== null &&
        <div><a href={`https://www.google.com/maps?q=${pick(a, 'lat')},${pick(a, 'lng')}`} target="_blank" rel="noreferrer">🗺 মানচিত্রে জায়গা দেখুন</a></div>}
    </div>);
  return <div>
    <div className="card" style={{ textAlign: 'center' }}>
      <h3>🚨 বিপদে পড়লে</h3>
      <p className="muted">প্রাণের ঝুঁকি থাকলে আগে জাতীয় জরুরি নম্বরে কল করুন:</p>
      <a className="btn" href="tel:999" style={{ fontSize: 20, padding: '14px 34px', display: 'inline-block' }}>📞 999-এ কল করুন</a>
      <div style={{ marginTop: 16 }}>
        <input placeholder="কী হয়েছে, ছোট করে লিখুন (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="p11-sos" disabled={busy} onClick={sos}>{busy ? 'পাঠানো হচ্ছে…' : '🚨 SOS পাঠান'}</button>
        <p className="muted">আপনার জায়গা (লোকেশন)সহ খবর যাবে আপনার জরুরি যোগাযোগের মানুষদের কাছে।</p>
      </div>
    </div>
    {!me && <LoginNote go={go} text="SOS পাঠাতে ও জরুরি যোগাযোগ ঠিক করতে লগইন করুন।" />}
    {me && <>
      <div className="card">
        <h3>👥 আমার জরুরি যোগাযোগ</h3>
        {contacts.err ? <LoadErr err={contacts.err} retry={contacts.load} />
          : contacts.loading ? <p className="muted">লোড হচ্ছে…</p>
          : contactItems.length === 0 ? <p className="muted">এখনো কাউকে যোগ করেননি — বিপদের আগে ২-৩ জনকে যোগ করে রাখুন।</p>
          : contactItems.map((c: any) => <div key={c.id} className="p10-row">
              <div style={{ flex: 1, minWidth: 0 }}><b>{pick(c, 'name', 'contact_name') || 'যোগাযোগ'}</b>
                {pick(c, 'phone') && <span className="muted"> · 📞 {pick(c, 'phone')}</span>}</div>
              <button className="btn small grey" onClick={() => { if (confirm('সত্যিই বাদ দেবেন?')) act(() => api('/sos11/contacts/' + c.id, 'DELETE'), 'বাদ দেওয়া হয়েছে', contacts.load); }}>🗑 বাদ দিন</button>
            </div>)}
        <div className="p10-formgrid" style={{ marginTop: 10 }}>
          <input placeholder="নাম" value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input placeholder="মোবাইল নম্বর" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </div>
        <button className="btn green" onClick={addContact}>➕ যোগ করুন</button>
      </div>
      <div className="card"><h3>📥 আমার কাছে আসা SOS</h3>
        {received.err ? <LoadErr err={received.err} retry={received.load} />
          : received.loading ? <p className="muted">লোড হচ্ছে…</p>
          : receivedItems.length === 0 ? <p className="muted">কেউ এখনো আপনাকে SOS পাঠায়নি।</p>
          : receivedItems.map(renderAlert)}
      </div>
      <div className="card"><h3>📤 আমার পাঠানো SOS</h3>
        {history.err ? <LoadErr err={history.err} retry={history.load} />
          : history.loading ? <p className="muted">লোড হচ্ছে…</p>
          : historyItems.length === 0 ? <p className="muted">আপনি এখনো SOS পাঠাননি — ভালো থাকুন 🤲</p>
          : historyItems.map(renderAlert)}
      </div>
    </>}
  </div>;
}
const ISSUE_CATS = ['রাস্তা', 'পানি', 'বিদ্যুৎ', 'ময়লা-আবর্জনা', 'সেতু-কালভার্ট', 'স্কুল', 'হাসপাতাল', 'অন্যান্য'];
const ISSUE_STATUS: [string, string][] = [
  ['open', '🔴 খোলা আছে'], ['in_progress', '🟡 কাজ চলছে'], ['resolved', '✅ সমাধান হয়েছে'],
];
function IssuesPanel({ me, go }: any) {
  const [area, setArea] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [applied, setApplied] = useState('');
  const data = useLoad('/issues11' + applied, [applied]);
  const items = arr(data.data, 'issues');
  const [f, setF] = useState<any>({ category: ISSUE_CATS[0] });
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const search = () => {
    const q = new URLSearchParams();
    if (area.trim()) q.set('area', area.trim());
    if (category) q.set('category', category);
    if (status) q.set('status', status);
    setApplied(q.toString() ? '?' + q.toString() : '');
  };
  const pickPhoto = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { const up = await uploadFile(file); setF((p: any) => ({ ...p, _up: up })); toast('ছবি আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const locate = () => {
    if (!navigator.geolocation) return toast('এই ফোনে লোকেশন পাওয়া যাচ্ছে না');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setF((p: any) => ({ ...p, lat: pos.coords.latitude, lng: pos.coords.longitude })); toast('জায়গা বসানো হয়েছে 📍'); },
      () => toast('লোকেশন পাওয়া যায়নি — অনুমতি দিন'),
      { timeout: 8000 });
  };
  const submit = () => {
    if (!f.title?.trim()) return toast('সমস্যার শিরোনাম লিখুন');
    const payload: any = { title: f.title, category: f.category, area: f.area || '', description: f.description || '', lat: f.lat ?? null, lng: f.lng ?? null };
    if (f._up) Object.assign(payload, mediaFields(f._up));
    act(() => api('/issues11', 'POST', payload), 'সমস্যার খবর প্রকাশ হয়েছে ✅',
      () => { setF({ category: ISSUE_CATS[0] }); setShowForm(false); data.load(); });
  };
  return <div>
    <div className="card">
      <h3>📍 এলাকার সমস্যা</h3>
      <div className="p10-formgrid">
        <input placeholder="এলাকা দিয়ে খুঁজুন" value={area} onChange={(e) => setArea(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">সব ধরন</option>
          {ISSUE_CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">সব অবস্থা</option>
          {ISSUE_STATUS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>
      <div className="row">
        <button className="btn" onClick={search}>🔎 খুঁজুন</button>
        {me
          ? <button className="btn grey" onClick={() => setShowForm(!showForm)}>{showForm ? 'ফর্ম বন্ধ করুন' : '➕ সমস্যা জানান'}</button>
          : <button className="btn grey" onClick={() => go('auth')}>সমস্যা জানাতে লগইন করুন</button>}
      </div>
      {showForm && me && <div style={{ marginTop: 10 }}>
        <input placeholder="সমস্যার শিরোনাম (যেমন: রাস্তায় বড় গর্ত) *" value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
        <div className="p10-formgrid">
          <select value={f.category} onChange={(e) => set('category', e.target.value)}>
            {ISSUE_CATS.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input placeholder="এলাকা / গ্রাম" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
        </div>
        <textarea placeholder="বিস্তারিত লিখুন" value={f.description || ''} onChange={(e) => set('description', e.target.value)} />
        <div className="row">
          <label className="btn grey" style={{ display: 'inline-block' }}>📷 ছবি দিন
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pickPhoto(e.target.files?.[0])} /></label>
          {f._up && <span className="pill">✅ ছবি দেওয়া হয়েছে</span>}
          <button className="btn grey" onClick={locate}>📍 আমার জায়গা বসান</button>
          {f.lat !== undefined && <span className="pill">✅ জায়গা বসেছে</span>}
        </div>
        <button className="btn green" disabled={busy} style={{ marginTop: 8 }} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : 'প্রকাশ করুন'}</button>
      </div>}
    </div>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text="এই খোঁজে কোনো সমস্যা পাওয়া যায়নি।" />
      : items.map((it: any) => {
          const img = pick(it, 'media_url', 'image_url', 'photo_url', 'media_id');
          const upvotes = pick(it, 'upvotes', 'upvote_count', 'votes');
          return <div key={it.id} className="card">
            <span className="pill">{pick(it, 'category') || 'সমস্যা'}</span>{' '}
            <span className="pill">{ISSUE_STATUS.find(([k]) => k === pick(it, 'status'))?.[1] || pick(it, 'status') || '🔴 খোলা আছে'}</span>
            <h3 style={{ marginTop: 6 }}>{pick(it, 'title')}</h3>
            <div className="muted">
              {pick(it, 'area') && <>📍 {pick(it, 'area')} · </>}
              {pick(it, 'author_name', 'reporter_name') && <>{pick(it, 'author_name', 'reporter_name')} · </>}
              {dt(pick(it, 'created_at'))}
            </div>
            {img && <img className="post-media" loading="lazy" src={img} alt="" style={{ marginTop: 8 }} />}
            {pick(it, 'description') && <p style={{ whiteSpace: 'pre-wrap' }}>{pick(it, 'description')}</p>}
            {pick(it, 'lat') !== undefined && pick(it, 'lat') !== null && pick(it, 'lng') !== undefined &&
              <div><a href={`https://www.google.com/maps?q=${pick(it, 'lat')},${pick(it, 'lng')}`} target="_blank" rel="noreferrer">🗺 মানচিত্রে জায়গা দেখুন</a></div>}
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn small green" onClick={() => me
                ? act(() => api('/issues11/' + it.id + '/upvote', 'POST', {}), 'সমর্থন জানানো হয়েছে 👍', data.load)
                : go('auth')}>
                👍 আমিও এই সমস্যায় আছি{upvotes !== undefined ? ' (' + bn(upvotes) + ')' : ''}</button>
              {isStaff(me) && <select defaultValue={pick(it, 'status') || 'open'} style={{ width: 'auto' }}
                onChange={(e) => act(() => api('/issues11/' + it.id + '/status', 'PATCH', { status: e.target.value }),
                  'অবস্থা বদলানো হয়েছে ✅', data.load)}>
                {ISSUE_STATUS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>}
            </div>
          </div>;
        })}
  </div>;
}

/* ================= 🐟 মাছ ও নৌকা ================= */
const FISH_TABS: [string, string][] = [
  ['fish', '🐟 তাজা মাছ'], ['dryfish', '🦐 শুঁটকি'], ['boat', '⛵ নৌকা'], ['guides', '🧂 শুঁটকির গাইড'],
];
export function Fish11View({ me, go }: any) {
  const [tab, setTab] = useState('fish');
  return <div>
    <Head icon="🐟" title="মাছ ও নৌকা" sub="তাজা মাছ, শুঁটকি আর নৌকার কেনাবেচার খবর।"
      tabs={FISH_TABS} tab={tab} set={setTab} />
    {tab === 'guides' ? <FishGuides /> : <FishListings me={me} go={go} type={tab} />}
  </div>;
}
function FishListings({ me, go, type }: any) {
  const data = useLoad('/fish11/listings?type=' + type, [type]);
  const items = arr(data.data, 'listings');
  const [f, setF] = useState<any>({});
  const [showForm, setShowForm] = useState(false);
  const label = type === 'fish' ? 'তাজা মাছ' : type === 'dryfish' ? 'শুঁটকি' : 'নৌকা';
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const submit = () => {
    if (!f.title?.trim()) return toast('শিরোনাম লিখুন');
    act(() => api('/fish11/listings', 'POST', { ...f, type, price: Number(f.price) || 0 }),
      'খবর প্রকাশ হয়েছে ✅', () => { setF({}); setShowForm(false); data.load(); });
  };
  return <div>
    <div className="card">
      {me
        ? <button className="btn grey" onClick={() => setShowForm(!showForm)}>{showForm ? 'ফর্ম বন্ধ করুন' : '➕ ' + label + 'র খবর দিন'}</button>
        : <button className="btn grey" onClick={() => go('auth')}>খবর দিতে লগইন করুন</button>}
      {showForm && me && <div style={{ marginTop: 10 }}>
        <input placeholder={'শিরোনাম (যেমন: ' + (type === 'boat' ? 'মাছ ধরার নৌকা বিক্রি' : 'ইলিশ মাছ') + ') *'} value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
        <div className="p10-formgrid">
          <input placeholder="এলাকা / ঘাট" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
          <input placeholder="দাম (টাকা)" type="number" min="0" value={f.price || ''} onChange={(e) => set('price', e.target.value)} />
          <input placeholder="একক (কেজি / মণ / পিস)" value={f.unit || ''} onChange={(e) => set('unit', e.target.value)} />
          <input placeholder="যোগাযোগের নম্বর" value={f.contact || ''} onChange={(e) => set('contact', e.target.value)} />
        </div>
        <textarea placeholder="বিস্তারিত" value={f.description || ''} onChange={(e) => set('description', e.target.value)} />
        <button className="btn" onClick={submit}>প্রকাশ করুন</button>
      </div>}
    </div>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text={'এখনো ' + label + 'র কোনো খবর নেই।'} />
      : items.map((l: any) => <div key={l.id} className="card">
          <b style={{ fontSize: 17 }}>{type === 'boat' ? '⛵' : type === 'dryfish' ? '🦐' : '🐟'} {pick(l, 'title')}</b>
          <div className="muted">
            {pick(l, 'area') && <>📍 {pick(l, 'area')} · </>}
            {pick(l, 'price') !== undefined && <>{taka(pick(l, 'price'))}{pick(l, 'unit') ? ' / ' + pick(l, 'unit') : ''} · </>}
            {dt(pick(l, 'created_at'))}
          </div>
          {pick(l, 'description') && <p style={{ whiteSpace: 'pre-wrap' }}>{pick(l, 'description')}</p>}
          {pick(l, 'contact') && <div className="muted">📞 {pick(l, 'contact')}</div>}
          {me && (l.owner_id === me.id || l.user_id === me.id || isStaff(me)) &&
            <button className="btn small grey" style={{ marginTop: 6 }}
              onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/fish11/listings/' + l.id, 'DELETE'), 'মুছে ফেলা হয়েছে', data.load); }}>🗑 মুছুন</button>}
        </div>)}
  </div>;
}
function FishGuides() {
  const data = useLoad('/fish11/guides', []);
  const items = arr(data.data, 'guides');
  if (data.err) return <LoadErr err={data.err} retry={data.load} />;
  if (data.loading) return <div className="card empty">লোড হচ্ছে…</div>;
  if (!items.length) return <Empty text="শুঁটকি তৈরির গাইড এখনো দেওয়া হয়নি।" />;
  return <div>{items.map((g: any, i: number) => (
    <div key={g.id ?? i} className="card">
      <h3>🧂 {pick(g, 'title', 'name') || 'গাইড'}</h3>
      <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9 }}>{pick(g, 'body', 'text', 'description')}</div>
    </div>))}</div>;
}

/* ================= 🎹 গান ও কণ্ঠ ================= */
export function MusicVoice11View({ me, go }: any) {
  const [tab, setTab] = useState('harmonium');
  return <div>
    <Head icon="🎹" title="গান ও কণ্ঠ" sub="হারমোনিয়াম বাজান, কারাওকে গান, কণ্ঠ রেকর্ড করুন, মিটিংয়ের নোট রাখুন।"
      tabs={[['harmonium', '🎹 হারমোনিয়াম'], ['karaoke', '🎤 কারাওকে'], ['voice', '🎙 কণ্ঠ রেকর্ড'], ['notes', '📝 মিটিং নোট']]}
      tab={tab} set={setTab} />
    {tab === 'harmonium' && <Harmonium />}
    {tab === 'karaoke' && <Karaoke me={me} go={go} />}
    {tab === 'voice' && <VoiceRecorder me={me} go={go} />}
    {tab === 'notes' && <MeetingNotes me={me} go={go} />}
  </div>;
}
// সা = C ধরে সেমিটোন অনুযায়ী সুর
const SWAR: [string, number, boolean][] = [
  ['সা', 0, false], ['কোমল রে', 1, true], ['রে', 2, false], ['কোমল গা', 3, true],
  ['গা', 4, false], ['মা', 5, false], ['কড়ি মা', 6, true], ['পা', 7, false],
  ['কোমল ধা', 8, true], ['ধা', 9, false], ['কোমল নি', 10, true], ['নি', 11, false], ['সা\'', 12, false],
];
function Harmonium() {
  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<Record<string, { osc: OscillatorNode; gain: GainNode }>>({});
  const [octave, setOctave] = useState(0);
  const [active, setActive] = useState('');
  const freq = (semi: number) => 261.63 * Math.pow(2, (semi + octave * 12) / 12);
  const start = (label: string, semi: number) => {
    try {
      if (!ctxRef.current) ctxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      const ctx = ctxRef.current;
      if (ctx.state === 'suspended') ctx.resume();
      stop(label);
      const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = freq(semi);
      const osc2 = ctx.createOscillator(); osc2.type = 'sine'; osc2.frequency.value = freq(semi) * 2;
      const gain = ctx.createGain(); const gain2 = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.04);
      gain2.gain.value = 0.05;
      osc.connect(gain).connect(ctx.destination);
      osc2.connect(gain2).connect(ctx.destination);
      osc.start(); osc2.start();
      nodesRef.current[label] = { osc, gain };
      (nodesRef.current[label] as any).osc2 = osc2;
      setActive(label);
    } catch { toast('এই ব্রাউজারে শব্দ বাজানো যাচ্ছে না'); }
  };
  const stop = (label: string) => {
    const n: any = nodesRef.current[label];
    if (!n || !ctxRef.current) return;
    const t = ctxRef.current.currentTime;
    try {
      n.gain.gain.cancelScheduledValues(t);
      n.gain.gain.setValueAtTime(n.gain.gain.value, t);
      n.gain.gain.linearRampToValueAtTime(0, t + 0.12);
      n.osc.stop(t + 0.15); n.osc2?.stop(t + 0.15);
    } catch { /* ignore */ }
    delete nodesRef.current[label];
    setActive((a) => (a === label ? '' : a));
  };
  useEffect(() => () => { Object.keys(nodesRef.current).forEach(stop); ctxRef.current?.close().catch(() => {}); }, []);
  return <div className="card">
    <h3>🎹 হারমোনিয়াম</h3>
    <p className="muted">চাবিতে আঙুল চেপে ধরুন — সুর বাজবে। ফোনের শব্দ চালু রাখুন।</p>
    <div className="row">
      <span className="muted">সুরের উচ্চতা:</span>
      <button className="btn small grey" onClick={() => setOctave(Math.max(-1, octave - 1))}>− নিচু</button>
      <b>{octave === 0 ? 'মাঝারি' : octave > 0 ? 'উঁচু' : 'নিচু'}</b>
      <button className="btn small grey" onClick={() => setOctave(Math.min(1, octave + 1))}>+ উঁচু</button>
    </div>
    <div className="p11-keys">
      {SWAR.filter(([, , black]) => !black).map(([label, semi]) => (
        <button key={label} className={'p11-key' + (active === label ? ' on' : '')}
          onPointerDown={(e) => { e.preventDefault(); start(label, semi); }}
          onPointerUp={() => stop(label)} onPointerLeave={() => stop(label)}
          onContextMenu={(e) => e.preventDefault()}>{label}</button>))}
    </div>
    <div className="p11-keys black">
      {SWAR.filter(([, , black]) => black).map(([label, semi]) => (
        <button key={label} className={'p11-key black' + (active === label ? ' on' : '')}
          onPointerDown={(e) => { e.preventDefault(); start(label, semi); }}
          onPointerUp={() => stop(label)} onPointerLeave={() => stop(label)}
          onContextMenu={(e) => e.preventDefault()}>{label}</button>))}
    </div>
  </div>;
}
function Karaoke({ me, go }: any) {
  const data = useLoad('/music11/karaoke', []);
  const items = arr(data.data, 'karaoke', 'songs');
  const [f, setF] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const [playingId, setPlayingId] = useState<any>(null);
  const lyricsRef = useRef<HTMLDivElement>(null);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const pickAudio = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { const up = await uploadFile(file); setF((p: any) => ({ ...p, _up: up })); toast('গানের ফাইল আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const submit = () => {
    if (!f.title?.trim()) return toast('গানের নাম লিখুন');
    const payload: any = { title: f.title, lyrics: f.lyrics || '' };
    if (f._up) Object.assign(payload, mediaFields(f._up));
    act(() => api('/music11/karaoke', 'POST', payload), 'কারাওকে গান যোগ হয়েছে ✅', () => { setF({}); data.load(); });
  };
  const onTime = (e: any) => {
    const a = e.currentTarget, box = lyricsRef.current;
    if (box && a.duration) box.scrollTop = (a.currentTime / a.duration) * (box.scrollHeight - box.clientHeight);
  };
  return <div>
    {me
      ? <div className="card"><h3>🎤 নিজের কারাওকে গান দিন</h3>
          <input placeholder="গানের নাম *" value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
          <textarea placeholder="গানের কথা (লিরিক্স) লিখুন — গান চলার সঙ্গে সঙ্গে কথা উঠবে" rows={5}
            value={f.lyrics || ''} onChange={(e) => set('lyrics', e.target.value)} />
          <div className="row">
            <label className="btn grey" style={{ display: 'inline-block' }}>🎵 গানের অডিও ফাইল দিন
              <input type="file" accept="audio/*" style={{ display: 'none' }} onChange={(e) => pickAudio(e.target.files?.[0])} /></label>
            {f._up && <span className="pill">✅ ফাইল দেওয়া হয়েছে</span>}
          </div>
          <button className="btn green" disabled={busy} style={{ marginTop: 8 }} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : 'যোগ করুন'}</button>
        </div>
      : <LoginNote go={go} text="নিজের কারাওকে গান দিতে লগইন করুন। নিচের গান শুনতে লগইন লাগবে না।" />}
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text="এখনো কোনো কারাওকে গান নেই।" />
      : items.map((s: any) => {
          const url = pick(s, 'media_url', 'audio_url', 'url', 'media_id');
          const open = String(playingId) === String(s.id);
          return <div key={s.id} className="card">
            <b style={{ fontSize: 17 }}>🎤 {pick(s, 'title')}</b>
            <span className="muted"> {pick(s, 'author_name', 'owner_name') || ''}</span>
            {url
              ? <audio controls src={url} style={{ width: '100%', marginTop: 8 }}
                  onPlay={() => setPlayingId(s.id)} onTimeUpdate={open ? onTime : undefined} />
              : <p className="muted">এই গানের অডিও ফাইল দেওয়া হয়নি — শুধু কথা আছে।</p>}
            {pick(s, 'lyrics') && (open
              ? <div ref={lyricsRef} className="p11-lyrics">{pick(s, 'lyrics')}</div>
              : <div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{String(pick(s, 'lyrics')).slice(0, 200)}</div>)}
          </div>;
        })}
  </div>;
}
function VoiceRecorder({ me, go }: any) {
  const data = useLoad(me ? '/voice11/recordings' : null, [me?.id]);
  const items = arr(data.data, 'recordings');
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedRef = useRef(0);
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState('');
  const [duration, setDuration] = useState(0);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return toast('এই ব্রাউজারে রেকর্ড চলবে না — HTTPS লিংকে Chrome দিয়ে খুলুন');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        if (clip) URL.revokeObjectURL(clip);
        setClip(URL.createObjectURL(blob));
        setDuration(Math.round((Date.now() - startedRef.current) / 1000));
        setRecording(false);
      };
      recRef.current = rec; startedRef.current = Date.now();
      rec.start(); setRecording(true);
    } catch { toast('মাইকের অনুমতি পাওয়া যায়নি — ব্রাউজারের অনুমতি দিন (HTTPS লাগতে পারে)'); }
  };
  const save = async () => {
    if (!clip) return;
    setBusy(true);
    try {
      const blob = await (await fetch(clip)).blob();
      const up = await uploadFile(new File([blob], 'voice.webm', { type: blob.type || 'audio/webm' }));
      await api('/voice11/recordings', 'POST', { title: title.trim() || 'কণ্ঠ রেকর্ড', duration, ...mediaFields(up) });
      toast('রেকর্ড সেভ হয়েছে ✅'); setTitle(''); setClip(''); data.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <div className="card">
      <h3>🎙 কণ্ঠ রেকর্ড করুন</h3>
      <Note>মাইক চালাতে ব্রাউজারের অনুমতি লাগবে এবং সাইটটি <b>HTTPS</b> হতে হবে।</Note>
      <div className="row">
        {!recording
          ? <button className="btn" onClick={start}>🔴 রেকর্ড শুরু করুন</button>
          : <button className="btn" onClick={() => recRef.current?.stop()}>⏹ রেকর্ড থামান</button>}
        {recording && <span className="pill">🔴 রেকর্ড চলছে…</span>}
      </div>
      {clip && <div style={{ marginTop: 10 }}>
        <audio controls src={clip} style={{ width: '100%' }} />
        <div className="muted">দৈর্ঘ্য: প্রায় {bn(duration)} সেকেন্ড</div>
        <input placeholder="রেকর্ডের নাম" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="row">
          <a className="btn green" href={clip} download="jago-voice.webm">⬇️ ডাউনলোড</a>
          {me
            ? <button className="btn" disabled={busy} onClick={save}>{busy ? 'অপেক্ষা করুন…' : '💾 সেভ করুন'}</button>
            : <button className="btn grey" onClick={() => go('auth')}>সেভ করতে লগইন করুন</button>}
        </div>
      </div>}
    </div>
    {!me && <LoginNote go={go} text="আপনার সেভ করা রেকর্ড দেখতে লগইন করুন।" />}
    {me && <div className="card"><h3>🎧 আমার রেকর্ড</h3>
      {data.err ? <LoadErr err={data.err} retry={data.load} />
        : data.loading ? <p className="muted">লোড হচ্ছে…</p>
        : items.length === 0 ? <p className="muted">এখনো কোনো রেকর্ড সেভ করা নেই।</p>
        : items.map((r: any) => {
            const url = pick(r, 'media_url', 'audio_url', 'url', 'media_id');
            return <div key={r.id} className="p10-item">
              <b>🎙 {pick(r, 'title') || 'রেকর্ড'}</b>
              <span className="muted"> {pick(r, 'duration') ? bn(pick(r, 'duration')) + ' সেকেন্ড · ' : ''}{dt(pick(r, 'created_at'))}</span>
              {url && <audio controls src={url} style={{ width: '100%', marginTop: 6 }} />}
              <button className="btn small grey" style={{ marginTop: 6 }}
                onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/voice11/recordings/' + r.id, 'DELETE'), 'মুছে ফেলা হয়েছে', data.load); }}>🗑 মুছুন</button>
            </div>;
          })}
    </div>}
  </div>;
}
function MeetingNotes({ me, go }: any) {
  const data = useLoad(me ? '/notes11' : null, [me?.id]);
  const items = arr(data.data, 'notes');
  const [f, setF] = useState<any>({});
  const [listening, setListening] = useState(false);
  const recRef = useRef<any>(null);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const SR = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  const dictate = () => {
    if (!SR) return toast('এই ব্রাউজারে মুখে বলে লেখার সুবিধা নেই — Chrome-এ চলতে পারে');
    if (listening) { recRef.current?.stop(); return; }
    try {
      const rec = new SR();
      rec.lang = 'bn-BD'; rec.interimResults = false; rec.continuous = true;
      rec.onresult = (e: any) => {
        let txt = '';
        for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) txt += e.results[i][0].transcript + ' ';
        if (txt) setF((p: any) => ({ ...p, decisions: ((p.decisions || '') + ' ' + txt).trim() }));
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => { setListening(false); toast('শোনা যায়নি — মাইকের অনুমতি ও ইন্টারনেট দেখুন'); };
      recRef.current = rec; rec.start(); setListening(true);
      toast('🎙 বলুন — কথা সিদ্ধান্তের ঘরে লেখা হবে');
    } catch { toast('মুখে বলে লেখা শুরু করা যায়নি'); }
  };
  const submit = () => {
    if (!f.title?.trim()) return toast('মিটিংয়ের শিরোনাম লিখুন');
    act(() => api('/notes11', 'POST', f), 'নোট সেভ হয়েছে ✅', () => { setF({}); data.load(); });
  };
  if (!me) return <LoginNote go={go} text="মিটিংয়ের নোট রাখতে লগইন করুন।" />;
  return <div>
    <div className="card">
      <h3>📝 নতুন মিটিং নোট</h3>
      <input placeholder="মিটিংয়ের শিরোনাম *" value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
      <textarea placeholder="আলোচ্য বিষয় (Agenda)" value={f.agenda || ''} onChange={(e) => set('agenda', e.target.value)} />
      <textarea placeholder="সিদ্ধান্ত" value={f.decisions || ''} onChange={(e) => set('decisions', e.target.value)} />
      <div className="row">
        <button className="btn grey" onClick={dictate}>{listening ? '⏹ শোনা থামান' : '🎙 মুখে বলে সিদ্ধান্ত লিখুন'}</button>
        {!SR && <span className="muted">এই ব্রাউজারে মুখে বলে লেখার সুবিধা নেই (Chrome-এ চলতে পারে) — হাতে লিখুন।</span>}
      </div>
      <textarea placeholder="কার কী কাজ (Action)" value={f.actions || ''} onChange={(e) => set('actions', e.target.value)} />
      <button className="btn green" onClick={submit}>💾 নোট সেভ করুন</button>
    </div>
    <div className="card"><h3>📋 আমার নোট</h3>
      {data.err ? <LoadErr err={data.err} retry={data.load} />
        : data.loading ? <p className="muted">লোড হচ্ছে…</p>
        : items.length === 0 ? <p className="muted">এখনো কোনো নোট নেই।</p>
        : items.map((n: any) => <div key={n.id} className="p10-item">
            <b>{pick(n, 'title')}</b> <span className="muted">{dt(pick(n, 'created_at', 'updated_at'))}</span>
            {pick(n, 'agenda') && <div><span className="muted">আলোচ্য: </span><span style={{ whiteSpace: 'pre-wrap' }}>{pick(n, 'agenda')}</span></div>}
            {pick(n, 'decisions') && <div><span className="muted">সিদ্ধান্ত: </span><span style={{ whiteSpace: 'pre-wrap' }}>{pick(n, 'decisions')}</span></div>}
            {pick(n, 'actions') && <div><span className="muted">কাজ: </span><span style={{ whiteSpace: 'pre-wrap' }}>{pick(n, 'actions')}</span></div>}
            <div className="row" style={{ marginTop: 6 }}>
              <button className="btn small" onClick={() => { setF({ title: pick(n, 'title') || '', agenda: pick(n, 'agenda') || '', decisions: pick(n, 'decisions') || '', actions: pick(n, 'actions') || '' }); window.scrollTo(0, 0); }}>✏️ উপরে বসান</button>
              <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/notes11/' + n.id, 'DELETE'), 'মুছে ফেলা হয়েছে', data.load); }}>🗑 মুছুন</button>
            </div></div>)}
    </div>
  </div>;
}

/* ================= 🧠 কাজের বোর্ড ================= */
export function Work11View({ me, go }: any) {
  const [tab, setTab] = useState('mind');
  return <div>
    <Head icon="🧠" title="কাজের বোর্ড" sub="মাইন্ড ম্যাপ, কাজের বোর্ড (কানবান) আর দামের লেবেল বানান।"
      tabs={[['mind', '🧠 মাইন্ড ম্যাপ'], ['kanban', '📋 কাজের বোর্ড'], ['labels', '🏷 দামের লেবেল']]} tab={tab} set={setTab} />
    {tab === 'mind' && <MindMap me={me} go={go} />}
    {tab === 'kanban' && <Kanban me={me} go={go} />}
    {tab === 'labels' && <LabelMaker me={me} go={go} />}
  </div>;
}
type MindNode = { id: string; text: string; parent: string | null };
function MindMap({ me, go }: any) {
  const maps = useLoad(me ? '/mind11/maps' : null, [me?.id]);
  const saved = arr(maps.data, 'maps');
  const [title, setTitle] = useState('আমার পরিকল্পনা');
  const [nodes, setNodes] = useState<MindNode[]>([{ id: 'root', text: 'মূল বিষয়', parent: null }]);
  const [newText, setNewText] = useState('');
  const [parentId, setParentId] = useState('root');
  const add = () => {
    if (!newText.trim()) return toast('শাখার নাম লিখুন');
    setNodes([...nodes, { id: 'n' + Date.now(), text: newText.trim(), parent: parentId }]);
    setNewText('');
  };
  const remove = (id: string) => {
    if (id === 'root') return toast('মূল বিষয় বাদ দেওয়া যাবে না');
    setNodes(nodes.filter((n) => n.id !== id).map((n) => (n.parent === id ? { ...n, parent: 'root' } : n)));
  };
  const save = () => act(() => api('/mind11/maps', 'POST', { title: title.trim() || 'মাইন্ড ম্যাপ', data: { nodes } }),
    'মাইন্ড ম্যাপ সেভ হয়েছে ✅', maps.load);
  const renderTree = (parent: string | null, depth: number): React.ReactNode =>
    nodes.filter((n) => n.parent === parent).map((n) => (
      <div key={n.id} style={{ marginLeft: depth * 18 }}>
        <div className={'p11-node' + (n.parent === null ? ' root' : '')}>
          <span style={{ flex: 1, minWidth: 0 }}>{depth > 0 ? '↳ ' : '🧠 '}<b>{n.text}</b></span>
          {n.id !== 'root' && <button className="btn small grey" onClick={() => remove(n.id)}>🗑</button>}
        </div>
        {renderTree(n.id, depth + 1)}
      </div>));
  return <div>
    <div className="card">
      <h3>🧠 মাইন্ড ম্যাপ বানান</h3>
      <input placeholder="ম্যাপের শিরোনাম" value={title} onChange={(e) => setTitle(e.target.value)} />
      <label className="muted">মূল বিষয়</label>
      <input value={nodes[0]?.text || ''} onChange={(e) => setNodes(nodes.map((n) => (n.id === 'root' ? { ...n, text: e.target.value } : n)))} />
      <div className="p10-formgrid">
        <input placeholder="নতুন শাখার নাম" value={newText} onChange={(e) => setNewText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()} />
        <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
          {nodes.map((n) => <option key={n.id} value={n.id}>এর নিচে: {n.text}</option>)}
        </select>
      </div>
      <div className="row">
        <button className="btn" onClick={add}>➕ শাখা যোগ করুন</button>
        {me
          ? <button className="btn green" onClick={save}>💾 সেভ করুন</button>
          : <button className="btn grey" onClick={() => go('auth')}>সেভ করতে লগইন করুন</button>}
        <button className="btn grey" onClick={() => { setNodes([{ id: 'root', text: 'মূল বিষয়', parent: null }]); setParentId('root'); }}>↺ নতুন করে শুরু</button>
      </div>
      <div style={{ marginTop: 12 }}>{renderTree(null, 0)}</div>
    </div>
    {me && <div className="card"><h3>💾 আমার মাইন্ড ম্যাপ</h3>
      {maps.err ? <LoadErr err={maps.err} retry={maps.load} />
        : maps.loading ? <p className="muted">লোড হচ্ছে…</p>
        : saved.length === 0 ? <p className="muted">এখনো কোনো ম্যাপ সেভ করা নেই।</p>
        : saved.map((m: any) => <div key={m.id} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{pick(m, 'title') || 'মাইন্ড ম্যাপ'}</b>
              <span className="muted"> {dt(pick(m, 'created_at', 'updated_at'))}</span></div>
            <button className="btn small" onClick={() => {
              const d = parseMaybe(m.data, {});
              const ns = Array.isArray(d?.nodes) ? d.nodes : Array.isArray(d) ? d : [];
              if (!ns.length) return toast('এই ম্যাপ খোলা যাচ্ছে না');
              setNodes(ns); setTitle(pick(m, 'title') || 'মাইন্ড ম্যাপ'); setParentId('root'); window.scrollTo(0, 0);
            }}>📥 খুলুন</button>
            <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/mind11/maps/' + m.id, 'DELETE'), 'মুছে ফেলা হয়েছে', maps.load); }}>🗑</button>
          </div>)}
    </div>}
  </div>;
}
const KANBAN_COLS: [string, string][] = [['করব', '📌 করব'], ['চলছে', '⏳ চলছে'], ['হয়ে গেছে', '✅ হয়ে গেছে']];
const colOf = (c: any) => {
  const v = String(pick(c, 'column_name', 'column', 'status') || 'করব');
  if (v === 'todo' || v === 'করব') return 'করব';
  if (v === 'doing' || v === 'in_progress' || v === 'চলছে') return 'চলছে';
  if (v === 'done' || v === 'হয়ে গেছে') return 'হয়ে গেছে';
  return 'করব';
};
function Kanban({ me, go }: any) {
  const boards = useLoad(me ? '/kanban11/boards' : null, [me?.id]);
  const boardList = arr(boards.data, 'boards');
  const [boardTitle, setBoardTitle] = useState('');
  const [selId, setSelId] = useState<any>(null);
  const detail = useLoad(selId ? '/kanban11/boards/' + selId : null, [selId]);
  const cards = arr(detail.data, 'cards');
  const [cardText, setCardText] = useState<Record<string, string>>({});
  if (!me) return <LoginNote go={go} text="কাজের বোর্ড ব্যবহার করতে লগইন করুন।" />;
  const createBoard = () => {
    if (!boardTitle.trim()) return toast('বোর্ডের নাম লিখুন');
    act(() => api('/kanban11/boards', 'POST', { title: boardTitle.trim() }), 'বোর্ড তৈরি হয়েছে ✅',
      () => { setBoardTitle(''); boards.load(); });
  };
  const addCard = (col: string) => {
    const title = (cardText[col] || '').trim();
    if (!title) return toast('কাজের নাম লিখুন');
    act(() => api('/kanban11/boards/' + selId + '/cards', 'POST', { title, column_name: col }), 'কাজ যোগ হয়েছে ✅',
      () => { setCardText({ ...cardText, [col]: '' }); detail.load(); });
  };
  const move = (card: any, dir: number) => {
    const idx = KANBAN_COLS.findIndex(([k]) => k === colOf(card));
    const next = KANBAN_COLS[idx + dir];
    if (!next) return;
    act(() => api('/kanban11/cards/' + card.id, 'PATCH', { column_name: next[0] }), '', detail.load);
  };
  return <div>
    <div className="card">
      <h3>📋 আমার বোর্ড</h3>
      <div className="row">
        <input placeholder="নতুন বোর্ডের নাম (যেমন: দোকানের কাজ)" value={boardTitle}
          onChange={(e) => setBoardTitle(e.target.value)} style={{ flex: 1 }} />
        <button className="btn" onClick={createBoard}>➕ বোর্ড বানান</button>
      </div>
      {boards.err ? <LoadErr err={boards.err} retry={boards.load} />
        : boards.loading ? <p className="muted">লোড হচ্ছে…</p>
        : boardList.length === 0 ? <p className="muted">এখনো কোনো বোর্ড নেই — উপরে নাম লিখে বানান।</p>
        : <div className="row" style={{ marginTop: 10 }}>{boardList.map((b: any) => (
            <button key={b.id} className={'btn small ' + (String(selId) === String(b.id) ? '' : 'grey')}
              onClick={() => setSelId(b.id)}>📋 {pick(b, 'title') || 'বোর্ড'}</button>))}</div>}
    </div>
    {selId && (detail.err ? <LoadErr err={detail.err} retry={detail.load} />
      : detail.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : <div className="p11-kanban">
          {KANBAN_COLS.map(([col, label], ci) => (
            <div key={col} className="card p11-col">
              <h3>{label} <span className="muted">({bn(cards.filter((c: any) => colOf(c) === col).length)})</span></h3>
              {cards.filter((c: any) => colOf(c) === col).map((c: any) => (
                <div key={c.id} className="p11-card">
                  <b>{pick(c, 'title')}</b>
                  {pick(c, 'assignee_name') && <div className="muted">👤 {pick(c, 'assignee_name')}</div>}
                  <div className="row" style={{ marginTop: 6 }}>
                    {ci > 0 && <button className="btn small grey" onClick={() => move(c, -1)}>⬅ পেছনে</button>}
                    {ci < 2 && <button className="btn small green" onClick={() => move(c, 1)}>সামনে ➡</button>}
                    <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/kanban11/cards/' + c.id, 'DELETE'), 'মুছে ফেলা হয়েছে', detail.load); }}>🗑</button>
                  </div>
                </div>))}
              {cards.filter((c: any) => colOf(c) === col).length === 0 && <p className="muted">এখানে কোনো কাজ নেই।</p>}
              <input placeholder="নতুন কাজ লিখুন" value={cardText[col] || ''}
                onChange={(e) => setCardText({ ...cardText, [col]: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && addCard(col)} />
              <button className="btn small" onClick={() => addCard(col)}>➕ যোগ করুন</button>
            </div>))}
        </div>)}
  </div>;
}
// EAN-13 বারকোড (আসল স্ক্যানার-উপযোগী)
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function ean13Bits(code: string): string | null {
  const digits = code.replace(/\D/g, '');
  let full = digits;
  if (digits.length === 12) {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
    full = digits + String((10 - (sum % 10)) % 10);
  }
  if (full.length !== 13) return null;
  const parity = EAN_PARITY[Number(full[0])];
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (parity[i - 1] === 'L' ? EAN_L : EAN_G)[Number(full[i])];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += EAN_R[Number(full[i])];
  return bits + '101';
}
function drawLabel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: any) {
  ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#999'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#111'; ctx.textAlign = 'center';
  ctx.font = `700 ${Math.round(h * 0.13)}px ${FONT}`;
  ctx.fillText(f.shop || 'জাগো সীমান্ত', x + w / 2, y + h * 0.16);
  ctx.font = `900 ${Math.round(h * 0.17)}px ${FONT}`;
  const name = f.name || 'পণ্যের নাম';
  ctx.fillText(name.length > 22 ? name.slice(0, 22) + '…' : name, x + w / 2, y + h * 0.36);
  ctx.fillStyle = '#c8102e'; ctx.font = `900 ${Math.round(h * 0.2)}px ${FONT}`;
  ctx.fillText('৳' + (Number(f.price) || 0).toLocaleString('bn-BD'), x + w / 2, y + h * 0.58);
  const bits = ean13Bits(String(f.code || ''));
  const bx = x + w * 0.14, bw = w * 0.72, by = y + h * 0.64, bh = h * 0.24;
  ctx.fillStyle = '#111';
  if (bits) {
    const unit = bw / bits.length;
    for (let i = 0; i < bits.length; i++) if (bits[i] === '1') ctx.fillRect(bx + i * unit, by, unit + 0.5, bh);
    ctx.font = `${Math.round(h * 0.09)}px monospace`;
    ctx.fillText(String(f.code).replace(/\D/g, '').padEnd(13, ' ').slice(0, 13), x + w / 2, y + h * 0.97);
  } else {
    const seed = String(f.code || f.name || 'jago');
    let s = 0; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 9973;
    for (let i = 0; i < 42; i++) { s = (s * 1103515245 + 12345) % 2147483648; if (s % 3) ctx.fillRect(bx + (i * bw) / 42, by, bw / 60, bh); }
    ctx.font = `${Math.round(h * 0.09)}px ${FONT}`;
    ctx.fillText(String(f.code || ''), x + w / 2, y + h * 0.97);
  }
}
function LabelMaker({ me, go }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const designs = useLoad(me ? '/labels11/designs' : null, [me?.id]);
  const saved = arr(designs.data, 'designs');
  const [f, setF] = useState<any>({ shop: '', name: '', price: '', code: '' });
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const isEan = !!ean13Bits(String(f.code || ''));
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    drawLabel(cv.getContext('2d')!, 0, 0, 600, 400, f);
  }, [f]);
  const printSheet = () => {
    const cv = document.createElement('canvas');
    cv.width = 1240; cv.height = 1754; // A4 @150dpi
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    const cols = 3, rows = 6, w = 390, h = 260, gx = 25, gy = 25;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
      drawLabel(ctx, gx + c * (w + gx), gy + r * (h + gy), w, h, f);
    downloadCanvas(cv, 'jago-label-sheet.png');
    toast('এক পাতায় ১৮টি লেবেল ডাউনলোড হচ্ছে — ছাপিয়ে কেটে নিন ✂️');
  };
  return <div>
    <div className="card">
      <h3>🏷 দামের লেবেল</h3>
      <div className="p10-formgrid">
        <input placeholder="দোকানের নাম" value={f.shop} onChange={(e) => set('shop', e.target.value)} />
        <input placeholder="পণ্যের নাম *" value={f.name} onChange={(e) => set('name', e.target.value)} />
        <input placeholder="দাম (টাকা)" type="number" min="0" value={f.price} onChange={(e) => set('price', e.target.value)} />
        <input placeholder="বারকোড নম্বর (12/13 সংখ্যা হলে আসল EAN-13)" value={f.code} onChange={(e) => set('code', e.target.value)} />
      </div>
      <p className="muted">{isEan
        ? '✅ এটি আসল EAN-13 বারকোড — স্ক্যানারে পড়বে।'
        : 'বারকোড নম্বর ১২ বা ১৩ সংখ্যার হলে আসল স্ক্যানার-উপযোগী EAN-13 হবে; এখনকার দাগগুলো শুধু সাজানোর জন্য, স্ক্যানারে পড়বে না।'}</p>
      <canvas ref={cvRef} width={600} height={400} className="p10-canvas" style={{ maxWidth: 420, marginLeft: 'auto', marginRight: 'auto' }} />
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn green" onClick={() => downloadCanvas(cvRef.current, 'jago-label.png')}>⬇️ লেবেল ডাউনলোড</button>
        <button className="btn" onClick={printSheet}>🖨 ছাপার পাতা (১৮টি)</button>
        {me
          ? <button className="btn grey" onClick={() => act(() => api('/labels11/designs', 'POST', { title: f.name || 'লেবেল', data: f }),
              'লেবেলের ডিজাইন সেভ হয়েছে ✅', designs.load)}>💾 ডিজাইন সেভ করুন</button>
          : <button className="btn grey" onClick={() => go('auth')}>সেভ করতে লগইন করুন</button>}
      </div>
    </div>
    {me && <div className="card"><h3>💾 আমার লেবেল ডিজাইন</h3>
      {designs.err ? <LoadErr err={designs.err} retry={designs.load} />
        : designs.loading ? <p className="muted">লোড হচ্ছে…</p>
        : saved.length === 0 ? <p className="muted">এখনো কোনো ডিজাইন সেভ করা নেই।</p>
        : saved.map((d: any) => <div key={d.id} className="p10-row">
            <div style={{ flex: 1, minWidth: 0 }}><b>{pick(d, 'title') || 'লেবেল'}</b>
              <span className="muted"> {dt(pick(d, 'created_at', 'updated_at'))}</span></div>
            <button className="btn small" onClick={() => { const v = parseMaybe(d.data, {}); setF({ shop: v.shop || '', name: v.name || '', price: v.price || '', code: v.code || '' }); window.scrollTo(0, 0); }}>📥 খুলুন</button>
            <button className="btn small grey" onClick={() => { if (confirm('সত্যিই মুছে ফেলবেন?')) act(() => api('/labels11/designs/' + d.id, 'DELETE'), 'মুছে ফেলা হয়েছে', designs.load); }}>🗑</button>
          </div>)}
    </div>}
  </div>;
}

/* ================= ♿ সবার জন্য ================= */
export function Access11View({ me, go }: any) {
  const [tab, setTab] = useState('directory');
  return <div>
    <Head icon="♿" title="সবার জন্য" sub="প্রতিবন্ধী মানুষের সেবার ঠিকানা, ইশারা ভাষা শেখা আর শুনে পড়ার বই।"
      tabs={[['directory', '♿ সেবার ঠিকানা'], ['sign', '🤟 ইশারা ভাষা'], ['audiobooks', '🎧 শুনে পড়ার বই']]}
      tab={tab} set={setTab} />
    {tab === 'directory' && <AccessDirectory me={me} go={go} />}
    {tab === 'sign' && <SignLessons />}
    {tab === 'audiobooks' && <AudioBooks go={go} />}
  </div>;
}
function AccessDirectory({ me, go }: any) {
  const data = useLoad('/access11/directory', []);
  const items = arr(data.data, 'directory', 'entries');
  const [f, setF] = useState<any>({});
  const [showForm, setShowForm] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const submit = () => {
    if (!f.name?.trim()) return toast('প্রতিষ্ঠান/সেবার নাম লিখুন');
    act(() => api('/access11/directory', 'POST', f), 'ঠিকানা যোগ হয়েছে ✅', () => { setF({}); setShowForm(false); data.load(); });
  };
  return <div>
    <div className="card">
      {me
        ? <button className="btn grey" onClick={() => setShowForm(!showForm)}>{showForm ? 'ফর্ম বন্ধ করুন' : '➕ সেবার ঠিকানা যোগ করুন'}</button>
        : <button className="btn grey" onClick={() => go('auth')}>ঠিকানা যোগ করতে লগইন করুন</button>}
      {showForm && me && <div style={{ marginTop: 10 }}>
        <div className="p10-formgrid">
          <input placeholder="প্রতিষ্ঠান / সেবার নাম *" value={f.name || ''} onChange={(e) => set('name', e.target.value)} />
          <input placeholder="কী সেবা দেয়" value={f.service || ''} onChange={(e) => set('service', e.target.value)} />
          <input placeholder="এলাকা" value={f.area || ''} onChange={(e) => set('area', e.target.value)} />
          <input placeholder="মোবাইল নম্বর" value={f.phone || ''} onChange={(e) => set('phone', e.target.value)} />
        </div>
        <button className="btn" onClick={submit}>যোগ করুন</button>
      </div>}
    </div>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text="এখনো কোনো সেবার ঠিকানা দেওয়া হয়নি। জানা থাকলে যোগ করুন।" />
      : items.map((d: any, i: number) => <div key={d.id ?? i} className="card">
          <b style={{ fontSize: 17 }}>♿ {pick(d, 'name')}</b>
          <div className="muted">
            {pick(d, 'service') && <>{pick(d, 'service')} </>}
            {pick(d, 'area') && <>· 📍 {pick(d, 'area')} </>}
            {pick(d, 'phone') && <>· 📞 {pick(d, 'phone')}</>}
          </div>
          {pick(d, 'phone') && <a className="btn small green" href={'tel:' + pick(d, 'phone')} style={{ marginTop: 8, display: 'inline-block' }}>📞 কল করুন</a>}
        </div>)}
  </div>;
}
function SignLessons() {
  const data = useLoad('/access11/sign-lessons', []);
  const items = arr(data.data, 'lessons', 'sign_lessons');
  if (data.err) return <LoadErr err={data.err} retry={data.load} />;
  if (data.loading) return <div className="card empty">লোড হচ্ছে…</div>;
  if (!items.length) return <Empty text="ইশারা ভাষার পাঠ এখনো দেওয়া হয়নি।" />;
  return <div>{items.map((l: any, i: number) => {
    const video = pick(l, 'video_url', 'media_url');
    const img = pick(l, 'image_url', 'photo_url');
    return <div key={l.id ?? i} className="card">
      <h3>🤟 {pick(l, 'title', 'word', 'name') || 'পাঠ'}</h3>
      {video && String(video).match(/\.(mp4|webm|mov)(\?|$)/i)
        ? <video className="post-media" src={video} controls playsInline />
        : img && <img className="post-media" loading="lazy" src={img} alt="" />}
      {pick(l, 'description', 'body', 'text') &&
        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9 }}>{pick(l, 'description', 'body', 'text')}</div>}
    </div>;
  })}</div>;
}
function AudioBooks({ go }: any) {
  const data = useLoad('/access11/audiobooks', []);
  const items = arr(data.data, 'audiobooks', 'books');
  return <div>
    <div className="card">
      <h3>🎧 শুনে পড়ার বই</h3>
      <p className="muted">জাগো সীমান্ত বইঘরের বই শুনেও পড়া যায় — বই খুলে 🔊 শুনুন চাপুন।</p>
      <button className="btn green" onClick={() => go('bookhouse')}>📚 জাগো সীমান্ত বইঘরে যান</button>
    </div>
    {data.err ? <LoadErr err={data.err} retry={data.load} />
      : data.loading ? <div className="card empty">লোড হচ্ছে…</div>
      : items.length === 0 ? <Empty text="আলাদা অডিও বই এখনো দেওয়া হয়নি — উপরের বইঘর থেকে বই শুনুন।" />
      : items.map((b: any, i: number) => {
          const url = pick(b, 'audio_url', 'media_url', 'url');
          return <div key={b.id ?? i} className="card">
            <b style={{ fontSize: 17 }}>🎧 {pick(b, 'title', 'name') || 'বই'}</b>
            {pick(b, 'author') && <span className="muted"> · {pick(b, 'author')}</span>}
            {pick(b, 'description') && <p style={{ whiteSpace: 'pre-wrap' }}>{pick(b, 'description')}</p>}
            {url
              ? <audio controls src={url} style={{ width: '100%', marginTop: 8 }} />
              : <p className="muted">এই বইয়ের অডিও এখনো দেওয়া হয়নি।</p>}
          </div>;
        })}
  </div>;
}
