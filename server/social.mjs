// Jago Simanta — unified multi-platform spread system.
// One switch list per upload, one owner-approval queue, one outbox ledger
// (social_outbox, one row per post+platform). Facebook keeps its existing
// worker/ledger columns (fb_*) and is mirrored into the unified view;
// dedupe by fb_post_id is unchanged. Every other platform worker is
// env-config only: unconfigured => row stays 'pending' with an honest
// "চাবি বসানো বাকি" note, never marked posted without a real external id.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fbConfig, FB_PAGE_URL, SITE_URL } from './facebook.mjs';

export const PLATFORMS = [
  { id: 'facebook', label: '📘 ফেসবুক পেজ', types: ['text', 'photo', 'video', 'reel', 'news'] },
  { id: 'youtube', label: '📺 ইউটিউব', types: ['video', 'reel'] },
  { id: 'tiktok', label: '🎵 টিকটক', types: ['video', 'reel'] },
  { id: 'instagram', label: '📸 ইনস্টাগ্রাম', types: ['photo', 'video', 'reel'] },
  { id: 'threads', label: '🧵 থ্রেডস', types: ['text', 'photo', 'video', 'reel', 'news'] },
  { id: 'telegram', label: '✈️ টেলিগ্রাম চ্যানেল', types: ['text', 'photo', 'video', 'reel', 'news'] },
  { id: 'pinterest', label: '📌 পিন্টারেস্ট', types: ['photo', 'news'] },
  { id: 'linkedin', label: '💼 লিংকডইন পেজ', types: ['text', 'photo', 'video', 'reel', 'news'] },
];
// Platforms with no public posting API — listed honestly, never faked.
export const NO_API_PLATFORMS = [
  { id: 'x', label: '𝕏 X (টুইটার)',
    reason: 'ফ্রিতে সরাসরি পাঠানোর দরজা প্রায় বন্ধ — X API ফ্রি টিয়ারে মাসে মাত্র প্রায় ৫০০ পোস্টের সীমা আর ডেভেলপার অনুমোদন লাগে; কাজের মতো ব্যবহার পেইড টিয়ার ছাড়া হয় না। মালিকের সিদ্ধান্তে (শুধু ফ্রি দরজা) X রাখা হয়নি।' },
  { id: 'whatsapp_channel', label: '💬 হোয়াটসঅ্যাপ চ্যানেল',
    reason: 'সরাসরি পাঠানোর ব্যবস্থা নেই — WhatsApp Channel-এ বাইরের অ্যাপ থেকে পোস্ট করার কোনো পাবলিক API Meta দেয়নি; শুধু চ্যানেল অ্যাডমিন নিজে অ্যাপ থেকে পোস্ট করতে পারেন।' },
  { id: 'snapchat', label: '👻 স্ন্যাপচ্যাট',
    reason: 'সরাসরি পাঠানোর ব্যবস্থা নেই — Snapchat-এর API শুধু বিজ্ঞাপন ও ব্যবহারকারীর নিজের হাতে শেয়ার (Creative Kit) পর্যন্ত; সার্ভার থেকে অটো পোস্ট করা যায় না।' },
];
export const platformFits = (platform, type) =>
  PLATFORMS.some((p) => p.id === platform && p.types.includes(type));

