import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, uploadFile, User } from './api';
import { Avatar, SPREAD_PLATFORMS, toast, errMsg } from './components';
import { AudienceSheet, AUDIENCE_LABEL, startUploadProgress } from './fbsheets';
import { useBackStack } from './nav';
import { currentLang, t } from './i18n';

/* Reel creation, 3 steps like the notes (Business Suite flow):
   1 Add video (9:16, 3–90 seconds, dashed box, phone preview)
   2 Edit (trim / text / sticker / own audio / captions)
   3 Share (caption, audience, schedule, blue Publish)
   Step rail on the left (top on phone), Previous/Next at the bottom.
   Trim/text/sticker are real: trim_start/trim_end + captions are stored
   on the post and the player honours them; own audio is music_url. */

const STICKERS = ['❤️', '🔥', '🌸', '😂', '😮', '👏', '⭐', '🎉', '🕌', '🇧🇩', '📣', '✅'];
const spreadDefault = () => Object.fromEntries(SPREAD_PLATFORMS
  .filter(([, , kinds]) => kinds.includes('reel'))
  .map(([id]) => [id, localStorage.getItem('js_spread_' + id) !== '0'
    && !(id === 'facebook' && localStorage.getItem('js_fb_crosspost') === '0')]));

export function ReelCreator({ me, onClose, onDone }: {
  me: User; onClose: () => void; onDone: () => void;
}) {
  const lang = currentLang();
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [dims, setDims] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [overlayText, setOverlayText] = useState('');
  const [sticker, setSticker] = useState('');
  const [overlayPos, setOverlayPos] = useState('bottom');
  const [music, setMusic] = useState<{ url: string; label: string } | null>(null);
  const [caption, setCaption] = useState('');
  const [title, setTitle] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [audience, setAudience] = useState('public');
  const [audInclude, setAudInclude] = useState<number[]>([]);
  const [audExclude, setAudExclude] = useState<number[]>([]);
  const [audSheet, setAudSheet] = useState(false);
  const [scheduled, setScheduled] = useState('');
  const [spread, setSpread] = useState<any>(spreadDefault);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const consume = useBackStack(() => {
    if (audSheet) { setAudSheet(false); return true; }
    if (step > 1) { setStep(step - 1); return true; }
    onClose(); return false;
  });
  const closeAll = () => { consume(); onClose(); };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const segment = Math.max(0, (trimEnd || duration) - trimStart);
  const vertical = (() => {
    const [w, h] = dims.split('×').map(Number);
    return w && h ? h >= w : true;
  })();

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith('video/')) { toast('রিলের জন্য ভিডিও ফাইল বেছে নিন'); return; }
    setFile(f); setMediaUrl(''); setDuration(0); setDims('');
    setPreview(URL.createObjectURL(f));
    setUploading(true);
    try {
      const r = await uploadFile(f);
      setMediaUrl(r.url);
      toast('ভিডিও আপলোড হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setUploading(false);
  };
  const onMeta = () => {
    const v = videoRef.current; if (!v) return;
    const d = Number.isFinite(v.duration) ? v.duration : 0;
    setDuration(d);
    setDims(v.videoWidth + '×' + v.videoHeight);
    setTrimStart(0);
    setTrimEnd(d > 90 ? 90 : Math.floor(d * 10) / 10);
  };
  const pickAudio = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const r = await uploadFile(f);
      setMusic({ url: r.url, label: f.name.replace(/\.[^.]+$/, '') });
      toast('গান যোগ হয়েছে ✅');
    } catch (e) { errMsg(e); }
    setBusy(false);
  };

  const next = () => {
    if (step === 1) {
      if (!file) { toast('আগে রিলের ভিডিও দিন'); fileRef.current?.click(); return; }
      if (uploading) { toast('আপলোড শেষ হওয়া পর্যন্ত অপেক্ষা করুন'); return; }
      if (!mediaUrl) { toast('ভিডিও আপলোড হয়নি — আবার বেছে নিন'); return; }
    }
    if (step === 2 && segment > 0 && segment < 3) {
      toast('রিল কমপক্ষে ৩ সেকেন্ড হতে হবে — ট্রিম বাড়ান'); return;
    }
    if (step === 2 && segment > 90) {
      toast('রিল সর্বোচ্চ ৯০ সেকেন্ড — ট্রিম করে ছোট করুন'); return;
    }
    setStep(Math.min(3, step + 1));
  };

  const publish = async () => {
    if (busy || uploading || !mediaUrl) return;
    if (segment > 0 && (segment < 3 || segment > 90)) {
      toast('রিল ৩–৯০ সেকেন্ডের মধ্যে হতে হবে'); setStep(2); return;
    }
    setBusy(true);
    const label = title.trim() || caption.trim().split('\n')[0].slice(0, 80) || 'রিল';
    const progress = startUploadProgress(label);
    const tagSet = new Set<string>();
    for (const x of [...(caption.match(/#[^\s#]+/g) || []),
      ...hashtags.split(/[\s,]+/).filter(Boolean).map((x) => x.startsWith('#') ? x : '#' + x)])
      tagSet.add(x);
    const overlay = [sticker, overlayText.trim()].filter(Boolean).join(' ');
    try {
      const r = await api('/posts', 'POST', {
        type: 'reel',
        title: title.trim() || caption.trim().split('\n')[0].slice(0, 120),
        description: caption.trim(),
        hashtags: [...tagSet].join(' '),
        media_url: mediaUrl, media_kind: 'video',
        audience, audience_include_ids: audInclude, audience_exclude_ids: audExclude,
        trim_start: trimStart || undefined,
        trim_end: trimEnd && duration && trimEnd < duration ? trimEnd : undefined,
        captions: overlay,
        music_url: music?.url || '', music_label: music?.label || '',
        scheduled_at: scheduled || undefined,
        spread,
      });
      progress.finishing();
      toast(r.note || (scheduled ? 'রিল সময়মতো প্রকাশ হবে ✅' : 'রিল প্রকাশ হয়েছে ✅'));
      window.dispatchEvent(new CustomEvent('js-feed-reload'));
      consume(); onDone();
    } catch (e) {
      progress.failed();
      errMsg(e);
    }
    setBusy(false);
  };

  const steps: [number, string, string][] = [
    [1, '🎬', t(lang, 'addVideo')],
    [2, '✂️', t(lang, 'edit')],
    [3, '↗', t(lang, 'shareStep')],
  ];
  const phone = (
    <div className="reelcreate-phone" aria-label="ফোন প্রিভিউ">
      <div className="reelcreate-screen">
        {preview
          ? <video ref={videoRef} src={preview} controls playsInline loop
              preload="metadata" onLoadedMetadata={onMeta} />
          : <div className="reelcreate-empty">
              <span style={{ fontSize: 44 }}>🎬</span>
              <b>9:16</b>
              <span>ভিডিও দিলে এখানে<br />ফোনের মতো দেখাবে</span>
            </div>}
        {(overlayText.trim() || sticker) && (
          <div className={'reelcreate-overlay pos-' + overlayPos}>
            {sticker && <span style={{ fontSize: 34 }}>{sticker}</span>}
            {overlayText.trim() && <b>{overlayText.trim()}</b>}
          </div>)}
        <div className="reelcreate-phonefoot">
          <Avatar user={me} size={30} />
          <span style={{ minWidth: 0 }}>
            <b>{me.name}</b>
            {(title.trim() || caption.trim()) &&
              <span>{title.trim() || caption.trim().split('\n')[0]}</span>}
            {hashtags.trim() && <span>{hashtags.trim()}</span>}
          </span>
        </div>
      </div>
    </div>
  );

  return createPortal(
    <div className="fbcomp reelcreate-shell" role="dialog" aria-label={t(lang, 'newReel')}>
      <div className="fbcomp-screen">
        <div className="fbcomp-head">
          <button className="fbcomp-x" aria-label={t(lang, 'close')} onClick={closeAll}>✕</button>
          <b>{t(lang, 'newReel')}</b>
          <span className="fbcomp-headsp" />
        </div>
        <div className="reelcreate-layout">
          <nav className="reelcreate-rail" aria-label="রিল বানানোর ধাপ">
            {steps.map(([n, icon, label]) => (
              <button key={n} type="button"
                className={'reelcreate-step' + (step === n ? ' active' : step > n ? ' done' : '')}
                aria-current={step === n ? 'step' : undefined}
                onClick={() => { if (n < step) setStep(n); }}>
                <span className="reelcreate-stepic">{step > n ? '✓' : icon}</span>
                <span><b>{n}. {label}</b>
                  <span className="muted">
                    {n === 1 ? '9:16 · ৩–৯০ সেকেন্ড'
                      : n === 2 ? 'ট্রিম · লেখা · স্টিকার · গান'
                      : 'ক্যাপশন · দর্শক · সময়'}
                  </span></span>
              </button>))}
          </nav>

          <div className="reelcreate-main">
            {step === 1 && <div>
              <h3 className="reelcreate-h">১. {t(lang, 'addVideo')}</h3>
              <button type="button" className="reelcreate-drop"
                onClick={() => fileRef.current?.click()}>
                <span style={{ fontSize: 46 }}>🎬</span>
                <b>{file ? 'অন্য ভিডিও বেছে নিন' : 'ভিডিও বেছে নিন'}</b>
                <span className="muted">
                  চাপ দিলে ফোনের গ্যালারি খুলবে<br />
                  লম্বা ভিডিও (9:16) সবচেয়ে ভালো · ৩–৯০ সেকেন্ড · সর্বোচ্চ 200MB
                </span>
              </button>
              <input ref={fileRef} type="file" accept="video/*"
                style={{ display: 'none' }} aria-label="রিলের ভিডিও"
                onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
              {uploading && <p className="fbcomp-uploading">⏳ ভিডিও আপলোড হচ্ছে…</p>}
              {file && <div className="card" style={{ marginTop: 12 }}>
                <b>{file.name}</b>
                <div className="muted">
                  {(file.size / 1024 / 1024).toFixed(1)} MB
                  {dims ? ' · ' + dims : ''}
                  {duration ? ' · ' + Math.round(duration) + ' সেকেন্ড' : ''}
                  {mediaUrl ? ' · আপলোড হয়েছে ✅' : ''}
                </div>
                {duration > 90 &&
                  <p className="muted">⚠️ ভিডিও ৯০ সেকেন্ডের বেশি — পরের ধাপে ট্রিম করে ৯০ সেকেন্ডের মধ্যে আনতে হবে।</p>}
                {duration > 0 && duration < 3 &&
                  <p className="muted">⚠️ ভিডিও ৩ সেকেন্ডের কম — রিল কমপক্ষে ৩ সেকেন্ড হতে হবে।</p>}
                {dims && !vertical &&
                  <p className="muted">⚠️ ভিডিওটা লম্বা (9:16) নয় — রিলে পাশে ফাঁকা জায়গা দেখাতে পারে।</p>}
              </div>}
            </div>}

            {step === 2 && <div>
              <h3 className="reelcreate-h">২. {t(lang, 'edit')}</h3>
              <label className="fb-fieldlabel">✂️ ট্রিম — শুরু (সেকেন্ড): {trimStart}</label>
              <input type="range" min={0} max={Math.max(0, Math.floor(duration))}
                step={0.5} value={trimStart} aria-label="ট্রিম শুরু"
                onChange={(e) => setTrimStart(Math.min(Number(e.target.value), trimEnd || duration))} />
              <label className="fb-fieldlabel">✂️ ট্রিম — শেষ (সেকেন্ড): {trimEnd || Math.round(duration)}</label>
              <input type="range" min={0} max={Math.max(0, Math.ceil(duration))}
                step={0.5} value={trimEnd || duration} aria-label="ট্রিম শেষ"
                onChange={(e) => setTrimEnd(Math.max(Number(e.target.value), trimStart))} />
              <p className="muted">রিলের দৈর্ঘ্য হবে <b>{segment.toFixed(1)} সেকেন্ড</b> (৩–৯০ সেকেন্ড হতে হবে)।</p>

              <label className="fb-fieldlabel">✏️ ভিডিওর উপর লেখা</label>
              <input placeholder="লেখা লিখুন… (যেমন: উখিয়া সীমান্ত)" value={overlayText}
                onChange={(e) => setOverlayText(e.target.value)} />
              <div className="row" style={{ marginTop: 8 }}>
                {([['top', 'উপরে'], ['middle', 'মাঝখানে'], ['bottom', 'নিচে']] as const).map(([v, label]) => (
                  <button key={v} type="button"
                    className={'fbcomp-chip' + (overlayPos === v ? ' active' : '')}
                    onClick={() => setOverlayPos(v)}>{label}</button>))}
              </div>

              <label className="fb-fieldlabel">😊 স্টিকার</label>
              <div className="reelcreate-stickers">
                {STICKERS.map((s) => (
                  <button key={s} type="button" aria-label={'স্টিকার ' + s}
                    className={'reelcreate-sticker' + (sticker === s ? ' active' : '')}
                    onClick={() => setSticker(sticker === s ? '' : s)}>{s}</button>))}
              </div>

              <label className="fb-fieldlabel">🎵 গান (নিজের অডিও)</label>
              <p className="muted">লাইসেন্স করা গানের লাইব্রেরি আমাদের নেই — নিজের অডিও ফাইল দিলে রিলের সাথে বাজবে।</p>
              <label className="btn grey" style={{ display: 'inline-block' }}>
                {busy ? 'আপলোড হচ্ছে…' : '🎵 অডিও ফাইল বেছে নিন'}
                <input type="file" accept="audio/*" style={{ display: 'none' }} disabled={busy}
                  onChange={(e) => { pickAudio(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              {music && <div style={{ marginTop: 10 }}>
                <b>🎵 {music.label}</b>
                <audio src={music.url} controls preload="none" style={{ width: '100%', marginTop: 6 }} />
                <button className="btn small grey" onClick={() => setMusic(null)}>গান বাদ দিন</button>
              </div>}
            </div>}

            {step === 3 && <div>
              <h3 className="reelcreate-h">৩. {t(lang, 'shareStep')}</h3>
              <label className="fb-fieldlabel">{t(lang, 'title')}</label>
              <input placeholder="Title (শিরোনাম)" value={title}
                onChange={(e) => setTitle(e.target.value)} />
              <label className="fb-fieldlabel">{t(lang, 'caption')}</label>
              <textarea placeholder="ক্যাপশন / Description লিখুন…"
                value={caption} onChange={(e) => setCaption(e.target.value)} rows={4} />
              <label className="fb-fieldlabel">{t(lang, 'hashtags')}</label>
              <input placeholder="Hashtag (#jagosimanto #খবর)" value={hashtags}
                onChange={(e) => setHashtags(e.target.value)} />
              <label className="fb-fieldlabel">👁 {t(lang, 'chooseAudience')}</label>
              <button type="button" className="fb-privacyrow" onClick={() => setAudSheet(true)}>
                <span className="fb-setic">👁</span>
                <span style={{ flex: 1 }}>{AUDIENCE_LABEL[audience] || audience}</span>
                <span className="fb-chev">›</span>
              </button>
              <label className="fb-fieldlabel">⏰ {t(lang, 'schedule')} (ঐচ্ছিক)</label>
              <input type="datetime-local" value={scheduled} aria-label="প্রকাশের সময়"
                onChange={(e) => setScheduled(e.target.value)} />
              <label className="fb-fieldlabel">🌍 বাইরে ছড়ানো</label>
              {SPREAD_PLATFORMS.filter(([, , kinds]) => kinds.includes('reel')).map(([id, label]) => (
                <label key={id} className="fbcomp-pickrow">
                  <span style={{ flex: 1, minWidth: 0 }}><b>{label}</b></span>
                  <input type="checkbox" style={{ width: 24, height: 24 }} checked={!!spread[id]}
                    onChange={(e) => {
                      setSpread({ ...spread, [id]: e.target.checked });
                      localStorage.setItem('js_spread_' + id, e.target.checked ? '1' : '0');
                      if (id === 'facebook')
                        localStorage.setItem('js_fb_crosspost', e.target.checked ? '1' : '0');
                    }} />
                </label>))}
              <p className="muted">দর্শক Public না হলে বাইরে যাবে না। সাধারণ ব্যবহারকারীর রিল মালিকের অনুমতির পর বাইরে যাবে।</p>
            </div>}
          </div>

          <aside className="reelcreate-preview">{phone}</aside>
        </div>
        <div className="fbcomp-bottom reelcreate-bottom">
          <button className="btn grey" disabled={step === 1}
            onClick={() => setStep(step - 1)}>{t(lang, 'previous')}</button>
          {step < 3
            ? <button className="fbcomp-next" disabled={uploading} onClick={next}>
                {uploading ? 'আপলোড হচ্ছে…' : t(lang, 'next')}</button>
            : <button className="fbcomp-next" disabled={busy || uploading || !mediaUrl}
                onClick={publish}>
                {busy ? 'অপেক্ষা করুন…' : scheduled ? t(lang, 'schedule') : t(lang, 'publishReel')}
              </button>}
        </div>
      </div>
      {audSheet && (
        <AudienceSheet value={audience} includeIds={audInclude} excludeIds={audExclude}
          onClose={() => setAudSheet(false)}
          onDone={(v, inc, exc) => {
            setAudience(v); setAudInclude(inc); setAudExclude(exc); setAudSheet(false);
          }} />)}
    </div>, document.body);
}
