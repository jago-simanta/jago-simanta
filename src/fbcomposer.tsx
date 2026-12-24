import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, uploadFile, User } from './api';
import { Avatar, SPREAD_PLATFORMS, toast, errMsg } from './components';
import { Icon } from './icons';
import { useBackStack } from './nav';
import { AudienceSheet, AUDIENCE_LABEL, startUploadProgress } from './fbsheets';
import { currentLang, t } from './i18n';

/* ONE Facebook-style composer flow (owner screenshots):
   নতুন পোস্ট (chips + কী ভাবছেন? + Add media + Next)
   -> লেখা যোগ করুন (full-screen caption, Done)
   -> review (preview, দর্শক বাছুন, গ্রুপ/অ্যাপস/গান/AI লেবেল, পোস্ট করুন).
   Text, photo(s), video, reel and story all from this one screen.
   খবর আপলোড stays separate (old Composer kind='news').
   Back button steps back screen by screen via one useBackStack entry:
   edit entry stays mounted under text/review/panel overlays. */

type Media = { url: string; kind: string; preview: string; name: string; size?: number };
type Mode = 'post' | 'reel' | 'story';
type Panel = 'feeling' | 'location' | 'people' | 'album' | 'music' | 'groups' | 'apps' | null;

const FEELINGS = ['😊 খুশি', '🥰 ভালোবাসায়', '😌 শান্ত', '🤲 কৃতজ্ঞ', '😢 দুঃখিত', '😴 ক্লান্ত',
  '🤔 ভাবছি', '🎉 উদ্‌যাপন করছি', '📚 পড়ছি', '💼 কাজ করছি', '✈️ ভ্রমণ করছি', '🍽️ খাচ্ছি',
  '🏃 ব্যায়াম করছি', '🎵 গান শুনছি', '📺 দেখছি', '🕌 নামাজ পড়ছি'];
const PLACES = ['উখিয়া', 'টেকনাফ', 'কক্সবাজার', 'রামু', 'চকরিয়া', 'মহেশখালী', 'ঢাকা', 'চট্টগ্রাম'];
const spreadDefault = () => Object.fromEntries(SPREAD_PLATFORMS.map(([id]) =>
  [id, localStorage.getItem('js_spread_' + id) !== '0'
    && !(id === 'facebook' && localStorage.getItem('js_fb_crosspost') === '0')]));

