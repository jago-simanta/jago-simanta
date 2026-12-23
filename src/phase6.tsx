import React, { useEffect, useRef, useState } from 'react';
import { api, uploadFile } from './api';
import { Avatar, Empty, toast, errMsg } from './components';

// Phase 6: audio rooms + podcasts, live TV/radio, bookhouse (বইঘর), e-paper,
// anonymous tips, reporter desk + press card, photo/video editor lite,
// Q&A + forum, info (agri prices / exam results / schedules),
// calendar + notes, quiz, QR codes.
// Honest labels: voice broadcast, external embeds/streams and anything the
// server cannot do yet say so plainly. No fake counts anywhere.

const dt = (s: any) => (s ? new Date(String(s).endsWith('Z') || String(s).includes('+') ? s : s + 'Z').toLocaleString('bn-BD') : '');
const dOnly = (s: any) => (s ? new Date(String(s).length <= 10 ? s + 'T12:00:00' : String(s).endsWith('Z') || String(s).includes('+') ? s : s + 'Z').toLocaleDateString('bn-BD') : '');
const isStaff = (me: any) => !!(me && (me.role !== 'user' || me.admin_role));
const bnNum = (n: any) => Number(n || 0).toLocaleString('bn-BD');
const nameOf = (u: any) => (u && typeof u === 'object' ? u.name || '' : u || '');

function useLoad<T = any>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const load = () => {
    if (!path) { setData(null); return; }
    api(path).then((r) => { setData(r); setErr(''); }).catch((e: any) => { setData(null); setErr(e?.message || 'লোড করা যায়নি'); });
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
function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------- QR code (server matrix -> SVG) ---------------- */
export function QrCard({ text, size = 168, caption }: { text: string; size?: number; caption?: string }) {
  const [matrix, setMatrix] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    setMatrix(null); setErr('');
    if (!text) return;
    api('/qr?text=' + encodeURIComponent(text))
      .then((r) => { if (alive) setMatrix(Array.isArray(r.matrix) ? r.matrix : []); })
      .catch((e: any) => { if (alive) setErr(e?.message || 'QR তৈরি করা যায়নি'); });
    return () => { alive = false; };
  }, [text]);
  if (!text) return null;
  const n = matrix?.length || 0;
  const cell = (v: any) => v === 1 || v === true || v === '1' || v === '#';
  return <div className="qrcard">
    {err && <div className="muted">QR কোড এখন তৈরি করা যাচ্ছে না ({err})।<br /><span style={{ wordBreak: 'break-all' }}>{text}</span></div>}
    {!err && !matrix && <div className="muted">QR তৈরি হচ্ছে…</div>}
    {!err && matrix && n > 0 && (
      <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={'QR কোড: ' + text}
        style={{ background: '#fff', borderRadius: 8, maxWidth: '100%', height: 'auto' }}>
        <rect x={0} y={0} width={n} height={n} fill="#fff" />
        {matrix.map((row: any, y: number) => {
          const cells = Array.isArray(row) ? row : String(row).split('');
          return cells.map((v: any, x: number) => (cell(v)
            ? <rect key={y + '-' + x} x={x} y={y} width={1.02} height={1.02} fill="#111" /> : null));
        })}
      </svg>)}
    {!err && matrix && n === 0 && <div className="muted">QR পাওয়া যায়নি।<br /><span style={{ wordBreak: 'break-all' }}>{text}</span></div>}
    {caption && <div className="muted" style={{ marginTop: 4 }}>{caption}</div>}
  </div>;
}

/* ---------------- Audio rooms + Podcasts (one 'audio' view, tabs) ---------------- */
export function AudioView({ me, go, initialTab }: any) {
  const [tab, setTab] = useState<'rooms' | 'podcasts'>(initialTab === 'podcasts' ? 'podcasts' : 'rooms');
  return <div>
    <div className="card"><h2>🎙 অডিও রুম ও পডকাস্ট</h2>
      <div className="tabs" role="tablist" aria-label="অডিও">
        <button className={tab === 'rooms' ? 'active' : ''} onClick={() => setTab('rooms')}>🎙 অডিও রুম</button>
        <button className={tab === 'podcasts' ? 'active' : ''} onClick={() => setTab('podcasts')}>🎧 পডকাস্ট</button>
      </div>
    </div>
    {tab === 'rooms' ? <AudioRoomsView me={me} go={go} /> : <PodcastsView me={me} go={go} />}
  </div>;
}

export function AudioRoomsView({ me, go }: any) {
  const { data, err, load } = useLoad('/audio-rooms');
  const [f, setF] = useState({ title: '', topic: '' });
  const [openId, setOpenId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!f.title.trim()) { toast('রুমের নাম লিখুন'); return; }
    setBusy(true);
    try {
      const r = await api('/audio-rooms', 'POST', { title: f.title.trim(), topic: f.topic.trim() });
      toast('রুম তৈরি হয়েছে ✅'); setF({ title: '', topic: '' }); load();
      const id = r.room?.id ?? r.id; if (id) setOpenId(id);
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const rooms: any[] = data?.rooms || [];
  return <div>
    <div className="card">
      <p className="muted">লাইভ আলোচনার রুম — বক্তা ও শ্রোতা হিসেবে যোগ দিন, হাত তুলুন, রুমে চ্যাট করুন।
        <b> সত্যি কথা:</b> সরাসরি গলার আওয়াজ (voice broadcast) চালু করতে সার্ভার হোস্টিং/TURN সার্ভার লাগবে —
        সেটা এখনো বসানো হয়নি, তাই এখন রুম, সদস্য, হাত তোলা আর চ্যাট কাজ করে; আওয়াজ পরে আসবে।</p>
      {me ? <>
        <input placeholder="রুমের নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input placeholder="বিষয় (যেমন: সীমান্তের খবর)" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} />
        <button className="btn" disabled={busy} onClick={create}>{busy ? 'অপেক্ষা করুন…' : '➕ নতুন রুম খুলুন'}</button>
      </> : <button className="btn" onClick={() => go('auth')}>➕ রুম খুলতে লগইন করুন</button>}
    </div>
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && rooms.length === 0 && <Empty text="এখন কোনো অডিও রুম খোলা নেই। প্রথম রুমটা আপনিই খুলুন।" />}
    {rooms.map((r: any) => <div key={r.id} className="card">
      <div className="row">
        <span style={{ fontSize: 26 }}>🎙</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{r.title}</b>
          <div className="muted">{r.topic ? 'বিষয়: ' + r.topic + ' · ' : ''}
            {nameOf(r.host) || r.host_name ? 'হোস্ট: ' + (nameOf(r.host) || r.host_name) + ' · ' : ''}
            {r.member_count != null ? bnNum(r.member_count) + ' জন আছেন · ' : ''}{dt(r.created_at)}</div>
        </div>
        <button className="btn small" onClick={() => setOpenId(openId === r.id ? null : r.id)}>
          {openId === r.id ? '✖ বন্ধ করুন' : 'রুমে ঢুকুন'}</button>
      </div>
      {openId === r.id && <AudioRoomDetail roomId={r.id} me={me} go={go} onChanged={load} />}
    </div>)}
  </div>;
}

function AudioRoomDetail({ roomId, me, go, onChanged }: any) {
  const [room, setRoom] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [chat, setChat] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const chatRef = useRef<HTMLDivElement>(null);

  const loadAll = async () => {
    try {
      const r = await api('/audio-rooms/' + roomId);
      setRoom(r.room || r); setMembers(r.members || []); setErr('');
    } catch (e: any) { setErr(e?.message || 'রুম লোড করা যায়নি'); }
    try { const c = await api('/audio-rooms/' + roomId + '/chat'); setChat(c.messages || c.chat || []); }
    catch { /* chat may be empty/unavailable — members still show */ }
  };
  useEffect(() => {
    loadAll();
    const t = setInterval(loadAll, 5000);
    return () => clearInterval(t);
  }, [roomId]);
  useEffect(() => { chatRef.current?.scrollTo(0, chatRef.current.scrollHeight); }, [chat.length]);

  const mine = me ? members.find((m: any) => (m.user_id ?? m.id) === me.id) : null;
  const act = async (path: string, body: any, ok?: string) => {
    try { await api(path, 'POST', body); if (ok) toast(ok); loadAll(); onChanged?.(); }
    catch (e) { errMsg(e); }
  };
  const send = async () => {
    if (!text.trim()) return;
    try { await api('/audio-rooms/' + roomId + '/chat', 'POST', { body: text.trim() }); setText(''); loadAll(); }
    catch (e) { errMsg(e); }
  };
  const speakers = members.filter((m: any) => m.role === 'speaker' || m.role === 'host');
  const listeners = members.filter((m: any) => !(m.role === 'speaker' || m.role === 'host'));
  const memberRow = (m: any) => (
    <div key={m.user_id ?? m.id} className="row" style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
      <Avatar user={m.user || m} size={34} />
      <span style={{ flex: 1, minWidth: 0 }}><b>{nameOf(m.user) || m.name || 'ব্যবহারকারী'}</b>
        <span className="muted"> · {m.role === 'host' ? '👑 হোস্ট' : m.role === 'speaker' ? '🎤 বক্তা' : '🎧 শ্রোতা'}</span></span>
      {(m.hand_raised || m.raised) ? <span className="pill">✋ হাত তুলেছেন</span> : null}
    </div>);

  return <div style={{ marginTop: 10 }}>
    {err && <p className="muted">রুমের তথ্য এখন আসছে না ({err})।</p>}
    {room?.topic && <p className="muted">বিষয়: {room.topic}</p>}
    {!me && <button className="btn small" onClick={() => go('auth')}>যোগ দিতে লগইন করুন</button>}
    {me && !mine && <div className="row">
      <button className="btn small green" onClick={() => act('/audio-rooms/' + roomId + '/join', { role: 'speaker' }, '🎤 বক্তা হিসেবে যোগ দিয়েছেন')}>🎤 বক্তা হিসেবে যোগ দিন</button>
      <button className="btn small grey" onClick={() => act('/audio-rooms/' + roomId + '/join', { role: 'listener' }, '🎧 শ্রোতা হিসেবে যোগ দিয়েছেন')}>🎧 শ্রোতা হিসেবে যোগ দিন</button>
    </div>}
    {me && mine && <div className="row">
      <span className="pill">আপনি: {mine.role === 'host' ? '👑 হোস্ট' : mine.role === 'speaker' ? '🎤 বক্তা' : '🎧 শ্রোতা'}</span>
      <button className="btn small grey" onClick={() => act('/audio-rooms/' + roomId + '/hand', { raised: !(mine.hand_raised || mine.raised) })}>
        {(mine.hand_raised || mine.raised) ? '✋ হাত নামান' : '✋ হাত তুলুন'}</button>
      {mine.role === 'listener' && <button className="btn small green" onClick={() => act('/audio-rooms/' + roomId + '/join', { role: 'speaker' }, '🎤 এখন আপনি বক্তা')}>🎤 বক্তা হোন</button>}
      {mine.role === 'speaker' && <button className="btn small grey" onClick={() => act('/audio-rooms/' + roomId + '/join', { role: 'listener' })}>🎧 শ্রোতা হোন</button>}
      <button className="btn small" onClick={() => act('/audio-rooms/' + roomId + '/leave', {}, 'রুম থেকে বের হয়েছেন')}>🚪 বের হোন</button>
    </div>}
    <h4 style={{ margin: '12px 0 4px' }}>🎤 বক্তা ({bnNum(speakers.length)})</h4>
    {speakers.length === 0 ? <p className="muted">এখন কোনো বক্তা নেই।</p> : speakers.map(memberRow)}
    <h4 style={{ margin: '12px 0 4px' }}>🎧 শ্রোতা ({bnNum(listeners.length)})</h4>
    {listeners.length === 0 ? <p className="muted">এখন কোনো শ্রোতা নেই।</p> : listeners.map(memberRow)}
    <h4 style={{ margin: '12px 0 4px' }}>💬 রুমের চ্যাট</h4>
    <div ref={chatRef} className="chatbox" style={{ height: '32vh' }}>
      {chat.length === 0 && <div className="muted">এখনো কোনো বার্তা নেই — প্রথম বার্তাটা লিখুন।</div>}
      {chat.map((c: any) => <div key={c.id} className={'msg' + (me && (c.user_id ?? c.author_id) === me.id ? ' mine' : '')}>
        <b>{nameOf(c.user) || c.author_name || c.name || ''}</b>{(nameOf(c.user) || c.author_name || c.name) ? ': ' : ''}{c.body || c.text}
        <div className="muted" style={{ fontSize: 11 }}>{dt(c.created_at)}</div>
      </div>)}
    </div>
    {me
      ? <div className="row"><input placeholder="রুমে বার্তা লিখুন…" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()} style={{ flex: 1 }} />
          <button className="btn small" onClick={send}>পাঠান</button></div>
      : <p className="muted">চ্যাট করতে লগইন করুন।</p>}
  </div>;
}

