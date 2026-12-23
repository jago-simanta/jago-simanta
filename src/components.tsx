import React, { useState } from 'react';
import { api, uploadFile, REACTIONS, Post, User } from './api';
import { PollBlock, PostExtras, CommentsBlock } from './phase3';
import { VideoPlayer, ChannelSubscribe, FavoriteButton, EmojiPicker, parseJson } from './phase4';
import { Icon } from './icons';

export const toast = (msg: string) => window.dispatchEvent(new CustomEvent('js-toast', { detail: msg }));
export const errMsg = (e: any) => toast(e?.message || 'সমস্যা হয়েছে');

export function Avatar({ user, size }: { user?: User | null; size?: number }) {
  const s = size || 42;
  if (user?.avatar_url) return <img className="avatar" loading="lazy" style={{ width: s, height: s }} src={user.avatar_url} alt="" />;
  return <span className="avatar" style={{ width: s, height: s }}>{(user?.name || '?').slice(0, 1)}</span>;
}
export const Empty = ({ text }: { text: string }) => <div className="card empty">{text}</div>;

export function relTime(iso: string) {
  const d = new Date(iso + 'Z'); const sec = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (sec < 60) return 'এখনই';
  if (sec < 3600) return Math.floor(sec / 60) + ' মিনিট';
  if (sec < 86400) return Math.floor(sec / 3600) + ' ঘণ্টা';
  if (sec < 86400 * 7) return Math.floor(sec / 86400) + ' দিন';
  return d.toLocaleDateString('bn-BD');
}
export function PostCard({ post, me, go, onChange }: { post: Post; me: User | null; go: (v: string, id?: number) => void; onChange?: () => void }) {
  const [p, setP] = useState(post);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [showReactions, setShowReactions] = useState(false);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  React.useEffect(() => setP(post), [post]);

  const react = async (type: string) => {
    try { const r = await api('/posts/' + p.id + '/react', 'POST', { type }); setP(r.post); setShowReactions(false); }
    catch (e) { errMsg(e); }
  };
  const loadComments = async () => {
    try { const r = await api('/posts/' + p.id); setComments(r.comments); setP(r.post); setShowComments(true); }
    catch (e) { errMsg(e); }
  };
  const comment = async () => {
    if (!text.trim()) return;
    try { const r = await api('/posts/' + p.id + '/comments', 'POST', { body: text }); setText('');
      if (r?.held) toast('মন্তব্য অনুমোদনের অপেক্ষায় আছে'); else loadComments(); }
    catch (e) { errMsg(e); }
  };
  const share = async () => {
    try { await api('/posts/' + p.id + '/share', 'POST', {}); toast('শেয়ার হয়েছে ✅'); onChange?.(); }
    catch (e) { errMsg(e); }
  };
  const copyShareText = async () => {
    try { const r = await api('/posts/' + p.id + '/share-text');
      await navigator.clipboard.writeText(r.text || ''); toast('শেয়ারের লেখা কপি হয়েছে ✅'); }
    catch (e) { errMsg(e); }
  };
  const save = async () => {
    try { const r = await api('/posts/' + p.id + '/save', 'POST', {}); setP({ ...p, saved: r.saved }); toast(r.saved ? 'সেভ হয়েছে 🔖' : 'সেভ বাতিল'); }
    catch (e) { errMsg(e); }
  };
  const report = async () => {
    const reason = prompt('রিপোর্টের কারণ লিখুন');
    if (!reason) return;
    try { await api('/reports', 'POST', { target_type: 'post', target_id: p.id, reason }); toast('রিপোর্ট পাঠানো হয়েছে'); }
    catch (e) { errMsg(e); }
  };
  const remove = async () => {
    if (!confirm('সত্যিই মুছে ফেলবেন?')) return;
    try { await api('/posts/' + p.id, 'DELETE'); toast('মুছে ফেলা হয়েছে'); onChange?.(); }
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
          {p.author?.avatar_url ? <img src={p.author.avatar_url} alt="" /> : <span>{(p.page_name || p.author?.name || 'জ').slice(0, 1)}</span>}
        </span>
        <div className="fb-post-headmain">
          <div className="fb-post-name">
            <b onClick={() => go('profile', p.author_id)}>{p.page_name || p.author?.name || 'জাগো সীমান্ত'}</b>
            {me && p.author_id !== me.id && <><span className="fb-dot">·</span>
              <button className="fb-follow" onClick={follow}>{following ? 'ফলো করছেন' : 'ফলো করুন'}</button></>}
          </div>
          <div className="fb-post-meta">
            {p.group_name ? <>{p.group_name} গ্রুপে · </> : null}
            {relTime(p.created_at)} <span className="fb-dot">·</span>{' '}
            <span title={p.audience === 'public' ? 'সবার জন্য' : p.audience === 'friends' ? 'বন্ধুদের জন্য' : 'শুধু আমি'} className="fb-aud">
              {p.audience === 'public' ? <Icon name="globe" size={14} /> : p.audience === 'friends' ? <Icon name="friends" size={14} /> : 'শুধু আমি'}</span>
            {p.views > 0 && <> <span className="fb-dot">·</span> {p.views} বার দেখা</>}
          </div>
        </div>
        {(p.type === 'video' || p.type === 'reel') && <ChannelSubscribe userId={p.author_id} me={me} />}
        <button className="fb-headbtn" title="আরও অপশন" aria-label="আরও অপশন" onClick={() => setMenuOpen(!menuOpen)}><Icon name="dots" size={24} /></button>
        <button className="fb-headbtn" title="লুকান" aria-label="পোস্ট লুকান" onClick={() => setHidden(true)}><Icon name="close" size={22} /></button>
      </div>
      {menuOpen && <div className="fb-post-menu">
        <button onClick={copyShareText}>শেয়ারের লেখা কপি করুন</button>
        <button onClick={() => me ? save() : toast('আগে লগইন করুন')}>{p.saved ? 'সেভ বাতিল করুন' : 'পোস্ট সেভ করুন'}</button>
        {me && <FavoriteButton type="post" refId={p.id} />}
        {me && p.author_id !== me.id && <button onClick={report}>রিপোর্ট করুন</button>}
        {me && (p.author_id === me.id || me.role !== 'user') && <button onClick={remove}>মুছুন</button>}
        {me && <PostExtras post={p} me={me} go={go} onChange={onChange} />}
      </div>}
      <div className="fb-post-body">
      {p.type === 'news' && <>
        <span className="pill">📰 {p.category || 'খবর'}{p.place ? ' · 📍' + p.place : ''}</span>
        <h2>{p.headline}</h2>
      </>}
      {(p.type === 'video' || p.type === 'reel') && p.title && <h3>{p.title}</h3>}
      {(p.feeling || p.checkin) && <div className="muted">{p.feeling && '😊 ' + p.feeling + ' '}{p.checkin && '📍 ' + p.checkin}</div>}
      {(p as any).fb_source === 'page_import' && <span className="pill">📘 ফেসবুক পেজ থেকে</span>}
      {p.pinned ? <span className="pill">📌 পিন করা</span> : null}
      {(p as any).age_gate ? <span className="pill">🔞 প্রাপ্তবয়স্কদের জন্য</span> : null}
      {(p as any).comment_approval ? <span className="pill">⏳ মন্তব্য অনুমোদন লাগবে</span> : null}
      {(p as any).cross_post_of ? <span className="pill">↗ ক্রস-পোস্ট</span> : null}
      {p.bg_color && p.body
        ? <div style={{ background: p.bg_color, color: '#fff', borderRadius: 12, padding: 22, textAlign: 'center', fontSize: 20, fontWeight: 700, whiteSpace: 'pre-wrap' }}>{p.body}</div>
        : p.body && <p style={{ whiteSpace: 'pre-wrap' }}>{p.body}</p>}
      <PollBlock post={p} />
      {p.description && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{p.description}</p>}
      {p.hashtags && <p style={{ color: 'var(--accent2)' }}>{p.hashtags}</p>}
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
      {p.captions && <div className="muted">💬 ক্যাপশন: {p.captions}</div>}
      </div>
      {(p.reaction_total > 0 || p.comment_count > 0 || p.share_count > 0) && <div className="fb-counts">
        <span>{REACTIONS.filter(([t]) => p.reaction_counts[t]).map(([t, ic]) => ic).join('')}
          {p.reaction_total > 0 ? ' ' + p.reaction_total : ''}</span>
        <span className="fb-counts-right">
          {p.comment_count > 0 && <button className="linkbtn" onClick={loadComments}>{p.comment_count} মন্তব্য</button>}
          {p.share_count > 0 && <span>{p.share_count} শেয়ার</span>}
        </span>
      </div>}
      {showReactions && <div className="reactions fb-reactions">
        {REACTIONS.map(([t, ic, label]) => (
          <button key={t} className={p.my_reaction === t ? 'mine' : ''} title={label} aria-label={label} onClick={() => react(t)}>{ic}</button>
        ))}
      </div>}
      {((p as any).fb_source === 'page_import' || p.type === 'video' || p.type === 'reel') &&
        <a className="btn" style={{ display: 'block', textAlign: 'center', margin: '8px 0' }}
          href="https://www.facebook.com/JagoSimanto" target="_blank" rel="noreferrer">
          👍 জাগো সীমান্ত ফেসবুক ফলো করুন</a>}
      <div className="fb-actions">
        <button className={p.my_reaction ? 'liked' : ''} onClick={() => me ? setShowReactions(!showReactions) : toast('আগে লগইন করুন')}>
          <Icon name="like" size={21} /> {p.my_reaction ? REACTIONS.find(([t]) => t === p.my_reaction)?.[2] : 'লাইক'}</button>
        <button onClick={loadComments}><Icon name="comment" size={21} /> মন্তব্য</button>
        <button onClick={() => me ? share() : toast('আগে লগইন করুন')}><Icon name="share" size={21} /> শেয়ার</button>
      </div>
      {showComments && <CommentsBlock post={p} me={me} />}
      {false && <div style={{ marginTop: 10 }}>
        {comments.length === 0 && <div className="muted">এখনো মন্তব্য নেই — প্রথম মন্তব্য করুন</div>}
        {comments.map((c) => <div key={c.id} style={{ margin: '6px 0' }}><b>{c.author_name}</b> <span>{c.body}</span>
          <div className="muted">{new Date(c.created_at + 'Z').toLocaleString('bn-BD')}</div></div>)}
        {me && <div className="row"><input placeholder="মন্তব্য লিখুন…" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && comment()} /><button className="btn small" onClick={comment}>পাঠান</button></div>}
      </div>}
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
  const audience = (
    <select value={f.audience} onChange={(e) => set('audience', e.target.value)}>
      <option value="public">🌍 সবার জন্য (Public)</option>
      <option value="friends">👥 বন্ধুদের জন্য (Friends)</option>
      <option value="private">🔒 শুধু আমি (Only me)</option>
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
        <input placeholder="Title (শিরোনাম)" value={f.title || ''} onChange={(e) => set('title', e.target.value)} />
        <textarea placeholder="Description (বিবরণ)" value={f.description || ''} onChange={(e) => set('description', e.target.value)} />
        <input placeholder="Hashtag (#jagosimanto #news)" value={f.hashtags || ''} onChange={(e) => set('hashtags', e.target.value)} />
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
        <button className="btn" disabled={busy} onClick={submit}>{busy ? 'অপেক্ষা করুন…' : 'প্রকাশ করুন'}</button></div>
    </div>
  );
}
