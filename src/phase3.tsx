import { useEffect, useState } from 'react';
import { api, uploadFile, User, Post } from './api';
import { toast, errMsg, Avatar, Empty } from './components';
import { FbSwitch } from './icons';
import { EmojiPicker, STICKERS } from './phase4';

// uploadFile/User/Post imported per contract; referenced to keep types available to parents
export type { User as Phase3User, Post as Phase3Post };
const _up = uploadFile; void _up;

const act = async (fn: () => Promise<any>, ok?: string) => {
  try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { errMsg(e); return null; }
};
const askNum = (label: string) => { const v = prompt(label); const n = v ? Number(v) : NaN; return Number.isFinite(n) && n > 0 ? n : null; };
const dt = (s: any) => (s ? new Date(s).toLocaleString('bn-BD') : '');
const bnNum = (n: any) => Number(n || 0).toLocaleString('bn-BD');

/* ---------------- Account ---------------- */
export function AccountPanel({ me, setMe, go }: any) {
  const [sec, setSec] = useState<any>(null);
  const [prefs, setPrefs] = useState<any>(null);
  const [totp, setTotp] = useState<any>(null);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [note, setNote] = useState('');
  const [personalized, setPersonalized] = useState(true);
  const load = () => {
    api('/account/security').then(setSec).catch(errMsg);
    api('/account/notif-prefs').then((r: any) => setPrefs(r.prefs || r)).catch(() => setPrefs({}));
  };
  useEffect(() => { load(); }, []);
  if (!sec) return <Empty text="লোড হচ্ছে…" />;
  const prefLabels: [string, string][] = [['reaction', 'রিঅ্যাকশন'], ['comment', 'মন্তব্য'], ['follow', 'ফলো'], ['message', 'মেসেজ'], ['friend', 'বন্ধু অনুরোধ'], ['event', 'ইভেন্ট'], ['order', 'অর্ডার']];
  return (
    <div>
      <div className="card">
        <h3>🔒 নিরাপত্তা</h3>
        <p className="muted">দুই ধাপ যাচাই (2FA): {sec.totp_enabled ? '✅ চালু' : 'বন্ধ'} · যাচাই অবস্থা: {sec.verify_status || 'আবেদন করা হয়নি'}{sec.deactivated ? ' · অ্যাকাউন্ট নিষ্ক্রিয়' : ''}</p>
        {!sec.totp_enabled && !totp && <button className="btn small" onClick={async () => { const r = await act(() => api('/account/totp/setup', 'POST')); if (r) setTotp(r); }}>2FA সেটআপ শুরু করুন</button>}
        {totp && <div><p className="muted">Authenticator অ্যাপে এই সিক্রেট যোগ করুন:</p><p style={{ wordBreak: 'break-all' }}><b>{totp.secret}</b></p><p className="muted" style={{ wordBreak: 'break-all' }}>{totp.otpauth}</p></div>}
        <div className="row" style={{ marginTop: 8 }}>
          <input placeholder="6 সংখ্যার কোড" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" style={{ flex: 1 }} />
          {!sec.totp_enabled
            ? <button className="btn small green" onClick={async () => { if (await act(() => api('/account/totp/enable', 'POST', { code }), '✅ 2FA চালু হয়েছে')) { setTotp(null); load(); } }}>চালু করুন</button>
            : <button className="btn small grey" onClick={async () => { if (await act(() => api('/account/totp/disable', 'POST', { code }), '2FA বন্ধ হয়েছে')) load(); }}>বন্ধ করুন</button>}
        </div>
      </div>

      <div className="card">
        <h3>📱 লগইন সেশন</h3>
        {(sec.sessions || []).map((s: any, i: number) => (
          <div key={i} className="row" style={{ justifyContent: 'space-between' }}>
            <span>{s.current ? '✅ এই ডিভাইস' : 'অন্য ডিভাইস'} <span className="muted">({s.token_hint})</span></span>
            <span className="muted">{dt(s.created_at)}</span>
          </div>
        ))}
        <div className="muted" style={{ fontSize: 12 }}>{(sec.sessions || []).map((s: any) => s.user_agent).filter(Boolean)[0] || ''}</div>
        <button className="btn small grey" style={{ marginTop: 8 }} onClick={async () => { if (await act(() => api('/account/sessions/revoke-others', 'POST'), 'অন্য সব সেশন বন্ধ হয়েছে')) load(); }}>অন্য সব ডিভাইস থেকে লগআউট</button>
        <h4 style={{ marginBottom: 4 }}>সাম্প্রতিক লগইন কার্যকলাপ</h4>
        {(sec.login_activity || []).slice(0, 10).map((a: any, i: number) => (
          <div key={i} className="muted" style={{ fontSize: 13 }}>{a.success ? '✅' : '❌'} {dt(a.created_at)} · {a.ip || ''} · <span style={{ wordBreak: 'break-all' }}>{a.user_agent || ''}</span></div>
        ))}
        {!(sec.login_activity || []).length && <p className="muted">কোনো রেকর্ড নেই</p>}
      </div>

      <div className="card">
        <h3>🔔 নোটিফিকেশন পছন্দ</h3>
        {prefs && prefLabels.map(([k, label]) => (
          <div key={k} className="fb-switchrow">
            <span style={{ flex: 1, minWidth: 0 }}>{label}</span>
            <FbSwitch on={!!prefs[k]} label={label}
              onChange={(v) => setPrefs({ ...prefs, [k]: v })} />
          </div>
        ))}
        <button className="btn small green" onClick={() => act(() => api('/account/notif-prefs', 'PUT', { prefs }), '✅ সংরক্ষিত হয়েছে')}>সংরক্ষণ করুন</button>
        <div className="fb-switchrow">
          <span style={{ flex: 1, minWidth: 0 }}>ব্যক্তিগতকৃত বিজ্ঞাপন</span>
          <FbSwitch on={personalized} label="ব্যক্তিগতকৃত বিজ্ঞাপন" onChange={setPersonalized} />
        </div>
        <button className="btn small" onClick={() => act(() => api('/account/ad-prefs', 'PUT', { personalized }), '✅ বিজ্ঞাপন পছন্দ সংরক্ষিত')}>বিজ্ঞাপন পছন্দ সংরক্ষণ</button>
      </div>

      <div className="card">
        <h3>✔️ অ্যাকাউন্ট যাচাই (ভেরিফিকেশন)</h3>
        <p className="muted">বর্তমান অবস্থা: {sec.verify_status || 'আবেদন করা হয়নি'}</p>
        <div className="row">
          <input placeholder="কেন যাচাই চান, লিখুন" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small" onClick={async () => { if (await act(() => api('/account/verify-request', 'POST', { note }), '✅ আবেদন পাঠানো হয়েছে')) load(); }}>আবেদন করুন</button>
        </div>
      </div>

      <div className="card">
        <h3>📥 আমার তথ্য ও অ্যাকাউন্ট</h3>
        <div className="actions">
          <button className="btn small" onClick={async () => {
            const r = await act(() => api('/account/export', 'POST'));
            if (!r) return;
            const blob = new Blob([JSON.stringify(r.data ?? r, null, 2)], { type: 'application/json' });
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'jago-simanta-my-data.json'; a.click(); URL.revokeObjectURL(a.href);
            toast('✅ তথ্য ডাউনলোড হয়েছে');
          }}>আমার তথ্য ডাউনলোড</button>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <input type="password" placeholder="পাসওয়ার্ড দিয়ে নিষ্ক্রিয় করুন" value={pw} onChange={(e) => setPw(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small grey" onClick={async () => {
            if (!confirm('সত্যিই অ্যাকাউন্ট নিষ্ক্রিয় করবেন?')) return;
            if (await act(() => api('/account/deactivate', 'POST', { password: pw }), 'অ্যাকাউন্ট নিষ্ক্রিয় হয়েছে')) { if (setMe) setMe(null); if (go) go('home'); }
          }}>নিষ্ক্রিয় করুন</button>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>🔗 সংযুক্ত অ্যাপ (Google/Apple লগইন): এখনো চালু হয়নি — সার্ভারে কনফিগারেশন লাগবে, পরে আসবে।</p>
      </div>

      <div className="card">
        <details><summary><b>📜 শর্তাবলী</b></summary><p className="muted">জাগো সীমান্ত ব্যবহার করে আপনি সম্মত হচ্ছেন: সত্য ও যাচাই করা তথ্য প্রকাশ করবেন, অন্যের ক্ষতি, হয়রানি, ভুয়া খবর ও অবৈধ কনটেন্ট প্রকাশ করবেন না। নিয়ম ভাঙলে পোস্ট সরানো বা অ্যাকাউন্ট সীমিত করা হতে পারে। সেবা বিনামূল্যে দেওয়া হয়; সার্ভার সমস্যায় সাময়িক বিঘ্ন ঘটতে পারে।</p></details>
        <details><summary><b>🔐 গোপনীয়তা নীতি</b></summary><p className="muted">আপনার নাম, ইমেইল ও প্রকাশ করা কনটেন্ট অ্যাকাউন্ট চালানোর জন্য সংরক্ষণ করা হয়। পাসওয়ার্ড হ্যাশ আকারে থাকে, কেউ দেখতে পায় না। আপনার তথ্য বিক্রি করা হয় না। উপরের “আমার তথ্য ডাউনলোড” দিয়ে নিজের তথ্য নিতে এবং অ্যাকাউন্ট নিষ্ক্রিয় করতে পারেন।</p></details>
        <details><summary><b>🤝 কমিউনিটি মানদণ্ড</b></summary><p className="muted">ঘৃণামূলক বক্তব্য, সহিংসতায় উসকানি, প্রতারণা, স্প্যাম ও অন্যের ব্যক্তিগত তথ্য প্রকাশ নিষিদ্ধ। অভিযোগ এলে যাচাই করে ব্যবস্থা নেওয়া হয়; সিদ্ধান্তের বিরুদ্ধে আপিল করা যায়।</p></details>
      </div>
    </div>
  );
}

