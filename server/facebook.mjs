// Jago Simanta — Facebook Page cross-posting, Page import, external news.
// Honest rules: an item is only marked fb_status='posted' when the Graph
// API actually returned a post id. Without FB_PAGE_ID +
// FB_PAGE_ACCESS_TOKEN env vars, cross-post items stay 'pending' and no
// import happens — nothing is faked.
export const FB_PAGE_URL = 'https://www.facebook.com/JagoSimanto';
export const SITE_URL = 'https://jago-simanta.onrender.com';
const GRAPH = 'https://graph.facebook.com/v21.0';

export function fbConfig(env = process.env) {
  const pageId = String(env.FB_PAGE_ID || '').trim();
  const token = String(env.FB_PAGE_ACCESS_TOKEN || '').trim();
  return { pageId, token, configured: !!(pageId && token) };
}

const abs = (u, siteUrl) => {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/')) return siteUrl.replace(/\/$/, '') + s;
  return '';
};

export function buildFbMessage(post, siteUrl = SITE_URL) {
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
  return lines.filter(Boolean).join('\n\n');
}

// Decide the Graph call for one post. Photo/video only when a public URL
// exists; otherwise an honest text+link post.
export function fbGraphRequest(post, cfg, siteUrl = SITE_URL) {
  const message = buildFbMessage(post, siteUrl);
  const media = abs(post.media_url, siteUrl);
  const isVideo = post.type === 'video' || post.type === 'reel' || post.media_kind === 'video';
  if (isVideo && media) {
    return { path: `/${cfg.pageId}/videos`, params: { file_url: media, title: post.title || post.headline || 'জাগো সীমান্ত', description: message } };
  }
  if (!isVideo && media && (post.type === 'photo' || post.type === 'news' || post.media_kind === 'image')) {
    return { path: `/${cfg.pageId}/photos`, params: { url: media, caption: message } };
  }
  return { path: `/${cfg.pageId}/feed`, params: { message, link: siteUrl } };
}