export function PodcastsView({ me, go }: any) {
  const { data, err, load } = useLoad('/podcasts');
  const [f, setF] = useState<any>({ title: '', series: '', desc: '', audio_url: '' });
  const [busy, setBusy] = useState(false);
  const [seriesFilter, setSeriesFilter] = useState('');
  const episodes: any[] = data?.episodes || [];
  const series: any[] = data?.series || [];
  const shown = seriesFilter ? episodes.filter((e: any) => e.series === seriesFilter) : episodes;

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { const r = await uploadFile(file); setF((p: any) => ({ ...p, audio_url: r.url })); toast('অডিও আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const submit = async () => {
    if (!f.title.trim()) { toast('পর্বের নাম লিখুন'); return; }
    if (!f.audio_url) { toast('আগে অডিও ফাইল বেছে নিন'); return; }
    setBusy(true);
    try {
      await api('/podcasts', 'POST', { title: f.title.trim(), series: f.series.trim(), desc: f.desc.trim(), audio_url: f.audio_url });
      toast('পডকাস্ট প্রকাশ হয়েছে ✅'); setF({ title: '', series: '', desc: '', audio_url: '' }); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const play = (id: number) => { api('/podcasts/' + id + '/play', 'POST', {}).catch(() => {}); };
  const subscribe = async (s: string) => {
    if (!me) { go('auth'); toast('আগে লগইন করুন'); return; }
    try { const r = await api('/podcasts/subscribe', 'POST', { series: s }); toast(r.subscribed === false ? 'সাবস্ক্রাইব বাতিল' : '✅ সাবস্ক্রাইব করেছেন'); load(); }
    catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card"><h3>🎧 পডকাস্ট শুনুন</h3>
      {series.length > 0 && <div className="chips">
        <button className={'chip' + (!seriesFilter ? ' active' : '')} onClick={() => setSeriesFilter('')}>সব পর্ব</button>
        {series.map((s: any) => {
          const name = typeof s === 'string' ? s : s.name || s.series;
          const count = typeof s === 'object' ? s.episode_count ?? s.count : undefined;
          return <span key={name} className="row" style={{ gap: 4 }}>
            <button className={'chip' + (seriesFilter === name ? ' active' : '')} onClick={() => setSeriesFilter(name)}>
              {name}{count != null ? ' (' + bnNum(count) + ')' : ''}</button>
            <button className="btn small grey" onClick={() => subscribe(name)}>
              {typeof s === 'object' && s.subscribed ? '✅ সাবস্ক্রাইব করা' : '➕ সাবস্ক্রাইব'}</button>
          </span>;
        })}
      </div>}
    </div>
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && shown.length === 0 && <Empty text={seriesFilter ? 'এই সিরিজে এখনো কোনো পর্ব নেই।' : 'এখনো কোনো পডকাস্ট পর্ব প্রকাশ হয়নি।'} />}
    {shown.map((e: any) => <div key={e.id} className="card">
      <b>🎧 {e.title}</b>
      <div className="muted">{e.series ? 'সিরিজ: ' + e.series + ' · ' : ''}
        {nameOf(e.author) || e.author_name ? (nameOf(e.author) || e.author_name) + ' · ' : ''}
        {e.plays != null ? '▶ ' + bnNum(e.plays) + ' বার শোনা হয়েছে · ' : ''}{dt(e.created_at)}</div>
      {e.desc && <p style={{ whiteSpace: 'pre-wrap' }}>{e.desc}</p>}
      {e.audio_url
        ? <audio controls preload="none" src={e.audio_url} style={{ width: '100%' }} onPlay={() => play(e.id)} />
        : <p className="muted">এই পর্বের অডিও পাওয়া যাচ্ছে না।</p>}
      {e.series && <div className="row" style={{ marginTop: 6 }}>
        <button className="btn small grey" onClick={() => subscribe(e.series)}>➕ {e.series} সাবস্ক্রাইব</button></div>}
    </div>)}
    <div className="card"><h3>➕ পডকাস্ট আপলোড</h3>
      {me ? <>
        <input placeholder="পর্বের নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input placeholder="সিরিজের নাম (যেমন: সীমান্তের গল্প)" value={f.series} onChange={(e) => setF({ ...f, series: e.target.value })} />
        <textarea placeholder="পর্ব সম্পর্কে লিখুন…" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} />
        <div className="row">
          <label className="btn grey" style={{ display: 'inline-block' }}>🎵 অডিও ফাইল বেছে নিন *
            <input type="file" accept="audio/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
          {f.audio_url && <span className="pill">✅ অডিও তৈরি</span>}
        </div>
        {f.audio_url && <audio controls src={f.audio_url} style={{ width: '100%', marginTop: 8 }} />}
        <button className="btn" disabled={busy} style={{ marginTop: 8 }} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : 'প্রকাশ করুন'}</button>
      </> : <button className="btn" onClick={() => go('auth')}>আপলোড করতে লগইন করুন</button>}
    </div>
  </div>;
}

/* ---------------- Live TV + Radio ---------------- */
export function TvRadioView({ me, go }: any) {
  const [tab, setTab] = useState<'tv' | 'radio'>('tv');
  const [favOnly, setFavOnly] = useState(false);
  const { data, err, load } = useLoad('/channels?type=' + tab, [tab]);
  const [playing, setPlaying] = useState<any>(null);
  const [f, setF] = useState<any>({ name: '', type: 'tv', url: '', kind: 'embed' });
  const channels: any[] = (data?.channels || []).filter((c: any) => !favOnly || c.fav);
  const staff = isStaff(me);

  const fav = async (c: any) => {
    if (!me) { go('auth'); toast('পছন্দে রাখতে লগইন করুন'); return; }
    try { await api('/channels/' + c.id + '/fav', 'POST', {}); load(); }
    catch (e) { errMsg(e); }
  };
  const addChannel = async () => {
    if (!f.name.trim() || !f.url.trim()) { toast('চ্যানেলের নাম ও লিংক লিখুন'); return; }
    try {
      await api('/channels', 'POST', { name: f.name.trim(), type: f.type, url: f.url.trim(), kind: f.kind });
      toast('চ্যানেল যোগ হয়েছে ✅'); setF({ name: '', type: tab, url: '', kind: 'embed' });
      if (f.type === tab) load(); else setTab(f.type);
    } catch (e) { errMsg(e); }
  };
  const removeChannel = async (c: any) => {
    if (!confirm('“' + c.name + '” চ্যানেল মুছে ফেলবেন?')) return;
    try { await api('/channels/' + c.id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); if (playing?.id === c.id) setPlaying(null); load(); }
    catch (e) { errMsg(e); }
  };

  return <div>
    <div className="card"><h2>📺 লাইভ টিভি ও রেডিও</h2>
      <p className="muted">অফিসিয়াল লাইভ চ্যানেল এখানেই দেখুন/শুনুন। কোনো চ্যানেল এখানে না চললে
        “বাইরের সাইটে খুলুন” চাপুন — সেটা চ্যানেলের নিজের সাইটে খুলবে।</p>
      <div className="tabs" role="tablist" aria-label="টিভি নাকি রেডিও">
        <button className={tab === 'tv' ? 'active' : ''} onClick={() => { setTab('tv'); setPlaying(null); }}>📺 লাইভ টিভি</button>
        <button className={tab === 'radio' ? 'active' : ''} onClick={() => { setTab('radio'); setPlaying(null); }}>📻 লাইভ রেডিও</button>
      </div>
      {data?.note && <p className="muted">{data.note}</p>}
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={favOnly}
        onChange={(e) => setFavOnly(e.target.checked)} /> ⭐ শুধু আমার পছন্দের চ্যানেল</label>
    </div>
    {playing && <div className="card">
      <div className="row"><b style={{ flex: 1, minWidth: 0 }}>{tab === 'tv' ? '📺' : '📻'} {playing.name}</b>
        <button className="btn small grey" onClick={() => setPlaying(null)}>✖ বন্ধ করুন</button></div>
      {playing.kind === 'embed' && <>
        <iframe className="chanframe" src={playing.url} title={playing.name} allowFullScreen
          allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
        <p className="muted">পর্দা ফাঁকা দেখালে চ্যানেলটি এখানে বসাতে দিচ্ছে না — নিচের বোতামে তাদের সাইটে দেখুন।</p>
      </>}
      {playing.kind === 'stream' && (tab === 'tv'
        ? <video className="post-media" src={playing.url} controls autoPlay playsInline />
        : <audio controls autoPlay src={playing.url} style={{ width: '100%' }} />)}
      {playing.kind === 'stream' && <p className="muted">না চললে নিচের বোতামে চ্যানেলের সাইটে শুনুন/দেখুন।</p>}
      <a className="btn small grey" href={playing.url} target="_blank" rel="noreferrer">↗ বাইরের সাইটে খুলুন (external)</a>
    </div>}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && channels.length === 0 && <Empty text={favOnly
      ? 'পছন্দে এখনো কোনো চ্যানেল রাখেননি — ⭐ চাপলেই এখানে আসবে।'
      : tab === 'tv' ? 'এখনো কোনো টিভি চ্যানেল যোগ হয়নি।' : 'এখনো কোনো রেডিও চ্যানেল যোগ হয়নি।'} />}
    {channels.map((c: any) => <div key={c.id} className="card">
      <div className="row">
        <span style={{ fontSize: 26 }}>{tab === 'tv' ? '📺' : '📻'}</span>
        <div style={{ flex: 1, minWidth: 0 }}><b>{c.name}</b>
          <div className="muted">{c.kind === 'embed' ? 'এখানেই চলবে (embed)' : c.kind === 'stream' ? 'সরাসরি স্ট্রিম' : 'বাইরের সাইটে খুলবে'}</div></div>
        <button className="btn small grey" aria-label="পছন্দ" onClick={() => fav(c)}>{c.fav ? '⭐' : '☆'}</button>
        {c.kind === 'link'
          ? <a className="btn small" href={c.url} target="_blank" rel="noreferrer">↗ খুলুন</a>
          : <button className="btn small" onClick={() => setPlaying(c)}>▶ চালান</button>}
        {staff && <button className="btn small grey" onClick={() => removeChannel(c)}>🗑</button>}
      </div>
    </div>)}
    {staff && <div className="card"><h3>🛠 চ্যানেল যোগ করুন (অ্যাডমিন)</h3>
      <input placeholder="চ্যানেলের নাম *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input placeholder="লিংক (https://…) *" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
      <div className="grid2">
        <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option value="tv">📺 টিভি</option><option value="radio">📻 রেডিও</option>
        </select>
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
          <option value="embed">Embed (এখানে বসবে)</option>
          <option value="stream">Stream (সরাসরি)</option>
          <option value="link">Link (বাইরে খুলবে)</option>
        </select>
      </div>
      <button className="btn" onClick={addChannel}>➕ চ্যানেল যোগ করুন</button>
    </div>}
  </div>;
}

/* ---------------- Bookhouse (📚 জাগো সীমান্ত বইঘর) ---------------- */
export function BookhouseView({ me, go, sub }: any) {
  // In-tool content is a real nav level (sub): menu -> বইঘর -> book ->
  // chapter, phone back steps chapter -> book -> বইঘর -> menu.
  const seg = String(sub || '').split('/').filter(Boolean);
  const openId = seg[0] === 'book' && seg[1] ? seg[1] : null;
  const chapterIdx = openId && seg[2] === 'chapter' && seg[3] !== undefined
    ? Number(seg[3]) : null;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [nonce, setNonce] = useState(0);
  const { data, err, load } = useLoad(
    '/books?q=' + encodeURIComponent(q) + '&cat=' + encodeURIComponent(cat), [cat, nonce]);
  const [progress, setProgress] = useState<Record<string, any>>({});
  const books: any[] = data?.books || [];
  const cats: any[] = data?.cats || [];

  useEffect(() => {
    if (!me) return;
    api('/books/progress/mine').then((r) => {
      const map: Record<string, any> = {};
      (r.progress || []).forEach((p: any) => { map[p.book_id] = p.chapter_idx; });
      setProgress(map);
    }).catch(() => {});
  }, [me]);

  if (openId != null) return <BookReader bookId={openId} me={me} go={go}
    chapterIdx={chapterIdx}
    onOpenChapter={(i: number) => go('bookhouse', undefined, 'book/' + openId + '/chapter/' + i)}
    startChapter={progress[openId]} onBack={() => window.history.back()} />;

  return <div>
    <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 40 }}>📚</div>
      <h2>জাগো সীমান্ত বইঘর</h2>
      <p className="muted">আপনার প্রয়োজনীয় বই পড়ুন, শুনুন, ডাউনলোড করুন।
        {(data?.total_all ?? data?.total) != null ? ' মোট ' + bnNum(data.total_all ?? data.total) + 'টি বই।' : ''}</p>
      <div className="uploadbar">
        <input placeholder="বই খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && setNonce((n) => n + 1)} aria-label="বই খুঁজুন" />
        <button className="btn small" onClick={() => setNonce((n) => n + 1)}>খুঁজুন</button>
      </div>
      {cats.length > 0 && <div className="chips" style={{ justifyContent: 'center' }}>
        <button className={'chip' + (!cat ? ' active' : '')} onClick={() => setCat('')}>সব বই</button>
        {cats.map((c: any) => {
          const name = typeof c === 'string' ? c : c.name || c.cat;
          const count = typeof c === 'object' ? c.count : undefined;
          return <button key={name} className={'chip' + (cat === name ? ' active' : '')} onClick={() => setCat(name)}>
            {name}{count != null ? ' (' + bnNum(count) + ')' : ''}</button>;
        })}
      </div>}
    </div>
    {!data && !err && <Empty text="বই লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && books.length === 0 && <Empty text={q || cat ? 'এই খোঁজে কোনো বই পাওয়া যায়নি।' : 'এখনো কোনো বই যোগ হয়নি।'} />}
    <div className="bookgrid">
      {books.map((b: any) => <button key={b.id} className="bookcard" onClick={() => go('bookhouse', undefined, 'book/' + b.id)}>
        <span className="bookicon">{b.icon || '📖'}</span>
        <b>{b.title}</b>
        <span className="muted">{b.cat}{b.chapter_count != null ? ' · ' + bnNum(b.chapter_count) + 'টি অধ্যায়' : ''}</span>
        {b.desc && <span className="muted bookdesc">{b.desc}</span>}
        {progress[b.id] != null && <span className="pill">🔖 অধ্যায় {bnNum(Number(progress[b.id]) + 1)} পর্যন্ত পড়েছেন</span>}
      </button>)}
    </div>
  </div>;
}