/* ---------------- Poll ---------------- */
export function PollBlock({ post }: any) {
  const [poll, setPoll] = useState<any>(post.poll || null);
  useEffect(() => setPoll(post.poll || null), [post.poll]);
  if (!poll) return null;
  const total = poll.total ?? (poll.options || []).reduce((s: number, o: any) => s + (o.votes || 0), 0);
  return (
    <div className="card" style={{ margin: '8px 0' }}>
      <b>📊 {poll.question}</b>
      {(poll.options || []).map((o: any) => {
        const pct = total ? Math.round(((o.votes || 0) / total) * 100) : 0;
        return (
          <div key={o.id} style={{ marginTop: 8 }}>
            <button className={'btn small' + (poll.my_vote === o.id ? ' green' : ' grey')} style={{ width: '100%', textAlign: 'left' }}
              onClick={async () => { const r = await act(() => api(`/posts/${post.id}/poll/vote`, 'POST', { option_id: o.id })); if (r?.poll) setPoll(r.poll); }}>
              {poll.my_vote === o.id ? '✅ ' : ''}{o.text} — {pct}% ({o.votes || 0})
            </button>
            <div style={{ height: 6, background: '#e5e7eb', borderRadius: 3, marginTop: 3 }}>
              <div style={{ height: 6, width: pct + '%', background: '#16a34a', borderRadius: 3 }} />
            </div>
          </div>
        );
      })}
      <p className="muted">মোট ভোট: {total}</p>
    </div>
  );
}

/* ---------------- Post extras ---------------- */
export function PostExtras({ post, me, go, onChange }: any) {
  const [out, setOut] = useState('');
  const [sendPicked, setSendPicked] = useState<number[]>([]);
  const [sendOpen, setSendOpen] = useState(false);
  const own = me && post.author_id === me.id;
  const share = async (body: any) => { if (await act(() => api(`/posts/${post.id}/share`, 'POST', body), '✅ শেয়ার হয়েছে') && onChange) onChange(); };
  return (
    <div>
      <div className="actions">
        <button className="btn small grey" onClick={async () => { try { await navigator.clipboard.writeText(location.origin + '/#post-' + post.id); toast('✅ লিংক কপি হয়েছে'); } catch { errMsg(new Error('কপি করা যায়নি')); } }}>🔗 লিংক কপি</button>
        <button className="btn small grey" onClick={() => { const id = askNum('গ্রুপের আইডি দিন'); if (id) share({ group_id: id }); }}>👥 গ্রুপে শেয়ার</button>
        <button className="btn small grey" onClick={() => { const id = askNum('পেজের আইডি দিন'); if (id) share({ page_id: id }); }}>📄 পেজে শেয়ার</button>
        <button className="btn small grey" onClick={() => setSendOpen(!sendOpen)}>💬 মেসেঞ্জারে পাঠান</button>
        {own && <>
          <button className="btn small" onClick={async () => { const b = prompt('নতুন লেখা', post.body || ''); if (b !== null && await act(() => api(`/posts/${post.id}`, 'PUT', { body: b }), '✅ সম্পাদিত হয়েছে') && onChange) onChange(); }}>✏️ সম্পাদনা</button>
          <button className="btn small" onClick={async () => { if (await act(() => api(`/posts/${post.id}/pin`, 'POST'), '📌 পিন অবস্থা বদলেছে') && onChange) onChange(); }}>📌 পিন/আনপিন</button>
        </>}
        {!own && me && <>
          <button className="btn small grey" onClick={async () => { if (await act(() => api(`/posts/${post.id}/hide`, 'POST'), 'পোস্ট লুকানো হয়েছে') && onChange) onChange(); }}>🙈 লুকান</button>
          <button className="btn small grey" onClick={() => act(() => api(`/users/${post.author_id}/snooze`, 'POST'), '🔕 ৩০ দিনের জন্য স্নুজ হয়েছে')}>🔕 স্নুজ</button>
        </>}
        <button className="btn small grey" onClick={async () => { const r = await act(() => api('/ai/translate', 'POST', { text: post.body || post.headline || '' })); if (r) setOut((r.translated || '') + (r.note ? `\n(${r.note})` : '')); }}>🌐 অনুবাদ</button>
        <button className="btn small grey" onClick={async () => { const r = await act(() => api('/ai/caption', 'POST', { text: post.body || post.headline || post.title || '' })); if (r) setOut(r.caption || r.note || ''); }}>✨ ক্যাপশন সাজেশন</button>
      </div>
      {sendOpen && <div style={{ marginTop: 8 }}>
        <PeoplePicker picked={sendPicked} setPicked={setSendPicked} multi={false} placeholder="যাকে পাঠাবেন তার নাম খুঁজুন…" />
        <button className="btn small green" disabled={!sendPicked.length}
          onClick={() => { share({ user_id: sendPicked[0] }); setSendOpen(false); setSendPicked([]); }}>পাঠান</button>
      </div>}
      {out && <div className="card" style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{out}</div>}
    </div>
  );
}

/* ---------------- Comments (Facebook full post page) ----------------
   Grey name/text bubbles, time · লাইক · রিপ্লাই under each, reaction
   badge on the bubble corner, nested replies, sort সবচেয়ে প্রাসঙ্গিক,
   bottom fixed grey pill "<name> হিসেবে কমেন্ট করুন…" with GIF /
   sticker / emoji icons inside the pill. No sticker row, no @ button,
   no green send button (navy send arrow only while typing). */
export function CommentsBlock({ post, me, sheet, onChanged }: any) {
  const [comments, setComments] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [parentId, setParentId] = useState<number | null>(null);
  const [sort, setSort] = useState<'relevant' | 'newest'>('relevant');
  const [stickerOpen, setStickerOpen] = useState(false);
  const load = () => api(`/posts/${post.id}`).then((r: any) => setComments(r.comments || r.post?.comments || [])).catch(errMsg);
  useEffect(() => { load(); }, [post.id]);
  const tops = comments.filter((c) => !c.parent_id).slice().sort((a, b) =>
    sort === 'relevant'
      ? ((b.reaction_count || 0) - (a.reaction_count || 0)) || (new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      : new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const repliesOf = (id: number) => comments.filter((c) => c.parent_id === id);
  const rel = (iso: string) => {
    const sec = Math.max(0, (Date.now() - new Date(String(iso).replace(' ', 'T') + (String(iso).endsWith('Z') ? '' : 'Z')).getTime()) / 1000);
    if (sec < 60) return 'এখনই';
    if (sec < 3600) return Math.floor(sec / 60) + ' মি.';
    if (sec < 86400) return Math.floor(sec / 3600) + ' ঘণ্টা';
    if (sec < 86400 * 7) return Math.floor(sec / 86400) + ' দিন';
    return new Date(iso).toLocaleDateString('bn-BD');
  };
  const submit = async (text = body, media = mediaUrl) => {
    if (!text.trim() && !media) return;
    const r = await act(() => api(`/posts/${post.id}/comments`, 'POST',
      { body: text, parent_id: parentId, media_url: media || undefined }));
    if (r) { toast(r.held ? 'মন্তব্য অনুমোদনের অপেক্ষায় আছে' : 'কমেন্ট হয়েছে ✅');
      setBody(''); setMediaUrl(''); setParentId(null); setStickerOpen(false);
      if (!r.held) { load(); onChanged?.(); } }
  };
  const Row = ({ c, indent }: any) => (
    <div className="fb-comment-row" style={{ marginLeft: indent ? 44 : 0 }}>
      <Avatar user={c.author} size={indent ? 28 : 34} />
      <div className="fb-comment-main">
        <div className="fb-comment-bubble">
          <b>{c.author?.name || c.author_name || 'ব্যবহারকারী'}</b>
          {STICKERS.includes((c.body || '').trim())
            ? <span className="fb-sticker-comment">{c.body.trim()}</span>
            : c.body ? <span data-no-i18n className="fb-comment-text">{c.body}</span> : null}
          {c.media_url && <img className="fb-comment-media" loading="lazy" src={c.media_url} alt="" />}
          {(c.reaction_count || 0) > 0 &&
            <span className="fb-comment-badge">❤️ {c.reaction_count}</span>}
        </div>
        <div className="fb-comment-meta">
          <span>{rel(c.created_at)}</span>
          <button className={c.my_reaction ? 'on' : ''}
            onClick={async () => { if (await act(() => api(`/comments/${c.id}/react`, 'POST'))) load(); }}>লাইক</button>
          <button onClick={() => setParentId(c.id)}>রিপ্লাই</button>
          {me && c.author_id === me.id && <>
            <button aria-label="সম্পাদনা" onClick={async () => { const b = prompt('কমেন্ট সম্পাদনা', c.body); if (b && await act(() => api(`/comments/${c.id}`, 'PUT', { body: b }), '✅ সম্পাদিত')) load(); }}>✏️</button>
            <button aria-label="মুছুন" onClick={async () => { if (confirm('কমেন্ট মুছবেন?') && await act(() => api(`/comments/${c.id}`, 'DELETE'), 'মুছে ফেলা হয়েছে')) load(); }}>🗑</button>
          </>}
        </div>
        {repliesOf(c.id).map((r: any) => <Row key={r.id} c={r} indent />)}
      </div>
    </div>
  );
  return (
    <div className={sheet ? 'fb-comments-sheet' : 'fb-comments-page'}>
      {sheet && <div className="fb-comment-authorhead">
        <Avatar user={post.author || { name: post.author_name }} size={36} />
        <b>{post.page_name || post.author?.name || post.author_name || 'Jago Simanta'}-এর পোস্ট</b></div>}
      <div className="fb-comment-sort">
        <button aria-haspopup="menu" onClick={() => setSort(sort === 'relevant' ? 'newest' : 'relevant')}>
          {sort === 'relevant' ? 'সবচেয়ে প্রাসঙ্গিক' : 'সবচেয়ে নতুন'} <span aria-hidden>⌄</span></button>
      </div>
      {tops.length ? tops.map((c) => <Row key={c.id} c={c} />)
        : <p className="muted fb-comment-empty">এখনো কোনো কমেন্ট নেই। প্রথম কমেন্টটি করুন।</p>}
      {me ? (
        <div className="fb-comment-fixed">
          {parentId && <div className="fb-comment-replying">রিপ্লাই লিখছেন
            <button onClick={() => setParentId(null)}>বাতিল</button></div>}
          {mediaUrl && <img loading="lazy" src={mediaUrl} alt="" className="fb-comment-preview" />}
          {stickerOpen && <div className="fb-sticker-pop" aria-label="স্টিকার">
            {STICKERS.map((st) => (
              <button key={st} type="button" title="স্টিকার পাঠান" aria-label={'স্টিকার ' + st}
                onClick={() => submit(st, '')}>{st}</button>))}
          </div>}
          <div className="fb-comment-bar">
            <Avatar user={me} size={34} />
            <div className="fb-comment-pill">
              <input autoFocus={!!sheet} data-no-i18n
                placeholder={me?.name ? me.name + ' হিসেবে কমেন্ট করুন…' : 'কমেন্ট করুন…'}
                value={body} onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
              <label className="fb-comment-ic fb-comment-gif" title="GIF কমেন্ট" aria-label="GIF">GIF
                <input type="file" accept="image/gif,image/*" style={{ display: 'none' }}
                  onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return;
                    const r = await act(() => uploadFile(file), 'ছবি আপলোড হয়েছে'); if (r) setMediaUrl(r.url); }} /></label>
              <button type="button" className="fb-comment-ic" title="স্টিকার" aria-label="স্টিকার"
                onClick={() => setStickerOpen(!stickerOpen)}>🌸</button>
              <span className="fb-comment-emoji"><EmojiPicker onPick={(e) => setBody(body + e)} /></span>
            </div>
            {(body.trim() || mediaUrl) &&
              <button type="button" className="fb-comment-send" aria-label="কমেন্ট পাঠান"
                onClick={() => submit()}>➤</button>}
          </div>
        </div>
      ) : <p className="muted">কমেন্ট করতে লগইন করুন</p>}
    </div>
  );
}