export function FbComposer({ me, initial, initialPanel, groupId, pageId, onClose, onDone, onNews, onLive }: {
  me: User; initial?: 'post' | 'photo' | 'video' | 'reel' | 'story';
  initialPanel?: 'feeling' | null;
  groupId?: number; pageId?: number;
  onClose: () => void; onDone: (kind: string) => void;
  onNews?: () => void; onLive?: () => void;
}) {
  const [mode, setMode] = useState<Mode>(initial === 'reel' ? 'reel' : initial === 'story' ? 'story' : 'post');
  const [step, setStep] = useState<'edit' | 'text' | 'review'>('edit');
  const [panel, setPanel] = useState<Panel>(initialPanel || null);
  const [caption, setCaption] = useState('');
  const [title, setTitle] = useState('');
  const [media, setMedia] = useState<Media[]>([]);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feeling, setFeeling] = useState('');
  const [checkin, setCheckin] = useState('');
  const [tagged, setTagged] = useState<{ id: number; name: string }[]>([]);
  const [album, setAlbum] = useState<{ id: number; name: string } | null>(null);
  const [music, setMusic] = useState<{ url: string; label: string } | null>(null);
  const [audience, setAudience] = useState('public');
  const [audInclude, setAudInclude] = useState<number[]>([]);
  const [audExclude, setAudExclude] = useState<number[]>([]);
  const [audSheet, setAudSheet] = useState(false);
  const [hashtags, setHashtags] = useState('');
  const [aiLabel, setAiLabel] = useState(false);
  const [spread, setSpread] = useState<any>(spreadDefault);
  const [groupIds, setGroupIds] = useState<number[]>([]);
  const [bg, setBg] = useState('');
  const [link, setLink] = useState('');
  const [pollOn, setPollOn] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState('');
  const [draft, setDraft] = useState(false);
  const [scheduled, setScheduled] = useState('');
  const [commentApproval, setCommentApproval] = useState(false);
  const [ageGate, setAgeGate] = useState(false);
  const [moreRows, setMoreRows] = useState(false);
  const galleryRef = useRef<HTMLInputElement>(null);

  // One history entry for the whole flow: back steps panel -> review/text
  // -> edit -> exit, exactly like Facebook.
  const consumeEdit = useBackStack(() => {
    if (audSheet) { setAudSheet(false); return true; }
    if (panel) { setPanel(null); return true; }
    if (step !== 'edit') { setStep('edit'); return true; }
    onClose(); return false;
  });
  const closeAll = () => { consumeEdit(); onClose(); };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  // Photo/video entry points open the phone gallery straight away.
  useEffect(() => {
    if (initial === 'photo' || initial === 'video' || initial === 'reel')
      setTimeout(() => galleryRef.current?.click(), 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const video = media.find((m) => m.kind === 'video');
  const images = media.filter((m) => m.kind === 'image');
  const contentKind = mode === 'reel' ? 'reel' : video ? 'video' : images.length ? 'photo' : 'post';
  const hasContent = !!(caption.trim() || media.length || pollOn || link.trim() || music);

  const pickMedia = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    const vids = list.filter((f) => f.type.startsWith('video/'));
    const imgs = list.filter((f) => f.type.startsWith('image/'));
    if (mode === 'reel' && !vids.length) { toast('রিলের জন্য ভিডিও বেছে নিন'); return; }
    if (vids.length && imgs.length) toast('ভিডিও আর ছবি একসাথে হয় না — ভিডিওটাই নেওয়া হলো');
    const chosen = vids.length ? vids.slice(0, 1) : imgs.slice(0, 10);
    if (!chosen.length) { toast('ছবি বা ভিডিও বেছে নিন'); return; }
    setUploading((n) => n + chosen.length);
    const added: Media[] = [];
    for (const file of chosen) {
      try {
        const r = await uploadFile(file);
        added.push({ url: r.url, kind: r.kind, preview: URL.createObjectURL(file), name: file.name, size: file.size });
      } catch (e) { errMsg(e); }
      setUploading((n) => n - 1);
    }
    if (added.length) {
      setMedia((prev) => added[0].kind === 'video' || prev.some((m) => m.kind === 'video')
        ? added : [...prev, ...added].slice(0, 10));
      toast('আপলোড হয়েছে ✅');
    }
  };

  const rotate = async (m: Media) => {
    setBusy(true);
    try {
      const blob = await (await fetch(m.preview)).blob();
      const bmp = await createImageBitmap(blob);
      const cv = document.createElement('canvas');
      cv.width = bmp.height; cv.height = bmp.width;
      const ctx = cv.getContext('2d')!;
      ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(Math.PI / 2);
      ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
      const out = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.9));
      if (!out) throw new Error('ঘোরানো যায়নি');
      const file = new File([out], 'rotated.jpg', { type: 'image/jpeg' });
      const r = await uploadFile(file);
      setMedia((prev) => prev.map((x) => x.url === m.url
        ? { ...x, url: r.url, preview: URL.createObjectURL(file) } : x));
      toast('ছবি ঘোরানো হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };

  const next = () => {
    if (uploading) { toast('আপলোড শেষ হওয়া পর্যন্ত অপেক্ষা করুন'); return; }
    if (mode === 'reel' && !video) { toast('রিলের জন্য আগে ভিডিও দিন'); galleryRef.current?.click(); return; }
    if (!hasContent) { toast('কিছু লিখুন বা ছবি/ভিডিও দিন'); return; }
    setStep('review');
  };

  const publish = async () => {
    if (busy || uploading) return;
    // Facebook behaviour: back to home at once, "Posting/Uploading" card
    // on the feed + black toast, then "Finishing". Draft payload is kept
    // for the retry button if the request fails.
    const label = title.trim() || caption.trim().split('\n')[0].slice(0, 80)
      || (mode === 'story' ? 'স্টোরি' : mode === 'reel' ? 'রিল' : 'পোস্ট');
    const progress = startUploadProgress(label);
    const runPublish = async (prog = progress): Promise<void> => {
      if (mode === 'story') {
        const aud = audience === 'private' || audience === 'custom' || audience === 'exclude'
          ? 'close' : audience;
        await api('/stories', 'POST', {
          body: caption.trim().slice(0, 500), media_url: media[0]?.url || '',
          audience: aud, music_label: music?.label || '',
        });
        prog.finishing();
        toast('স্টোরি দেওয়া হয়েছে ✅ (২৪ ঘণ্টা থাকবে)');
        window.dispatchEvent(new CustomEvent('js-feed-reload'));
        return;
      }
      const tagSet = new Set<string>();
      for (const t of [...(caption.match(/#[^\s#]+/g) || []),
        ...hashtags.split(/[\s,]+/).filter(Boolean).map((t) => t.startsWith('#') ? t : '#' + t)])
        tagSet.add(t);
      const tags = [...tagSet].join(' ');
      const isVideo = !!video;
      const payload: any = {
        type: mode === 'reel' ? 'reel' : isVideo ? 'video' : images.length ? 'photo' : 'text',
        body: isVideo ? '' : caption.trim(),
        title: isVideo ? (title.trim() || caption.trim().split('\n')[0].slice(0, 120)) : '',
        description: isVideo ? caption.trim() : '',
        hashtags: tags,
        media_url: media[0]?.url || '', media_kind: media[0]?.kind || '',
        media_urls: images.length > 1 ? images.map((m) => m.url) : [],
        audience, audience_include_ids: audInclude, audience_exclude_ids: audExclude,
        group_id: groupId, page_id: pageId,
        feeling, checkin, bg_color: media.length ? '' : bg,
        album_id: album?.id, ai_label: aiLabel,
        music_url: music?.url || '', music_label: music?.label || '',
        tagged_user_ids: tagged.map((t) => t.id),
        spread, draft, scheduled_at: scheduled || undefined,
        comment_approval: commentApproval, age_gate: ageGate,
        link_url: link.trim() || undefined,
      };
      if (pollOn && pollQ.trim())
        payload.poll = { question: pollQ.trim(),
          options: pollOpts.split(',').map((x) => x.trim()).filter(Boolean) };
      const r = await api('/posts', 'POST', payload);
      let groupNote = '';
      for (const gid of groupIds.filter((g) => g !== groupId)) {
        try { await api('/posts/' + r.post.id + '/share', 'POST', { group_id: gid, audience: 'public' }); }
        catch { groupNote = ' (কোনো গ্রুপে শেয়ার হয়নি)'; }
      }
      prog.finishing();
      toast((r.note || 'প্রকাশ হয়েছে ✅') + groupNote);
      window.dispatchEvent(new CustomEvent('js-feed-reload'));
    };
    consumeEdit();
    onDone(mode === 'story' ? 'story' : mode === 'reel' ? 'reel' : video ? 'video' : images.length ? 'photo' : 'post');
    try { await runPublish(); }
    catch (e) {
      progress.failed(() => {
        const retry = startUploadProgress(label);
        runPublish(retry).catch((err) => { retry.failed(); errMsg(err); });
      });
      errMsg(e);
    }
  };

  const metaLine = [
    feeling && '😊 ' + feeling,
    tagged.length && '👥 ' + tagged.map((t) => t.name).join(', ') + '-এর সাথে',
    checkin && '📍 ' + checkin,
    album && '🖼 অ্যালবাম: ' + album.name,
    music && '🎵 ' + (music.label || 'নিজের গান'),
  ].filter(Boolean).join(' · ');

  const chip = (icon: string, label: string, p: Panel, active: boolean) => (
    <button key={label} className={'fbcomp-chip' + (active ? ' active' : '')} onClick={() => setPanel(p)}>
      <span>{icon}</span> {label}</button>
  );

  return createPortal(
    <div className="fbcomp" role="dialog" aria-label="নতুন পোস্ট">
      {/* ---- Step 1: নতুন পোস্ট ---- */}
      <div className="fbcomp-screen">
        <div className="fbcomp-head">
          <button className="fbcomp-x" aria-label="বন্ধ করুন" onClick={closeAll}>✕</button>
          <b>{mode === 'reel' ? t(currentLang(), 'newReel') : mode === 'story' ? t(currentLang(), 'newStory') : t(currentLang(), 'newPost')}</b>
          <button className={'fbcomp-postpill' + (hasContent ? ' ready' : '')}
            disabled={!hasContent || uploading > 0} onClick={next}>{t(currentLang(), 'postAction')}</button>
        </div>
        <div className="fbcomp-body">
          <div className="fbcomp-who">
            <Avatar user={me} size={40} />
            <div style={{ minWidth: 0 }}>
              <b>{me.name}</b>
              <div>
                <button className="fbcomp-audpill" aria-label="কে দেখতে পারবে বাছুন"
                  onClick={() => setAudSheet(true)}>
                  {AUDIENCE_LABEL[audience] || audience} ▾</button>
                {aiLabel && <span className="fbcomp-audpill" style={{ marginLeft: 6 }}>✨ AI</span>}
              </div>
              {metaLine && <div className="fbcomp-meta">{metaLine}</div>}
            </div>
          </div>
          <div className="fbcomp-modes" role="tablist" aria-label="কী বানাবেন">
            {([['post', '📝 ' + t(currentLang(), 'postAction')], ['reel', '🎬 ' + t(currentLang(), 'reels')], ['story', '⭕ ' + t(currentLang(), 'stories')]] as [Mode, string][]).map(([m, label]) => (
              <button key={m} className={'fbcomp-mode' + (mode === m ? ' active' : '')}
                onClick={() => setMode(m)}>{label}</button>))}
          </div>
          {(onNews || onLive) && <div className="fbcomp-modes" style={{ marginTop: 8 }}>
            {onNews && <button className="fbcomp-mode"
              onClick={() => { consumeEdit(); onNews(); }}>📰 খবর আপলোড (আলাদা)</button>}
            {onLive && <button className="fbcomp-mode"
              onClick={() => { consumeEdit(); onLive(); }}>🔴 লাইভ</button>}
          </div>}
          <div className="fbcomp-chips">
            {chip('🎵', 'গান', 'music', !!music)}
            {chip('👥', 'মানুষ ট্যাগ', 'people', tagged.length > 0)}
            {chip('📍', 'জায়গা', 'location', !!checkin)}
            {chip('😊', 'অনুভূতি/কাজ', 'feeling', !!feeling)}
            {chip('➕', 'অ্যালবাম', 'album', !!album)}
          </div>
          <button className="fbcomp-caption" onClick={() => setStep('text')}
            style={bg && !media.length && caption ? { background: bg, color: '#fff' } : undefined}>
            {caption.trim()
              ? <span style={{ whiteSpace: 'pre-wrap' }}>{caption}</span>
              : <span className="fbcomp-placeholder">{t(currentLang(), 'whatsOnMind')}</span>}
          </button>
          {title.trim() && video && <div className="fbcomp-titleline">🎬 {title}</div>}
          <div className="fbcomp-media">
            {media.length === 0 && (
              <button className="fbcomp-addmedia" onClick={() => galleryRef.current?.click()}>
                <span className="fbcomp-addmedia-ic">🖼</span>
                <b>{mode === 'reel' ? t(currentLang(), 'addVideo') : t(currentLang(), 'addMedia')}</b>
                <span className="muted">চাপ দিলে ফোনের গ্যালারি খুলবে</span>
              </button>)}
            {media.map((m) => (
              <div key={m.url} className="fbcomp-mediaitem">
                {m.kind === 'video'
                  ? <video src={m.preview} controls playsInline preload="metadata" />
                  : <img src={m.preview} alt="" />}
                <div className="fbcomp-mediatools">
                  <button aria-label="আরও ছবি/ভিডিও যোগ করুন" title="আরও যোগ করুন"
                    onClick={() => galleryRef.current?.click()}>➕</button>
                  {m.kind === 'image' && <button aria-label="ছবি ঘোরান" title="ছবি ঘোরান (এডিট)"
                    disabled={busy} onClick={() => rotate(m)}>✏️</button>}
                  <button aria-label="মুছে ফেলুন" title="মুছে ফেলুন"
                    onClick={() => setMedia((prev) => prev.filter((x) => x.url !== m.url))}>🗑</button>
                </div>
                {!!m.size && <div className="fbcomp-mediasize">{m.name} · {(m.size / 1024 / 1024).toFixed(1)} MB</div>}
                {mode !== 'story' && video && m.kind === 'video' && (
                  <label className="fbcomp-reeltoggle">
                    <input type="checkbox" checked={mode === 'reel'}
                      onChange={(e) => setMode(e.target.checked ? 'reel' : 'post')} />
                    🎬 এটা রিল হিসেবে যাবে
                  </label>)}
              </div>))}
            {uploading > 0 && <div className="fbcomp-uploading">⏳ আপলোড হচ্ছে… ({uploading})</div>}
          </div>
        </div>
          <div className="fbcomp-addrows" aria-label="পোস্টে যোগ করুন">
            <button type="button" onClick={() => galleryRef.current?.click()}><span className="fbcomp-addic photo"><Icon name="photo" size={22} /></span>ছবি/ভিডিও</button>
            <button type="button" onClick={() => setPanel('people')}><span className="fbcomp-addic">👥</span>মানুষ ট্যাগ করুন</button>
            <button type="button" onClick={() => setPanel('feeling')}><span className="fbcomp-addic">😊</span>অনুভূতি/কাজ</button>
            <button type="button" onClick={() => setPanel('location')}><span className="fbcomp-addic">📍</span>চেক ইন করুন</button>
            {moreRows && <>
              <button type="button" onClick={() => { if (onLive) { consumeEdit(); onLive(); } else toast('লাইভ এখন পাওয়া যাচ্ছে না'); }}><span className="fbcomp-addic">🔴</span>লাইভ ভিডিও</button>
              <button type="button" onClick={() => { const cols=['#0d2a54','#c62828','#2e7d32','#6a1b9a','#ef6c00','']; setBg(cols[(cols.indexOf(bg)+1)%cols.length]); }}><span className="fbcomp-addic">🎨</span>পটভূমির রং</button>
              <button type="button" onClick={() => galleryRef.current?.click()}><span className="fbcomp-addic">📷</span>ক্যামেরা</button>
              <button type="button" onClick={() => galleryRef.current?.click()}><span className="fbcomp-addic gif">GIF</span>GIF</button>
              <button type="button" onClick={() => { setPollOn(true); if (!hasContent) setCaption(''); setStep('review'); }}><span className="fbcomp-addic">📊</span>ভোট</button>
              <button type="button" onClick={() => setPanel('music')}><span className="fbcomp-addic">🎵</span>গান</button>
              <button type="button" onClick={() => setPanel('album')}><span className="fbcomp-addic">🖼</span>অ্যালবাম</button>
              {onNews && <button type="button" onClick={() => { consumeEdit(); onNews(); }}><span className="fbcomp-addic">📰</span>খবর আপলোড (আলাদা)</button>}
            </>}
            <button type="button" aria-expanded={moreRows} onClick={() => setMoreRows(!moreRows)}><span className="fbcomp-addic">•••</span>আরও</button>
          </div>
        <div className="fbcomp-bottom">
          <button className="fbcomp-gallery" aria-label="গ্যালারি থেকে ছবি/ভিডিও"
            onClick={() => galleryRef.current?.click()}><Icon name="photo" size={24} /></button>
          <button className="fbcomp-next" disabled={uploading > 0 || !hasContent || (mode === 'reel' && !video)} onClick={next}>
            {uploading > 0 ? t(currentLang(), 'loading') : t(currentLang(), 'next')}</button>
        </div>
        <input ref={galleryRef} type="file" accept="image/*,video/*" multiple
          style={{ display: 'none' }} aria-label="গ্যালারি"
          onChange={(e) => { pickMedia(e.target.files); e.target.value = ''; }} />
      </div>

      {/* ---- Step 2: লেখা যোগ করুন ---- */}
      {step === 'text' && (
        <TextScreen caption={caption} setCaption={setCaption} title={title} setTitle={setTitle}
          hashtags={hashtags} setHashtags={setHashtags}
          showTitle={!!video} onBack={() => setStep('edit')} />)}

      {/* ---- Step 3: যাচাই / review ---- */}
      {step === 'review' && (
        <ReviewScreen me={me} mode={mode} caption={caption} title={title} media={media}
          metaLine={metaLine} audience={audience} setAudience={setAudience}
          aiLabel={aiLabel} setAiLabel={setAiLabel} music={music}
          groupCount={groupIds.length} busy={busy || uploading > 0}
          spreadOn={SPREAD_PLATFORMS.filter(([, , kinds]) => kinds.includes(contentKind))
            .filter(([id]) => spread[id]).length}
          hideApps={mode === 'story' || !!groupId || !!pageId}
          extras={{ bg, setBg, link, setLink, pollOn, setPollOn, pollQ, setPollQ,
            pollOpts, setPollOpts, draft, setDraft, scheduled, setScheduled,
            commentApproval, setCommentApproval, ageGate, setAgeGate, hasMedia: media.length > 0 }}
          openPanel={setPanel} openAudience={() => setAudSheet(true)} onBack={() => setStep('edit')} onPublish={publish} />)}

      {audSheet && (
        <AudienceSheet value={audience} includeIds={audInclude} excludeIds={audExclude}
          allowPrivate={mode !== 'story'}
          onClose={() => setAudSheet(false)}
          onDone={(v, inc, exc) => { setAudience(v); setAudInclude(inc); setAudExclude(exc); setAudSheet(false); }} />)}

      {/* ---- Panels (chips / review rows) ---- */}
      {panel && (
        <PanelScreen panel={panel} onClose={() => setPanel(null)}
          feeling={feeling} setFeeling={setFeeling}
          checkin={checkin} setCheckin={setCheckin}
          tagged={tagged} setTagged={setTagged}
          album={album} setAlbum={setAlbum}
          music={music} setMusic={setMusic}
          groupIds={groupIds} setGroupIds={setGroupIds} groupId={groupId}
          spread={spread} setSpread={setSpread} contentKind={contentKind} />)}
    </div>, document.body);
}

function TextScreen({ caption, setCaption, title, setTitle, hashtags, setHashtags, showTitle, onBack }: any) {
  const done = onBack;
  return (
    <div className="fbcomp-screen fbcomp-overlay">
      <div className="fbcomp-head">
        <span className="fbcomp-headsp" />
        <b>লেখা যোগ করুন</b>
        <button className="fbcomp-done" onClick={done}>সম্পন্ন</button>
      </div>
      <div className="fbcomp-body">
        {showTitle && <input className="fbcomp-titleinput" placeholder="শিরোনাম"
          value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}
        <textarea className="fbcomp-textarea"
          placeholder={showTitle ? 'Description (বর্ণনা) লিখুন…' : 'আপনার মন মতো লিখুন… হ্যাশট্যাগও দিন (#jagosimanto)'}
          value={caption} onChange={(e) => setCaption(e.target.value)} autoFocus={!showTitle} />
        {showTitle && <input className="fbcomp-titleinput" placeholder="হ্যাশট্যাগ (#jagosimanto #খবর)"
          value={hashtags} onChange={(e) => setHashtags(e.target.value)} aria-label="হ্যাশট্যাগ" />}
        <p className="muted">লেখা শেষ হলে উপরে <b>সম্পন্ন</b> চাপুন — আগের পর্দায় ফিরে যাবেন, তারপর পরের দিয়ে যাচাই করে পোস্ট করুন।</p>
      </div>
    </div>
  );
}

function ReviewScreen(props: any) {
  const { me, mode, caption, title, media, metaLine, audience, setAudience,
    aiLabel, setAiLabel, music, groupCount, spreadOn, hideApps, extras,
    openPanel, onBack, onPublish, busy } = props;
  const back = onBack;
  const row = (icon: string, label: string, sub: string, fn: () => void) => (
    <button className="fbcomp-row" onClick={fn}>
      <span className="fbcomp-rowic">{icon}</span>
      <span className="fbcomp-rowmain"><b>{label}</b>{sub && <span className="muted">{sub}</span>}</span>
      <span className="fbcomp-rowarrow">›</span>
    </button>
  );
  return (
    <div className="fbcomp-screen fbcomp-overlay">
      <div className="fbcomp-head">
        <button className="fbcomp-x" aria-label="ফিরে যান" onClick={back}>‹</button>
        <b>{mode === 'reel' ? 'নতুন রিল' : mode === 'story' ? 'নতুন স্টোরি' : 'নতুন পোস্ট'}</b>
        <span className="fbcomp-headsp" />
      </div>
      <div className="fbcomp-body">
        <div className="fbcomp-preview">
          <div className="fbcomp-who">
            <Avatar user={me} size={40} />
            <div style={{ minWidth: 0 }}><b>{me.name}</b>
              <div className="muted">এখনই{metaLine ? ' · ' + metaLine : ''}</div></div>
          </div>
          {title.trim() && <b className="fbcomp-prevtitle">{title}</b>}
          {caption.trim() && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{caption}</p>}
          {media.map((m: Media) => m.kind === 'video'
            ? <video key={m.url} className="fbcomp-prevmedia" src={m.preview} controls playsInline preload="metadata" />
            : <img key={m.url} className="fbcomp-prevmedia" src={m.preview} alt="" />)}
          {music && <div className="fbcomp-musicline">🎵 {music.label || 'নিজের গান'}
            <audio src={music.url} controls preload="none" /></div>}
          {aiLabel && <span className="pill">🤖 AI লেবেল</span>}
        </div>

        <div className="fbcomp-section">
          <div className="fbcomp-sechead">👁 দর্শক বাছুন</div>
          {row('👁', AUDIENCE_LABEL[audience] || audience,
            audience === 'public' ? 'সবাই দেখতে পাবেন।'
              : audience === 'close' ? 'শুধু আপনার ঘনিষ্ঠ বন্ধুরা দেখতে পাবেন।'
              : audience === 'friends' ? 'শুধু বন্ধুরা দেখতে পাবেন।'
              : audience === 'custom' ? 'শুধু বেছে নেওয়া বন্ধুরা দেখতে পাবেন।'
              : audience === 'exclude' ? 'বন্ধুরা দেখতে পাবেন, বেছে নেওয়া জন বাদে।'
              : 'শুধু আপনি দেখতে পাবেন।',
            props.openAudience)}
        </div>

        <div className="fbcomp-section">
          <div className="fbcomp-sechead">আরও শেয়ার করুন…</div>
          {mode !== 'story' && row('👨‍👩‍👧', 'গ্রুপ',
            groupCount ? groupCount + 'টি গ্রুপে শেয়ার হবে' : 'গ্রুপেও শেয়ার করুন', () => openPanel('groups'))}
          {!hideApps && row('🌍', 'অ্যাপস (বাইরে ছড়ানো)',
            spreadOn ? spreadOn + 'টি অ্যাপে যাবে' : 'কোনো অ্যাপে যাবে না — শুধু এখানে',
            () => openPanel('apps'))}
          {hideApps && mode !== 'story' && <p className="muted" style={{ padding: '4px 2px' }}>
            গ্রুপ/পেজের পোস্ট বাইরে ছড়ায় না — শুধু এখানেই থাকবে।</p>}
          {row('🎵', 'গান যোগ করুন',
            music ? (music.label || 'নিজের গান যোগ হয়েছে') : 'নিজের অডিও ফাইল দিন',
            () => openPanel('music'))}
          <div className="fbcomp-row fbcomp-ailabel">
            <span className="fbcomp-rowic">✨</span>
            <span className="fbcomp-rowmain"><b>AI লেবেল যোগ করুন</b>
              <span className="muted">AI দিয়ে তৈরি/সম্পাদিত বাস্তবসম্মত কনটেন্ট হলে এই লেবেল দিতে হয়।</span></span>
            <button role="switch" aria-checked={aiLabel} aria-label="AI লেবেল"
              className={'fbcomp-switch' + (aiLabel ? ' on' : '')}
              onClick={() => setAiLabel(!aiLabel)}><span /></button>
          </div>
        </div>

        {mode !== 'story' && <details className="fbcomp-section">
          <summary className="fbcomp-sechead" style={{ cursor: 'pointer' }}>➕ আরও অপশন</summary>
          {!extras.hasMedia && <div className="row" style={{ marginTop: 8 }}>
            <span className="muted">রঙিন পটভূমি:</span>
            {['', '#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00'].map((c) => (
              <button key={c || 'none'} type="button" onClick={() => extras.setBg(c)}
                style={{ width: 30, height: 30, borderRadius: '50%', background: c || 'var(--card)',
                  border: extras.bg === c ? '3px solid var(--accent)' : '1px solid var(--border)' }} />))}
          </div>}
          <input placeholder="🔗 লিংক (https://…)" value={extras.link}
            onChange={(e) => extras.setLink(e.target.value)} />
          <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={extras.pollOn}
            onChange={(e) => extras.setPollOn(e.target.checked)} /> 📊 ভোট যোগ করুন</label>
          {extras.pollOn && <><input placeholder="ভোটের প্রশ্ন" value={extras.pollQ}
              onChange={(e) => extras.setPollQ(e.target.value)} />
            <input placeholder="অপশনগুলো কমা দিয়ে (যেমন: হ্যাঁ, না)" value={extras.pollOpts}
              onChange={(e) => extras.setPollOpts(e.target.value)} /></>}
          <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={extras.draft}
            onChange={(e) => extras.setDraft(e.target.checked)} /> 📝 খসড়া হিসেবে সেভ করুন</label>
          <label className="muted">⏰ পরে প্রকাশের সময় (ঐচ্ছিক)</label>
          <input type="datetime-local" value={extras.scheduled}
            onChange={(e) => extras.setScheduled(e.target.value)} />
          <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={extras.commentApproval}
            onChange={(e) => extras.setCommentApproval(e.target.checked)} /> ⏳ মন্তব্য অনুমোদন লাগবে</label>
          <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={extras.ageGate}
            onChange={(e) => extras.setAgeGate(e.target.checked)} /> 🔞 শুধু প্রাপ্তবয়স্কদের জন্য (18+)</label>
        </details>}
      </div>
      <div className="fbcomp-bottom fbcomp-bottom-post">
        <button className="fbcomp-post" disabled={busy} onClick={onPublish}>
          {busy ? t(currentLang(), 'loading') : mode === 'story' ? 'স্টোরি দিন' : t(currentLang(), 'publish')}</button>
      </div>
    </div>
  );
}

function PanelScreen(props: any) {
  const { panel, onClose } = props;
  const close = onClose;
  const titles: Record<string, string> = {
    feeling: '😊 অনুভূতি/কাজ', location: '📍 জায়গা', people: '👥 মানুষ ট্যাগ করুন',
    album: '🖼 অ্যালবাম', music: '🎵 গান', groups: '👨‍👩‍👧 গ্রুপে শেয়ার', apps: '🌍 অ্যাপস (বাইরে ছড়ানো)',
  };
  return (
    <div className="fbcomp-screen fbcomp-overlay fbcomp-panel">
      <div className="fbcomp-head">
        <button className="fbcomp-x" aria-label="ফিরে যান" onClick={close}>‹</button>
        <b>{titles[panel]}</b>
        <button className="fbcomp-done" onClick={close}>সম্পন্ন</button>
      </div>
      <div className="fbcomp-body">
        {panel === 'feeling' && <FeelingPanel {...props} close={close} />}
        {panel === 'location' && <LocationPanel {...props} close={close} />}
        {panel === 'people' && <PeoplePanel {...props} />}
        {panel === 'album' && <AlbumPanel {...props} close={close} />}
        {panel === 'music' && <MusicPanel {...props} />}
        {panel === 'groups' && <GroupsPanel {...props} />}
        {panel === 'apps' && <AppsPanel {...props} />}
      </div>
    </div>
  );
}

function FeelingPanel({ feeling, setFeeling, close }: any) {
  const [custom, setCustom] = useState('');
  const [q, setQ] = useState('');
  return <div>
    <input className="fbsearch-pill" placeholder="🔎 অনুভূতি খুঁজুন…" value={q}
      onChange={(e) => setQ(e.target.value)} aria-label="অনুভূতি খুঁজুন" />
    <div className="fbcomp-feelgrid" style={{ marginTop: 12 }}>
      {FEELINGS.filter((f) => !q || f.includes(q)).map((f) => (
        <button key={f} className={'fbcomp-feel' + (feeling === f ? ' active' : '')}
          onClick={() => { setFeeling(feeling === f ? '' : f); close(); }}>{f}</button>))}
    </div>
    <div className="row" style={{ marginTop: 12 }}>
      <input placeholder="নিজের মতো লিখুন…" value={custom} onChange={(e) => setCustom(e.target.value)}
        style={{ flex: 1 }} />
      <button className="btn" disabled={!custom.trim()}
        onClick={() => { setFeeling(custom.trim()); close(); }}>দিন</button>
    </div>
    {feeling && <button className="btn grey" style={{ marginTop: 10 }}
      onClick={() => { setFeeling(''); close(); }}>অনুভূতি বাদ দিন</button>}
  </div>;
}

function LocationPanel({ checkin, setCheckin, close }: any) {
  const [text, setText] = useState(checkin || '');
  return <div>
    <div className="row">
      <input className="fbsearch-pill" placeholder="🔎 জায়গা খুঁজুন বা নাম লিখুন…" value={text} onChange={(e) => setText(e.target.value)}
        style={{ flex: 1 }} autoFocus />
      <button className="btn" disabled={!text.trim()}
        onClick={() => { setCheckin(text.trim()); close(); }}>দিন</button>
    </div>
    <div className="fbcomp-feelgrid" style={{ marginTop: 12 }}>
      {PLACES.filter((p) => !text || p.includes(text)).map((p) => (
        <button key={p} className={'fbcomp-feel' + (checkin === p ? ' active' : '')}
          onClick={() => { setCheckin(p); close(); }}>📍 {p}</button>))}
    </div>
    {checkin && <button className="btn grey" style={{ marginTop: 10 }}
      onClick={() => { setCheckin(''); close(); }}>জায়গা বাদ দিন</button>}
  </div>;
}

function PeoplePanel({ tagged, setTagged }: any) {
  const [friends, setFriends] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { api('/friends').then((r) => setFriends(r.friends || [])).catch((e) => { errMsg(e); setFriends([]); }); }, []);
  const toggle = (u: any) => setTagged(tagged.some((t: any) => t.id === u.id)
    ? tagged.filter((t: any) => t.id !== u.id) : [...tagged, { id: u.id, name: u.name }]);
  const shown = (friends || []).filter((u) => !q || u.name.toLowerCase().includes(q.toLowerCase()));
  return <div>
    <p className="muted">ট্যাগ করা বন্ধু পোস্টটি দেখতে পাবেন এবং খবর পাবেন।</p>
    <input className="fbsearch-pill" placeholder="🔎 বন্ধু খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="বন্ধু খুঁজুন" />
    {friends === null && <p className="muted">লোড হচ্ছে…</p>}
    {friends !== null && shown.length === 0 &&
      <p className="muted">কোনো বন্ধু পাওয়া যায়নি — আগে বন্ধু যোগ করুন।</p>}
    {shown.map((u) => (
      <label key={u.id} className="fbcomp-pickrow">
        <Avatar user={u} size={40} />
        <span style={{ flex: 1, minWidth: 0 }}><b>{u.name}</b></span>
        <input type="checkbox" style={{ width: 24, height: 24 }}
          checked={tagged.some((t: any) => t.id === u.id)} onChange={() => toggle(u)} />
      </label>))}
  </div>;
}

function AlbumPanel({ album, setAlbum, close }: any) {
  const [albums, setAlbums] = useState<any[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/albums').then((r) => setAlbums(r.albums || [])).catch((e) => { errMsg(e); setAlbums([]); });
  useEffect(() => { load(); }, []);
  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const r = await api('/albums', 'POST', { name: name.trim() });
      setAlbum({ id: r.album.id, name: r.album.name });
      toast('অ্যালবাম তৈরি হয়েছে ✅'); close();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <p className="muted">ছবি/পোস্টটি কোন অ্যালবামে যাবে বেছে নিন, অথবা নতুন অ্যালবাম বানান।</p>
    <div className="row">
      <input placeholder="নতুন অ্যালবামের নাম…" value={name} onChange={(e) => setName(e.target.value)}
        style={{ flex: 1 }} />
      <button className="btn" disabled={busy || !name.trim()} onClick={create}>➕ বানান</button>
    </div>
    {albums === null && <p className="muted">লোড হচ্ছে…</p>}
    {albums !== null && albums.length === 0 && <p className="muted">এখনো কোনো অ্যালবাম নেই।</p>}
    {(albums || []).map((a) => (
      <button key={a.id} className="fbcomp-pickrow fbcomp-pickbtn"
        onClick={() => { setAlbum({ id: a.id, name: a.name }); close(); }}>
        <span style={{ fontSize: 26 }}>🖼</span>
        <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}><b>{a.name}</b>
          <span className="muted" style={{ display: 'block' }}>{a.post_count || 0}টি পোস্ট</span></span>
        {album?.id === a.id && <span>✅</span>}
      </button>))}
    {album && <button className="btn grey" style={{ marginTop: 10 }}
      onClick={() => { setAlbum(null); close(); }}>অ্যালবাম বাদ দিন</button>}
  </div>;
}

function MusicPanel({ music, setMusic }: any) {
  const [label, setLabel] = useState(music?.label || '');
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await uploadFile(file);
      setMusic({ url: r.url, label: label.trim() || file.name.replace(/\.[^.]+$/, '') });
      toast('গান যোগ হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };
  return <div>
    <p className="muted">ফেসবুকের মতো লাইসেন্স করা গানের লাইব্রেরি আমাদের নেই — সেটা টাকা/লাইসেন্স লাগে।
      নিজের অডিও ফাইল (mp3/m4a) দিলে পোস্টে গান হিসেবে বাজবে।</p>
    <input placeholder="গানের নাম (ঐচ্ছিক)" value={label}
      onChange={(e) => { setLabel(e.target.value);
        if (music) setMusic({ ...music, label: e.target.value }); }} />
    <label className="btn" style={{ display: 'inline-block', marginTop: 8 }}>
      {busy ? 'আপলোড হচ্ছে…' : '🎵 অডিও ফাইল বেছে নিন'}
      <input type="file" accept="audio/*" style={{ display: 'none' }} disabled={busy}
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
    {music && <div style={{ marginTop: 14 }}>
      <b>🎵 {music.label || 'নিজের গান'}</b>
      <audio src={music.url} controls preload="none" style={{ width: '100%', marginTop: 6 }} />
      <button className="btn grey" style={{ marginTop: 8 }} onClick={() => setMusic(null)}>গান বাদ দিন</button>
    </div>}
  </div>;
}

function GroupsPanel({ groupIds, setGroupIds, groupId }: any) {
  const [groups, setGroups] = useState<any[] | null>(null);
  useEffect(() => {
    api('/groups').then((r) => setGroups((r.groups || []).filter((g: any) => g.joined)))
      .catch((e) => { errMsg(e); setGroups([]); });
  }, []);
  const toggle = (id: number) => setGroupIds(groupIds.includes(id)
    ? groupIds.filter((g: number) => g !== id) : [...groupIds, id]);
  return <div>
    <p className="muted">পোস্টটি নিজের ফিডের পাশাপাশি বেছে নেওয়া গ্রুপেও শেয়ার হবে।</p>
    {groups === null && <p className="muted">লোড হচ্ছে…</p>}
    {groups !== null && groups.length === 0 &&
      <p className="muted">আপনি এখনো কোনো গ্রুপে যোগ দেননি।</p>}
    {(groups || []).map((g) => (
      <label key={g.id} className="fbcomp-pickrow">
        <span style={{ fontSize: 26 }}>👨‍👩‍👧</span>
        <span style={{ flex: 1, minWidth: 0 }}><b>{g.name}</b>
          {g.id === groupId && <span className="muted" style={{ display: 'block' }}>এই গ্রুপেই পোস্ট হচ্ছে</span>}</span>
        <input type="checkbox" style={{ width: 24, height: 24 }} disabled={g.id === groupId}
          checked={g.id === groupId || groupIds.includes(g.id)} onChange={() => toggle(g.id)} />
      </label>))}
  </div>;
}

function AppsPanel({ spread, setSpread, contentKind }: any) {
  const fitting = SPREAD_PLATFORMS.filter(([, , kinds]) => kinds.includes(contentKind));
  return <div>
    <p className="muted">চালু থাকলে জাগো সীমান্তের ওই অ্যাকাউন্টেও প্রকাশ হবে (আপনার নামসহ);
      বন্ধ থাকলে শুধু এখানে। সাধারণ ব্যবহারকারীর পোস্ট মালিকের অনুমতির পর বাইরে যাবে।
      দর্শক Public না হলে বাইরে যাবে না।</p>
    {fitting.map(([id, label]) => (
      <label key={id} className="fbcomp-pickrow">
        <span style={{ flex: 1, minWidth: 0 }}><b>{label}</b></span>
        <input type="checkbox" style={{ width: 24, height: 24 }} checked={!!spread[id]}
          onChange={(e) => {
            setSpread({ ...spread, [id]: e.target.checked });
            localStorage.setItem('js_spread_' + id, e.target.checked ? '1' : '0');
            if (id === 'facebook') localStorage.setItem('js_fb_crosspost', e.target.checked ? '1' : '0');
          }} />
      </label>))}
  </div>;
}