function BookReader({ bookId, me, go, startChapter, onBack, chapterIdx, onOpenChapter }: any) {
  const { data, err, load } = useLoad('/books/' + bookId, [bookId]);
  const idx: number | null = chapterIdx ?? null;
  const [chapter, setChapter] = useState<any>(null);
  const [chapErr, setChapErr] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const book = data?.book;
  const chapters: any[] = data?.chapters || [];

  const openChapter = async (i: number) => {
    if (i !== idx) { onOpenChapter?.(i); return; }
    setChapter(null); setChapErr('');
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    setSpeaking(false);
    try {
      const r = await api('/books/' + bookId + '/chapters/' + i);
      setChapter(r);
      if (me) api('/books/' + bookId + '/progress', 'POST', { chapter_idx: i }).catch(() => {});
    } catch (e: any) { setChapErr(e?.message || 'অধ্যায় লোড করা যায়নি'); }
    window.scrollTo(0, 0);
  };
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } }, []);
  useEffect(() => { if (idx !== null) openChapter(idx); /* eslint-disable-next-line */ }, [idx, bookId]);

  const listen = () => {
    if (!('speechSynthesis' in window)) { toast('এই ব্রাউজারে শোনার সুবিধা নেই'); return; }
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    if (!chapter?.text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance((chapter.title || '') + '। ' + chapter.text);
    u.lang = 'bn-BD';
    u.onend = () => setSpeaking(false); u.onerror = () => setSpeaking(false);
    setSpeaking(true); window.speechSynthesis.speak(u);
  };
  const download = () => {
    if (!chapter) return;
    const text = (book?.title || 'বই') + '\n' + (chapter.title || '') + '\n\n' + (chapter.text || '') + '\n\n— জাগো সীমান্ত বইঘর\n';
    downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }),
      'jago-simanto-book-' + bookId + '-chapter-' + ((idx ?? 0) + 1) + '.txt');
    toast('ডাউনলোড শুরু হয়েছে ⬇');
  };
  const total = chapter?.total ?? chapters.length;

  return <div>
    <div className="card">
      <button className="btn small grey" onClick={() => { try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } onBack(); }}>
        ⬅ সব বইয়ে ফিরুন</button>
      {!data && !err && <p className="muted">বই লোড হচ্ছে…</p>}
      {err && <p className="muted">বই এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {book && <>
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <div style={{ fontSize: 44 }}>{book.icon || '📖'}</div>
          <h2>{book.title}</h2>
          <p className="muted">{book.cat}{chapters.length ? ' · ' + bnNum(chapters.length) + 'টি অধ্যায়' : ''}</p>
          {book.desc && <p>{book.desc}</p>}
          {startChapter != null && idx === null &&
            <button className="btn green" onClick={() => openChapter(Number(startChapter))}>
              🔖 যেখানে ছেড়েছিলেন সেখান থেকে পড়ুন (অধ্যায় {bnNum(Number(startChapter) + 1)})</button>}
        </div>
        {idx === null && <>
          <h3>📑 অধ্যায়ের তালিকা</h3>
          {chapters.length === 0 && <p className="muted">এই বইয়ে এখনো কোনো অধ্যায় নেই।</p>}
          {chapters.map((c: any, i: number) => {
            const ci = c.idx ?? i;
            return <button key={ci} className="btn grey chapterbtn" onClick={() => openChapter(ci)}>
              {bnNum(ci + 1)}. {c.title || 'অধ্যায় ' + bnNum(ci + 1)}</button>;
          })}
        </>}
      </>}
    </div>
    {idx !== null && <div className="card">
      <button className="btn small grey" onClick={() => window.history.back()}>📑 অধ্যায়ের তালিকা</button>
      {!chapter && !chapErr && <p className="muted">অধ্যায় লোড হচ্ছে…</p>}
      {chapErr && <p className="muted">অধ্যায় এখন লোড করা যাচ্ছে না ({chapErr})।{' '}
        <button className="btn small" onClick={() => openChapter(idx)}>আবার চেষ্টা করুন</button></p>}
      {chapter && <>
        <h2 style={{ marginTop: 10 }}>{chapter.title || 'অধ্যায় ' + bnNum(idx + 1)}</h2>
        <p className="muted">অধ্যায় {bnNum(idx + 1)}{total ? ' / ' + bnNum(total) : ''} · {book?.title || ''}</p>
        <div className="row">
          <button className="btn small green" onClick={listen}>{speaking ? '⏹ থামান' : '🔊 শুনুন'}</button>
          <button className="btn small grey" onClick={download}>⬇ ডাউনলোড (.txt)</button>
          {me
            ? <span className="pill">🔖 পড়ার জায়গা সেভ হয়েছে</span>
            : <button className="btn small grey" onClick={() => go('auth')}>🔖 জায়গা সেভ করতে লগইন করুন</button>}
        </div>
        <div className="booktext">{chapter.text}</div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
          <button className="btn grey" disabled={idx <= 0} onClick={() => openChapter(idx - 1)}>⬅ আগের অধ্যায়</button>
          <button className="btn" disabled={total ? idx + 1 >= total : false}
            onClick={() => openChapter(idx + 1)}>পরের অধ্যায় ➡</button>
        </div>
        {total && idx + 1 >= total ? <p className="muted" style={{ textAlign: 'center' }}>🌸 বইটি শেষ — আল্লাহ হাফেজ।</p> : null}
      </>}
    </div>}
  </div>;
}

/* ---------------- E-paper (ই-পেপার) ---------------- */
export function EpaperView({ me, go }: any) {
  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local
  const [date, setDate] = useState(today);
  const { data, err, load } = useLoad('/epaper?date=' + encodeURIComponent(date), [date]);
  const archive = useLoad('/epaper/archive');
  const posts: any[] = data?.posts || [];
  const cats: any[] = data?.categories || [];
  const lead = posts[0];
  const rest = posts.slice(1);
  const byCat = (name: string) => rest.filter((p: any) => (p.category || 'অন্যান্য') === name);
  const catNames: string[] = cats.length
    ? cats.map((c: any) => (typeof c === 'string' ? c : c.name || c.cat)).filter(Boolean)
    : [...new Set(rest.map((p: any) => p.category || 'অন্যান্য'))];
  const dates: string[] = (archive.data?.dates || []).map((d: any) => (typeof d === 'string' ? d : d.date)).filter(Boolean);

  const story = (p: any, big = false) => (
    <article key={p.id} className={'epaper-story' + (big ? ' lead' : '')}>
      {p.category && <span className="pill">{p.category}{p.place ? ' · 📍' + p.place : ''}</span>}
      <h3 style={big ? { fontSize: 30, lineHeight: 1.25 } : undefined}>{p.headline || p.title || 'শিরোনাম নেই'}</h3>
      {p.media_url && p.media_kind !== 'video' &&
        <img loading="lazy" src={p.media_url} alt="" style={{ width: '100%', borderRadius: 8, maxHeight: big ? 380 : 220, objectFit: 'cover' }} />}
      {(p.body || p.description) && <p className="epaper-body">{big ? (p.body || p.description) : String(p.body || p.description).slice(0, 320)}</p>}
      <div className="muted">{nameOf(p.author) || p.author_name || 'জাগো সীমান্ত'} · {dt(p.created_at)}</div>
      <button className="btn small grey noprint" style={{ marginTop: 6 }} onClick={() => go('news')}>📰 খবরে পড়ুন</button>
    </article>);

  return <div>
    <div className="card noprint"><h2>🗞 ই-পেপার</h2>
      <p className="muted">প্রতিদিনের খবর পত্রিকার প্রথম পাতার মতো সাজানো। তারিখ বেছে পুরনো দিনের পত্রিকাও পড়ুন।</p>
      <div className="row">
        <input type="date" value={date} max={today} style={{ flex: 1, minWidth: 150 }}
          onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="তারিখ" />
        <button className="btn small grey" onClick={() => setDate(today)}>আজ</button>
        <button className="btn small" onClick={() => window.print()}>🖨 ছাপান / PDF</button>
      </div>
      {dates.length > 0 && <div className="chips">
        {dates.slice(0, 14).map((d) => (
          <button key={d} className={'chip' + (d === date ? ' active' : '')} onClick={() => setDate(d)}>{dOnly(d)}</button>))}
      </div>}
    </div>
    {!data && !err && <Empty text="পত্রিকা লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && posts.length === 0 && <Empty text={'এই তারিখে (' + dOnly(date) + ') কোনো খবর প্রকাশ হয়নি — ফাঁকা পত্রিকা দেখানো হয় না। অন্য তারিখ বেছে নিন।'} />}
    {data && posts.length > 0 && <div className="card epaper">
      <div className="epaper-masthead">
        <img src="/logo.jpg?v=js2" alt="" />
        <div>
          <div className="epaper-name">জাগো <span style={{ color: 'var(--accent)' }}>সীমান্ত</span></div>
          <div className="muted">সত্যের সন্ধানে, মানুষের পাশে। · {dOnly(data.date || date)} · মোট {bnNum(posts.length)}টি খবর</div>
        </div>
      </div>
      {lead && story(lead, true)}
      {catNames.map((name) => {
        const list = byCat(name);
        if (!list.length) return null;
        return <section key={name} className="epaper-section">
          <h2 className="epaper-cat">{name}</h2>
          <div className="epaper-cols">{list.map((p: any) => story(p))}</div>
        </section>;
      })}
      <p className="muted" style={{ textAlign: 'center', marginTop: 16 }}>
        জাগো সীমান্ত ই-পেপার · {dOnly(data.date || date)}</p>
    </div>}
  </div>;
}

/* ---------------- Anonymous tips (গোপন খবর পাঠান) ---------------- */
const TIP_STATUS: Record<string, string> = {
  new: '🆕 নতুন — দেখা হয়নি', seen: '👀 দেখা হয়েছে', checking: '🔎 যাচাই চলছে',
  published: '✅ প্রকাশ হয়েছে', rejected: '❌ প্রকাশ করা হয়নি', closed: '✔ শেষ',
};
export function TipsView({ me, go }: any) {
  const [f, setF] = useState({ title: '', details: '', contact: '' });
  const [code, setCode] = useState('');
  const [checkCode, setCheckCode] = useState('');
  const [status, setStatus] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const staff = isStaff(me);
  const inbox = useLoad(staff ? '/admin/tips' : null, [staff]);

  const submit = async () => {
    if (!f.title.trim() || !f.details.trim()) { toast('শিরোনাম ও বিস্তারিত লিখুন'); return; }
    setBusy(true);
    try {
      const r = await api('/tips', 'POST', {
        title: f.title.trim(), details: f.details.trim(),
        ...(f.contact.trim() ? { contact: f.contact.trim() } : {}),
      });
      setCode(r.code || ''); setF({ title: '', details: '', contact: '' });
      toast('গোপন খবর পাঠানো হয়েছে ✅');
      if (staff) inbox.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const check = async () => {
    const c = checkCode.trim();
    if (!c) { toast('আপনার কোডটি লিখুন'); return; }
    setStatus(null);
    try { setStatus(await api('/tips/status/' + encodeURIComponent(c))); }
    catch (e) { errMsg(e); }
  };
  const setTipStatus = async (id: number, s: string) => {
    const note = prompt('নোট লিখুন (ঐচ্ছিক)') || '';
    try {
      await api('/admin/tips/' + id, 'POST', { status: s, note });
      toast('অবস্থা বদল হয়েছে ✅'); inbox.load();
    } catch (e) { errMsg(e); }
  };
  const tips: any[] = inbox.data?.tips || [];

  return <div>
    <div className="card"><h2>🕵️ গোপন খবর পাঠান</h2>
      <p className="muted">🔒 <b>নাম/অ্যাকাউন্ট লাগবে না।</b> আপনার পরিচয় জানতে চাওয়া হবে না।
        খবর পাঠালে একটা গোপন কোড পাবেন — সেই কোড দিয়ে পরে দেখতে পারবেন খবরটার কী হলো।
        যোগাযোগের তথ্য দেওয়া সম্পূর্ণ ঐচ্ছিক; দিলে শুধু যাচাইয়ের জন্য ব্যবহার হবে, প্রকাশ হবে না।</p>
      {code ? <div style={{ textAlign: 'center', padding: 10 }}>
        <div style={{ fontSize: 40 }}>✅</div>
        <p>খবর পাঠানো হয়েছে। আপনার গোপন কোড:</p>
        <div className="tipcode">{code}</div>
        <p className="muted">কোডটা লিখে/স্ক্রিনশট নিয়ে রাখুন — হারালে আর খুঁজে পাওয়া যাবে না।</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn small grey" onClick={async () => {
            try { await navigator.clipboard.writeText(code); toast('কোড কপি হয়েছে ✅'); }
            catch { toast('কপি করা যায়নি — কোডটা নিজে লিখে রাখুন'); }
          }}>📋 কোড কপি করুন</button>
          <button className="btn small" onClick={() => setCode('')}>আরেকটা খবর পাঠান</button>
        </div>
      </div> : <>
        <input placeholder="খবরের শিরোনাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <textarea placeholder="বিস্তারিত লিখুন — কোথায়, কখন, কী হয়েছে *" style={{ minHeight: 120 }}
          value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} />
        <input placeholder="যোগাযোগ (ঐচ্ছিক — না দিলেও চলবে)" value={f.contact}
          onChange={(e) => setF({ ...f, contact: e.target.value })} />
        <button className="btn" disabled={busy} onClick={submit}>{busy ? 'পাঠানো হচ্ছে…' : '🕵️ গোপনে পাঠান'}</button>
      </>}
    </div>
    <div className="card"><h3>🔎 আমার খবরের অবস্থা দেখুন</h3>
      <div className="row">
        <input placeholder="আপনার গোপন কোড লিখুন" value={checkCode} style={{ flex: 1 }}
          onChange={(e) => setCheckCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && check()} />
        <button className="btn small" onClick={check}>দেখুন</button>
      </div>
      {status && <div style={{ marginTop: 8 }}>
        <span className="pill">{TIP_STATUS[status.status] || status.status || 'অবস্থা জানা যায়নি'}</span>
        {status.title && <div style={{ marginTop: 6 }}><b>{status.title}</b></div>}
        {status.note && <p className="muted">সম্পাদকের নোট: {status.note}</p>}
        {status.created_at && <p className="muted">পাঠানো: {dt(status.created_at)}</p>}
      </div>}
    </div>
    {staff && <div className="card"><h3>🛠 গোপন খবরের ইনবক্স (অ্যাডমিন)</h3>
      {!inbox.data && !inbox.err && <p className="muted">লোড হচ্ছে…</p>}
      {inbox.err && <p className="muted">ইনবক্স এখন লোড করা যাচ্ছে না ({inbox.err})।{' '}
        <button className="btn small" onClick={inbox.load}>আবার চেষ্টা করুন</button></p>}
      {inbox.data && tips.length === 0 && <p className="muted">এখনো কোনো গোপন খবর আসেনি।</p>}
      {tips.map((t: any) => <div key={t.id} style={{ borderBottom: '1px solid var(--border)', padding: '10px 0' }}>
        <b>{t.title}</b> <span className="pill">{TIP_STATUS[t.status] || t.status}</span>
        <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{t.details}</p>
        <div className="muted">{dt(t.created_at)}{t.contact ? ' · যোগাযোগ: ' + t.contact : ' · যোগাযোগ দেওয়া হয়নি'}
          {t.note ? ' · নোট: ' + t.note : ''}</div>
        <div className="row" style={{ marginTop: 6 }}>
          {Object.keys(TIP_STATUS).filter((s) => s !== t.status).map((s) => (
            <button key={s} className="btn small grey" onClick={() => setTipStatus(t.id, s)}>{TIP_STATUS[s]}</button>))}
        </div>
      </div>)}
    </div>}
  </div>;
}