/* People picker: choose by name/avatar, never raw user IDs. */
export function PeoplePicker({ picked, setPicked, multi = true, placeholder = 'নাম লিখে মানুষ খুঁজুন…' }: any) {
  const [friends, setFriends] = useState<any[]>([]);
  const [found, setFound] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { api('/friends').then((r: any) => setFriends(r.friends || [])).catch(() => {}); }, []);
  useEffect(() => {
    if (!q.trim()) { setFound(null); return; }
    const t = setTimeout(() => {
      api('/search?q=' + encodeURIComponent(q.trim()) + '&type=users')
        .then((r: any) => setFound(r.users || [])).catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const list = found !== null ? found : friends;
  const toggle = (id: number) => setPicked(multi
    ? (picked.includes(id) ? picked.filter((x: number) => x !== id) : [...picked, id])
    : [id]);
  return (
    <div>
      <input placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
      {list.length === 0 && <p className="muted">{found !== null ? 'কোনো মানুষ পাওয়া যায়নি' : 'বন্ধু তালিকা খালি — নাম লিখে খুঁজুন'}</p>}
      <div style={{ maxHeight: 220, overflowY: 'auto' }}>
        {list.map((u: any) => (
          <label key={u.id} className="row" style={{ padding: '6px 2px', cursor: 'pointer' }}>
            <Avatar user={u} size={36} />
            <span style={{ flex: 1, minWidth: 0 }}><b>{u.name}</b>
              {u.username ? <span className="muted" style={{ display: 'block' }}>@{u.username}</span> : null}</span>
            <input type={multi ? 'checkbox' : 'radio'} style={{ width: 22, height: 22 }}
              checked={picked.includes(u.id)} onChange={() => toggle(u.id)} />
          </label>))}
      </div>
      {picked.length > 0 && <p className="muted">{picked.length} জন বেছে নেওয়া হয়েছে</p>}
    </div>
  );
}

/* ---------------- Stories extra ---------------- */
export function StoriesExtra({ me, go }: any) {
  const [stories, setStories] = useState<any[]>([]);
  const [archive, setArchive] = useState<any[]>([]);
  const [highlights, setHighlights] = useState<any[]>([]);
  const [closeFriends, setCloseFriends] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [storyId, setStoryId] = useState('');
  const [cfPicked, setCfPicked] = useState<number[]>([]);
  const [viewers, setViewers] = useState<any>(null);
  const load = () => {
    api('/stories').then((r: any) => setStories(r.stories || r || [])).catch(() => {});
    api('/stories/archive').then((r: any) => setArchive(r.stories || [])).catch(() => {});
    api('/stories/highlights').then((r: any) => setHighlights(r.highlights || [])).catch(() => {});
    api('/account/close-friends').then((r: any) => setCloseFriends(r.close_friends || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const StoryRow = ({ s }: any) => (
    <div className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #eee' }}>
      <span style={{ minWidth: 0, wordBreak: 'break-word' }}><b>{s.author?.name || s.author_name || 'স্টোরি'}</b> <span className="muted">#{s.id} {s.text || ''} {s.audience ? `· ${s.audience}` : ''}</span></span>
      <span className="actions" style={{ flexShrink: 0 }}>
        <button className="btn small grey" onClick={() => act(() => api(`/stories/${s.id}/view`, 'POST'), '👁 দেখা হয়েছে')}>দেখুন</button>
        <button className="btn small grey" onClick={() => act(() => api(`/stories/${s.id}/react`, 'POST', { type: 'love' }), '❤️ পাঠানো হয়েছে')}>❤️</button>
        <button className="btn small grey" onClick={async () => { const b = prompt('স্টোরির উত্তর লিখুন'); if (b) await act(() => api(`/stories/${s.id}/reply`, 'POST', { body: b }), '✅ উত্তর পাঠানো হয়েছে'); }}>↩️</button>
        {me && s.author_id === me.id && <button className="btn small grey" onClick={async () => { const r = await act(() => api(`/stories/${s.id}/viewers`)); if (r) setViewers({ id: s.id, list: r.viewers || r || [] }); }}>কে দেখেছে</button>}
      </span>
    </div>
  );
  return (
    <div>
      <div className="card">
        <h3>⭕ স্টোরি</h3>
        {stories.length ? stories.map((s) => <StoryRow key={s.id} s={s} />) : <p className="muted">এখন কোনো স্টোরি নেই</p>}
        {viewers && <div><b>স্টোরি #{viewers.id} যারা দেখেছেন ({viewers.list.length}):</b>{viewers.list.map((v: any, i: number) => <div key={i} className="row"><Avatar user={v} size={24} /> {v.name || v.user_name}</div>)}</div>}
      </div>
      <div className="card">
        <h3>⭐ হাইলাইটস</h3>
        {highlights.length ? highlights.map((h) => <div key={h.id} className="row" style={{ justifyContent: 'space-between' }}><span>⭐ {h.title}</span><span className="muted">{(h.story_ids || []).length}টি স্টোরি</span></div>) : <p className="muted">কোনো হাইলাইট নেই</p>}
        <div className="row" style={{ marginTop: 8 }}>
          <input placeholder="হাইলাইটের নাম" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 1 }} />
          <select aria-label="নিজের স্টোরি বেছে নিন" value={storyId} onChange={(e) => setStoryId(e.target.value)} style={{ flex: 1, minWidth: 140 }}>
            <option value="">নিজের স্টোরি বেছে নিন</option>
            {[...stories, ...archive].filter((x: any, i: number, a: any[]) => me && x.author_id === me.id && a.findIndex((y: any) => y.id === x.id) === i)
              .map((x: any) => <option key={x.id} value={x.id}>{x.text ? x.text.slice(0, 40) : 'স্টোরি'} · {dt(x.created_at)}</option>)}
          </select>
          <button className="btn small green" onClick={async () => { if (await act(() => api('/stories/highlights', 'POST', { title, story_id: Number(storyId) }), '✅ হাইলাইট তৈরি হয়েছে')) { setTitle(''); setStoryId(''); load(); } }}>তৈরি</button>
        </div>
      </div>
      <div className="card">
        <h3>🗄 আমার স্টোরি আর্কাইভ</h3>
        {archive.length ? archive.map((s) => <StoryRow key={s.id} s={s} />) : <p className="muted">আর্কাইভে কিছু নেই</p>}
      </div>
      <div className="card">
        <h3>💚 ঘনিষ্ঠ বন্ধু (Close Friends)</h3>
        {closeFriends.length ? closeFriends.map((u: any) => (
          <div key={u.id} className="row" style={{ justifyContent: 'space-between' }}>
            <span className="row"><Avatar user={u} size={28} /> {u.name}</span>
            <button className="btn small grey" onClick={async () => { const r = await act(() => api('/account/close-friends', 'POST', { user_id: u.id }), 'সরানো হয়েছে'); if (r) setCloseFriends(r.close_friends || []); }}>সরান</button>
          </div>
        )) : <p className="muted">কেউ নেই — নিচে নাম খুঁজে যোগ করুন</p>}
        <div style={{ marginTop: 8 }}>
          <PeoplePicker picked={cfPicked} setPicked={setCfPicked} />
          <button className="btn small green" disabled={!cfPicked.length} onClick={async () => {
            let r: any = null;
            for (const id of cfPicked) r = await act(() => api('/account/close-friends', 'POST', { user_id: id }));
            if (r) { toast('✅ যোগ হয়েছে'); setCloseFriends(r.close_friends || []); setCfPicked([]); }
          }}>যোগ করুন</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Watch extra ---------------- */
export function WatchExtra({ me }: any) {
  const [history, setHistory] = useState<any[]>([]);
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [name, setName] = useState('');
  const load = () => {
    api('/watch/history').then((r: any) => setHistory(r.items || [])).catch(() => {});
    api('/playlists').then((r: any) => setPlaylists(r.playlists || r || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  return (
    <div>
      <div className="card">
        <h3>দেখার ইতিহাস</h3>
        {history.length ? history.map((h, i) => (
          <div key={i} className="row" style={{ justifyContent: 'space-between' }}>
            <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{h.title || ('ভিডিও #' + h.post_id)}</span>
            <span className="muted">{h.progress ? `${Math.round(h.progress)}% দেখা · ` : ''}{dt(h.updated_at)}</span>
          </div>
        )) : <p className="muted">এখনো কিছু দেখেননি</p>}
        <p className="muted">▶️ ভিডিও চালানোর সময় প্লেয়ারে গতি (0.5x–2x) বদলানো যায়।</p>
      </div>
      <div className="card">
        <h3>আমার প্লেলিস্ট</h3>
        {playlists.length ? playlists.map((p: any) => (
          <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span>🎞 {p.name} <span className="muted">({(p.items || p.post_ids || []).length}টি)</span></span>
            <button className="btn small grey" onClick={async () => { const id = askNum('ভিডিও পোস্টের আইডি'); if (id && await act(() => api(`/playlists/${p.id}/items`, 'POST', { post_id: id }), '✅ প্লেলিস্টে যোগ হয়েছে')) load(); }}>➕ ভিডিও যোগ</button>
          </div>
        )) : <p className="muted">কোনো প্লেলিস্ট নেই</p>}
        <div className="row" style={{ marginTop: 8 }}>
          <input placeholder="নতুন প্লেলিস্টের নাম" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small green" onClick={async () => { if (name.trim() && await act(() => api('/playlists', 'POST', { name }), '✅ প্লেলিস্ট তৈরি হয়েছে')) { setName(''); load(); } }}>তৈরি</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Messenger extra ---------------- */
export function MessengerExtra({ me, active, setActive, reload }: any) {
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<any[] | null>(null);
  const [presence, setPresence] = useState<any[]>([]);
  useEffect(() => { api('/presence').then((r: any) => setPresence(r.users || [])).catch(() => {}); }, []);
  return (
    <div>
      <div className="card">
        <h3>👥 গ্রুপ কথোপকথন তৈরি</h3>
        <input placeholder="গ্রুপের নাম" value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: '100%', marginBottom: 6 }} />
        <PeoplePicker picked={picked} setPicked={setPicked} />
        <button className="btn small green" disabled={!picked.length} onClick={async () => {
          const r = await act(() => api('/conversations/group', 'POST', { title, user_ids: picked }), '✅ গ্রুপ তৈরি হয়েছে');
          if (r) { setTitle(''); setPicked([]); if (reload) reload(); if (setActive && r.conversation_id) setActive(r.conversation_id); }
        }}>তৈরি</button>
      </div>
      <div className="card">
        <h3>🔎 মেসেজ খুঁজুন</h3>
        <div className="row">
          <input placeholder="শব্দ লিখুন" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small" onClick={async () => { const r = await act(() => api('/messages/search?q=' + encodeURIComponent(q))); if (r) setFound(r.messages || []); }}>খুঁজুন</button>
        </div>
        {found !== null && (found.length ? found.map((m: any) => (
          <div key={m.id} className="muted" style={{ padding: '4px 0', wordBreak: 'break-word' }}><b>{m.sender_name || ''}</b> {m.body} <span>· {dt(m.created_at)}</span></div>
        )) : <p className="muted">কিছু পাওয়া যায়নি</p>)}
      </div>
      {active && (
        <div className="card">
          <h3>⚙️ এই কথোপকথন</h3>
          <div className="actions">
            <button className="btn small grey" onClick={async () => { if (await act(() => api(`/conversations/${active}/archive`, 'POST'), '🗄 আর্কাইভ হয়েছে') && reload) reload(); }}>🗄 আর্কাইভ</button>
            <button className="btn small grey" onClick={async () => { if (await act(() => api(`/conversations/${active}/mute`, 'POST'), '🔕 মিউট অবস্থা বদলেছে') && reload) reload(); }}>🔕 মিউট/আনমিউট</button>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <span>⏳ অদৃশ্য মেসেজ:</span>
            <select defaultValue="0" onChange={(e) => act(() => api(`/conversations/${active}/disappearing`, 'POST', { seconds: Number(e.target.value) }), '✅ সেট হয়েছে')}>
              <option value="0">বন্ধ</option><option value="3600">১ ঘণ্টা</option><option value="86400">১ দিন</option><option value="604800">৭ দিন</option>
            </select>
          </div>
        </div>
      )}
      <div className="card">
        <h3>🟢 কে অনলাইন</h3>
        {presence.length ? presence.map((u) => (
          <div key={u.id} className="row" style={{ justifyContent: 'space-between' }}>
            <span>{u.online ? '🟢' : '⚪'} {u.name}</span>
            <span className="muted">{u.online ? 'অনলাইন' : u.last_active_at ? 'শেষ সক্রিয়: ' + dt(u.last_active_at) : ''}</span>
          </div>
        )) : <p className="muted">তথ্য নেই</p>}
      </div>
    </div>
  );
}

export function MessageActions({ msg, me, reload }: any) {
  const cid = msg.conversation_id;
  return (
    <span className="actions" style={{ display: 'inline-flex' }}>
      <button className="btn small grey" onClick={async () => { if (await act(() => api(`/messages/${msg.id}/react`, 'POST', { type: 'love' })) && reload) reload(); }}>❤️</button>
      <button className="btn small grey" onClick={async () => { const b = prompt('উত্তর লিখুন'); if (b && cid && await act(() => api(`/conversations/${cid}/messages`, 'POST', { body: b, reply_to_id: msg.id }), '✅ পাঠানো হয়েছে') && reload) reload(); }}>↩️</button>
      {me && msg.sender_id === me.id && <>
        <button className="btn small grey" onClick={async () => { const b = prompt('মেসেজ সম্পাদনা', msg.body || ''); if (b && await act(() => api(`/messages/${msg.id}`, 'PUT', { body: b }), '✅ সম্পাদিত') && reload) reload(); }}>✏️</button>
        <button className="btn small grey" onClick={async () => { if (confirm('মেসেজটি সবার জন্য সরিয়ে ফেলবেন?') && await act(() => api(`/messages/${msg.id}/unsend`, 'POST'), 'সরানো হয়েছে') && reload) reload(); }}>🗑</button>
      </>}
    </span>
  );
}

/* ---------------- Friends extra ---------------- */
export function FriendsExtra({ go, me, section }: any) {
  const [sugg, setSugg] = useState<any[]>([]);
  const [restricted, setRestricted] = useState<any[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const load = () => {
    api('/friends/suggested').then((r: any) => setSugg((r.suggestions || []).filter((u: any) => u.id !== me?.id))).catch(() => {});
    api('/friends/restricted').then((r: any) => setRestricted(r.restricted || r.users || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  return (
    <div>
      {(!section || section === 'suggestions') && <div className="card">
        <h3>🤝 যাদের চেনা হতে পারে</h3>
        {sugg.length ? sugg.map((u) => (
          <div key={u.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}>
            <span className="row" style={{ minWidth: 0 }}><Avatar user={u} size={36} /><span><b>{u.name}</b><br /><span className="muted">{u.mutual ? `${bnNum(u.mutual)} জন অভিন্ন বন্ধু` : u.username || ''}</span></span></span>
            <span className="actions" style={{ flexShrink: 0 }}>
              {go && <button className="btn small grey" onClick={() => go('profile', u.id)}>প্রোফাইল</button>}
              <button className="btn small" onClick={async () => { if (await act(() => api('/friends/request', 'POST', { user_id: u.id }), '✅ অনুরোধ পাঠানো হয়েছে')) load(); }}>বন্ধু যোগ করুন</button>
            </span>
          </div>
        )) : <p className="muted">এখন কোনো সাজেশন নেই</p>}
      </div>}
      {(!section || section === 'restricted') && <div className="card">
        <h3>🚫 সীমাবদ্ধ তালিকা ও বন্ধু সরানো</h3>
        {restricted.length ? restricted.map((u: any) => (
          <div key={u.id} className="row" style={{ justifyContent: 'space-between' }}>
            <span className="row"><Avatar user={u} size={28} /> {u.name}</span>
            <button className="btn small grey" onClick={async () => { if (await act(() => api('/friends/restrict', 'POST', { user_id: u.id }), 'সীমাবদ্ধতা তুলে নেওয়া হয়েছে')) load(); }}>তুলে নিন</button>
          </div>
        )) : <p className="muted">কেউ সীমাবদ্ধ নয়</p>}
        <div style={{ marginTop: 8 }}>
          <PeoplePicker picked={picked} setPicked={setPicked} multi={false} />
          <div className="row">
            <button className="btn small grey" disabled={!picked.length} onClick={async () => { if (await act(() => api('/friends/restrict', 'POST', { user_id: picked[0] }), '✅ সীমাবদ্ধ করা হয়েছে')) { setPicked([]); load(); } }}>সীমাবদ্ধ করুন</button>
            <button className="btn small grey" disabled={!picked.length} onClick={async () => { if (confirm('বন্ধুত্ব শেষ করবেন?') && await act(() => api('/friends/unfriend', 'POST', { user_id: picked[0] }), 'বন্ধুত্ব শেষ হয়েছে')) { setPicked([]); load(); } }}>আনফ্রেন্ড</button>
          </div>
        </div>
      </div>}
    </div>
  );
}

/* ---------------- Group extra ---------------- */
export function GroupExtra({ group, me, reload }: any) {
  const [requests, setRequests] = useState<any[]>([]);
  const [pending, setPending] = useState<any[]>([]);
  const [rules, setRules] = useState(group.rules || '');
  const [announcement, setAnnouncement] = useState(group.announcement || '');
  const [approval, setApproval] = useState(!!group.approval_required);
  const [privacy, setPrivacy] = useState(group.privacy_level || group.privacy || 'public');
  const [invitePicked, setInvitePicked] = useState<number[]>([]);
  const [memberPicked, setMemberPicked] = useState<number[]>([]);
  const [role, setRole] = useState('member');
  const isAdmin = me && (group.owner_id === me.id || group.my_role === 'admin' || group.my_role === 'owner' || me.role === 'admin');
  const load = () => {
    if (!isAdmin) return;
    api(`/groups/${group.id}/requests`).then((r: any) => setRequests(r.requests || r.users || [])).catch(() => {});
    api(`/groups/${group.id}/pending`).then((r: any) => setPending(r.posts || [])).catch(() => {});
  };
  useEffect(() => { load(); }, [group.id]);
  return (
    <div>
      <div className="card">
        <h3>📜 গ্রুপের নিয়ম</h3>
        {group.announcement && <p>📣 {group.announcement}</p>}
        <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{group.rules || 'কোনো নিয়ম লেখা নেই'}</p>
        {isAdmin && <>
          <textarea placeholder="নিয়ম লিখুন" value={rules} onChange={(e) => setRules(e.target.value)} style={{ width: '100%' }} rows={3} />
          <input placeholder="ঘোষণা" value={announcement} onChange={(e) => setAnnouncement(e.target.value)} style={{ width: '100%', margin: '6px 0' }} />
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <label className="row"><input type="checkbox" checked={approval} onChange={(e) => setApproval(e.target.checked)} /> পোস্ট অনুমোদন লাগবে</label>
            <select value={privacy} onChange={(e) => setPrivacy(e.target.value)}>
              <option value="public">সবার জন্য খোলা</option><option value="private">ব্যক্তিগত</option><option value="hidden">লুকানো</option>
            </select>
          </div>
          <button className="btn small green" style={{ marginTop: 8 }} onClick={async () => { if (await act(() => api(`/groups/${group.id}`, 'PUT', { rules, announcement, approval_required: approval, privacy_level: privacy }), '✅ সংরক্ষিত হয়েছে') && reload) reload(); }}>সংরক্ষণ করুন</button>
        </>}
      </div>
      <div className="card">
        <h3>✉️ আমন্ত্রণ ও সদস্যের ভূমিকা</h3>
        <PeoplePicker picked={invitePicked} setPicked={setInvitePicked} placeholder="আমন্ত্রণের জন্য নাম খুঁজুন…" />
        <button className="btn small" disabled={!invitePicked.length} onClick={async () => {
          let ok = false;
          for (const id of invitePicked) ok = !!(await act(() => api(`/groups/${group.id}/invite`, 'POST', { user_id: id }))) || ok;
          if (ok) { toast('✅ আমন্ত্রণ পাঠানো হয়েছে'); setInvitePicked([]); }
        }}>আমন্ত্রণ</button>
        {isAdmin && <div style={{ marginTop: 8 }}>
          <PeoplePicker picked={memberPicked} setPicked={setMemberPicked} multi={false} placeholder="সদস্যের নাম খুঁজুন…" />
          <div className="row">
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="member">সদস্য</option><option value="moderator">মডারেটর</option><option value="admin">অ্যাডমিন</option>
          </select>
          <button className="btn small" disabled={!memberPicked.length} onClick={async () => { if (await act(() => api(`/groups/${group.id}/members/${memberPicked[0]}/role`, 'POST', { role }), '✅ ভূমিকা বদলেছে') && reload) reload(); }}>বসান</button>
          </div>
        </div>}
      </div>
      {isAdmin && <>
        <div className="card">
          <h3>🙋 যোগদানের অনুরোধ ({requests.length})</h3>
          {requests.length ? requests.map((u: any) => (
            <div key={u.id || u.user_id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
              <span className="row"><Avatar user={u} size={30} /> {u.name || ('ইউজার #' + (u.user_id || u.id))}</span>
              <span className="actions">
                <button className="btn small green" onClick={async () => { if (await act(() => api(`/groups/${group.id}/requests/${u.user_id || u.id}`, 'POST', { action: 'approve' }), '✅ অনুমোদিত')) { load(); if (reload) reload(); } }}>অনুমোদন</button>
                <button className="btn small grey" onClick={async () => { if (await act(() => api(`/groups/${group.id}/requests/${u.user_id || u.id}`, 'POST', { action: 'reject' }), 'প্রত্যাখ্যাত')) load(); }}>না</button>
              </span>
            </div>
          )) : <p className="muted">কোনো অনুরোধ নেই</p>}
        </div>
        <div className="card">
          <h3>⏳ অনুমোদনের অপেক্ষায় পোস্ট ({pending.length})</h3>
          {pending.length ? pending.map((p: any) => (
            <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
              <span style={{ minWidth: 0, wordBreak: 'break-word' }}><b>{p.author?.name || ''}</b> {p.headline || p.body || p.title}</span>
              <button className="btn small green" style={{ flexShrink: 0 }} onClick={async () => { if (await act(() => api(`/posts/${p.id}/approve`, 'POST'), '✅ প্রকাশিত হয়েছে')) { load(); if (reload) reload(); } }}>অনুমোদন</button>
            </div>
          )) : <p className="muted">অপেক্ষায় কোনো পোস্ট নেই</p>}
        </div>
      </>}
    </div>
  );
}

/* ---------------- Page extra ---------------- */
export function PageExtra({ page, me, reload }: any) {
  const [ins, setIns] = useState<any>(null);
  const [roles, setRoles] = useState<any[]>([]);
  const [username, setUsername] = useState('');
  const [roleUser, setRoleUser] = useState('');
  const [role, setRole] = useState('editor');
  const load = () => {
    api(`/pages/${page.id}/insights`).then(setIns).catch(() => {});
    api(`/pages/${page.id}/roles`).then((r: any) => setRoles(r.roles || [])).catch(() => {});
  };
  useEffect(() => { load(); }, [page.id]);
  return (
    <div>
      <div className="card">
        <h3>📈 পেজ ইনসাইট</h3>
        {ins ? (
          <div className="statgrid">
            <div><b>{ins.followers ?? 0}</b><br /><span className="muted">ফলোয়ার</span></div>
            <div><b>{ins.posts ?? 0}</b><br /><span className="muted">পোস্ট</span></div>
            <div><b>{ins.views ?? 0}</b><br /><span className="muted">ভিউ</span></div>
            <div><b>{ins.reactions ?? 0}</b><br /><span className="muted">রিঅ্যাকশন</span></div>
            <div><b>{ins.comments ?? 0}</b><br /><span className="muted">মন্তব্য</span></div>
          </div>
        ) : <p className="muted">লোড হচ্ছে…</p>}
      </div>
      <div className="card">
        <h3>👥 পেজের ভূমিকা</h3>
        {roles.length ? roles.map((r: any, i: number) => (
          <div key={i} className="row" style={{ justifyContent: 'space-between' }}><span>{r.name || r.username || ('ইউজার #' + r.user_id)}</span><span className="pill">{r.role}</span></div>
        )) : <p className="muted">তালিকা খালি</p>}
        <div className="row" style={{ marginTop: 8 }}>
          <input placeholder="ইউজারনেম" value={roleUser} onChange={(e) => setRoleUser(e.target.value)} style={{ flex: 1 }} />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="admin">অ্যাডমিন</option><option value="editor">সম্পাদক</option><option value="moderator">মডারেটর</option><option value="advertiser">বিজ্ঞাপনদাতা</option><option value="analyst">বিশ্লেষক</option>
          </select>
          <button className="btn small green" onClick={async () => { if (await act(() => api(`/pages/${page.id}/roles`, 'POST', { username: roleUser, role }), '✅ ভূমিকা দেওয়া হয়েছে')) { setRoleUser(''); load(); } }}>যোগ</button>
        </div>
      </div>
      <div className="card">
        <h3>🔤 পেজের ইউজারনেম</h3>
        <p className="muted">বর্তমান: {page.username ? '@' + page.username : 'বসানো নেই'}</p>
        <div className="row">
          <input placeholder="নতুন ইউজারনেম (ইংরেজি অক্ষরে)" value={username} onChange={(e) => setUsername(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small green" onClick={async () => { if (await act(() => api(`/pages/${page.id}`, 'PUT', { username }), '✅ ইউজারনেম বসেছে') && reload) reload(); }}>বসান</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Marketplace extra ---------------- */
const CATS = ['সব', 'ইলেকট্রনিক্স', 'পোশাক', 'খাবার', 'বই', 'অন্যান্য'];
export function MarketExtra({ me, go, onCategory }: any) {
  const [cat, setCat] = useState('সব');
  const [favs, setFavs] = useState<any[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [seller, setSeller] = useState<any>(null);
  const [note, setNote] = useState('');
  const load = () => {
    api('/products/favorites').then((r: any) => setFavs(r.products || r.favorites || [])).catch(() => {});
    api('/cart').then(setCart).catch(() => {});
    api('/market/seller').then(setSeller).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  return (
    <div>
      <div className="tabs">
        {CATS.map((c) => <button key={c} className={'btn small' + (cat === c ? '' : ' grey')} onClick={() => { setCat(c); if (onCategory) onCategory(c); }}>{c}</button>)}
      </div>
      <div className="card">
        <h3>পছন্দের পণ্য</h3>
        {favs.length ? favs.map((p: any) => <div key={p.id} className="row" style={{ justifyContent: 'space-between' }}><span style={{ minWidth: 0, wordBreak: 'break-word' }}>{p.title || p.name}</span><b>৳{p.price}</b></div>) : <p className="muted">পছন্দে কিছু নেই</p>}
      </div>
      <div className="card">
        <h3>আমার কার্ট</h3>
        {cart?.items?.length ? cart.items.map((it: any, i: number) => (
          <div key={i} className="row" style={{ justifyContent: 'space-between' }}><span style={{ minWidth: 0, wordBreak: 'break-word' }}>{it.title || it.name || ('পণ্য #' + it.product_id)} × {it.qty || it.quantity || 1}</span><b>৳{it.price}</b></div>
        )) : <p className="muted">কার্ট খালি</p>}
        {cart && <p><b>মোট: ৳{cart.total ?? 0}</b></p>}
        <button className="btn small green" onClick={async () => {
          const r = await act(() => api('/cart/checkout', 'POST'));
          if (r) { setNote(r.note || `✅ ${(r.orders || []).length}টি অর্ডার তৈরি হয়েছে`); toast('✅ অর্ডার হয়েছে'); load(); }
        }}>অর্ডার করুন (চেকআউট)</button>
        {note && <p className="muted">{note}</p>}
        <p className="muted">💳 অনলাইন পেমেন্ট এখনো চালু হয়নি — পেমেন্ট সেটআপ (bKash/Stripe) লাগবে; আপাতত বিক্রেতার সাথে কথা বলে টাকা দিন।</p>
      </div>
      <div className="card">
        <h3>বিক্রেতা ড্যাশবোর্ড</h3>
        {seller ? <>
          <div className="statgrid">
            <div><b>{(seller.listings || []).length}</b><br /><span className="muted">আমার পণ্য</span></div>
            <div><b>{(seller.orders || []).length}</b><br /><span className="muted">অর্ডার</span></div>
            <div><b>{(seller.reviews || []).length}</b><br /><span className="muted">রিভিউ</span></div>
            <div><b>{seller.rating ? Number(seller.rating).toFixed(1) : '—'} ⭐</b><br /><span className="muted">রেটিং</span></div>
          </div>
          {(seller.orders || []).slice(0, 10).map((o: any) => <div key={o.id} className="muted">অর্ডার #{o.id} · {o.title || ''} · ৳{o.total ?? o.price ?? ''} · {o.status || ''} · {dt(o.created_at)}</div>)}
          {(seller.reviews || []).slice(0, 5).map((r: any, i: number) => <div key={i} className="muted">{'⭐'.repeat(r.rating || 0)} {r.body}</div>)}
        </> : <p className="muted">লোড হচ্ছে…</p>}
      </div>
    </div>
  );
}

export function ProductActions({ product, me }: any) {
  const [reviews, setReviews] = useState<any[]>([]);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [fav, setFav] = useState(!!product.is_favorite);
  const load = () => api(`/products/${product.id}/reviews`).then((r: any) => setReviews(r.reviews || [])).catch(() => {});
  useEffect(() => { load(); }, [product.id]);
  return (
    <div>
      <div className="actions">
        <button className="btn small grey" onClick={async () => { const r = await act(() => api(`/products/${product.id}/favorite`, 'POST')); if (r) { setFav(r.favorite ?? !fav); toast(r.favorite ?? !fav ? '❤️ পছন্দে যোগ হয়েছে' : 'পছন্দ থেকে সরানো হয়েছে'); } }}>{fav ? '❤️ পছন্দে আছে' : '🤍 পছন্দ করুন'}</button>
        <button className="btn small green" onClick={() => act(() => api('/cart', 'POST', { product_id: product.id }), '🛒 কার্টে যোগ হয়েছে')}>🛒 কার্টে যোগ</button>
      </div>
      <div className="card" style={{ marginTop: 8 }}>
        <h4 style={{ margin: '0 0 6px' }}>রিভিউ ({bnNum(reviews.length)})</h4>
        {reviews.length ? reviews.map((r: any, i: number) => (
          <div key={r.id || i} style={{ padding: '4px 0' }}><b>{r.author_name || r.name || 'ক্রেতা'}</b> {'⭐'.repeat(r.rating || 0)}<br /><span style={{ wordBreak: 'break-word' }}>{r.body}</span></div>
        )) : <p className="muted">এখনো রিভিউ নেই</p>}
        {me && <div className="row" style={{ marginTop: 8 }}>
          <select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ⭐</option>)}
          </select>
          <input placeholder="আপনার মতামত" value={body} onChange={(e) => setBody(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small green" onClick={async () => { if (await act(() => api(`/products/${product.id}/reviews`, 'POST', { rating, body }), '✅ রিভিউ দেওয়া হয়েছে')) { setBody(''); load(); } }}>দিন</button>
        </div>}
      </div>
    </div>
  );
}

/* ---------------- Event extra ---------------- */
export function EventExtra({ event, me, reload }: any) {
  const [comments, setComments] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [invitePicked, setInvitePicked] = useState<number[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const load = () => api(`/events/${event.id}/comments`).then((r: any) => setComments(r.comments || [])).catch(() => {});
  useEffect(() => { load(); }, [event.id]);
  return (
    <div className="card">
      <div className="actions">
        <button className="btn small" onClick={() => setInviteOpen(!inviteOpen)}>✉️ আমন্ত্রণ</button>
        <button className="btn small grey" onClick={() => act(() => api(`/events/${event.id}/remind`, 'POST'), '⏰ রিমাইন্ডার সেট হয়েছে')}>⏰ মনে করিয়ে দিন</button>
      </div>
      {inviteOpen && <div style={{ marginTop: 8 }}>
        <PeoplePicker picked={invitePicked} setPicked={setInvitePicked} placeholder="আমন্ত্রণের জন্য নাম খুঁজুন…" />
        <button className="btn small green" disabled={!invitePicked.length} onClick={async () => {
          let ok = false;
          for (const id of invitePicked) ok = !!(await act(() => api(`/events/${event.id}/invite`, 'POST', { user_id: id }))) || ok;
          if (ok) { toast('✅ আমন্ত্রণ পাঠানো হয়েছে'); setInvitePicked([]); setInviteOpen(false); }
        }}>আমন্ত্রণ পাঠান</button>
      </div>}
      <h4 style={{ margin: '10px 0 4px' }}>💬 আলোচনা ({comments.length})</h4>
      {comments.length ? comments.map((c: any) => (
        <div key={c.id} className="row" style={{ alignItems: 'flex-start', padding: '4px 0' }}>
          <Avatar user={c.author} size={28} />
          <span style={{ minWidth: 0, wordBreak: 'break-word' }}><b>{c.author?.name || c.author_name || ''}</b> {c.body} <span className="muted">{dt(c.created_at)}</span></span>
        </div>
      )) : <p className="muted">এখনো আলোচনা শুরু হয়নি</p>}
      {me && <div className="row" style={{ marginTop: 8 }}>
        <input placeholder="আলোচনায় লিখুন" value={body} onChange={(e) => setBody(e.target.value)} style={{ flex: 1 }} />
        <button className="btn small green" onClick={async () => { if (body.trim() && await act(() => api(`/events/${event.id}/comments`, 'POST', { body }), '✅ পাঠানো হয়েছে')) { setBody(''); load(); if (reload) reload(); } }}>পাঠান</button>
      </div>}
    </div>
  );
}

/* ---------------- Games extra (quiz + leaderboard) ---------------- */
const QUIZ: { q: string; opts: string[]; ans: number }[] = [
  { q: 'বাংলাদেশের রাজধানী কোনটি?', opts: ['ঢাকা', 'চট্টগ্রাম', 'খুলনা', 'রাজশাহী'], ans: 0 },
  { q: 'বাংলাদেশের জাতীয় ফুল কোনটি?', opts: ['গোলাপ', 'শাপলা', 'জবা', 'সূর্যমুখী'], ans: 1 },
  { q: 'কক্সবাজার সমুদ্র সৈকতের দৈর্ঘ্য প্রায় কত?', opts: ['৫০ কিমি', '৮০ কিমি', '১২০ কিমি', '২০০ কিমি'], ans: 2 },
  { q: 'বাংলাদেশ স্বাধীন হয় কোন সালে?', opts: ['১৯৪৭', '১৯৫২', '১৯৬৯', '১৯৭১'], ans: 3 },
  { q: 'সুন্দরবন কোন প্রাণীর জন্য বিখ্যাত?', opts: ['রয়েল বেঙ্গল টাইগার', 'হাতি', 'সিংহ', 'জিরাফ'], ans: 0 },
];
export function GamesExtra({ me }: any) {
  const [board, setBoard] = useState<any>(null);
  const [step, setStep] = useState(-1);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const load = () => api('/games/leaderboard').then(setBoard).catch(() => {});
  useEffect(() => { load(); }, []);
  const answer = async (i: number) => {
    const s = score + (i === QUIZ[step].ans ? 10 : 0);
    if (step + 1 < QUIZ.length) { setScore(s); setStep(step + 1); }
    else {
      setScore(s); setStep(-1); setDone(true);
      if (await act(() => api('/games/scores', 'POST', { game: 'quiz', score: s }), `✅ কুইজ শেষ! স্কোর ${s}`)) load();
    }
  };
  const Board = ({ title, rows }: any) => (
    <div style={{ flex: 1, minWidth: 140 }}>
      <b>{title}</b>
      {(rows || []).length ? rows.map((r: any, i: number) => <div key={i} className="row" style={{ justifyContent: 'space-between' }}><span>{i + 1}. {r.user_name || r.name}</span><b>{r.score}</b></div>) : <p className="muted">কেউ খেলেনি</p>}
    </div>
  );
  return (
    <div>
      <div className="card">
        <h3>🧠 কুইজ খেলা (৫টি প্রশ্ন)</h3>
        {step === -1 ? <>
          {done && <p>🎉 আপনার স্কোর: <b>{score}</b> / ৫০</p>}
          <button className="btn small green" onClick={() => { setScore(0); setDone(false); setStep(0); }}>{done ? 'আবার খেলুন' : 'খেলা শুরু করুন'}</button>
        </> : <>
          <p className="muted">প্রশ্ন {step + 1}/৫ · স্কোর {score}</p>
          <p><b>{QUIZ[step].q}</b></p>
          <div className="grid2">
            {QUIZ[step].opts.map((o, i) => <button key={i} className="btn small grey" onClick={() => answer(i)}>{o}</button>)}
          </div>
        </>}
      </div>
      <div className="card">
        <h3>🏆 লিডারবোর্ড</h3>
        {board ? <>
          <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <Board title="🐍 সাপ খেলা" rows={board.by_game?.snake} />
            <Board title="🧠 কুইজ" rows={board.by_game?.quiz} />
          </div>
          {board.my_stats && <p className="muted">আমার সেরা: সাপ {board.my_stats.snake ?? 0} · কুইজ {board.my_stats.quiz ?? 0}</p>}
        </> : <p className="muted">লোড হচ্ছে…</p>}
      </div>
    </div>
  );
}

/* ---------------- Creator extra ---------------- */
export function CreatorExtra() {
  const [data, setData] = useState<any>(null);
  const load = () => api('/creator/analytics').then(setData).catch(errMsg);
  useEffect(() => { load(); }, []);
  if (!data) return <Empty text="লোড হচ্ছে…" />;
  const days = data.followers_by_day || [];
  const max = Math.max(1, ...days.map((d: any) => d.count || 0));
  const PostRow = ({ p, publish }: any) => (
    <div className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
      <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{p.headline || p.title || p.body || ('পোস্ট #' + p.id)} <span className="muted">{dt(p.scheduled_at || p.created_at)}</span></span>
      {publish && <button className="btn small green" style={{ flexShrink: 0 }} onClick={async () => { if (await act(() => api(`/posts/${p.id}/publish`, 'POST'), '✅ প্রকাশিত হয়েছে')) load(); }}>প্রকাশ করুন</button>}
    </div>
  );
  return (
    <div>
      <div className="card">
        <h3>📈 ফলোয়ার বৃদ্ধি</h3>
        {days.length ? days.map((d: any, i: number) => (
          <div key={i} className="row" style={{ alignItems: 'center' }}>
            <span className="muted" style={{ width: 90, flexShrink: 0 }}>{d.day}</span>
            <div style={{ flex: 1, height: 12, background: '#e5e7eb', borderRadius: 6 }}><div style={{ height: 12, width: Math.round(((d.count || 0) / max) * 100) + '%', background: '#16a34a', borderRadius: 6 }} /></div>
            <b style={{ width: 36, textAlign: 'right' }}>{d.count}</b>
          </div>
        )) : <p className="muted">এখনো তথ্য নেই</p>}
      </div>
      <div className="card">
        <h3>🔥 সেরা পোস্ট</h3>
        {(data.top_posts || []).length ? data.top_posts.map((p: any) => (
          <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{p.title || p.headline || ('পোস্ট #' + p.id)}</span>
            <span className="muted" style={{ flexShrink: 0 }}>👁 {p.views ?? 0} · ❤️ {p.reactions ?? 0}</span>
          </div>
        )) : <p className="muted">কোনো পোস্ট নেই</p>}
      </div>
      <div className="card">
        <h3>🗓 নির্ধারিত পোস্ট ({(data.scheduled || []).length})</h3>
        {(data.scheduled || []).length ? data.scheduled.map((p: any) => <PostRow key={p.id} p={p} />) : <p className="muted">কিছু নির্ধারিত নেই</p>}
        <h3 style={{ marginTop: 12 }}>📝 খসড়া ({(data.drafts || []).length})</h3>
        {(data.drafts || []).length ? data.drafts.map((p: any) => <PostRow key={p.id} p={p} publish />) : <p className="muted">কোনো খসড়া নেই</p>}
      </div>
    </div>
  );
}

/* ---------------- Ads ---------------- */
export function AdsExtra({ campaign }: any) {
  const ads = campaign?.ads || [];
  const imp = ads.reduce((s: number, a: any) => s + (a.impressions || 0), 0);
  const clicks = ads.reduce((s: number, a: any) => s + (a.clicks || 0), 0);
  const ctr = imp ? ((clicks / imp) * 100).toFixed(2) : '0.00';
  const first = ads[0];
  return (
    <div className="card">
      <h3>📣 বিজ্ঞাপন প্রিভিউ ও ফলাফল</h3>
      {first ? (
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 10 }}>
          <span className="pill">বিজ্ঞাপন</span>
          {first.image_url && <img loading="lazy" src={first.image_url} alt="" style={{ width: '100%', borderRadius: 8, marginTop: 6 }} />}
          {Array.isArray(first.carousel_urls) && first.carousel_urls.length > 0 && <div className="storyrow" style={{ marginTop: 6 }}>
            {first.carousel_urls.map((u: string) => <img key={u} loading="lazy" src={u} alt="" style={{ width: 110, height: 110, objectFit: 'cover', borderRadius: 10 }} />)}</div>}
          {(first.placement || first.target_location) && <div className="muted" style={{ marginTop: 4 }}>
            {first.placement ? 'জায়গা: ' + first.placement : ''}{first.target_location ? ' · এলাকা: ' + first.target_location : ''}</div>}
          <p style={{ margin: '6px 0 2px' }}><b>{first.headline}</b></p>
          <p className="muted" style={{ margin: 0, wordBreak: 'break-word' }}>{first.body}</p>
        </div>
      ) : <p className="muted">এই ক্যাম্পেইনে এখনো বিজ্ঞাপন নেই</p>}
      <div className="statgrid" style={{ marginTop: 10 }}>
        <div><b>{imp}</b><br /><span className="muted">দেখানো হয়েছে</span></div>
        <div><b>{clicks}</b><br /><span className="muted">ক্লিক</span></div>
        <div><b>{ctr}%</b><br /><span className="muted">CTR</span></div>
      </div>
    </div>
  );
}

export function FeedAds() {
  const [ads, setAds] = useState<any[]>([]);
  useEffect(() => { api('/ads/feed').then((r: any) => setAds(r.ads || [])).catch(() => {}); }, []);
  if (!ads.length) return null;
  return (
    <div>
      {ads.map((a) => (
        <div key={a.id} className="card">
          <span className="pill">বিজ্ঞাপন</span>
          {a.image_url && <img loading="lazy" src={a.image_url} alt="" style={{ width: '100%', borderRadius: 8, marginTop: 6 }} />}
          <p style={{ margin: '6px 0 2px' }}><b>{a.headline}</b></p>
          <p className="muted" style={{ wordBreak: 'break-word' }}>{a.body}</p>
          <button className="btn small" onClick={async () => { await act(() => api(`/ads/${a.id}/click`, 'POST')); if (a.link_url) window.open(a.link_url, '_blank'); }}>আরও জানুন ↗</button>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Business extra ---------------- */
export function BusinessExtra({ go }: any) {
  const [inbox, setInbox] = useState<any[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState('editor');
  const [businessId, setBusinessId] = useState('');
  const load = () => {
    api('/business/inbox').then((r: any) => setInbox(r.items || [])).catch(() => {});
    api('/business/team').then((r: any) => setTeam(r.team || r.members || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const kindLabel: any = { message: '💬 মেসেজ', comment: '💬 মন্তব্য', order: '🛒 অর্ডার', review: '⭐ রিভিউ', support: '🛟 সাপোর্ট' };
  return (
    <div>
      <div className="card">
        <h3>📥 একসাথে সব ইনবক্স</h3>
        {inbox.length ? inbox.map((it: any, i: number) => (
          <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid #eee' }}>
            <span className="pill">{kindLabel[it.kind] || it.kind}</span> <b>{it.title}</b>
            <div className="muted" style={{ wordBreak: 'break-word' }}>{it.last_body}</div>
          </div>
        )) : <p className="muted">ইনবক্স খালি</p>}
      </div>
      <div className="card">
        <h3>👥 ব্যবসার টিম</h3>
        {team.length ? team.map((m: any, i: number) => (
          <div key={m.id || i} className="row" style={{ justifyContent: 'space-between' }}><span>{m.name || m.username || ('ইউজার #' + m.user_id)}</span><span className="pill">{m.role}</span></div>
        )) : <p className="muted">টিমে কেউ নেই</p>}
        <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
          <input placeholder="ইউজারনেম" value={username} onChange={(e) => setUsername(e.target.value)} style={{ flex: 1, minWidth: 110 }} />
          <input placeholder="বিজনেস আইডি (যদি থাকে)" value={businessId} onChange={(e) => setBusinessId(e.target.value)} inputMode="numeric" style={{ width: 130 }} />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="admin">অ্যাডমিন</option><option value="editor">সম্পাদক</option><option value="moderator">মডারেটর</option><option value="analyst">বিশ্লেষক</option>
          </select>
          <button className="btn small green" onClick={async () => {
            const body: any = { username, role }; if (businessId) body.business_id = Number(businessId);
            if (await act(() => api('/business/team', 'POST', body), '✅ টিমে যোগ হয়েছে')) { setUsername(''); load(); }
          }}>যোগ করুন</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Search extra ---------------- */
/* Trending hashtags only. Recent searches live in ONE place (App Search)
   — a second history list here duplicated it (re-audit fix). */
export function SearchExtra({ go, setQ }: any) {
  const [tags, setTags] = useState<any[]>([]);
  useEffect(() => {
    api('/search/trending').then((r: any) => setTags(r.hashtags || [])).catch(() => {});
  }, []);
  const pick = (q: string) => { if (setQ) setQ(q); };
  return (
    <div className="card">
      <h3>🔥 ট্রেন্ডিং হ্যাশট্যাগ</h3>
      <div className="actions">
        {tags.length ? tags.map((t: any) => <button key={t.tag} className="btn small grey" onClick={() => pick('#' + t.tag)}>#{t.tag} <span className="muted">({t.count})</span></button>) : <span className="muted">এখনো ট্রেন্ডিং নেই</span>}
      </div>
    </div>
  );
}

/* ---------------- Saved extra ---------------- */
export function SavedExtra({ me, go }: any) {
  const [collections, setCollections] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<any[] | null>(null);
  const [memories, setMemories] = useState<any[]>([]);
  const load = () => {
    api('/saved/collections').then((r: any) => setCollections(r.collections || [])).catch(() => {});
    api('/memories/on-this-day').then((r: any) => setMemories(r.posts || r.memories || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  return (
    <div>
      <div className="card">
        <h3>সংগ্রহ (Collections)</h3>
        {collections.length ? collections.map((c: any) => (
          <div key={c.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span>📁 {c.name} <span className="muted">({(c.post_ids || c.items || []).length}টি)</span></span>
            <button className="btn small grey" onClick={async () => { const id = askNum('পোস্টের আইডি'); if (id && await act(() => api(`/saved/collections/${c.id}/items`, 'POST', { post_id: id }), '✅ সংগ্রহে যোগ হয়েছে')) load(); }}>➕ পোস্ট যোগ</button>
          </div>
        )) : <p className="muted">কোনো সংগ্রহ নেই</p>}
        <div className="row" style={{ marginTop: 8 }}>
          <input placeholder="নতুন সংগ্রহের নাম" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small green" onClick={async () => { if (name.trim() && await act(() => api('/saved/collections', 'POST', { name }), '✅ সংগ্রহ তৈরি হয়েছে')) { setName(''); load(); } }}>তৈরি</button>
        </div>
      </div>
      <div className="card">
        <h3>সংরক্ষিততে খুঁজুন</h3>
        <div className="row">
          <input placeholder="শব্দ লিখুন" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small" onClick={async () => { const r = await act(() => api('/saved?q=' + encodeURIComponent(q))); if (r) setResults(r.posts || r.saved || []); }}>খুঁজুন</button>
        </div>
        {results !== null && (results.length ? results.map((p: any) => (
          <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{p.headline || p.title || p.body}</span>
            {go && <button className="btn small grey" style={{ flexShrink: 0 }} onClick={() => go('post', p.id)}>খুলুন</button>}
          </div>
        )) : <p className="muted">কিছু পাওয়া যায়নি</p>)}
      </div>
      <div className="card">
        <h3>এই দিনে (স্মৃতি)</h3>
        {memories.length ? memories.map((p: any) => (
          <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{p.headline || p.title || p.body} <span className="muted">{dt(p.created_at)}</span></span>
            {go && <button className="btn small grey" style={{ flexShrink: 0 }} onClick={() => go('post', p.id)}>খুলুন</button>}
          </div>
        )) : <p className="muted">আজকের তারিখে আগের বছরের কোনো পোস্ট নেই</p>}
      </div>
    </div>
  );
}

/* ---------------- Admin extra ---------------- */
export const ADMIN_ROLES: [string, string][] = [
  ['super', 'সুপার অ্যাডমিন'], ['platform', 'প্ল্যাটফর্ম'], ['finance', 'অর্থ'], ['monetization', 'মনিটাইজেশন'],
  ['ads', 'বিজ্ঞাপন'], ['moderator', 'মডারেটর'], ['support', 'সাপোর্ট'], ['technical', 'টেকনিক্যাল'], ['none', 'কোনো ভূমিকা নয়'],
];
export function AdminExtra({ me }: any) {
  const [stats, setStats] = useState<any>(null);
  const [verifs, setVerifs] = useState<any[]>([]);
  const [appeals, setAppeals] = useState<any[]>([]);
  const [strikePicked, setStrikePicked] = useState<number[]>([]);
  const load = () => {
    api('/admin/stats').then(setStats).catch(() => {});
    api('/admin/verifications').then((r: any) => setVerifs(r.verifications || r.requests || [])).catch(() => {});
    api('/admin/appeals').then((r: any) => setAppeals(r.appeals || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  return (
    <div>
      <div className="card">
        <h3>📊 প্ল্যাটফর্ম পরিসংখ্যান</h3>
        {stats ? (
          <div className="statgrid">
            <div><b>{bnNum(stats.dau)}</b><br /><span className="muted">আজ সক্রিয় (DAU)</span></div>
            <div><b>{bnNum(stats.mau)}</b><br /><span className="muted">মাসে সক্রিয় (MAU)</span></div>
            <div><b>{bnNum(stats.new_today)}</b><br /><span className="muted">আজ নতুন ব্যবহারকারী</span></div>
            <div><b>{bnNum(stats.pending_verifications)}</b><br /><span className="muted">যাচাই অপেক্ষায়</span></div>
            <div><b>{bnNum(stats.appeals)}</b><br /><span className="muted">আপিল</span></div>
            {stats.users !== undefined && <div><b>{bnNum(stats.users)}</b><br /><span className="muted">মোট ব্যবহারকারী</span></div>}
            {stats.posts !== undefined && <div><b>{bnNum(stats.posts)}</b><br /><span className="muted">মোট পোস্ট</span></div>}
          </div>
        ) : <p className="muted">লোড হচ্ছে…</p>}
      </div>
      <div className="card">
        <h3>✔️ যাচাই আবেদন ({bnNum(verifs.length)})</h3>
        {verifs.length ? verifs.map((v: any) => (
          <div key={v.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ minWidth: 0, wordBreak: 'break-word' }}><b>{v.name || v.user_name || ('ইউজার #' + v.user_id)}</b> <span className="muted">{v.note || ''} · {v.status || ''}</span></span>
            <span className="actions" style={{ flexShrink: 0 }}>
              <button className="btn small green" onClick={async () => { if (await act(() => api(`/admin/verifications/${v.id}`, 'POST', { action: 'approve' }), '✅ যাচাই অনুমোদিত')) load(); }}>অনুমোদন</button>
              <button className="btn small grey" onClick={async () => { if (await act(() => api(`/admin/verifications/${v.id}`, 'POST', { action: 'reject' }), 'প্রত্যাখ্যাত')) load(); }}>না</button>
            </span>
          </div>
        )) : <p className="muted">কোনো আবেদন নেই</p>}
      </div>
      <div className="card">
        <h3>⚖️ আপিল ({bnNum(appeals.length)})</h3>
        {appeals.length ? appeals.map((a: any) => (
          <div key={a.id} style={{ padding: '6px 0', borderBottom: '1px solid #eee' }}>
            <div style={{ wordBreak: 'break-word' }}><b>{a.user_name || a.name || ('আপিল #' + a.id)}</b> <span className="muted">{a.target_type || ''} · {a.status || ''}</span><br />{a.text || a.reason || ''}</div>
            <div className="actions" style={{ marginTop: 4 }}>
              <button className="btn small grey" onClick={async () => { if (await act(() => api(`/admin/appeals/${a.id}`, 'POST', { action: 'uphold' }), 'সিদ্ধান্ত বহাল রাখা হয়েছে')) load(); }}>সিদ্ধান্ত বহাল</button>
              <button className="btn small green" onClick={async () => { if (await act(() => api(`/admin/appeals/${a.id}`, 'POST', { action: 'overturn' }), '✅ সিদ্ধান্ত বাতিল হয়েছে')) load(); }}>সিদ্ধান্ত বাতিল</button>
            </div>
          </div>
        )) : <p className="muted">কোনো আপিল নেই</p>}
      </div>
      <div className="card">
        <h3>⚠️ স্ট্রাইক (সতর্কতা) দিন</h3>
        <PeoplePicker picked={strikePicked} setPicked={setStrikePicked} multi={false} />
        <button className="btn small grey" disabled={!strikePicked.length} onClick={async () => {
          const reason = prompt('স্ট্রাইকের কারণ লিখুন');
          if (reason && strikePicked.length && await act(() => api(`/admin/users/${strikePicked[0]}/strike`, 'POST', { reason }), '⚠️ স্ট্রাইক দেওয়া হয়েছে')) setStrikePicked([]);
        }}>স্ট্রাইক দিন</button>
        <p className="muted">অ্যাডমিন ভূমিকা বসাতে ব্যবহারকারীর তালিকায় ভূমিকা বেছে নিন (সুপার/প্ল্যাটফর্ম/অর্থ/মনিটাইজেশন/বিজ্ঞাপন/মডারেটর/সাপোর্ট/টেকনিক্যাল)।</p>
      </div>
    </div>
  );
}

/* ---------------- Support extra ---------------- */
export function AppealButton({ reportId }: any) {
  return (
    <button className="btn small grey" onClick={async () => {
      const text = prompt('আপিলের কারণ লিখুন');
      if (text) await act(() => api(`/reports/${reportId}/appeal`, 'POST', { text }), '✅ আপিল পাঠানো হয়েছে');
    }}>⚖️ আপিল করুন</button>
  );
}

export function SupportExtra() {
  const [q, setQ] = useState('');
  const [articles, setArticles] = useState<any[] | null>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const load = () => {
    api('/support/my-reports').then((r: any) => setReports(r.reports || [])).catch(() => {});
    api('/support').then((r: any) => setTickets(r.tickets || r.items || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  return (
    <div>
      <div className="card">
        <h3>❓ সাহায্য খুঁজুন</h3>
        <div className="row">
          <input placeholder="সমস্যার কথা লিখুন" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
          <button className="btn small" onClick={async () => { const r = await act(() => api('/support/help?q=' + encodeURIComponent(q))); if (r) setArticles(r.articles || []); }}>খুঁজুন</button>
        </div>
        {articles !== null && (articles.length ? articles.map((a: any, i: number) => (
          <details key={a.id || i} style={{ marginTop: 8 }}><summary><b>{a.title}</b></summary><p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{a.body}</p></details>
        )) : <p className="muted">কিছু পাওয়া যায়নি — নিচে টিকিট খুলুন</p>)}
      </div>
      <div className="card">
        <h3>🚩 আমার রিপোর্ট</h3>
        {reports.length ? reports.map((r: any) => (
          <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span>রিপোর্ট #{r.id} · {r.target_type} · <span className="pill">{r.status}</span>{r.appeal_status ? <span className="muted"> আপিল: {r.appeal_status}</span> : ''}</span>
            <AppealButton reportId={r.id} />
          </div>
        )) : <p className="muted">আপনি কোনো রিপোর্ট করেননি</p>}
      </div>
      {tickets.length > 0 && (
        <div className="card">
          <h3>🎫 সাপোর্ট টিকিট (কর্মীদের জন্য)</h3>
          {tickets.map((t: any) => (
            <div key={t.id} style={{ padding: '6px 0', borderBottom: '1px solid #eee' }}>
              <div style={{ wordBreak: 'break-word' }}><b>#{t.id} {t.subject || t.title || ''}</b> <span className="pill">{t.status}</span><br /><span className="muted">{t.body || ''}</span></div>
              <div className="actions" style={{ marginTop: 4 }}>
                <button className="btn small grey" onClick={async () => { const id = askNum('দায়িত্বপ্রাপ্ত কর্মীর ইউজার আইডি'); if (id && await act(() => api(`/support/${t.id}/assign`, 'POST', { assignee_id: id }), '✅ দায়িত্ব দেওয়া হয়েছে')) load(); }}>দায়িত্ব দিন</button>
                <select defaultValue={t.status || 'open'} onChange={async (e) => { if (await act(() => api(`/support/${t.id}/status`, 'PATCH', { status: e.target.value }), '✅ অবস্থা বদলেছে')) load(); }}>
                  <option value="open">খোলা</option><option value="in_progress">চলছে</option><option value="resolved">সমাধান হয়েছে</option><option value="closed">বন্ধ</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
