// JAGO SIMANTA — Phase 5 backend: news sections, services (prayer/weather/
// currency/emergency), blood donors, jobs, business directory, WebRTC call
// signalling relay, live extras, creator/business tools, safety (keyword
// filter, comment approval, age gate helpers), search extras, platform
// config / maintenance / captcha helpers, admin health+export, a11y prefs.
// Honest data only: weather/currency come from free no-key public APIs and
// return 502 unavailable on failure — rates/temperatures are never invented.
import fs from 'node:fs';
import crypto from 'node:crypto';

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const bnDigits = (s) => String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const toEnDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

// ---------- platform config (app_settings) ----------
export function getPlatformConfig(one) {
  const get = (k, fb) => one('SELECT value FROM app_settings WHERE key=?', k)?.value ?? fb;
  return {
    site_name: get('site_name', 'জাগো সীমান্ত'),
    tagline: get('tagline', 'সত্যের সন্ধানে, মানুষের পাশে।'),
    registration_open: get('registration_open', '1') !== '0',
    maintenance_mode: get('maintenance_mode', '0') === '1',
    announcement: get('announcement', ''),
    blocked_keywords: get('blocked_keywords', ''),
  };
}
function setSetting(run, key, value) {
  run("INSERT INTO app_settings(key,value,updated_at) VALUES(?,?,datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')",
    key, String(value));
}

// ---------- login failure tracking (rate-limit guard; no captcha) ----------
export function loginFailureCount(one, email, ip) {
  return one("SELECT COUNT(*) c FROM login_failures WHERE email=? AND ip=? AND created_at>=datetime('now','-15 minutes')",
    email, ip).c;
}
export function recordLoginFailure(run, email, ip) {
  run('INSERT INTO login_failures(email,ip) VALUES(?,?)', email, ip);
  run("DELETE FROM login_failures WHERE created_at<datetime('now','-1 day')");
}
export function clearLoginFailures(run, email, ip) {
  run('DELETE FROM login_failures WHERE email=? AND ip=?', email, ip);
}

// ---------- comment safety: keyword filter + approval ----------
export function commentHoldReason(q, one, post, commenterId, text) {
  const hay = String(text || '').toLowerCase();
  const lists = [
    q('SELECT keyword FROM blocked_keywords WHERE user_id=?', post.author_id).map((r) => r.keyword),
    q('SELECT keyword FROM blocked_keywords WHERE user_id=?', commenterId).map((r) => r.keyword),
    String(one("SELECT value FROM app_settings WHERE key='blocked_keywords'")?.value || '')
      .split(',').map((s) => s.trim()).filter(Boolean),
  ];
  for (const kw of lists.flat()) {
    if (kw && hay.includes(String(kw).toLowerCase())) return 'keyword';
  }
  if (post.comment_approval && commenterId !== post.author_id) return 'approval';
  return null;
}

// ---------- prayer times (local solar math) ----------
// Standard solar-position algorithm (PrayTimes/NOAA style): Fajr sun angle
// 18°, Isha 17° (Karachi convention), Asr shadow factor 1 (Shafi'i), sunrise/
// sunset at -0.833°. Computed on the server — no external service involved.
function prayerTimes(lat, lng, tzOffsetMin, dateLocal) {
  const rad = Math.PI / 180;
  const sin = (d) => Math.sin(d * rad), cos = (d) => Math.cos(d * rad);
  const tan = (d) => Math.tan(d * rad);
  const fixAngle = (a) => ((a % 360) + 360) % 360;
  const fixHour = (h) => ((h % 24) + 24) % 24;
  // Julian day for the local calendar date, then days since J2000.0
  const [y, m, d] = dateLocal.split('-').map(Number);
  let yy = y, mm = m;
  if (mm <= 2) { yy -= 1; mm += 12; }
  const A = Math.floor(yy / 100), B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (yy + 4716)) + Math.floor(30.6001 * (mm + 1)) + d + B - 1524.5;
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);            // mean anomaly
  const qLon = fixAngle(280.459 + 0.98564736 * D);         // mean longitude
  const L = fixAngle(qLon + 1.915 * sin(g) + 0.020 * sin(2 * g)); // ecliptic longitude
  const e = 23.439 - 0.00000036 * D;                       // obliquity
  let RA = Math.atan2(cos(e) * sin(L), cos(L)) / rad / 15; // right ascension (hours)
  RA = fixHour(RA);
  const decl = Math.asin(sin(e) * sin(L)) / rad;           // declination
  let eqT = qLon / 15 - RA;                                // equation of time (hours)
  if (eqT > 12) eqT -= 24; if (eqT < -12) eqT += 24;
  const dhuhr = 12 + tzOffsetMin / 60 - lng / 15 - eqT;
  const hourAngle = (altDeg) => {
    const c = (sin(altDeg) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
    if (c < -1 || c > 1) return null;
    return Math.acos(c) / rad / 15;
  };
  const asrAlt = Math.atan(1 / (1 + tan(Math.abs(lat - decl)))) / rad;
  const hFajr = hourAngle(-18), hSun = hourAngle(-0.833), hAsr = hourAngle(asrAlt), hIsha = hourAngle(-17);
  const fmt = (h) => {
    if (h === null || !Number.isFinite(h)) return null;
    const mins = Math.round(fixHour(h) * 60) % 1440;
    return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  };
  return {
    fajr: fmt(hFajr === null ? null : dhuhr - hFajr),
    sunrise: fmt(hSun === null ? null : dhuhr - hSun),
    dhuhr: fmt(dhuhr),
    asr: fmt(hAsr === null ? null : dhuhr + hAsr),
    maghrib: fmt(hSun === null ? null : dhuhr + hSun),
    isha: fmt(hIsha === null ? null : dhuhr + hIsha),
  };
}

// ---------- external free services (cached, honest failure) ----------
const weatherCache = new Map(); // key -> {at, data}
let currencyCache = null;       // {at, data}
async function fetchJson(url, timeoutMs = 5000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return await resp.json();
  } finally { clearTimeout(timer); }
}