/* ---------------- Reporter desk (সাংবাদিক) ---------------- */
const NEWS_CATS = ['সীমান্ত', 'জাতীয়', 'আন্তর্জাতিক', 'রাজনীতি', 'অর্থনীতি', 'খেলা', 'বিনোদন', 'শিক্ষা', 'স্বাস্থ্য', 'ধর্ম', 'অপরাধ', 'অন্যান্য'];
const SUB_STATUS: Record<string, string> = {
  pending: '⏳ অনুমোদনের অপেক্ষায়', approved: '✅ প্রকাশ হয়েছে', rejected: '❌ বাতিল হয়েছে',
};
export function ReporterView({ me, go }: any) {
  const staff = isStaff(me);
  const mine = useLoad(me ? '/reporter/me' : null, [me?.id]);
  const subs = useLoad(me ? '/reporter/submissions' : null, [me?.id]);
  const apps = useLoad(staff ? '/admin/reporter-applications' : null, [staff]);
  const queue = useLoad(staff ? '/admin/news-queue' : null, [staff]);
  const [apply, setApply] = useState({ area: '', experience: '' });
  const [news, setNews] = useState<any>({ headline: '', category: '', place: '', details: '', image_url: '' });
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<any>(null);

  if (!me) return <div className="card"><h2>🧑‍💼 সাংবাদিক ডেস্ক</h2>
    <p className="muted">জাগো সীমান্তের সাংবাদিক হতে আবেদন করুন, নিজের এলাকার খবর পাঠান, প্রেস কার্ড নিন।</p>
    <button className="btn" onClick={() => go('auth')}>লগইন করুন</button></div>;

  const application = mine.data?.application;
  const isReporter = !!mine.data?.is_reporter;
  const stats = mine.data?.stats || {};
  const submissions: any[] = subs.data?.submissions || [];
  const applications: any[] = apps.data?.applications || [];
  const queued: any[] = queue.data?.submissions || queue.data?.queue || [];

  const doApply = async () => {
    if (!apply.area.trim()) { toast('আপনার এলাকা লিখুন'); return; }
    setBusy(true);
    try {
      await api('/reporter/apply', 'POST', { area: apply.area.trim(), experience: apply.experience.trim() });
      toast('আবেদন পাঠানো হয়েছে ✅'); mine.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const pickImage = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { const r = await uploadFile(file); setNews((p: any) => ({ ...p, image_url: r.url })); toast('ছবি আপলোড হয়েছে ✅'); }
    catch (e) { errMsg(e); }
    setBusy(false);
  };
  const submitNews = async () => {
    if (!news.headline.trim() || !news.details.trim()) { toast('শিরোনাম ও বিস্তারিত লিখুন'); return; }
    setBusy(true);
    try {
      await api('/reporter/submit', 'POST', {
        headline: news.headline.trim(), category: news.category, place: news.place.trim(),
        details: news.details.trim(), image_url: news.image_url || '',
      });
      toast('খবর পাঠানো হয়েছে — সম্পাদক দেখে প্রকাশ করবেন ✅');
      setNews({ headline: '', category: '', place: '', details: '', image_url: '' });
      subs.load(); mine.load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const loadCard = async () => {
    try { setCard(await api('/reporter/press-card')); }
    catch (e) { errMsg(e); }
  };
  const decideApp = async (id: number, action: string) => {
    try { await api('/admin/reporter-applications/' + id, 'POST', { action }); toast('হয়ে গেছে ✅'); apps.load(); }
    catch (e) { errMsg(e); }
  };
  const decideNews = async (id: number, action: string) => {
    const note = action === 'reject' ? (prompt('বাতিলের কারণ (ঐচ্ছিক)') || '') : '';
    try { await api('/admin/news-queue/' + id, 'POST', { action, note }); toast('হয়ে গেছে ✅'); queue.load(); }
    catch (e) { errMsg(e); }
  };
  const subRow = (s: any, admin = false) => (
    <div key={s.id} style={{ borderBottom: '1px solid var(--border)', padding: '10px 0' }}>
      <b>{s.headline}</b>{' '}
      <span className="pill">{SUB_STATUS[s.status] || s.status || ''}</span>
      <div className="muted">{s.category || ''}{s.place ? ' · 📍' + s.place : ''}
        {admin && (nameOf(s.reporter) || s.reporter_name) ? ' · ' + (nameOf(s.reporter) || s.reporter_name) : ''}
        {' · '}{dt(s.created_at)}</div>
      {s.image_url && <img loading="lazy" src={s.image_url} alt="" style={{ width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 8, marginTop: 6 }} />}
      <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{admin ? s.details : String(s.details || '').slice(0, 240)}</p>
      {s.note && <p className="muted">সম্পাদকের নোট: {s.note}</p>}
      {admin && s.status === 'pending' && <div className="row">
        <button className="btn small green" onClick={() => decideNews(s.id, 'approve')}>✅ প্রকাশ করুন</button>
        <button className="btn small grey" onClick={() => decideNews(s.id, 'reject')}>❌ বাতিল করুন</button>
      </div>}
    </div>);

  return <div>
    <div className="card"><h2>🧑‍💼 সাংবাদিক ডেস্ক</h2>
      {!mine.data && !mine.err && <p className="muted">লোড হচ্ছে…</p>}
      {mine.err && <p className="muted">তথ্য এখন লোড করা যাচ্ছে না ({mine.err})।{' '}
        <button className="btn small" onClick={mine.load}>আবার চেষ্টা করুন</button></p>}
      {mine.data && isReporter && <>
        <p>✅ আপনি জাগো সীমান্তের সাংবাদিক{application?.area ? ' — এলাকা: ' + application.area : ''}।</p>
        <div className="statgrid">
          <div className="card" style={{ margin: 0, textAlign: 'center' }}><b style={{ fontSize: 22 }}>{bnNum(stats.submitted ?? submissions.length)}</b><div className="muted">পাঠানো খবর</div></div>
          <div className="card" style={{ margin: 0, textAlign: 'center' }}><b style={{ fontSize: 22 }}>{bnNum(stats.approved ?? submissions.filter((s: any) => s.status === 'approved').length)}</b><div className="muted">প্রকাশিত খবর</div></div>
          <div className="card" style={{ margin: 0, textAlign: 'center' }}><b style={{ fontSize: 22 }}>{bnNum(stats.pending ?? submissions.filter((s: any) => s.status === 'pending').length)}</b><div className="muted">অপেক্ষায়</div></div>
          <div className="card" style={{ margin: 0, textAlign: 'center' }}><b style={{ fontSize: 22 }}>{bnNum(stats.rejected ?? submissions.filter((s: any) => s.status === 'rejected').length)}</b><div className="muted">বাতিল</div></div>
        </div>
      </>}
      {mine.data && !isReporter && application && (
        <p>{application.status === 'rejected'
          ? '❌ আপনার আগের আবেদন অনুমোদন হয়নি। চাইলে আবার আবেদন করতে পারেন।'
          : '⏳ আপনার আবেদন অনুমোদনের অপেক্ষায় আছে' + (application.area ? ' (এলাকা: ' + application.area + ')' : '') + '।'}</p>)}
      {mine.data && !isReporter && (!application || application.status === 'rejected') && <>
        <h3>✍️ সাংবাদিক হতে আবেদন করুন</h3>
        <input placeholder="আপনার এলাকা (যেমন: উখিয়া, কক্সবাজার) *" value={apply.area}
          onChange={(e) => setApply({ ...apply, area: e.target.value })} />
        <textarea placeholder="অভিজ্ঞতা লিখুন (আগে কোথাও খবর পাঠিয়েছেন কি?)" value={apply.experience}
          onChange={(e) => setApply({ ...apply, experience: e.target.value })} />
        <button className="btn" disabled={busy} onClick={doApply}>{busy ? 'অপেক্ষা করুন…' : 'আবেদন পাঠান'}</button>
      </>}
    </div>

    {isReporter && <div className="card"><h3>📰 খবর পাঠান</h3>
      <p className="muted">খবর সরাসরি প্রকাশ হবে না — সম্পাদক যাচাই করে প্রকাশ করবেন।</p>
      <input placeholder="শিরোনাম *" value={news.headline} onChange={(e) => setNews({ ...news, headline: e.target.value })} />
      <div className="grid2">
        <select value={news.category} onChange={(e) => setNews({ ...news, category: e.target.value })}>
          <option value="">ক্যাটাগরি বেছে নিন</option>
          {NEWS_CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input placeholder="জায়গা" value={news.place} onChange={(e) => setNews({ ...news, place: e.target.value })} />
      </div>
      <textarea placeholder="বিস্তারিত খবর লিখুন *" style={{ minHeight: 120 }} value={news.details}
        onChange={(e) => setNews({ ...news, details: e.target.value })} />
      <div className="row">
        <label className="btn grey" style={{ display: 'inline-block' }}>🖼 খবরের ছবি দিন
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pickImage(e.target.files?.[0])} /></label>
        {news.image_url && <span className="pill">✅ ছবি তৈরি</span>}
      </div>
      {news.image_url && <img loading="lazy" src={news.image_url} alt="" className="post-media" style={{ marginTop: 8 }} />}
      <button className="btn" disabled={busy} style={{ marginTop: 8 }} onClick={submitNews}>
        {busy ? 'অপেক্ষা করুন…' : 'সম্পাদকের কাছে পাঠান'}</button>
    </div>}

    {isReporter && <div className="card"><h3>🪪 আমার প্রেস কার্ড</h3>
      {!card && <button className="btn small" onClick={loadCard}>প্রেস কার্ড দেখুন</button>}
      {card && <div className="presscard">
        <div className="row"><img src="/logo.jpg?v=js2" alt="" style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover' }} />
          <div><b style={{ fontSize: 19 }}>জাগো সীমান্ত</b>
            <div className="muted">সত্যের সন্ধানে, মানুষের পাশে।</div></div>
          <span className="pill" style={{ marginLeft: 'auto' }}>PRESS</span></div>
        <div className="row" style={{ marginTop: 12, alignItems: 'flex-start' }}>
          <Avatar user={me} size={72} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ fontSize: 20 }}>{card.name || me.name}</b>
            <div>🧑‍💼 {card.role || 'সাংবাদিক'}</div>
            {(card.area || application?.area) && <div>📍 {card.area || application.area}</div>}
            {card.id != null && <div className="muted">কার্ড নং: {card.id}</div>}
            {(card.since || card.issued_at) && <div className="muted">প্রতিনিধি হয়েছেন: {dOnly(card.since || card.issued_at)}</div>}
            {card.valid_until && <div className="muted">মেয়াদ: {dOnly(card.valid_until)}</div>}
          </div>
          <QrCard size={104} text={card.qr_text || card.verify_url || card.profile_url ||
            ('JAGO SIMANTA PRESS | ' + (card.name || me.name) + ' | ' + (card.area || application?.area || '') + ' | ID ' + (card.id ?? me.id))}
            caption="যাচাইয়ের QR" />
        </div>
      </div>}
    </div>}

    {(isReporter || submissions.length > 0) && <div className="card"><h3>📋 আমার পাঠানো খবর</h3>
      {!subs.data && !subs.err && <p className="muted">লোড হচ্ছে…</p>}
      {subs.err && <p className="muted">তালিকা এখন লোড করা যাচ্ছে না ({subs.err})।</p>}
      {subs.data && submissions.length === 0 && <p className="muted">এখনো কোনো খবর পাঠাননি।</p>}
      {submissions.map((s: any) => subRow(s))}
    </div>}

    {staff && <div className="card"><h3>🛠 সাংবাদিক আবেদন (অ্যাডমিন)</h3>
      {!apps.data && !apps.err && <p className="muted">লোড হচ্ছে…</p>}
      {apps.err && <p className="muted">আবেদন এখন লোড করা যাচ্ছে না ({apps.err})।</p>}
      {apps.data && applications.length === 0 && <p className="muted">এখনো কোনো আবেদন আসেনি।</p>}
      {applications.map((a: any) => <div key={a.id} style={{ borderBottom: '1px solid var(--border)', padding: '10px 0' }}>
        <b>{nameOf(a.user) || a.name || a.user_name || 'ব্যবহারকারী'}</b>{' '}
        <span className="pill">{a.status === 'approved' ? '✅ অনুমোদিত' : a.status === 'rejected' ? '❌ বাতিল' : '⏳ অপেক্ষায়'}</span>
        <div className="muted">📍 {a.area || ''} · {dt(a.created_at)}</div>
        {a.experience && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{a.experience}</p>}
        {a.status === 'pending' && <div className="row">
          <button className="btn small green" onClick={() => decideApp(a.id, 'approve')}>✅ সাংবাদিক করুন</button>
          <button className="btn small grey" onClick={() => decideApp(a.id, 'reject')}>❌ বাতিল করুন</button>
        </div>}
      </div>)}
    </div>}
    {staff && <div className="card"><h3>🛠 খবর যাচাইয়ের সারি (অ্যাডমিন)</h3>
      {!queue.data && !queue.err && <p className="muted">লোড হচ্ছে…</p>}
      {queue.err && <p className="muted">সারি এখন লোড করা যাচ্ছে না ({queue.err})।</p>}
      {queue.data && queued.length === 0 && <p className="muted">যাচাইয়ের অপেক্ষায় কোনো খবর নেই।</p>}
      {queued.map((s: any) => subRow(s, true))}
    </div>}
  </div>;
}

/* ---------------- Editor lite: photo + video + QR maker ---------------- */
export function EditorView({ me, go }: any) {
  const [tab, setTab] = useState<'photo' | 'video' | 'qr'>('photo');
  return <div>
    <div className="card"><h2>🎨 এডিটর</h2>
      <div className="tabs" role="tablist" aria-label="এডিটর">
        <button className={tab === 'photo' ? 'active' : ''} onClick={() => setTab('photo')}>🖼 ছবি এডিটর</button>
        <button className={tab === 'video' ? 'active' : ''} onClick={() => setTab('video')}>🎬 ভিডিও এডিটর</button>
        <button className={tab === 'qr' ? 'active' : ''} onClick={() => setTab('qr')}>🔳 QR কোড</button>
      </div>
    </div>
    {tab === 'photo' && <PhotoEditor me={me} go={go} />}
    {tab === 'video' && <VideoEditor me={me} go={go} />}
    {tab === 'qr' && <QrMaker me={me} />}
  </div>;
}

function QrMaker({ me }: any) {
  const profileText = me
    ? (me.profile_url || (window.location.origin + '/@' + (me.username || me.id)))
    : 'https://jago-simanto.web.app';
  const [text, setText] = useState(profileText);
  const [shown, setShown] = useState(profileText);
  return <div className="card"><h3>🔳 QR কোড বানান</h3>
    <p className="muted">{me ? 'আপনার প্রোফাইলের QR তৈরি আছে — চাইলে যেকোনো লেখা/লিংকের QR বানান।'
      : 'যেকোনো লেখা বা লিংকের QR কোড বানান।'}</p>
    <div className="row">
      <input placeholder="লেখা বা লিংক লিখুন" value={text} style={{ flex: 1 }}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setShown(text.trim())} />
      <button className="btn small" onClick={() => setShown(text.trim())}>QR বানান</button>
    </div>
    <div style={{ textAlign: 'center', marginTop: 12 }}>
      <QrCard text={shown} size={200} caption={shown} />
    </div>
  </div>;
}