export function createFbWorker({ q, one, run, fetchImpl = fetch, env = process.env, siteUrl = SITE_URL }) {
  const cfg = () => fbConfig(env);

  async function graphPost(path, params) {
    const { token } = cfg();
    const res = await fetchImpl(GRAPH + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...params, access_token: token }).toString(),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      const e = data.error || {};
      throw new Error(`Graph API ${res.status}: ${e.message || 'unknown error'}${e.code ? ' (code ' + e.code + ')' : ''}`);
    }
    return data;
  }
  async function graphGet(path, params = {}) {
    const { token } = cfg();
    const qs = new URLSearchParams({ ...params, access_token: token }).toString();
    const res = await fetchImpl(`${GRAPH}${path}?${qs}`, { signal: AbortSignal.timeout(20000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      const e = data.error || {};
      throw new Error(`Graph API ${res.status}: ${e.message || 'unknown error'}${e.code ? ' (code ' + e.code + ')' : ''}`);
    }
    return data;
  }

  // Process pending/failed outbox items. Dedupe: fb_post_id set => never
  // repost. Failed items retry with backoff (attempts cap 8, min gap grows).
  async function processOutbox({ limit = 10, force = false } = {}) {
    const c = cfg();
    const rows = q(`SELECT posts.*, users.name author_name FROM posts JOIN users ON users.id=posts.author_id WHERE fb_crosspost=1 AND fb_status IN ('pending','failed')
      AND (fb_post_id='' OR fb_post_id IS NULL) AND posts.status='active' AND publish_state='published' AND audience='public'
      ORDER BY posts.id LIMIT ?`, limit);
    const result = { configured: c.configured, considered: rows.length, posted: 0, failed: 0, skipped: 0 };
    if (!c.configured) return result; // stay pending, honestly
    for (const post of rows) {
      if (!force && post.fb_status === 'failed') {
        if ((post.fb_attempts || 0) >= 8) { result.skipped++; continue; }
        const gapMs = Math.min(60, 2 ** (post.fb_attempts || 1)) * 60_000;
        if (post.fb_last_attempt_at && Date.now() - new Date(post.fb_last_attempt_at).getTime() < gapMs) { result.skipped++; continue; }
      }
      run('UPDATE posts SET fb_attempts=fb_attempts+1, fb_last_attempt_at=? WHERE id=?', new Date().toISOString(), post.id);
      try {
        const req = fbGraphRequest(post, c, siteUrl);
        const data = await graphPost(req.path, req.params);
        const fbId = String(data.post_id || data.id || '');
        if (!fbId) throw new Error('Graph API কোনো post id দেয়নি');
        run("UPDATE posts SET fb_status='posted', fb_post_id=?, fb_error='', fb_posted_at=? WHERE id=?",
          fbId, new Date().toISOString(), post.id);
        result.posted++;
      } catch (e) {
        run("UPDATE posts SET fb_status='failed', fb_error=? WHERE id=?", String(e.message || e).slice(0, 500), post.id);
        result.failed++;
      }
    }
    return result;
  }

  // Import ONLY our own Page's posts/videos. Dedupe by fb_source_id.
  // authorId = admin user who owns imported rows locally.
  async function importPage(authorId) {
    const c = cfg();
    if (!c.configured) return { configured: false, imported: 0, skipped: 0, note: 'পেজের চাবি বসানো বাকি — ইমপোর্ট হবে না' };
    let imported = 0, skipped = 0;
    const insert = (type, fbId, fields) => {
      if (!fbId || one('SELECT id FROM posts WHERE fb_source_id=?', fbId)) { skipped++; return; }
      // Never import back our own cross-posts (they already exist locally).
      if (one('SELECT id FROM posts WHERE fb_post_id=?', fbId)) { skipped++; return; }
      run(`INSERT INTO posts(author_id,type,body,title,description,hashtags,headline,media_url,media_kind,
        audience,publish_state,fb_crosspost,fb_status,fb_source,fb_source_id,link_url)
        VALUES(?,?,?,?,?,?,?,?,?,'public','published',0,'not_requested','page_import',?,?)`,
        authorId, type, fields.body || '', fields.title || '', fields.description || '', '',
        fields.headline || '', fields.media_url || '', fields.media_kind || '', fbId, fields.link_url || '');
      imported++;
    };
    const posts = await graphGet(`/${c.pageId}/posts`, {
      fields: 'id,message,story,full_picture,permalink_url,created_time', limit: '25',
    });
    for (const p of posts.data || []) {
      insert(p.full_picture ? 'photo' : 'text', p.id, {
        body: p.message || p.story || '', media_url: p.full_picture || '',
        media_kind: p.full_picture ? 'image' : '', link_url: p.permalink_url || '',
      });
    }
    const videos = await graphGet(`/${c.pageId}/videos`, {
      fields: 'id,title,description,picture,permalink_url,created_time', limit: '25',
    });
    for (const v of videos.data || []) {
      const link = v.permalink_url
        ? (v.permalink_url.startsWith('http') ? v.permalink_url : 'https://www.facebook.com' + v.permalink_url)
        : `https://www.facebook.com/${v.id}`;
      insert('video', v.id, {
        title: v.title || 'জাগো সীমান্ত ভিডিও', description: v.description || '',
        media_url: v.picture || '', media_kind: 'image', link_url: link,
      });
    }
    return { configured: true, imported, skipped };
  }

  function status() {
    const c = cfg();
    const counts = { pending: 0, posted: 0, failed: 0, not_requested: 0, pending_approval: 0, rejected: 0 };
    for (const r of q('SELECT fb_status, COUNT(*) c FROM posts GROUP BY fb_status'))
      if (r.fb_status in counts) counts[r.fb_status] = r.c;
    const items = q(`SELECT id,type,headline,title,body,fb_crosspost,fb_status,fb_post_id,fb_error,
      fb_attempts,fb_last_attempt_at,fb_posted_at,fb_source,created_at FROM posts
      WHERE fb_crosspost=1 OR fb_source='page_import' ORDER BY id DESC LIMIT 50`)
      .map((p) => ({ ...p, fb_url: p.fb_post_id ? 'https://www.facebook.com/' + p.fb_post_id : '' }));
    return {
      configured: c.configured, page_id_set: !!c.pageId, token_set: !!c.token,
      page_url: FB_PAGE_URL, counts, items,
      note: c.configured ? '' : 'পেজের চাবি বসানো বাকি — পোস্ট এখানে প্রকাশ হয়েছে, ফেসবুকে যাওয়া বাকি',
    };
  }

  return { processOutbox, importPage, status, config: cfg };
}

// --- Facebook link embed detection (public links only) ---
export function fbEmbed(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.watch)\//i.test(s)) return null;
  const isVideo = /fb\.watch|\/videos\/|\/reel\/|\/watch\/?\?/.test(s);
  const href = encodeURIComponent(s);
  return {
    kind: isVideo ? 'video' : 'post', url: s,
    embed_url: isVideo
      ? `https://www.facebook.com/plugins/video.php?href=${href}&show_text=false`
      : `https://www.facebook.com/plugins/post.php?href=${href}&show_text=true`,
  };
}

// --- External Bengali news via Google News RSS (free, no key) ---
const decodeXml = (s) => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decodeXml(m[1]) : '';
};

export function parseGoogleNewsRss(xml, limit = 10) {
  const items = [];
  for (const m of String(xml || '').matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const title = tag(it, 'title');
    const link = tag(it, 'link');
    if (!title || !link) continue;
    const source = tag(it, 'source');
    const desc = tag(it, 'description');
    const img = (desc.match(/<img[^>]+src="([^"]+)"/i) || [])[1] || '';
    items.push({
      title: source && title.endsWith(' - ' + source) ? title.slice(0, -(source.length + 3)) : title,
      link, source, published_at: tag(it, 'pubDate'), image: img,
      label: '🌐 বাইরের খবর',
    });
    if (items.length >= limit) break;
  }
  return items;
}

const newsCache = new Map();
export async function externalNews(term, fetchImpl = fetch) {
  const key = term.toLowerCase();
  const hit = newsCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.items;
  const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(term) + '&hl=bn&gl=BD&ceid=BD:bn';
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 JagoSimanta/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const items = parseGoogleNewsRss(await res.text(), 10);
    newsCache.set(key, { at: Date.now(), items });
    return items;
  } catch { return []; }
}