const NEWS_CATEGORIES = ['জাতীয়', 'সীমান্ত', 'কক্সবাজার', 'টেকনাফ', 'উখিয়া', 'খেলা',
  'বিনোদন', 'আন্তর্জাতিক', 'অর্থনীতি', 'শিক্ষা', 'স্বাস্থ্য', 'অন্যান্য'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const FB_FOLLOW = '👉 জাগো সীমান্ত ফেসবুক ফলো করুন: https://www.facebook.com/JagoSimanto';

function parseCsv(text) {
  const rows = []; let row = [], field = '', inQuotes = false;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}
const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export async function handlePhase5(ctx) {
  const { req, res, url, method, seg, body, me, ip, send, err, needAuth,
    q, one, run, notify, audit, publicUser, decoratePost, canSeePost,
    pushEvent, hasAdminRole, isStaff, S, now, DB_PATH, startedAt } = ctx;
  const param = (k) => (url.searchParams.get(k) || '').trim();
  const userById = (id) => publicUser(one('SELECT * FROM users WHERE id=?', id));
  const newsWhere = "type='news' AND status='active' AND publish_state='published'";
  const visibleNews = (rows) => rows.filter((p) => canSeePost(p, me))
    .map((p) => decoratePost(p, me?.id));

  // ---------- platform ----------
  if (seg[0] === 'platform' && method === 'GET' && !seg[1]) {
    const { blocked_keywords, ...pub } = getPlatformConfig(one);
    return send(res, 200, pub), true;
  }

  // ---------- news ----------
  if (seg[0] === 'news' && method === 'GET' && seg[1] === 'categories') {
    const categories = NEWS_CATEGORIES.map((name) => ({
      name,
      count: one(`SELECT COUNT(*) c FROM posts WHERE ${newsWhere} AND category=?`, name).c,
    }));
    return send(res, 200, { categories }), true;
  }
  if (seg[0] === 'news' && method === 'GET' && seg[1] === 'today') {
    // created_at is UTC 'YYYY-MM-DD HH:MM:SS' (sqlite datetime('now'));
    // Asia/Dhaka is UTC+6 year-round, so shift by +6 hours.
    const date = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
    const rows = q(`SELECT * FROM posts WHERE ${newsWhere}
      AND date(created_at,'+6 hours')=? ORDER BY pinned DESC, id DESC LIMIT 100`, date);
    return send(res, 200, { posts: visibleNews(rows), date }), true;
  }
  if (seg[0] === 'news' && method === 'GET' && seg[1] === 'ticker') {
    const rows = q(`SELECT id,headline,category,created_at FROM posts WHERE ${newsWhere}
      ORDER BY pinned DESC, id DESC LIMIT 10`);
    return send(res, 200, { items: rows }), true;
  }
  if (seg[0] === 'news' && method === 'GET' && seg[1] === 'most-read') {
    const rows = q(`SELECT * FROM posts WHERE ${newsWhere} ORDER BY views DESC, id DESC LIMIT 20`);
    return send(res, 200, { posts: visibleNews(rows) }), true;
  }
  if (seg[0] === 'news' && method === 'GET' && !seg[1]) {
    const category = param('category'), term = param('q');
    let rows = q(`SELECT * FROM posts WHERE ${newsWhere} ORDER BY pinned DESC, id DESC LIMIT 200`);
    if (category) rows = rows.filter((p) => p.category === category);
    if (term) {
      const t = term.toLowerCase();
      rows = rows.filter((p) => [p.headline, p.body, p.place, p.category, p.hashtags]
        .join(' ').toLowerCase().includes(t));
    }
    return send(res, 200, { posts: visibleNews(rows).slice(0, 100) }), true;
  }
  if (seg[0] === 'news' && seg[1] && seg[2] === 'related' && method === 'GET') {
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'খবর পাওয়া যায়নি'), true;
    let rows = p.category
      ? q(`SELECT * FROM posts WHERE ${newsWhere} AND category=? AND id<>? ORDER BY id DESC LIMIT 10`, p.category, p.id)
      : [];
    if (!rows.length)
      rows = q(`SELECT * FROM posts WHERE ${newsWhere} AND id<>? ORDER BY id DESC LIMIT 10`, p.id);
    return send(res, 200, { posts: visibleNews(rows) }), true;
  }
  if ((seg[0] === 'news' || seg[0] === 'posts') && seg[1] && seg[2] === 'view' && method === 'POST') {
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !canSeePost(p, me)) return err(res, 404, 'পোস্ট পাওয়া যায়নি'), true;
    run('UPDATE posts SET views=views+1 WHERE id=?', p.id);
    return send(res, 200, { views: one('SELECT views FROM posts WHERE id=?', p.id).views }), true;
  }
  if (seg[0] === 'posts' && seg[1] && seg[2] === 'share-text' && method === 'GET') {
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !canSeePost(p, me)) return err(res, 404, 'পোস্ট পাওয়া যায়নি'), true;
    const head = p.headline || p.title || (p.body || '').slice(0, 200);
    const text = [head, p.place ? '📍 ' + p.place : '', FB_FOLLOW].filter(Boolean).join('\n');
    return send(res, 200, { text }), true;
  }

  // ---------- services ----------
  if (seg[0] === 'services' && seg[1] === 'prayer' && method === 'GET') {
    const lat = param('lat') ? Number(param('lat')) : 21.9162;
    const lng = param('lng') ? Number(param('lng')) : 92.0333;
    const tzOffset = param('tz_offset') ? Number(param('tz_offset')) : 360;
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180
      || !Number.isFinite(tzOffset) || tzOffset < -720 || tzOffset > 840)
      return err(res, 400, 'সঠিক অক্ষাংশ/দ্রাঘিমাংশ দিন'), true;
    const localNow = new Date(Date.now() + tzOffset * 60_000);
    const date = localNow.toISOString().slice(0, 10);
    const times = prayerTimes(lat, lng, tzOffset, date);
    const names = { fajr: 'ফজর', sunrise: 'সূর্যোদয়', dhuhr: 'যোহর', asr: 'আসর', maghrib: 'মাগরিব', isha: 'এশা' };
    const curMin = localNow.getUTCHours() * 60 + localNow.getUTCMinutes();
    let next = null;
    for (const k of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      if (!times[k]) continue;
      const [h, m] = times[k].split(':').map(Number);
      if (h * 60 + m > curMin) { next = { key: k, name: names[k], time: times[k] }; break; }
    }
    if (!next && times.fajr) next = { key: 'fajr', name: names.fajr, time: times.fajr };
    return send(res, 200, {
      place: param('place') || (!param('lat') && !param('lng') ? 'কক্সবাজার' : 'নির্বাচিত জায়গা'),
      lat, lng, date, times, next,
      method: 'হিসাব করা (সূর্যের অবস্থান থেকে)',
      angles: { fajr: 18, isha: 17, asr_shadow_factor: 1 },
    }), true;
  }
  if (seg[0] === 'services' && seg[1] === 'weather' && method === 'GET') {
    const lat = param('lat') ? Number(param('lat')) : 21.9162;
    const lng = param('lng') ? Number(param('lng')) : 92.0333;
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180)
      return err(res, 400, 'সঠিক অক্ষাংশ/দ্রাঘিমাংশ দিন'), true;
    const key = lat.toFixed(3) + ',' + lng.toFixed(3);
    const cached = weatherCache.get(key);
    if (cached && Date.now() - cached.at < 10 * 60_000)
      return send(res, 200, cached.data), true;
    try {
      const data = await fetchJson('https://api.open-meteo.com/v1/forecast?latitude=' + lat
        + '&longitude=' + lng
        + '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m'
        + '&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto');
      if (!data || !data.current) throw new Error('bad payload');
      const out = { ...data, lat, lng, place: param('place') || (!param('lat') ? 'কক্সবাজার' : ''),
        source: 'Open-Meteo', updated_at: now() };
      weatherCache.set(key, { at: Date.now(), data: out });
      return send(res, 200, out), true;
    } catch {
      return send(res, 502, { error: 'আবহাওয়া এখন পাওয়া যাচ্ছে না', unavailable: true }), true;
    }
  }
  if (seg[0] === 'services' && seg[1] === 'currency' && method === 'GET') {
    if (currencyCache && Date.now() - currencyCache.at < 3600_000)
      return send(res, 200, currencyCache.data), true;
    try {
      const data = await fetchJson('https://open.er-api.com/v6/latest/USD');
      const rate = data?.rates?.BDT;
      if (!Number.isFinite(rate) || rate <= 0) throw new Error('bad payload');
      const out = { usd_bdt: rate, updated_at: data.time_last_update_utc || now(),
        source: 'open.er-api.com (ExchangeRate-API)' };
      currencyCache = { at: Date.now(), data: out };
      return send(res, 200, out), true;
    } catch {
      return send(res, 502, { error: 'ডলারের দর এখন পাওয়া যাচ্ছে না', unavailable: true }), true;
    }
  }
  if (seg[0] === 'services' && seg[1] === 'emergency' && method === 'GET') {
    const numbers = [
      { name: 'জাতীয় জরুরি সেবা', number: '999' },
      { name: 'ফায়ার সার্ভিস', number: '102' },
      { name: 'সরকারি তথ্য ও সেবা', number: '333' },
      { name: 'নারী ও শিশু নির্যাতন প্রতিরোধ', number: '109' },
      { name: 'দুদক হটলাইন', number: '106' },
    ];
    return send(res, 200, { numbers, emergency: numbers }), true;
  }

  // ---------- blood donors ----------
  if (seg[0] === 'blood' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const group = S(body.blood_group, 5).toUpperCase();
    if (!BLOOD_GROUPS.includes(group)) return err(res, 400, 'সঠিক রক্তের গ্রুপ দিন (A+, B-, O+…)'), true;
    if (!S(body.area, 120)) return err(res, 400, 'এলাকা দিন'), true;
    if (!S(body.phone, 30)) return err(res, 400, 'মোবাইল নম্বর দিন — রোগীর পরিবার এই নম্বরে কল করবে'), true;
    run(`INSERT INTO blood_donors(user_id,blood_group,area,phone,available,note,updated_at)
      VALUES(?,?,?,?,?,?,datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET blood_group=excluded.blood_group, area=excluded.area,
        phone=excluded.phone, available=excluded.available, note=excluded.note, updated_at=datetime('now')`,
      me.id, group, S(body.area, 120), S(body.phone, 30),
      body.available === false || body.available === 0 ? 0 : 1, S(body.note, 500));
    const donor = one('SELECT * FROM blood_donors WHERE user_id=?', me.id);
    return send(res, 201, { donor: { ...donor, available: !!donor.available, user: userById(me.id) } }), true;
  }
  if (seg[0] === 'blood' && method === 'GET' && !seg[1]) {
    const group = param('group').toUpperCase(), area = param('area');
    let rows = q('SELECT * FROM blood_donors ORDER BY updated_at DESC, user_id DESC LIMIT 200');
    if (param('available') !== 'all') rows = rows.filter((r) => r.available === 1);
    if (group) rows = rows.filter((r) => r.blood_group === group);
    if (area) rows = rows.filter((r) => r.area.toLowerCase().includes(area.toLowerCase()));
    return send(res, 200, { donors: rows.map((r) => ({
      user: userById(r.user_id), blood_group: r.blood_group, area: r.area,
      phone: r.phone, available: !!r.available, note: r.note, updated_at: r.updated_at,
    })) }), true;
  }
  if (seg[0] === 'blood' && method === 'DELETE' && !seg[1]) {
    if (needAuth()) return true;
    run('DELETE FROM blood_donors WHERE user_id=?', me.id);
    return send(res, 200, { ok: true }), true;
  }

  // ---------- jobs ----------
  const decorateJob = (j) => ({ ...j, poster: userById(j.poster_id),
    applications: one('SELECT COUNT(*) c FROM job_applications WHERE job_id=?', j.id).c,
    mine_applied: me ? !!one('SELECT 1 x FROM job_applications WHERE job_id=? AND user_id=?', j.id, me.id) : false });
  if (seg[0] === 'jobs' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (S(body.title, 200).length < 2) return err(res, 400, 'চাকরির পদবি দিন'), true;
    const r = run('INSERT INTO jobs(poster_id,title,company,location,type,description,salary) VALUES(?,?,?,?,?,?,?)',
      me.id, S(body.title, 200), S(body.company, 150), S(body.location, 120),
      S(body.type, 60), S(body.description, 5000), S(body.salary, 100));
    return send(res, 201, { job: decorateJob(one('SELECT * FROM jobs WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'jobs' && method === 'GET' && seg[1] === 'mine') {
    if (needAuth()) return true;
    const posted = q('SELECT * FROM jobs WHERE poster_id=? ORDER BY id DESC', me.id).map((j) => ({
      ...decorateJob(j),
      applicants: q('SELECT * FROM job_applications WHERE job_id=? ORDER BY id', j.id)
        .map((a) => ({ user: userById(a.user_id), message: a.message, created_at: a.created_at })),
    }));
    const applied = q(`SELECT j.*, a.message application_message, a.created_at applied_at
      FROM job_applications a JOIN jobs j ON j.id=a.job_id WHERE a.user_id=? ORDER BY a.id DESC`, me.id)
      .map((j) => decorateJob(j));
    return send(res, 200, { posted, applied }), true;
  }
  if (seg[0] === 'jobs' && method === 'GET' && !seg[1]) {
    const term = param('q').toLowerCase(), loc = param('location').toLowerCase();
    let rows = q("SELECT * FROM jobs WHERE status='active' ORDER BY id DESC LIMIT 200");
    if (term) rows = rows.filter((j) => [j.title, j.company, j.description, j.type]
      .join(' ').toLowerCase().includes(term));
    if (loc) rows = rows.filter((j) => j.location.toLowerCase().includes(loc));
    return send(res, 200, { jobs: rows.map(decorateJob) }), true;
  }
  if (seg[0] === 'jobs' && seg[1] && seg[2] === 'apply' && method === 'POST') {
    if (needAuth()) return true;
    const job = one("SELECT * FROM jobs WHERE id=? AND status='active'", Number(seg[1]));
    if (!job) return err(res, 404, 'চাকরির বিজ্ঞপ্তি পাওয়া যায়নি'), true;
    if (one('SELECT 1 x FROM job_applications WHERE job_id=? AND user_id=?', job.id, me.id))
      return err(res, 409, 'আপনি আগেই আবেদন করেছেন'), true;
    run('INSERT INTO job_applications(job_id,user_id,message) VALUES(?,?,?)', job.id, me.id, S(body.message, 2000));
    notify(job.poster_id, me.id, 'job_application', `${me.name} আপনার চাকরির বিজ্ঞপ্তিতে আবেদন করেছেন: ${job.title}`, job.id);
    return send(res, 201, { ok: true, job: decorateJob(job) }), true;
  }
  if (seg[0] === 'jobs' && seg[1] && method === 'DELETE') {
    if (needAuth()) return true;
    const job = one('SELECT * FROM jobs WHERE id=?', Number(seg[1]));
    if (!job) return err(res, 404, 'চাকরির বিজ্ঞপ্তি পাওয়া যায়নি'), true;
    if (job.poster_id !== me.id && !isStaff(me)) return err(res, 403, 'অনুমতি নেই'), true;
    run("UPDATE jobs SET status='removed' WHERE id=?", job.id);
    return send(res, 200, { ok: true }), true;
  }

  // ---------- business directory ----------
  const decorateBiz = (b) => {
    const revs = q('SELECT rating FROM directory_reviews WHERE business_id=?', b.id);
    return { ...b, owner: userById(b.owner_id),
      rating_count: revs.length,
      rating_avg: revs.length ? Math.round(revs.reduce((a, r) => a + r.rating, 0) / revs.length * 10) / 10 : 0 };
  };
  if (seg[0] === 'directory' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (S(body.name, 150).length < 2) return err(res, 400, 'ব্যবসা/দোকানের নাম দিন'), true;
    const r = run('INSERT INTO business_directory(owner_id,name,category,area,phone,description) VALUES(?,?,?,?,?,?)',
      me.id, S(body.name, 150), S(body.category, 80), S(body.area, 120), S(body.phone, 30), S(body.description, 2000));
    return send(res, 201, { business: decorateBiz(one('SELECT * FROM business_directory WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'directory' && method === 'GET' && !seg[1]) {
    const term = param('q').toLowerCase(), cat = param('category'), area = param('area').toLowerCase();
    let rows = q('SELECT * FROM business_directory ORDER BY id DESC LIMIT 200');
    if (term) rows = rows.filter((b) => [b.name, b.description, b.category].join(' ').toLowerCase().includes(term));
    if (cat) rows = rows.filter((b) => b.category === cat);
    if (area) rows = rows.filter((b) => b.area.toLowerCase().includes(area));
    return send(res, 200, { businesses: rows.map(decorateBiz) }), true;
  }
  if (seg[0] === 'directory' && seg[1] && seg[2] === 'review' && method === 'POST') {
    if (needAuth()) return true;
    const biz = one('SELECT * FROM business_directory WHERE id=?', Number(seg[1]));
    if (!biz) return err(res, 404, 'ব্যবসা পাওয়া যায়নি'), true;
    const rating = Math.floor(Number(body.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5)
      return err(res, 400, 'রেটিং ১ থেকে ৫-এর মধ্যে দিন'), true;
    run(`INSERT INTO directory_reviews(business_id,user_id,rating,body) VALUES(?,?,?,?)
      ON CONFLICT(business_id,user_id) DO UPDATE SET rating=excluded.rating, body=excluded.body`,
      biz.id, me.id, rating, S(body.text ?? body.body, 1000));
    return send(res, 201, { business: decorateBiz(biz) }), true;
  }
  if (seg[0] === 'directory' && seg[1] && seg[2] === 'reviews' && method === 'GET') {
    const biz = one('SELECT * FROM business_directory WHERE id=?', Number(seg[1]));
    if (!biz) return err(res, 404, 'ব্যবসা পাওয়া যায়নি'), true;
    const reviews = q('SELECT * FROM directory_reviews WHERE business_id=? ORDER BY id DESC', biz.id)
      .map((r) => ({ ...r, text: r.body, user: userById(r.user_id) }));
    return send(res, 200, { reviews, business: decorateBiz(biz) }), true;
  }

  // ---------- calls (WebRTC signalling relay over SSE) ----------
  if (seg[0] === 'calls' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const calleeId = Number(body.callee_id);
    const kind = body.kind === 'video' ? 'video' : 'audio';
    if (!calleeId || !one('SELECT id FROM users WHERE id=? AND status=?', calleeId, 'active'))
      return err(res, 404, 'ব্যবহারকারী পাওয়া যায়নি'), true;
    if (calleeId === me.id) return err(res, 400, 'নিজেকে কল করা যায় না'), true;
    if (one('SELECT 1 x FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)',
      me.id, calleeId, calleeId, me.id))
      return err(res, 403, 'ব্লক থাকায় কল করা যাচ্ছে না'), true;
    const r = run('INSERT INTO calls(caller_id,callee_id,kind) VALUES(?,?,?)', me.id, calleeId, kind);
    const call = one('SELECT * FROM calls WHERE id=?', Number(r.lastInsertRowid));
    const delivered = pushEvent(calleeId, 'call',
      { call_id: call.id, from: publicUser(me), kind });
    if (!delivered)
      notify(calleeId, me.id, 'call', `${me.name} আপনাকে ${kind === 'video' ? 'ভিডিও' : 'অডিও'} কল করেছেন`, call.id);
    return send(res, 201, { call: { ...call, callee: userById(calleeId), caller: publicUser(me) },
      id: call.id, status: call.status }), true;
  }
  if (seg[0] === 'calls' && seg[1] && seg[2] === 'signal' && method === 'POST') {
    if (needAuth()) return true;
    const call = one('SELECT * FROM calls WHERE id=?', Number(seg[1]));
    if (!call) return err(res, 404, 'কল পাওয়া যায়নি'), true;
    if (call.caller_id !== me.id && call.callee_id !== me.id)
      return err(res, 403, 'অনুমতি নেই'), true;
    const type = S(body.type, 20);
    if (!['offer', 'answer', 'ice', 'reject', 'end', 'busy'].includes(type))
      return err(res, 400, 'ভুল signal ধরন'), true;
    run('INSERT INTO call_signals(call_id,from_id,type,data) VALUES(?,?,?,?)',
      call.id, me.id, type, JSON.stringify(body.data ?? null).slice(0, 100_000));
    const otherId = call.caller_id === me.id ? call.callee_id : call.caller_id;
    pushEvent(otherId, 'call-signal', { call_id: call.id, from_id: me.id, type, data: body.data ?? null });
    const parseUtc = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').getTime() : null);
    if (type === 'answer' && call.status === 'ringing')
      run("UPDATE calls SET status='answered', answered_at=datetime('now') WHERE id=?", call.id);
    else if (type === 'reject' || type === 'busy') {
      if (['ringing', 'answered'].includes(call.status))
        run("UPDATE calls SET status='rejected', ended_at=datetime('now') WHERE id=?", call.id);
    } else if (type === 'end' && ['ringing', 'answered'].includes(call.status)) {
      const start = parseUtc(call.answered_at) || parseUtc(call.created_at) || Date.now();
      const duration = Math.max(0, Math.round((Date.now() - start) / 1000));
      // Caller hanging up before answer = missed call for the callee.
      const status = call.status === 'ringing' && me.id === call.caller_id ? 'missed'
        : call.status === 'ringing' ? 'rejected' : 'ended';
      run("UPDATE calls SET status=?, ended_at=datetime('now'), duration_sec=? WHERE id=?",
        status, call.status === 'answered' ? duration : 0, call.id);
    }
    const fresh = one('SELECT * FROM calls WHERE id=?', call.id);
    return send(res, 200, { ok: true, call: fresh, status: fresh.status }), true;
  }
  if (seg[0] === 'calls' && seg[1] === 'history' && method === 'GET') {
    if (needAuth()) return true;
    const rows = q('SELECT * FROM calls WHERE caller_id=? OR callee_id=? ORDER BY id DESC LIMIT 100', me.id, me.id);
    return send(res, 200, { calls: rows.map((c) => ({
      id: c.id, kind: c.kind, status: c.status,
      direction: c.caller_id === me.id ? 'out' : 'in',
      other: userById(c.caller_id === me.id ? c.callee_id : c.caller_id),
      created_at: c.created_at, duration_sec: c.duration_sec,
    })) }), true;
  }

  // ---------- live extras ----------
  const liveDetail = (live) => {
    const viewers = q("SELECT user_id FROM live_viewers WHERE live_id=? AND left_at=''", live.id)
      .map((v) => userById(v.user_id));
    const reactions = {};
    for (const r of q('SELECT reaction, COUNT(*) c FROM live_reactions WHERE live_id=? GROUP BY reaction', live.id))
      reactions[r.reaction] = r.c;
    const pinned = one(`SELECT lc.*, u.name user_name FROM live_chat lc JOIN users u ON u.id=lc.user_id
      WHERE lc.live_id=? AND lc.pinned=1 AND lc.deleted=0 ORDER BY lc.id DESC LIMIT 1`, live.id) || null;
    return { ...live, host: userById(live.host_id), viewers, viewer_count: viewers.length,
      reactions, pinned_chat: pinned, slow_mode_seconds: live.slow_mode_seconds || 0 };
  };
  if (seg[0] === 'live' && seg[1] === 'schedule' && method === 'POST') {
    if (needAuth()) return true;
    if (S(body.title, 150).length < 2) return err(res, 400, 'লাইভের শিরোনাম দিন'), true;
    const when = new Date(body.scheduled_at || '');
    if (Number.isNaN(when.getTime())) return err(res, 400, 'সঠিক সময় দিন'), true;
    const aud = ['public', 'friends', 'private'].includes(body.audience) ? body.audience : 'public';
    const r = run('INSERT INTO scheduled_lives(host_id,title,scheduled_at,description,audience) VALUES(?,?,?,?,?)',
      me.id, S(body.title, 150), when.toISOString(), S(body.description, 1000), aud);
    const row = one('SELECT * FROM scheduled_lives WHERE id=?', Number(r.lastInsertRowid));
    return send(res, 201, { scheduled: { ...row, host: publicUser(me), status: 'scheduled' } }), true;
  }
  if (seg[0] === 'live' && seg[1] === 'scheduled' && method === 'GET') {
    const rows = q('SELECT * FROM scheduled_lives WHERE scheduled_at>=? ORDER BY scheduled_at LIMIT 50',
      new Date(Date.now() - 3600_000).toISOString());
    return send(res, 200, { scheduled: rows.map((r) => ({ ...r, host: userById(r.host_id), status: 'scheduled' })) }), true;
  }
  if (seg[0] === 'live' && seg[1] && method === 'GET' && !seg[2]) {
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি'), true;
    return send(res, 200, { live: liveDetail(live) }), true;
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'chat' && seg[3] && seg[4] === 'pin' && method === 'POST') {
    if (needAuth()) return true;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি'), true;
    if (live.host_id !== me.id) return err(res, 403, 'শুধু হোস্ট পিন করতে পারবেন'), true;
    const chat = one('SELECT * FROM live_chat WHERE id=? AND live_id=? AND deleted=0', Number(seg[3]), live.id);
    if (!chat) return err(res, 404, 'বার্তা পাওয়া যায়নি'), true;
    run('UPDATE live_chat SET pinned=0 WHERE live_id=?', live.id);
    run('UPDATE live_chat SET pinned=1 WHERE id=?', chat.id);
    return send(res, 200, { ok: true, pinned_chat: one('SELECT * FROM live_chat WHERE id=?', chat.id) }), true;
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'chat' && seg[3] && method === 'DELETE') {
    if (needAuth()) return true;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি'), true;
    const chat = one('SELECT * FROM live_chat WHERE id=? AND live_id=?', Number(seg[3]), live.id);
    if (!chat) return err(res, 404, 'বার্তা পাওয়া যায়নি'), true;
    if (live.host_id !== me.id && chat.user_id !== me.id)
      return err(res, 403, 'শুধু হোস্ট বা বার্তাদাতা মুছতে পারবেন'), true;
    run('UPDATE live_chat SET deleted=1, pinned=0 WHERE id=?', chat.id);
    return send(res, 200, { ok: true }), true;
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'slow-mode' && method === 'POST') {
    if (needAuth()) return true;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি'), true;
    if (live.host_id !== me.id) return err(res, 403, 'শুধু হোস্ট slow mode বদলাতে পারবেন'), true;
    const seconds = Math.max(0, Math.min(3600, Math.floor(Number(body.seconds) || 0)));
    run('UPDATE live_sessions SET slow_mode_seconds=? WHERE id=?', seconds, live.id);
    return send(res, 200, { ok: true, slow_mode_seconds: seconds }), true;
  }
  if (seg[0] === 'live' && seg[1] && seg[2] === 'react' && method === 'POST') {
    if (needAuth()) return true;
    const live = one('SELECT * FROM live_sessions WHERE id=?', Number(seg[1]));
    if (!live) return err(res, 404, 'লাইভ পাওয়া যায়নি'), true;
    const reaction = S(body.reaction, 20) || 'like';
    run('INSERT INTO live_reactions(live_id,user_id,reaction) VALUES(?,?,?)', live.id, me.id, reaction);
    const reactions = {};
    for (const r of q('SELECT reaction, COUNT(*) c FROM live_reactions WHERE live_id=? GROUP BY reaction', live.id))
      reactions[r.reaction] = r.c;
    for (const v of q("SELECT user_id FROM live_viewers WHERE live_id=? AND left_at='' AND user_id<>?", live.id, me.id))
      pushEvent(v.user_id, 'live-reaction', { live_id: live.id, reaction, from_id: me.id, reactions });
    return send(res, 201, { ok: true, reactions }), true;
  }

  // ---------- creator / business ----------
  if (seg[0] === 'creator' && seg[1] === 'post-insights' && method === 'GET') {
    if (needAuth()) return true;
    const rows = q(`SELECT * FROM posts WHERE author_id=? AND status='active'
      ORDER BY views DESC, id DESC LIMIT 20`, me.id);
    return send(res, 200, { posts: rows.map((p) => ({
      id: p.id, type: p.type, title: p.title || p.headline || '', headline: p.headline || '',
      views: p.views,
      reactions: one('SELECT COUNT(*) c FROM reactions WHERE post_id=?', p.id).c,
      comments: one("SELECT COUNT(*) c FROM comments WHERE post_id=? AND status='active'", p.id).c,
      shares: one('SELECT COUNT(*) c FROM shares WHERE post_id=?', p.id).c,
      created_at: p.created_at,
    })) }), true;
  }
  if (seg[0] === 'creator' && seg[1] === 'best-time' && method === 'GET') {
    if (needAuth()) return true;
    const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
    const bump = (rows) => {
      for (const r of rows) {
        const h = Number(String(r.h ?? '').slice(0, 2));
        if (Number.isInteger(h) && h >= 0 && h < 24) hours[h].count += r.c;
      }
    };
    // Dhaka hour = UTC hour + 6 (created_at stored UTC).
    bump(q(`SELECT strftime('%H', created_at, '+6 hours') h, COUNT(*) c FROM posts
      WHERE author_id=? GROUP BY h`, me.id));
    bump(q(`SELECT strftime('%H', r.created_at, '+6 hours') h, COUNT(*) c FROM reactions r
      JOIN posts p ON p.id=r.post_id WHERE p.author_id=? GROUP BY h`, me.id));
    let best = null;
    for (const h of hours) if (h.count > 0 && (!best || h.count > best.count)) best = h;
    return send(res, 200, { hours, best_hour: best ? best.hour : null }), true;
  }
  if (seg[0] === 'creator' && seg[1] === 'bulk-schedule' && method === 'POST') {
    if (needAuth()) return true;
    const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
    if (!items.length) return err(res, 400, 'কমপক্ষে একটি আইটেম দিন (সর্বোচ্চ ২০)'), true;
    let created = 0; const ids = [];
    for (const item of items) {
      const text = S(item?.body, 5000);
      const when = new Date(item?.scheduled_at || '');
      if (!text || Number.isNaN(when.getTime())) continue;
      const type = ['text', 'photo', 'video', 'reel', 'news'].includes(item.type) ? item.type : 'text';
      const future = when > new Date();
      const r = run(`INSERT INTO posts(author_id,type,body,headline,publish_state,scheduled_at)
        VALUES(?,?,?,?,?,?)`, me.id, type, text,
        type === 'news' ? S(item.headline, 300) || text.slice(0, 120) : '',
        future ? 'scheduled' : 'published', future ? when.toISOString() : '');
      created++; ids.push(Number(r.lastInsertRowid));
    }
    return send(res, 201, { created, ids }), true;
  }
  if (seg[0] === 'posts' && seg[1] && seg[2] === 'cross-post' && method === 'POST') {
    if (needAuth()) return true;
    const p = one('SELECT * FROM posts WHERE id=?', Number(seg[1]));
    if (!p || !canSeePost(p, me)) return err(res, 404, 'পোস্ট পাওয়া যায়নি'), true;
    const pageId = body.page_id ? Number(body.page_id) : null;
    const groupId = body.group_id ? Number(body.group_id) : null;
    if (!pageId && !groupId) return err(res, 400, 'পেজ বা গ্রুপ বেছে নিন'), true;
    if (pageId) {
      const pg = one('SELECT * FROM pages WHERE id=?', pageId);
      const role = pg && one('SELECT role FROM page_roles WHERE page_id=? AND user_id=?', pg.id, me.id)?.role;
      if (!pg || (pg.owner_id !== me.id && !['admin', 'editor'].includes(role)))
        return err(res, 403, 'শুধু পেজ মালিক/অ্যাডমিন/এডিটর পেজে পোস্ট করতে পারবেন'), true;
    }
    if (groupId && !one('SELECT 1 x FROM group_members WHERE group_id=? AND user_id=?', groupId, me.id))
      return err(res, 403, 'আগে গ্রুপে যোগ দিন'), true;
    const r = run(`INSERT INTO posts(author_id,type,body,title,description,hashtags,headline,category,place,
        media_url,media_kind,audience,group_id,page_id,cross_post_of,age_gate,comment_approval)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,'public',?,?,?,?,?)`,
      me.id, p.type, p.body, p.title, p.description, p.hashtags, p.headline, p.category, p.place,
      p.media_url, p.media_kind, groupId, pageId, p.id, p.age_gate || 0, p.comment_approval || 0);
    const post = one('SELECT * FROM posts WHERE id=?', Number(r.lastInsertRowid));
    return send(res, 201, { post: decoratePost(post, me.id) }), true;
  }
  if (seg[0] === 'business' && seg[1] === 'customers' && method === 'POST' && !seg[2]) {
    if (needAuth()) return true;
    if (S(body.name, 120).length < 2) return err(res, 400, 'গ্রাহকের নাম দিন'), true;
    const userId = body.user_id ? Number(body.user_id) : null;
    if (userId && !one('SELECT id FROM users WHERE id=?', userId))
      return err(res, 404, 'ব্যবহারকারী পাওয়া যায়নি'), true;
    const r = run('INSERT INTO business_customers(owner_id,user_id,name,label,note,phone,email) VALUES(?,?,?,?,?,?,?)',
      me.id, userId, S(body.name, 120), S(body.label, 80), S(body.note ?? body.notes, 1000), S(body.phone, 40), S(body.email, 120));
    return send(res, 201, { customer: one('SELECT * FROM business_customers WHERE id=?', Number(r.lastInsertRowid)) }), true;
  }
  if (seg[0] === 'business' && seg[1] === 'customers' && method === 'GET' && !seg[2]) {
    if (needAuth()) return true;
    return send(res, 200, { customers: q('SELECT * FROM business_customers WHERE owner_id=? ORDER BY id DESC', me.id).map((c) => ({ ...c, notes: c.note })) }), true;
  }
  if (seg[0] === 'business' && seg[1] === 'customers' && seg[2] && (method === 'PUT' || method === 'DELETE')) {
    if (needAuth()) return true;
    const cust = one('SELECT * FROM business_customers WHERE id=? AND owner_id=?', Number(seg[2]), me.id);
    if (!cust) return err(res, 404, 'গ্রাহক পাওয়া যায়নি'), true;
    if (method === 'DELETE') {
      run('DELETE FROM business_customers WHERE id=?', cust.id);
      return send(res, 200, { ok: true }), true;
    }
    run('UPDATE business_customers SET name=?, label=?, note=?, phone=?, email=?, user_id=? WHERE id=?',
      S(body.name, 120) || cust.name,
      body.label !== undefined ? S(body.label, 80) : cust.label,
      (body.note ?? body.notes) !== undefined ? S(body.note ?? body.notes, 1000) : cust.note,
      body.phone !== undefined ? S(body.phone, 40) : (cust.phone || ''),
      body.email !== undefined ? S(body.email, 120) : (cust.email || ''),
      body.user_id !== undefined ? (body.user_id ? Number(body.user_id) : null) : cust.user_id,
      cust.id);
    return send(res, 200, { customer: one('SELECT * FROM business_customers WHERE id=?', cust.id) }), true;
  }
  if (seg[0] === 'business' && seg[1] === 'catalog' && seg[2] === 'import' && method === 'POST') {
    if (needAuth()) return true;
    const rows = parseCsv(body.csv || '');
    if (!rows.length) return err(res, 400, 'CSV দিন (name,price,category,description)'), true;
    let start = 0;
    const header = rows[0].map((h) => h.trim().toLowerCase());
    if (header.includes('name') || header.includes('price')) start = 1;
    let created = 0, skipped = 0;
    for (let i = start; i < rows.length; i++) {
      const [name, price, category, description] = rows[i].map((f) => (f || '').trim());
      const amount = Number(toEnDigits(price || '').replace(/[^0-9.]/g, ''));
      if (!name || !/\d/.test(toEnDigits(price || '')) || !Number.isFinite(amount) || amount < 0) { skipped++; continue; }
      run('INSERT INTO products(seller_id,title,price,category,description) VALUES(?,?,?,?,?)',
        me.id, S(name, 200), amount, S(category, 80), S(description, 2000));
      created++;
    }
    return send(res, 201, { created, skipped }), true;
  }

  // ---------- safety: keyword filter + pending comments ----------
  if (seg[0] === 'settings' && seg[1] === 'keyword-filter' && method === 'GET') {
    if (needAuth()) return true;
    return send(res, 200, { keywords: q('SELECT keyword FROM blocked_keywords WHERE user_id=? ORDER BY id', me.id)
      .map((r) => r.keyword) }), true;
  }
  if (seg[0] === 'settings' && seg[1] === 'keyword-filter' && method === 'PUT') {
    if (needAuth()) return true;
    const keywords = [...new Set((Array.isArray(body.keywords) ? body.keywords : [])
      .map((k) => S(k, 50)).filter(Boolean))].slice(0, 50);
    run('DELETE FROM blocked_keywords WHERE user_id=?', me.id);
    for (const kw of keywords)
      run('INSERT OR IGNORE INTO blocked_keywords(user_id,keyword) VALUES(?,?)', me.id, kw);
    return send(res, 200, { keywords }), true;
  }
  if (seg[0] === 'my' && seg[1] === 'pending-comments' && method === 'GET') {
    if (needAuth()) return true;
    const rows = q(`SELECT c.*, p.headline post_headline, p.title post_title
      FROM comments c JOIN posts p ON p.id=c.post_id
      WHERE c.status='pending' AND p.author_id=? ORDER BY c.id DESC LIMIT 100`, me.id);
    return send(res, 200, { comments: rows.map((c) => ({ ...c, author: userById(c.author_id),
      author_name: userById(c.author_id)?.name || '' })) }), true;
  }
  if (seg[0] === 'comments' && seg[1] && seg[2] === 'moderate' && method === 'POST') {
    if (needAuth()) return true;
    const c = one(`SELECT c.*, p.author_id post_author_id FROM comments c
      JOIN posts p ON p.id=c.post_id WHERE c.id=?`, Number(seg[1]));
    if (!c) return err(res, 404, 'মন্তব্য পাওয়া যায়নি'), true;
    if (c.post_author_id !== me.id && !isStaff(me)) return err(res, 403, 'অনুমতি নেই'), true;
    if (!['approve', 'reject'].includes(body.action)) return err(res, 400, 'ভুল অ্যাকশন'), true;
    run('UPDATE comments SET status=? WHERE id=?', body.action === 'approve' ? 'active' : 'removed', c.id);
    notify(c.author_id, me.id, 'comment_moderation',
      body.action === 'approve' ? 'আপনার মন্তব্য অনুমোদিত হয়েছে' : 'আপনার মন্তব্য অনুমোদিত হয়নি', c.post_id);
    return send(res, 200, { ok: true, comment: one('SELECT * FROM comments WHERE id=?', c.id) }), true;
  }

  // ---------- search extras + share card ----------
  if (seg[0] === 'search' && seg[1] === 'people' && method === 'GET') {
    const city = param('city').toLowerCase(), work = param('workplace').toLowerCase(),
      term = param('q').toLowerCase();
    let rows = q(`SELECT u.* FROM users u JOIN profiles p ON p.user_id=u.id
      WHERE u.status='active' ORDER BY u.id DESC LIMIT 200`);
    const prof = (u) => one('SELECT * FROM profiles WHERE user_id=?', u.id) || {};
    if (city) rows = rows.filter((u) => (prof(u).city || '').toLowerCase().includes(city));
    if (work) rows = rows.filter((u) => (prof(u).workplace || '').toLowerCase().includes(work));
    if (term) rows = rows.filter((u) => u.name.toLowerCase().includes(term)
      || (prof(u).username || '').toLowerCase().includes(term));
    return send(res, 200, { users: rows.slice(0, 50).map(publicUser) }), true;
  }
  if (seg[0] === 'search' && seg[1] === 'nearby' && method === 'GET') {
    const place = param('place').toLowerCase();
    if (!place) return send(res, 200, { people: [], groups: [], events: [] }), true;
    const like = '%' + place + '%';
    const people = q(`SELECT u.* FROM users u JOIN profiles p ON p.user_id=u.id
      WHERE u.status='active' AND (LOWER(p.location) LIKE ? OR LOWER(p.city) LIKE ? OR LOWER(p.hometown) LIKE ?)
      ORDER BY u.id DESC LIMIT 50`, like, like, like).map(publicUser);
    const groups = q(`SELECT * FROM groups_tbl WHERE LOWER(name) LIKE ? OR LOWER(description) LIKE ?
      ORDER BY id DESC LIMIT 50`, like, like);
    const events = q(`SELECT * FROM events WHERE LOWER(location) LIKE ? OR LOWER(title) LIKE ?
      ORDER BY id DESC LIMIT 50`, like, like);
    return send(res, 200, { people, groups, events }), true;
  }
  if (seg[0] === 'share-card' && method === 'GET') {
    // No QR encoder on the server — frontend renders a link card from this.
    if (param('user_id')) {
      const u = one('SELECT * FROM users WHERE id=?', Number(param('user_id')));
      if (!u) return err(res, 404, 'ব্যবহারকারী পাওয়া যায়নি'), true;
      const pub = publicUser(u);
      return send(res, 200, { name: u.name, url: pub.profile_url, user: pub,
        share_text: `${u.name} — জাগো সীমান্তে আছেন\n${FB_FOLLOW}` }), true;
    }
    if (param('page_id')) {
      const pg = one('SELECT * FROM pages WHERE id=?', Number(param('page_id')));
      if (!pg) return err(res, 404, 'পেজ পাওয়া যায়নি'), true;
      return send(res, 200, { name: pg.name, url: '/pages/' + pg.id, page: pg,
        share_text: `${pg.name} — জাগো সীমান্ত পেজ\n${FB_FOLLOW}` }), true;
    }
    return err(res, 400, 'user_id বা page_id দিন'), true;
  }

  // ---------- accessibility prefs ----------
  if (seg[0] === 'settings' && seg[1] === 'accessibility' && method === 'GET') {
    if (needAuth()) return true;
    const p = one('SELECT * FROM profiles WHERE user_id=?', me.id) || {};
    return send(res, 200, {
      font_size: p.a11y_font_size || 'normal',
      reduce_motion: !!p.a11y_reduce_motion,
      high_contrast: !!p.a11y_high_contrast,
      data_saver: !!p.a11y_data_saver,
    }), true;
  }
  if (seg[0] === 'settings' && seg[1] === 'accessibility' && method === 'PUT') {
    if (needAuth()) return true;
    const font = ['small', 'normal', 'large', 'xlarge'].includes(body.font_size) ? body.font_size : null;
    if (body.font_size !== undefined && !font) return err(res, 400, 'ভুল font_size'), true;
    const p = one('SELECT * FROM profiles WHERE user_id=?', me.id) || {};
    run(`UPDATE profiles SET a11y_font_size=?, a11y_reduce_motion=?, a11y_high_contrast=?, a11y_data_saver=?
      WHERE user_id=?`,
      font || p.a11y_font_size || 'normal',
      body.reduce_motion !== undefined ? (body.reduce_motion ? 1 : 0) : (p.a11y_reduce_motion || 0),
      body.high_contrast !== undefined ? (body.high_contrast ? 1 : 0) : (p.a11y_high_contrast || 0),
      body.data_saver !== undefined ? (body.data_saver ? 1 : 0) : (p.a11y_data_saver || 0),
      me.id);
    const fresh = one('SELECT * FROM profiles WHERE user_id=?', me.id);
    return send(res, 200, { font_size: fresh.a11y_font_size, reduce_motion: !!fresh.a11y_reduce_motion,
      high_contrast: !!fresh.a11y_high_contrast, data_saver: !!fresh.a11y_data_saver }), true;
  }

  // ---------- admin: platform config / health / export ----------
  if (seg[0] === 'admin' && seg[1] === 'platform-config' && method === 'GET') {
    if (needAuth()) return true;
    if (!hasAdminRole(me, ['super', 'platform']))
      return err(res, 403, 'শুধু সুপার/প্ল্যাটফর্ম অ্যাডমিন'), true;
    const config = getPlatformConfig(one);
    return send(res, 200, { ...config, config }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'platform-config' && method === 'PUT') {
    if (needAuth()) return true;
    if (!hasAdminRole(me, ['super', 'platform']))
      return err(res, 403, 'শুধু সুপার/প্ল্যাটফর্ম অ্যাডমিন'), true;
    if (body.site_name !== undefined) setSetting(run, 'site_name', S(body.site_name, 120));
    if (body.tagline !== undefined) setSetting(run, 'tagline', S(body.tagline, 200));
    if (body.registration_open !== undefined)
      setSetting(run, 'registration_open', body.registration_open ? '1' : '0');
    if (body.maintenance_mode !== undefined)
      setSetting(run, 'maintenance_mode', body.maintenance_mode ? '1' : '0');
    if (body.announcement !== undefined) setSetting(run, 'announcement', S(body.announcement, 1000));
    if (body.blocked_keywords !== undefined)
      setSetting(run, 'blocked_keywords', Array.isArray(body.blocked_keywords)
        ? body.blocked_keywords.map((k) => S(k, 50)).filter(Boolean).join(',')
        : S(body.blocked_keywords, 2000));
    audit(me.id, 'platform_config', JSON.stringify(Object.keys(body)));
    const config = getPlatformConfig(one);
    return send(res, 200, { ok: true, ...config, config }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'health' && method === 'GET') {
    if (needAuth()) return true;
    if (!isStaff(me)) return err(res, 403, 'শুধু অ্যাডমিন/মডারেটর'), true;
    let dbSize = 0;
    try { dbSize = fs.statSync(DB_PATH).size; } catch { dbSize = 0; }
    const tables = q(`SELECT name FROM sqlite_master WHERE type='table'
      AND name NOT LIKE 'sqlite_%' ORDER BY name`)
      .map((t) => ({ name: t.name,
        count: one(`SELECT COUNT(*) c FROM "${t.name.replace(/"/g, '""')}"`).c }));
    return send(res, 200, {
      db_size_bytes: dbSize,
      uptime_sec: Math.floor((Date.now() - (startedAt || Date.now())) / 1000),
      node_version: process.version,
      tables,
      users: one('SELECT COUNT(*) c FROM users').c,
      posts: one('SELECT COUNT(*) c FROM posts').c,
    }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'export' && method === 'GET'
      && (seg[2] === 'users.csv' || seg[2] === 'content.csv')) {
    if (needAuth()) return true;
    if (!isStaff(me)) return err(res, 403, 'শুধু অ্যাডমিন/মডারেটর'), true;
    let csv;
    if (seg[2] === 'users.csv') {
      const rows = q('SELECT id,name,email,role,status,created_at FROM users ORDER BY id');
      csv = ['id,name,email,role,status,created_at',
        ...rows.map((r) => [r.id, r.name, r.email, r.role, r.status, r.created_at].map(csvCell).join(','))].join('\n');
    } else {
      const rows = q(`SELECT id,author_id,type,headline,title,body,category,status,views,created_at
        FROM posts ORDER BY id`);
      csv = ['id,author_id,type,headline,title,body,category,status,views,created_at',
        ...rows.map((r) => [r.id, r.author_id, r.type, r.headline, r.title, r.body,
          r.category, r.status, r.views, r.created_at].map(csvCell).join(','))].join('\n');
    }
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${seg[2]}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end('\ufeff' + csv + '\n'); // BOM so Excel reads Bengali correctly
    return true;
  }

  return false;
}