function PhotoEditor({ me, go }: any) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [hasImg, setHasImg] = useState(false);
  const [bright, setBright] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [gray, setGray] = useState(0);
  const [sepia, setSepia] = useState(0);
  const [rotate, setRotate] = useState(0);
  const [square, setSquare] = useState(false);
  const [overlay, setOverlay] = useState('');
  const [sticker, setSticker] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);

  const draw = () => {
    const cv = canvasRef.current; const img = imgRef.current;
    if (!cv || !img) return;
    const maxSide = 1280;
    let w = img.naturalWidth, h = img.naturalHeight;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    w = Math.round(w * scale); h = Math.round(h * scale);
    const turned = rotate % 180 !== 0;
    cv.width = square ? Math.min(turned ? h : w, turned ? w : h) : (turned ? h : w);
    cv.height = square ? cv.width : (turned ? w : h);
    const ctx = cv.getContext('2d'); if (!ctx) return;
    ctx.filter = `brightness(${bright}%) contrast(${contrast}%) grayscale(${gray}%) sepia(${sepia}%)`;
    ctx.save();
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.rotate((rotate * Math.PI) / 180);
    // centre-crop to square when asked: draw the image so it covers the canvas
    const cover = square ? Math.max(cv.width / w, cv.height / h) : 1;
    ctx.drawImage(img, (-w * cover) / 2, (-h * cover) / 2, w * cover, h * cover);
    ctx.restore();
    ctx.filter = 'none';
    if (sticker) {
      ctx.font = Math.round(cv.width * 0.16) + 'px system-ui';
      ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillText(sticker, cv.width - 14, 10);
    }
    if (overlay.trim()) {
      const fs = Math.max(22, Math.round(cv.width * 0.055));
      ctx.font = 'bold ' + fs + 'px system-ui, "Noto Sans Bengali", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      const lines = overlay.trim().split('\n');
      const lh = fs * 1.3;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, cv.height - lh * lines.length - 18, cv.width, lh * lines.length + 18);
      ctx.fillStyle = '#fff';
      lines.forEach((line, i) => ctx.fillText(line, cv.width / 2, cv.height - 12 - lh * (lines.length - 1 - i), cv.width - 24));
    }
  };
  useEffect(() => { if (hasImg) draw(); }, [hasImg, bright, contrast, gray, sepia, rotate, square, overlay, sticker]);

  const pick = (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { imgRef.current = img; setHasImg(true); };
    img.onerror = () => toast('ছবিটা খোলা যায়নি');
    img.src = url;
  };
  const reset = () => { setBright(100); setContrast(100); setGray(0); setSepia(0); setRotate(0); setSquare(false); setOverlay(''); setSticker(''); };
  const toFile = (): Promise<File | null> => new Promise((resolve) => {
    const cv = canvasRef.current;
    if (!cv) return resolve(null);
    cv.toBlob((blob) => resolve(blob ? new File([blob], 'jago-simanto-edited.jpg', { type: 'image/jpeg' }) : null), 'image/jpeg', 0.9);
  });
  const download = async () => {
    const cv = canvasRef.current; if (!cv) return;
    cv.toBlob((blob) => { if (blob) { downloadBlob(blob, 'jago-simanto-edited.jpg'); toast('ছবি ডাউনলোড হয়েছে ⬇'); } }, 'image/jpeg', 0.9);
  };
  const post = async () => {
    if (!me) { go('auth'); toast('পোস্ট করতে লগইন করুন'); return; }
    setBusy(true);
    try {
      const file = await toFile();
      if (!file) throw new Error('ছবি তৈরি করা যায়নি');
      const up = await uploadFile(file);
      await api('/posts', 'POST', { type: 'photo', body: caption, media_url: up.url, media_kind: 'image', audience: 'public' });
      toast('ছবি পোস্ট হয়েছে ✅'); go('photos');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const slider = (label: string, value: number, set: (n: number) => void, min: number, max: number) => (
    <label style={{ display: 'block', margin: '8px 0' }}>{label}: {bnNum(value)}
      <input type="range" min={min} max={max} value={value} style={{ width: '100%' }}
        onChange={(e) => set(Number(e.target.value))} aria-label={label} /></label>);

  return <div className="card"><h3>🖼 ছবি এডিটর</h3>
    <label className="btn grey" style={{ display: 'inline-block' }}>🖼 ছবি বেছে নিন
      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
    {!hasImg && <p className="muted">ছবি বেছে নিলে এখানে এডিট করতে পারবেন — আলো, রঙ, ঘোরানো, বর্গাকার কাটা, লেখা আর স্টিকার।</p>}
    {hasImg && <>
      <canvas ref={canvasRef} className="editorcanvas" />
      {slider('☀️ উজ্জ্বলতা (Brightness)', bright, setBright, 40, 180)}
      {slider('◐ কনট্রাস্ট (Contrast)', contrast, setContrast, 40, 180)}
      {slider('⬛ সাদা-কালো (Grayscale)', gray, setGray, 0, 100)}
      {slider('🟤 সেপিয়া (Sepia)', sepia, setSepia, 0, 100)}
      <div className="row">
        <button className="btn small grey" onClick={() => setRotate((rotate + 90) % 360)}>🔄 ঘোরান (Rotate)</button>
        <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={square}
          onChange={(e) => setSquare(e.target.checked)} /> ⬜ বর্গাকার কাটুন (Square crop)</label>
        <button className="btn small grey" onClick={reset}>↩ সব আগের মতো</button>
      </div>
      <input placeholder="ছবির ওপর লেখা (শিরোনাম)" value={overlay} onChange={(e) => setOverlay(e.target.value)} />
      <div className="row"><span className="muted">স্টিকার:</span>
        {['', '❤️', '⭐', '🔥', '😊', '🎉', '🇧🇩', '🦅'].map((s) => (
          <button key={s || 'none'} className={'chip' + (sticker === s ? ' active' : '')}
            onClick={() => setSticker(s)}>{s || 'নেই'}</button>))}
      </div>
      <textarea placeholder="পোস্টে ছবি সম্পর্কে লিখুন…" value={caption} onChange={(e) => setCaption(e.target.value)} />
      <div className="row">
        <button className="btn green" onClick={download}>⬇ ডাউনলোড করুন</button>
        <button className="btn" disabled={busy} onClick={post}>{busy ? 'অপেক্ষা করুন…' : '📤 ছবি পোস্ট করুন'}</button>
      </div>
    </>}
  </div>;
}

function VideoEditor({ me, go }: any) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState('');
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [overlay, setOverlay] = useState('');
  const [cover, setCover] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<File | null>(null);

  const pick = (file?: File) => {
    if (!file) return;
    fileRef.current = file;
    setSrc(URL.createObjectURL(file)); setCover('');
  };
  const onMeta = () => {
    const v = videoRef.current; if (!v) return;
    const d = Math.floor(v.duration || 0);
    setDuration(d); setStart(0); setEnd(d);
  };
  const previewTrim = () => {
    const v = videoRef.current; if (!v) return;
    v.currentTime = start; v.play().catch(() => {});
    const stop = () => {
      if (v.currentTime >= end) { v.pause(); v.removeEventListener('timeupdate', stop); }
    };
    v.addEventListener('timeupdate', stop);
  };
  const captureCover = () => {
    const v = videoRef.current; if (!v || !v.videoWidth) { toast('আগে ভিডিও চালিয়ে পছন্দের জায়গায় থামান'); return; }
    const cv = document.createElement('canvas');
    cv.width = v.videoWidth; cv.height = v.videoHeight;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    ctx.drawImage(v, 0, 0);
    if (overlay.trim()) {
      const fs = Math.max(24, Math.round(cv.width * 0.06));
      ctx.font = 'bold ' + fs + 'px system-ui, "Noto Sans Bengali", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, cv.height - fs * 1.7, cv.width, fs * 1.7);
      ctx.fillStyle = '#fff'; ctx.fillText(overlay.trim(), cv.width / 2, cv.height - fs * 0.35, cv.width - 24);
    }
    setCover(cv.toDataURL('image/jpeg', 0.9));
    toast('কভার ছবি তৈরি ✅');
  };
  const downloadCover = () => {
    if (!cover) return;
    const a = document.createElement('a');
    a.href = cover; a.download = 'jago-simanto-cover.jpg';
    document.body.appendChild(a); a.click(); a.remove();
  };
  const postVideo = async () => {
    if (!me) { go('auth'); toast('পোস্ট করতে লগইন করুন'); return; }
    if (!fileRef.current) { toast('আগে ভিডিও বেছে নিন'); return; }
    setBusy(true);
    try {
      const up = await uploadFile(fileRef.current);
      const payload: any = {
        type: 'video', title: overlay.trim(), description: caption,
        media_url: up.url, media_kind: 'video', audience: 'public',
      };
      if (start > 0) payload.trim_start = start;
      if (end && end < duration) payload.trim_end = end;
      if (cover) {
        const blob = await (await fetch(cover)).blob();
        const cov = await uploadFile(new File([blob], 'cover.jpg', { type: 'image/jpeg' }));
        payload.cover_url = cov.url;
      }
      await api('/posts', 'POST', payload);
      toast('ভিডিও পোস্ট হয়েছে ✅'); go('watch');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const fmt = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  return <div className="card"><h3>🎬 ভিডিও এডিটর (হালকা)</h3>
    <p className="muted">সত্যি কথা: এখানে ভিডিও কেটে নতুন ফাইল বানানো হয় না (non-destructive) —
      শুরু/শেষের সময় ঠিক করে দিলে পোস্টে সেই অংশটুকুই চলবে, আর কভার ছবি আলাদা করে নিতে পারবেন।
      মূল ভিডিও ফাইল বদলায় না।</p>
    <label className="btn grey" style={{ display: 'inline-block' }}>🎥 ভিডিও বেছে নিন
      <input type="file" accept="video/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} /></label>
    {src && <>
      <div className="videooverlaywrap">
        <video ref={videoRef} src={src} controls playsInline className="post-media" onLoadedMetadata={onMeta} />
        {overlay.trim() && <div className="videooverlaytext">{overlay}</div>}
      </div>
      <p className="muted">মোট দৈর্ঘ্য: {fmt(duration)} · বেছে নেওয়া অংশ: {fmt(start)} – {fmt(end)}</p>
      <label style={{ display: 'block' }}>✂️ শুরু: {fmt(start)}
        <input type="range" min={0} max={duration || 0} value={start} style={{ width: '100%' }}
          onChange={(e) => { const v = Math.min(Number(e.target.value), end); setStart(v); if (videoRef.current) videoRef.current.currentTime = v; }} /></label>
      <label style={{ display: 'block' }}>✂️ শেষ: {fmt(end)}
        <input type="range" min={0} max={duration || 0} value={end} style={{ width: '100%' }}
          onChange={(e) => setEnd(Math.max(Number(e.target.value), start))} /></label>
      <input placeholder="ভিডিওর ওপর লেখা / শিরোনাম" value={overlay} onChange={(e) => setOverlay(e.target.value)} />
      <div className="row">
        <button className="btn small grey" onClick={previewTrim}>▶ বেছে নেওয়া অংশ দেখুন</button>
        <button className="btn small grey" onClick={captureCover}>🖼 এই মুহূর্তের কভার ছবি নিন</button>
      </div>
      {cover && <>
        <img loading="lazy" src={cover} alt="কভার ছবি" className="post-media" style={{ marginTop: 8 }} />
        <button className="btn small green" style={{ marginTop: 6 }} onClick={downloadCover}>⬇ কভার ডাউনলোড করুন</button>
      </>}
      <textarea placeholder="ভিডিও সম্পর্কে লিখুন…" value={caption} onChange={(e) => setCaption(e.target.value)} />
      <button className="btn" disabled={busy} onClick={postVideo}>
        {busy ? 'আপলোড হচ্ছে…' : '📤 এই অংশসহ ভিডিও পোস্ট করুন'}</button>
    </>}
  </div>;
}

/* ---------------- Q&A + Forum ---------------- */
export function QaForumView({ me, go, initialTab }: any) {
  const [tab, setTab] = useState<'qa' | 'forum'>(initialTab === 'forum' ? 'forum' : 'qa');
  return <div>
    <div className="card"><h2>❓ প্রশ্ন-উত্তর ও ফোরাম</h2>
      <div className="tabs" role="tablist" aria-label="প্রশ্ন-উত্তর নাকি ফোরাম">
        <button className={tab === 'qa' ? 'active' : ''} onClick={() => setTab('qa')}>❓ প্রশ্ন-উত্তর</button>
        <button className={tab === 'forum' ? 'active' : ''} onClick={() => setTab('forum')}>🗣 ফোরাম</button>
      </div>
    </div>
    {!me
      ? <LoginNote go={go} text="প্রশ্ন-উত্তর ও ফোরাম দেখতে লগইন করুন।" />
      : tab === 'qa' ? <QaView me={me} go={go} /> : <ForumView me={me} go={go} />}
  </div>;
}

function VoteButtons({ score, onVote }: { score: any; onVote: (dir: number) => void }) {
  return <span className="row" style={{ gap: 4 }}>
    <button className="btn small grey" aria-label="ভালো" onClick={() => onVote(1)}>▲</button>
    <b>{bnNum(score ?? 0)}</b>
    <button className="btn small grey" aria-label="ভালো নয়" onClick={() => onVote(-1)}>▼</button>
  </span>;
}

function QaView({ me, go }: any) {
  const { data, err, load } = useLoad('/qa');
  const [openId, setOpenId] = useState<number | null>(null);
  const [ask, setAsk] = useState({ title: '', body: '' });
  const [showAsk, setShowAsk] = useState(false);
  const questions: any[] = data?.questions || [];
  const submitAsk = async () => {
    if (!ask.title.trim()) { toast('প্রশ্নটা লিখুন'); return; }
    try {
      const r = await api('/qa', 'POST', { title: ask.title.trim(), body: ask.body.trim() });
      toast('প্রশ্ন প্রকাশ হয়েছে ✅'); setAsk({ title: '', body: '' }); setShowAsk(false); load();
      const id = r.question?.id ?? r.id; if (id) setOpenId(id);
    } catch (e) { errMsg(e); }
  };
  const vote = async (id: number, dir: number) => {
    if (!me) { go('auth'); toast('ভোট দিতে লগইন করুন'); return; }
    try { await api('/qa/' + id + '/vote', 'POST', { dir }); load(); }
    catch (e) { errMsg(e); }
  };
  if (openId != null) return <QaDetail id={openId} me={me} go={go} onBack={() => { setOpenId(null); load(); }} />;
  return <div>
    <div className="card">
      <p className="muted">যেকোনো প্রশ্ন করুন — মানুষ উত্তর দেবে, সেরা উত্তরটা প্রশ্নকর্তা বেছে নেবেন।</p>
      {me
        ? <button className="btn" onClick={() => setShowAsk(!showAsk)}>{showAsk ? '✖ বন্ধ করুন' : '➕ প্রশ্ন করুন'}</button>
        : <button className="btn" onClick={() => go('auth')}>➕ প্রশ্ন করতে লগইন করুন</button>}
      {showAsk && me && <div style={{ marginTop: 10 }}>
        <input placeholder="আপনার প্রশ্ন *" value={ask.title} onChange={(e) => setAsk({ ...ask, title: e.target.value })} />
        <textarea placeholder="বিস্তারিত লিখুন (ঐচ্ছিক)" value={ask.body} onChange={(e) => setAsk({ ...ask, body: e.target.value })} />
        <button className="btn green" onClick={submitAsk}>প্রশ্ন প্রকাশ করুন</button>
      </div>}
    </div>
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && questions.length === 0 && <Empty text="এখনো কোনো প্রশ্ন করা হয়নি — প্রথম প্রশ্নটা আপনিই করুন।" />}
    {questions.map((q: any) => <div key={q.id} className="card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <VoteButtons score={q.score ?? q.votes} onVote={(dir) => vote(q.id, dir)} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ cursor: 'pointer' }} onClick={() => setOpenId(q.id)}>{q.title}</b>
          {q.accepted_answer_id ? <span className="pill" style={{ marginLeft: 6 }}>✅ উত্তর মিলেছে</span> : null}
          <div className="muted">{nameOf(q.author) || q.author_name || ''} · {dt(q.created_at)}
            {(q.answer_count ?? q.answers_count) != null ? ' · 💬 ' + bnNum(q.answer_count ?? q.answers_count) + 'টি উত্তর' : ''}</div>
          {q.body && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{String(q.body).slice(0, 240)}</p>}
        </div>
        <button className="btn small" onClick={() => setOpenId(q.id)}>উত্তর দেখুন</button>
      </div>
    </div>)}
  </div>;
}

function QaDetail({ id, me, go, onBack }: any) {
  const { data, err, load } = useLoad('/qa/' + id, [id]);
  const [answer, setAnswer] = useState('');
  const q = data?.question || data;
  const answers: any[] = data?.answers || q?.answers || [];
  const isMine = me && q && (q.author_id === me.id || nameOf(q.author) === me.name && q.author_id == null);
  const submitAnswer = async () => {
    if (!answer.trim()) { toast('উত্তর লিখুন'); return; }
    try {
      await api('/qa/' + id + '/answers', 'POST', { body: answer.trim() });
      toast('উত্তর প্রকাশ হয়েছে ✅'); setAnswer(''); load();
    } catch (e) { errMsg(e); }
  };
  const voteQ = async (dir: number) => {
    if (!me) { go('auth'); return; }
    try { await api('/qa/' + id + '/vote', 'POST', { dir }); load(); } catch (e) { errMsg(e); }
  };
  const voteA = async (aid: number, dir: number) => {
    if (!me) { go('auth'); toast('ভোট দিতে লগইন করুন'); return; }
    try { await api('/qa/answers/' + aid + '/vote', 'POST', { dir }); load(); } catch (e) { errMsg(e); }
  };
  const accept = async (aid: number) => {
    try { await api('/qa/' + id + '/accept', 'POST', { answer_id: aid }); toast('✅ সেরা উত্তর বেছে নিয়েছেন'); load(); }
    catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card">
      <button className="btn small grey" onClick={onBack}>⬅ সব প্রশ্নে ফিরুন</button>
      {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
      {err && <p className="muted">প্রশ্ন এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {data && q && <>
        <h2 style={{ marginTop: 10 }}>❓ {q.title}</h2>
        <div className="row"><VoteButtons score={q.score ?? q.votes} onVote={voteQ} />
          <span className="muted">{nameOf(q.author) || q.author_name || ''} · {dt(q.created_at)}</span></div>
        {q.body && <p style={{ whiteSpace: 'pre-wrap' }}>{q.body}</p>}
      </>}
    </div>
    {data && <div className="card"><h3>💬 উত্তর ({bnNum(answers.length)})</h3>
      {answers.length === 0 && <p className="muted">এখনো কোনো উত্তর আসেনি — প্রথম উত্তরটা দিন।</p>}
      {answers.map((a: any) => {
        const accepted = q?.accepted_answer_id === a.id || a.accepted;
        return <div key={a.id} style={{
          border: accepted ? '2px solid var(--accent2)' : '1px solid var(--border)',
          borderRadius: 12, padding: 12, marginBottom: 10,
        }}>
          {accepted && <span className="pill" style={{ background: 'var(--accent2)', color: '#fff' }}>✅ সেরা উত্তর</span>}
          <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{a.body}</p>
          <div className="row"><VoteButtons score={a.score ?? a.votes} onVote={(dir) => voteA(a.id, dir)} />
            <span className="muted">{nameOf(a.author) || a.author_name || ''} · {dt(a.created_at)}</span>
            {isMine && !accepted && <button className="btn small green" onClick={() => accept(a.id)}>✅ সেরা উত্তর হিসেবে নিন</button>}
          </div>
        </div>;
      })}
      {me ? <>
        <textarea placeholder="আপনার উত্তর লিখুন…" value={answer} onChange={(e) => setAnswer(e.target.value)} />
        <button className="btn" onClick={submitAnswer}>উত্তর প্রকাশ করুন</button>
      </> : <button className="btn" onClick={() => go('auth')}>উত্তর দিতে লগইন করুন</button>}
    </div>}
  </div>;
}

function ForumView({ me, go }: any) {
  const { data, err, load } = useLoad('/forum');
  const [catId, setCatId] = useState<any>('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [f, setF] = useState<any>({ title: '', body: '', category_id: '' });
  const [showNew, setShowNew] = useState(false);
  const categories: any[] = data?.categories || [];
  const threads: any[] = (data?.threads || []).filter((t: any) => !catId || String(t.category_id) === String(catId));
  const submit = async () => {
    if (!f.title.trim()) { toast('আলোচনার শিরোনাম লিখুন'); return; }
    if (!f.category_id && categories.length) { toast('বিষয় বেছে নিন'); return; }
    try {
      const r = await api('/forum/threads', 'POST', {
        title: f.title.trim(), body: f.body.trim(),
        category_id: f.category_id ? Number(f.category_id) : undefined,
      });
      toast('আলোচনা শুরু হয়েছে ✅'); setF({ title: '', body: '', category_id: '' }); setShowNew(false); load();
      const id = r.thread?.id ?? r.id; if (id) setOpenId(id);
    } catch (e) { errMsg(e); }
  };
  if (openId != null) return <ForumThread id={openId} me={me} go={go} onBack={() => { setOpenId(null); load(); }} />;
  return <div>
    <div className="card">
      <p className="muted">বিষয়ভিত্তিক আলোচনা — আপনার মতামত লিখুন, অন্যের কথায় জবাব দিন।</p>
      {categories.length > 0 && <div className="chips">
        <button className={'chip' + (!catId ? ' active' : '')} onClick={() => setCatId('')}>সব বিষয়</button>
        {categories.map((c: any) => (
          <button key={c.id} className={'chip' + (String(catId) === String(c.id) ? ' active' : '')}
            onClick={() => setCatId(c.id)}>{c.icon ? c.icon + ' ' : ''}{c.name}
            {(c.thread_count ?? c.threads_count) != null ? ' (' + bnNum(c.thread_count ?? c.threads_count) + ')' : ''}</button>))}
      </div>}
      {me
        ? <button className="btn" onClick={() => setShowNew(!showNew)}>{showNew ? '✖ বন্ধ করুন' : '➕ নতুন আলোচনা'}</button>
        : <button className="btn" onClick={() => go('auth')}>➕ আলোচনা শুরু করতে লগইন করুন</button>}
      {showNew && me && <div style={{ marginTop: 10 }}>
        <input placeholder="আলোচনার শিরোনাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
          <option value="">বিষয় বেছে নিন</option>
          {categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <textarea placeholder="আপনার কথা লিখুন…" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        <button className="btn green" onClick={submit}>আলোচনা প্রকাশ করুন</button>
      </div>}
    </div>
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && threads.length === 0 && <Empty text={catId ? 'এই বিষয়ে এখনো কোনো আলোচনা নেই।' : 'এখনো কোনো আলোচনা শুরু হয়নি।'} />}
    {threads.map((t: any) => <div key={t.id} className="card">
      <b style={{ cursor: 'pointer' }} onClick={() => setOpenId(t.id)}>🗣 {t.title}</b>
      <div className="muted">{t.category_name || categories.find((c: any) => c.id === t.category_id)?.name || ''}
        {(t.category_name || t.category_id) ? ' · ' : ''}{nameOf(t.author) || t.author_name || ''} · {dt(t.created_at)}
        {(t.reply_count ?? t.replies_count) != null ? ' · 💬 ' + bnNum(t.reply_count ?? t.replies_count) + 'টি জবাব' : ''}</div>
      {t.body && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{String(t.body).slice(0, 240)}</p>}
      <button className="btn small" onClick={() => setOpenId(t.id)}>আলোচনায় যান</button>
    </div>)}
  </div>;
}

function ForumThread({ id, me, go, onBack }: any) {
  const { data, err, load } = useLoad('/forum/threads/' + id, [id]);
  const [reply, setReply] = useState('');
  const thread = data?.thread || data;
  const replies: any[] = data?.replies || thread?.replies || [];
  const submit = async () => {
    if (!reply.trim()) { toast('জবাব লিখুন'); return; }
    try {
      await api('/forum/threads/' + id + '/replies', 'POST', { body: reply.trim() });
      toast('জবাব প্রকাশ হয়েছে ✅'); setReply(''); load();
    } catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card">
      <button className="btn small grey" onClick={onBack}>⬅ ফোরামে ফিরুন</button>
      {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
      {err && <p className="muted">আলোচনা এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {data && thread && <>
        <h2 style={{ marginTop: 10 }}>🗣 {thread.title}</h2>
        <div className="muted">{thread.category_name || ''}{thread.category_name ? ' · ' : ''}
          {nameOf(thread.author) || thread.author_name || ''} · {dt(thread.created_at)}</div>
        {thread.body && <p style={{ whiteSpace: 'pre-wrap' }}>{thread.body}</p>}
      </>}
    </div>
    {data && <div className="card"><h3>💬 জবাব ({bnNum(replies.length)})</h3>
      {replies.length === 0 && <p className="muted">এখনো কোনো জবাব আসেনি — প্রথম জবাবটা দিন।</p>}
      {replies.map((r: any) => <div key={r.id} style={{ borderBottom: '1px solid var(--border)', padding: '8px 0' }}>
        <b>{nameOf(r.author) || r.author_name || 'ব্যবহারকারী'}</b>
        <span className="muted"> · {dt(r.created_at)}</span>
        <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }}>{r.body}</p>
      </div>)}
      {me ? <>
        <textarea placeholder="আপনার জবাব লিখুন…" value={reply} onChange={(e) => setReply(e.target.value)} />
        <button className="btn" onClick={submit}>জবাব প্রকাশ করুন</button>
      </> : <button className="btn" onClick={() => go('auth')}>জবাব দিতে লগইন করুন</button>}
    </div>}
  </div>;
}

/* ---------------- Info: agri prices / exam results / schedules ---------------- */
export function InfoView({ me, go }: any) {
  const [tab, setTab] = useState<'agri' | 'exam' | 'schedule'>('agri');
  return <div>
    <div className="card"><h2>ℹ️ দরকারি তথ্য</h2>
      <div className="tabs" role="tablist" aria-label="তথ্যের ধরন">
        <button className={tab === 'agri' ? 'active' : ''} onClick={() => setTab('agri')}>🌾 কৃষি বাজারদর</button>
        <button className={tab === 'exam' ? 'active' : ''} onClick={() => setTab('exam')}>🎓 পরীক্ষার ফল</button>
        <button className={tab === 'schedule' ? 'active' : ''} onClick={() => setTab('schedule')}>🚌 বাস-ফেরি সময়</button>
      </div>
    </div>
    {tab === 'agri' && <AgriPrices me={me} go={go} />}
    {tab === 'exam' && <ExamLinks />}
    {tab === 'schedule' && <Schedules me={me} />}
  </div>;
}

function AgriPrices({ me, go }: any) {
  const { data, err, load } = useLoad('/agri-prices');
  const [f, setF] = useState({ item: '', price: '', unit: 'কেজি', market: '' });
  const prices: any[] = data?.prices || [];
  const submit = async () => {
    if (!f.item.trim() || !f.price || !f.market.trim()) { toast('পণ্যের নাম, বাজারের নাম ও দাম লিখুন'); return; }
    try {
      await api('/agri-prices', 'POST', {
        item: f.item.trim(), price: Number(f.price), unit: f.unit, market: f.market.trim(),
      });
      toast('বাজারদর যোগ হয়েছে ✅'); setF({ item: '', price: '', unit: 'কেজি', market: '' }); load();
    } catch (e) { errMsg(e); }
  };
  return <div>
    <div className="card"><h3>🌾 কৃষি বাজারদর</h3>
      <p className="muted">দামগুলো মানুষের দেওয়া তথ্য — কেনার আগে বাজারে যাচাই করে নিন। কে, কখন দিয়েছেন তা দেখানো আছে।</p>
      {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
      {err && <p className="muted">বাজারদর এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {data && prices.length === 0 && <p className="muted">এখনো কোনো বাজারদর দেওয়া হয়নি।</p>}
      {prices.length > 0 && <div className="tablewrap"><table>
        <thead><tr><th>পণ্য</th><th>দাম</th><th>বাজার</th><th>তথ্য দিয়েছেন</th><th>সময়</th></tr></thead>
        <tbody>{prices.map((p: any) => <tr key={p.id}>
          <td><b>{p.item}</b></td>
          <td>৳{bnNum(p.price)}{p.unit ? ' / ' + p.unit : ''}</td>
          <td>{p.market || '—'}</td>
          <td>{nameOf(p.author) || p.author_name || p.submitted_by_name || p.source || '—'}{p.source && p.submitted_by_name ? ' (' + p.source + ')' : ''}</td>
          <td>{dt(p.created_at)}</td>
        </tr>)}</tbody>
      </table></div>}
    </div>
    <div className="card"><h3>➕ আজকের দাম জানান</h3>
      {me ? <>
        <div className="grid2">
          <input placeholder="পণ্যের নাম (যেমন: ধান) *" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} />
          <input placeholder="বাজারের নাম *" value={f.market} onChange={(e) => setF({ ...f, market: e.target.value })} />
        </div>
        <div className="grid2">
          <input placeholder="দাম (টাকা) *" type="number" min="0" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          <select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
            {['কেজি', 'মণ', 'লিটার', 'ডজন', 'হালি', 'পিস', 'বস্তা'].map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
        <button className="btn" onClick={submit}>দাম জানান</button>
      </> : <button className="btn" onClick={() => go('auth')}>দাম জানাতে লগইন করুন</button>}
    </div>
  </div>;
}

function ExamLinks() {
  const { data, err, load } = useLoad('/exam-links');
  const links: any[] = data?.links || [];
  return <div className="card"><h3>🎓 পরীক্ষার ফল</h3>
    <p className="muted">ফল দেখতে অফিসিয়াল সরকারি ওয়েবসাইটে যান — নিচের লিংকগুলো বাইরের অফিসিয়াল সাইটে খুলবে।
      রোল/রেজিস্ট্রেশন নম্বর সেখানেই দিতে হবে, এখানে নয়।</p>
    {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
    {err && <p className="muted">লিংক এখন লোড করা যাচ্ছে না ({err})।{' '}
      <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
    {data && links.length === 0 && <p className="muted">এখনো কোনো ফলের লিংক যোগ হয়নি।</p>}
    {links.map((l: any, i: number) => (
      <a key={l.id ?? i} className="linkcard" href={l.url} target="_blank" rel="noreferrer">
        <span style={{ fontSize: 26 }}>🎓</span>
        <span style={{ minWidth: 0 }}><b>{l.name || l.title}</b>
          {l.desc && <span className="muted" style={{ display: 'block' }}>{l.desc}</span>}
          <span className="muted" style={{ wordBreak: 'break-all' }}>↗ অফিসিয়াল সাইটে খুলবে</span></span>
      </a>))}
  </div>;
}

function Schedules({ me }: any) {
  const [type, setType] = useState('');
  const { data, err, load } = useLoad('/schedules' + (type ? '?type=' + type : ''), [type]);
  const [f, setF] = useState<any>({ type: 'bus', route: '', time: '', note: '' });
  const schedules: any[] = data?.schedules || [];
  const staff = isStaff(me);
  const add = async () => {
    if (!f.route.trim() || !f.time.trim()) { toast('রুট ও সময় লিখুন'); return; }
    try {
      await api('/schedules', 'POST', { type: f.type, route: f.route.trim(), time: f.time.trim(), note: f.note.trim() });
      toast('সময়সূচি যোগ হয়েছে ✅'); setF({ type: f.type, route: '', time: '', note: '' }); load();
    } catch (e) { errMsg(e); }
  };
  const icon = (t: string) => (t === 'ferry' ? '⛴' : t === 'train' ? '🚆' : t === 'launch' ? '🛥' : '🚌');
  return <div>
    <div className="card"><h3>🚌 বাস-ফেরি সময়সূচি</h3>
      <p className="muted">সময় বদলাতে পারে — যাত্রার আগে কাউন্টারে যাচাই করে নিন।</p>
      <div className="chips">
        {([['', 'সব'], ['bus', '🚌 বাস'], ['ferry', '⛴ ফেরি'], ['launch', '🛥 লঞ্চ'], ['train', '🚆 ট্রেন']] as const).map(([v, label]) => (
          <button key={v || 'all'} className={'chip' + (type === v ? ' active' : '')} onClick={() => setType(v)}>{label}</button>))}
      </div>
      {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
      {err && <p className="muted">সময়সূচি এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {data && schedules.length === 0 && <p className="muted">এই ধরনের কোনো সময়সূচি এখনো যোগ হয়নি।</p>}
      {schedules.map((s: any) => <div key={s.id} className="row" style={{ borderBottom: '1px solid var(--border)', padding: '9px 0' }}>
        <span style={{ fontSize: 24 }}>{icon(s.type)}</span>
        <div style={{ flex: 1, minWidth: 0 }}><b>{s.route}</b>
          {s.note && <div className="muted">{s.note}</div>}</div>
        <b>{s.time}</b>
      </div>)}
    </div>
    {staff && <div className="card"><h3>🛠 সময়সূচি যোগ করুন (অ্যাডমিন)</h3>
      <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
        <option value="bus">🚌 বাস</option><option value="ferry">⛴ ফেরি</option>
        <option value="launch">🛥 লঞ্চ</option><option value="train">🚆 ট্রেন</option>
      </select>
      <input placeholder="রুট (যেমন: উখিয়া → কক্সবাজার) *" value={f.route} onChange={(e) => setF({ ...f, route: e.target.value })} />
      <input placeholder="সময় (যেমন: সকাল ৭:৩০) *" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
      <input placeholder="নোট (ঐচ্ছিক)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      <button className="btn" onClick={add}>➕ যোগ করুন</button>
    </div>}
  </div>;
}

/* ---------------- Calendar + Notes ---------------- */
export function CalendarNotesView({ me, go, initialTab }: any) {
  const [tab, setTab] = useState<'calendar' | 'notes'>(initialTab === 'notes' ? 'notes' : 'calendar');
  if (!me) return <LoginNote go={go} text="ক্যালেন্ডার ও নোট শুধু আপনার নিজের — দেখতে লগইন করুন।" />;
  return <div>
    <div className="card"><h2>🗓 ক্যালেন্ডার ও নোট</h2>
      <div className="tabs" role="tablist" aria-label="ক্যালেন্ডার নাকি নোট">
        <button className={tab === 'calendar' ? 'active' : ''} onClick={() => setTab('calendar')}>🗓 ক্যালেন্ডার</button>
        <button className={tab === 'notes' ? 'active' : ''} onClick={() => setTab('notes')}>📝 আমার নোট</button>
      </div>
    </div>
    {tab === 'calendar' ? <CalendarView /> : <NotesView />}
  </div>;
}

function CalendarView() {
  const { data, err, load } = useLoad('/calendar');
  const [f, setF] = useState({ title: '', date: '', time: '', note: '' });
  const events: any[] = data?.events || data?.items || [];
  const today = new Date().toLocaleDateString('en-CA');
  const dayOf = (e: any) => String(e.date || e.starts_at || '').slice(0, 10);
  const sorted = [...events].sort((a, b) => String(dayOf(a) + (a.time || '')).localeCompare(String(dayOf(b) + (b.time || ''))));
  const todays = sorted.filter((e) => dayOf(e) === today);
  const upcoming = sorted.filter((e) => dayOf(e) > today);
  const past = sorted.filter((e) => dayOf(e) < today).reverse();

  const add = async () => {
    if (!f.title.trim() || !f.date) { toast('কাজের নাম ও তারিখ দিন'); return; }
    try {
      await api('/calendar', 'POST', { title: f.title.trim(), date: f.date, time: f.time, note: f.note.trim() });
      toast('ক্যালেন্ডারে যোগ হয়েছে ✅'); setF({ title: '', date: '', time: '', note: '' }); load();
    } catch (e) { errMsg(e); }
  };
  const remove = async (id: number) => {
    if (!confirm('এই কাজটা মুছে ফেলবেন?')) return;
    try { await api('/calendar/' + id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); load(); }
    catch (e) { errMsg(e); }
  };
  const row = (e: any) => (
    <div key={e.id} className="row" style={{ borderBottom: '1px solid var(--border)', padding: '9px 0' }}>
      <span style={{ fontSize: 22 }}>🗓</span>
      <div style={{ flex: 1, minWidth: 0 }}><b>{e.title}</b>
        <div className="muted">{dOnly(dayOf(e))}{e.time ? ' · ⏰ ' + e.time : ''}{e.note ? ' · ' + e.note : ''}</div></div>
      <button className="btn small grey" onClick={() => remove(e.id)}>🗑 মুছুন</button>
    </div>);

  return <div>
    <div className="card"><h3>🔔 আজকের কাজ ({dOnly(today)})</h3>
      {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
      {err && <p className="muted">ক্যালেন্ডার এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {data && todays.length === 0 && <p className="muted">আজ কোনো কাজ লেখা নেই।</p>}
      {todays.map(row)}
    </div>
    <div className="card"><h3>➕ নতুন কাজ/অনুষ্ঠান যোগ করুন</h3>
      <input placeholder="কাজের নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="grid2">
        <label className="muted">তারিখ *
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="muted">সময় (ঐচ্ছিক)
          <input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
      </div>
      <input placeholder="নোট (ঐচ্ছিক)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      <button className="btn" onClick={add}>যোগ করুন</button>
      <p className="muted">মনে করিয়ে দেওয়া: অ্যাপ খুললেই আজকের কাজ উপরে দেখাবে। ফোনে আলাদা নোটিফিকেশন পাঠাতে হলে
        পুশ নোটিফিকেশন সেটআপ লাগবে — সেটা এখনো বসানো হয়নি।</p>
    </div>
    {data && upcoming.length > 0 && <div className="card"><h3>📅 সামনের কাজ</h3>{upcoming.map(row)}</div>}
    {data && past.length > 0 && <div className="card"><h3>🕰 আগের কাজ</h3>{past.slice(0, 20).map(row)}</div>}
  </div>;
}

function NotesView() {
  const [q, setQ] = useState('');
  const [nonce, setNonce] = useState(0);
  const { data, err, load } = useLoad('/notes?q=' + encodeURIComponent(q), [nonce]);
  const [f, setF] = useState<any>({ id: null, title: '', body: '', pinned: false });
  const notes: any[] = [...(data?.notes || [])].sort((a: any, b: any) =>
    Number(!!b.pinned) - Number(!!a.pinned) || String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));

  const save = async () => {
    if (!f.title.trim() && !f.body.trim()) { toast('নোটে কিছু লিখুন'); return; }
    try {
      if (f.id) await api('/notes/' + f.id, 'PUT', { title: f.title.trim(), body: f.body, pinned: !!f.pinned });
      else await api('/notes', 'POST', { title: f.title.trim(), body: f.body, pinned: !!f.pinned });
      toast('নোট সেভ হয়েছে ✅'); setF({ id: null, title: '', body: '', pinned: false }); load();
    } catch (e) { errMsg(e); }
  };
  const remove = async (id: number) => {
    if (!confirm('নোটটা মুছে ফেলবেন?')) return;
    try { await api('/notes/' + id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); load(); }
    catch (e) { errMsg(e); }
  };
  const togglePin = async (n: any) => {
    try {
      await api('/notes/' + n.id, 'PUT', { title: n.title, body: n.body, pinned: !n.pinned });
      load();
    } catch (e) { errMsg(e); }
  };

  return <div>
    <div className="card"><h3>{f.id ? '✏️ নোট বদলান' : '➕ নতুন নোট'}</h3>
      <input placeholder="নোটের শিরোনাম" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <textarea placeholder="নোট লিখুন…" style={{ minHeight: 110 }} value={f.body}
        onChange={(e) => setF({ ...f, body: e.target.value })} />
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={!!f.pinned}
        onChange={(e) => setF({ ...f, pinned: e.target.checked })} /> 📌 উপরে পিন করে রাখুন</label>
      <div className="row">
        <button className="btn" onClick={save}>{f.id ? 'বদল সেভ করুন' : 'নোট সেভ করুন'}</button>
        {f.id && <button className="btn grey" onClick={() => setF({ id: null, title: '', body: '', pinned: false })}>বাতিল</button>}
      </div>
    </div>
    <div className="card"><h3>📝 আমার নোট</h3>
      <div className="uploadbar">
        <input placeholder="নোটে খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && setNonce((n) => n + 1)} aria-label="নোটে খুঁজুন" />
        <button className="btn small" onClick={() => setNonce((n) => n + 1)}>খুঁজুন</button>
      </div>
      {!data && !err && <p className="muted">লোড হচ্ছে…</p>}
      {err && <p className="muted">নোট এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {data && notes.length === 0 && <p className="muted">{q ? 'এই খোঁজে কোনো নোট পাওয়া যায়নি।' : 'এখনো কোনো নোট লেখেননি।'}</p>}
      {notes.map((n: any) => <div key={n.id} style={{ borderBottom: '1px solid var(--border)', padding: '10px 0' }}>
        <b>{n.pinned ? '📌 ' : ''}{n.title || 'শিরোনামহীন নোট'}</b>
        <div className="muted">{dt(n.updated_at || n.created_at)}</div>
        {n.body && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{n.body}</p>}
        <div className="row">
          <button className="btn small grey" onClick={() => togglePin(n)}>{n.pinned ? '📌 পিন খুলুন' : '📌 পিন করুন'}</button>
          <button className="btn small grey" onClick={() => { setF({ id: n.id, title: n.title || '', body: n.body || '', pinned: !!n.pinned }); window.scrollTo(0, 0); }}>✏️ বদলান</button>
          <button className="btn small grey" onClick={() => remove(n.id)}>🗑 মুছুন</button>
        </div>
      </div>)}
    </div>
  </div>;
}

/* ---------------- Quiz (কুইজ) ---------------- */
export function QuizView({ me, go }: any) {
  const { data, err, load } = useLoad('/quiz');
  const [playId, setPlayId] = useState<number | null>(null);
  const [showNew, setShowNew] = useState(false);
  const sets: any[] = data?.sets || [];
  const daily = data?.daily;
  const leaderboard: any[] = data?.leaderboard || [];
  const staff = isStaff(me);

  if (playId != null) return <QuizPlay setId={playId} me={me} go={go}
    onBack={() => { setPlayId(null); load(); }} />;

  const setCard = (s: any, badge?: string) => (
    <div key={s.id} className="card">
      <div className="row">
        <span style={{ fontSize: 26 }}>🧠</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{s.title}</b>{badge && <span className="pill" style={{ marginLeft: 6 }}>{badge}</span>}
          <div className="muted">{s.category ? s.category + ' · ' : ''}
            {(s.question_count ?? s.questions_count) != null ? bnNum(s.question_count ?? s.questions_count) + 'টি প্রশ্ন' : ''}
            {s.my_best != null ? ' · আপনার সেরা: ' + bnNum(s.my_best) : ''}</div>
          {s.desc && <p style={{ margin: '4px 0' }}>{s.desc}</p>}
        </div>
        <button className="btn small" onClick={() => me ? setPlayId(s.id) : (go('auth'), toast('কুইজ খেলতে লগইন করুন'))}>▶ খেলুন</button>
      </div>
    </div>);

  return <div>
    <div className="card"><h2>🧠 কুইজ</h2>
      <p className="muted">প্রতিটি প্রশ্নের জন্য সময় থাকবে — ঠিক উত্তরে পয়েন্ট, ফলাফল সাথে সাথে।</p>
      {staff && <button className="btn small grey" onClick={() => setShowNew(!showNew)}>
        {showNew ? '✖ বন্ধ করুন' : '🛠 নতুন কুইজ সেট বানান'}</button>}
    </div>
    {showNew && staff && <QuizCreate onDone={() => { setShowNew(false); load(); }} />}
    {!data && !err && <Empty text="লোড হচ্ছে…" />}
    {err && <LoadErr err={err} retry={load} />}
    {data && daily && setCard(daily, '📅 আজকের কুইজ')}
    {data && sets.length === 0 && !daily && <Empty text="এখনো কোনো কুইজ সেট তৈরি হয়নি।" />}
    {sets.filter((s: any) => !daily || s.id !== daily.id).map((s: any) => setCard(s))}
    {data && <div className="card"><h3>🏆 সেরাদের তালিকা</h3>
      {leaderboard.length === 0 && <p className="muted">এখনো কেউ কুইজ খেলেনি — প্রথম নামটা আপনার হোক।</p>}
      {leaderboard.map((r: any, i: number) => (
        <div key={r.user_id ?? i} className="row" style={{ borderBottom: '1px solid var(--border)', padding: '8px 0' }}>
          <b style={{ width: 36 }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : bnNum(i + 1) + '.'}</b>
          <Avatar user={r.user || r} size={34} />
          <span style={{ flex: 1, minWidth: 0 }}><b>{nameOf(r.user) || r.name || 'ব্যবহারকারী'}</b></span>
          <b>{bnNum(r.score ?? r.total_score ?? r.points)} পয়েন্ট</b>
        </div>))}
    </div>}
  </div>;
}

function QuizCreate({ onDone }: any) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [rows, setRows] = useState<any[]>([{ q: '', options: ['', '', '', ''], answer: 0 }]);
  const setRow = (i: number, patch: any) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const submit = async () => {
    const questions = rows
      .map((r) => ({ q: r.q.trim(), options: r.options.map((o: string) => o.trim()).filter(Boolean), answer: r.answer }))
      .filter((r) => r.q && r.options.length >= 2);
    if (!title.trim() || questions.length === 0) { toast('সেটের নাম ও অন্তত একটা প্রশ্ন লিখুন'); return; }
    try {
      await api('/quiz/sets', 'POST', { title: title.trim(), category: category.trim(), questions });
      toast('কুইজ সেট তৈরি হয়েছে ✅'); onDone();
    } catch (e) { errMsg(e); }
  };
  return <div className="card"><h3>🛠 নতুন কুইজ সেট</h3>
    <input placeholder="সেটের নাম *" value={title} onChange={(e) => setTitle(e.target.value)} />
    <input placeholder="বিষয় (যেমন: বাংলাদেশ)" value={category} onChange={(e) => setCategory(e.target.value)} />
    {rows.map((r, i) => <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, marginBottom: 10 }}>
      <b>প্রশ্ন {bnNum(i + 1)}</b>
      <input placeholder="প্রশ্ন লিখুন *" value={r.q} onChange={(e) => setRow(i, { q: e.target.value })} />
      {r.options.map((o: string, j: number) => (
        <label key={j} className="row" style={{ alignItems: 'center' }}>
          <input type="radio" name={'ans-' + i} style={{ width: 'auto' }} checked={r.answer === j}
            onChange={() => setRow(i, { answer: j })} aria-label={'ঠিক উত্তর ' + (j + 1)} />
          <input placeholder={'অপশন ' + bnNum(j + 1)} value={o} style={{ flex: 1 }}
            onChange={(e) => setRow(i, { options: r.options.map((x: string, k: number) => (k === j ? e.target.value : x)) })} />
        </label>))}
      <p className="muted">গোল চিহ্নটা ঠিক উত্তরের পাশে দিন।</p>
    </div>)}
    <div className="row">
      <button className="btn small grey" onClick={() => setRows([...rows, { q: '', options: ['', '', '', ''], answer: 0 }])}>➕ আরেকটা প্রশ্ন</button>
      <button className="btn" onClick={submit}>সেট প্রকাশ করুন</button>
    </div>
  </div>;
}

function QuizPlay({ setId, me, go, onBack }: any) {
  const { data, err, load } = useLoad('/quiz/sets/' + setId, [setId]);
  const questions: any[] = data?.questions || [];
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [current, setCurrent] = useState(0);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const perQuestion = 30;
  const [left, setLeft] = useState(perQuestion);
  const started = questions.length > 0 && !result;

  useEffect(() => { setLeft(perQuestion); }, [current]);
  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => setLeft((s) => {
      if (s <= 1) {
        clearInterval(t);
        // time up for this question: move on (unanswered counts as skipped)
        setCurrent((c) => Math.min(c + 1, questions.length - 1));
        return perQuestion;
      }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [started, current, questions.length]);

  const submit = async () => {
    setBusy(true);
    try {
      const list = questions.map((_: any, i: number) => (answers[i] ?? -1));
      const r = await api('/quiz/sets/' + setId + '/submit', 'POST', { answers: list });
      setResult(r);
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  const q = questions[current];

  return <div>
    <div className="card">
      <button className="btn small grey" onClick={onBack}>⬅ সব কুইজে ফিরুন</button>
      {!data && !err && <p className="muted">প্রশ্ন লোড হচ্ছে…</p>}
      {err && <p className="muted">কুইজ এখন লোড করা যাচ্ছে না ({err})।{' '}
        <button className="btn small" onClick={load}>আবার চেষ্টা করুন</button></p>}
      {data && questions.length === 0 && <p className="muted">এই সেটে এখনো কোনো প্রশ্ন নেই।</p>}
      {data && q && !result && <>
        <div className="row" style={{ marginTop: 10 }}>
          <b style={{ flex: 1 }}>{data.set?.title || 'কুইজ'}</b>
          <span className="pill">প্রশ্ন {bnNum(current + 1)} / {bnNum(questions.length)}</span>
          <span className="pill" style={left <= 5 ? { background: 'var(--accent)', color: '#fff' } : undefined}>
            ⏱ {bnNum(left)} সেকেন্ড</span>
        </div>
        <div className="quizbar"><div style={{ width: ((current + 1) / questions.length) * 100 + '%' }} /></div>
        <h3 style={{ marginTop: 14 }}>{q.q || q.question}</h3>
        {(q.options || []).map((o: string, j: number) => (
          <button key={j} className={'quizopt' + (answers[current] === j ? ' picked' : '')}
            onClick={() => setAnswers({ ...answers, [current]: j })}>
            {['ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ'][j] || bnNum(j + 1)}. {o}</button>))}
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
          <button className="btn grey" disabled={current === 0} onClick={() => setCurrent(current - 1)}>⬅ আগের প্রশ্ন</button>
          {current + 1 < questions.length
            ? <button className="btn" onClick={() => setCurrent(current + 1)}>পরের প্রশ্ন ➡</button>
            : <button className="btn green" disabled={busy} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : '✅ উত্তর জমা দিন'}</button>}
        </div>
        <p className="muted">উত্তর দিয়েছেন {bnNum(Object.keys(answers).length)} / {bnNum(questions.length)}টি প্রশ্নের।
          সময় শেষ হলে নিজে থেকে পরের প্রশ্নে যাবে।</p>
      </>}
      {result && <div style={{ textAlign: 'center', padding: 12 }}>
        <div style={{ fontSize: 48 }}>{result.score === result.total ? '🏆' : '🎉'}</div>
        <h2>আপনার ফলাফল</h2>
        <p style={{ fontSize: 24 }}><b>{bnNum(result.score)} / {bnNum(result.total)}</b> ঠিক হয়েছে</p>
        {result.message && <p className="muted">{result.message}</p>}
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={onBack}>সব কুইজ দেখুন</button>
        </div>
      </div>}
    </div>
  </div>;
}
