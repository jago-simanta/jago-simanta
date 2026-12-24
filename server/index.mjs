// Jago Simanta (জাগো সীমান্ত) — সত্যের সন্ধানে, মানুষের পাশে।
// Backend: Node.js built-ins only (node:http, node:sqlite, node:crypto).
// REST API + serves the built React frontend from ../dist on one port.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.mjs';
import { handlePhase5, getPlatformConfig, loginFailureCount, recordLoginFailure,
  clearLoginFailures, commentHoldReason } from './phase5.mjs';
import { handlePhase6 } from './phase6.mjs';
import { handlePhase7 } from './phase7.mjs';
import { handlePhase8 } from './phase8.mjs';
import { handlePhase9 } from './phase9.mjs';
import { handlePhase10, buildRssXml, buildSitemapXml, buildRobotsTxt } from './phase10.mjs';
import { handlePhase11 } from './phase11.mjs';
import { handleProDash } from './prodash.mjs';
import { createFbWorker, fbConfig, fbEmbed, externalNews, FB_PAGE_URL } from './facebook.mjs';
import { createSocialWorker, PLATFORMS, platformConfig } from './social.mjs';
import { searchServices, searchBooks, externalWeb, youtubeVideos } from './search.mjs';

const startedAt = Date.now();

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.DB_PATH || path.join(ROOT, 'data', 'jago-simanta.db');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const db = openDb(DB_PATH);

// ---------- helpers ----------
const now = () => new Date().toISOString();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
  const [, salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(calc, Buffer.from(hash, 'hex'));
}
const q = (sql, ...p) => db.prepare(sql).all(...p);
const one = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

// Facebook Page cross-post worker (env FB_PAGE_ID + FB_PAGE_ACCESS_TOKEN;
// without them items stay honestly pending — see server/facebook.mjs).
const fbWorker = createFbWorker({ q, one, run, env: process.env,
  siteUrl: process.env.SITE_URL || 'https://jago-simanta.onrender.com' });
const fbTimer = setInterval(() => { fbWorker.processOutbox().catch(() => {}); }, 60_000);
fbTimer.unref?.();
// Unified spread worker: YouTube/TikTok/Instagram/X/Threads/Telegram/
// Pinterest/LinkedIn (+ Facebook via fbWorker). Env-config only; see
// server/social.mjs and SOCIAL-SETUP-BN.md.
const socialWorker = createSocialWorker({ q, one, run, env: process.env, fbWorker,
  siteUrl: process.env.SITE_URL || 'https://jago-simanta.onrender.com', uploadDir: UPLOAD_DIR });
const socialTimer = setInterval(() => { socialWorker.processAll().catch(() => {}); }, 60_000);
socialTimer.unref?.();

function publicUser(u) {
  if (!u) return null;
  const p = one('SELECT * FROM profiles WHERE user_id=?', u.id) || {};
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, status: u.status,
    username: p.username || '', bio: p.bio || '', avatar_url: p.avatar_url || '',
    cover_url: p.cover_url || '', thought: p.thought || '', location: p.location || '', website: p.website || '',
    visibility: p.visibility || 'public', default_audience: p.default_audience || 'public',
    language: (p.language_set || (p.language && p.language !== 'bn')) ? (p.language || '') : '', theme: p.theme || 'light',
    education: p.education || '', workplace: p.workplace || '', city: p.city || '', hometown: p.hometown || '',
    featured_post_id: p.featured_post_id || null, verified: !!u.verified, admin_role: u.admin_role || '',
    dob: p.dob || '', gender: p.gender || '', email_verified: !!u.email_verified,
    pro_mode: !!p.pro_mode,
    strikes: u.strikes || 0, last_active_at: u.last_active_at || '',
    online: !!u.last_active_at && (Date.now() - new Date(u.last_active_at).getTime() < 5 * 60 * 1000),
    has_story: !!one("SELECT 1 x FROM stories WHERE author_id=? AND expires_at > datetime('now') LIMIT 1", u.id),
    profile_url: p.username ? '/@' + p.username : '/users/' + u.id,
    followers: one('SELECT COUNT(*) c FROM followers WHERE following_id=?', u.id).c,
    following: one('SELECT COUNT(*) c FROM followers WHERE follower_id=?', u.id).c,
    friends: one("SELECT COUNT(*) c FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", u.id, u.id).c,
    created_at: u.created_at,
  };
}
function notify(userId, actorId, type, text, refId = null) {
  if (userId === actorId) return;
  try {
    const prefs = JSON.parse(one('SELECT notif_prefs FROM profiles WHERE user_id=?', userId)?.notif_prefs || '{}');
    const key = { reaction: 'reaction', comment: 'comment', comment_reaction: 'comment', follow: 'follow', message: 'message',
      friend_request: 'friend', friend_accept: 'friend', event_rsvp: 'event', event_invite: 'event', order: 'order' }[type];
    if (key && prefs[key] === false) return;
  } catch {}
  run('INSERT INTO notifications(user_id,actor_id,type,text,ref_id) VALUES(?,?,?,?,?)', userId, actorId, type, text, refId);
}
function audit(adminId, action, details = '') {
  run('INSERT INTO admin_logs(admin_id,action,details) VALUES(?,?,?)', adminId, action, details);
}
// ---- Phase 4 helpers ----
const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const parseJson = (v, fb) => { try { const x = JSON.parse(v || ''); return x ?? fb; } catch { return fb; } };
function ageFromDob(dob) {
  if (!dob) return null;
  const d = new Date(dob); if (Number.isNaN(d.getTime())) return null;
  const t = new Date(); let a = t.getFullYear() - d.getFullYear();
  if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) a--;
  return a;
}
const isFriend = (a, b) => !!one("SELECT 1 x FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))", a, b, b, a);
function storyPoll(s, meId) {
  const options = parseJson(s.poll_options, []);
  if (!Array.isArray(options) || !options.length) return null;
  const results = options.map((_, i) => one('SELECT COUNT(*) c FROM story_poll_votes WHERE story_id=? AND option_index=?', s.id, i).c);
  const mine = meId ? one('SELECT option_index FROM story_poll_votes WHERE story_id=? AND user_id=?', s.id, meId) : null;
  return { question: s.question || '', options, results, total: results.reduce((a, b) => a + b, 0),
    my_vote: mine ? mine.option_index : null };
}
function decorateStory(s, meId) {
  const poll = storyPoll(s, meId);
  return { ...s, poll, poll_results: poll ? poll.results : [], my_poll_vote: poll ? poll.my_vote : null,
    poll_options_list: parseJson(s.poll_options, []) };
}
function recordDevice(userId, req, ip, trusted = 0, label = '') {
  const ua = String(req.headers['user-agent'] || '').slice(0, 200);
  const existing = one('SELECT * FROM trusted_devices WHERE user_id=? AND user_agent=? AND ip=? AND revoked=0 ORDER BY id DESC LIMIT 1', userId, ua, ip);
  if (existing && !label) {
    run("UPDATE trusted_devices SET last_seen_at=datetime('now'), trusted=MAX(trusted,?) WHERE id=?", trusted, existing.id);
    return one('SELECT * FROM trusted_devices WHERE id=?', existing.id);
  }
  const r = run('INSERT INTO trusted_devices(user_id,label,user_agent,ip,trusted) VALUES(?,?,?,?,?)',
    userId, label || ua.slice(0, 80) || 'অজানা ডিভাইস', ua, ip, trusted);
  return one('SELECT * FROM trusted_devices WHERE id=?', Number(r.lastInsertRowid));
}
function vapidKeys() {
  let pub = one("SELECT value FROM app_settings WHERE key='vapid_public_key'")?.value;
  let priv = one("SELECT value FROM app_settings WHERE key='vapid_private_key'")?.value;
  if (!pub || !priv) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = publicKey.export({ format: 'jwk' });
    const point = Buffer.concat([Buffer.from([4]),
      Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
    pub = point.toString('base64url');
    priv = privateKey.export({ format: 'pem', type: 'pkcs8' });
    run("INSERT INTO app_settings(key,value) VALUES('vapid_public_key',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", pub);
    run("INSERT INTO app_settings(key,value) VALUES('vapid_private_key',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", priv);
  }
  return { public_key: pub };
}
// SSRF guard for link-preview: http/https only, DNS resolved, private/loopback/
// link-local/reserved addresses blocked, redirects re-validated, size+time capped.
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v === '::1' || v === '::') return true;
  if (v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb')) return true;
  if (v.startsWith('fc') || v.startsWith('fd')) return true;
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return false;
}
async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error('ভুল লিংক'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('শুধু http/https লিংক চলবে');
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal'))
    throw new Error('এই লিংক অনুমোদিত নয় (private address)');
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('এই লিংক অনুমোদিত নয় (private address)');
  } else {
    const addrs = await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address)))
      throw new Error('এই লিংক অনুমোদিত নয় (private address)');
  }
  return u;
}
async function fetchLinkPreview(raw) {
  let url = await assertPublicUrl(raw);
  for (let hop = 0; hop <= 3; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    let resp;
    try {
      resp = await fetch(url, { redirect: 'manual', signal: ctrl.signal,
        headers: { 'User-Agent': 'JagoSimanta-LinkPreview/1.0', Accept: 'text/html' } });
    } finally { clearTimeout(timer); }
    if ([301, 302, 303, 307, 308].includes(resp.status)) {
      const loc = resp.headers.get('location');
      if (!loc) throw new Error('লিংক খোলা যায়নি');
      url = await assertPublicUrl(new URL(loc, url).href);
      continue;
    }
    if (!resp.ok) throw new Error('লিংক খোলা যায়নি (HTTP ' + resp.status + ')');
    const reader = resp.body.getReader(); const chunks = []; let size = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break;
      size += value.length; if (size > 512_000) { try { await reader.cancel(); } catch {} break; }
      chunks.push(value); }
    const html = Buffer.concat(chunks).toString('utf8');
    const decode = (t) => String(t || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
    const meta = (prop) => {
      const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i');
      const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, 'i');
      return decode((html.match(re1) || html.match(re2) || [])[1] || '');
    };
    const title = meta('og:title') || decode((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '');
    const description = meta('og:description') || meta('description');
    let image = meta('og:image');
    if (image) { try { image = new URL(image, url).href; } catch { image = ''; } }
    return { url: url.href, title, description, image };
  }
  throw new Error('অনেক বেশি redirect');
}
const REACTIONS = ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'];
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf){let bits=0,val=0,out='';for(const b of buf){val=(val<<8)|b;bits+=8;while(bits>=5){out+=B32[(val>>>(bits-5))&31];bits-=5;}}if(bits>0)out+=B32[(val<<(5-bits))&31];return out;}
function base32decode(str){let bits=0,val=0;const out=[];for(const c of String(str).toUpperCase().replace(/=+$/,'')){const i=B32.indexOf(c);if(i<0)continue;val=(val<<5)|i;bits+=5;if(bits>=8){out.push((val>>>(bits-8))&255);bits-=8;}}return Buffer.from(out);}
function totpValid(secret,code){
  if(!secret||!/^\d{6}$/.test(code))return false;
  const key=base32decode(secret);const counter=Math.floor(Date.now()/30000);
  for(const off of [-1,0,1]){const msg=Buffer.alloc(8);msg.writeBigUInt64BE(BigInt(counter+off));
    const h=crypto.createHmac('sha1',key).update(msg).digest();const o=h[h.length-1]&15;
    const n=((h[o]&127)<<24)|((h[o+1]&255)<<16)|((h[o+2]&255)<<8)|(h[o+3]&255);
    if(String(n%1000000).padStart(6,'0')===code)return true;}
  return false;
}
const HELP_ARTICLES=[
 {title:'খবর কীভাবে আপলোড করব?',body:'নিচের বারে খবর → ➕ আপলোড → শিরোনাম, ক্যাটাগরি, জায়গা, বিস্তারিত ও ছবি দিয়ে প্রকাশ করুন। খবর শুধু খবর বিভাগেই দেখাবে।'},
 {title:'রিলস ও ভিডিও আপলোড',body:'রিলস বিভাগে ➕ রিল আপলোড: ভিডিও, Title, Description, Hashtag, Audience দিন। রিল শুধু রিলসেই, ভিডিও শুধু ভিডিও বিভাগে দেখায়।'},
 {title:'দুই ধাপ যাচাই (2FA) কীভাবে চালু করব?',body:'সেটিংস → অ্যাকাউন্ট নিরাপত্তা → TOTP সেটআপ → Authenticator অ্যাপে গোপন চাবি বসিয়ে ৬ সংখ্যার কোড দিন।'},
 {title:'আয় ও মনিটাইজেশন',body:'আয় শুধু যাচাই করা আসল রেকর্ড থেকে হয়, শুরুতে ০। ক্রিয়েটর পেজে যোগ্যতার তালিকা ও আবেদন আছে। পেমেন্ট মাধ্যম যুক্ত না হলে টাকা লেনদেন হয় না।'},
 {title:'মার্কেটপ্লেসে কেনা-বেচা',body:'অর্ডার মানে বিক্রেতার কাছে জিজ্ঞাসা/অর্ডার রেকর্ড — টাকা কাটা হয় না। দেখে-শুনে, কথা বলে কিনুন।'},
 {title:'রিপোর্ট ও আপিল',body:'পোস্ট/মন্তব্য/ব্যবহারকারী রিপোর্ট করুন; সিদ্ধান্তে আপত্তি থাকলে সাপোর্ট পেজ থেকে আপিল করুন।'},
 {title:'প্রাইভেসি ও ব্লক',body:'সেটিংসে প্রোফাইল ও পোস্টের দর্শক ঠিক করুন। কারো প্রোফাইল থেকে ব্লক/রিপোর্ট করা যায়।'},
 {title:'গ্রুপ ও পেজ',body:'গ্রুপ তৈরি করে সদস্য, নিয়ম, ঘোষণা ও পোস্ট অনুমোদন পরিচালনা করুন। পেজে টিম ভূমিকা ও ইনসাইট দেখুন।'},
];

function decoratePost(p, meId) {
  const author = one('SELECT * FROM users WHERE id=?', p.author_id);
  const counts = {};
  for (const r of q('SELECT type, COUNT(*) c FROM reactions WHERE post_id=? GROUP BY type', p.id)) counts[r.type] = r.c;
  const mine = meId ? one('SELECT type FROM reactions WHERE post_id=? AND user_id=?', p.id, meId) : null;
  // Phase 5 age gate: 18+ posts hide body/media for viewers under 18 or with
  // unknown age (author and staff always see their own/full content).
  let ageGated = false;
  if (Number(p.age_gate) === 18 && meId !== p.author_id) {
    const viewer = meId ? one('SELECT * FROM users WHERE id=?', meId) : null;
    const staff = viewer && (viewer.role === 'admin' || viewer.role === 'moderator' || !!viewer.admin_role);
    if (!staff) {
      const dob = meId ? one('SELECT dob FROM profiles WHERE user_id=?', meId)?.dob : '';
      const age = ageFromDob(dob);
      ageGated = age === null || age < 18;
    }
  }
  const shown = ageGated ? { ...p, body: '🔞 এই পোস্টটি ১৮+ — আপনার বয়স যাচাই হয়নি',
    description: '', media_url: '', media_urls: '[]', quality_urls: '{}',
    cover_url: '', link_image: '', captions: '' } : p;
  return {
    ...shown,
    audience: p.audience_close ? 'close'
      : parseJson(p.audience_include, []).length ? 'custom'
      : parseJson(p.audience_exclude, []).length ? 'exclude' : p.audience,
    album_name: p.album_id ? (one('SELECT name FROM albums WHERE id=?', p.album_id)?.name || '') : '',
    tagged_users: parseJson(p.tagged_user_ids, []).map((id) => {
      const u = one("SELECT u.id,u.name,COALESCE(pr.avatar_url,'') avatar_url FROM users u LEFT JOIN profiles pr ON pr.user_id=u.id WHERE u.id=?", Number(id));
      return u ? { id: u.id, name: u.name, avatar_url: u.avatar_url } : null; }).filter(Boolean),
    age_gated: ageGated,
    media_urls_list: ageGated ? [] : parseJson(p.media_urls, []),
    quality_urls_obj: parseJson(p.quality_urls, {}),
    author: author ? publicUser(author) : null,
    page_name: p.page_id ? (one('SELECT name FROM pages WHERE id=?', p.page_id)?.name || '') : '',
    group_name: p.group_id ? (one('SELECT name FROM groups_tbl WHERE id=?', p.group_id)?.name || '') : '',
    reaction_counts: counts,
    reaction_total: Object.values(counts).reduce((a, b) => a + b, 0),
    my_reaction: mine?.type || null,
    comment_count: one("SELECT COUNT(*) c FROM comments WHERE post_id=? AND status='active'", p.id).c,
    share_count: one('SELECT COUNT(*) c FROM shares WHERE post_id=?', p.id).c,
    saved: meId ? !!one('SELECT 1 x FROM saved_posts WHERE user_id=? AND post_id=?', meId, p.id) : false,
    shared_post: (() => { if (!p.shared_from_id) return null;
      const o = one('SELECT * FROM posts WHERE id=?', p.shared_from_id); if (!o) return null;
      const oa = one("SELECT u.name, COALESCE(pr.avatar_url,'') avatar_url FROM users u LEFT JOIN profiles pr ON pr.user_id=u.id WHERE u.id=?", o.author_id);
      return { id: o.id, author_id: o.author_id, author_name: oa?.name || '', author_avatar: oa?.avatar_url || '', author: { id: o.author_id, name: oa?.name || '', avatar_url: oa?.avatar_url || '' }, headline: o.headline || '', title: o.title || '',
        body: (o.body || '').slice(0, 500), media_url: o.media_url || '', media_kind: o.media_kind || '', type: o.type }; })(),
    poll: (() => { const poll = one('SELECT * FROM polls WHERE post_id=?', p.id); if (!poll) return null;
      const options = q('SELECT o.*, (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id=o.id) votes FROM poll_options o WHERE o.post_id=? ORDER BY o.id', p.id);
      return { question: poll.question, options, total: options.reduce((a, o) => a + o.votes, 0),
        my_vote: meId ? one('SELECT option_id FROM poll_votes WHERE post_id=? AND user_id=?', p.id, meId)?.option_id || null : null }; })(),
  };
}
function canSeePost(p, me) {
  if (p.status !== 'active') return me && (me.role === 'admin' || me.role === 'moderator');
  if (!me) return p.audience === 'public';
  if (p.author_id === me.id || me.role === 'admin') return true;
  if (parseJson(p.audience_exclude, []).map(Number).includes(me.id)) return false;
  const audInclude = parseJson(p.audience_include, []).map(Number);
  if (audInclude.length) return audInclude.includes(me.id);
  if (one('SELECT 1 x FROM blocks WHERE blocker_id=? AND blocked_id=?', p.author_id, me.id)) return false;
  if (p.publish_state && p.publish_state !== 'published' && p.author_id !== me.id && !isStaff(me)) return false;
  if (one('SELECT 1 x FROM restricted_users WHERE user_id=? AND restricted_id=?', p.author_id, me.id) && p.audience !== 'public') return false;
  if (p.audience === 'public') return true;
  if (parseJson(p.tagged_user_ids, []).map(Number).includes(me.id)) return true;
  if (p.audience_close)
    return !!one('SELECT 1 x FROM close_friends WHERE user_id=? AND friend_id=?', p.author_id, me.id);
  if (p.audience === 'private') return false;
  return !!one("SELECT 1 x FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))",
    p.author_id, me.id, me.id, p.author_id);
}

// seed first admin from env (documented; no hardcoded password)
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  if (!one('SELECT id FROM users WHERE email=?', email)) {
    const r = run('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)',
      process.env.ADMIN_NAME || 'Admin', email, hashPassword(process.env.ADMIN_PASSWORD), 'admin');
    run('INSERT INTO profiles(user_id) VALUES(?)', Number(r.lastInsertRowid));
    console.log('Seeded admin from ADMIN_EMAIL env.');
  }
}

// rate limiting (per IP, simple window)
const hits = new Map();
let lastRateInfo = null; // api-bucket counts for X-RateLimit-* headers
function rateLimited(ip, bucket, limit, windowMs) {
  const key = ip + ':' + bucket;
  const t = Date.now();
  const arr = (hits.get(key) || []).filter((x) => t - x < windowMs);
  arr.push(t); hits.set(key, arr);
  if (bucket === 'api') lastRateInfo = {
    limit, remaining: Math.max(0, limit - arr.length),
    reset: Math.ceil((arr[0] + windowMs) / 1000),
  };
  return arr.length > limit;
}

// SSE clients for messenger realtime: userId -> Set<res>
const sseClients = new Map();
function pushEvent(userId, event, data) {
  const set = sseClients.get(userId);
  if (!set) return 0;
  let delivered = 0;
  for (const res of set) {
    try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); delivered++; } catch {}
  }
  return delivered;
}

function send(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  const headers = { 'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff', ...extraHeaders };
  if (lastRateInfo) {
    headers['X-RateLimit-Limit'] = String(lastRateInfo.limit);
    headers['X-RateLimit-Remaining'] = String(lastRateInfo.remaining);
    headers['X-RateLimit-Reset'] = String(lastRateInfo.reset);
  }
  res.writeHead(status, headers);
  res.end(body);
}
const err = (res, status, message) => send(res, status, { error: message },
  status === 429 ? { 'Retry-After': '60' } : {});

async function readJson(req, limit = 2_000_000) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw new Error('too_large'); chunks.push(c); }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
// CSRF: the API authenticates ONLY via Authorization: Bearer token (or ?token=
// for SSE). Cookies are never read, so a cross-site request carrying only
// cookies cannot act as the user — cookie-only requests get 401.
function authUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : new URL(req.url, 'http://x').searchParams.get('token');
  if (!token) return null;
  const s = one('SELECT * FROM sessions WHERE token=?', token);
  if (!s || s.expires_at < now()) return null;
  const u = one('SELECT * FROM users WHERE id=?', s.user_id);
  if (!u || u.status !== 'active' || u.deactivated_at) return null;
  // Sliding session: active use renews to 90 days (throttled to when
  // under 89 days remain) so login does not drop during regular use.
  if (new Date(s.expires_at).getTime() - Date.now() < 89 * 864e5)
    run('UPDATE sessions SET expires_at=? WHERE token=?',
      new Date(Date.now() + 90 * 864e5).toISOString(), token);
  run('UPDATE users SET last_active_at=? WHERE id=?', now(), u.id);
  return u;
}
const isStaff = (u) => u && (u.role === 'admin' || u.role === 'moderator' || !!u.admin_role);
const hasAdminRole = (u, roles) => u && (u.role === 'admin' || roles.includes(u.admin_role));

// Upload types: video up to 200MB (owner's 40MB gallery video must fit;
// Facebook web stopped it at 20MB — ours takes bigger, honestly stated).
export const VIDEO_MAX_BYTES = 200_000_000;
const UPLOAD_TYPES = {
  'image/png': ['png', 'image', 8_000_000], 'image/jpeg': ['jpg', 'image', 8_000_000],
  'image/jpg': ['jpg', 'image', 8_000_000], 'image/gif': ['gif', 'image', 8_000_000],
  'image/webp': ['webp', 'image', 8_000_000],
  'image/heic': ['heic', 'image', 8_000_000], 'image/heif': ['heif', 'image', 8_000_000],
  'video/mp4': ['mp4', 'video', VIDEO_MAX_BYTES],
  'video/webm': ['webm', 'video', VIDEO_MAX_BYTES],
  'video/quicktime': ['mov', 'video', VIDEO_MAX_BYTES],
  'video/x-matroska': ['mkv', 'video', VIDEO_MAX_BYTES],
  'audio/webm': ['webm', 'audio', 10_000_000], 'audio/mpeg': ['mp3', 'audio', 10_000_000],
  'audio/mp3': ['mp3', 'audio', 10_000_000], 'audio/mp4': ['m4a', 'audio', 10_000_000],
  'audio/x-m4a': ['m4a', 'audio', 10_000_000], 'audio/ogg': ['ogg', 'audio', 10_000_000],
  'audio/wav': ['wav', 'audio', 10_000_000], 'audio/x-wav': ['wav', 'audio', 10_000_000],
  'application/pdf': ['pdf', 'file', 10_000_000], 'text/plain': ['txt', 'file', 2_000_000],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx', 'file', 10_000_000],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx', 'file', 10_000_000],
  'application/zip': ['zip', 'file', 15_000_000], 'text/vtt': ['vtt', 'file', 1_000_000],
};
const uploadTooBig = (kind, maxSize, got) => kind === 'video'
  ? `ভিডিওটি অনেক বড়${got ? ` (${(got / 1_000_000).toFixed(1)}MB)` : ''} — সর্বোচ্চ ${Math.round(maxSize / 1_000_000)}MB পর্যন্ত ভিডিও দেওয়া যাবে। ছোট করে আবার দিন।`
  : `ফাইলটি অনেক বড়${got ? ` (${(got / 1_000_000).toFixed(1)}MB)` : ''} — সর্বোচ্চ ${Math.round(maxSize / 1_000_000)}MB পর্যন্ত দেওয়া যাবে।`;