const envOf = (env, keys) => Object.fromEntries(keys.map((k) => [k, String(env[k] || '').trim()]));
export function platformConfig(platform, env = process.env) {
  switch (platform) {
    case 'facebook': { const c = fbConfig(env); return { configured: c.configured, vars: ['FB_PAGE_ID', 'FB_PAGE_ACCESS_TOKEN'] }; }
    case 'youtube': { const v = envOf(env, ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN']);
      return { configured: !!(v.YT_CLIENT_ID && v.YT_CLIENT_SECRET && v.YT_REFRESH_TOKEN), vars: Object.keys(v), ...v }; }
    case 'tiktok': { const v = envOf(env, ['TIKTOK_ACCESS_TOKEN']);
      return { configured: !!v.TIKTOK_ACCESS_TOKEN, vars: ['TIKTOK_ACCESS_TOKEN', 'TIKTOK_PRIVACY_LEVEL (ঐচ্ছিক)'],
        privacy: String(env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY').trim() || 'SELF_ONLY', ...v }; }
    case 'instagram': { const v = envOf(env, ['IG_USER_ID', 'IG_ACCESS_TOKEN']);
      return { configured: !!(v.IG_USER_ID && v.IG_ACCESS_TOKEN), vars: Object.keys(v), ...v }; }
    case 'threads': { const v = envOf(env, ['THREADS_USER_ID', 'THREADS_ACCESS_TOKEN']);
      return { configured: !!(v.THREADS_USER_ID && v.THREADS_ACCESS_TOKEN), vars: Object.keys(v), ...v }; }
    case 'telegram': { const v = envOf(env, ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID']);
      return { configured: !!(v.TELEGRAM_BOT_TOKEN && v.TELEGRAM_CHAT_ID), vars: Object.keys(v), ...v }; }
    case 'pinterest': { const v = envOf(env, ['PINTEREST_ACCESS_TOKEN', 'PINTEREST_BOARD_ID']);
      return { configured: !!(v.PINTEREST_ACCESS_TOKEN && v.PINTEREST_BOARD_ID), vars: Object.keys(v), ...v }; }
    case 'linkedin': { const v = envOf(env, ['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_ORG_ID']);
      return { configured: !!(v.LINKEDIN_ACCESS_TOKEN && v.LINKEDIN_ORG_ID), vars: Object.keys(v), ...v }; }
    default: return { configured: false, vars: [] };
  }
}

const abs = (u, siteUrl) => {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/')) return siteUrl.replace(/\/$/, '') + s;
  return '';
};
export const isVideoPost = (p) => p.type === 'video' || p.type === 'reel' || p.media_kind === 'video';

// Outgoing caption: content + uploader credit + site link + follow line.
export function buildCaption(post, { siteUrl = SITE_URL, max = 2200 } = {}) {
  const lines = [];
  if (post.type === 'news') {
    if (post.headline) lines.push(post.headline);
    if (post.place) lines.push('📍 ' + post.place);
    if (post.body) lines.push(post.body.slice(0, 1500));
  } else if (post.type === 'video' || post.type === 'reel') {
    if (post.title) lines.push(post.title);
    if (post.description) lines.push(post.description.slice(0, 1500));
    if (post.hashtags) lines.push(post.hashtags);
  } else {
    if (post.body) lines.push(post.body.slice(0, 2000));
    if (post.hashtags) lines.push(post.hashtags);
  }
  if (post.author_name) lines.push('আপলোড করেছেন: ' + post.author_name);
  lines.push('👉 জাগো সীমান্তে দেখুন: ' + siteUrl);
  lines.push('👍 জাগো সীমান্ত ফেসবুক ফলো করুন: ' + FB_PAGE_URL);
  return lines.filter(Boolean).join('\n\n').slice(0, max);
}
export const postTitle = (post) =>
  (post.title || post.headline || (post.body || '').slice(0, 80) || 'জাগো সীমান্ত').slice(0, 100);
export const parseTags = (post) =>
  [...new Set([...String(post.hashtags || '').matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu)].map((m) => m[1]))].slice(0, 15);

async function fetchJson(fetchImpl, url, opts = {}) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(60000), ...opts });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}
function apiError(name, res, data) {
  const msg = data?.error?.message || data?.error_description || data?.message
    || data?.errors?.[0]?.message || data?.detail || JSON.stringify(data).slice(0, 200);
  return new Error(`${name} ${res.status}: ${msg}`);
}

export function createSocialWorker({ q, one, run, fetchImpl = fetch, env = process.env,
  siteUrl = SITE_URL, uploadDir = '', fbWorker = null, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const cfg = (platform) => platformConfig(platform, env);

  // ---- ledger helpers ----
  function syncFacebookRow(post) {
    if (!post.fb_crosspost) return;
    run(`INSERT INTO social_outbox(post_id,platform,status,external_id,external_url,error,attempts,last_attempt_at,posted_at)
      VALUES(?,?,?,?,?,?,?,?,?)
      ON CONFLICT(post_id,platform) DO UPDATE SET status=excluded.status,
        external_id=excluded.external_id, external_url=excluded.external_url,
        error=excluded.error, attempts=excluded.attempts,
        last_attempt_at=excluded.last_attempt_at, posted_at=excluded.posted_at`,
      post.id, 'facebook', post.fb_status, post.fb_post_id || '',
      post.fb_post_id ? 'https://www.facebook.com/' + post.fb_post_id : '',
      post.fb_error || '', post.fb_attempts || 0, post.fb_last_attempt_at || '', post.fb_posted_at || '');
  }
  function syncAllFacebook() {
    for (const p of q('SELECT * FROM posts WHERE fb_crosspost=1')) syncFacebookRow(p);
  }

  // Create outbox rows for chosen platforms at upload time.
  // staff => 'pending' (skip approval); audience => 'pending_approval'.
  function enqueue(post, platforms, { staff }) {
    const chosen = [...new Set(platforms)].filter((pl) => platformFits(pl, post.type));
    const status = staff ? 'pending' : 'pending_approval';
    for (const pl of chosen) {
      run(`INSERT INTO social_outbox(post_id,platform,status) VALUES(?,?,?)
        ON CONFLICT(post_id,platform) DO NOTHING`, post.id, pl, status);
    }
    if (chosen.includes('facebook')) {
      run('UPDATE posts SET fb_crosspost=1, fb_status=? WHERE id=?', status, post.id);
      syncFacebookRow(one('SELECT * FROM posts WHERE id=?', post.id));
    }
    return chosen;
  }

  function approvalQueue() {
    return q(`SELECT p.id post_id, p.type, p.headline, p.title, p.body, p.media_url, p.media_kind,
        p.created_at, u.name author_name,
        GROUP_CONCAT(o.platform) platforms
      FROM social_outbox o JOIN posts p ON p.id=o.post_id JOIN users u ON u.id=p.author_id
      WHERE o.status='pending_approval' AND p.status='active'
      GROUP BY p.id ORDER BY p.id DESC LIMIT 100`)
      .map((r) => ({ ...r, platforms: String(r.platforms || '').split(',').filter(Boolean),
        platform_labels: String(r.platforms || '').split(',').filter(Boolean)
          .map((id) => PLATFORMS.find((p) => p.id === id)?.label || id) }));
  }

  async function decide(postId, approve, adminId) {
    const rows = q("SELECT * FROM social_outbox WHERE post_id=? AND status='pending_approval'", postId);
    if (!rows.length) return { ok: false, note: 'অনুমতির অপেক্ষায় এমন আইটেম নেই' };
    if (approve) {
      run("UPDATE social_outbox SET status='pending', approved_by=?, approved_at=? WHERE post_id=? AND status='pending_approval'",
        adminId, new Date().toISOString(), postId);
      run("UPDATE posts SET fb_status='pending' WHERE id=? AND fb_status='pending_approval'", postId);
    } else {
      run("UPDATE social_outbox SET status='rejected', approved_by=?, approved_at=? WHERE post_id=? AND status='pending_approval'",
        adminId, new Date().toISOString(), postId);
      run("UPDATE posts SET fb_status='rejected' WHERE id=? AND fb_status='pending_approval'", postId);
    }
    const post = one('SELECT * FROM posts WHERE id=?', postId);
    if (post) syncFacebookRow(post);
    if (approve) await processAll().catch(() => {});
    return { ok: true, platforms: rows.map((r) => r.platform) };
  }

  // ---- media bytes (YouTube/X upload from our uploads dir or public URL) ----
  async function mediaBytes(post) {
    const url = String(post.media_url || '');
    if (url.startsWith('/uploads/') && uploadDir) {
      const file = path.join(uploadDir, path.basename(url));
      if (fs.existsSync(file)) return fs.readFileSync(file);
    }
    const pub = abs(url, siteUrl);
    if (!pub) throw new Error('মিডিয়া ফাইল পাওয়া যায়নি');
    const res = await fetchImpl(pub, { signal: AbortSignal.timeout(120000) });
    if (!res.ok) throw new Error('মিডিয়া ডাউনলোড ব্যর্থ: ' + res.status);
    return Buffer.from(await res.arrayBuffer());
  }
  const mimeOf = (post) => {
    const ext = String(post.media_url || '').split('.').pop().toLowerCase();
    return { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[ext]
      || (isVideoPost(post) ? 'video/mp4' : 'image/jpeg');
  };

  // ---- platform senders: return {external_id, external_url} or throw ----
  async function sendYoutube(post, c) {
    const tok = await fetchJson(fetchImpl, 'https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: c.YT_CLIENT_ID, client_secret: c.YT_CLIENT_SECRET,
        refresh_token: c.YT_REFRESH_TOKEN, grant_type: 'refresh_token' }).toString(),
    });
    if (!tok.res.ok || !tok.data.access_token) throw apiError('YouTube token', tok.res, tok.data);
    const bytes = await mediaBytes(post);
    const init = await fetchImpl(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + tok.data.access_token, 'Content-Type': 'application/json',
          'X-Upload-Content-Type': mimeOf(post), 'X-Upload-Content-Length': String(bytes.length) },
        body: JSON.stringify({
          snippet: { title: postTitle(post), description: buildCaption(post, { siteUrl, max: 5000 }),
            tags: parseTags(post), categoryId: '25' },
          status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
        }),
        signal: AbortSignal.timeout(60000),
      });
    const location = init.headers?.get?.('location') || init.headers?.location;
    if (!init.ok || !location) throw apiError('YouTube upload init', init, await init.json().catch(() => ({})));
    const up = await fetchJson(fetchImpl, location, {
      method: 'PUT', headers: { 'Content-Type': mimeOf(post) }, body: bytes,
    });
    if (!up.res.ok || !up.data.id) throw apiError('YouTube upload', up.res, up.data);
    return { external_id: up.data.id, external_url: 'https://www.youtube.com/watch?v=' + up.data.id };
  }

  async function sendTiktok(post, c) {
    const media = abs(post.media_url, siteUrl);
    if (!media) throw new Error('টিকটকের জন্য পাবলিক ভিডিও লিংক লাগবে');
    const { res, data } = await fetchJson(fetchImpl,
      'https://open.tiktokapis.com/v2/post/publish/video/init/', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + c.TIKTOK_ACCESS_TOKEN, 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({
          post_info: { title: buildCaption(post, { siteUrl, max: 2200 }),
            privacy_level: c.privacy, disable_duet: false, disable_comment: false, disable_stitch: false },
          source_info: { source: 'PULL_FROM_URL', video_url: media },
        }),
      });
    const publishId = data?.data?.publish_id;
    if (!res.ok || !publishId) throw apiError('TikTok', res, data);
    // Honest note: unaudited TikTok apps can only post SELF_ONLY (private).
    return { external_id: publishId, external_url: '',
      note: c.privacy === 'SELF_ONLY'
        ? 'টিকটক অ্যাপ audit না হওয়া পর্যন্ত ভিডিও private (SELF_ONLY) থাকবে — audit হলে TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE বসান'
        : '' };
  }

  async function sendInstagram(post, c) {
    const media = abs(post.media_url, siteUrl);
    if (!media) throw new Error('ইনস্টাগ্রামের জন্য পাবলিক ছবি/ভিডিও লিংক লাগবে');
    const video = isVideoPost(post);
    const params = { caption: buildCaption(post, { siteUrl }), access_token: c.IG_ACCESS_TOKEN,
      ...(video ? { media_type: 'REELS', video_url: media } : { image_url: media }) };
    const created = await fetchJson(fetchImpl, `https://graph.facebook.com/v21.0/${c.IG_USER_ID}/media`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    });
    if (!created.res.ok || !created.data.id) throw apiError('Instagram container', created.res, created.data);
    const creationId = created.data.id;
    if (video) { // wait until the container is processed
      for (let i = 0; i < 20; i++) {
        const st = await fetchJson(fetchImpl,
          `https://graph.facebook.com/v21.0/${creationId}?fields=status_code&access_token=${encodeURIComponent(c.IG_ACCESS_TOKEN)}`);
        if (st.data.status_code === 'FINISHED') break;
        if (st.data.status_code === 'ERROR') throw new Error('Instagram ভিডিও প্রসেস ব্যর্থ');
        if (i === 19) throw new Error('Instagram ভিডিও প্রসেস শেষ হয়নি — পরে আবার চেষ্টা হবে');
        await sleep(5000);
      }
    }
    const pub = await fetchJson(fetchImpl, `https://graph.facebook.com/v21.0/${c.IG_USER_ID}/media_publish`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ creation_id: creationId, access_token: c.IG_ACCESS_TOKEN }).toString(),
    });
    if (!pub.res.ok || !pub.data.id) throw apiError('Instagram publish', pub.res, pub.data);
    const link = await fetchJson(fetchImpl,
      `https://graph.facebook.com/v21.0/${pub.data.id}?fields=permalink&access_token=${encodeURIComponent(c.IG_ACCESS_TOKEN)}`)
      .catch(() => ({ data: {} }));
    return { external_id: pub.data.id, external_url: link.data.permalink || '' };
  }

  async function sendThreads(post, c) {
    const media = abs(post.media_url, siteUrl);
    const video = isVideoPost(post);
    const params = { text: buildCaption(post, { siteUrl, max: 500 }), access_token: c.THREADS_ACCESS_TOKEN,
      media_type: media ? (video ? 'VIDEO' : 'IMAGE') : 'TEXT',
      ...(media ? (video ? { video_url: media } : { image_url: media }) : {}) };
    const created = await fetchJson(fetchImpl, `https://graph.threads.net/v1.0/${c.THREADS_USER_ID}/threads`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    });
    if (!created.res.ok || !created.data.id) throw apiError('Threads container', created.res, created.data);
    if (media) await sleep(video ? 15000 : 3000); // container processing time
    const pub = await fetchJson(fetchImpl, `https://graph.threads.net/v1.0/${c.THREADS_USER_ID}/threads_publish`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ creation_id: created.data.id, access_token: c.THREADS_ACCESS_TOKEN }).toString(),
    });
    if (!pub.res.ok || !pub.data.id) throw apiError('Threads publish', pub.res, pub.data);
    const link = await fetchJson(fetchImpl,
      `https://graph.threads.net/v1.0/${pub.data.id}?fields=permalink&access_token=${encodeURIComponent(c.THREADS_ACCESS_TOKEN)}`)
      .catch(() => ({ data: {} }));
    return { external_id: pub.data.id, external_url: link.data.permalink || '' };
  }

  async function sendTelegram(post, c) {
    const media = abs(post.media_url, siteUrl);
    const caption = buildCaption(post, { siteUrl, max: 1024 });
    const method = media ? (isVideoPost(post) ? 'sendVideo' : 'sendPhoto') : 'sendMessage';
    const payload = media
      ? { chat_id: c.TELEGRAM_CHAT_ID, [isVideoPost(post) ? 'video' : 'photo']: media, caption }
      : { chat_id: c.TELEGRAM_CHAT_ID, text: buildCaption(post, { siteUrl, max: 4096 }) };
    const { res, data } = await fetchJson(fetchImpl,
      `https://api.telegram.org/bot${c.TELEGRAM_BOT_TOKEN}/${method}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
    if (!res.ok || !data.ok || !data.result?.message_id)
      throw new Error(`Telegram ${res.status}: ${data.description || 'unknown error'}`);
    const chat = String(c.TELEGRAM_CHAT_ID);
    return { external_id: String(data.result.message_id),
      external_url: chat.startsWith('@') ? `https://t.me/${chat.slice(1)}/${data.result.message_id}` : '' };
  }

  async function sendPinterest(post, c) {
    const media = abs(post.media_url, siteUrl);
    if (!media || isVideoPost(post)) throw new Error('পিন্টারেস্টের জন্য ছবি লাগবে');
    const { res, data } = await fetchJson(fetchImpl, 'https://api.pinterest.com/v5/pins', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + c.PINTEREST_ACCESS_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ board_id: c.PINTEREST_BOARD_ID, title: postTitle(post),
        description: buildCaption(post, { siteUrl, max: 800 }), link: siteUrl,
        media_source: { source_type: 'image_url', url: media } }),
    });
    if (!res.ok || !data.id) throw apiError('Pinterest', res, data);
    return { external_id: data.id, external_url: 'https://www.pinterest.com/pin/' + data.id + '/' };
  }

  async function sendLinkedin(post, c) {
    const headers = { Authorization: 'Bearer ' + c.LINKEDIN_ACCESS_TOKEN,
      'Content-Type': 'application/json', 'LinkedIn-Version': '202405',
      'X-Restli-Protocol-Version': '2.0.0' };
    const author = 'urn:li:organization:' + c.LINKEDIN_ORG_ID;
    let content;
    const media = abs(post.media_url, siteUrl);
    if (media && !isVideoPost(post)) {
      const init = await fetchJson(fetchImpl, 'https://api.linkedin.com/rest/images?action=initializeUpload', {
        method: 'POST', headers, body: JSON.stringify({ initializeUploadRequest: { owner: author } }),
      });
      const uploadUrl = init.data?.value?.uploadUrl; const imageUrn = init.data?.value?.image;
      if (!init.res.ok || !uploadUrl || !imageUrn) throw apiError('LinkedIn image init', init.res, init.data);
      const bytes = await mediaBytes(post);
      const put = await fetchImpl(uploadUrl, { method: 'PUT',
        headers: { Authorization: 'Bearer ' + c.LINKEDIN_ACCESS_TOKEN, 'Content-Type': mimeOf(post) },
        body: bytes, signal: AbortSignal.timeout(120000) });
      if (!put.ok) throw apiError('LinkedIn image upload', put, await put.json().catch(() => ({})));
      content = { media: { id: imageUrn, title: postTitle(post) } };
    } else {
      content = { article: { source: siteUrl, title: postTitle(post),
        ...(media ? { thumbnail: media } : {}) } };
    }
    const res = await fetchImpl('https://api.linkedin.com/rest/posts', {
      method: 'POST', headers, signal: AbortSignal.timeout(60000),
      body: JSON.stringify({ author, commentary: buildCaption(post, { siteUrl, max: 3000 }),
        visibility: 'PUBLIC', distribution: { feedDistribution: 'MAIN_FEED' },
        content, lifecycleState: 'PUBLISHED' }),
    });
    const id = res.headers?.get?.('x-restli-id') || res.headers?.['x-restli-id'] || '';
    if (!res.ok || !id) throw apiError('LinkedIn', res, await res.json().catch(() => ({})));
    return { external_id: id, external_url: 'https://www.linkedin.com/feed/update/' + encodeURIComponent(id) };
  }

  const SENDERS = { youtube: sendYoutube, tiktok: sendTiktok, instagram: sendInstagram,
    threads: sendThreads, telegram: sendTelegram,
    pinterest: sendPinterest, linkedin: sendLinkedin };

  // Process pending/failed rows for one platform (facebook delegates to the
  // existing worker, then mirrors). Unconfigured => stays pending, honestly.
  async function processPlatform(platform, { limit = 10, force = false } = {}) {
    if (platform === 'facebook') {
      const r = fbWorker ? await fbWorker.processOutbox({ limit, force })
        : { configured: cfg('facebook').configured, considered: 0, posted: 0, failed: 0, skipped: 0 };
      syncAllFacebook();
      return { platform, ...r };
    }
    const c = cfg(platform);
    const rows = q(`SELECT o.*, p.type, p.headline, p.title, p.body, p.description, p.hashtags,
        p.place, p.media_url, p.media_kind, u.name author_name
      FROM social_outbox o JOIN posts p ON p.id=o.post_id JOIN users u ON u.id=p.author_id
      WHERE o.platform=? AND o.status IN ('pending','failed')
        AND (o.external_id='' OR o.external_id IS NULL)
        AND p.status='active' AND p.publish_state='published' AND p.audience='public'
      ORDER BY o.id LIMIT ?`, platform, limit);
    const result = { platform, configured: c.configured, considered: rows.length, posted: 0, failed: 0, skipped: 0,
      note: c.configured ? '' : 'চাবি বসানো বাকি — পোস্ট এখানে প্রকাশ হয়েছে, এই প্ল্যাটফর্মে যাওয়া বাকি' };
    if (!c.configured) return result;
    for (const row of rows) {
      if (!force && row.status === 'failed') {
        if ((row.attempts || 0) >= 8) { result.skipped++; continue; }
        const gapMs = Math.min(60, 2 ** (row.attempts || 1)) * 60_000;
        if (row.last_attempt_at && Date.now() - new Date(row.last_attempt_at).getTime() < gapMs) { result.skipped++; continue; }
      }
      run('UPDATE social_outbox SET attempts=attempts+1, last_attempt_at=? WHERE id=?',
        new Date().toISOString(), row.id);
      try {
        const out = await SENDERS[platform](row, c);
        if (!out.external_id) throw new Error(platform + ' কোনো external id দেয়নি');
        run("UPDATE social_outbox SET status='posted', external_id=?, external_url=?, error=?, posted_at=? WHERE id=?",
          String(out.external_id), out.external_url || '', out.note || '', new Date().toISOString(), row.id);
        result.posted++;
      } catch (e) {
        run("UPDATE social_outbox SET status='failed', error=? WHERE id=?",
          String(e.message || e).slice(0, 500), row.id);
        result.failed++;
      }
    }
    return result;
  }

  async function processAll(opts = {}) {
    const results = [];
    for (const p of PLATFORMS) results.push(await processPlatform(p.id, opts));
    return results;
  }

  function retry(postId, platform) {
    const row = one('SELECT * FROM social_outbox WHERE post_id=? AND platform=?', postId, platform);
    if (!row) return { ok: false, note: 'আউটবক্স আইটেম পাওয়া যায়নি' };
    if (row.external_id || row.status === 'posted')
      return { ok: true, note: 'ইতিমধ্যে গেছে — আবার পাঠানো হয়নি', external_id: row.external_id };
    if (row.status === 'pending_approval') return { ok: false, note: 'আগে অনুমতি দিন' };
    if (platform === 'facebook')
      run("UPDATE posts SET fb_status='pending', fb_attempts=0 WHERE id=?", postId);
    run("UPDATE social_outbox SET status='pending', attempts=0 WHERE id=?", row.id);
    return { ok: true };
  }

  function status() {
    syncAllFacebook();
    const platforms = PLATFORMS.map((p) => {
      const c = cfg(p.id);
      const counts = { pending_approval: 0, pending: 0, posted: 0, failed: 0, rejected: 0 };
      for (const r of q('SELECT status, COUNT(*) c FROM social_outbox WHERE platform=? GROUP BY status', p.id))
        if (r.status in counts) counts[r.status] = r.c;
      return { id: p.id, label: p.label, types: p.types, configured: c.configured, vars: c.vars, counts,
        note: c.configured
          ? (p.id === 'tiktok' && c.privacy === 'SELF_ONLY'
            ? 'টিকটক অ্যাপ audit না হওয়া পর্যন্ত ভিডিও private (SELF_ONLY) যাবে'
            : '')
          : 'চাবি বসানো বাকি — পোস্ট এখানে প্রকাশ হয়েছে, এই প্ল্যাটফর্মে যাওয়া বাকি' };
    });
    const items = q(`SELECT o.id, o.post_id, o.platform, o.status, o.external_id, o.external_url,
        o.error, o.attempts, o.last_attempt_at, o.posted_at,
        p.type, p.headline, p.title, p.body, p.media_url, u.name author_name, p.created_at
      FROM social_outbox o JOIN posts p ON p.id=o.post_id JOIN users u ON u.id=p.author_id
      ORDER BY o.id DESC LIMIT 100`)
      .map((r) => ({ ...r, platform_label: PLATFORMS.find((p) => p.id === r.platform)?.label || r.platform }));
    return { platforms, no_api: NO_API_PLATFORMS, approval_queue: approvalQueue(), items };
  }

  return { enqueue, decide, approvalQueue, processPlatform, processAll, retry, status, syncAllFacebook, config: cfg };
}