// ---------- API ----------
async function api(req, res, url) {
  const method = req.method;
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const seg = parts.slice(1);
  const ip = req.socket.remoteAddress || 'local';
  if (rateLimited(ip, 'api', 1200, 60_000)) return err(res, 429, 'অনেক বেশি অনুরোধ — একটু পরে চেষ্টা করুন (rate limit)');
  const me = authUser(req);
  const needAuth = () => { if (!me) { err(res, 401, 'আগে লগইন করুন'); return true; } return false; };
  // Raw binary upload: streamed straight to disk (no base64 blow-up),
  // so videos up to 200MB work. Auth + type + size checked; oversize is
  // drained and discarded, then a clear Bengali 413 is returned.
  if (seg[0] === 'upload-raw' && method === 'POST') {
    if (needAuth()) { req.resume(); return; }
    const cfg = getPlatformConfig(one);
    if (cfg.maintenance_mode && !isStaff(me)) { req.resume(); return err(res, 503, 'রক্ষণাবেক্ষণ চলছে — কিছুক্ষণ পরে আবার চেষ্টা করুন'); }
    const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const spec = UPLOAD_TYPES[mime];
    if (!spec) { req.resume(); return err(res, 400, 'এই ধরনের ফাইল দেওয়া যাবে না (ছবি/ভিডিও/অডিও/নথি/VTT চলবে)'); }
    const [ext, kind, maxSize] = spec;
    const declared = Number(req.headers['x-file-size'] || req.headers['content-length'] || 0);
    let fileName = 'file.' + ext;
    try { fileName = decodeURIComponent(String(req.headers['x-file-name'] || fileName)).slice(0, 200); } catch {}
    const fname = `${me.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    const tmpPath = path.join(UPLOAD_DIR, '.tmp-' + fname);
    const out = fs.createWriteStream(tmpPath);
    let size = 0; let tooBig = declared > maxSize;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > maxSize) tooBig = true;
        if (!tooBig && !out.write(chunk)) await new Promise((r) => out.once('drain', r));
      }
      await new Promise((resolve, reject) => { out.end(resolve); out.on('error', reject); });
    } catch {
      out.destroy();
      try { fs.unlinkSync(tmpPath); } catch {}
      return err(res, 400, 'আপলোড মাঝপথে থেমে গেছে — আবার চেষ্টা করুন');
    }
    if (tooBig) {
      try { fs.unlinkSync(tmpPath); } catch {}
      return err(res, 413, uploadTooBig(kind, maxSize, Math.max(size, declared)));
    }
    if (!size) { try { fs.unlinkSync(tmpPath); } catch {} return err(res, 400, 'খালি ফাইল দেওয়া যাবে না'); }
    fs.renameSync(tmpPath, path.join(UPLOAD_DIR, fname));
    const urlPath = '/uploads/' + fname;
    run('INSERT INTO media(owner_id,url,kind,size) VALUES(?,?,?,?)', me.id, urlPath, kind, size);
    return send(res, 201, { url: urlPath, kind, size, file_name: fileName, max_bytes: maxSize });
  }
  let body = {};
  if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
    try { body = await readJson(req, seg[0] === 'upload' ? 280_000_000 : seg[0] === 'vault' ? 8_000_000 : 2_000_000); }
    catch { return err(res, 400, 'ভুল তথ্য পাঠানো হয়েছে'); }
  }
  const S = (v, max = 5000) => String(v ?? '').trim().slice(0, max);
  const phase5Ctx = () => ({ req, res, url, method, seg, body, me, ip, send, err, needAuth,
    q, one, run, notify, audit, publicUser, decoratePost, canSeePost, pushEvent,
    hasAdminRole, isStaff, rateLimited, S, now, db, DB_PATH, startedAt });

  // --- Phase 5 maintenance gate: admin/staff + login + platform + health
  // stay reachable so an admin can always log in and switch it off. ---
  const platformCfg = getPlatformConfig(one);
  if (platformCfg.maintenance_mode && !isStaff(me)
      && seg[0] !== 'health' && seg[0] !== 'platform' && seg[0] !== 'admin'
      && !(seg[0] === 'auth' && seg[1] === 'login')
      // Phase 6 public reads + anonymous tips stay reachable in maintenance
      && !(method === 'GET' && ['books', 'epaper', 'channels'].includes(seg[0]))
      && !(seg[0] === 'tips' && (method === 'POST' || seg[1] === 'status')))
    return send(res, 503, { error: 'রক্ষণাবেক্ষণ চলছে — কিছুক্ষণ পরে আবার চেষ্টা করুন',
      maintenance: true, announcement: platformCfg.announcement });

  // --- health / config status (honest integration flags) ---
  if (seg[0] === 'health') return send(res, 200, { ok: true, app: 'Jago Simanta', time: now() });
  if (seg[0] === 'config') return send(res, 200, {
    payments: { stripe: !!process.env.STRIPE_SECRET_KEY, bkash: !!process.env.BKASH_APP_KEY, status: (process.env.STRIPE_SECRET_KEY || process.env.BKASH_APP_KEY) ? 'configured' : 'config_required' },
    ai: { gemini: !!process.env.GEMINI_API_KEY, status: process.env.GEMINI_API_KEY ? 'configured' : 'config_required' },
    upload: { video_max_bytes: VIDEO_MAX_BYTES, video_max_mb: Math.round(VIDEO_MAX_BYTES / 1_000_000) },
    facebook: { configured: fbConfig().configured, page_url: FB_PAGE_URL,
      status: fbConfig().configured ? 'configured' : 'config_required' },
    social: Object.fromEntries(PLATFORMS.map((p) => [p.id,
      { configured: platformConfig(p.id).configured,
        status: platformConfig(p.id).configured ? 'configured' : 'config_required' }])),
  });

  // --- auth ---
  if (seg[0] === 'auth' && seg[1] === 'register' && method === 'POST') {
    if (rateLimited(ip, 'auth', 20, 60_000)) return err(res, 429, 'rate limit');
    // Phase 5: registration can be closed by admin (first admin always allowed).
    if (!platformCfg.registration_open && one('SELECT COUNT(*) c FROM users').c > 0)
      return err(res, 403, 'নতুন অ্যাকাউন্ট খোলা এখন বন্ধ আছে');
    const name = S(body.name, 80), email = S(body.email, 120).toLowerCase(), pw = String(body.password || '');
    if (name.length < 2) return err(res, 400, 'নাম দিন');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err(res, 400, 'সঠিক ইমেইল দিন');
    if (pw.length < 6) return err(res, 400, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষর');
    if (one('SELECT id FROM users WHERE email=?', email)) return err(res, 409, 'এই ইমেইলে আগেই অ্যাকাউন্ট আছে');
    const first = one('SELECT COUNT(*) c FROM users').c === 0;
    const r = run('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)',
      name, email, hashPassword(pw), first ? 'admin' : 'user');
    const id = Number(r.lastInsertRowid);
    const regLang = S(body.language, 12);
    if (/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(regLang))
      run('INSERT INTO profiles(user_id,language,language_set) VALUES(?,?,1)', id, regLang);
    else run('INSERT INTO profiles(user_id) VALUES(?)', id);
    const token = crypto.randomBytes(32).toString('hex');
    run('INSERT INTO sessions(token,user_id,expires_at,user_agent,ip) VALUES(?,?,?,?,?)', token, id, new Date(Date.now() + 90 * 864e5).toISOString(), S(req.headers['user-agent'], 200), ip);
    run('INSERT INTO login_activity(user_id,ip,user_agent,success) VALUES(?,?,?,1)', id, ip, S(req.headers['user-agent'], 200));
    return send(res, 201, { token, user: publicUser(one('SELECT * FROM users WHERE id=?', id)), first_user_admin: first });
  }
  if (seg[0] === 'auth' && seg[1] === 'login' && method === 'POST') {
    if (rateLimited(ip, 'auth', 20, 60_000)) return err(res, 429, 'rate limit');
    const email = S(body.email, 120).toLowerCase();
    // No maths captcha (owner instruction 2026-12-23). Brute-force guard:
    // 10 failed logins for this email+IP within 15 minutes pauses login
    // briefly; it clears itself, so nobody is locked out permanently.
    if (loginFailureCount(one, email, ip) >= 10)
      return err(res, 429, 'অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে — ১৫ মিনিট পরে আবার চেষ্টা করুন');
    const u = one('SELECT * FROM users WHERE email=?', email);
    if (!u || u.status === 'deleted' || !verifyPassword(String(body.password || ''), u.password_hash)) {
      recordLoginFailure(run, email, ip);
      if (u) run('INSERT INTO login_activity(user_id,ip,user_agent,success) VALUES(?,?,?,0)', u.id, ip, S(req.headers['user-agent'], 200));
      return err(res, 401, 'ইমেইল বা পাসওয়ার্ড ভুল — আবার ঠিক করে লিখুন');
    }
    clearLoginFailures(run, email, ip);
    if (u.status === 'suspended') return err(res, 403, 'অ্যাকাউন্ট বন্ধ করা হয়েছে');
    if (u.totp_enabled && !totpValid(u.totp_secret, String(body.totp_code || '')))
      return send(res, 401, { error: 'দুই ধাপ যাচাই: Authenticator অ্যাপের ৬ সংখ্যার কোড দিন', totp_required: true });
    if (u.deactivated_at) run("UPDATE users SET deactivated_at='' WHERE id=?", u.id);
    const token = crypto.randomBytes(32).toString('hex');
    run('INSERT INTO sessions(token,user_id,expires_at,user_agent,ip) VALUES(?,?,?,?,?)', token, u.id, new Date(Date.now() + 90 * 864e5).toISOString(), S(req.headers['user-agent'], 200), ip);
    run('INSERT INTO login_activity(user_id,ip,user_agent,success) VALUES(?,?,?,1)', u.id, ip, S(req.headers['user-agent'], 200));
    recordDevice(u.id, req, ip);
    run('INSERT INTO notifications(user_id,actor_id,type,text,ref_id) VALUES(?,?,?,?,NULL)',
      u.id, u.id, 'login_alert', 'নতুন লগইন হয়েছে — আপনি না হলে পাসওয়ার্ড বদলান');
    return send(res, 200, { token, user: publicUser(u) });
  }
  if (seg[0] === 'auth' && seg[1] === 'logout' && method === 'POST') {
    if (needAuth()) return;
    const token = (req.headers.authorization || '').slice(7);
    run('DELETE FROM sessions WHERE token=?', token);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'me' && method === 'GET') { if (needAuth()) return; return send(res, 200, { user: publicUser(me) }); }

  // --- profile / settings ---
  if (seg[0] === 'profile' && method === 'PUT') {
    if (needAuth()) return;
    if (body.name !== undefined && S(body.name, 80).length >= 2) run('UPDATE users SET name=? WHERE id=?', S(body.name, 80), me.id);
    const fields = ['username', 'bio', 'thought', 'avatar_url', 'cover_url', 'location', 'website', 'visibility', 'default_audience', 'language', 'theme', 'education', 'workplace', 'city', 'hometown', 'dob', 'gender'];
    if (body.dob !== undefined && body.dob && !/^\d{4}-\d{2}-\d{2}$/.test(S(body.dob, 10))) return err(res, 400, 'জন্মতারিখ YYYY-MM-DD আকারে দিন');
    for (const f of fields) if (body[f] !== undefined) {
      if (f === 'username' && body[f] && one('SELECT user_id FROM profiles WHERE username=? AND user_id<>?', S(body[f], 40), me.id))
        return err(res, 409, 'এই ইউজারনেম নেওয়া হয়ে গেছে');
      if (f === 'language') run('UPDATE profiles SET language=?, language_set=1 WHERE user_id=?', S(body[f], 12), me.id);
      else run(`UPDATE profiles SET ${f}=? WHERE user_id=?`, S(body[f], f === 'thought' ? 60 : 1000), me.id);
    }
    return send(res, 200, { user: publicUser(one('SELECT * FROM users WHERE id=?', me.id)) });
  }
  if (seg[0] === 'settings' && seg[1] === 'password' && method === 'POST') {
    if (needAuth()) return;
    if (!verifyPassword(String(body.current || ''), me.password_hash)) return err(res, 401, 'বর্তমান পাসওয়ার্ড ভুল');
    if (String(body.next || '').length < 6) return err(res, 400, 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষর');
    run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(String(body.next)), me.id);
    run('DELETE FROM sessions WHERE user_id=?', me.id);
    return send(res, 200, { ok: true, note: 'সব জায়গা থেকে লগআউট হয়ে গেছে — আবার লগইন করুন' });
  }
  if (seg[0] === 'settings' && seg[1] === 'delete-account' && method === 'POST') {
    if (needAuth()) return;
    if (!verifyPassword(String(body.password || ''), me.password_hash)) return err(res, 401, 'পাসওয়ার্ড ভুল');
    run("UPDATE users SET status='deleted', name='মুছে ফেলা অ্যাকাউন্ট', email=? WHERE id=?", `deleted-${me.id}@deleted.local`, me.id);
    run('DELETE FROM sessions WHERE user_id=?', me.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'users' && seg[1] && /^\d+$/.test(seg[1]) && method === 'GET') {
    const u = one('SELECT * FROM users WHERE id=?', Number(seg[1]));
    if (!u || u.status === 'deleted') return err(res, 404, 'ব্যবহারকারী পাওয়া যায়নি');
    const pub = publicUser(u);
    const rel = me ? {
      is_friend: !!one("SELECT 1 x FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))", me.id, u.id, u.id, me.id),
      request_sent: !!one("SELECT 1 x FROM friends WHERE status='pending' AND requester_id=? AND addressee_id=?", me.id, u.id),
      request_received: !!one("SELECT 1 x FROM friends WHERE status='pending' AND requester_id=? AND addressee_id=?", u.id, me.id),
      following: !!one('SELECT 1 x FROM followers WHERE follower_id=? AND following_id=?', me.id, u.id),
      blocked: !!one('SELECT 1 x FROM blocks WHERE blocker_id=? AND blocked_id=?', me.id, u.id),
    } : {};
    run("UPDATE posts SET publish_state='published' WHERE publish_state='scheduled' AND scheduled_at<>'' AND scheduled_at<=?", now());
    const posts = q("SELECT * FROM posts WHERE author_id=? AND status='active' AND publish_state='published' ORDER BY pinned DESC, id DESC LIMIT 50", u.id)
      .filter((p) => canSeePost(p, me)).map((p) => decoratePost(p, me?.id));
    const canSeeFriends = !me || me.id === u.id || rel.is_friend || (u.visibility || 'public') === 'public';
    const friends_list = canSeeFriends
      ? q(`SELECT u2.* FROM friends f JOIN users u2 ON u2.id = CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END
           WHERE f.status='accepted' AND (f.requester_id=? OR f.addressee_id=?) ORDER BY u2.name LIMIT 60`, u.id, u.id, u.id)
          .map((x) => { const px = publicUser(x); return { id: px.id, name: px.name, avatar_url: px.avatar_url, username: px.username }; })
      : [];
    return send(res, 200, { user: pub, relation: rel, posts, friends_list });
  }

  // --- upload (base64 JSON; type/size checked; video up to 200MB) ---
  if (seg[0] === 'upload' && method === 'POST') {
    if (needAuth()) return;
    const m = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[^;,]+)*;base64,(.+)$/i.exec(String(body.dataUrl || ''));
    const spec = m && UPLOAD_TYPES[m[1].toLowerCase()];
    if (!spec) return err(res, 400, 'এই ধরনের ফাইল দেওয়া যাবে না (ছবি/ভিডিও/অডিও/নথি/VTT চলবে)');
    const [ext, kind, maxSize] = spec;
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > maxSize) return err(res, 413, uploadTooBig(kind, maxSize, buf.length));
    const fname = `${me.id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, fname), buf);
    const urlPath = '/uploads/' + fname;
    run('INSERT INTO media(owner_id,url,kind,size) VALUES(?,?,?,?)', me.id, urlPath, kind, buf.length);
    return send(res, 201, { url: urlPath, kind, size: buf.length, file_name: S(body.name, 200), max_bytes: maxSize });
  }

  // --- albums (Facebook-style composer) ---
  if (seg[0] === 'albums' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const albums = q(`SELECT a.*, (SELECT COUNT(*) FROM posts p WHERE p.album_id=a.id AND p.status='active') post_count
      FROM albums a WHERE a.owner_id=? ORDER BY a.id DESC`, me.id);
    return send(res, 200, { albums });
  }
  if (seg[0] === 'albums' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    const name = S(body.name, 100);
    if (name.length < 1) return err(res, 400, 'অ্যালবামের নাম দিন');
    const r = run('INSERT INTO albums(owner_id,name) VALUES(?,?)', me.id, name);
    return send(res, 201, { album: one('SELECT * FROM albums WHERE id=?', Number(r.lastInsertRowid)) });
  }

  // --- posts / feed ---
  if (seg[0] === 'posts' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    const type = ['text', 'photo', 'video', 'reel', 'news'].includes(body.type) ? body.type : 'text';
    const p = {
      body: S(body.body), title: S(body.title, 300), description: S(body.description),
      hashtags: S(body.hashtags, 300), headline: S(body.headline, 300),
      category: S(body.category, 80), place: S(body.place, 120),
      media_url: S(body.media_url, 500), media_kind: S(body.media_kind, 20),
      audience: body.audience === 'close' || body.audience === 'custom' ? 'private'
        : body.audience === 'exclude' ? 'friends'
        : ['public', 'friends', 'private'].includes(body.audience) ? body.audience : 'public',
      group_id: body.group_id ? Number(body.group_id) : null,
      page_id: body.page_id ? Number(body.page_id) : null,
    };
    const mediaUrls = Array.isArray(body.media_urls)
      ? body.media_urls.map((u) => S(u, 500)).filter(Boolean).slice(0, 10) : [];
    if (!p.media_url && mediaUrls.length) p.media_url = mediaUrls[0];
    const qualityUrls = (body.quality_urls && typeof body.quality_urls === 'object')
      ? { sd: S(body.quality_urls.sd, 500), hd: S(body.quality_urls.hd, 500) } : {};
    const linkUrl = S(body.link_url, 1000);
    if (type === 'news' && !p.headline) return err(res, 400, 'খবরের শিরোনাম দিন');
    if ((type === 'video' || type === 'reel') && !p.media_url) return err(res, 400, 'ভিডিও আপলোড করুন');
    if (type === 'photo' && !p.media_url) return err(res, 400, 'ছবি আপলোড করুন');
    if (type === 'text' && !p.body && !body.poll && !linkUrl && !mediaUrls.length) return err(res, 400, 'কিছু লিখুন');
    let groupRow = null;
    if (p.group_id) {
      if (!one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', p.group_id, me.id))
        return err(res, 403, 'আগে গ্রুপে যোগ দিন');
      groupRow = one('SELECT * FROM groups_tbl WHERE id=?', p.group_id);
    }
    if (p.page_id) {
      const pg = one('SELECT * FROM pages WHERE id=?', p.page_id);
      const prole = pg && one('SELECT role FROM page_roles WHERE page_id=? AND user_id=?', pg.id, me.id)?.role;
      if (!pg || (pg.owner_id !== me.id && !['admin', 'editor'].includes(prole)))
        return err(res, 403, 'শুধু পেজ মালিক/অ্যাডমিন/এডিটর পেজে পোস্ট করতে পারবেন');
    }
    const publishState = body.draft ? 'draft'
      : (body.scheduled_at && new Date(body.scheduled_at) > new Date()) ? 'scheduled'
      : (groupRow?.approval_required && groupRow.owner_id !== me.id) ? 'pending' : 'published';
    const spamText = [p.body, p.title, p.headline, p.description].join(' ');
    const isSpam = (spamText.match(/https?:\/\//g) || []).length >= 3 || /(.)\1{14,}/.test(spamText) || /ফ্রি টাকা|free money|ক্যাসিনো|casino/i.test(spamText);
    const remixOf = body.remix_of_id && one('SELECT id FROM posts WHERE id=?', Number(body.remix_of_id))
      ? Number(body.remix_of_id) : null;
    const albumId = body.album_id && one('SELECT id FROM albums WHERE id=? AND owner_id=?', Number(body.album_id), me.id)
      ? Number(body.album_id) : null;
    const taggedIds = (Array.isArray(body.tagged_user_ids) ? body.tagged_user_ids : [])
      .map(Number).filter((id, i, a) => id && id !== me.id && a.indexOf(id) === i
        && one('SELECT id FROM users WHERE id=?', id)).slice(0, 20);
    // Unified spread switches captured at upload: body.spread = {platform:bool}
    // (legacy fb_crosspost still honoured). Staff skip approval; audience
    // items wait in the owner approval queue. Public audience only.
    const spreadReq = (body.spread && typeof body.spread === 'object') ? body.spread : {};
    const wantSpread = PLATFORMS.map((pl) => pl.id).filter((id) =>
      spreadReq[id] === true || spreadReq[id] === 1 || spreadReq[id] === '1'
      || (id === 'facebook' && (body.fb_crosspost === true || body.fb_crosspost === 1 || body.fb_crosspost === '1')));
    const spreadPlatforms = (p.audience === 'public' && !p.group_id)
      ? wantSpread.filter((id) => PLATFORMS.find((pl) => pl.id === id).types.includes(type)) : [];
    const fbCross = spreadPlatforms.includes('facebook') ? 1 : 0;
    const spreadStatus = isStaff(me) ? 'pending' : 'pending_approval';
    const r = run(`INSERT INTO posts(author_id,type,body,title,description,hashtags,headline,category,place,media_url,media_kind,audience,group_id,page_id,feeling,checkin,bg_color,captions,publish_state,scheduled_at,spam_flag,quality_urls,caption_vtt_url,trim_start,trim_end,cover_url,remix_of_id,media_urls,link_url,link_title,link_description,link_image,age_gate,comment_approval,fb_crosspost,fb_status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      me.id, type, p.body, p.title, p.description, p.hashtags, p.headline, p.category, p.place,
      p.media_url, p.media_kind, p.audience, p.group_id, p.page_id,
      S(body.feeling, 80), S(body.checkin, 120), S(body.bg_color, 30), S(body.captions, 2000),
      publishState, publishState === 'scheduled' ? new Date(body.scheduled_at).toISOString() : '', isSpam ? 1 : 0,
      JSON.stringify(qualityUrls), S(body.caption_vtt_url, 500),
      body.trim_start !== undefined && Number.isFinite(Number(body.trim_start)) ? Number(body.trim_start) : null,
      body.trim_end !== undefined && Number.isFinite(Number(body.trim_end)) ? Number(body.trim_end) : null,
      S(body.cover_url, 500), remixOf, JSON.stringify(mediaUrls),
      linkUrl, S(body.link_title, 300), S(body.link_description, 1000), S(body.link_image, 1000),
      Number(body.age_gate) === 18 || body.age_gate === true ? 18 : 0,
      body.comment_approval ? 1 : 0, fbCross, fbCross ? spreadStatus : 'not_requested');
    const audIds = (v) => (Array.isArray(v) ? v : []).map(Number)
      .filter((id, i, a) => id && id !== me.id && a.indexOf(id) === i
        && one('SELECT id FROM users WHERE id=?', id)).slice(0, 100);
    run('UPDATE posts SET album_id=?,ai_label=?,music_url=?,music_label=?,tagged_user_ids=?,audience_close=?,audience_include=?,audience_exclude=? WHERE id=?',
      albumId, body.ai_label ? 1 : 0, S(body.music_url, 500), S(body.music_label, 200),
      JSON.stringify(taggedIds), body.audience === 'close' ? 1 : 0,
      JSON.stringify(body.audience === 'custom' ? audIds(body.audience_include_ids) : []),
      JSON.stringify(body.audience === 'exclude' ? audIds(body.audience_exclude_ids) : []),
      Number(r.lastInsertRowid));
    for (const tid of taggedIds)
      notify(tid, me.id, 'tag', `${me.name} আপনাকে পোস্টে ট্যাগ করেছেন`, Number(r.lastInsertRowid));
    let post = one('SELECT * FROM posts WHERE id=?', Number(r.lastInsertRowid));
    if (spreadPlatforms.length) {
      run('UPDATE posts SET spread_platforms=? WHERE id=?', JSON.stringify(spreadPlatforms), post.id);
      socialWorker.enqueue(post, spreadPlatforms, { staff: isStaff(me) });
      post = one('SELECT * FROM posts WHERE id=?', post.id);
    }
    if (body.poll && S(body.poll.question, 300) && Array.isArray(body.poll.options)) {
      const opts = body.poll.options.map((o) => S(o, 120)).filter(Boolean).slice(0, 6);
      if (opts.length >= 2) {
        run('INSERT INTO polls(post_id,question) VALUES(?,?)', post.id, S(body.poll.question, 300));
        for (const o of opts) run('INSERT INTO poll_options(post_id,text) VALUES(?,?)', post.id, o);
      }
    }
    if (isSpam) run('INSERT INTO reports(reporter_id,target_type,target_id,reason) VALUES(?,?,?,?)',
      me.id, 'post', post.id, 'স্বয়ংক্রিয় স্প্যাম সন্দেহ (AI heuristics) — মডারেশন যাচাই করুন');
    for (const m of (p.body + ' ' + p.description).matchAll(/@([a-zA-Z0-9_.-]+)/g)) {
      const prof = one('SELECT user_id FROM profiles WHERE username=?', m[1]);
      if (prof) notify(prof.user_id, me.id, 'mention', `${me.name} আপনাকে পোস্টে মেনশন করেছেন`, post.id);
    }
    if (spreadPlatforms.length && publishState === 'published' && isStaff(me))
      socialWorker.processAll().catch(() => {}); // async; ledger records real result
    const spreadLabels = spreadPlatforms.map((id) => PLATFORMS.find((pl) => pl.id === id).label).join(', ');
    return send(res, 201, { post: decoratePost(post, me.id), spread_platforms: spreadPlatforms,
      note: publishState === 'draft' ? 'খসড়া (draft) সেভ হয়েছে' : publishState === 'scheduled' ? 'নির্ধারিত সময়ে প্রকাশ হবে'
        : publishState === 'pending' ? 'গ্রুপ অ্যাডমিনের অনুমোদনের অপেক্ষায়'
        : spreadPlatforms.length && !isStaff(me)
          ? 'প্রকাশ হয়েছে — বাইরে ছড়ানো (' + spreadLabels + ') মালিকের অনুমতির অপেক্ষায় আছে'
        : spreadPlatforms.length
          ? 'প্রকাশ হয়েছে — বাইরে ছড়ানো হচ্ছে (' + spreadLabels + '); চাবি বসানো না থাকলে অপেক্ষায় থাকবে, অ্যাডমিন প্যানেলে অবস্থা দেখুন'
        : 'প্রকাশ হয়েছে' });
  }
  if (seg[0] === 'feed' && method === 'GET') {
    run("UPDATE posts SET publish_state='published' WHERE publish_state='scheduled' AND scheduled_at<>'' AND scheduled_at<=?", now());
    const type = url.searchParams.get('type'); // strict section filtering
    const tab = url.searchParams.get('tab') || 'all'; // all|friends|following|latest
    let rows;
    if (type) rows = q("SELECT * FROM posts WHERE status='active' AND publish_state='published' AND type=? ORDER BY pinned DESC, id DESC LIMIT 100", type);
    else rows = q("SELECT * FROM posts WHERE status='active' AND publish_state='published' ORDER BY id DESC LIMIT 200");
    let visible = rows.filter((p) => canSeePost(p, me));
    if (me) {
      const hidden = new Set(q('SELECT post_id FROM hidden_posts WHERE user_id=?', me.id).map((r) => r.post_id));
      const snoozed = new Set(q('SELECT author_id FROM snoozed_authors WHERE user_id=? AND until>?', me.id, now()).map((r) => r.author_id));
      visible = visible.filter((p) => !hidden.has(p.id) && !snoozed.has(p.author_id));
      if (tab === 'friends') {
        const fr = new Set(q("SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", me.id, me.id, me.id).map((r) => r.id));
        visible = visible.filter((p) => p.author_id === me.id || fr.has(p.author_id));
      } else if (tab === 'following') {
        const fo = new Set(q('SELECT following_id id FROM followers WHERE follower_id=?', me.id).map((r) => r.id));
        visible = visible.filter((p) => p.author_id === me.id || fo.has(p.author_id));
      }
    }
    if (url.searchParams.get('rank') === 'recommended') {
      const score = (p) => (one('SELECT COUNT(*) c FROM reactions WHERE post_id=?', p.id).c * 3)
        + (one('SELECT COUNT(*) c FROM comments WHERE post_id=?', p.id).c * 2) + (p.views || 0)
        + Math.max(0, 48 - (Date.now() - new Date(p.created_at.replace(' ', 'T') + 'Z').getTime()) / 36e5);
      visible.sort((a, b) => score(b) - score(a) || b.id - a.id);
    } else if (tab !== 'latest' && !type) visible.sort((a, b) => (b.pinned - a.pinned) || (b.id - a.id));
    return send(res, 200, { posts: visible.slice(0, 100).map((p) => decoratePost(p, me?.id)) });
  }
  if (seg[0] === 'posts' && seg[1] && !seg[2] && method === 'GET') {
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !canSeePost(p, me)) return err(res, 404, 'পোস্ট পাওয়া যায়নি');
    run('UPDATE posts SET views=views+1 WHERE id=?', p.id);
    const comments = q("SELECT c.*, u.name author_name, COALESCE(pr.avatar_url,'') author_avatar, COALESCE(pr.username,'') author_username FROM comments c JOIN users u ON u.id=c.author_id LEFT JOIN profiles pr ON pr.user_id=u.id WHERE c.post_id=? AND c.status='active' ORDER BY c.id", p.id)
      .map((c) => ({ ...c, author: { id: c.author_id, name: c.author_name, avatar_url: c.author_avatar, username: c.author_username }, reaction_count: one('SELECT COUNT(*) c FROM comment_reactions WHERE comment_id=?', c.id).c,
        my_reaction: me ? one('SELECT type FROM comment_reactions WHERE comment_id=? AND user_id=?', c.id, me.id)?.type || null : null }));
    return send(res, 200, { post: decoratePost(one('SELECT * FROM posts WHERE id=?', p.id), me?.id), comments });
  }
  if (seg[0] === 'posts' && seg[1] && method === 'DELETE') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পোস্ট পাওয়া যায়নি');
    if (p.author_id !== me.id && !isStaff(me)) return err(res, 403, 'অনুমতি নেই');
    run("UPDATE posts SET status='removed' WHERE id=?", p.id);
    if (isStaff(me) && p.author_id !== me.id) audit(me.id, 'remove_post', String(p.id));
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'posts' && seg[2] === 'react' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !canSeePost(p, me)) return err(res, 404, 'পোস্ট পাওয়া যায়নি');
    const type = REACTIONS.includes(body.type) ? body.type : 'like';
    const existing = one('SELECT type FROM reactions WHERE post_id=? AND user_id=?', p.id, me.id);
    if (existing && existing.type === type) run('DELETE FROM reactions WHERE post_id=? AND user_id=?', p.id, me.id);
    else {
      run('INSERT INTO reactions(post_id,user_id,type) VALUES(?,?,?) ON CONFLICT(post_id,user_id) DO UPDATE SET type=excluded.type', p.id, me.id, type);
      notify(p.author_id, me.id, 'reaction', `${me.name} আপনার পোস্টে রিঅ্যাকশন দিয়েছেন`, p.id);
    }
    return send(res, 200, { post: decoratePost(one('SELECT * FROM posts WHERE id=?', p.id), me.id) });
  }
  if (seg[0] === 'posts' && seg[2] === 'comments' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !canSeePost(p, me)) return err(res, 404, 'পোস্ট পাওয়া যায়নি');
    const text = S(body.body, 2000);
    const commentMedia = S(body.media_url, 500);
    if (!text && !commentMedia) return err(res, 400, 'মন্তব্য লিখুন বা ছবি/GIF দিন');
    const parent = body.parent_id ? one('SELECT * FROM comments WHERE id=? AND post_id=?', Number(body.parent_id), p.id) : null;
    // Phase 5: keyword filter (author + commenter + platform lists) and
    // per-post comment approval hold the comment as status='pending'.
    const hold = commentHoldReason(q, one, p, me.id, text);
    const r = run('INSERT INTO comments(post_id,author_id,body,parent_id,media_url,status) VALUES(?,?,?,?,?,?)',
      p.id, me.id, text, parent ? parent.id : null, commentMedia, hold ? 'pending' : 'active');
    notify(p.author_id, me.id, 'comment',
      hold ? `${me.name}-এর মন্তব্য আপনার অনুমোদনের অপেক্ষায় আছে` : `${me.name} আপনার পোস্টে মন্তব্য করেছেন`, p.id);
    if (parent) notify(parent.author_id, me.id, 'comment_reply', `${me.name} আপনার মন্তব্যের উত্তর দিয়েছেন`, p.id);
    for (const m of text.matchAll(/@([a-zA-Z0-9_.-]+)/g)) {
      const prof = one('SELECT user_id FROM profiles WHERE username=?', m[1]);
      if (prof) notify(prof.user_id, me.id, 'mention', `${me.name} আপনাকে মন্তব্যে মেনশন করেছেন`, p.id);
    }
    return send(res, 201, { held: !!hold,
      note: hold ? 'মন্তব্যটি অনুমোদনের অপেক্ষায় রাখা হয়েছে' : '',
      comment: (() => { const c = one("SELECT c.*, u.name author_name, COALESCE(pr.avatar_url,'') author_avatar, COALESCE(pr.username,'') author_username FROM comments c JOIN users u ON u.id=c.author_id LEFT JOIN profiles pr ON pr.user_id=u.id WHERE c.id=?", Number(r.lastInsertRowid));
        return { ...c, author: { id: c.author_id, name: c.author_name, avatar_url: c.author_avatar, username: c.author_username } }; })() });
  }
  if (seg[0] === 'posts' && seg[2] === 'share' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !canSeePost(p, me)) return err(res, 404, 'পোস্ট পাওয়া যায়নি');
    if (body.user_id) { // share through messenger
      const target = Number(body.user_id);
      if (!one('SELECT id FROM users WHERE id=?', target)) return err(res, 404, 'ব্যবহারকারী পাওয়া যায়নি');
      let conv = one(`SELECT c.id FROM conversations c JOIN conversation_members a ON a.conversation_id=c.id AND a.user_id=?
        JOIN conversation_members b ON b.conversation_id=c.id AND b.user_id=? WHERE c.is_group=0 LIMIT 1`, me.id, target);
      if (!conv) { const cr = run('INSERT INTO conversations DEFAULT VALUES'); conv = { id: Number(cr.lastInsertRowid) };
        run('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?),(?,?)', conv.id, me.id, conv.id, target); }
      run('INSERT INTO messages(conversation_id,sender_id,body) VALUES(?,?,?)', conv.id, me.id,
        'শেয়ার করা পোস্ট: ' + (p.headline || p.title || p.body.slice(0, 200)) + ' (#post-' + p.id + ')');
      run('INSERT INTO shares(post_id,user_id) VALUES(?,?)', p.id, me.id);
      notify(target, me.id, 'share', `${me.name} মেসেঞ্জারে একটি পোস্ট শেয়ার করেছেন`, p.id);
      return send(res, 201, { ok: true, conversation_id: conv.id, note: 'মেসেঞ্জারে শেয়ার হয়েছে' });
    }
    const shareGroup = body.group_id ? Number(body.group_id) : null;
    const sharePage = body.page_id ? Number(body.page_id) : null;
    if (shareGroup && !one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', shareGroup, me.id))
      return err(res, 403, 'আগে গ্রুপে যোগ দিন');
    if (sharePage) { const pg = one('SELECT * FROM pages WHERE id=?', sharePage);
      if (!pg || pg.owner_id !== me.id) return err(res, 403, 'শুধু নিজের পেজে শেয়ার করা যাবে'); }
    // Share sheet: caption (note) becomes the sharer's own text; the original
    // post is shown quoted via shared_from_id. Default audience is the
    // ORIGINAL post's audience (never silently widened to Public); an
    // explicit valid choice from the sheet is honoured. Group shares stay
    // public inside the group.
    const origAud = p.audience_close ? 'close'
      : parseJson(p.audience_include, []).length
        || parseJson(p.audience_exclude, []).length ? 'private' : p.audience;
    const wantAud = ['public', 'friends', 'private', 'close'].includes(body.audience)
      ? body.audience : origAud;
    const shareAud = shareGroup ? 'public'
      : wantAud === 'close' ? 'private'
      : ['public', 'friends', 'private'].includes(wantAud) ? wantAud : 'private';
    const note = S(body.note, 1000);
    const r = run(`INSERT INTO posts(author_id,type,body,title,description,hashtags,headline,category,place,media_url,media_kind,audience,shared_from_id,group_id,page_id)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      me.id, p.type, note || p.body, note ? '' : p.title, note ? '' : p.description, p.hashtags,
      note ? '' : p.headline, p.category, p.place, note ? '' : p.media_url, p.media_kind,
      shareAud, p.id, shareGroup, sharePage);
    const newId = Number(r.lastInsertRowid);
    if (!shareGroup && wantAud === 'close')
      run('UPDATE posts SET audience_close=1 WHERE id=?', newId);
    run('INSERT INTO shares(post_id,user_id,new_post_id) VALUES(?,?,?)', p.id, me.id, newId);
    notify(p.author_id, me.id, 'share', `${me.name} আপনার পোস্ট শেয়ার করেছেন`, p.id);
    return send(res, 201, { post: decoratePost(one('SELECT * FROM posts WHERE id=?', newId), me.id) });
  }
  if (seg[0] === 'posts' && seg[2] === 'save' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পোস্ট পাওয়া যায়নি');
    if (one('SELECT 1 x FROM saved_posts WHERE user_id=? AND post_id=?', me.id, p.id)) {
      run('DELETE FROM saved_posts WHERE user_id=? AND post_id=?', me.id, p.id);
      return send(res, 200, { saved: false });
    }
    run('INSERT INTO saved_posts(user_id,post_id) VALUES(?,?)', me.id, p.id);
    return send(res, 200, { saved: true });
  }
  if (seg[0] === 'saved' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const term = (url.searchParams.get('q') || '').trim();
    let rows = q('SELECT p.* FROM saved_posts s JOIN posts p ON p.id=s.post_id WHERE s.user_id=? ORDER BY s.created_at DESC', me.id);
    if (term) rows = rows.filter((p) => JSON.stringify([p.body, p.title, p.headline, p.hashtags]).toLowerCase().includes(term.toLowerCase()));
    return send(res, 200, { posts: rows.filter((p) => canSeePost(p, me)).map((p) => decoratePost(p, me.id)) });
  }
  if (seg[0] === 'memories' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const rows = q("SELECT * FROM posts WHERE author_id=? AND status='active' AND created_at < datetime('now','-1 day') ORDER BY created_at DESC LIMIT 50", me.id);
    return send(res, 200, { posts: rows.map((p) => decoratePost(p, me.id)) });
  }

  // --- stories (24h) ---
  if (seg[0] === 'stories' && method === 'GET' && !seg[1]) {
    let rows = q("SELECT s.*, u.name author_name, COALESCE(pr.avatar_url,'') author_avatar FROM stories s JOIN users u ON u.id=s.author_id LEFT JOIN profiles pr ON pr.user_id=u.id WHERE s.expires_at > datetime('now') ORDER BY s.id DESC LIMIT 100");
    rows = rows.filter((s) => {
      if (!me) return s.audience === 'public';
      if (s.author_id === me.id || s.audience === 'public') return true;
      if (s.audience === 'close') return !!one('SELECT 1 x FROM close_friends WHERE user_id=? AND friend_id=?', s.author_id, me.id);
      return !!one("SELECT 1 x FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))", s.author_id, me.id, me.id, s.author_id);
    }).map((s) => ({ ...decorateStory(s, me?.id), view_count: one('SELECT COUNT(*) c FROM story_views WHERE story_id=?', s.id).c,
      reaction_count: one('SELECT COUNT(*) c FROM story_reactions WHERE story_id=?', s.id).c }));
    return send(res, 200, { stories: rows });
  }
  if (seg[0] === 'stories' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (!S(body.body, 500) && !S(body.media_url, 500) && !S(body.question, 300)) return err(res, 400, 'লেখা বা ছবি/ভিডিও দিন');
    const aud = ['public', 'friends', 'close'].includes(body.audience) ? body.audience : 'public';
    const pollOptions = Array.isArray(body.poll_options)
      ? body.poll_options.map((o) => S(o, 80)).filter(Boolean).slice(0, 4) : [];
    const r = run('INSERT INTO stories(author_id,body,media_url,audience,bg_color,sticker,question,music_label,poll_options) VALUES(?,?,?,?,?,?,?,?,?)',
      me.id, S(body.body, 500), S(body.media_url, 500), aud,
      S(body.bg_color, 30), S(body.sticker, 80), S(body.question, 300), S(body.music_label, 120),
      pollOptions.length >= 2 ? JSON.stringify(pollOptions) : '');
    return send(res, 201, { story: decorateStory(one('SELECT * FROM stories WHERE id=?', Number(r.lastInsertRowid)), me.id) });
  }

  // --- friends & followers ---
  if (seg[0] === 'friends' && seg[1] === 'request' && method === 'POST') {
    if (needAuth()) return;
    const target = Number(body.user_id);
    if (!target || target === me.id) return err(res, 400, 'ভুল ব্যবহারকারী');
    if (!one('SELECT id FROM users WHERE id=?', target)) return err(res, 404, 'ব্যবহারকারী পাওয়া যায়নি');
    if (one("SELECT 1 x FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))", me.id, target, target, me.id))
      return err(res, 409, 'আগেই বন্ধু আছেন');
    run("INSERT INTO friends(requester_id,addressee_id,status) VALUES(?,?,'pending') ON CONFLICT(requester_id,addressee_id) DO UPDATE SET status='pending'", me.id, target);
    notify(target, me.id, 'friend_request', `${me.name} বন্ধু হতে চেয়েছেন`, me.id);
    return send(res, 201, { ok: true });
  }
  if (seg[0] === 'friends' && seg[1] === 'respond' && method === 'POST') {
    if (needAuth()) return;
    const from = Number(body.user_id);
    const accept = body.action === 'accept';
    const r = run("UPDATE friends SET status=? WHERE requester_id=? AND addressee_id=? AND status='pending'",
      accept ? 'accepted' : 'rejected', from, me.id);
    if (!r.changes) return err(res, 404, 'অনুরোধ পাওয়া যায়নি');
    if (accept) notify(from, me.id, 'friend_accept', `${me.name} আপনার বন্ধু অনুরোধ গ্রহণ করেছেন`, me.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'friends' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const friendIds = q(`SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id
      FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)`, me.id, me.id, me.id).map((r) => r.id);
    const mutual = (uid) => {
      const ids = q(`SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id
        FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)`, uid, uid, uid)
        .map((r) => r.id).filter((id) => friendIds.includes(id));
      return { mutual_count: ids.length,
        mutual_avatars: ids.slice(0, 2).map((id) => { const u = one('SELECT * FROM users WHERE id=?', id);
          const pu = u ? publicUser(u) : {}; return { id, name: pu.name || '', avatar_url: pu.avatar_url || '' }; }) };
    };
    const friends = q(`SELECT u.* FROM friends f JOIN users u ON u.id=CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END
      WHERE f.status='accepted' AND (f.requester_id=? OR f.addressee_id=?)`, me.id, me.id, me.id)
      .map((u) => ({ ...publicUser(u), ...mutual(u.id) }));
    const requests = q(`SELECT u.*, f.created_at requested_at FROM friends f JOIN users u ON u.id=f.requester_id
      WHERE f.status='pending' AND f.addressee_id=? ORDER BY f.created_at DESC`, me.id)
      .map((u) => ({ ...publicUser(u), requested_at: u.requested_at, ...mutual(u.id) }));
    const suggestions = q(`SELECT * FROM users WHERE id<>? AND status='active' AND id NOT IN
      (SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END FROM friends WHERE requester_id=? OR addressee_id=?)
      LIMIT 30`, me.id, me.id, me.id, me.id).map((u) => ({ ...publicUser(u), ...mutual(u.id) }));
    const online_count = friends.filter((u) => u.online).length;
    return send(res, 200, { friends, requests, suggestions, online_count });
  }
  if (seg[0] === 'follow' && method === 'POST') {
    if (needAuth()) return;
    const target = Number(body.user_id);
    if (!target || target === me.id) return err(res, 400, 'ভুল ব্যবহারকারী');
    if (one('SELECT 1 x FROM followers WHERE follower_id=? AND following_id=?', me.id, target)) {
      run('DELETE FROM followers WHERE follower_id=? AND following_id=?', me.id, target);
      return send(res, 200, { following: false });
    }
    run('INSERT INTO followers(follower_id,following_id) VALUES(?,?)', me.id, target);
    notify(target, me.id, 'follow', `${me.name} আপনাকে ফলো করেছেন`, me.id);
    return send(res, 200, { following: true });
  }
  if (seg[0] === 'blocked' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { blocked: q(
      'SELECT u.id,u.name,u.username,u.avatar_url FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=? ORDER BY u.name', me.id) });
  }
  if (seg[0] === 'block' && method === 'POST') {
    if (needAuth()) return;
    const target = Number(body.user_id);
    if (one('SELECT 1 x FROM blocks WHERE blocker_id=? AND blocked_id=?', me.id, target)) {
      run('DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?', me.id, target);
      return send(res, 200, { blocked: false });
    }
    run('INSERT INTO blocks(blocker_id,blocked_id) VALUES(?,?)', me.id, target);
    return send(res, 200, { blocked: true });
  }

  // --- groups ---
  if (seg[0] === 'groups' && method === 'GET' && !seg[1]) {
    const rows = q(`SELECT g.*, u.name owner_name,
      (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) member_count FROM groups_tbl g JOIN users u ON u.id=g.owner_id ORDER BY g.id DESC`);
    const visible = rows.filter((g) => g.privacy_level !== 'hidden' || (me && (g.owner_id === me.id ||
      one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id))));
    return send(res, 200, { groups: visible.map((g) => ({ ...g, joined: me ? !!one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id) : false, invited: me ? !!one("SELECT 1 x FROM group_invites WHERE group_id=? AND invitee_id=? AND status='pending'", g.id, me.id) : false })) });
  }
  if (seg[0] === 'groups' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.name, 100).length < 2) return err(res, 400, 'গ্রুপের নাম দিন');
    const level = ['public', 'private', 'hidden'].includes(body.privacy_level) ? body.privacy_level
      : body.privacy === 'private' ? 'private' : 'public';
    const r = run('INSERT INTO groups_tbl(name,description,privacy,owner_id,privacy_level,rules,approval_required) VALUES(?,?,?,?,?,?,?)',
      S(body.name, 100), S(body.description, 1000), level === 'public' ? 'public' : 'private', me.id, level,
      S(body.rules, 2000), body.approval_required ? 1 : 0);
    const gid = Number(r.lastInsertRowid);
    run("INSERT INTO group_members(group_id,user_id,role) VALUES(?,?,'admin')", gid, me.id);
    for (const uid of (Array.isArray(body.invite_user_ids) ? body.invite_user_ids : [])
      .map(Number).filter((id, i, a) => id && id !== me.id && a.indexOf(id) === i
        && one('SELECT id FROM users WHERE id=?', id)).slice(0, 50)) {
      run('INSERT INTO group_invites(group_id,inviter_id,invitee_id) VALUES(?,?,?)', gid, me.id, uid);
      notify(uid, me.id, 'group_invite', `${me.name} আপনাকে “${S(body.name, 100)}” গ্রুপে ডেকেছেন`, gid);
    }
    return send(res, 201, { group: one('SELECT * FROM groups_tbl WHERE id=?', gid) });
  }
  if (seg[0] === 'groups' && seg[1] && method === 'GET' && !seg[2]) {
    const g = one('SELECT g.*, u.name owner_name FROM groups_tbl g JOIN users u ON u.id=g.owner_id WHERE g.id=?', Number(seg[1]));
    if (!g) return err(res, 404, 'গ্রুপ পাওয়া যায়নি');
    const members = q('SELECT u.*, m.role member_role FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=?', g.id)
      .map((u) => ({ ...publicUser(u), member_role: u.member_role }));
    const posts = q("SELECT * FROM posts WHERE group_id=? AND status='active' AND publish_state='published' ORDER BY pinned DESC, id DESC LIMIT 50", g.id)
      .filter((p) => canSeePost(p, me)).map((p) => decoratePost(p, me?.id));
    return send(res, 200, { group: { ...g, joined: me ? !!one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id) : false }, members, posts });
  }
  if (seg[0] === 'groups' && seg[2] === 'join' && method === 'POST') {
    if (needAuth()) return;
    const g = one('SELECT * FROM groups_tbl WHERE id=?', Number(seg[1]));
    if (!g) return err(res, 404, 'গ্রুপ পাওয়া যায়নি');
    if (one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id)) {
      if (g.owner_id === me.id) return err(res, 400, 'মালিক গ্রুপ ছাড়তে পারবেন না');
      run('DELETE FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id);
      return send(res, 200, { joined: false });
    }
    if (g.privacy_level === 'private' || g.privacy_level === 'hidden') {
      run("INSERT INTO group_join_requests(group_id,user_id,status) VALUES(?,?,'pending') ON CONFLICT(group_id,user_id) DO UPDATE SET status='pending'", g.id, me.id);
      notify(g.owner_id, me.id, 'group_request', `${me.name} আপনার গ্রুপে যোগ দিতে চেয়েছেন`, g.id);
      return send(res, 200, { joined: false, requested: true, note: 'যোগদানের অনুরোধ পাঠানো হয়েছে — অ্যাডমিন অনুমোদন করলে যোগ দিতে পারবেন' });
    }
    run('INSERT INTO group_members(group_id,user_id) VALUES(?,?)', g.id, me.id);
    notify(g.owner_id, me.id, 'group_join', `${me.name} আপনার গ্রুপে যোগ দিয়েছেন`, g.id);
    return send(res, 200, { joined: true });
  }

  // --- pages ---
  if (seg[0] === 'pages' && method === 'GET' && !seg[1]) {
    const rows = q(`SELECT p.*, u.name owner_name,
      (SELECT COUNT(*) FROM page_followers f WHERE f.page_id=p.id) follower_count
      FROM pages p JOIN users u ON u.id=p.owner_id ORDER BY p.id DESC`);
    return send(res, 200, { pages: rows.map((p) => ({ ...p, following: me ? !!one('SELECT 1 x FROM page_followers WHERE page_id=? AND user_id=?', p.id, me.id) : false })) });
  }
  if (seg[0] === 'pages' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.name, 100).length < 2) return err(res, 400, 'পেজের নাম দিন');
    const pun = S(body.username, 40);
    if (pun && one('SELECT id FROM pages WHERE username=?', pun)) return err(res, 409, 'এই পেজ ইউজারনেম নেওয়া হয়ে গেছে');
    const r = run('INSERT INTO pages(name,category,description,owner_id,username) VALUES(?,?,?,?,?)',
      S(body.name, 100), S(body.category, 80), S(body.description, 1000), me.id, pun);
    return send(res, 201, { page: one('SELECT * FROM pages WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'pages' && seg[1] && method === 'GET' && !seg[2]) {
    const p = one('SELECT p.*, u.name owner_name FROM pages p JOIN users u ON u.id=p.owner_id WHERE p.id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পেজ পাওয়া যায়নি');
    const posts = q("SELECT * FROM posts WHERE page_id=? AND status='active' AND publish_state='published' ORDER BY pinned DESC, id DESC LIMIT 50", p.id)
      .filter((x) => canSeePost(x, me)).map((x) => decoratePost(x, me?.id));
    return send(res, 200, { page: { ...p, follower_count: one('SELECT COUNT(*) c FROM page_followers WHERE page_id=?', p.id).c, following: me ? !!one('SELECT 1 x FROM page_followers WHERE page_id=? AND user_id=?', p.id, me.id) : false }, posts });
  }
  if (seg[0] === 'pages' && seg[2] === 'follow' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM pages WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পেজ পাওয়া যায়নি');
    if (one('SELECT 1 x FROM page_followers WHERE page_id=? AND user_id=?', p.id, me.id)) {
      run('DELETE FROM page_followers WHERE page_id=? AND user_id=?', p.id, me.id);
      return send(res, 200, { following: false });
    }
    run("INSERT INTO page_followers(page_id,user_id,created_at) VALUES(?,?,datetime('now'))", p.id, me.id);
    notify(p.owner_id, me.id, 'page_follow', `${me.name} আপনার পেজ ফলো করেছেন`, p.id);
    return send(res, 200, { following: true });
  }

  // --- messenger (SSE realtime + REST) ---
  if (seg[0] === 'messages' && seg[1] === 'stream' && method === 'GET') {
    if (needAuth()) return;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('event: ready\ndata: {}\n\n');
    if (!sseClients.has(me.id)) sseClients.set(me.id, new Set());
    sseClients.get(me.id).add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
    req.on('close', () => { clearInterval(ping); sseClients.get(me.id)?.delete(res); });
    return;
  }
  if (seg[0] === 'conversations' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    run("DELETE FROM messages WHERE expires_at<>'' AND expires_at<=?", now());
    const rows = q(`SELECT c.id, c.title, c.is_group, c.disappearing_seconds, c.request_status, c.requester_id, m.archived, m.muted,
      (SELECT u.name FROM conversation_members m2 JOIN users u ON u.id=m2.user_id WHERE m2.conversation_id=c.id AND m2.user_id<>? LIMIT 1) other_name,
      (SELECT m2.user_id FROM conversation_members m2 WHERE m2.conversation_id=c.id AND m2.user_id<>? LIMIT 1) other_id,
      (SELECT COALESCE(pr.avatar_url,'') FROM conversation_members m2 LEFT JOIN profiles pr ON pr.user_id=m2.user_id WHERE m2.conversation_id=c.id AND m2.user_id<>? LIMIT 1) other_avatar,
      (SELECT CASE WHEN unsent=1 THEN 'বার্তা ফেরত নেওয়া হয়েছে' ELSE body END FROM messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1) last_body,
      (SELECT u.last_active_at FROM conversation_members m2 JOIN users u ON u.id=m2.user_id WHERE m2.conversation_id=c.id AND m2.user_id<>? LIMIT 1) other_last_active,
      (SELECT COUNT(*) FROM conversation_members m2 WHERE m2.conversation_id=c.id) member_count,
      (SELECT created_at FROM messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1) last_at,
      (SELECT COUNT(*) FROM messages WHERE conversation_id=c.id AND sender_id<>? AND (m.last_read_at='' OR m.last_read_at IS NULL OR created_at>m.last_read_at)) unread_count
      FROM conversations c JOIN conversation_members m ON m.conversation_id=c.id AND m.user_id=?
      WHERE NOT (c.request_status IN ('pending','declined') AND c.requester_id<>?)
      ORDER BY last_at DESC`, me.id, me.id, me.id, me.id, me.id, me.id, me.id);
    return send(res, 200, { conversations: rows, unread_total: rows.reduce((x, r) => x + (r.unread_count || 0), 0) });
  }
  if (seg[0] === 'conversations' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    const target = Number(body.user_id);
    if (!target || target === me.id || !one('SELECT id FROM users WHERE id=?', target)) return err(res, 400, 'ভুল ব্যবহারকারী');
    const existing = one(`SELECT c.id FROM conversations c
      JOIN conversation_members a ON a.conversation_id=c.id AND a.user_id=?
      JOIN conversation_members b ON b.conversation_id=c.id AND b.user_id=? LIMIT 1`, me.id, target);
    if (existing) return send(res, 200, { conversation_id: existing.id,
      request_status: one('SELECT request_status FROM conversations WHERE id=?', existing.id)?.request_status || 'accepted' });
    const friends = isFriend(me.id, target);
    const r = run('INSERT INTO conversations(request_status,requester_id) VALUES(?,?)',
      friends ? 'accepted' : 'pending', friends ? null : me.id);
    const cid = Number(r.lastInsertRowid);
    run('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?),(?,?)', cid, me.id, cid, target);
    if (!friends) notify(target, me.id, 'message_request', `${me.name} আপনাকে বার্তা পাঠাতে চেয়েছেন (message request)`, cid);
    return send(res, 201, { conversation_id: cid, request_status: friends ? 'accepted' : 'pending',
      note: friends ? '' : 'বন্ধু না হওয়ায় এটি message request হিসেবে যাবে — তিনি গ্রহণ করলে তালিকায় দেখাবে' });
  }
  if (seg[0] === 'conversations' && seg[1] && seg[2] === 'messages' && method === 'GET') {
    if (needAuth()) return;
    const cid = Number(seg[1]);
    if (!one('SELECT 1 x FROM conversation_members WHERE conversation_id=? AND user_id=?', cid, me.id)) return err(res, 403, 'অনুমতি নেই');
    run("UPDATE conversation_members SET last_read_at=datetime('now') WHERE conversation_id=? AND user_id=?", cid, me.id);
    run("DELETE FROM messages WHERE expires_at<>'' AND expires_at<=?", now());
    const msgs = q('SELECT m.*, u.name sender_name FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=? ORDER BY m.id LIMIT 200', cid)
      .map((m) => ({ ...m, reactions: q('SELECT type, COUNT(*) c FROM message_reactions WHERE message_id=? GROUP BY type', m.id) }));
    const other = one('SELECT last_read_at FROM conversation_members WHERE conversation_id=? AND user_id<>?', cid, me.id);
    return send(res, 200, { messages: msgs, other_last_read_at: other?.last_read_at || '' });
  }
  if (seg[0] === 'conversations' && seg[1] && seg[2] === 'messages' && method === 'POST') {
    if (needAuth()) return;
    const cid = Number(seg[1]);
    if (!one('SELECT 1 x FROM conversation_members WHERE conversation_id=? AND user_id=?', cid, me.id)) return err(res, 403, 'অনুমতি নেই');
    const text = S(body.body, 4000);
    const mediaUrl = S(body.media_url, 500);
    const kind = ['text', 'image', 'voice', 'file', 'sticker', 'gif', 'encrypted'].includes(body.kind) ? body.kind : 'text';
    if (kind === 'encrypted' && !text) return err(res, 400, 'encrypted বার্তার ciphertext দিন');
    if (['image', 'voice', 'file'].includes(kind) && !mediaUrl) return err(res, 400, 'ফাইল/মিডিয়া আপলোড করে media_url দিন');
    if (!text && !mediaUrl) return err(res, 400, 'বার্তা লিখুন বা ছবি দিন');
    const convRow = one('SELECT * FROM conversations WHERE id=?', cid);
    const expires = convRow?.disappearing_seconds ? new Date(Date.now() + convRow.disappearing_seconds * 1000).toISOString() : '';
    const replyTo = body.reply_to_id ? one('SELECT id FROM messages WHERE id=? AND conversation_id=?', Number(body.reply_to_id), cid)?.id || null : null;
    const r = run('INSERT INTO messages(conversation_id,sender_id,body,media_url,reply_to_id,expires_at,kind,file_name,file_size) VALUES(?,?,?,?,?,?,?,?,?)',
      cid, me.id, text, mediaUrl, replyTo, expires, kind,
      S(body.file_name, 200), Math.max(0, Number(body.file_size) || 0));
    const msg = one('SELECT m.*, u.name sender_name FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?', Number(r.lastInsertRowid));
    for (const m of q('SELECT user_id FROM conversation_members WHERE conversation_id=? AND user_id<>?', cid, me.id)) {
      pushEvent(m.user_id, 'message', msg);
      notify(m.user_id, me.id, 'message', `${me.name} বার্তা পাঠিয়েছেন`, cid);
    }
    return send(res, 201, { message: msg });
  }
  if (seg[0] === 'conversations' && seg[1] && seg[2] === 'typing' && method === 'POST') {
    if (needAuth()) return;
    const cid = Number(seg[1]);
    for (const m of q('SELECT user_id FROM conversation_members WHERE conversation_id=? AND user_id<>?', cid, me.id))
      pushEvent(m.user_id, 'typing', { conversation_id: cid, user_id: me.id, name: me.name });
    return send(res, 200, { ok: true });
  }

  // --- notifications ---
  if (seg[0] === 'notifications' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const rows = q('SELECT n.*, u.name actor_name, pr.avatar_url actor_avatar FROM notifications n LEFT JOIN users u ON u.id=n.actor_id LEFT JOIN profiles pr ON pr.user_id=n.actor_id WHERE n.user_id=? ORDER BY n.id DESC LIMIT 100', me.id)
      .map((n) => n.type === 'login_alert'
        ? { ...n, text: String(n.text || '').replace(/\s*\((?:\d{1,3}\.){3}\d{1,3}\)/, '')
            .replace(/\s*\([0-9a-fA-F:]{3,}\)/, '') }
        : n);
    return send(res, 200, { notifications: rows, unread: rows.filter((n) => !n.is_read).length });
  }
  if (seg[0] === 'notifications' && seg[1] === 'read' && method === 'POST') {
    if (needAuth()) return;
    if (body.id) run('UPDATE notifications SET is_read=1 WHERE user_id=? AND id=?', me.id, Number(body.id));
    else run('UPDATE notifications SET is_read=1 WHERE user_id=?', me.id);
    return send(res, 200, { ok: true });
  }

  // --- marketplace ---
  if (seg[0] === 'products' && method === 'GET' && !seg[1]) {
    const search = url.searchParams.get('q') || '';
    const category = url.searchParams.get('category') || '';
    let rows = search
      ? q("SELECT p.*, u.name seller_name FROM products p JOIN users u ON u.id=p.seller_id WHERE p.status='active' AND (p.title LIKE ? OR p.description LIKE ? OR p.category LIKE ?) ORDER BY p.id DESC", `%${search}%`, `%${search}%`, `%${search}%`)
      : q("SELECT p.*, u.name seller_name FROM products p JOIN users u ON u.id=p.seller_id WHERE p.status='active' ORDER BY p.id DESC LIMIT 100");
    if (category && category !== 'সব') rows = rows.filter((p) => p.category === category);
    const locFilter = (url.searchParams.get('location') || url.searchParams.get('near') || '').trim().toLowerCase();
    if (locFilter) rows = rows.filter((p) => (p.location || '').toLowerCase().includes(locFilter)
      || (p.shop_name || '').toLowerCase().includes(locFilter));
    rows = rows.map((p) => { const revs = q('SELECT rating FROM product_reviews WHERE product_id=?', p.id);
      return { ...p, sold_out: (p.quantity ?? 1) <= 0, review_count: revs.length,
        rating: revs.length ? Math.round(revs.reduce((a, r) => a + r.rating, 0) / revs.length * 10) / 10 : 0,
        favorite: me ? !!one('SELECT 1 x FROM product_favorites WHERE user_id=? AND product_id=?', me.id, p.id) : false }; });
    return send(res, 200, { products: rows, categories: q("SELECT DISTINCT category FROM products WHERE status='active' AND category<>''").map((r) => r.category) });
  }
  if (seg[0] === 'products' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.title, 150).length < 2) return err(res, 400, 'পণ্যের নাম দিন');
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0) return err(res, 400, 'সঠিক দাম দিন');
    const qty = body.quantity !== undefined ? Math.max(0, Math.floor(Number(body.quantity) || 0)) : 1;
    const r = run('INSERT INTO products(seller_id,title,description,price,currency,category,image_url,location,video_url,quantity,shop_name) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      me.id, S(body.title, 150), S(body.description), price, S(body.currency, 10) || 'BDT',
      S(body.category, 80), S(body.image_url, 500), S(body.location, 120),
      S(body.video_url, 500), qty, S(body.shop_name, 120));
    const created = one('SELECT * FROM products WHERE id=?', Number(r.lastInsertRowid));
    return send(res, 201, { product: { ...created, sold_out: created.quantity <= 0 } });
  }
  if (seg[0] === 'products' && seg[1] && method === 'PUT') {
    if (needAuth()) return;
    const p = one('SELECT * FROM products WHERE id=?', Number(seg[1]));
    if (!p || p.seller_id !== me.id) return err(res, 403, 'শুধু বিক্রেতা বদলাতে পারবেন');
    for (const f of ['title', 'description', 'category', 'image_url', 'location', 'status', 'video_url', 'shop_name'])
      if (body[f] !== undefined) run(`UPDATE products SET ${f}=? WHERE id=?`, S(body[f], 1000), p.id);
    if (body.price !== undefined) run('UPDATE products SET price=? WHERE id=?', Number(body.price) || 0, p.id);
    if (body.quantity !== undefined) run('UPDATE products SET quantity=? WHERE id=?', Math.max(0, Math.floor(Number(body.quantity) || 0)), p.id);
    return send(res, 200, { product: one('SELECT * FROM products WHERE id=?', p.id) });
  }
  if (seg[0] === 'products' && seg[1] && method === 'DELETE') {
    if (needAuth()) return;
    const p = one('SELECT * FROM products WHERE id=?', Number(seg[1]));
    if (!p || (p.seller_id !== me.id && !isStaff(me))) return err(res, 403, 'অনুমতি নেই');
    run("UPDATE products SET status='removed' WHERE id=?", p.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'products' && seg[2] === 'order' && method === 'POST') {
    if (needAuth()) return;
    const p = one("SELECT * FROM products WHERE id=? AND status='active'", Number(seg[1]));
    if (!p) return err(res, 404, 'পণ্য পাওয়া যায়নি');
    if (p.seller_id === me.id) return err(res, 400, 'নিজের পণ্যে অর্ডার করা যাবে না');
    if ((p.quantity ?? 1) <= 0) return err(res, 400, 'পণ্যটি শেষ হয়ে গেছে (sold out)');
    const r = run('INSERT INTO orders(product_id,buyer_id,note) VALUES(?,?,?)', p.id, me.id, S(body.note, 1000));
    notify(p.seller_id, me.id, 'order', `${me.name} আপনার পণ্য "${p.title}" কিনতে চেয়েছেন (জিজ্ঞাসা/অর্ডার)`, p.id);
    return send(res, 201, { order: one('SELECT * FROM orders WHERE id=?', Number(r.lastInsertRowid)), note: 'এটি অর্ডার/জিজ্ঞাসা রেকর্ড — কোনো টাকা কাটা হয়নি। বিক্রেতার সাথে কথা বলে ঠিক করুন।' });
  }
  if (seg[0] === 'orders' && method === 'GET') {
    if (needAuth()) return;
    const mine = q(`SELECT o.*, p.title product_title, p.price, u.name seller_name FROM orders o
      JOIN products p ON p.id=o.product_id JOIN users u ON u.id=p.seller_id WHERE o.buyer_id=? ORDER BY o.id DESC`, me.id);
    const received = q(`SELECT o.*, p.title product_title, p.price, u.name buyer_name FROM orders o
      JOIN products p ON p.id=o.product_id JOIN users u ON u.id=o.buyer_id WHERE p.seller_id=? ORDER BY o.id DESC`, me.id);
    const orders = [...mine.map((o) => ({ ...o, role: 'buyer' })),
      ...received.map((o) => ({ ...o, role: 'seller' }))].sort((a, b) => b.id - a.id);
    return send(res, 200, { mine, received, orders });
  }
  if (seg[0] === 'orders' && seg[1] && method === 'PATCH') {
    if (needAuth()) return;
    const o = one('SELECT o.*, p.seller_id FROM orders o JOIN products p ON p.id=o.product_id WHERE o.id=?', Number(seg[1]));
    if (!o || (o.seller_id !== me.id && o.buyer_id !== me.id)) return err(res, 403, 'অনুমতি নেই');
    if (!['confirmed', 'cancelled', 'completed'].includes(body.status)) return err(res, 400, 'ভুল অবস্থা');
    run('UPDATE orders SET status=? WHERE id=?', body.status, o.id);
    return send(res, 200, { order: one('SELECT * FROM orders WHERE id=?', o.id) });
  }

  // --- events ---
  if (seg[0] === 'events' && method === 'GET' && !seg[1]) {
    const rows = q(`SELECT e.*, u.name owner_name,
      (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id=e.id AND r.status='going') going_count,
      (SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id=e.id AND r.status='interested') interested_count
      FROM events e JOIN users u ON u.id=e.owner_id ORDER BY e.starts_at`);
    const visible = rows.filter((e) => !e.privacy || e.privacy === 'public'
      || (me && e.owner_id === me.id)
      || (e.privacy === 'friends' && me && !!one("SELECT 1 x FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))", e.owner_id, me.id, me.id, e.owner_id)));
    return send(res, 200, { events: visible.map((e) => ({ ...e, my_rsvp: me ? one('SELECT status FROM event_rsvps WHERE event_id=? AND user_id=?', e.id, me.id)?.status || null : null })) });
  }
  if (seg[0] === 'events' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.title, 150).length < 2 || !S(body.starts_at, 40)) return err(res, 400, 'শিরোনাম ও তারিখ/সময় দিন');
    const evPrivacy = ['public', 'friends', 'private'].includes(body.privacy) ? body.privacy : 'public';
    const r = run('INSERT INTO events(title,description,location,starts_at,owner_id,cover_url,privacy,ends_at) VALUES(?,?,?,?,?,?,?,?)',
      S(body.title, 150), S(body.description), S(body.location, 200), S(body.starts_at, 40), me.id,
      S(body.cover_url, 500), evPrivacy, S(body.ends_at, 40));
    return send(res, 201, { event: one('SELECT * FROM events WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'events' && seg[2] === 'rsvp' && method === 'POST') {
    if (needAuth()) return;
    const e = one('SELECT * FROM events WHERE id=?', Number(seg[1]));
    if (!e) return err(res, 404, 'ইভেন্ট পাওয়া যায়নি');
    if (!['going', 'interested', 'declined'].includes(body.status)) return err(res, 400, 'ভুল অবস্থা');
    run('INSERT INTO event_rsvps(event_id,user_id,status) VALUES(?,?,?) ON CONFLICT(event_id,user_id) DO UPDATE SET status=excluded.status',
      e.id, me.id, body.status);
    notify(e.owner_id, me.id, 'event_rsvp', `${me.name} আপনার ইভেন্টে সাড়া দিয়েছেন`, e.id);
    return send(res, 200, { ok: true, status: body.status });
  }

  // --- recycle bin (soft-deleted own posts, restore) ---
  if (seg[0] === 'recycle' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const rows = q("SELECT * FROM posts WHERE author_id=? AND status='removed' ORDER BY id DESC LIMIT 50", me.id);
    return send(res, 200, { posts: rows.map((p) => decoratePost(p, me.id)) });
  }
  if (seg[0] === 'recycle' && seg[2] === 'restore' && method === 'POST') {
    if (needAuth()) return;
    const p = one("SELECT * FROM posts WHERE id=? AND author_id=? AND status='removed'", Number(seg[1]), me.id);
    if (!p) return err(res, 404, 'রিসাইকেল বিনে পাওয়া যায়নি');
    run("UPDATE posts SET status='active' WHERE id=?", p.id);
    return send(res, 200, { ok: true, post: decoratePost(one('SELECT * FROM posts WHERE id=?', p.id), me.id) });
  }

  // --- search (typed: section search returns only that type) ---
  if (seg[0] === 'search' && method === 'GET' && !seg[1]) {
    const term = (url.searchParams.get('q') || '').trim();
    const type = url.searchParams.get('type') || 'all';
    const emptySearch = { users: [], posts: [], groups: [], pages: [], products: [],
      services: [], tools: [], books: [], events: [], external_news: [], web_results: [], youtube_videos: [], fb_embed: null };
    if (!term) return send(res, 200, emptySearch);
    if (me) { run('DELETE FROM search_history WHERE user_id=? AND term=?', me.id, term); run('INSERT INTO search_history(user_id,term) VALUES(?,?)', me.id, term); }
    const like = `%${term}%`;
    const out = { ...emptySearch, fb_embed: fbEmbed(term) };
    // 261 সেবা + 14 টুল + 65 বই — local, instant, with direct official links.
    if (type === 'all' || type === 'services') {
      const found = searchServices(term);
      out.services = found.services;
      out.tools = found.tools;
      out.books = searchBooks(term);
    }
    if (type === 'all' || type === 'users')
      out.users = q("SELECT u.* FROM users u LEFT JOIN profiles pr ON pr.user_id=u.id WHERE u.status='active' AND (u.name LIKE ? OR pr.username LIKE ? OR u.email LIKE ?) LIMIT 30", like, like, like).map(publicUser);
    if (type === 'all' || type === 'groups')
      out.groups = q('SELECT * FROM groups_tbl WHERE name LIKE ? OR description LIKE ? LIMIT 30', like, like);
    if (type === 'all' || type === 'pages')
      out.pages = q('SELECT * FROM pages WHERE name LIKE ? OR description LIKE ? OR category LIKE ? LIMIT 30', like, like, like);
    if (type === 'all' || type === 'events')
      out.events = q('SELECT * FROM events WHERE title LIKE ? OR description LIKE ? OR location LIKE ? ORDER BY starts_at LIMIT 30', like, like, like);
    if (type === 'all' || type === 'products')
      out.products = q("SELECT p.*, u.name seller_name FROM products p JOIN users u ON u.id=p.seller_id WHERE p.status='active' AND (p.title LIKE ? OR p.description LIKE ?) LIMIT 30", like, like);
    const postTypes = ['text', 'photo', 'video', 'reel', 'news'];
    if (type === 'all' || type === 'posts' || type === 'groupposts' || postTypes.includes(type)) {
      const rows = type === 'groupposts'
        ? q("SELECT posts.* FROM posts JOIN users u ON u.id=posts.author_id WHERE posts.status='active' AND posts.publish_state='published' AND posts.group_id IS NOT NULL AND (posts.body LIKE ? OR posts.title LIKE ? OR posts.headline LIKE ? OR posts.hashtags LIKE ? OR posts.description LIKE ? OR u.name LIKE ?) ORDER BY posts.id DESC LIMIT 50", like, like, like, like, like, like)
        : postTypes.includes(type)
        ? q("SELECT posts.* FROM posts JOIN users u ON u.id=posts.author_id WHERE posts.status='active' AND posts.publish_state='published' AND posts.type=? AND (posts.body LIKE ? OR posts.title LIKE ? OR posts.headline LIKE ? OR posts.hashtags LIKE ? OR posts.description LIKE ? OR u.name LIKE ?) ORDER BY posts.id DESC LIMIT 50", type, like, like, like, like, like, like)
        : q("SELECT posts.* FROM posts JOIN users u ON u.id=posts.author_id WHERE posts.status='active' AND posts.publish_state='published' AND (posts.body LIKE ? OR posts.title LIKE ? OR posts.headline LIKE ? OR posts.hashtags LIKE ? OR posts.description LIKE ? OR u.name LIKE ?) ORDER BY posts.id DESC LIMIT 50", like, like, like, like, like, like);
      out.posts = rows.filter((p) => canSeePost(p, me)).map((p) => decoratePost(p, me?.id));
    }
    // External results only in all/news/video search, after local results;
    // a pasted Facebook link becomes an embed card instead. All external
    // fetches are cached + time-boxed and fail honest-empty.
    if (!out.fb_embed && (type === 'all' || type === 'news' || type === 'video' || type === 'external')) {
      const jobs = [];
      if (type === 'all' || type === 'news' || type === 'external') jobs.push(externalNews(term).then((v) => { out.external_news = v; }));
      if (type === 'all' || type === 'external') jobs.push(externalWeb(term).then((v) => { out.web_results = v; }));
      if (type === 'all' || type === 'video' || type === 'external') jobs.push(youtubeVideos(term).then((v) => { out.youtube_videos = v; }));
      await Promise.allSettled(jobs);
    }
    return send(res, 200, out);
  }

  // --- creator / monetization (verified records only; starts at 0) ---
  if (seg[0] === 'creator' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const stats = {
      posts: one("SELECT COUNT(*) c FROM posts WHERE author_id=? AND status='active'", me.id).c,
      videos: one("SELECT COUNT(*) c FROM posts WHERE author_id=? AND type IN ('video','reel') AND status='active'", me.id).c,
      views: one('SELECT COALESCE(SUM(views),0) c FROM posts WHERE author_id=?', me.id).c,
      reactions: one('SELECT COUNT(*) c FROM reactions r JOIN posts p ON p.id=r.post_id WHERE p.author_id=?', me.id).c,
      comments: one('SELECT COUNT(*) c FROM comments c JOIN posts p ON p.id=c.post_id WHERE p.author_id=?', me.id).c,
      followers: one('SELECT COUNT(*) c FROM followers WHERE following_id=?', me.id).c,
    };
    const account = one('SELECT * FROM creator_accounts WHERE user_id=?', me.id) || null;
    const earnings = q('SELECT * FROM earnings WHERE user_id=? ORDER BY id DESC', me.id);
    const verifiedTotal = earnings.filter((e) => e.verified).reduce((a, e) => a + e.amount, 0);
    const paidOut = q("SELECT COALESCE(SUM(amount),0) c FROM payouts WHERE user_id=? AND status='paid'", me.id)[0].c;
    const payouts = q('SELECT * FROM payouts WHERE user_id=? ORDER BY id DESC', me.id);
    const eligibility = [
      { label: 'কমপক্ষে ১০০ ফলোয়ার', ok: stats.followers >= 100, value: stats.followers },
      { label: 'কমপক্ষে ১০টি পোস্ট/ভিডিও', ok: stats.posts >= 10, value: stats.posts },
      { label: 'ক্রিয়েটর অ্যাকাউন্ট অনুমোদিত', ok: account?.status === 'approved', value: account?.status || 'নেই' },
      { label: 'পেমেন্ট মাধ্যম দেওয়া আছে', ok: !!account?.payout_method, value: account?.payout_method || 'নেই' },
    ];
    return send(res, 200, { stats, account, earnings, verified_total: verifiedTotal, balance: verifiedTotal - paidOut, payouts, eligibility });
  }
  if (seg[0] === 'creator' && seg[1] === 'apply' && method === 'POST') {
    if (needAuth()) return;
    run(`INSERT INTO creator_accounts(user_id,payout_method,payout_details) VALUES(?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET payout_method=excluded.payout_method, payout_details=excluded.payout_details`,
      me.id, S(body.payout_method, 80), S(body.payout_details, 300));
    return send(res, 201, { account: one('SELECT * FROM creator_accounts WHERE user_id=?', me.id), note: 'আবেদন জমা হয়েছে — অ্যাডমিন অনুমোদন করলে আয় চালু হবে। কোনো ভুয়া আয় দেখানো হয় না।' });
  }
  if (seg[0] === 'creator' && seg[1] === 'payout' && method === 'POST') {
    if (needAuth()) return;
    const amount = Number(body.amount);
    const verified = one('SELECT COALESCE(SUM(amount),0) c FROM earnings WHERE user_id=? AND verified=1', me.id).c;
    const paid = one("SELECT COALESCE(SUM(amount),0) c FROM payouts WHERE user_id=? AND status IN ('paid','approved','requested')", me.id).c;
    if (!Number.isFinite(amount) || amount <= 0) return err(res, 400, 'সঠিক পরিমাণ দিন');
    if (amount > verified - paid) return err(res, 400, `আপনার যাচাই করা ব্যালেন্স ${verified - paid} — এর বেশি তোলা যাবে না`);
    const r = run('INSERT INTO payouts(user_id,amount) VALUES(?,?)', me.id, amount);
    return send(res, 201, { payout: one('SELECT * FROM payouts WHERE id=?', Number(r.lastInsertRowid)), note: 'অনুরোধ রেকর্ড হয়েছে — টাকা পাঠানো হয়নি, অ্যাডমিন যাচাই করে পাঠাবেন।' });
  }

  // --- business / advertising ---
  if (seg[0] === 'business' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    return send(res, 200, {
      businesses: q('SELECT * FROM business_accounts WHERE owner_id=?', me.id),
      advertisers: q('SELECT * FROM advertisers WHERE owner_id=?', me.id),
      pages: q('SELECT * FROM pages WHERE owner_id=?', me.id),
      products: q('SELECT * FROM products WHERE seller_id=?', me.id),
    });
  }
  if (seg[0] === 'business' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.name, 100).length < 2) return err(res, 400, 'ব্যবসার নাম দিন');
    const r = run('INSERT INTO business_accounts(owner_id,name) VALUES(?,?)', me.id, S(body.name, 100));
    const bid = Number(r.lastInsertRowid);
    run('INSERT INTO advertisers(owner_id,business_id,name) VALUES(?,?,?)', me.id, bid, S(body.name, 100));
    return send(res, 201, { business: one('SELECT * FROM business_accounts WHERE id=?', bid) });
  }
  if (seg[0] === 'ads' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const campaigns = q(`SELECT c.* FROM campaigns c JOIN advertisers a ON a.id=c.advertiser_id WHERE a.owner_id=? ORDER BY c.id DESC`, me.id);
    for (const c of campaigns) { c.ads = q('SELECT * FROM ads WHERE campaign_id=?', c.id)
      .map((a) => ({ ...a, ctr: a.impressions ? Math.round(a.clicks / a.impressions * 1000) / 10 : 0 }));
      c.impressions = c.ads.reduce((x, a) => x + a.impressions, 0);
      c.clicks = c.ads.reduce((x, a) => x + a.clicks, 0);
      c.ctr = c.impressions ? Math.round(c.clicks / c.impressions * 1000) / 10 : 0; }
    return send(res, 200, { campaigns, note: 'বিজ্ঞাপন চালাতে পেমেন্ট মাধ্যম যুক্ত করতে হবে (config required) — কোনো ভুয়া খরচ/ফলাফল দেখানো হয় না।' });
  }
  if (seg[0] === 'ads' && seg[1] === 'campaigns' && method === 'POST' && !seg[2]) {
    if (needAuth()) return;
    let adv = one('SELECT * FROM advertisers WHERE owner_id=? ORDER BY id LIMIT 1', me.id);
    if (!adv) {
      const r = run('INSERT INTO advertisers(owner_id,name) VALUES(?,?)', me.id, me.name);
      adv = one('SELECT * FROM advertisers WHERE id=?', Number(r.lastInsertRowid));
    }
    if (S(body.name, 120).length < 2) return err(res, 400, 'ক্যাম্পেইনের নাম দিন');
    const r = run('INSERT INTO campaigns(advertiser_id,name,objective,budget,daily_budget,targeting) VALUES(?,?,?,?,?,?)',
      adv.id, S(body.name, 120), S(body.objective, 120), Math.max(0, Number(body.budget) || 0),
      Math.max(0, Number(body.daily_budget) || 0),
      typeof body.targeting === 'object' && body.targeting ? JSON.stringify(body.targeting) : S(body.targeting, 1000));
    return send(res, 201, { campaign: one('SELECT * FROM campaigns WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'ads' && seg[1] === 'campaigns' && seg[3] === 'status' && method === 'PATCH') {
    if (needAuth()) return;
    const c = one('SELECT c.*, a.owner_id FROM campaigns c JOIN advertisers a ON a.id=c.advertiser_id WHERE c.id=?', Number(seg[2]));
    if (!c || (c.owner_id !== me.id && !isStaff(me))) return err(res, 404, 'ক্যাম্পেইন পাওয়া যায়নি');
    if (!['draft', 'active', 'paused', 'ended'].includes(body.status)) return err(res, 400, 'ভুল অবস্থা');
    // Paid activation needs a payment provider. Staff may activate a zero-spend
    // house ad (own promotion, spend stays ৳0, invoice total 0) — never billed.
    const houseAd = body.status === 'active' && isStaff(me) && c.owner_id !== me.id;
    if (body.status === 'active' && !houseAd && !process.env.STRIPE_SECRET_KEY && !process.env.BKASH_APP_KEY)
      return err(res, 400, 'পেমেন্ট মাধ্যম যুক্ত নেই (config required) — বিজ্ঞাপন চালু করা যাবে না, টাকা কাটা হয়নি');
    run('UPDATE campaigns SET status=? WHERE id=?', body.status, c.id);
    if (houseAd) audit(me.id, 'house_ad_activate', String(c.id));
    return send(res, 200, { campaign: one('SELECT * FROM campaigns WHERE id=?', c.id),
      house_ad: !!houseAd, spend: 0,
      note: houseAd ? 'অ্যাডমিন চালু করা house ad — খরচ ৳০, কোনো টাকা কাটা হয়নি' : '' });
  }
  if (seg[0] === 'ads' && seg[1] === 'campaigns' && seg[3] === 'ads' && method === 'POST') {
    if (needAuth()) return;
    const c = one('SELECT c.* FROM campaigns c JOIN advertisers a ON a.id=c.advertiser_id WHERE c.id=? AND a.owner_id=?', Number(seg[2]), me.id);
    if (!c) return err(res, 404, 'ক্যাম্পেইন পাওয়া যায়নি');
    if (S(body.headline, 150).length < 2) return err(res, 400, 'বিজ্ঞাপনের শিরোনাম দিন');
    const carousel = Array.isArray(body.carousel_urls)
      ? body.carousel_urls.map((u) => S(u, 500)).filter(Boolean).slice(0, 10) : [];
    const r = run(`INSERT INTO ads(campaign_id,headline,body,link_url,image_url,placement,carousel_urls,target_age_min,target_age_max,target_gender,target_location,target_interests)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      c.id, S(body.headline, 150), S(body.body, 1000), S(body.link_url, 500), S(body.image_url, 500),
      ['feed', 'story', 'reels'].includes(body.placement) ? body.placement : 'feed',
      JSON.stringify(carousel),
      body.target_age_min !== undefined && body.target_age_min !== null ? Number(body.target_age_min) : null,
      body.target_age_max !== undefined && body.target_age_max !== null ? Number(body.target_age_max) : null,
      S(body.target_gender, 30), S(body.target_location, 120),
      Array.isArray(body.target_interests) ? body.target_interests.map((t) => S(t, 60)).join(',')
        : S(body.target_interests, 500));
    return send(res, 201, { ad: one('SELECT * FROM ads WHERE id=?', Number(r.lastInsertRowid)) });
  }

  // --- payments (integration structure; never fake-confirm) ---
  if (seg[0] === 'payments' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, {
      configured: { stripe: !!process.env.STRIPE_SECRET_KEY, bkash: !!process.env.BKASH_APP_KEY },
      transactions: q('SELECT * FROM transactions WHERE user_id=? ORDER BY id DESC', me.id),
      note: 'পেমেন্ট নিতে Stripe বা bKash মার্চেন্ট অ্যাকাউন্ট খুলে সার্ভারে চাবি (env) বসাতে হবে। এখন কোনো টাকা কাটা/নিশ্চিত করা হয় না।',
    });
  }
  if (seg[0] === 'payments' && seg[1] === 'intent' && method === 'POST') {
    if (needAuth()) return;
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return err(res, 400, 'সঠিক পরিমাণ দিন');
    const provider = body.provider === 'bkash' ? 'bkash' : 'stripe';
    const configured = provider === 'stripe' ? !!process.env.STRIPE_SECRET_KEY : !!process.env.BKASH_APP_KEY;
    const r = run('INSERT INTO transactions(user_id,provider,purpose,amount,currency,status) VALUES(?,?,?,?,?,?)',
      me.id, provider, S(body.purpose, 120) || 'payment', amount, S(body.currency, 10) || 'BDT',
      configured ? 'pending' : 'config_required');
    const tx = one('SELECT * FROM transactions WHERE id=?', Number(r.lastInsertRowid));
    if (!configured) return send(res, 200, { transaction: tx, status: 'config_required', note: `${provider} যুক্ত নেই — কোনো টাকা কাটা হয়নি। অ্যাকাউন্ট খুলে env-তে চাবি বসান।` });
    return send(res, 200, { transaction: tx, status: 'pending', note: 'প্রোভাইডারের চেকআউটে সম্পূর্ণ করতে হবে — এখানে নিশ্চিত করা হয়নি।' });
  }

  // --- reports / moderation ---
  if (seg[0] === 'reports' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    // reason is free text; 'impersonation' (ভুয়া পরিচয়) is an accepted value,
    // also via body.type when reason is omitted.
    const reason = S(body.reason || body.type, 500);
    if (!['post', 'comment', 'user', 'product'].includes(body.target_type) || !Number(body.target_id) || !reason)
      return err(res, 400, 'কারণসহ রিপোর্ট করুন');
    const r = run('INSERT INTO reports(reporter_id,target_type,target_id,reason) VALUES(?,?,?,?)',
      me.id, body.target_type, Number(body.target_id), reason);
    return send(res, 201, { report: one('SELECT * FROM reports WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'moderation' && method === 'GET') {
    if (needAuth()) return;
    if (!isStaff(me)) return err(res, 403, 'শুধু মডারেটর/অ্যাডমিন');
    return send(res, 200, {
      reports: q(`SELECT r.*, u.name reporter_name FROM reports r JOIN users u ON u.id=r.reporter_id ORDER BY r.status='open' DESC, r.id DESC LIMIT 100`),
      actions: q('SELECT * FROM moderation_actions ORDER BY id DESC LIMIT 50'),
    });
  }
  if (seg[0] === 'moderation' && seg[1] && method === 'POST') {
    if (needAuth()) return;
    if (!isStaff(me)) return err(res, 403, 'শুধু মডারেটর/অ্যাডমিন');
    const rep = one('SELECT * FROM reports WHERE id=?', Number(seg[1]));
    if (!rep) return err(res, 404, 'রিপোর্ট পাওয়া যায়নি');
    const action = S(body.action, 40);
    if (action === 'remove_content') {
      if (rep.target_type === 'post') run("UPDATE posts SET status='removed' WHERE id=?", rep.target_id);
      if (rep.target_type === 'comment') run("UPDATE comments SET status='removed' WHERE id=?", rep.target_id);
      if (rep.target_type === 'product') run("UPDATE products SET status='removed' WHERE id=?", rep.target_id);
      run("UPDATE reports SET status='actioned' WHERE id=?", rep.id);
    } else if (action === 'dismiss') run("UPDATE reports SET status='dismissed' WHERE id=?", rep.id);
    else return err(res, 400, 'ভুল অ্যাকশন');
    run('INSERT INTO moderation_actions(moderator_id,report_id,action,note) VALUES(?,?,?,?)', me.id, rep.id, action, S(body.note, 500));
    audit(me.id, 'moderation_' + action, `report ${rep.id}`);
    return send(res, 200, { report: one('SELECT * FROM reports WHERE id=?', rep.id) });
  }

  // --- support ---
  if (seg[0] === 'support' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const tickets = isStaff(me)
      ? q('SELECT t.*, u.name user_name FROM support_tickets t JOIN users u ON u.id=t.user_id ORDER BY t.id DESC')
      : q('SELECT * FROM support_tickets WHERE user_id=? ORDER BY id DESC', me.id);
    for (const t of tickets) t.replies = q('SELECT r.*, u.name author_name FROM support_replies r JOIN users u ON u.id=r.author_id WHERE r.ticket_id=? ORDER BY r.id', t.id);
    return send(res, 200, { tickets });
  }
  if (seg[0] === 'support' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.subject, 150).length < 2 || !S(body.body)) return err(res, 400, 'বিষয় ও বিস্তারিত লিখুন');
    const r = run('INSERT INTO support_tickets(user_id,subject,body) VALUES(?,?,?)', me.id, S(body.subject, 150), S(body.body));
    return send(res, 201, { ticket: one('SELECT * FROM support_tickets WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'support' && seg[2] === 'reply' && method === 'POST') {
    if (needAuth()) return;
    const t = one('SELECT * FROM support_tickets WHERE id=?', Number(seg[1]));
    if (!t || (t.user_id !== me.id && !isStaff(me))) return err(res, 403, 'অনুমতি নেই');
    if (!S(body.body)) return err(res, 400, 'উত্তর লিখুন');
    run('INSERT INTO support_replies(ticket_id,author_id,body) VALUES(?,?,?)', t.id, me.id, S(body.body));
    run('UPDATE support_tickets SET status=? WHERE id=?', isStaff(me) && t.user_id !== me.id ? 'answered' : 'open', t.id);
    if (t.user_id !== me.id) notify(t.user_id, me.id, 'support', 'আপনার সাপোর্ট টিকিটে উত্তর এসেছে', t.id);
    return send(res, 201, { ok: true });
  }
  if (seg[0] === 'support' && seg[2] === 'close' && method === 'POST') {
    if (needAuth()) return;
    const t = one('SELECT * FROM support_tickets WHERE id=?', Number(seg[1]));
    if (!t || (t.user_id !== me.id && !isStaff(me))) return err(res, 403, 'অনুমতি নেই');
    run("UPDATE support_tickets SET status='closed' WHERE id=?", t.id);
    return send(res, 200, { ok: true });
  }

  // --- gaming scores ---
  if (seg[0] === 'games' && seg[1] === 'scores' && method === 'GET') {
    return send(res, 200, { scores: q('SELECT g.*, u.name user_name FROM game_scores g JOIN users u ON u.id=g.user_id ORDER BY g.score DESC LIMIT 20') });
  }
  if (seg[0] === 'games' && seg[1] === 'scores' && method === 'POST') {
    if (needAuth()) return;
    const score = Math.max(0, Math.min(100000, Number(body.score) || 0));
    run('INSERT INTO game_scores(user_id,game,score) VALUES(?,?,?)', me.id, S(body.game, 40) || 'snake', score);
    return send(res, 201, { ok: true, score });
  }

  // --- AI assistant (local rules + optional Gemini via env) ---
  if (seg[0] === 'ai' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    const question = S(body.question, 2000);
    if (!question) return err(res, 400, 'প্রশ্ন লিখুন');
    if (process.env.GEMINI_API_KEY) {
      try {
        const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: `তুমি জাগো সীমান্তের সহকারী। সহজ বাংলায় উত্তর দাও। প্রশ্ন: ${question}` }] }] }),
        });
        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
        if (text) return send(res, 200, { answer: text, source: 'gemini', note: 'AI উত্তর সবসময় সঠিক নাও হতে পারে — যাচাই করে নিন।' });
      } catch { /* fall through to local */ }
    }
    const lower = question.toLowerCase();
    let answer = 'আমি এখন স্থানীয় সহকারী হিসেবে উত্তর দিচ্ছি (Gemini চাবি যুক্ত নেই — config required)। অ্যাপ ব্যবহার, পোস্ট, খবর আপলোড, গ্রুপ, পেজ, মার্কেটপ্লেস নিয়ে প্রশ্ন করুন।';
    if (/খবর|news/.test(lower)) answer = 'খবর আপলোড: মেনু থেকে "খবর আপলোড" → শিরোনাম, ক্যাটাগরি, জায়গা, বিস্তারিত ও ছবি দিয়ে প্রকাশ করুন। খবর শুধু খবর বিভাগেই দেখাবে।';
    else if (/পোস্ট|post/.test(lower)) answer = 'পোস্ট করতে হোমে লেখার বাক্সে লিখুন, ছবি/ভিডিও যোগ করুন, তারপর "পোস্ট করুন" চাপুন।';
    else if (/রিল|reel/.test(lower)) answer = 'রিলস বিভাগে শুধু রিল ভিডিও দেখায়। রিল আপলোড করতে রিলস পেজে যান।';
    else if (/টাকা|আয়|মনিটাইজ|earn/.test(lower)) answer = 'আয় শুধু যাচাই করা রেকর্ড থেকে হয়, শুরুতে ০। ক্রিয়েটর পেজে যোগ্যতার তালিকা দেখুন। ভুয়া আয় দেখানো হয় না।';
    else if (/সেবা|বই/.test(lower)) answer = 'সেবা ঘর (২৬১ সেবা) ও বইঘর (৬৫ বই) আমাদের ওয়েবসাইটে আছে — মেনুর সেবা ঘর/বইঘর বোতামে চাপ দিলে খুলবে।';
    else if (/বন্ধু|friend/.test(lower)) answer = 'বন্ধু বিভাগে মানুষ খুঁজে অনুরোধ পাঠান; অনুরোধ এলে গ্রহণ/বাতিল করতে পারবেন।';
    return send(res, 200, { answer, source: 'local-rules', note: 'AI উত্তর সবসময় সঠিক নাও হতে পারে।' });
  }

  // ================= PHASE 4 =================
  const trendingHashtags = (limit = 20) => {
    const counts = {};
    for (const p of q("SELECT hashtags, body FROM posts WHERE status='active' AND publish_state='published'"))
      for (const m of ((p.hashtags || '') + ' ' + (p.body || '')).matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu))
        counts[m[1]] = (counts[m[1]] || 0) + 1;
    return Object.entries(counts).map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count).slice(0, limit);
  };
  const liveRow = (l) => ({ ...l, host: publicUser(one('SELECT * FROM users WHERE id=?', l.host_id)),
    viewer_count: one("SELECT COUNT(*) c FROM live_viewers WHERE live_id=? AND left_at=''", l.id).c });
  // Live Producer eligibility (notes: account 60 days + 100 followers).
  // Reported honestly; our live room/chat still opens, real broadcast
  // needs a streaming server (config-required) either way.
  const liveEligibility = (u) => {
    const ageDays = Math.max(0, Math.floor((Date.now() - new Date(u.created_at + 'Z').getTime()) / 86400000) || 0);
    const followers = one('SELECT COUNT(*) c FROM followers WHERE following_id=?', u.id).c;
    return { account_age_days: ageDays, account_age_required: 60,
      followers, followers_required: 100,
      eligible: ageDays >= 60 && followers >= 100 };
  };
  const canSeeLive = (l, u) => {
    if (!l.audience || l.audience === 'public') return true;
    if (!u) return false;
    if (l.host_id === u.id || isStaff(u)) return true;
    if (l.audience === 'private') return false;
    return isFriend(l.host_id, u.id);
  };

  // --- account recovery / email verification (unauthenticated completion) ---
  if (seg[0] === 'auth' && seg[1] === 'recover' && method === 'POST') {
    if (rateLimited(ip, 'recover', 10, 60_000)) return err(res, 429, 'rate limit — একটু পরে চেষ্টা করুন');
    const email = S(body.email, 120).toLowerCase();
    const code = String(body.code || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const newPw = String(body.new_password || '');
    if (newPw.length < 6) return err(res, 400, 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষর');
    const u = one('SELECT * FROM users WHERE email=?', email);
    const row = u && code ? one("SELECT * FROM recovery_codes WHERE user_id=? AND code_hash=? AND used_at=''", u.id, sha256(code)) : null;
    if (!row) return err(res, 401, 'ইমেইল বা recovery code ভুল (বা কোডটি আগেই ব্যবহার হয়েছে)');
    run("UPDATE recovery_codes SET used_at=datetime('now') WHERE id=?", row.id);
    run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(newPw), u.id);
    run('DELETE FROM sessions WHERE user_id=?', u.id);
    return send(res, 200, { ok: true, note: 'পাসওয়ার্ড বদল হয়েছে, সব সেশন বাতিল — নতুন পাসওয়ার্ডে লগইন করুন' });
  }
  if (seg[0] === 'auth' && seg[1] === 'email-verify' && method === 'POST') {
    if (rateLimited(ip, 'email-verify', 10, 60_000)) return err(res, 429, 'rate limit');
    const email = S(body.email, 120).toLowerCase();
    const u = one('SELECT * FROM users WHERE email=?', email);
    const row = u ? one("SELECT * FROM email_verify_tokens WHERE user_id=? AND token_hash=? AND used_at='' AND expires_at>?",
      u.id, sha256(String(body.token || '')), now()) : null;
    if (!row) return err(res, 401, 'যাচাই টোকেন ভুল বা মেয়াদ শেষ');
    run("UPDATE email_verify_tokens SET used_at=datetime('now') WHERE id=?", row.id);
    run('UPDATE users SET email_verified=1 WHERE id=?', u.id);
    return send(res, 200, { ok: true, email_verified: true });
  }

  // --- account Phase 4 (falls through to Phase 3 account routes) ---
  if (seg[0] === 'account' && seg[1] === 'recovery-codes' && method === 'POST') {
    if (needAuth()) return;
    if (!verifyPassword(String(body.password || ''), me.password_hash)) return err(res, 401, 'পাসওয়ার্ড ভুল');
    run('DELETE FROM recovery_codes WHERE user_id=?', me.id);
    const codes = [];
    for (let i = 0; i < 8; i++) {
      const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
      const code = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
      codes.push(code);
      run('INSERT INTO recovery_codes(user_id,code_hash) VALUES(?,?)', me.id, sha256(raw));
    }
    return send(res, 201, { codes, note: 'এই ৮টি কোড শুধু এখনই দেখানো হচ্ছে — নিরাপদ জায়গায় লিখে রাখুন। প্রতিটি কোড একবারই চলবে।' });
  }
  if (seg[0] === 'account' && seg[1] === 'email-verify' && seg[2] === 'request' && method === 'POST') {
    if (needAuth()) return;
    if (me.email_verified) return send(res, 200, { ok: true, email_verified: true, delivery: 'already_verified' });
    run("DELETE FROM email_verify_tokens WHERE user_id=? AND used_at=''", me.id);
    const token = crypto.randomBytes(24).toString('hex');
    run('INSERT INTO email_verify_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)',
      me.id, sha256(token), new Date(Date.now() + 24 * 36e5).toISOString());
    return send(res, 201, { token, delivery: 'config_required',
      note: 'ইমেইল পাঠানোর সেবা যুক্ত নেই (config required) — তাই টোকেনটি এখানেই দেখানো হচ্ছে। ইমেইল প্রোভাইডার যুক্ত হলে এটি ইমেইলে যাবে। মেয়াদ ২৪ ঘণ্টা।' });
  }
  if (seg[0] === 'account' && seg[1] === 'devices' && method === 'GET' && !seg[2]) {
    if (needAuth()) return;
    return send(res, 200, { devices: q('SELECT * FROM trusted_devices WHERE user_id=? ORDER BY last_seen_at DESC, id DESC', me.id)
      .map((d) => ({ ...d, trusted: !!d.trusted, revoked: !!d.revoked })) });
  }
  if (seg[0] === 'account' && seg[1] === 'devices' && seg[2] === 'trust' && method === 'POST') {
    if (needAuth()) return;
    const device = recordDevice(me.id, req, ip, 1, S(body.label, 100));
    run('UPDATE trusted_devices SET trusted=1, revoked=0 WHERE id=?', device.id);
    return send(res, 201, { device: { ...one('SELECT * FROM trusted_devices WHERE id=?', device.id), trusted: true, revoked: false } });
  }
  if (seg[0] === 'account' && seg[1] === 'devices' && seg[3] === 'revoke' && method === 'POST') {
    if (needAuth()) return;
    const r = run('UPDATE trusted_devices SET revoked=1, trusted=0 WHERE id=? AND user_id=?', Number(seg[2]), me.id);
    if (!r.changes) return err(res, 404, 'ডিভাইস পাওয়া যায়নি');
    return send(res, 200, { ok: true, revoked: true });
  }
  if (seg[0] === 'account' && seg[1] === 'status' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, {
      email_verified: !!me.email_verified, totp_enabled: !!me.totp_enabled,
      strikes: me.strikes || 0, role: me.role, admin_role: me.admin_role || '',
      deactivated: !!me.deactivated_at, verified: !!me.verified, created_at: me.created_at,
      sessions_count: one('SELECT COUNT(*) c FROM sessions WHERE user_id=? AND expires_at>?', me.id, now()).c,
      active_sub_profile_id: me.active_sub_profile_id || null,
    });
  }
  if (seg[0] === 'account' && seg[1] === 'sub-profiles' && method === 'GET' && !seg[2]) {
    if (needAuth()) return;
    const active = me.active_sub_profile_id
      ? one('SELECT * FROM sub_profiles WHERE id=? AND user_id=?', me.active_sub_profile_id, me.id) : null;
    return send(res, 200, { sub_profiles: q('SELECT * FROM sub_profiles WHERE user_id=? ORDER BY id', me.id),
      active_profile: active || { id: null, name: me.name, main: true } });
  }
  if (seg[0] === 'account' && seg[1] === 'sub-profiles' && method === 'POST' && !seg[2]) {
    if (needAuth()) return;
    if (S(body.name, 80).length < 2) return err(res, 400, 'সাব-প্রোফাইলের নাম দিন');
    const r = run('INSERT INTO sub_profiles(user_id,name,bio,avatar_url) VALUES(?,?,?,?)',
      me.id, S(body.name, 80), S(body.bio, 500), S(body.avatar_url, 500));
    return send(res, 201, { sub_profile: one('SELECT * FROM sub_profiles WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'account' && seg[1] === 'sub-profiles' && seg[2] === 'switch-main' && method === 'POST') {
    if (needAuth()) return;
    run('UPDATE users SET active_sub_profile_id=NULL WHERE id=?', me.id);
    const token = (req.headers.authorization || '').slice(7);
    if (token) run('UPDATE sessions SET active_sub_profile_id=NULL WHERE token=?', token);
    return send(res, 200, { active_profile: { id: null, name: me.name, main: true } });
  }
  if (seg[0] === 'account' && seg[1] === 'sub-profiles' && seg[3] === 'switch' && method === 'POST') {
    if (needAuth()) return;
    const sp = one('SELECT * FROM sub_profiles WHERE id=? AND user_id=?', Number(seg[2]), me.id);
    if (!sp) return err(res, 404, 'সাব-প্রোফাইল পাওয়া যায়নি');
    run('UPDATE users SET active_sub_profile_id=? WHERE id=?', sp.id, me.id);
    const token = (req.headers.authorization || '').slice(7);
    if (token) run('UPDATE sessions SET active_sub_profile_id=? WHERE token=?', sp.id, token);
    return send(res, 200, { active_profile: sp });
  }
  if ((seg[0] === 'settings' || seg[0] === 'account') && seg[1] === 'email-notif-prefs' && method === 'GET') {
    if (needAuth()) return;
    const p = one('SELECT email_notif_prefs FROM profiles WHERE user_id=?', me.id);
    return send(res, 200, { email_prefs: parseJson(p?.email_notif_prefs, {}),
      note: 'ইমেইল পাঠানোর সেবা যুক্ত না হলে এই পছন্দ শুধু সেভ থাকে (config required)' });
  }
  if ((seg[0] === 'settings' || seg[0] === 'account') && seg[1] === 'email-notif-prefs' && method === 'PUT') {
    if (needAuth()) return;
    const prefs = (body.prefs && typeof body.prefs === 'object') ? body.prefs : (body.email_prefs || {});
    run('UPDATE profiles SET email_notif_prefs=? WHERE user_id=?', JSON.stringify(prefs), me.id);
    return send(res, 200, { ok: true, email_prefs: prefs });
  }

  // --- story poll vote ---
  if (seg[0] === 'stories' && seg[1] && seg[2] === 'poll-vote' && method === 'POST') {
    if (needAuth()) return;
    const s = one('SELECT * FROM stories WHERE id=?', Number(seg[1]));
    if (!s) return err(res, 404, 'স্টোরি পাওয়া যায়নি');
    const options = parseJson(s.poll_options, []);
    const idx = Number(body.option_index);
    if (!options.length) return err(res, 400, 'এই স্টোরিতে ভোট (poll) নেই');
    if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) return err(res, 400, 'ভুল অপশন');
    run(`INSERT INTO story_poll_votes(story_id,user_id,option_index) VALUES(?,?,?)
      ON CONFLICT(story_id,user_id) DO UPDATE SET option_index=excluded.option_index`, s.id, me.id, idx);
    const poll = storyPoll(s, me.id);
    return send(res, 200, { poll, results: poll.results, total: poll.total, my_vote: poll.my_vote });
  }

  // --- watch trending + channel subscriptions ---
  if (seg[0] === 'watch' && seg[1] === 'trending' && method === 'GET') {
    const rows = q(`SELECT * FROM posts WHERE status='active' AND publish_state='published'
      AND type IN ('video','reel') ORDER BY views DESC, id DESC LIMIT 100`)
      .filter((p) => canSeePost(p, me)).slice(0, 50);
    return send(res, 200, { posts: rows.map((p) => decoratePost(p, me?.id)) });
  }
  if (seg[0] === 'channels' && seg[1] === 'subscriptions' && method === 'GET') {
    if (needAuth()) return;
    const rows = q(`SELECT u.*, cs.created_at subscribed_at FROM channel_subscriptions cs
      JOIN users u ON u.id=cs.channel_user_id WHERE cs.subscriber_id=? ORDER BY cs.created_at DESC`, me.id);
    return send(res, 200, { subscriptions: rows.map((u) => ({ ...publicUser(u), subscribed_at: u.subscribed_at, subscribed: true })) });
  }
  if (seg[0] === 'channels' && seg[1] && seg[2] === 'subscribe' && method === 'POST') {
    if (needAuth()) return;
    const target = Number(seg[1]);
    if (!target || target === me.id || !one('SELECT id FROM users WHERE id=?', target))
      return err(res, 400, 'ভুল চ্যানেল');
    if (one('SELECT 1 x FROM channel_subscriptions WHERE subscriber_id=? AND channel_user_id=?', me.id, target)) {
      run('DELETE FROM channel_subscriptions WHERE subscriber_id=? AND channel_user_id=?', me.id, target);
      return send(res, 200, { subscribed: false });
    }
    run('INSERT INTO channel_subscriptions(subscriber_id,channel_user_id) VALUES(?,?)', me.id, target);
    notify(target, me.id, 'channel_subscribe', `${me.name} আপনার চ্যানেল সাবস্ক্রাইব করেছেন`, me.id);
    return send(res, 200, { subscribed: true });
  }

  // --- live sessions (real viewer count; no fake viewers) ---
  if (seg[0] === 'live' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.title, 150).length < 2) return err(res, 400, 'লাইভের শিরোনাম দিন');
    const liveAud = ['public', 'friends', 'private'].includes(body.audience) ? body.audience : 'public';
    const r = run('INSERT INTO live_sessions(host_id,title,description,audience) VALUES(?,?,?,?)',
      me.id, S(body.title, 150), S(body.description, 1000), liveAud);
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(r.lastInsertRowid));
    run('INSERT OR IGNORE INTO live_viewers(live_id,user_id) VALUES(?,?)', live.id, me.id);
    for (const f of q('SELECT follower_id FROM followers WHERE following_id=?', me.id))
      notify(f.follower_id, me.id, 'live', `${me.name} লাইভে এসেছেন: ${live.title}`, live.id);
    return send(res, 201, { live: liveRow(live), eligibility: liveEligibility(me),
      note: 'লাইভ সেশন তৈরি হয়েছে — আসল ভিডিও স্ট্রিমিংয়ের জন্য streaming server যুক্ত করতে হবে (config required)' });
  }
  if (seg[0] === 'live' && method === 'GET' && !seg[1]) {
    const rows = q("SELECT * FROM live_sessions WHERE status='live' ORDER BY id DESC LIMIT 50")
      .filter((l) => canSeeLive(l, me));
    return send(res, 200, { live: rows.map(liveRow),
      eligibility: me ? liveEligibility(me) : null,
      streaming: { status: process.env.STREAMING_URL ? 'configured' : 'config_required' } });
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'join' && method === 'POST') {
    if (needAuth()) return;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি');
    if (!canSeeLive(live, me)) return err(res, 403, 'এই লাইভ আপনার জন্য নয় (দর্শক সীমিত)');
    if (live.status !== 'live') return err(res, 400, 'লাইভ শেষ হয়ে গেছে');
    run(`INSERT INTO live_viewers(live_id,user_id,joined_at,left_at) VALUES(?,?,datetime('now'),'')
      ON CONFLICT(live_id,user_id) DO UPDATE SET joined_at=datetime('now'), left_at=''`, live.id, me.id);
    return send(res, 200, { live: liveRow(live) });
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'leave' && method === 'POST') {
    if (needAuth()) return;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি');
    run("UPDATE live_viewers SET left_at=datetime('now') WHERE live_id=? AND user_id=? AND left_at=''", live.id, me.id);
    return send(res, 200, { live: liveRow(live) });
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'end' && method === 'POST') {
    if (needAuth()) return;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি');
    if (live.host_id !== me.id) return err(res, 403, 'শুধু হোস্ট লাইভ শেষ করতে পারবেন');
    run("UPDATE live_sessions SET status='ended', ended_at=datetime('now') WHERE id=?", live.id);
    run("UPDATE live_viewers SET left_at=datetime('now') WHERE live_id=? AND left_at=''", live.id);
    return send(res, 200, { live: liveRow(one('SELECT * FROM live_sessions WHERE id=?', live.id)) });
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'chat' && !seg[3] && method === 'GET') {
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি');
    return send(res, 200, { chat: q(`SELECT lc.*, u.name user_name FROM live_chat lc
      JOIN users u ON u.id=lc.user_id WHERE lc.live_id=? AND lc.deleted=0
      ORDER BY lc.pinned DESC, lc.id LIMIT 200`, live.id),
      viewer_count: liveRow(live).viewer_count,
      slow_mode_seconds: live.slow_mode_seconds || 0 });
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'chat' && !seg[3] && method === 'POST') {
    if (needAuth()) return;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি');
    if (live.status !== 'live') return err(res, 400, 'লাইভ শেষ হয়ে গেছে');
    if (!S(body.body, 1000)) return err(res, 400, 'বার্তা লিখুন');
    // Phase 5 slow mode: one message per slow_mode_seconds per viewer (host exempt).
    if (live.slow_mode_seconds > 0 && live.host_id !== me.id) {
      const last = one(`SELECT created_at FROM live_chat WHERE live_id=? AND user_id=? AND deleted=0
        ORDER BY id DESC LIMIT 1`, live.id, me.id);
      if (last) {
        const elapsed = (Date.now() - new Date(last.created_at.replace(' ', 'T') + 'Z').getTime()) / 1000;
        if (elapsed < live.slow_mode_seconds)
          return send(res, 429, { error: `ধীরে লিখুন — ${Math.ceil(live.slow_mode_seconds - elapsed)} সেকেন্ড পরে আবার পাঠাতে পারবেন`,
            retry_after_seconds: Math.ceil(live.slow_mode_seconds - elapsed) },
            { 'Retry-After': String(Math.ceil(live.slow_mode_seconds - elapsed)) });
      }
    }
    const r = run('INSERT INTO live_chat(live_id,user_id,body) VALUES(?,?,?)', live.id, me.id, S(body.body, 1000));
    return send(res, 201, { message: one(`SELECT lc.*, u.name user_name FROM live_chat lc
      JOIN users u ON u.id=lc.user_id WHERE lc.id=?`, Number(r.lastInsertRowid)) });
  }

  // --- messenger forward + message requests ---
  if (seg[0] === 'messages' && seg[1] && seg[2] === 'forward' && method === 'POST') {
    if (needAuth()) return;
    const orig = one('SELECT * FROM messages WHERE id=?', Number(seg[1]));
    if (!orig || orig.unsent || !one('SELECT 1 x FROM conversation_members WHERE conversation_id=? AND user_id=?', orig.conversation_id, me.id))
      return err(res, 403, 'অনুমতি নেই');
    const cid = Number(body.conversation_id);
    if (!cid || !one('SELECT 1 x FROM conversation_members WHERE conversation_id=? AND user_id=?', cid, me.id))
      return err(res, 403, 'লক্ষ্য কথোপকথনে অনুমতি নেই');
    const r = run(`INSERT INTO messages(conversation_id,sender_id,body,media_url,kind,file_name,file_size)
      VALUES(?,?,?,?,?,?,?)`, cid, me.id, orig.body, orig.media_url || '', orig.kind || 'text',
      orig.file_name || '', orig.file_size || 0);
    const msg = one('SELECT m.*, u.name sender_name FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?', Number(r.lastInsertRowid));
    for (const m of q('SELECT user_id FROM conversation_members WHERE conversation_id=? AND user_id<>?', cid, me.id)) {
      pushEvent(m.user_id, 'message', msg);
      notify(m.user_id, me.id, 'message', `${me.name} একটি বার্তা ফরোয়ার্ড করেছেন`, cid);
    }
    return send(res, 201, { message: msg, forwarded: true });
  }
  if (seg[0] === 'message-requests' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const rows = q(`SELECT c.id conversation_id, c.request_status, c.requester_id, c.created_at,
      (SELECT body FROM messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1) last_body
      FROM conversations c JOIN conversation_members m ON m.conversation_id=c.id AND m.user_id=?
      WHERE c.request_status='pending' AND c.requester_id<>? ORDER BY c.id DESC`, me.id, me.id);
    return send(res, 200, { requests: rows.map((r) => ({ ...r,
      requester: publicUser(one('SELECT * FROM users WHERE id=?', r.requester_id)) })) });
  }
  if (seg[0] === 'message-requests' && seg[1] && ['accept', 'decline'].includes(seg[2]) && method === 'POST') {
    if (needAuth()) return;
    const conv = one('SELECT * FROM conversations WHERE id=?', Number(seg[1]));
    if (!conv || conv.request_status !== 'pending' || conv.requester_id === me.id
      || !one('SELECT 1 x FROM conversation_members WHERE conversation_id=? AND user_id=?', conv.id, me.id))
      return err(res, 404, 'message request পাওয়া যায়নি');
    const status = seg[2] === 'accept' ? 'accepted' : 'declined';
    run('UPDATE conversations SET request_status=? WHERE id=?', status, conv.id);
    if (status === 'accepted') notify(conv.requester_id, me.id, 'message_request_accepted',
      `${me.name} আপনার message request গ্রহণ করেছেন`, conv.id);
    return send(res, 200, { ok: true, conversation_id: conv.id, request_status: status });
  }

  // --- link preview (SSRF-guarded server fetch) ---
  if (seg[0] === 'link-preview' && method === 'POST') {
    if (needAuth()) return;
    if (rateLimited(ip, 'link-preview', 30, 60_000)) return err(res, 429, 'rate limit');
    try {
      const preview = await fetchLinkPreview(S(body.url, 2000));
      return send(res, 200, preview);
    } catch (e) {
      return err(res, 400, 'লিংকের তথ্য আনা যায়নি: ' + e.message);
    }
  }

  // --- marketplace shop / order workflow / refund ---
  if (seg[0] === 'shops' && seg[1] && method === 'GET') {
    const seller = one('SELECT * FROM users WHERE id=?', Number(seg[1]));
    if (!seller || seller.status === 'deleted') return err(res, 404, 'দোকান/বিক্রেতা পাওয়া যায়নি');
    const products = q("SELECT * FROM products WHERE seller_id=? AND status='active' ORDER BY id DESC", seller.id)
      .map((p) => ({ ...p, sold_out: (p.quantity ?? 1) <= 0 }));
    const revs = q(`SELECT r.rating FROM product_reviews r JOIN products p ON p.id=r.product_id WHERE p.seller_id=?`, seller.id);
    return send(res, 200, { seller: publicUser(seller),
      shop_name: products.find((p) => p.shop_name)?.shop_name || '',
      products, review_count: revs.length,
      rating: revs.length ? Math.round(revs.reduce((a, r) => a + r.rating, 0) / revs.length * 10) / 10 : 0 });
  }
  if (seg[0] === 'orders' && seg[1] && seg[2] === 'status' && method === 'POST') {
    if (needAuth()) return;
    const o = one('SELECT o.*, p.seller_id FROM orders o JOIN products p ON p.id=o.product_id WHERE o.id=?', Number(seg[1]));
    if (!o) return err(res, 404, 'অর্ডার পাওয়া যায়নি');
    if (o.seller_id !== me.id) return err(res, 403, 'শুধু বিক্রেতা অর্ডারের অবস্থা বদলাতে পারবেন');
    if (!['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'].includes(body.status))
      return err(res, 400, 'ভুল অবস্থা');
    run('UPDATE orders SET fulfillment_status=? WHERE id=?', body.status, o.id);
    const legacy = { confirmed: 'confirmed', shipped: 'confirmed', delivered: 'completed', cancelled: 'cancelled' }[body.status];
    if (legacy) run('UPDATE orders SET status=? WHERE id=?', legacy, o.id);
    notify(o.buyer_id, me.id, 'order', `আপনার অর্ডারের অবস্থা: ${body.status}`, o.id);
    return send(res, 200, { order: one('SELECT * FROM orders WHERE id=?', o.id) });
  }
  if (seg[0] === 'orders' && seg[1] && seg[2] === 'refund-request' && method === 'POST') {
    if (needAuth()) return;
    const o = one('SELECT o.*, p.seller_id, p.title product_title FROM orders o JOIN products p ON p.id=o.product_id WHERE o.id=?', Number(seg[1]));
    if (!o) return err(res, 404, 'অর্ডার পাওয়া যায়নি');
    if (o.buyer_id !== me.id) return err(res, 403, 'শুধু ক্রেতা refund চাইতে পারবেন');
    if (one("SELECT 1 x FROM refund_requests WHERE order_id=? AND status='pending'", o.id))
      return err(res, 409, 'আগেই একটি refund অনুরোধ অপেক্ষায় আছে');
    const r = run('INSERT INTO refund_requests(order_id,buyer_id,reason) VALUES(?,?,?)', o.id, me.id, S(body.reason, 1000));
    notify(o.seller_id, me.id, 'refund_request', `${me.name} "${o.product_title}" অর্ডারে refund চেয়েছেন`, o.id);
    return send(res, 201, { refund_request: one('SELECT * FROM refund_requests WHERE id=?', Number(r.lastInsertRowid)),
      note: 'অনুরোধ রেকর্ড হয়েছে — কোনো টাকা ফেরত/কাটা হয়নি, বিক্রেতা/অ্যাডমিন যাচাই করবেন' });
  }

  // --- ads pacing / invoice (real spend stays 0 without payment provider) ---
  if (seg[0] === 'ads' && seg[1] === 'campaigns' && seg[3] === 'pacing' && method === 'GET') {
    if (needAuth()) return;
    const c = one('SELECT c.*, a.owner_id FROM campaigns c JOIN advertisers a ON a.id=c.advertiser_id WHERE c.id=?', Number(seg[2]));
    if (!c || (c.owner_id !== me.id && !isStaff(me))) return err(res, 404, 'ক্যাম্পেইন পাওয়া যায়নি');
    const agg = one('SELECT COALESCE(SUM(impressions),0) impressions, COALESCE(SUM(clicks),0) clicks FROM ads WHERE campaign_id=?', c.id);
    return send(res, 200, { campaign_id: c.id, budget: c.budget, daily_budget: c.daily_budget || 0,
      spent: 0, impressions: agg.impressions, clicks: agg.clicks,
      ctr: agg.impressions ? Math.round(agg.clicks / agg.impressions * 1000) / 10 : 0,
      note: 'পেমেন্ট মাধ্যম যুক্ত না থাকায় আসল খরচ ৳০ — ভুয়া খরচ দেখানো হয় না' });
  }
  if (seg[0] === 'ads' && seg[1] === 'invoice' && method === 'GET') {
    if (needAuth()) return;
    const cid = Number(url.searchParams.get('campaign_id'));
    const c = cid ? one('SELECT c.*, a.owner_id FROM campaigns c JOIN advertisers a ON a.id=c.advertiser_id WHERE c.id=?', cid) : null;
    if (!c || (c.owner_id !== me.id && !isStaff(me))) return err(res, 404, 'ক্যাম্পেইন পাওয়া যায়নি');
    const ads = q('SELECT id, headline, impressions, clicks FROM ads WHERE campaign_id=?', c.id);
    return send(res, 200, { invoice_no: `JS-INV-${c.id}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
      campaign_id: c.id, campaign_name: c.name, currency: c.currency || 'BDT',
      lines: ads.map((a) => ({ ad_id: a.id, headline: a.headline, impressions: a.impressions,
        clicks: a.clicks, amount: 0 })),
      total: 0, spent: 0,
      note: 'পেমেন্ট মাধ্যম যুক্ত নেই (config required) — আসল খরচ ৳০, তাই ইনভয়েসের মোটও ৳০' });
  }

  // --- push notifications (VAPID keys local; delivery provider config-required) ---
  if (seg[0] === 'push' && seg[1] === 'vapid-public-key' && method === 'GET') {
    const { public_key } = vapidKeys();
    return send(res, 200, { public_key, vapid_public_key: public_key });
  }
  if (seg[0] === 'push' && seg[1] === 'subscribe' && method === 'POST') {
    if (needAuth()) return;
    const endpoint = S(body.endpoint, 2000);
    if (!endpoint.startsWith('https://')) return err(res, 400, 'সঠিক push endpoint দিন');
    run(`INSERT INTO push_subscriptions(user_id,endpoint,keys_json) VALUES(?,?,?)
      ON CONFLICT(user_id,endpoint) DO UPDATE SET keys_json=excluded.keys_json`,
      me.id, endpoint, JSON.stringify(body.keys || {}));
    return send(res, 201, { ok: true, subscribed: true,
      note: 'সাবস্ক্রিপশন সেভ হয়েছে — push পাঠানোর সেবা যুক্ত হলে নোটিফিকেশন যাবে (config required)' });
  }
  if (seg[0] === 'push' && seg[1] === 'unsubscribe' && method === 'POST') {
    if (needAuth()) return;
    const r = run('DELETE FROM push_subscriptions WHERE user_id=? AND endpoint=?', me.id, S(body.endpoint, 2000));
    return send(res, 200, { ok: true, removed: r.changes });
  }
  if (seg[0] === 'push' && seg[1] === 'subscriptions' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { subscriptions: q('SELECT id,endpoint,created_at FROM push_subscriptions WHERE user_id=?', me.id) });
  }
  if (seg[0] === 'push' && seg[1] === 'send' && method === 'POST') {
    if (needAuth()) return;
    const count = one('SELECT COUNT(*) c FROM push_subscriptions WHERE user_id=?', me.id).c;
    return send(res, 200, { sent: 0, subscriptions: count, status: 'config_required',
      note: 'Push পাঠানোর সেবা এখনো যুক্ত নেই (config required) — কোনো push পাঠানো হয়নি, ভুয়া "sent" দেখানো হয় না। VAPID চাবি তৈরি আছে।' });
  }

  // --- recommendations / insights summaries (real activity only) ---
  if (seg[0] === 'recommendations' && method === 'GET') {
    if (needAuth()) return;
    const friendIds = new Set(q("SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", me.id, me.id, me.id).map((r) => r.id));
    const followingIds = new Set(q('SELECT following_id id FROM followers WHERE follower_id=?', me.id).map((r) => r.id));
    const myTags = new Set();
    for (const p of q(`SELECT hashtags, body FROM posts WHERE author_id=?
      OR id IN (SELECT post_id FROM reactions WHERE user_id=?)`, me.id, me.id))
      for (const m of ((p.hashtags || '') + ' ' + (p.body || '')).matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu))
        myTags.add(m[1].toLowerCase());
    const scored = q(`SELECT * FROM posts WHERE status='active' AND publish_state='published' AND author_id<>?
      ORDER BY id DESC LIMIT 200`, me.id)
      .filter((p) => canSeePost(p, me))
      .map((p) => {
        let score = (p.views || 0) * 0.1
          + one('SELECT COUNT(*) c FROM reactions WHERE post_id=?', p.id).c * 3
          + one('SELECT COUNT(*) c FROM comments WHERE post_id=?', p.id).c * 2;
        if (friendIds.has(p.author_id)) score += 10;
        if (followingIds.has(p.author_id)) score += 8;
        for (const m of ((p.hashtags || '') + ' ' + (p.body || '')).matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu))
          if (myTags.has(m[1].toLowerCase())) score += 5;
        return { p, score };
      }).sort((a, b) => b.score - a.score).slice(0, 20);
    const groups = q(`SELECT g.*, (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) member_count
      FROM groups_tbl g WHERE COALESCE(g.privacy_level,'public')='public'
      AND g.id NOT IN (SELECT group_id FROM group_members WHERE user_id=?)
      ORDER BY member_count DESC, g.id DESC LIMIT 10`, me.id);
    const pages = q(`SELECT pg.*, (SELECT COUNT(*) FROM page_followers f WHERE f.page_id=pg.id) follower_count
      FROM pages pg WHERE pg.owner_id<>?
      AND pg.id NOT IN (SELECT page_id FROM page_followers WHERE user_id=?)
      ORDER BY follower_count DESC, pg.id DESC LIMIT 10`, me.id, me.id);
    return send(res, 200, { posts: scored.map(({ p }) => decoratePost(p, me.id)), groups, pages,
      note: 'আপনার বন্ধু/ফলো/হ্যাশট্যাগ ও আসল জনপ্রিয়তা থেকে সাজানো — কোনো ভুয়া সংখ্যা নয়' });
  }
  if (seg[0] === 'creator' && seg[1] === 'insights-summary' && method === 'GET') {
    if (needAuth()) return;
    const stats = {
      followers: one('SELECT COUNT(*) c FROM followers WHERE following_id=?', me.id).c,
      posts: one("SELECT COUNT(*) c FROM posts WHERE author_id=? AND status='active'", me.id).c,
      views: one('SELECT COALESCE(SUM(views),0) c FROM posts WHERE author_id=?', me.id).c,
      reactions: one('SELECT COUNT(*) c FROM reactions r JOIN posts p ON p.id=r.post_id WHERE p.author_id=?', me.id).c,
      comments: one('SELECT COUNT(*) c FROM comments c JOIN posts p ON p.id=c.post_id WHERE p.author_id=?', me.id).c,
    };
    const top = one(`SELECT COALESCE(NULLIF(headline,''),NULLIF(title,''),substr(body,1,60)) title, views
      FROM posts WHERE author_id=? AND status='active' ORDER BY views DESC LIMIT 1`, me.id);
    const lines = [
      `আপনার ফলোয়ার ${stats.followers} জন, পোস্ট ${stats.posts}টি।`,
      `সব পোস্ট মিলিয়ে দেখা হয়েছে ${stats.views} বার, রিঅ্যাকশন ${stats.reactions}টি, মন্তব্য ${stats.comments}টি।`,
      top ? `সবচেয়ে বেশি দেখা পোস্ট: "${top.title}" (${top.views} বার)।` : 'এখনো কোনো পোস্ট নেই — প্রথম পোস্ট করুন।',
      'আয় শুধু যাচাই করা রেকর্ড থেকে হয়; পেমেন্ট মাধ্যম যুক্ত না হলে আয় ৳০ থাকে।',
    ];
    return send(res, 200, { lines, summary: lines.join('\n'), stats });
  }
  if (seg[0] === 'business' && seg[1] === 'insights-summary' && method === 'GET') {
    if (needAuth()) return;
    const stats = {
      businesses: one('SELECT COUNT(*) c FROM business_accounts WHERE owner_id=?', me.id).c,
      pages: one('SELECT COUNT(*) c FROM pages WHERE owner_id=?', me.id).c,
      page_followers: one('SELECT COUNT(*) c FROM page_followers f JOIN pages p ON p.id=f.page_id WHERE p.owner_id=?', me.id).c,
      products: one("SELECT COUNT(*) c FROM products WHERE seller_id=? AND status='active'", me.id).c,
      orders_received: one('SELECT COUNT(*) c FROM orders o JOIN products p ON p.id=o.product_id WHERE p.seller_id=?', me.id).c,
      campaigns: one('SELECT COUNT(*) c FROM campaigns c JOIN advertisers a ON a.id=c.advertiser_id WHERE a.owner_id=?', me.id).c,
      ad_impressions: one('SELECT COALESCE(SUM(ad.impressions),0) c FROM ads ad JOIN campaigns c ON c.id=ad.campaign_id JOIN advertisers a ON a.id=c.advertiser_id WHERE a.owner_id=?', me.id).c,
      ad_clicks: one('SELECT COALESCE(SUM(ad.clicks),0) c FROM ads ad JOIN campaigns c ON c.id=ad.campaign_id JOIN advertisers a ON a.id=c.advertiser_id WHERE a.owner_id=?', me.id).c,
    };
    const lines = [
      `ব্যবসা ${stats.businesses}টি, পেজ ${stats.pages}টি (ফলোয়ার ${stats.page_followers} জন)।`,
      `বিক্রির পণ্য ${stats.products}টি, পাওয়া অর্ডার ${stats.orders_received}টি।`,
      `বিজ্ঞাপন ক্যাম্পেইন ${stats.campaigns}টি — দেখানো ${stats.ad_impressions} বার, ক্লিক ${stats.ad_clicks}টি, খরচ ৳০ (পেমেন্ট যুক্ত নেই)।`,
    ];
    return send(res, 200, { lines, summary: lines.join('\n'), stats });
  }

  // --- monetization / payments interfaces (honest zeros) ---
  if (seg[0] === 'creator' && seg[1] === 'eligibility' && method === 'GET') {
    if (needAuth()) return;
    const followers = one('SELECT COUNT(*) c FROM followers WHERE following_id=?', me.id).c;
    const posts = one("SELECT COUNT(*) c FROM posts WHERE author_id=? AND status='active'", me.id).c;
    const views = one('SELECT COALESCE(SUM(views),0) c FROM posts WHERE author_id=?', me.id).c;
    const ageDays = Math.max(0, Math.floor((Date.now() - new Date(String(me.created_at).replace(' ', 'T') + 'Z').getTime()) / 864e5));
    const criteria = [
      { key: 'followers', label: 'কমপক্ষে ১০০ ফলোয়ার', current: followers, target: 100, met: followers >= 100 },
      { key: 'posts', label: 'কমপক্ষে ১০টি পোস্ট/ভিডিও', current: posts, target: 10, met: posts >= 10 },
      { key: 'views', label: 'কমপক্ষে ১০০০ বার দেখা (views)', current: views, target: 1000, met: views >= 1000 },
      { key: 'account_age_days', label: 'অ্যাকাউন্টের বয়স কমপক্ষে ৩০ দিন', current: ageDays, target: 30, met: ageDays >= 30 },
      { key: 'strikes', label: 'কোনো সতর্কতা (strike) নেই', current: me.strikes || 0, target: 0, met: (me.strikes || 0) === 0 },
    ];
    return send(res, 200, { criteria, eligible: criteria.every((c) => c.met),
      note: 'যোগ্যতা পূরণ হলেও আসল আয়/পেআউটের জন্য পেমেন্ট মাধ্যম ও KYC যাচাই লাগবে (config required)' });
  }
  if (seg[0] === 'creator' && seg[1] === 'payout-settings' && method === 'POST') {
    if (needAuth()) return;
    run(`INSERT INTO creator_accounts(user_id,payout_method,payout_details,tax_info,kyc_status) VALUES(?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET payout_method=excluded.payout_method,
        payout_details=excluded.payout_details, tax_info=excluded.tax_info,
        kyc_status=CASE WHEN creator_accounts.kyc_status='verified' THEN 'verified' ELSE excluded.kyc_status END`,
      me.id, S(body.payout_method, 80), S(body.payout_details, 300), S(body.tax_info, 500),
      (S(body.payout_details, 300) || S(body.tax_info, 500)) ? 'pending' : 'not_submitted');
    return send(res, 200, { account: one('SELECT * FROM creator_accounts WHERE user_id=?', me.id),
      note: 'তথ্য সেভ হয়েছে — KYC যাচাই এখনো হয়নি (pending/not_submitted), পেমেন্ট মাধ্যম যুক্ত না হলে টাকা পাঠানো যাবে না' });
  }
  if (seg[0] === 'wallet' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const verified = one('SELECT COALESCE(SUM(amount),0) c FROM earnings WHERE user_id=? AND verified=1', me.id).c;
    const paid = one("SELECT COALESCE(SUM(amount),0) c FROM payouts WHERE user_id=? AND status='paid'", me.id).c;
    return send(res, 200, { balance: verified - paid, currency: 'BDT',
      transactions: q('SELECT * FROM transactions WHERE user_id=? ORDER BY id DESC LIMIT 50', me.id),
      earnings: q('SELECT * FROM earnings WHERE user_id=? ORDER BY id DESC LIMIT 50', me.id),
      payouts: q('SELECT * FROM payouts WHERE user_id=? ORDER BY id DESC LIMIT 50', me.id),
      note: 'ব্যালেন্স শুধু যাচাই করা আয় থেকে — শুরুতে ৳০, ভুয়া টাকা দেখানো হয় না' });
  }

  // --- frontend support: favorites / explore / birthdays / fundraisers / contacts ---
  if (seg[0] === 'favorites' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    const type = body.type, refId = Number(body.ref_id);
    if (!['post', 'page', 'group', 'product'].includes(type) || !refId) return err(res, 400, 'ভুল পছন্দ (favorite)');
    const exists = { post: 'posts', page: 'pages', group: 'groups_tbl', product: 'products' }[type];
    if (!one(`SELECT id FROM ${exists} WHERE id=?`, refId)) return err(res, 404, 'জিনিসটি পাওয়া যায়নি');
    if (one('SELECT 1 x FROM favorites WHERE user_id=? AND type=? AND ref_id=?', me.id, type, refId)) {
      run('DELETE FROM favorites WHERE user_id=? AND type=? AND ref_id=?', me.id, type, refId);
      return send(res, 200, { favorite: false, type, ref_id: refId });
    }
    run('INSERT INTO favorites(user_id,type,ref_id) VALUES(?,?,?)', me.id, type, refId);
    return send(res, 200, { favorite: true, type, ref_id: refId });
  }
  if (seg[0] === 'favorites' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const rows = q('SELECT * FROM favorites WHERE user_id=? ORDER BY created_at DESC', me.id);
    const resolve = (f) => {
      if (f.type === 'post') { const p = one('SELECT * FROM posts WHERE id=?', f.ref_id); return p ? decoratePost(p, me.id) : null; }
      if (f.type === 'page') return one('SELECT * FROM pages WHERE id=?', f.ref_id) || null;
      if (f.type === 'group') return one('SELECT * FROM groups_tbl WHERE id=?', f.ref_id) || null;
      return one('SELECT * FROM products WHERE id=?', f.ref_id) || null;
    };
    return send(res, 200, { favorites: rows.map((f) => ({ ...f, item: resolve(f) })).filter((f) => f.item) });
  }
  if (seg[0] === 'explore' && method === 'GET' && !seg[1]) {
    const trending = q(`SELECT * FROM posts WHERE status='active' AND publish_state='published'
      AND audience='public' ORDER BY views DESC, id DESC LIMIT 20`)
      .filter((p) => canSeePost(p, me));
    return send(res, 200, {
      trending_posts: trending.map((p) => decoratePost(p, me?.id)),
      hashtags: trendingHashtags(20),
      groups: q(`SELECT g.*, (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) member_count
        FROM groups_tbl g WHERE COALESCE(g.privacy_level,'public')='public'
        ORDER BY member_count DESC, g.id DESC LIMIT 10`),
      pages: q(`SELECT pg.*, (SELECT COUNT(*) FROM page_followers f WHERE f.page_id=pg.id) follower_count
        FROM pages pg ORDER BY follower_count DESC, pg.id DESC LIMIT 10`),
      live: q("SELECT * FROM live_sessions WHERE status='live' ORDER BY id DESC LIMIT 10").filter((l) => canSeeLive(l, me)).map(liveRow),
    });
  }
  if (seg[0] === 'birthdays' && seg[1] === 'today' && method === 'GET') {
    if (needAuth()) return;
    const t = new Date();
    const md = String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    const ids = new Set([
      ...q("SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", me.id, me.id, me.id).map((r) => r.id),
      ...q('SELECT following_id id FROM followers WHERE follower_id=?', me.id).map((r) => r.id),
    ]);
    const rows = [...ids].map((id) => one('SELECT * FROM users WHERE id=?', id)).filter(Boolean)
      .filter((u) => (one('SELECT dob FROM profiles WHERE user_id=?', u.id)?.dob || '').slice(5) === md);
    return send(res, 200, { birthdays: rows.map(publicUser), date: md });
  }
  if (seg[0] === 'fundraisers' && method === 'GET' && !seg[1]) {
    const rows = q(`SELECT f.*, u.name owner_name,
      (SELECT COALESCE(SUM(amount),0) FROM donations_intent d WHERE d.fundraiser_id=f.id AND d.status='succeeded') raised,
      (SELECT COUNT(*) FROM donations_intent d WHERE d.fundraiser_id=f.id AND d.status='succeeded') donor_count
      FROM fundraisers f JOIN users u ON u.id=f.owner_id WHERE f.status='active' ORDER BY f.id DESC LIMIT 50`);
    return send(res, 200, { fundraisers: rows });
  }
  if (seg[0] === 'fundraisers' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.title, 150).length < 3) return err(res, 400, 'তহবিলের শিরোনাম দিন');
    const goal = Number(body.goal);
    if (!Number.isFinite(goal) || goal <= 0) return err(res, 400, 'সঠিক লক্ষ্য (goal) দিন');
    const r = run('INSERT INTO fundraisers(owner_id,title,goal,description) VALUES(?,?,?,?)',
      me.id, S(body.title, 150), goal, S(body.description, 2000));
    return send(res, 201, { fundraiser: { ...one('SELECT * FROM fundraisers WHERE id=?', Number(r.lastInsertRowid)), raised: 0, donor_count: 0 },
      note: 'পেমেন্ট মাধ্যম যুক্ত না থাকায় এখনো অনুদান নেওয়া যাচ্ছে না (config required) — জমা ৳০' });
  }
  if (seg[0] === 'fundraisers' && seg[1] && seg[2] === 'donate-intent' && method === 'POST') {
    if (needAuth()) return;
    const f = one('SELECT * FROM fundraisers WHERE id=?', Number(seg[1]));
    if (!f) return err(res, 404, 'তহবিল পাওয়া যায়নি');
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return err(res, 400, 'সঠিক পরিমাণ দিন');
    run("INSERT INTO donations_intent(fundraiser_id,donor_id,amount,status) VALUES(?,?,?,'config_required')",
      f.id, me.id, amount);
    const raised = one("SELECT COALESCE(SUM(amount),0) c FROM donations_intent WHERE fundraiser_id=? AND status='succeeded'", f.id).c;
    return send(res, 200, { status: 'config_required', raised, goal: f.goal,
      note: 'পেমেন্ট মাধ্যম যুক্ত নেই (config required) — কোনো টাকা কাটা হয়নি, জমা বাড়েনি' });
  }
  if (seg[0] === 'contacts' && method === 'GET' && !seg[1]) {
    if (needAuth()) return;
    const ids = new Set([
      ...q("SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", me.id, me.id, me.id).map((r) => r.id),
      ...q('SELECT following_id id FROM followers WHERE follower_id=?', me.id).map((r) => r.id),
    ]);
    const contacts = [...ids].map((id) => one('SELECT * FROM users WHERE id=?', id)).filter(Boolean)
      .map((u) => ({ ...publicUser(u),
        online: !!u.last_active_at && (Date.now() - new Date(u.last_active_at).getTime() < 5 * 60 * 1000) }));
    return send(res, 200, { contacts });
  }

  // ================= PHASE 3 =================
  const publishDue = () => run("UPDATE posts SET publish_state='published' WHERE publish_state='scheduled' AND scheduled_at<>'' AND scheduled_at<=?", now());
  const mentionNotify = (text, actor, refId) => {
    for (const m of String(text || '').matchAll(/@([a-zA-Z0-9_.-]+)/g)) {
      const prof = one('SELECT user_id FROM profiles WHERE username=?', m[1]);
      if (prof) notify(prof.user_id, actor.id, 'mention', `${actor.name} আপনাকে মেনশন করেছেন`, refId);
    }
  };
  const spammy = (text) => {
    const t = String(text || '');
    const links = (t.match(/https?:\/\//g) || []).length;
    return links >= 3 || /(.)\1{14,}/.test(t) || /ফ্রি টাকা|free money|ক্যাসিনো|casino|জুয়া/i.test(t);
  };
  const pollData = (postId, meId) => {
    const poll = one('SELECT * FROM polls WHERE post_id=?', postId);
    if (!poll) return null;
    const options = q('SELECT o.*, (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id=o.id) votes FROM poll_options o WHERE o.post_id=? ORDER BY o.id', postId);
    return { question: poll.question, options, total: options.reduce((a, o) => a + o.votes, 0),
      my_vote: meId ? one('SELECT option_id FROM poll_votes WHERE post_id=? AND user_id=?', postId, meId)?.option_id || null : null };
  };

  // --- account security / TOTP / sessions / export / deactivate ---
  if (seg[0] === 'account') {
    if (needAuth()) return;
    if (seg[1] === 'security' && method === 'GET') {
      const token = (req.headers.authorization || '').slice(7);
      return send(res, 200, {
        totp_enabled: !!me.totp_enabled, deactivated: !!me.deactivated_at, verified: !!me.verified,
        verify_status: one('SELECT status FROM verification_requests WHERE user_id=? ORDER BY id DESC LIMIT 1', me.id)?.status || '',
        sessions: q('SELECT token,created_at,expires_at,user_agent,ip FROM sessions WHERE user_id=? ORDER BY created_at DESC', me.id)
          .map((s) => ({ token_hint: s.token.slice(0, 6) + '…', created_at: s.created_at, expires_at: s.expires_at, user_agent: s.user_agent, ip: s.ip, current: s.token === token })),
        login_activity: q('SELECT * FROM login_activity WHERE user_id=? ORDER BY id DESC LIMIT 30', me.id),
        config_required: ['email_verification', 'phone_otp', 'google_login', 'apple_login', 'passkeys'],
      });
    }
    if (seg[1] === 'totp' && seg[2] === 'setup' && method === 'POST') {
      const secret = base32(crypto.randomBytes(20));
      run('UPDATE users SET totp_secret=? WHERE id=?', secret, me.id);
      return send(res, 200, { secret, otpauth: `otpauth://totp/JAGO%20SIMANTA:${encodeURIComponent(me.email)}?secret=${secret}&issuer=JAGO%20SIMANTA`,
        note: 'Authenticator অ্যাপে এই গোপন চাবি বসিয়ে ৬ সংখ্যার কোড দিয়ে চালু করুন। চাবি কারো সাথে শেয়ার করবেন না।' });
    }
    if (seg[1] === 'totp' && seg[2] === 'enable' && method === 'POST') {
      if (!me.totp_secret || !totpValid(me.totp_secret, String(body.code || ''))) return err(res, 400, 'কোড মিলছে না — আবার চেষ্টা করুন');
      run('UPDATE users SET totp_enabled=1 WHERE id=?', me.id);
      return send(res, 200, { ok: true, totp_enabled: true });
    }
    if (seg[1] === 'totp' && seg[2] === 'disable' && method === 'POST') {
      if (!totpValid(me.totp_secret, String(body.code || '')) && !verifyPassword(String(body.password || ''), me.password_hash))
        return err(res, 401, 'কোড বা পাসওয়ার্ড ভুল');
      run("UPDATE users SET totp_enabled=0, totp_secret='' WHERE id=?", me.id);
      return send(res, 200, { ok: true, totp_enabled: false });
    }
    if (seg[1] === 'sessions' && seg[2] === 'revoke-others' && method === 'POST') {
      const token = (req.headers.authorization || '').slice(7);
      const r = run('DELETE FROM sessions WHERE user_id=? AND token<>?', me.id, token);
      return send(res, 200, { ok: true, revoked: r.changes });
    }
    if (seg[1] === 'deactivate' && method === 'POST') {
      if (!verifyPassword(String(body.password || ''), me.password_hash)) return err(res, 401, 'পাসওয়ার্ড ভুল');
      run('UPDATE users SET deactivated_at=? WHERE id=?', now(), me.id);
      run('DELETE FROM sessions WHERE user_id=?', me.id);
      return send(res, 200, { ok: true, note: 'অ্যাকাউন্ট বন্ধ (deactivated) হয়েছে। আবার লগইন করলেই চালু হয়ে যাবে।' });
    }
    if (seg[1] === 'export' && method === 'POST') {
      return send(res, 200, { data: {
        exported_at: now(), user: publicUser(me),
        posts: q('SELECT * FROM posts WHERE author_id=?', me.id),
        comments: q('SELECT * FROM comments WHERE author_id=?', me.id),
        friends: q('SELECT * FROM friends WHERE requester_id=? OR addressee_id=?', me.id, me.id),
        followers: q('SELECT * FROM followers WHERE following_id=?', me.id),
        following: q('SELECT * FROM followers WHERE follower_id=?', me.id),
        saved: q('SELECT * FROM saved_posts WHERE user_id=?', me.id),
        orders: q('SELECT * FROM orders WHERE buyer_id=?', me.id),
        products: q('SELECT * FROM products WHERE seller_id=?', me.id),
        notifications: q('SELECT * FROM notifications WHERE user_id=?', me.id),
        login_activity: q('SELECT * FROM login_activity WHERE user_id=?', me.id),
      } });
    }
    if (seg[1] === 'notif-prefs' && method === 'GET') {
      const p = one('SELECT notif_prefs, email_notif_prefs FROM profiles WHERE user_id=?', me.id);
      return send(res, 200, { prefs: JSON.parse(p?.notif_prefs || '{}'),
        email_prefs: JSON.parse(p?.email_notif_prefs || '{}') });
    }
    if (seg[1] === 'notif-prefs' && method === 'PUT') {
      run('UPDATE profiles SET notif_prefs=? WHERE user_id=?', JSON.stringify(body.prefs || {}), me.id);
      return send(res, 200, { ok: true, prefs: body.prefs || {} });
    }
    if (seg[1] === 'ad-prefs' && method === 'PUT') {
      run('UPDATE profiles SET ad_personalized=? WHERE user_id=?', body.personalized ? 1 : 0, me.id);
      return send(res, 200, { ok: true, personalized: !!body.personalized });
    }
    if (seg[1] === 'privacy-checkup' && method === 'POST') {
      run('UPDATE profiles SET privacy_checkup_done=1 WHERE user_id=?', me.id);
      return send(res, 200, { ok: true });
    }
    if (seg[1] === 'verify-request' && method === 'POST') {
      if (me.verified) return err(res, 409, 'আপনি আগেই যাচাই করা (verified)');
      const r = run('INSERT INTO verification_requests(user_id,note) VALUES(?,?)', me.id, S(body.note, 500));
      return send(res, 201, { request: one('SELECT * FROM verification_requests WHERE id=?', Number(r.lastInsertRowid)),
        note: 'অনুরোধ জমা হয়েছে — অ্যাডমিন যাচাই করে সিদ্ধান্ত দেবেন।' });
    }
    if (seg[1] === 'close-friends' && method === 'GET') {
      return send(res, 200, { close_friends: q('SELECT u.* FROM close_friends c JOIN users u ON u.id=c.friend_id WHERE c.user_id=?', me.id).map(publicUser) });
    }
    if (seg[1] === 'close-friends' && method === 'POST') {
      const target = Number(body.user_id);
      if (!target || target === me.id) return err(res, 400, 'ভুল ব্যবহারকারী');
      if (one('SELECT 1 x FROM close_friends WHERE user_id=? AND friend_id=?', me.id, target))
        run('DELETE FROM close_friends WHERE user_id=? AND friend_id=?', me.id, target);
      else run('INSERT INTO close_friends(user_id,friend_id) VALUES(?,?)', me.id, target);
      return send(res, 200, { close_friends: q('SELECT u.* FROM close_friends c JOIN users u ON u.id=c.friend_id WHERE c.user_id=?', me.id).map(publicUser) });
    }
    return err(res, 404, 'পাওয়া যায়নি');
  }

  // --- profile by username / snooze / restrict / unfriend / suggested ---
  if (seg[0] === 'users' && seg[1] === 'by-username' && seg[2] && method === 'GET') {
    const prof = one('SELECT user_id FROM profiles WHERE username=?', decodeURIComponent(seg[2]));
    if (!prof) return err(res, 404, 'এই ইউজারনেমে কেউ নেই');
    const u = one('SELECT * FROM users WHERE id=?', prof.user_id);
    publishDue();
    const posts = q("SELECT * FROM posts WHERE author_id=? AND status='active' AND publish_state='published' ORDER BY pinned DESC, id DESC LIMIT 50", u.id)
      .filter((p) => canSeePost(p, me)).map((p) => decoratePost(p, me?.id));
    return send(res, 200, { user: publicUser(u), posts });
  }
  if (seg[0] === 'users' && seg[2] === 'snooze' && method === 'POST') {
    if (needAuth()) return;
    run('INSERT INTO snoozed_authors(user_id,author_id,until) VALUES(?,?,?) ON CONFLICT(user_id,author_id) DO UPDATE SET until=excluded.until',
      me.id, Number(seg[1]), new Date(Date.now() + 90 * 864e5).toISOString());
    return send(res, 200, { ok: true, note: '৩০ দিন এই লেখকের পোস্ট ফিডে আসবে না' });
  }
  if (seg[0] === 'friends' && seg[1] === 'suggested' && method === 'GET') {
    if (needAuth()) return;
    const myFriends = new Set(q("SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", me.id, me.id, me.id).map((r) => r.id));
    const rows = q("SELECT * FROM users WHERE id<>? AND status='active'", me.id)
      .filter((u) => !myFriends.has(u.id))
      .map((u) => {
        const their = new Set(q("SELECT CASE WHEN requester_id=? THEN addressee_id ELSE requester_id END id FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", u.id, u.id, u.id).map((r) => r.id));
        return { ...publicUser(u), mutual: [...myFriends].filter((x) => their.has(x)).length };
      }).sort((a, b) => b.mutual - a.mutual).slice(0, 30);
    return send(res, 200, { suggestions: rows });
  }
  if (seg[0] === 'friends' && seg[1] === 'unfriend' && method === 'POST') {
    if (needAuth()) return;
    const t = Number(body.user_id);
    const r = run("DELETE FROM friends WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))", me.id, t, t, me.id);
    return send(res, 200, { ok: true, removed: r.changes });
  }
  if (seg[0] === 'friends' && seg[1] === 'restrict' && method === 'POST') {
    if (needAuth()) return;
    const t = Number(body.user_id);
    if (one('SELECT 1 x FROM restricted_users WHERE user_id=? AND restricted_id=?', me.id, t)) {
      run('DELETE FROM restricted_users WHERE user_id=? AND restricted_id=?', me.id, t);
      return send(res, 200, { restricted: false });
    }
    run('INSERT INTO restricted_users(user_id,restricted_id) VALUES(?,?)', me.id, t);
    return send(res, 200, { restricted: true, note: 'এই ব্যক্তি আপনার বন্ধু-মাত্র পোস্ট দেখতে পাবেন না' });
  }
  if (seg[0] === 'friends' && seg[1] === 'restricted' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { restricted: q('SELECT u.* FROM restricted_users r JOIN users u ON u.id=r.restricted_id WHERE r.user_id=?', me.id).map(publicUser) });
  }
  if (seg[0] === 'presence' && method === 'GET') {
    if (needAuth()) return;
    const rows = q("SELECT u.* FROM friends f JOIN users u ON u.id=CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END WHERE f.status='accepted' AND (f.requester_id=? OR f.addressee_id=?)", me.id, me.id, me.id);
    return send(res, 200, { users: rows.map((u) => ({ id: u.id, name: u.name, last_active_at: u.last_active_at || '',
      online: !!u.last_active_at && (Date.now() - new Date(u.last_active_at).getTime() < 5 * 60 * 1000) })) });
  }

  // --- post extras: poll vote, edit, pin, hide, approve, publish, drafts ---
  if (seg[0] === 'posts' && seg[2] === 'poll' && seg[3] === 'vote' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !one('SELECT 1 x FROM polls WHERE post_id=?', p.id)) return err(res, 404, 'ভোট (poll) পাওয়া যায়নি');
    const opt = one('SELECT * FROM poll_options WHERE id=? AND post_id=?', Number(body.option_id), p.id);
    if (!opt) return err(res, 400, 'ভুল অপশন');
    run('INSERT INTO poll_votes(post_id,option_id,user_id) VALUES(?,?,?) ON CONFLICT(post_id,user_id) DO UPDATE SET option_id=excluded.option_id', p.id, opt.id, me.id);
    return send(res, 200, { poll: pollData(p.id, me.id) });
  }
  if (seg[0] === 'posts' && seg[1] && method === 'PUT') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || p.author_id !== me.id) return err(res, 403, 'শুধু নিজের পোস্ট বদলাতে পারবেন');
    for (const f of ['body', 'title', 'description', 'hashtags', 'headline', 'feeling', 'checkin', 'captions'])
      if (body[f] !== undefined) run(`UPDATE posts SET ${f}=? WHERE id=?`, S(body[f]), p.id);
    if (body.audience && ['public', 'friends', 'private'].includes(body.audience))
      run('UPDATE posts SET audience=? WHERE id=?', body.audience, p.id);
    run('UPDATE posts SET edited_at=? WHERE id=?', now(), p.id);
    return send(res, 200, { post: decoratePost(one('SELECT * FROM posts WHERE id=?', p.id), me.id) });
  }
  if (seg[0] === 'posts' && seg[2] === 'pin' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || p.author_id !== me.id) return err(res, 403, 'শুধু নিজের পোস্ট পিন করা যাবে');
    run('UPDATE posts SET pinned=? WHERE id=?', p.pinned ? 0 : 1, p.id);
    if (!p.pinned) run('UPDATE profiles SET featured_post_id=? WHERE user_id=?', p.id, me.id);
    return send(res, 200, { pinned: !p.pinned });
  }
  if (seg[0] === 'posts' && seg[2] === 'hide' && method === 'POST') {
    if (needAuth()) return;
    run('INSERT OR IGNORE INTO hidden_posts(user_id,post_id) VALUES(?,?)', me.id, Number(seg[1]));
    return send(res, 200, { ok: true, note: 'এই পোস্ট আর আপনার ফিডে আসবে না' });
  }
  if (seg[0] === 'posts' && seg[2] === 'publish' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || p.author_id !== me.id) return err(res, 403, 'অনুমতি নেই');
    run("UPDATE posts SET publish_state='published', scheduled_at='' WHERE id=?", p.id);
    return send(res, 200, { post: decoratePost(one('SELECT * FROM posts WHERE id=?', p.id), me.id) });
  }
  if (seg[0] === 'posts' && seg[2] === 'approve' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !p.group_id) return err(res, 404, 'পোস্ট পাওয়া যায়নি');
    const role = one('SELECT role FROM group_members WHERE group_id=? AND user_id=?', p.group_id, me.id)?.role;
    if (!['admin', 'moderator'].includes(role) && !isStaff(me)) return err(res, 403, 'গ্রুপ অ্যাডমিন/মডারেটর লাগবে');
    run("UPDATE posts SET publish_state='published' WHERE id=?", p.id);
    notify(p.author_id, me.id, 'group_approve', 'আপনার গ্রুপ পোস্ট অনুমোদিত হয়েছে', p.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'my' && seg[1] === 'drafts' && method === 'GET') {
    if (needAuth()) return;
    publishDue();
    const rows = q("SELECT * FROM posts WHERE author_id=? AND publish_state IN ('draft','scheduled','pending') ORDER BY id DESC", me.id);
    return send(res, 200, { posts: rows.map((p) => decoratePost(p, me.id)) });
  }

  // --- comment extras ---
  if (seg[0] === 'comments' && seg[1] && seg[2] === 'react' && method === 'POST') {
    if (needAuth()) return;
    const c = one('SELECT * FROM comments WHERE id=?', Number(seg[1]));
    if (!c) return err(res, 404, 'মন্তব্য পাওয়া যায়নি');
    if (one('SELECT 1 x FROM comment_reactions WHERE comment_id=? AND user_id=?', c.id, me.id))
      run('DELETE FROM comment_reactions WHERE comment_id=? AND user_id=?', c.id, me.id);
    else {
      run('INSERT INTO comment_reactions(comment_id,user_id,type) VALUES(?,?,?)', c.id, me.id, REACTIONS.includes(body.type) ? body.type : 'like');
      notify(c.author_id, me.id, 'comment_reaction', `${me.name} আপনার মন্তব্যে রিঅ্যাকশন দিয়েছেন`, c.post_id);
    }
    return send(res, 200, { reaction_count: one('SELECT COUNT(*) c FROM comment_reactions WHERE comment_id=?', c.id).c });
  }
  if (seg[0] === 'comments' && seg[1] && method === 'PUT') {
    if (needAuth()) return;
    const c = one('SELECT * FROM comments WHERE id=?', Number(seg[1]));
    if (!c || c.author_id !== me.id) return err(res, 403, 'শুধু নিজের মন্তব্য বদলাতে পারবেন');
    if (!S(body.body, 2000)) return err(res, 400, 'মন্তব্য লিখুন');
    run('UPDATE comments SET body=? WHERE id=?', S(body.body, 2000), c.id);
    return send(res, 200, { comment: one('SELECT * FROM comments WHERE id=?', c.id) });
  }
  if (seg[0] === 'comments' && seg[1] && method === 'DELETE') {
    if (needAuth()) return;
    const c = one('SELECT * FROM comments WHERE id=?', Number(seg[1]));
    if (!c || (c.author_id !== me.id && !isStaff(me))) return err(res, 403, 'অনুমতি নেই');
    run("UPDATE comments SET status='removed' WHERE id=? OR parent_id=?", c.id, c.id);
    return send(res, 200, { ok: true });
  }

  // --- stories extras ---
  if (seg[0] === 'stories' && seg[1] === 'archive' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { stories: q("SELECT * FROM stories WHERE author_id=? AND expires_at<=datetime('now') ORDER BY id DESC", me.id) });
  }
  if (seg[0] === 'stories' && seg[1] === 'highlights' && method === 'GET') {
    if (needAuth()) return;
    const hs = q('SELECT * FROM highlights WHERE user_id=? ORDER BY id DESC', me.id);
    for (const h of hs) h.story_ids = q('SELECT story_id FROM highlight_stories WHERE highlight_id=?', h.id).map((r) => r.story_id);
    return send(res, 200, { highlights: hs });
  }
  if (seg[0] === 'stories' && seg[1] === 'highlights' && method === 'POST') {
    if (needAuth()) return;
    if (S(body.title, 80).length < 1) return err(res, 400, 'হাইলাইটের নাম দিন');
    const r = run('INSERT INTO highlights(user_id,title) VALUES(?,?)', me.id, S(body.title, 80));
    const hid = Number(r.lastInsertRowid);
    if (body.story_id) run('INSERT OR IGNORE INTO highlight_stories(highlight_id,story_id) VALUES(?,?)', hid, Number(body.story_id));
    return send(res, 201, { highlight: one('SELECT * FROM highlights WHERE id=?', hid) });
  }
  if (seg[0] === 'stories' && seg[1] && seg[2] === 'view' && method === 'POST') {
    if (needAuth()) return;
    run('INSERT OR IGNORE INTO story_views(story_id,user_id) VALUES(?,?)', Number(seg[1]), me.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'stories' && seg[1] && seg[2] === 'viewers' && method === 'GET') {
    if (needAuth()) return;
    const s = one('SELECT * FROM stories WHERE id=?', Number(seg[1]));
    if (!s || s.author_id !== me.id) return err(res, 403, 'শুধু নিজের স্টোরির দর্শক দেখা যাবে');
    return send(res, 200, { viewers: q('SELECT u.* FROM story_views v JOIN users u ON u.id=v.user_id WHERE v.story_id=?', s.id).map(publicUser) });
  }
  if (seg[0] === 'stories' && seg[1] && seg[2] === 'react' && method === 'POST') {
    if (needAuth()) return;
    const s = one('SELECT * FROM stories WHERE id=?', Number(seg[1]));
    if (!s) return err(res, 404, 'স্টোরি পাওয়া যায়নি');
    run('INSERT INTO story_reactions(story_id,user_id,type) VALUES(?,?,?) ON CONFLICT(story_id,user_id) DO UPDATE SET type=excluded.type',
      s.id, me.id, REACTIONS.includes(body.type) ? body.type : 'love');
    notify(s.author_id, me.id, 'story_reaction', `${me.name} আপনার স্টোরিতে রিঅ্যাকশন দিয়েছেন`, s.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'stories' && seg[1] && seg[2] === 'reply' && method === 'POST') {
    if (needAuth()) return;
    const s = one('SELECT * FROM stories WHERE id=?', Number(seg[1]));
    if (!s) return err(res, 404, 'স্টোরি পাওয়া যায়নি');
    if (!S(body.body, 1000)) return err(res, 400, 'উত্তর লিখুন');
    let conv = one(`SELECT c.id FROM conversations c JOIN conversation_members a ON a.conversation_id=c.id AND a.user_id=?
      JOIN conversation_members b ON b.conversation_id=c.id AND b.user_id=? WHERE c.is_group=0 LIMIT 1`, me.id, s.author_id);
    if (!conv) {
      const r = run('INSERT INTO conversations DEFAULT VALUES');
      conv = { id: Number(r.lastInsertRowid) };
      run('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?),(?,?)', conv.id, me.id, conv.id, s.author_id);
    }
    const r = run('INSERT INTO messages(conversation_id,sender_id,body) VALUES(?,?,?)', conv.id, me.id, 'স্টোরির উত্তর: ' + S(body.body, 1000));
    notify(s.author_id, me.id, 'story_reply', `${me.name} আপনার স্টোরির উত্তর দিয়েছেন`, conv.id);
    pushEvent(s.author_id, 'message', one('SELECT * FROM messages WHERE id=?', Number(r.lastInsertRowid)));
    return send(res, 201, { ok: true, conversation_id: conv.id });
  }

  // --- watch history / playlists ---
  if (seg[0] === 'watch' && seg[1] === 'history' && method === 'GET') {
    if (needAuth()) return;
    const items = q(`SELECT w.*, p.title, p.headline, p.type, p.media_url FROM watch_history w JOIN posts p ON p.id=w.post_id
      WHERE w.user_id=? ORDER BY w.updated_at DESC LIMIT 50`, me.id);
    return send(res, 200, { items, continue_watching: items.filter((i) => i.progress > 0 && i.progress < 0.95) });
  }
  if (seg[0] === 'watch' && seg[1] === 'progress' && method === 'POST') {
    if (needAuth()) return;
    const progress = Math.max(0, Math.min(1, Number(body.progress) || 0));
    run(`INSERT INTO watch_history(user_id,post_id,progress,updated_at) VALUES(?,?,?,datetime('now'))
      ON CONFLICT(user_id,post_id) DO UPDATE SET progress=excluded.progress, updated_at=datetime('now')`, me.id, Number(body.post_id), progress);
    return send(res, 200, { ok: true, progress });
  }
  if (seg[0] === 'playlists' && method === 'GET') {
    if (needAuth()) return;
    const lists = q('SELECT * FROM playlists WHERE user_id=? ORDER BY id DESC', me.id);
    for (const l of lists) l.items = q('SELECT p.* FROM playlist_items i JOIN posts p ON p.id=i.post_id WHERE i.playlist_id=?', l.id)
      .map((p) => decoratePost(p, me.id));
    return send(res, 200, { playlists: lists });
  }
  if (seg[0] === 'playlists' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    if (S(body.name, 100).length < 1) return err(res, 400, 'প্লেলিস্টের নাম দিন');
    const r = run('INSERT INTO playlists(user_id,name) VALUES(?,?)', me.id, S(body.name, 100));
    return send(res, 201, { playlist: one('SELECT * FROM playlists WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'playlists' && seg[2] === 'items' && method === 'POST') {
    if (needAuth()) return;
    const l = one('SELECT * FROM playlists WHERE id=? AND user_id=?', Number(seg[1]), me.id);
    if (!l) return err(res, 404, 'প্লেলিস্ট পাওয়া যায়নি');
    run('INSERT OR IGNORE INTO playlist_items(playlist_id,post_id) VALUES(?,?)', l.id, Number(body.post_id));
    return send(res, 200, { ok: true });
  }

  // --- messenger extras ---
  if (seg[0] === 'conversations' && seg[1] === 'group' && method === 'POST') {
    if (needAuth()) return;
    const ids = [...new Set((body.user_ids || []).map(Number).filter((x) => x && x !== me.id))];
    if (ids.length < 1) return err(res, 400, 'কমপক্ষে একজন সদস্য দিন');
    const r = run('INSERT INTO conversations(title,is_group) VALUES(?,1)', S(body.title, 100) || 'গ্রুপ চ্যাট');
    const cid = Number(r.lastInsertRowid);
    run('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?)', cid, me.id);
    for (const id of ids) if (one('SELECT id FROM users WHERE id=?', id)) {
      run('INSERT OR IGNORE INTO conversation_members(conversation_id,user_id) VALUES(?,?)', cid, id);
      notify(id, me.id, 'group_chat', `${me.name} আপনাকে গ্রুপ চ্যাটে যোগ করেছেন`, cid);
    }
    return send(res, 201, { conversation_id: cid });
  }
  if (seg[0] === 'conversations' && seg[1] && ['archive', 'mute'].includes(seg[2]) && method === 'POST') {
    if (needAuth()) return;
    const col = seg[2] === 'archive' ? 'archived' : 'muted';
    const cur = one(`SELECT ${col} v FROM conversation_members WHERE conversation_id=? AND user_id=?`, Number(seg[1]), me.id);
    if (!cur) return err(res, 403, 'অনুমতি নেই');
    run(`UPDATE conversation_members SET ${col}=? WHERE conversation_id=? AND user_id=?`, cur.v ? 0 : 1, Number(seg[1]), me.id);
    return send(res, 200, { ok: true, [col]: !cur.v });
  }
  if (seg[0] === 'conversations' && seg[1] && seg[2] === 'disappearing' && method === 'POST') {
    if (needAuth()) return;
    if (!one('SELECT 1 x FROM conversation_members WHERE conversation_id=? AND user_id=?', Number(seg[1]), me.id)) return err(res, 403, 'অনুমতি নেই');
    const seconds = Math.max(0, Math.min(7 * 86400, Number(body.seconds) || 0));
    run('UPDATE conversations SET disappearing_seconds=? WHERE id=?', seconds, Number(seg[1]));
    return send(res, 200, { ok: true, disappearing_seconds: seconds,
      note: seconds ? 'নতুন বার্তা নির্দিষ্ট সময় পর মুছে যাবে' : 'মুছে যাওয়ার টাইমার বন্ধ' });
  }
  if (seg[0] === 'messages' && seg[1] === 'search' && method === 'GET') {
    if (needAuth()) return;
    const term = (url.searchParams.get('q') || '').trim();
    if (!term) return send(res, 200, { messages: [] });
    const rows = q(`SELECT m.*, u.name sender_name FROM messages m JOIN users u ON u.id=m.sender_id
      JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=?
      WHERE m.body LIKE ? AND m.unsent=0 ORDER BY m.id DESC LIMIT 50`, me.id, `%${term}%`);
    return send(res, 200, { messages: rows });
  }
  if (seg[0] === 'messages' && seg[1] && seg[2] === 'react' && method === 'POST') {
    if (needAuth()) return;
    const m = one('SELECT * FROM messages WHERE id=?', Number(seg[1]));
    if (!m || !one('SELECT 1 x FROM conversation_members WHERE conversation_id=? AND user_id=?', m.conversation_id, me.id)) return err(res, 403, 'অনুমতি নেই');
    run('INSERT INTO message_reactions(message_id,user_id,type) VALUES(?,?,?) ON CONFLICT(message_id,user_id) DO UPDATE SET type=excluded.type',
      m.id, me.id, REACTIONS.includes(body.type) ? body.type : 'love');
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'messages' && seg[1] && method === 'PUT') {
    if (needAuth()) return;
    const m = one('SELECT * FROM messages WHERE id=?', Number(seg[1]));
    if (!m || m.sender_id !== me.id || m.unsent) return err(res, 403, 'শুধু নিজের বার্তা বদলাতে পারবেন');
    if (!S(body.body, 4000)) return err(res, 400, 'বার্তা লিখুন');
    run('UPDATE messages SET body=?, edited=1 WHERE id=?', S(body.body, 4000), m.id);
    return send(res, 200, { message: one('SELECT * FROM messages WHERE id=?', m.id) });
  }
  if (seg[0] === 'messages' && seg[1] && seg[2] === 'unsend' && method === 'POST') {
    if (needAuth()) return;
    const m = one('SELECT * FROM messages WHERE id=?', Number(seg[1]));
    if (!m || m.sender_id !== me.id) return err(res, 403, 'শুধু নিজের বার্তা ফেরত নেওয়া যাবে');
    run("UPDATE messages SET body='', media_url='', unsent=1 WHERE id=?", m.id);
    return send(res, 200, { ok: true, note: 'বার্তা ফেরত নেওয়া হয়েছে (unsent)' });
  }

  // --- groups extras ---
  if (seg[0] === 'groups' && seg[1] && method === 'PUT') {
    if (needAuth()) return;
    const g = one('SELECT * FROM groups_tbl WHERE id=?', Number(seg[1]));
    const role = g && one('SELECT role FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id)?.role;
    if (!g || (g.owner_id !== me.id && role !== 'admin')) return err(res, 403, 'গ্রুপ অ্যাডমিন লাগবে');
    if (body.rules !== undefined) run('UPDATE groups_tbl SET rules=? WHERE id=?', S(body.rules, 2000), g.id);
    if (body.announcement !== undefined) run('UPDATE groups_tbl SET announcement=? WHERE id=?', S(body.announcement, 1000), g.id);
    if (body.approval_required !== undefined) run('UPDATE groups_tbl SET approval_required=? WHERE id=?', body.approval_required ? 1 : 0, g.id);
    if (['public', 'private', 'hidden'].includes(body.privacy_level)) {
      run('UPDATE groups_tbl SET privacy_level=? WHERE id=?', body.privacy_level, g.id);
      run('UPDATE groups_tbl SET privacy=? WHERE id=?', body.privacy_level === 'public' ? 'public' : 'private', g.id);
    }
    if (body.cover_url !== undefined) run('UPDATE groups_tbl SET cover_url=? WHERE id=?', S(body.cover_url, 500), g.id);
    return send(res, 200, { group: one('SELECT * FROM groups_tbl WHERE id=?', g.id) });
  }
  if (seg[0] === 'groups' && seg[2] === 'requests' && method === 'GET' && !seg[3]) {
    if (needAuth()) return;
    const g = one('SELECT * FROM groups_tbl WHERE id=?', Number(seg[1]));
    const role = g && one('SELECT role FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id)?.role;
    if (!g || !['admin', 'moderator'].includes(role)) return err(res, 403, 'গ্রুপ অ্যাডমিন/মডারেটর লাগবে');
    return send(res, 200, { requests: q(`SELECT r.*, u.name user_name FROM group_join_requests r JOIN users u ON u.id=r.user_id
      WHERE r.group_id=? AND r.status='pending'`, g.id) });
  }
  if (seg[0] === 'groups' && seg[2] === 'requests' && seg[3] && method === 'POST') {
    if (needAuth()) return;
    const g = one('SELECT * FROM groups_tbl WHERE id=?', Number(seg[1]));
    const role = g && one('SELECT role FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id)?.role;
    if (!g || !['admin', 'moderator'].includes(role)) return err(res, 403, 'গ্রুপ অ্যাডমিন/মডারেটর লাগবে');
    const uid = Number(seg[3]);
    if (body.action === 'approve') {
      run("UPDATE group_join_requests SET status='approved' WHERE group_id=? AND user_id=?", g.id, uid);
      run('INSERT OR IGNORE INTO group_members(group_id,user_id) VALUES(?,?)', g.id, uid);
      notify(uid, me.id, 'group_approved', `আপনার গ্রুপে যোগদান অনুমোদিত হয়েছে: ${g.name}`, g.id);
    } else run("UPDATE group_join_requests SET status='rejected' WHERE group_id=? AND user_id=?", g.id, uid);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'groups' && seg[2] === 'invite' && method === 'POST') {
    if (needAuth()) return;
    const g = one('SELECT * FROM groups_tbl WHERE id=?', Number(seg[1]));
    if (!g || !one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id)) return err(res, 403, 'আগে গ্রুপের সদস্য হোন');
    const invitee = Number(body.user_id);
    if (!invitee || !one('SELECT id FROM users WHERE id=?', invitee)) return err(res, 400, 'ভুল ব্যবহারকারী');
    run('INSERT INTO group_invites(group_id,inviter_id,invitee_id) VALUES(?,?,?)', g.id, me.id, invitee);
    notify(invitee, me.id, 'group_invite', `${me.name} আপনাকে গ্রুপে আমন্ত্রণ জানিয়েছেন: ${g.name}`, g.id);
    return send(res, 201, { ok: true });
  }
  if (seg[0] === 'groups' && seg[2] === 'members' && seg[4] === 'role' && method === 'POST') {
    if (needAuth()) return;
    const g = one('SELECT * FROM groups_tbl WHERE id=?', Number(seg[1]));
    if (!g || g.owner_id !== me.id) return err(res, 403, 'শুধু গ্রুপ মালিক ভূমিকা দিতে পারবেন');
    if (!['admin', 'moderator', 'member'].includes(body.role)) return err(res, 400, 'ভুল ভূমিকা');
    const r = run('UPDATE group_members SET role=? WHERE group_id=? AND user_id=?', body.role, g.id, Number(seg[3]));
    if (!r.changes) return err(res, 404, 'সদস্য পাওয়া যায়নি');
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'groups' && seg[2] === 'pending' && method === 'GET') {
    if (needAuth()) return;
    const g = one('SELECT * FROM groups_tbl WHERE id=?', Number(seg[1]));
    const role = g && one('SELECT role FROM group_members WHERE group_id=? AND user_id=?', g.id, me.id)?.role;
    if (!g || !['admin', 'moderator'].includes(role)) return err(res, 403, 'গ্রুপ অ্যাডমিন/মডারেটর লাগবে');
    const rows = q("SELECT * FROM posts WHERE group_id=? AND publish_state='pending' ORDER BY id DESC", g.id);
    return send(res, 200, { posts: rows.map((p) => decoratePost(p, me.id)) });
  }

  // --- pages extras ---
  if (seg[0] === 'pages' && seg[1] && method === 'PUT') {
    if (needAuth()) return;
    const p = one('SELECT * FROM pages WHERE id=?', Number(seg[1]));
    if (!p || p.owner_id !== me.id) return err(res, 403, 'শুধু পেজ মালিক');
    if (body.username !== undefined) {
      const un = S(body.username, 40);
      if (un && one('SELECT id FROM pages WHERE username=? AND id<>?', un, p.id)) return err(res, 409, 'এই পেজ ইউজারনেম নেওয়া হয়ে গেছে');
      run('UPDATE pages SET username=? WHERE id=?', un, p.id);
    }
    for (const f of ['name', 'category', 'description', 'cover_url'])
      if (body[f] !== undefined) run(`UPDATE pages SET ${f}=? WHERE id=?`, S(body[f], 1000), p.id);
    return send(res, 200, { page: one('SELECT * FROM pages WHERE id=?', p.id) });
  }
  if (seg[0] === 'pages' && seg[2] === 'insights' && method === 'GET') {
    if (needAuth()) return;
    const p = one('SELECT * FROM pages WHERE id=?', Number(seg[1]));
    const role = p && one('SELECT role FROM page_roles WHERE page_id=? AND user_id=?', p.id, me.id)?.role;
    if (!p || (p.owner_id !== me.id && !role)) return err(res, 403, 'পেজ টিমের সদস্য লাগবে');
    return send(res, 200, {
      followers: one('SELECT COUNT(*) c FROM page_followers WHERE page_id=?', p.id).c,
      posts: one("SELECT COUNT(*) c FROM posts WHERE page_id=? AND status='active'", p.id).c,
      views: one('SELECT COALESCE(SUM(views),0) c FROM posts WHERE page_id=?', p.id).c,
      reactions: one('SELECT COUNT(*) c FROM reactions r JOIN posts po ON po.id=r.post_id WHERE po.page_id=?', p.id).c,
      comments: one('SELECT COUNT(*) c FROM comments c JOIN posts po ON po.id=c.post_id WHERE po.page_id=?', p.id).c,
    });
  }
  if (seg[0] === 'pages' && seg[2] === 'roles' && method === 'GET') {
    if (needAuth()) return;
    const p = one('SELECT * FROM pages WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পেজ পাওয়া যায়নি');
    return send(res, 200, { owner_id: p.owner_id,
      roles: q('SELECT r.*, u.name user_name FROM page_roles r JOIN users u ON u.id=r.user_id WHERE r.page_id=?', p.id) });
  }
  if (seg[0] === 'pages' && seg[2] === 'roles' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM pages WHERE id=?', Number(seg[1]));
    if (!p || p.owner_id !== me.id) return err(res, 403, 'শুধু পেজ মালিক ভূমিকা দিতে পারবেন');
    const prof = one('SELECT user_id FROM profiles WHERE username=?', S(body.username, 40));
    const uid = Number(body.user_id) || prof?.user_id;
    if (!uid) return err(res, 404, 'এই ইউজারনেমে কেউ নেই');
    if (!['admin', 'editor', 'moderator'].includes(body.role)) return err(res, 400, 'ভুল ভূমিকা');
    run('INSERT INTO page_roles(page_id,user_id,role) VALUES(?,?,?) ON CONFLICT(page_id,user_id) DO UPDATE SET role=excluded.role', p.id, uid, body.role);
    notify(uid, me.id, 'page_role', `আপনাকে পেজে ${body.role} করা হয়েছে: ${p.name}`, p.id);
    return send(res, 201, { ok: true });
  }

  // --- marketplace extras ---
  if (seg[0] === 'products' && seg[1] === 'favorites' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { products: q(`SELECT p.*, u.name seller_name FROM product_favorites f
      JOIN products p ON p.id=f.product_id JOIN users u ON u.id=p.seller_id WHERE f.user_id=?`, me.id) });
  }
  if (seg[0] === 'products' && seg[2] === 'favorite' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM products WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পণ্য পাওয়া যায়নি');
    if (one('SELECT 1 x FROM product_favorites WHERE user_id=? AND product_id=?', me.id, p.id)) {
      run('DELETE FROM product_favorites WHERE user_id=? AND product_id=?', me.id, p.id);
      return send(res, 200, { favorite: false });
    }
    run('INSERT INTO product_favorites(user_id,product_id) VALUES(?,?)', me.id, p.id);
    return send(res, 200, { favorite: true });
  }
  if (seg[0] === 'products' && seg[2] === 'reviews' && method === 'GET') {
    const p = one('SELECT * FROM products WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পণ্য পাওয়া যায়নি');
    const reviews = q('SELECT r.*, u.name user_name FROM product_reviews r JOIN users u ON u.id=r.user_id WHERE r.product_id=? ORDER BY r.id DESC', p.id);
    const rating = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;
    return send(res, 200, { reviews, rating: Math.round(rating * 10) / 10, review_count: reviews.length });
  }
  if (seg[0] === 'products' && seg[2] === 'reviews' && method === 'POST') {
    if (needAuth()) return;
    const p = one('SELECT * FROM products WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পণ্য পাওয়া যায়নি');
    if (p.seller_id === me.id) return err(res, 400, 'নিজের পণ্যে রিভিউ দেওয়া যাবে না');
    const rating = Math.max(1, Math.min(5, Number(body.rating) || 0));
    run(`INSERT INTO product_reviews(product_id,user_id,rating,body) VALUES(?,?,?,?)
      ON CONFLICT(product_id,user_id) DO UPDATE SET rating=excluded.rating, body=excluded.body`, p.id, me.id, rating, S(body.body, 1000));
    notify(p.seller_id, me.id, 'review', `${me.name} আপনার পণ্যে ${rating}★ রিভিউ দিয়েছেন`, p.id);
    return send(res, 201, { ok: true, rating });
  }
  if (seg[0] === 'cart' && method === 'GET') {
    if (needAuth()) return;
    const items = q(`SELECT c.qty, p.* FROM cart_items c JOIN products p ON p.id=c.product_id WHERE c.user_id=?`, me.id);
    return send(res, 200, { items, total: items.reduce((a, i) => a + i.price * i.qty, 0) });
  }
  if (seg[0] === 'cart' && method === 'POST' && !seg[1]) {
    if (needAuth()) return;
    const p = one("SELECT * FROM products WHERE id=? AND status='active'", Number(body.product_id));
    if (!p) return err(res, 404, 'পণ্য পাওয়া যায়নি');
    if ((p.quantity ?? 1) <= 0) return err(res, 400, 'পণ্যটি শেষ হয়ে গেছে (sold out)');
    run('INSERT INTO cart_items(user_id,product_id,qty) VALUES(?,?,1) ON CONFLICT(user_id,product_id) DO UPDATE SET qty=qty+1', me.id, p.id);
    return send(res, 201, { ok: true });
  }
  if (seg[0] === 'cart' && seg[1] === 'checkout' && method === 'POST') {
    if (needAuth()) return;
    const items = q('SELECT c.qty, p.* FROM cart_items c JOIN products p ON p.id=c.product_id WHERE c.user_id=?', me.id);
    if (!items.length) return err(res, 400, 'ঝুড়ি (cart) খালি');
    for (const i of items)
      if ((i.quantity ?? 1) < i.qty) return err(res, 400, `"${i.title}" পর্যাপ্ত মজুত নেই (sold out / stock কম)`);
    const orders = [];
    for (const i of items) {
      run('UPDATE products SET quantity=quantity-? WHERE id=?', i.qty, i.id);
      const r = run('INSERT INTO orders(product_id,buyer_id,note) VALUES(?,?,?)', i.id, me.id, `কার্ট অর্ডার × ${i.qty}`);
      orders.push(one('SELECT * FROM orders WHERE id=?', Number(r.lastInsertRowid)));
      notify(i.seller_id, me.id, 'order', `${me.name} কার্ট থেকে অর্ডার করেছেন: ${i.title}`, i.id);
    }
    run('DELETE FROM cart_items WHERE user_id=?', me.id);
    return send(res, 201, { orders, total: items.reduce((a, i) => a + i.price * i.qty, 0),
      payment_status: 'config_required',
      note: 'অর্ডার রেকর্ড হয়েছে — কোনো টাকা কাটা হয়নি (পেমেন্ট মাধ্যম যুক্ত নেই, config required)। বিক্রেতার সাথে কথা বলে টাকা দিন।' });
  }
  if (seg[0] === 'market' && seg[1] === 'seller' && method === 'GET') {
    if (needAuth()) return;
    const listings = q('SELECT * FROM products WHERE seller_id=? ORDER BY id DESC', me.id);
    const orders = q(`SELECT o.*, p.title product_title, u.name buyer_name FROM orders o
      JOIN products p ON p.id=o.product_id JOIN users u ON u.id=o.buyer_id WHERE p.seller_id=? ORDER BY o.id DESC`, me.id);
    const reviews = q(`SELECT r.*, p.title product_title FROM product_reviews r JOIN products p ON p.id=r.product_id WHERE p.seller_id=?`, me.id);
    return send(res, 200, { listings, orders, reviews,
      rating: reviews.length ? Math.round(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length * 10) / 10 : 0 });
  }

  // --- events extras ---
  if (seg[0] === 'events' && seg[2] === 'invite' && method === 'POST') {
    if (needAuth()) return;
    const e = one('SELECT * FROM events WHERE id=?', Number(seg[1]));
    if (!e) return err(res, 404, 'ইভেন্ট পাওয়া যায়নি');
    const invitee = Number(body.user_id);
    if (!invitee || !one('SELECT id FROM users WHERE id=?', invitee)) return err(res, 400, 'ভুল ব্যবহারকারী');
    run('INSERT OR IGNORE INTO event_invites(event_id,inviter_id,invitee_id) VALUES(?,?,?)', e.id, me.id, invitee);
    notify(invitee, me.id, 'event_invite', `${me.name} আপনাকে ইভেন্টে আমন্ত্রণ জানিয়েছেন: ${e.title}`, e.id);
    return send(res, 201, { ok: true });
  }
  if (seg[0] === 'events' && seg[2] === 'remind' && method === 'POST') {
    if (needAuth()) return;
    const e = one('SELECT * FROM events WHERE id=?', Number(seg[1]));
    if (!e) return err(res, 404, 'ইভেন্ট পাওয়া যায়নি');
    run('INSERT OR IGNORE INTO event_reminders(event_id,user_id) VALUES(?,?)', e.id, me.id);
    run('INSERT INTO notifications(user_id,actor_id,type,text,ref_id) VALUES(?,?,?,?,?)',
      me.id, me.id, 'event_reminder', `মনে রাখুন: ${e.title} — ${e.starts_at}`, e.id);
    return send(res, 201, { ok: true, note: 'রিমাইন্ডার নোটিফিকেশনে যোগ হয়েছে' });
  }
  if (seg[0] === 'events' && seg[2] === 'comments' && method === 'GET') {
    const e = one('SELECT * FROM events WHERE id=?', Number(seg[1]));
    if (!e) return err(res, 404, 'ইভেন্ট পাওয়া যায়নি');
    return send(res, 200, { comments: q('SELECT c.*, u.name user_name FROM event_comments c JOIN users u ON u.id=c.user_id WHERE c.event_id=? ORDER BY c.id', e.id) });
  }
  if (seg[0] === 'events' && seg[2] === 'comments' && method === 'POST') {
    if (needAuth()) return;
    const e = one('SELECT * FROM events WHERE id=?', Number(seg[1]));
    if (!e || !S(body.body, 1000)) return err(res, 400, 'মন্তব্য লিখুন');
    const r = run('INSERT INTO event_comments(event_id,user_id,body) VALUES(?,?,?)', e.id, me.id, S(body.body, 1000));
    notify(e.owner_id, me.id, 'event_comment', `${me.name} ইভেন্টে মন্তব্য করেছেন`, e.id);
    return send(res, 201, { comment: one('SELECT * FROM event_comments WHERE id=?', Number(r.lastInsertRowid)) });
  }

  // --- gaming leaderboard / creator analytics / ads feed ---
  if (seg[0] === 'games' && seg[1] === 'leaderboard' && method === 'GET') {
    const byGame = {};
    for (const g of q('SELECT DISTINCT game FROM game_scores')) {
      byGame[g.game] = q(`SELECT g.score, u.name user_name FROM game_scores g JOIN users u ON u.id=g.user_id
        WHERE g.game=? ORDER BY g.score DESC LIMIT 10`, g.game);
    }
    return send(res, 200, { by_game: byGame,
      my_stats: me ? q('SELECT game, MAX(score) best, COUNT(*) plays FROM game_scores WHERE user_id=? GROUP BY game', me.id) : [] });
  }
  if (seg[0] === 'creator' && seg[1] === 'analytics' && method === 'GET') {
    if (needAuth()) return;
    publishDue();
    return send(res, 200, {
      followers_by_day: q("SELECT date(created_at) day, COUNT(*) count FROM followers WHERE following_id=? GROUP BY day ORDER BY day", me.id),
      top_posts: q(`SELECT p.id, COALESCE(NULLIF(p.headline,''),NULLIF(p.title,''),substr(p.body,1,60)) title, p.views,
        (SELECT COUNT(*) FROM reactions r WHERE r.post_id=p.id) reactions,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) comments
        FROM posts p WHERE p.author_id=? AND p.status='active' ORDER BY p.views DESC, reactions DESC LIMIT 10`, me.id),
      scheduled: q("SELECT * FROM posts WHERE author_id=? AND publish_state='scheduled' ORDER BY scheduled_at", me.id).map((p) => decoratePost(p, me.id)),
      drafts: q("SELECT * FROM posts WHERE author_id=? AND publish_state='draft' ORDER BY id DESC", me.id).map((p) => decoratePost(p, me.id)),
      calendar: q("SELECT id, type, COALESCE(NULLIF(headline,''),NULLIF(title,''),substr(body,1,60)) title, publish_state, scheduled_at, created_at FROM posts WHERE author_id=? ORDER BY COALESCE(NULLIF(scheduled_at,''),created_at) DESC LIMIT 50", me.id),
    });
  }
  if (seg[0] === 'ads' && seg[1] === 'feed' && method === 'GET') {
    // Only approved ads in ACTIVE campaigns, matched to the viewer. Paid
    // activation is blocked without payment config (staff house ads run at
    // ৳0 spend), so normally this is honestly empty. When targeting is set
    // and the viewer does not match (or has not given that profile info),
    // the ad is excluded. Impressions counted only when truly shown.
    const placement = url.searchParams.get('placement') || '';
    let rows = q(`SELECT a.* FROM ads a JOIN campaigns c ON c.id=a.campaign_id
      WHERE c.status='active' AND a.approved=1 ORDER BY a.id DESC LIMIT 50`);
    if (placement) rows = rows.filter((a) => (a.placement || 'feed') === placement);
    const prof = me ? (one('SELECT * FROM profiles WHERE user_id=?', me.id) || {}) : {};
    const viewerAge = ageFromDob(prof.dob);
    const viewerLoc = ((prof.location || '') + ' ' + (prof.city || '')).toLowerCase();
    let engagedTags = new Set();
    if (me) {
      const engaged = q(`SELECT hashtags, body FROM posts WHERE author_id=?
        OR id IN (SELECT post_id FROM reactions WHERE user_id=?)
        OR id IN (SELECT post_id FROM comments WHERE author_id=?)`, me.id, me.id, me.id);
      for (const p of engaged)
        for (const m of ((p.hashtags || '') + ' ' + (p.body || '')).matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu))
          engagedTags.add(m[1].toLowerCase());
    }
    rows = rows.filter((a) => {
      if (a.target_location && !viewerLoc.includes(a.target_location.toLowerCase())) return false;
      if (a.target_gender && (prof.gender || '').toLowerCase() !== a.target_gender.toLowerCase()) return false;
      if (a.target_age_min !== null && a.target_age_min !== undefined && (viewerAge === null || viewerAge < a.target_age_min)) return false;
      if (a.target_age_max !== null && a.target_age_max !== undefined && (viewerAge === null || viewerAge > a.target_age_max)) return false;
      if (a.target_interests) {
        const wanted = a.target_interests.split(',').map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean);
        const hay = [...engagedTags].join(' ');
        if (wanted.length && !wanted.some((w) => engagedTags.has(w) || hay.includes(w))) return false;
      }
      return true;
    }).slice(0, 3);
    for (const a of rows) run('UPDATE ads SET impressions=impressions+1 WHERE id=?', a.id);
    return send(res, 200, { ads: rows.map((a) => ({ ...a, impressions: a.impressions + 1,
      carousel_urls_list: parseJson(a.carousel_urls, []) })) });
  }
  if (seg[0] === 'ads' && seg[1] && seg[2] === 'click' && method === 'POST') {
    const a = one('SELECT * FROM ads WHERE id=?', Number(seg[1]));
    if (!a) return err(res, 404, 'বিজ্ঞাপন পাওয়া যায়নি');
    run('UPDATE ads SET clicks=clicks+1 WHERE id=?', a.id);
    return send(res, 200, { ok: true, link_url: a.link_url });
  }
  if (seg[0] === 'ads' && seg[1] && seg[2] === 'approve' && method === 'POST') {
    if (needAuth()) return;
    if (!isStaff(me)) return err(res, 403, 'শুধু অ্যাডমিন/মডারেটর বিজ্ঞাপন অনুমোদন করতে পারবেন');
    run('UPDATE ads SET approved=1 WHERE id=?', Number(seg[1]));
    audit(me.id, 'approve_ad', String(seg[1]));
    return send(res, 200, { ok: true });
  }

  // --- business inbox / team ---
  if (seg[0] === 'business' && seg[1] === 'inbox' && method === 'GET') {
    if (needAuth()) return;
    const pageItems = q(`SELECT 'page' kind, p.name title, p.id ref_id,
      (SELECT COUNT(*) FROM page_followers f WHERE f.page_id=p.id) meta FROM pages p WHERE p.owner_id=?`, me.id);
    const groupItems = q(`SELECT 'group' kind, g.name title, g.id ref_id,
      (SELECT COUNT(*) FROM group_members m WHERE m.group_id=g.id) meta FROM groups_tbl g WHERE g.owner_id=?`, me.id);
    const orderItems = q(`SELECT 'order' kind, p.title, o.id ref_id, o.status meta FROM orders o
      JOIN products p ON p.id=o.product_id WHERE p.seller_id=? AND o.status='enquiry'`, me.id);
    const ticketItems = q("SELECT 'ticket' kind, subject title, id ref_id, status meta FROM support_tickets WHERE user_id=? AND status<>'closed'", me.id);
    return send(res, 200, { items: [...orderItems, ...ticketItems, ...pageItems, ...groupItems] });
  }
  if (seg[0] === 'business' && seg[1] === 'team' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { team: q(`SELECT b.*, u.name user_name FROM business_members b
      JOIN users u ON u.id=b.user_id WHERE b.owner_id=?`, me.id) });
  }
  if (seg[0] === 'business' && seg[1] === 'team' && method === 'POST') {
    if (needAuth()) return;
    const prof = one('SELECT user_id FROM profiles WHERE username=?', S(body.username, 40));
    const uid = Number(body.user_id) || prof?.user_id;
    if (!uid) return err(res, 404, 'এই ইউজারনেমে কেউ নেই');
    if (!['admin', 'editor', 'support', 'member'].includes(body.role)) return err(res, 400, 'ভুল ভূমিকা');
    run(`INSERT INTO business_members(business_id,owner_id,user_id,role) VALUES(?,?,?,?)
      ON CONFLICT(owner_id,user_id) DO UPDATE SET role=excluded.role`,
      body.business_id ? Number(body.business_id) : null, me.id, uid, body.role);
    notify(uid, me.id, 'business_team', `${me.name} আপনাকে ব্যবসার টিমে ${body.role} করেছেন`, null);
    return send(res, 201, { ok: true });
  }

  // --- search history / trending / hashtag ---
  if (seg[0] === 'search' && seg[1] === 'history' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { history: q('SELECT * FROM search_history WHERE user_id=? ORDER BY id DESC LIMIT 20', me.id) });
  }
  if (seg[0] === 'search' && seg[1] === 'history' && seg[2] === 'clear' && method === 'POST') {
    if (needAuth()) return;
    run('DELETE FROM search_history WHERE user_id=?', me.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'search' && seg[1] === 'trending' && method === 'GET') {
    publishDue();
    const counts = {};
    for (const p of q("SELECT hashtags, body FROM posts WHERE status='active' AND publish_state='published'")) {
      for (const m of (p.hashtags + ' ' + p.body).matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu)) counts[m[1]] = (counts[m[1]] || 0) + 1;
    }
    return send(res, 200, { hashtags: Object.entries(counts).map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count).slice(0, 20) });
  }
  if (seg[0] === 'search' && seg[1] === 'suggest' && method === 'GET') {
    const term = (url.searchParams.get('q') || '').trim();
    if (!term) return send(res, 200, { suggestions: [] });
    const like = `%${term}%`;
    return send(res, 200, { suggestions: [
      ...q("SELECT name label, 'user' kind, id ref_id FROM users WHERE status='active' AND name LIKE ? LIMIT 5", like),
      ...q('SELECT name label, \'group\' kind, id ref_id FROM groups_tbl WHERE name LIKE ? LIMIT 5', like),
      ...q('SELECT name label, \'page\' kind, id ref_id FROM pages WHERE name LIKE ? LIMIT 5', like),
      ...q("SELECT title label, 'product' kind, id ref_id FROM products WHERE status='active' AND title LIKE ? LIMIT 5", like),
    ] });
  }

  // --- saved collections / on-this-day ---
  if (seg[0] === 'saved' && seg[1] === 'collections' && method === 'GET') {
    if (needAuth()) return;
    const cols = q('SELECT * FROM saved_collections WHERE user_id=? ORDER BY id DESC', me.id);
    for (const c of cols) c.posts = q('SELECT p.* FROM collection_items i JOIN posts p ON p.id=i.post_id WHERE i.collection_id=?', c.id)
      .map((p) => decoratePost(p, me.id));
    return send(res, 200, { collections: cols });
  }
  if (seg[0] === 'saved' && seg[1] === 'collections' && method === 'POST' && !seg[2]) {
    if (needAuth()) return;
    if (S(body.name, 80).length < 1) return err(res, 400, 'কালেকশনের নাম দিন');
    const r = run('INSERT INTO saved_collections(user_id,name) VALUES(?,?)', me.id, S(body.name, 80));
    return send(res, 201, { collection: one('SELECT * FROM saved_collections WHERE id=?', Number(r.lastInsertRowid)) });
  }
  if (seg[0] === 'saved' && seg[1] === 'collections' && seg[3] === 'items' && method === 'POST') {
    if (needAuth()) return;
    const c = one('SELECT * FROM saved_collections WHERE id=? AND user_id=?', Number(seg[2]), me.id);
    if (!c) return err(res, 404, 'কালেকশন পাওয়া যায়নি');
    run('INSERT OR IGNORE INTO collection_items(collection_id,post_id) VALUES(?,?)', c.id, Number(body.post_id));
    run('INSERT OR IGNORE INTO saved_posts(user_id,post_id) VALUES(?,?)', me.id, Number(body.post_id));
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'memories' && seg[1] === 'on-this-day' && method === 'GET') {
    if (needAuth()) return;
    const rows = q(`SELECT * FROM posts WHERE author_id=? AND status='active' AND publish_state='published'
      AND strftime('%m-%d',created_at)=strftime('%m-%d','now') AND date(created_at)<date('now') ORDER BY created_at DESC`, me.id);
    const older = q(`SELECT * FROM posts WHERE author_id=? AND status='active' AND publish_state='published'
      AND created_at < datetime('now','-7 day') ORDER BY created_at DESC LIMIT 20`, me.id);
    return send(res, 200, { on_this_day: rows.map((p) => decoratePost(p, me.id)),
      posts: (rows.length ? rows : older).map((p) => decoratePost(p, me.id)) });
  }

  // --- reports appeal / support extras / AI extras ---
  if (seg[0] === 'reports' && seg[1] && seg[2] === 'appeal' && method === 'POST') {
    if (needAuth()) return;
    const rep = one('SELECT * FROM reports WHERE id=?', Number(seg[1]));
    if (!rep) return err(res, 404, 'রিপোর্ট পাওয়া যায়নি');
    if (!S(body.text, 1000)) return err(res, 400, 'আপিলের কারণ লিখুন');
    run("UPDATE reports SET appeal_status='pending', appeal_text=? WHERE id=?", S(body.text, 1000), rep.id);
    return send(res, 201, { ok: true, note: 'আপিল জমা হয়েছে — অ্যাডমিন সিদ্ধান্ত দেবেন' });
  }
  if (seg[0] === 'support' && seg[1] === 'help' && method === 'GET') {
    const term = (url.searchParams.get('q') || '').trim().toLowerCase();
    const articles = HELP_ARTICLES.filter((a) => !term || (a.title + a.body).toLowerCase().includes(term));
    return send(res, 200, { articles });
  }
  if (seg[0] === 'support' && seg[1] === 'my-reports' && method === 'GET') {
    if (needAuth()) return;
    return send(res, 200, { reports: q('SELECT * FROM reports WHERE reporter_id=? ORDER BY id DESC', me.id) });
  }
  if (seg[0] === 'support' && seg[1] && seg[2] === 'assign' && method === 'POST') {
    if (needAuth()) return;
    if (!isStaff(me)) return err(res, 403, 'শুধু সাপোর্ট টিম');
    run('UPDATE support_tickets SET assignee_id=? WHERE id=?', Number(body.assignee_id) || me.id, Number(seg[1]));
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'support' && seg[1] && seg[2] === 'status' && method === 'PATCH') {
    if (needAuth()) return;
    const t = one('SELECT * FROM support_tickets WHERE id=?', Number(seg[1]));
    if (!t || (t.user_id !== me.id && !isStaff(me))) return err(res, 403, 'অনুমতি নেই');
    if (!['open', 'answered', 'closed'].includes(body.status)) return err(res, 400, 'ভুল অবস্থা');
    run('UPDATE support_tickets SET status=? WHERE id=?', body.status, t.id);
    return send(res, 200, { ok: true });
  }
  if (seg[0] === 'ai' && seg[1] === 'translate' && method === 'POST') {
    if (needAuth()) return;
    const text = S(body.text, 2000);
    if (!text) return err(res, 400, 'লেখা দিন');
    if (process.env.GEMINI_API_KEY) {
      try {
        const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: `Translate to ${S(body.to, 30) || 'English'}, reply with translation only:\n${text}` }] }] }),
        });
        const data = await resp.json();
        const out = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
        if (out) return send(res, 200, { translated: out, source: 'gemini' });
      } catch {}
    }
    return send(res, 200, { translated: '', source: 'config_required',
      note: 'অনুবাদ সেবা যুক্ত নেই (Gemini চাবি config required) — ভুয়া অনুবাদ দেখানো হয় না।' });
  }
  if (seg[0] === 'ai' && seg[1] === 'caption' && method === 'POST') {
    if (needAuth()) return;
    const text = S(body.text, 1000);
    const tags = [...text.matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu)].map((m) => '#' + m[1]);
    const base = text.replace(/#\S+/g, '').trim().slice(0, 120);
    return send(res, 200, { caption: (base || 'জাগো সীমান্ত') + ' — সত্যের সন্ধানে, মানুষের পাশে। ' +
      [...new Set([...tags, '#জাগোসীমান্ত', '#JagoSimanta'])].join(' '),
      note: 'স্থানীয় টেমপ্লেট থেকে সাজানো ক্যাপশন — নিজে বদলে নিতে পারেন।' });
  }

  // --- admin ---
  if (seg[0] === 'admin') {
    if (needAuth()) return;
    if (!isStaff(me)) return err(res, 403, 'শুধু অ্যাডমিন/মডারেটর');
    if (seg[1] === 'social' && !seg[2] && method === 'GET')
      return send(res, 200, socialWorker.status());
    if (seg[1] === 'social' && seg[2] === 'process' && method === 'POST') {
      const platform = S(body.platform, 30);
      const r = platform ? [await socialWorker.processPlatform(platform, { force: true })]
        : await socialWorker.processAll({ force: true });
      audit(me.id, 'social_process', JSON.stringify(r.map((x) => [x.platform, x.posted, x.failed])));
      return send(res, 200, { results: r, ...socialWorker.status() });
    }
    if (seg[1] === 'social' && seg[2] === 'retry' && seg[3] && method === 'POST') {
      const platform = S(body.platform, 30);
      const r = socialWorker.retry(Number(seg[3]), platform);
      if (!r.ok) return err(res, 400, r.note);
      if (!r.external_id) await socialWorker.processPlatform(platform, { force: true });
      audit(me.id, 'social_retry', seg[3] + ':' + platform);
      return send(res, 200, { ...r, ...socialWorker.status() });
    }
    if (seg[1] === 'social' && seg[2] === 'approve' && seg[3] && method === 'POST') {
      const r = await socialWorker.decide(Number(seg[3]), true, me.id);
      if (!r.ok) return err(res, 400, r.note);
      audit(me.id, 'social_approve', seg[3]);
      return send(res, 200, { ...r, note: 'অনুমতি দেওয়া হয়েছে — বাইরে পাঠানো হচ্ছে', ...socialWorker.status() });
    }
    if (seg[1] === 'social' && seg[2] === 'reject' && seg[3] && method === 'POST') {
      const r = await socialWorker.decide(Number(seg[3]), false, me.id);
      if (!r.ok) return err(res, 400, r.note);
      audit(me.id, 'social_reject', seg[3]);
      return send(res, 200, { ...r, note: 'বাইরে ছড়ানো বাতিল করা হয়েছে (পোস্ট এখানে থাকবে)', ...socialWorker.status() });
    }
    if (seg[1] === 'facebook' && !seg[2] && method === 'GET')
      return send(res, 200, fbWorker.status());
    if (seg[1] === 'facebook' && seg[2] === 'process' && method === 'POST') {
      const r = await fbWorker.processOutbox({ force: true });
      audit(me.id, 'fb_process_outbox', JSON.stringify(r));
      return send(res, 200, { ...r, ...fbWorker.status() });
    }
    if (seg[1] === 'facebook' && seg[2] === 'retry' && seg[3] && method === 'POST') {
      const post = one('SELECT * FROM posts WHERE id=?', Number(seg[3]));
      if (!post || !post.fb_crosspost) return err(res, 404, 'ফেসবুক পাঠানোর আইটেম পাওয়া যায়নি');
      if (post.fb_post_id) return send(res, 200, { ok: true, note: 'ইতিমধ্যে ফেসবুকে গেছে — আবার পাঠানো হয়নি', fb_post_id: post.fb_post_id });
      run("UPDATE posts SET fb_status='pending', fb_attempts=0 WHERE id=?", post.id);
      const r = await fbWorker.processOutbox({ force: true });
      audit(me.id, 'fb_retry', String(post.id));
      return send(res, 200, { ...r, ...fbWorker.status() });
    }
    if (seg[1] === 'facebook' && seg[2] === 'import' && method === 'POST') {
      try {
        const r = await fbWorker.importPage(me.id);
        audit(me.id, 'fb_import_page', JSON.stringify(r));
        return send(res, 200, { ...r, ...fbWorker.status() });
      } catch (e) { return err(res, 502, 'ফেসবুক পেজ থেকে আনা যায়নি: ' + String(e.message || e).slice(0, 300)); }
    }
    if (seg[1] === 'stats' && method === 'GET') {
      const c = (t, w = '') => one(`SELECT COUNT(*) c FROM ${t} ${w}`).c;
      return send(res, 200, { stats: {
        users: c('users'), posts: c('posts', "WHERE status='active'"), comments: c('comments'),
        groups: c('groups_tbl'), pages: c('pages'), products: c('products'),
        open_reports: c('reports', "WHERE status='open'"), open_tickets: c('support_tickets', "WHERE status='open'"),
        messages: c('messages'), orders: c('orders'),
        dau: one("SELECT COUNT(*) c FROM users WHERE last_active_at>=datetime('now','-1 day')").c,
        mau: one("SELECT COUNT(*) c FROM users WHERE last_active_at>=datetime('now','-30 day')").c,
        new_today: one("SELECT COUNT(*) c FROM users WHERE date(created_at)=date('now')").c,
        new_registrations: q("SELECT date(created_at) day, COUNT(*) count FROM users GROUP BY day ORDER BY day DESC LIMIT 14"),
        pending_verifications: c('verification_requests', "WHERE status='pending'"),
        appeals: c('reports', "WHERE appeal_status='pending'"),
        videos: c('posts', "WHERE type='video' AND status='active'"),
        reels: c('posts', "WHERE type='reel' AND status='active'"),
        platform_revenue: one("SELECT COALESCE(SUM(amount),0) c FROM transactions WHERE status='succeeded'").c,
        creator_payouts_paid: one("SELECT COALESCE(SUM(amount),0) c FROM payouts WHERE status='paid'").c,
      } });
    }
    if (seg[1] === 'users' && method === 'GET')
      return send(res, 200, { users: q('SELECT * FROM users ORDER BY id DESC LIMIT 200').map(publicUser) });
    if (seg[1] === 'users' && seg[3] === 'role' && method === 'PATCH') {
      if (!hasAdminRole(me, ['super'])) return err(res, 403, 'শুধু সুপার অ্যাডমিন ভূমিকা বদলাতে পারবেন');
      if (!['user', 'moderator', 'admin'].includes(body.role)) return err(res, 400, 'ভুল ভূমিকা');
      run('UPDATE users SET role=? WHERE id=?', body.role, Number(seg[2]));
      audit(me.id, 'set_role', `${seg[2]} -> ${body.role}`);
      return send(res, 200, { ok: true });
    }
    if (seg[1] === 'users' && seg[3] === 'status' && method === 'PATCH') {
      if (!['active', 'suspended'].includes(body.status)) return err(res, 400, 'ভুল অবস্থা');
      run('UPDATE users SET status=? WHERE id=?', body.status, Number(seg[2]));
      audit(me.id, 'set_user_status', `${seg[2]} -> ${body.status}`);
      return send(res, 200, { ok: true });
    }
    if (seg[1] === 'creator' && method === 'GET')
      return send(res, 200, { accounts: q('SELECT c.*, u.name user_name FROM creator_accounts c JOIN users u ON u.id=c.user_id'),
        payouts: q('SELECT p.*, u.name user_name FROM payouts p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC') });
    if (seg[1] === 'creator' && seg[3] === 'status' && method === 'PATCH') {
      if (!hasAdminRole(me, ['super', 'monetization', 'finance'])) return err(res, 403, 'মনিটাইজেশন/ফাইন্যান্স অ্যাডমিন লাগবে');
      if (!['approved', 'rejected'].includes(body.status)) return err(res, 400, 'ভুল অবস্থা');
      run('UPDATE creator_accounts SET status=? WHERE user_id=?', body.status, Number(seg[2]));
      audit(me.id, 'creator_' + body.status, String(seg[2]));
      return send(res, 200, { ok: true });
    }
    if (seg[1] === 'earnings' && method === 'POST') {
      if (!hasAdminRole(me, ['super', 'finance', 'monetization'])) return err(res, 403, 'ফাইন্যান্স/মনিটাইজেশন অ্যাডমিন লাগবে');
      // Admin records a VERIFIED earning (e.g. from a real ad/payment statement). Never invented by the app.
      const amount = Number(body.amount);
      if (!Number(body.user_id) || !Number.isFinite(amount) || amount <= 0 || !S(body.reference, 200))
        return err(res, 400, 'ব্যবহারকারী, পরিমাণ ও প্রমাণ/রেফারেন্স দিন');
      const r = run('INSERT INTO earnings(user_id,source,amount,verified,reference) VALUES(?,?,?,?,?)',
        Number(body.user_id), S(body.source, 80) || 'manual-verified', amount, 1, S(body.reference, 200));
      audit(me.id, 'record_verified_earning', `${body.user_id} ${amount} ${body.reference}`);
      return send(res, 201, { earning: one('SELECT * FROM earnings WHERE id=?', Number(r.lastInsertRowid)) });
    }
    if (seg[1] === 'payouts' && seg[3] === 'status' && method === 'PATCH') {
      if (!hasAdminRole(me, ['super', 'finance'])) return err(res, 403, 'ফাইন্যান্স অ্যাডমিন লাগবে');
      if (!['approved', 'paid', 'rejected'].includes(body.status)) return err(res, 400, 'ভুল অবস্থা');
      run('UPDATE payouts SET status=? WHERE id=?', body.status, Number(seg[2]));
      audit(me.id, 'payout_' + body.status, String(seg[2]));
      return send(res, 200, { ok: true, note: body.status === 'paid' ? 'রেকর্ডে paid লেখা হলো — আসল টাকা ব্যাংক/মোবাইল ব্যাংকিংয়ে নিজে পাঠাতে হবে।' : '' });
    }
    if (seg[1] === 'users' && seg[3] === 'admin-role' && method === 'PATCH') {
      if (!hasAdminRole(me, ['super'])) return err(res, 403, 'শুধু সুপার অ্যাডমিন');
      const roles = ['super', 'platform', 'finance', 'monetization', 'ads', 'moderator', 'support', 'technical', 'none', ''];
      if (!roles.includes(body.admin_role)) return err(res, 400, 'ভুল অ্যাডমিন ভূমিকা');
      const val = body.admin_role === 'none' ? '' : body.admin_role;
      run('UPDATE users SET admin_role=? WHERE id=?', val, Number(seg[2]));
      audit(me.id, 'set_admin_role', `${seg[2]} -> ${val || 'none'}`);
      return send(res, 200, { ok: true, admin_role: val });
    }
    if (seg[1] === 'users' && seg[3] === 'strike' && method === 'POST') {
      if (!hasAdminRole(me, ['super', 'platform', 'moderator'])) return err(res, 403, 'মডারেটর/প্ল্যাটফর্ম অ্যাডমিন লাগবে');
      const target = one('SELECT * FROM users WHERE id=?', Number(seg[2]));
      if (!target) return err(res, 404, 'ব্যবহারকারী পাওয়া যায়নি');
      run('UPDATE users SET strikes=strikes+1 WHERE id=?', target.id);
      run('INSERT INTO strikes_log(user_id,admin_id,reason) VALUES(?,?,?)', target.id, me.id, S(body.reason, 500));
      notify(target.id, me.id, 'strike', 'আপনার অ্যাকাউন্টে একটি সতর্কতা (strike) যোগ হয়েছে: ' + S(body.reason, 200), null);
      audit(me.id, 'strike', `${target.id} ${body.reason || ''}`);
      return send(res, 200, { ok: true, strikes: target.strikes + 1 });
    }
    if (seg[1] === 'verifications' && method === 'GET')
      return send(res, 200, { verifications: q(`SELECT v.*, u.name user_name, u.email FROM verification_requests v
        JOIN users u ON u.id=v.user_id ORDER BY v.status='pending' DESC, v.id DESC`) });
    if (seg[1] === 'verifications' && seg[2] && method === 'POST') {
      if (!hasAdminRole(me, ['super', 'platform'])) return err(res, 403, 'প্ল্যাটফর্ম অ্যাডমিন লাগবে');
      const v = one('SELECT * FROM verification_requests WHERE id=?', Number(seg[2]));
      if (!v) return err(res, 404, 'অনুরোধ পাওয়া যায়নি');
      const approve = body.action === 'approve';
      run('UPDATE verification_requests SET status=? WHERE id=?', approve ? 'approved' : 'rejected', v.id);
      if (approve) run('UPDATE users SET verified=1 WHERE id=?', v.user_id);
      notify(v.user_id, me.id, 'verification', approve ? 'আপনার অ্যাকাউন্ট যাচাই হয়েছে ✅' : 'যাচাই অনুরোধ বাতিল হয়েছে', null);
      audit(me.id, 'verification_' + (approve ? 'approved' : 'rejected'), String(v.id));
      return send(res, 200, { ok: true });
    }
    if (seg[1] === 'appeals' && method === 'GET')
      return send(res, 200, { appeals: q(`SELECT r.*, u.name reporter_name FROM reports r
        JOIN users u ON u.id=r.reporter_id WHERE r.appeal_status<>'' ORDER BY r.appeal_status='pending' DESC, r.id DESC`) });
    if (seg[1] === 'appeals' && seg[2] && method === 'POST') {
      if (!hasAdminRole(me, ['super', 'platform', 'moderator'])) return err(res, 403, 'মডারেটর/প্ল্যাটফর্ম অ্যাডমিন লাগবে');
      const repRow = one('SELECT * FROM reports WHERE id=?', Number(seg[2]));
      if (!repRow) return err(res, 404, 'রিপোর্ট পাওয়া যায়নি');
      const overturn = body.action === 'overturn';
      run('UPDATE reports SET appeal_status=? WHERE id=?', overturn ? 'overturned' : 'upheld', repRow.id);
      if (overturn) {
        if (repRow.target_type === 'post') run("UPDATE posts SET status='active' WHERE id=?", repRow.target_id);
        if (repRow.target_type === 'comment') run("UPDATE comments SET status='active' WHERE id=?", repRow.target_id);
        if (repRow.target_type === 'product') run("UPDATE products SET status='active' WHERE id=?", repRow.target_id);
        run("UPDATE reports SET status='dismissed' WHERE id=?", repRow.id);
      }
      audit(me.id, 'appeal_' + (overturn ? 'overturned' : 'upheld'), String(repRow.id));
      return send(res, 200, { ok: true });
    }
    if (seg[1] === 'logs' && method === 'GET')
      return send(res, 200, { logs: q('SELECT * FROM admin_logs ORDER BY id DESC LIMIT 100') });
    // Phase 5 admin endpoints (platform-config / health / export)
    if (await handlePhase5(phase5Ctx())) return;
    // Phase 6 admin endpoints (tips / reporter / news queue)
    if (await handlePhase6(phase5Ctx())) return;
    // Phase 7 admin endpoints (none under /admin yet; kept for symmetry)
    if (await handlePhase7(phase5Ctx())) return;
    // Phase 8 admin endpoints (none under /admin yet; kept for symmetry)
    if (await handlePhase8(phase5Ctx())) return;
    // Phase 9 admin endpoints (none under /admin yet; kept for symmetry)
    if (await handlePhase9(phase5Ctx())) return;
    // Phase 10 admin endpoints (none under /admin yet; kept for symmetry)
    if (await handlePhase10(phase5Ctx())) return;
    // Phase 11 admin endpoints (none under /admin yet; kept for symmetry)
    if (await handlePhase11(phase5Ctx())) return;
    return err(res, 404, 'পাওয়া যায়নি');
  }

  // Phase 5 endpoints (news, services, blood, jobs, directory, calls, live
  // extras, creator/business, safety, search extras, platform, a11y, admin)
  if (await handlePhase5(phase5Ctx())) return;
  // Phase 6 endpoints (audio rooms, podcasts, channels, books, e-paper,
  // tips, reporter, Q&A/forum, info, calendar/notes, quiz, QR)
  if (await handlePhase6(phase5Ctx())) return;
  // Phase 7 endpoints (jago-chat, sebaghar, islamic, courses/english,
  // local boards, weather alerts, disaster, money, fact-check, translate)
  if (await handlePhase7(phase5Ctx())) return;
  // Phase 8 endpoints (sports, mosques, emergency/org directory, property,
  // biodata, tides/boats, travel, points/badges, contests, music,
  // documents, creations/CV)
  if (await handlePhase8(phase5Ctx())) return;
  // Phase 9 endpoints (POS, delivery, home services, freelance, school, MCQ,
  // tournaments, board games, watch party, invitations, certificates,
  // health, vault, agri advice, market/gold, driving, family, villages)
  if (await handlePhase9(phase5Ctx())) return;
  // Phase 10 endpoints (calendar, cards, scanner, tools, sheets/forms/
  // petitions, todo/habits/pomodoro, fitness, ledgers, HR/CRM, auctions/
  // group-buy/coupons, referral/loyalty, games, e-books, fun, foreign jobs,
  // newsletter, RSS/sitemap, offline)
  if (await handlePhase10(phase5Ctx())) return;
  // Phase 11 endpoints (studio/design/letters/agreements+faraid, deen,
  // qurbani/hajj, restaurant menus, clinic/pharmacy, SOS, civic issues,
  // fish market, karaoke/voice, meeting notes, mind maps, kanban, labels,
  // accessibility)
  if (await handlePhase11(phase5Ctx())) return;
  // Professional mode + creator dashboard (profile & Pages)
  if (await handleProDash(phase5Ctx())) return;
  return err(res, 404, 'API পাওয়া যায়নি');
}

// ---------- static files ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };
function serveFile(res, filePath) {
  fs.readFile(filePath, (e, data) => {
    if (e) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; frame-src https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https:",
    });
    res.end(data);
  });
}

// Phase 10: SEO routes — RSS, sitemap, robots, per-post OG meta.
function serveRawText(res, contentType, text) {
  res.writeHead(200, { 'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff' });
  res.end(text);
}
function servePostWithOg(req, res, postId) {
  const origin = `http://${req.headers.host || 'localhost'}`;
  const post = one(`SELECT * FROM posts WHERE id=? AND status='active'
    AND audience='public'`, postId);
  const indexPath = path.join(ROOT, 'dist', 'index.html');
  let html = fs.existsSync(indexPath)
    ? fs.readFileSync(indexPath, 'utf8')
    : '<!doctype html><html lang="bn"><head><meta charset="UTF-8" />'
      + '<title>Jago Simanta</title></head><body>'
      + '<div id="root"></div></body></html>';
  if (post) {
    const title = post.headline || post.title
      || String(post.body || '').slice(0, 120) || 'Jago Simanta';
    const description = String(post.description || post.body || '')
      .replace(/\s+/g, ' ').slice(0, 200) || 'সত্যের সন্ধানে, মানুষের পাশে।';
    const image = post.media_url
      ? (post.media_url.startsWith('/') ? origin + post.media_url : post.media_url)
      : origin + '/logo.jpg';
    const pageUrl = `${origin}/post/${post.id}`;
    const og = [
      `<meta property="og:type" content="article" />`,
      `<meta property="og:site_name" content="Jago Simanta" />`,
      `<meta property="og:title" content="${esc(title)}" />`,
      `<meta property="og:description" content="${esc(description)}" />`,
      `<meta property="og:image" content="${esc(image)}" />`,
      `<meta property="og:url" content="${esc(pageUrl)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<link rel="canonical" href="${esc(pageUrl)}" />`,
    ].join('\n');
    html = html.replace(/<title>[^<]*<\/title>/,
      `<title>${esc(title)} | Jago Simanta</title>`);
    html = html.replace(/<meta name="description"[^>]*>/,
      `<meta name="description" content="${esc(description)}" />`);
    html = html.includes('</head>')
      ? html.replace('</head>', og + '\n</head>') : og + html;
  }
  serveRawText(res, 'text/html; charset=utf-8', html);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    // Phase 10 SEO routes (generated from DB; public news only)
    const seoOrigin = `http://${req.headers.host || 'localhost'}`;
    if (url.pathname === '/rss.xml')
      return serveRawText(res, 'application/rss+xml; charset=utf-8', buildRssXml(q, seoOrigin));
    if (url.pathname === '/sitemap.xml')
      return serveRawText(res, 'application/xml; charset=utf-8', buildSitemapXml(q, seoOrigin));
    if (url.pathname === '/robots.txt')
      return serveRawText(res, 'text/plain; charset=utf-8', buildRobotsTxt(seoOrigin));
    const postPageMatch = /^\/post\/(\d+)\/?$/.exec(url.pathname);
    if (postPageMatch && req.method === 'GET')
      return servePostWithOg(req, res, Number(postPageMatch[1]));
    if (url.pathname.startsWith('/uploads/')) {
      const name = path.basename(url.pathname);
      return serveFile(res, path.join(UPLOAD_DIR, name));
    }
    const dist = path.join(ROOT, 'dist');
    const candidate = path.join(dist, url.pathname === '/' ? 'index.html' : url.pathname);
    if (candidate.startsWith(dist) && fs.existsSync(candidate) && fs.statSync(candidate).isFile())
      return serveFile(res, candidate);
    const index = path.join(dist, 'index.html');
    if (fs.existsSync(index)) return serveFile(res, index);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>Jago Simanta API চলছে</h1><p>ফ্রন্টএন্ড বানাতে: <code>npm run build</code> তারপর আবার <code>npm start</code></p>');
  } catch (e) {
    console.error(e);
    if (!res.headersSent) err(res, 500, 'সার্ভারে সমস্যা হয়েছে');
  }
});
server.listen(PORT, '0.0.0.0', () => console.log(`Jago Simanta চলছে: http://0.0.0.0:${PORT}  (DB: ${DB_PATH})`));
export { esc };
