// JAGO SIMANTA — Phase 10 backend: Bangla/Hijri calendar, greeting cards,
// scanner records, unit/calc tools, sheets/forms/petitions, todo/habits/
// pomodoro, private fitness, transparent community ledgers (mosque/club/
// society), private HR + CRM, auctions/group-buy/coupons, referral points
// (no money value) + loyalty stamps, game scores, user e-books, fun items,
// foreign jobs + official guides, newsletter (SMTP config-required — never
// fake-sent), RSS/sitemap, offline saves. Privacy: fitness/HR/CRM/todo/
// sheets are owner-only with NO staff bypass; ledgers are member-only
// (admin who is not a member gets 403). Honest labels: Hijri dates are
// tabular/approximate (moon sighting may differ ±1 day), barcode lookup has
// no external product database, foreign jobs are user-submitted.
import crypto from 'node:crypto';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toEnDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const toBnDigits = (s) => String(s ?? '').replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const parseJson = (v, fb) => { try { const x = JSON.parse(v || ''); return x ?? fb; } catch { return fb; } };
const round2 = (n) => Math.round(n * 100) / 100;
const round6 = (n) => Math.round(n * 1e6) / 1e6;
const escXml = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const code = (prefix, len = 8) =>
  prefix + crypto.randomBytes(len).toString('hex').slice(0, len).toUpperCase();
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
function parseDateStr(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(toEnDigits(String(s || '')).trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d, iso: isoOf(y, mo, d), utc: dt.getTime() };
}
const addDaysIso = (iso, days) => {
  const p = parseDateStr(iso);
  return new Date(p.utc + days * 86400_000).toISOString().slice(0, 10);
};
const daysBetweenIso = (a, b) =>
  Math.round((parseDateStr(b).utc - parseDateStr(a).utc) / 86400_000);

// ---------- Bangla calendar (revised Bangladesh calendar) ----------
// Pohela Boishakh = 14 April. Month lengths: Boishakh..Ashwin 31 (six
// months — Ashwin became 31 in the 2019 revision so that 1 Falgun falls on
// 14 February and 21 February is 8 Falgun), Kartik..Magh 30, Falgun 29
// (30 when the February it contains is in a Gregorian leap year), Chaitra
// 30. Total 365 / 366 in a leap span, so 13 April is always 30 Chaitra.
const BANGLA_MONTHS = ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন',
  'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'];
const banglaMonthLengths = (startGregYear) =>
  [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(startGregYear + 1) ? 30 : 29, 30];
function gregToBangla(y, m, d) {
  const startYear = (m > 4 || (m === 4 && d >= 14)) ? y : y - 1;
  let rest = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(startYear, 3, 14)) / 86400_000);
  const lengths = banglaMonthLengths(startYear);
  let month = 0;
  while (month < 11 && rest >= lengths[month]) { rest -= lengths[month]; month++; }
  const day = rest + 1, year = startYear - 593;
  return { day, month: month + 1, month_name: BANGLA_MONTHS[month], year,
    label: `${toBnDigits(day)} ${BANGLA_MONTHS[month]} ${toBnDigits(year)}` };
}

// ---------- Hijri calendar (tabular / arithmetic Islamic) ----------
// Approximate by design: actual dates follow moon sighting and may differ
// by ±1 day. Labelled approx everywhere it is returned.
const HIJRI_MONTHS = ['মহররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি', 'জমাদিউল আউয়াল',
  'জমাদিউস সানি', 'রজব', 'শাবান', 'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ'];
const HIJRI_NOTE = 'হিজরি তারিখ হিসাবভিত্তিক (tabular) ও আনুমানিক — চাঁদ দেখার উপর নির্ভর করে ±১ দিন এদিক-ওদিক হতে পারে';
const gregToJdn = (y, m, d) => {
  const a = Math.floor((14 - m) / 12), y2 = y + 4800 - a, m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4)
    - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
};
function jdnToGreg(jdn) {
  let l = jdn + 68569;
  const n = Math.floor((4 * l) / 146097);
  l -= Math.floor((146097 * n + 3) / 4);
  const i = Math.floor((4000 * (l + 1)) / 1461001);
  l = l - Math.floor((1461 * i) / 4) + 31;
  const j = Math.floor((80 * l) / 2447);
  const d = l - Math.floor((2447 * j) / 80);
  l = Math.floor(j / 11);
  const m = j + 2 - 12 * l;
  const y = 100 * (n - 49) + i + l;
  return { y, m, d, iso: isoOf(y, m, d) };
}
function gregToHijri(y, m, d) {
  const jdn = gregToJdn(y, m, d);
  let l = jdn - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719)
    + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50)
    - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { day, month, month_name: HIJRI_MONTHS[month - 1], year, approx: true,
    note: HIJRI_NOTE,
    label: `${toBnDigits(day)} ${HIJRI_MONTHS[month - 1]} ${toBnDigits(year)} হিজরি (আনুমানিক)` };
}
const hijriToGregIso = (hy, hm, hd) => jdnToGreg(
  hd + Math.ceil(29.5 * (hm - 1)) + (hy - 1) * 354
  + Math.floor((3 + 11 * hy) / 30) + 1948440 - 1).iso;
const WEEKDAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
function convertDate(iso) {
  const p = parseDateStr(iso);
  if (!p) return null;
  const weekday = new Date(p.utc).getUTCDay();
  return { gregorian: p.iso, bangla: gregToBangla(p.y, p.m, p.d),
    hijri: gregToHijri(p.y, p.m, p.d), weekday, weekday_bn: WEEKDAYS_BN[weekday] };
}

// ---------- unit conversion ----------
const UNITS = {
  length: { base: 'm', units: {
    mm: [0.001, 'মিলিমিটার'], cm: [0.01, 'সেন্টিমিটার'], m: [1, 'মিটার'],
    km: [1000, 'কিলোমিটার'], inch: [0.0254, 'ইঞ্চি'], foot: [0.3048, 'ফুট'],
    feet: [0.3048, 'ফুট'], ft: [0.3048, 'ফুট'], yard: [0.9144, 'গজ'],
    mile: [1609.344, 'মাইল'], haat: [0.4572, 'হাত'] } },
  weight: { base: 'kg', units: {
    gram: [0.001, 'গ্রাম'], g: [0.001, 'গ্রাম'], kg: [1, 'কেজি'],
    ton: [1000, 'টন'], lb: [0.45359237, 'পাউন্ড'], pound: [0.45359237, 'পাউন্ড'],
    ounce: [0.028349523125, 'আউন্স'], mon: [37.3242, 'মণ'],
    seer: [0.9331, 'সের'], bhori: [0.0116638, 'ভরি'] } },
  area: { base: 'sqft', units: {
    sqft: [1, 'বর্গফুট'], sqm: [10.7639104, 'বর্গমিটার'],
    sqkm: [10763910.4, 'বর্গকিলোমিটার'], hectare: [107639.104, 'হেক্টর'],
    acre: [43560, 'একর'], shotangsho: [435.6, 'শতাংশ'], decimal: [435.6, 'শতাংশ'],
    katha: [720, 'কাঠা'], bigha: [14400, 'বিঘা'] } },
  land: { base: 'sqft', units: {
    shotangsho: [435.6, 'শতাংশ'], decimal: [435.6, 'শতাংশ'], cent: [435.6, 'শতাংশ'],
    katha: [720, 'কাঠা'], bigha: [14400, 'বিঘা'], acre: [43560, 'একর'],
    sqft: [1, 'বর্গফুট'], sqm: [10.7639104, 'বর্গমিটার'],
    gonda: [864, 'গণ্ডা'], kani: [17280, 'কানি'] } },
};

// ---------- RSS / sitemap (also used by index.mjs static routes) ----------
export function latestNewsPosts(q, limit = 50) {
  return q(`SELECT * FROM posts WHERE type='news' AND status='active'
    AND audience='public' ORDER BY id DESC LIMIT ?`, limit);
}
export function buildRssXml(q, origin) {
  const items = latestNewsPosts(q, 50).map((p) => {
    const title = p.headline || p.title || (p.body || '').slice(0, 120) || 'খবর';
    const desc = p.description || p.body || '';
    const pub = new Date(String(p.created_at).replace(' ', 'T') + 'Z');
    return `  <item>\n    <title>${escXml(title)}</title>\n`
      + `    <link>${escXml(origin)}/post/${p.id}</link>\n`
      + `    <guid isPermaLink="true">${escXml(origin)}/post/${p.id}</guid>\n`
      + `    <description>${escXml(desc)}</description>\n`
      + (p.category ? `    <category>${escXml(p.category)}</category>\n` : '')
      + `    <pubDate>${Number.isNaN(pub.getTime()) ? new Date().toUTCString() : pub.toUTCString()}</pubDate>\n  </item>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n`
    + `  <title>জাগো সীমান্ত — JAGO SIMANTA</title>\n  <link>${escXml(origin)}/</link>\n`
    + `  <description>সত্যের সন্ধানে, মানুষের পাশে।</description>\n  <language>bn</language>\n`
    + `${items}\n</channel>\n</rss>\n`;
}
export function buildSitemapXml(q, origin) {
  const urls = [{ loc: origin + '/', priority: '1.0' },
    ...latestNewsPosts(q, 500).map((p) => ({
      loc: `${origin}/post/${p.id}`, priority: '0.8',
      lastmod: String(p.created_at || '').slice(0, 10) }))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + urls.map((u) => `  <url><loc>${escXml(u.loc)}</loc>`
      + (u.lastmod ? `<lastmod>${escXml(u.lastmod)}</lastmod>` : '')
      + `<priority>${u.priority}</priority></url>`).join('\n')
    + `\n</urlset>\n`;
}
export const buildRobotsTxt = (origin) =>
  `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;

// Seeded original proverbs (own collection, labelled — not attributed to
// any outside source).
const PROVERB_SEED = [
  'ধীরে চললে পথ ফুরায়, তাড়াহুড়োয় পা পিছলায়।',
  'নিজের ঘর গুছিয়ে তারপর পরের উঠোনে ঝাড়ু দাও।',
  'কথা কম, কাজ বেশি — তাতেই মানুষ চেনা যায়।',
  'বীজ বুনলেই ফসল হয় না, যত্নও লাগে।',
  'নদীর পানি যেমন থামে না, সময়ও কারো জন্য থামে না।',
  'ছোট ছোট সঞ্চয়েই বড় বিপদ সামলানো যায়।',
  'মিথ্যা দিয়ে ঘর বাঁধলে ঝড়ে তা টেকে না।',
  'পড়শির সুখে হিংসা নয়, নিজের চেষ্টায় মন দাও।',
  'আজকের কাজ কালের জন্য ফেলে রাখলে কাজই পাহাড় হয়।',
  'সত্য কথা তিতা হলেও ওষুধের মতো কাজ করে।',
];
const FOREIGN_GUIDES = [
  { title: 'ই-পাসপোর্ট আবেদন', url: 'https://www.epassport.gov.bd',
    steps: ['epassport.gov.bd-তে অনলাইনে আবেদন ফরম পূরণ করুন',
      'ফি ব্যাংক/মোবাইল ব্যাংকিংয়ে জমা দিন',
      'নির্ধারিত তারিখে পাসপোর্ট অফিসে ছবি ও ফিঙ্গারপ্রিন্ট দিন',
      'ডেলিভারি স্লিপ অনুযায়ী পাসপোর্ট সংগ্রহ করুন'],
    note: 'সরকারি ওয়েবসাইট (বাহ্যিক লিংক) — ফি ও নিয়ম সেখানেই যাচাই করুন' },
  { title: 'বিদেশে চাকরি ও BMET রেজিস্ট্রেশন', url: 'https://www.bmet.gov.bd',
    steps: ['BMET-এর ওয়েবসাইটে বিদেশগামী কর্মী হিসেবে রেজিস্ট্রেশন করুন',
      'শুধু বৈধ রিক্রুটিং এজেন্সির মাধ্যমে যান — লাইসেন্স নম্বর যাচাই করুন',
      'চুক্তিপত্র (বেতন, কাজের ধরন, ছুটি) নিজে পড়ে সই করুন',
      'বহির্গমন ছাড়পত্র (clearance) নিয়ে তবেই রওনা দিন'],
    note: 'সরকারি ওয়েবসাইট (বাহ্যিক লিংক) — দালালের কথায় টাকা দেবেন না' },
  { title: 'প্রবাসী কল্যাণ ব্যাংক ও ঋণ', url: 'https://www.pkb.gov.bd',
    steps: ['বিদেশ যাওয়ার খরচের জন্য প্রবাসী কল্যাণ ব্যাংকে ঋণের খোঁজ নিন',
      'প্রয়োজনীয় কাগজপত্র ব্যাংকের ওয়েবসাইটে দেখুন'],
    note: 'সরকারি ব্যাংকের ওয়েবসাইট (বাহ্যিক লিংক)' },
  { title: 'ভিসা যাচাই সতর্কতা', url: 'https://www.bmet.gov.bd',
    steps: ['ভিসা পেলে সংশ্লিষ্ট দেশের দূতাবাস/অফিসিয়াল সাইটে যাচাই করুন',
      'ট্যুরিস্ট ভিসায় গিয়ে কাজ করা অবৈধ — ওয়ার্ক পারমিট ছাড়া যাবেন না',
      'পাসপোর্ট কারো কাছে জমা রাখবেন না'],
    note: 'সাধারণ সতর্কতা — চূড়ান্ত তথ্য সরকারি সূত্রে যাচাই করুন' },
];

export async function handlePhase10(ctx) {
  const { req, res, url, method, seg, body, me, ip, send, err, needAuth,
    q, one, run, notify, isStaff, rateLimited, S } = ctx;
  // Frontend alias paths (grouped views) → canonical roots above.
  const ALIAS = [
    [['accounts10', 'ledgers'], ['ledgers10']],
    [['accounts10', 'employees'], ['hr10', 'employees']],
    [['accounts10', 'customers'], ['crm10']],
    [['bazaar10', 'auctions'], ['auctions10']],
    [['bazaar10', 'groupbuys'], ['groupbuy10']],
    [['bazaar10', 'coupons'], ['coupons10']],
    [['bazaar10', 'referral'], ['referral10']],
    [['bazaar10', 'loyalty'], ['loyalty10']],
    [['life10', 'todos'], ['todo10']],
    [['life10', 'habits'], ['habits10']],
    [['life10', 'focus'], ['pomodoro10']],
    [['life10', 'health'], ['fitness10']],
    [['books10'], ['ebooks10']],
    [['jobs10', 'abroad'], ['foreignjobs10']],
    [['newsletter10', 'subscribers'], ['newsletter10']],
  ];
  for (const [from, to] of ALIAS) {
    if (from.every((s, i) => seg[i] === s)) {
      // /hr10/attendance|salary take employee_id in body (frontend puts it in path)
      if (to[0] === 'hr10' && /^\d+$/.test(seg[2] || '')
          && ['attendance', 'salary'].includes(seg[3])) {
        body.employee_id = Number(seg[2]);
        seg.splice(0, seg.length, 'hr10', seg[3]);
      } else if (to[0] === 'crm10' && /^\d+$/.test(seg[2] || '') && seg[3] === 'notes') {
        seg.splice(0, seg.length, 'crm10', seg[2]);
        if (body.note === undefined && body.text) body.note = body.text;
      } else if (to[0] === 'loyalty10' && /^\d+$/.test(seg[2] || '')
          && ['join', 'stamp'].includes(seg[3])) {
        seg.splice(0, seg.length, 'loyalty10',
          seg[3] === 'join' ? 'shops' : 'cards', seg[2], seg[3]);
      } else {
        seg.splice(0, from.length, ...to);
      }
      break;
    }
  }
  if (seg[0] === 'forms10' && ['code', 'shared'].includes(seg[1]) && seg[2])
    seg.splice(1, 1, 'public');
  const ROOTS = ['cal10', 'cards10', 'scan10', 'tools10', 'sheets10', 'forms10',
    'petitions10', 'todo10', 'habits10', 'pomodoro10', 'fitness10', 'ledgers10',
    'hr10', 'crm10', 'auctions10', 'groupbuy10', 'coupons10', 'referral10',
    'loyalty10', 'games10', 'ebooks10', 'fun10', 'foreignjobs10',
    'newsletter10', 'feed10', 'offline10'];
  if (!ROOTS.includes(seg[0])) return false;

  const param = (k) => (url.searchParams.get(k) || '').trim();
  const ok = (data, status = 200) => { send(res, status, data); return true; };
  const fail = (status, msg) => { err(res, status, msg); return true; };
  const idAt = (i) => (/^\d+$/.test(seg[i] || '') ? Number(seg[i]) : null);
  const num = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(toEnDigits(v).replace(/,/g, ''));
    return Number.isFinite(n) ? n : NaN;
  };
  const userName = (id) => (id ? (one('SELECT name FROM users WHERE id=?', id)?.name || '') : '');
  const uniqueCode = (table, col, prefix, len = 8) => {
    for (let i = 0; i < 20; i++) {
      const c = code(prefix, len);
      if (!one(`SELECT 1 x FROM ${table} WHERE ${col}=?`, c)) return c;
    }
    return code(prefix, len + 4);
  };
  const origin = `http://${req.headers.host || 'localhost'}`;
  const rawXml = (xml, type = 'application/rss+xml; charset=utf-8') => {
    res.writeHead(200, { 'Content-Type': type,
      'X-Content-Type-Options': 'nosniff' });
    res.end(xml);
    return true;
  };

  // ================= ১. ক্যালেন্ডার (বাংলা + হিজরি আনুমানিক) =================
  if (seg[0] === 'cal10' && seg[1] === 'convert' && method === 'GET') {
    const iso = param('date') || dhakaToday();
    const out = convertDate(iso);
    if (!out) return fail(400, 'সঠিক তারিখ দিন (YYYY-MM-DD)');
    return ok(out);
  }
  if (seg[0] === 'cal10' && seg[1] === 'month' && method === 'GET') {
    const today = parseDateStr(dhakaToday());
    const year = Number(param('year')) || today.y;
    const month = Number(param('month')) || today.m;
    if (year < 1900 || year > 2200 || month < 1 || month > 12)
      return fail(400, 'সঠিক বছর ও মাস দিন');
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = [];
    for (let d = 1; d <= count; d++) {
      const c = convertDate(isoOf(year, month, d));
      days.push({ date: c.gregorian, day: d, weekday: c.weekday,
        weekday_bn: c.weekday_bn, bangla: c.bangla, hijri: c.hijri,
        bangla_label: c.bangla.label, hijri_label: c.hijri.label });
    }
    return ok({ year, month, days, bangla_months: BANGLA_MONTHS,
      hijri_months: HIJRI_MONTHS, hijri_note: HIJRI_NOTE });
  }
  if (seg[0] === 'cal10' && seg[1] === 'events' && method === 'GET') {
    const todayIso = dhakaToday();
    const today = parseDateStr(todayIso);
    const items = [];
    const fixed = [
      ['শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস (২১ ফেব্রুয়ারি)', 2, 21],
      ['স্বাধীনতা দিবস (২৬ মার্চ)', 3, 26],
      ['পহেলা বৈশাখ (বাংলা নববর্ষ)', 4, 14],
      ['বিজয় দিবস (১৬ ডিসেম্বর)', 12, 16],
    ];
    for (const [name, m, d] of fixed) {
      let date = isoOf(today.y, m, d);
      if (date < todayIso) date = isoOf(today.y + 1, m, d);
      items.push({ name, date, approx: false, note: 'নির্দিষ্ট তারিখ' });
    }
    const hy = gregToHijri(today.y, today.m, today.d).year;
    const hijriEvents = [
      ['রমজান শুরু (১ রমজান)', 9, 1], ['ঈদুল ফিতর (১ শাওয়াল)', 10, 1],
      ['ঈদুল আজহা (১০ জিলহজ)', 12, 10],
    ];
    for (const [name, hm, hd] of hijriEvents) {
      let date = hijriToGregIso(hy, hm, hd);
      if (date < todayIso) date = hijriToGregIso(hy + 1, hm, hd);
      items.push({ name, date, approx: true, note: HIJRI_NOTE });
    }
    items.sort((a, b) => (a.date < b.date ? -1 : 1));
    return ok({ events: items,
      countdowns: items.map((e) => ({ ...e,
        days_left: daysBetweenIso(todayIso, e.date) })) });
  }

  // ================= ২. শুভেচ্ছা কার্ড =================
  if (seg[0] === 'cards10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const message = S(body.message, 2000), recipient = S(body.recipient, 200);
    if (!message && !recipient) return fail(400, 'কার্ডের বার্তা বা প্রাপকের নাম দিন');
    const r = run('INSERT INTO greeting_cards(owner_id,kind,recipient,message,template) VALUES(?,?,?,?,?)',
      me.id, S(body.kind, 40) || 'general', recipient, message, S(body.template, 80));
    return ok({ card: one('SELECT * FROM greeting_cards WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'cards10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ cards: q('SELECT * FROM greeting_cards WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id) });
  }

  // ================= ৩. স্ক্যানার রেকর্ড =================
  if (seg[0] === 'scan10' && seg[1] === 'lookup' && method === 'GET') {
    const codeValue = param('code');
    if (!codeValue) return fail(400, 'কোড দিন');
    return ok({ code: codeValue, found: false,
      note: 'বাইরের পণ্যের ডাটাবেস যুক্ত নেই — এই কোডের পণ্যের তথ্য এখানে পাওয়া যাবে না। কোডটি নিজের রেকর্ডে সংরক্ষণ করতে পারেন।' });
  }
  if (seg[0] === 'scan10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const kind = ['document', 'qr', 'barcode'].includes(body.kind) ? body.kind : 'document';
    if (!S(body.code, 1000) && !S(body.title, 300) && !S(body.image_url, 2000))
      return fail(400, 'স্ক্যানের কোড, শিরোনাম বা ছবি দিন');
    const r = run('INSERT INTO scan_records(owner_id,kind,code,title,image_url) VALUES(?,?,?,?,?)',
      me.id, kind, S(body.code, 1000), S(body.title, 300), S(body.image_url, 2000));
    return ok({ scan: one('SELECT * FROM scan_records WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'scan10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ scans: q('SELECT * FROM scan_records WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id) });
  }

  // ================= ৪. টুলস: একক রূপান্তর + ক্যালকুলেটর =================
  if (seg[0] === 'tools10' && seg[1] === 'convert' && method === 'GET') {
    const kind = param('kind'), from = param('from').toLowerCase(), to = param('to').toLowerCase();
    const value = num(param('value'));
    const table = UNITS[kind];
    if (!table) return fail(400, 'রূপান্তরের ধরন ঠিক নয় (length/weight/area/land)');
    if (!table.units[from] || !table.units[to])
      return fail(400, 'একক ঠিক নয় — ' + Object.keys(table.units).join(', '));
    if (value === null || Number.isNaN(value)) return fail(400, 'সঠিক সংখ্যা দিন');
    const result = round6((value * table.units[from][0]) / table.units[to][0]);
    return ok({ kind, value, from, to, result,
      from_label: table.units[from][1], to_label: table.units[to][1],
      label: `${toBnDigits(value)} ${table.units[from][1]} = ${toBnDigits(result)} ${table.units[to][1]}` });
  }
  if (seg[0] === 'tools10' && seg[1] === 'calc' && method === 'POST') {
    const kind = S(body.kind, 30);
    if (kind === 'age') {
      const dob = parseDateStr(body.dob || body.birth_date || '');
      const on = parseDateStr(body.on || body.date || dhakaToday());
      if (!dob || !on || on.utc < dob.utc) return fail(400, 'সঠিক জন্মতারিখ দিন');
      let years = on.y - dob.y, months = on.m - dob.m, days = on.d - dob.d;
      if (days < 0) {
        months--;
        days += new Date(Date.UTC(on.y, on.m - 1, 0)).getUTCDate();
      }
      if (months < 0) { years--; months += 12; }
      const totalDays = Math.round((on.utc - dob.utc) / 86400_000);
      return ok({ kind, dob: dob.iso, on: on.iso, years, months, days,
        total_days: totalDays,
        label: `বয়স ${toBnDigits(years)} বছর ${toBnDigits(months)} মাস ${toBnDigits(days)} দিন` });
    }
    if (kind === 'bmi') {
      const weight = num(body.weight_kg ?? body.weight);
      let heightM = num(body.height_m);
      if (heightM === null && num(body.height_cm) !== null) heightM = num(body.height_cm) / 100;
      if (heightM === null && num(body.height_ft) !== null)
        heightM = (num(body.height_ft) * 12 + (num(body.height_in) || 0)) * 0.0254;
      if (!weight || Number.isNaN(weight) || !heightM || Number.isNaN(heightM)
        || weight <= 0 || heightM <= 0) return fail(400, 'ওজন (কেজি) ও উচ্চতা দিন');
      const bmi = round2(weight / (heightM * heightM));
      const category = bmi < 18.5 ? 'কম ওজন' : bmi < 25 ? 'স্বাভাবিক'
        : bmi < 30 ? 'বেশি ওজন' : 'স্থূলতা';
      return ok({ kind, bmi, category, category_bn: category,
        label: `BMI ${toBnDigits(bmi)} — ${category}`,
        note: 'সাধারণ ধারণা মাত্র, চিকিৎসকের পরামর্শের বিকল্প নয়' });
    }
    if (kind === 'percent') {
      const value = num(body.value ?? body.amount);
      const percent = num(body.percent);
      const part = num(body.part), total = num(body.total);
      if (value !== null && percent !== null && !Number.isNaN(value) && !Number.isNaN(percent)) {
        const result = round2((value * percent) / 100);
        return ok({ kind, value, percent, result,
          label: `${toBnDigits(value)}-এর ${toBnDigits(percent)}% = ${toBnDigits(result)}` });
      }
      if (part !== null && total !== null && total !== 0
        && !Number.isNaN(part) && !Number.isNaN(total)) {
        const result = round2((part / total) * 100);
        return ok({ kind, part, total, result, percent: result,
          label: `${toBnDigits(part)} হলো ${toBnDigits(total)}-এর ${toBnDigits(result)}%` });
      }
      return fail(400, 'value ও percent, অথবা part ও total দিন');
    }
    if (kind === 'datediff') {
      const from = parseDateStr(body.from || body.start || '');
      const to = parseDateStr(body.to || body.end || dhakaToday());
      if (!from || !to) return fail(400, 'সঠিক তারিখ দিন (from, to)');
      const days = Math.round((to.utc - from.utc) / 86400_000);
      return ok({ kind, from: from.iso, to: to.iso, days,
        weeks: Math.floor(Math.abs(days) / 7),
        label: `${toBnDigits(Math.abs(days))} দিনের ব্যবধান` });
    }
    return fail(400, 'ক্যালকুলেটরের ধরন ঠিক নয় (age/bmi/percent/datediff)');
  }

  // ================= ৫ক. শিট (নিজের; শেয়ার কোডে পড়া যায়) =================
  const sheetOut = (s) => ({ ...s, cells: parseJson(s.cells, {}) });
  if (seg[0] === 'sheets10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const cells = (body.cells && typeof body.cells === 'object') ? body.cells : {};
    const r = run('INSERT INTO sheets10(owner_id,title,cells) VALUES(?,?,?)',
      me.id, S(body.title, 300) || 'নতুন শিট', JSON.stringify(cells));
    return ok({ sheet: sheetOut(one('SELECT * FROM sheets10 WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'sheets10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ sheets: q('SELECT * FROM sheets10 WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id).map(sheetOut) });
  }
  if (seg[0] === 'sheets10' && idAt(1) && !seg[2] && method === 'GET') {
    const sheet = one('SELECT * FROM sheets10 WHERE id=?', idAt(1));
    if (!sheet) return fail(404, 'শিট পাওয়া যায়নি');
    const shareCode = param('code');
    const allowed = (me && sheet.owner_id === me.id)
      || (sheet.share_code && shareCode && shareCode === sheet.share_code);
    if (!allowed) return fail(403, 'এই শিট দেখার অনুমতি নেই — মালিক বা সঠিক শেয়ার কোড লাগবে');
    return ok({ sheet: sheetOut(sheet) });
  }
  if (seg[0] === 'sheets10' && idAt(1) && !seg[2] && method === 'PATCH') {
    if (needAuth()) return true;
    const sheet = one('SELECT * FROM sheets10 WHERE id=?', idAt(1));
    if (!sheet) return fail(404, 'শিট পাওয়া যায়নি');
    if (sheet.owner_id !== me.id) return fail(403, 'শুধু শিটের মালিক বদলাতে পারবেন');
    const title = body.title !== undefined ? (S(body.title, 300) || sheet.title) : sheet.title;
    const cells = (body.cells && typeof body.cells === 'object')
      ? JSON.stringify(body.cells) : sheet.cells;
    run("UPDATE sheets10 SET title=?,cells=?,updated_at=datetime('now') WHERE id=?",
      title, cells, sheet.id);
    return ok({ sheet: sheetOut(one('SELECT * FROM sheets10 WHERE id=?', sheet.id)) });
  }
  if (seg[0] === 'sheets10' && idAt(1) && seg[2] === 'share' && method === 'POST') {
    if (needAuth()) return true;
    const sheet = one('SELECT * FROM sheets10 WHERE id=?', idAt(1));
    if (!sheet) return fail(404, 'শিট পাওয়া যায়নি');
    if (sheet.owner_id !== me.id) return fail(403, 'শুধু শিটের মালিক শেয়ার করতে পারবেন');
    let shareCode = sheet.share_code;
    if (!shareCode) {
      shareCode = uniqueCode('sheets10', 'share_code', 'SH', 10);
      run('UPDATE sheets10 SET share_code=? WHERE id=?', shareCode, sheet.id);
    }
    return ok({ share_code: shareCode, sheet_id: sheet.id });
  }

  // ================= ৫খ. ফর্ম (পাবলিক জমা, উত্তর শুধু মালিকের) =================
  const formOut = (f, withCount = false) => ({ ...f, fields: parseJson(f.fields, []),
    ...(withCount ? { response_count:
      one('SELECT COUNT(*) c FROM form10_responses WHERE form_id=?', f.id).c } : {}) });
  if (seg[0] === 'forms10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'ফর্মের শিরোনাম দিন');
    const fields = Array.isArray(body.fields) ? body.fields.slice(0, 50).map((f) => ({
      label: S(f?.label, 300), type: S(f?.type, 40) || 'text',
      options: Array.isArray(f?.options) ? f.options.map((o) => S(o, 200)).slice(0, 30) : [],
    })).filter((f) => f.label) : [];
    const formCode = uniqueCode('forms10', 'code', 'FM', 10);
    const r = run('INSERT INTO forms10(owner_id,title,description,fields,code) VALUES(?,?,?,?,?)',
      me.id, S(body.title, 300), S(body.description, 2000), JSON.stringify(fields), formCode);
    return ok({ form: formOut(one('SELECT * FROM forms10 WHERE id=?', Number(r.lastInsertRowid)), true) }, 201);
  }
  if (seg[0] === 'forms10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ forms: q('SELECT * FROM forms10 WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id)
      .map((f) => formOut(f, true)) });
  }
  if (seg[0] === 'forms10' && seg[1] === 'public' && seg[2] && !seg[3] && method === 'GET') {
    const form = one('SELECT * FROM forms10 WHERE code=?', S(seg[2], 40));
    if (!form) return fail(404, 'ফর্ম পাওয়া যায়নি');
    const { owner_id, ...pub } = formOut(form);
    return ok({ form: pub });
  }
  if (seg[0] === 'forms10' && seg[1] === 'public' && seg[2] && seg[3] === 'submit' && method === 'POST') {
    if (rateLimited(ip, 'form10-submit', 30, 60_000))
      return fail(429, 'অনেক বেশি জমা — একটু পরে চেষ্টা করুন');
    const form = one('SELECT * FROM forms10 WHERE code=?', S(seg[2], 40));
    if (!form) return fail(404, 'ফর্ম পাওয়া যায়নি');
    const answers = (body.answers && typeof body.answers === 'object') ? body.answers : null;
    if (!answers) return fail(400, 'উত্তর দিন');
    const ipHash = crypto.createHash('sha256').update(String(ip)).digest('hex').slice(0, 16);
    const r = run('INSERT INTO form10_responses(form_id,answers,ip_hash) VALUES(?,?,?)',
      form.id, JSON.stringify(answers), ipHash);
    notify(form.owner_id, me?.id || form.owner_id, 'form_response',
      `আপনার ফর্মে নতুন উত্তর এসেছে: ${form.title}`, form.id);
    return ok({ ok: true, response_id: Number(r.lastInsertRowid),
      message: 'ধন্যবাদ! আপনার উত্তর জমা হয়েছে।' }, 201);
  }
  if (seg[0] === 'forms10' && idAt(1) && seg[2] === 'responses' && method === 'GET') {
    if (needAuth()) return true;
    const form = one('SELECT * FROM forms10 WHERE id=?', idAt(1));
    if (!form) return fail(404, 'ফর্ম পাওয়া যায়নি');
    if (form.owner_id !== me.id) return fail(403, 'শুধু ফর্মের মালিক উত্তর দেখতে পারবেন');
    const responses = q('SELECT id,answers,created_at FROM form10_responses WHERE form_id=? ORDER BY id DESC LIMIT 500', form.id)
      .map((r) => ({ ...r, answers: parseJson(r.answers, {}) }));
    return ok({ form: formOut(form, true), responses });
  }

  // ================= ৫গ. পিটিশন =================
  const petitionOut = (p) => ({ ...p, author_name: userName(p.owner_id),
    signature_count: one('SELECT COUNT(*) c FROM petition10_signatures WHERE petition_id=?', p.id).c,
    my_signed: me ? !!one('SELECT 1 x FROM petition10_signatures WHERE petition_id=? AND user_id=?', p.id, me.id) : false });
  if (seg[0] === 'petitions10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'পিটিশনের শিরোনাম দিন');
    const r = run('INSERT INTO petitions10(owner_id,title,body,target) VALUES(?,?,?,?)',
      me.id, S(body.title, 300), S(body.body, 5000), S(body.target, 300));
    return ok({ petition: petitionOut(one('SELECT * FROM petitions10 WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'petitions10' && !seg[1] && method === 'GET') {
    return ok({ petitions: q('SELECT * FROM petitions10 ORDER BY id DESC LIMIT 100').map(petitionOut) });
  }
  if (seg[0] === 'petitions10' && idAt(1) && seg[2] === 'sign' && method === 'POST') {
    if (needAuth()) return true;
    const petition = one('SELECT * FROM petitions10 WHERE id=?', idAt(1));
    if (!petition) return fail(404, 'পিটিশন পাওয়া যায়নি');
    if (one('SELECT 1 x FROM petition10_signatures WHERE petition_id=? AND user_id=?', petition.id, me.id))
      return fail(409, 'আপনি ইতিমধ্যে সই করেছেন');
    run('INSERT INTO petition10_signatures(petition_id,user_id) VALUES(?,?)', petition.id, me.id);
    return ok({ petition: petitionOut(petition), signed: true });
  }

  // ================= ৬. টুডু / অভ্যাস / পোমোডোরো (নিজের) =================
  if (seg[0] === 'todo10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ todos: q('SELECT * FROM todo10 WHERE owner_id=? ORDER BY done ASC,id DESC LIMIT 200', me.id)
      .map((t) => ({ ...t, done: !!t.done })) });
  }
  if (seg[0] === 'todo10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500)) return fail(400, 'কাজের নাম দিন');
    const r = run('INSERT INTO todo10(owner_id,title,due_date,priority) VALUES(?,?,?,?)',
      me.id, S(body.title, 500), S(body.due_date, 20), S(body.priority, 30));
    const t = one('SELECT * FROM todo10 WHERE id=?', Number(r.lastInsertRowid));
    return ok({ todo: { ...t, done: !!t.done } }, 201);
  }
  if (seg[0] === 'todo10' && idAt(1) && method === 'PATCH') {
    if (needAuth()) return true;
    const t = one('SELECT * FROM todo10 WHERE id=? AND owner_id=?', idAt(1), me.id);
    if (!t) return fail(404, 'কাজ পাওয়া যায়নি');
    run("UPDATE todo10 SET title=?,done=?,due_date=?,updated_at=datetime('now') WHERE id=?",
      body.title !== undefined ? (S(body.title, 500) || t.title) : t.title,
      body.done !== undefined ? (body.done ? 1 : 0) : t.done,
      body.due_date !== undefined ? S(body.due_date, 20) : t.due_date, t.id);
    const u = one('SELECT * FROM todo10 WHERE id=?', t.id);
    return ok({ todo: { ...u, done: !!u.done } });
  }
  if (seg[0] === 'todo10' && idAt(1) && method === 'DELETE') {
    if (needAuth()) return true;
    const t = one('SELECT * FROM todo10 WHERE id=? AND owner_id=?', idAt(1), me.id);
    if (!t) return fail(404, 'কাজ পাওয়া যায়নি');
    run('DELETE FROM todo10 WHERE id=?', t.id);
    return ok({ ok: true });
  }
  const habitOut = (h) => {
    const checks = q('SELECT date FROM habit10_checks WHERE habit_id=? ORDER BY date DESC', h.id)
      .map((c) => c.date);
    const set = new Set(checks);
    const todayIso = dhakaToday();
    let streak = 0;
    let cursor = set.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
    while (set.has(cursor)) { streak++; cursor = addDaysIso(cursor, -1); }
    return { ...h, streak, today_done: set.has(todayIso),
      total_checks: checks.length, checks: checks.slice(0, 60) };
  };
  if (seg[0] === 'habits10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ habits: q('SELECT * FROM habits10 WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id).map(habitOut) });
  }
  if (seg[0] === 'habits10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'অভ্যাসের নাম দিন');
    const r = run('INSERT INTO habits10(owner_id,title) VALUES(?,?)', me.id, S(body.title, 300));
    return ok({ habit: habitOut(one('SELECT * FROM habits10 WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'habits10' && idAt(1) && seg[2] === 'check' && method === 'POST') {
    if (needAuth()) return true;
    const h = one('SELECT * FROM habits10 WHERE id=? AND owner_id=?', idAt(1), me.id);
    if (!h) return fail(404, 'অভ্যাস পাওয়া যায়নি');
    const date = parseDateStr(body.date || dhakaToday());
    if (!date) return fail(400, 'সঠিক তারিখ দিন');
    const existing = one('SELECT 1 x FROM habit10_checks WHERE habit_id=? AND date=?', h.id, date.iso);
    if (existing) run('DELETE FROM habit10_checks WHERE habit_id=? AND date=?', h.id, date.iso);
    else run('INSERT INTO habit10_checks(habit_id,user_id,date) VALUES(?,?,?)', h.id, me.id, date.iso);
    return ok({ habit: habitOut(h), checked: !existing, date: date.iso });
  }
  if (seg[0] === 'pomodoro10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const minutes = Math.round(num(body.minutes) || 25);
    if (minutes < 1 || minutes > 600) return fail(400, 'মিনিট ১–৬০০-এর মধ্যে দিন');
    const r = run('INSERT INTO pomodoro10(owner_id,minutes,label,date) VALUES(?,?,?,?)',
      me.id, minutes, S(body.label, 300), dhakaToday());
    return ok({ session: one('SELECT * FROM pomodoro10 WHERE id=?', Number(r.lastInsertRowid)),
      pomodoro: one('SELECT * FROM pomodoro10 WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'pomodoro10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const sessions = q('SELECT * FROM pomodoro10 WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id);
    const totalToday = one('SELECT COALESCE(SUM(minutes),0) s,COUNT(*) c FROM pomodoro10 WHERE owner_id=? AND date=?',
      me.id, dhakaToday());
    return ok({ sessions, pomodoros: sessions,
      total_today: totalToday.s, sessions_today: totalToday.c });
  }

  // ================= ৭. ফিটনেস (সম্পূর্ণ ব্যক্তিগত) =================
  if (seg[0] === 'fitness10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!['water', 'sleep', 'mood', 'weight'].includes(body.kind))
      return fail(400, 'ধরন ঠিক নয় (water/sleep/mood/weight)');
    const value = num(body.value);
    if (value === null || Number.isNaN(value)) return fail(400, 'সঠিক সংখ্যা দিন');
    const date = body.date ? parseDateStr(body.date) : parseDateStr(dhakaToday());
    if (!date) return fail(400, 'সঠিক তারিখ দিন');
    const r = run('INSERT INTO fitness10_entries(owner_id,kind,value,note,date) VALUES(?,?,?,?,?)',
      me.id, body.kind, value, S(body.note, 500), date.iso);
    return ok({ entry: one('SELECT * FROM fitness10_entries WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'fitness10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const kind = param('kind');
    const entries = kind
      ? q('SELECT * FROM fitness10_entries WHERE owner_id=? AND kind=? ORDER BY date DESC,id DESC LIMIT 200', me.id, kind)
      : q('SELECT * FROM fitness10_entries WHERE owner_id=? ORDER BY date DESC,id DESC LIMIT 200', me.id);
    const summary = {};
    for (const k of ['water', 'sleep', 'mood', 'weight']) {
      const rows = q('SELECT value,date FROM fitness10_entries WHERE owner_id=? AND kind=? ORDER BY date DESC,id DESC', me.id, k);
      const todayRows = rows.filter((r) => r.date === dhakaToday());
      summary[k] = { count: rows.length,
        latest: rows[0]?.value ?? null, latest_date: rows[0]?.date || '',
        today_total: round2(todayRows.reduce((a, r) => a + r.value, 0)),
        average: rows.length ? round2(rows.reduce((a, r) => a + r.value, 0) / rows.length) : null };
    }
    return ok({ entries, summary });
  }

  // ================= ৮. স্বচ্ছ হিসাব খাতা (মসজিদ/ক্লাব/সমিতি) =================
  // Member-only transparency: non-members — including admins — get 403.
  const ledgerMember = (ledgerId, userId) => userId
    ? one('SELECT * FROM ledger10_members WHERE ledger_id=? AND user_id=?', ledgerId, userId)
    : null;
  const ledgerOut = (l) => ({ ...l, treasurer_name: userName(l.treasurer_id),
    member_count: one('SELECT COUNT(*) c FROM ledger10_members WHERE ledger_id=?', l.id).c,
    my_role: me ? (ledgerMember(l.id, me.id)?.role || '') : '' });
  if (seg[0] === 'ledgers10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'খাতার নাম দিন');
    const kind = ['mosque', 'club', 'society'].includes(body.kind) ? body.kind : 'society';
    const r = run('INSERT INTO ledgers10(treasurer_id,kind,name,description) VALUES(?,?,?,?)',
      me.id, kind, S(body.name, 300), S(body.description, 2000));
    const ledgerId = Number(r.lastInsertRowid);
    run("INSERT INTO ledger10_members(ledger_id,user_id,role) VALUES(?,?,'treasurer')", ledgerId, me.id);
    return ok({ ledger: ledgerOut(one('SELECT * FROM ledgers10 WHERE id=?', ledgerId)) }, 201);
  }
  if (seg[0] === 'ledgers10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const rows = q(`SELECT l.* FROM ledgers10 l JOIN ledger10_members m
      ON m.ledger_id=l.id AND m.user_id=? ORDER BY l.id DESC`, me.id);
    return ok({ ledgers: rows.map(ledgerOut) });
  }
  if (seg[0] === 'ledgers10' && idAt(1) && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const ledger = one('SELECT * FROM ledgers10 WHERE id=?', idAt(1));
    if (!ledger) return fail(404, 'খাতা পাওয়া যায়নি');
    if (!ledgerMember(ledger.id, me.id))
      return fail(403, 'শুধু এই খাতার সদস্যরা হিসাব দেখতে পারবেন');
    const members = q(`SELECT m.ledger_id,m.user_id,m.role,m.joined_at,u.name,u.email
      FROM ledger10_members m JOIN users u ON u.id=m.user_id
      WHERE m.ledger_id=? ORDER BY m.role='treasurer' DESC,u.name`, ledger.id);
    const entries = q('SELECT * FROM ledger10_entries WHERE ledger_id=? ORDER BY date DESC,id DESC LIMIT 500', ledger.id);
    const dues = q(`SELECT d.*,u.name member_name FROM ledger10_dues d
      JOIN users u ON u.id=d.member_user_id WHERE d.ledger_id=? ORDER BY d.id DESC LIMIT 500`, ledger.id)
      .map((d) => ({ ...d, paid: !!d.paid }));
    const income = round2(entries.filter((e) => e.kind === 'income')
      .reduce((a, e) => a + e.amount, 0));
    const expense = round2(entries.filter((e) => e.kind === 'expense')
      .reduce((a, e) => a + e.amount, 0));
    const byMonth = {};
    for (const e of entries) {
      const key = String(e.date || e.created_at || '').slice(0, 7) || 'অজানা';
      byMonth[key] = byMonth[key] || { month: key, income: 0, expense: 0, balance: 0 };
      byMonth[key][e.kind] = round2(byMonth[key][e.kind] + e.amount);
      byMonth[key].balance = round2(byMonth[key].income - byMonth[key].expense);
    }
    return ok({ ledger: ledgerOut(ledger), members, entries, dues,
      report: { income, expense, balance: round2(income - expense),
        by_month: Object.values(byMonth).sort((a, b) => (a.month < b.month ? 1 : -1)) } });
  }
  if (seg[0] === 'ledgers10' && idAt(1) && seg[2] === 'members' && method === 'POST') {
    if (needAuth()) return true;
    const ledger = one('SELECT * FROM ledgers10 WHERE id=?', idAt(1));
    if (!ledger) return fail(404, 'খাতা পাওয়া যায়নি');
    if (ledger.treasurer_id !== me.id) return fail(403, 'শুধু কোষাধ্যক্ষ সদস্য যোগ করতে পারবেন');
    const target = body.user_id
      ? one('SELECT * FROM users WHERE id=?', Number(body.user_id))
      : (S(body.email, 300)
        ? one('SELECT * FROM users WHERE lower(email)=lower(?)', S(body.email, 300)) : null);
    if (!target) return fail(404, 'এই ইমেইল/আইডির ব্যবহারকারী পাওয়া যায়নি — আগে তাকে অ্যাকাউন্ট খুলতে হবে');
    const role = ['treasurer', 'member', 'viewer'].includes(body.role) ? body.role : 'member';
    run(`INSERT INTO ledger10_members(ledger_id,user_id,role) VALUES(?,?,?)
      ON CONFLICT(ledger_id,user_id) DO UPDATE SET role=excluded.role`,
      ledger.id, target.id, role);
    notify(target.id, me.id, 'ledger', `আপনাকে "${ledger.name}" হিসাব খাতায় সদস্য করা হয়েছে`, ledger.id);
    return ok({ member: { ledger_id: ledger.id, user_id: target.id,
      name: target.name, email: target.email, role } }, 201);
  }
  if (seg[0] === 'ledgers10' && idAt(1) && seg[2] === 'entries' && method === 'POST') {
    if (needAuth()) return true;
    const ledger = one('SELECT * FROM ledgers10 WHERE id=?', idAt(1));
    if (!ledger) return fail(404, 'খাতা পাওয়া যায়নি');
    if (ledger.treasurer_id !== me.id) return fail(403, 'শুধু কোষাধ্যক্ষ হিসাব লিখতে পারবেন');
    if (!['income', 'expense'].includes(body.kind)) return fail(400, 'ধরন ঠিক নয় (income/expense)');
    const amount = num(body.amount);
    if (amount === null || Number.isNaN(amount) || amount <= 0)
      return fail(400, 'সঠিক পরিমাণ দিন');
    const date = body.date ? parseDateStr(body.date) : parseDateStr(dhakaToday());
    if (!date) return fail(400, 'সঠিক তারিখ দিন');
    const r = run('INSERT INTO ledger10_entries(ledger_id,kind,amount,category,note,date,created_by) VALUES(?,?,?,?,?,?,?)',
      ledger.id, body.kind, amount, S(body.category, 200), S(body.note, 1000), date.iso, me.id);
    return ok({ entry: one('SELECT * FROM ledger10_entries WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'ledgers10' && idAt(1) && seg[2] === 'dues' && !seg[3] && method === 'POST') {
    if (needAuth()) return true;
    const ledger = one('SELECT * FROM ledgers10 WHERE id=?', idAt(1));
    if (!ledger) return fail(404, 'খাতা পাওয়া যায়নি');
    if (ledger.treasurer_id !== me.id) return fail(403, 'শুধু কোষাধ্যক্ষ চাঁদা লিখতে পারবেন');
    const memberId = Number(body.member_user_id || body.user_id);
    if (!memberId || !ledgerMember(ledger.id, memberId))
      return fail(400, 'চাঁদার সদস্য এই খাতার সদস্য নন');
    const amount = num(body.amount);
    if (amount === null || Number.isNaN(amount) || amount < 0) return fail(400, 'সঠিক পরিমাণ দিন');
    const r = run('INSERT INTO ledger10_dues(ledger_id,member_user_id,amount,month,paid) VALUES(?,?,?,?,?)',
      ledger.id, memberId, amount, S(body.month, 20), body.paid ? 1 : 0);
    const due = one('SELECT * FROM ledger10_dues WHERE id=?', Number(r.lastInsertRowid));
    return ok({ due: { ...due, paid: !!due.paid, member_name: userName(memberId) } }, 201);
  }
  if (seg[0] === 'ledgers10' && idAt(1) && seg[2] === 'dues' && idAt(3) && method === 'PATCH') {
    if (needAuth()) return true;
    const ledger = one('SELECT * FROM ledgers10 WHERE id=?', idAt(1));
    if (!ledger) return fail(404, 'খাতা পাওয়া যায়নি');
    if (ledger.treasurer_id !== me.id) return fail(403, 'শুধু কোষাধ্যক্ষ চাঁদার অবস্থা বদলাতে পারবেন');
    const due = one('SELECT * FROM ledger10_dues WHERE id=? AND ledger_id=?', idAt(3), ledger.id);
    if (!due) return fail(404, 'চাঁদার রেকর্ড পাওয়া যায়নি');
    run("UPDATE ledger10_dues SET paid=?,updated_at=datetime('now') WHERE id=?",
      body.paid ? 1 : 0, due.id);
    const u = one('SELECT * FROM ledger10_dues WHERE id=?', due.id);
    return ok({ due: { ...u, paid: !!u.paid, member_name: userName(u.member_user_id) } });
  }

  // ================= ৯ক. HR (মালিকের ব্যক্তিগত) =================
  const employeeOut = (e) => ({ ...e, role: e.position });
  if (seg[0] === 'hr10' && seg[1] === 'employees' && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'কর্মচারীর নাম দিন');
    const r = run('INSERT INTO hr10_employees(owner_id,name,position,phone,email,salary,joined_at) VALUES(?,?,?,?,?,?,?)',
      me.id, S(body.name, 300), S(body.position || body.role, 200), S(body.phone, 60),
      S(body.email, 300), num(body.salary) || 0, S(body.joined_at, 20));
    return ok({ employee: employeeOut(one('SELECT * FROM hr10_employees WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'hr10' && seg[1] === 'employees' && method === 'GET') {
    if (needAuth()) return true;
    return ok({ employees: q('SELECT * FROM hr10_employees WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id).map(employeeOut) });
  }
  if (seg[0] === 'hr10' && seg[1] === 'attendance' && method === 'POST') {
    if (needAuth()) return true;
    const emp = one('SELECT * FROM hr10_employees WHERE id=? AND owner_id=?',
      Number(body.employee_id), me.id);
    if (!emp) return fail(404, 'কর্মচারী পাওয়া যায়নি');
    const date = body.date ? parseDateStr(body.date) : parseDateStr(dhakaToday());
    if (!date) return fail(400, 'সঠিক তারিখ দিন');
    const status = ['present', 'absent', 'leave', 'half'].includes(body.status)
      ? body.status : 'present';
    run(`INSERT INTO hr10_attendance(owner_id,employee_id,date,status) VALUES(?,?,?,?)
      ON CONFLICT(employee_id,date) DO UPDATE SET status=excluded.status`,
      me.id, emp.id, date.iso, status);
    return ok({ attendance: one('SELECT * FROM hr10_attendance WHERE employee_id=? AND date=?', emp.id, date.iso) }, 201);
  }
  if (seg[0] === 'hr10' && seg[1] === 'salary' && method === 'POST') {
    if (needAuth()) return true;
    const emp = one('SELECT * FROM hr10_employees WHERE id=? AND owner_id=?',
      Number(body.employee_id), me.id);
    if (!emp) return fail(404, 'কর্মচারী পাওয়া যায়নি');
    if (!/^\d{4}-\d{2}$/.test(S(body.month, 20))) return fail(400, 'মাস দিন (YYYY-MM)');
    const amount = num(body.amount) ?? emp.salary;
    if (Number.isNaN(amount) || amount < 0) return fail(400, 'সঠিক পরিমাণ দিন');
    run(`INSERT INTO hr10_salaries(owner_id,employee_id,month,amount,paid) VALUES(?,?,?,?,?)
      ON CONFLICT(employee_id,month) DO UPDATE SET amount=excluded.amount,
      paid=excluded.paid,updated_at=datetime('now')`,
      me.id, emp.id, S(body.month, 20), amount, body.paid ? 1 : 0);
    const sal = one('SELECT * FROM hr10_salaries WHERE employee_id=? AND month=?', emp.id, S(body.month, 20));
    return ok({ salary: { ...sal, paid: !!sal.paid, employee_name: emp.name } }, 201);
  }
  if (seg[0] === 'hr10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const employees = q('SELECT * FROM hr10_employees WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id).map(employeeOut);
    const attendance = q(`SELECT a.*,e.name employee_name FROM hr10_attendance a
      JOIN hr10_employees e ON e.id=a.employee_id WHERE a.owner_id=?
      ORDER BY a.date DESC,a.id DESC LIMIT 300`, me.id);
    const salaries = q(`SELECT s.*,e.name employee_name FROM hr10_salaries s
      JOIN hr10_employees e ON e.id=s.employee_id WHERE s.owner_id=?
      ORDER BY s.month DESC,s.id DESC LIMIT 300`, me.id)
      .map((s) => ({ ...s, paid: !!s.paid }));
    const todayIso = dhakaToday();
    return ok({ employees, attendance, salaries,
      summary: { employee_count: employees.length,
        present_today: attendance.filter((a) => a.date === todayIso && a.status === 'present').length,
        monthly_salary_total: round2(employees.reduce((a, e) => a + (e.salary || 0), 0)),
        salary_paid_total: round2(salaries.filter((s) => s.paid).reduce((a, s) => a + s.amount, 0)),
        salary_due_total: round2(salaries.filter((s) => !s.paid).reduce((a, s) => a + s.amount, 0)) } });
  }

  // ================= ৯খ. CRM (মালিকের ব্যক্তিগত) =================
  if (seg[0] === 'crm10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'নাম দিন');
    const r = run('INSERT INTO crm10_contacts(owner_id,name,phone,email,note,follow_up,status) VALUES(?,?,?,?,?,?,?)',
      me.id, S(body.name, 300), S(body.phone, 60), S(body.email, 300),
      S(body.note, 2000), S(body.follow_up, 40), S(body.status, 40) || 'new');
    return ok({ contact: one('SELECT * FROM crm10_contacts WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'crm10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ contacts: q('SELECT * FROM crm10_contacts WHERE owner_id=? ORDER BY id DESC LIMIT 300', me.id) });
  }
  if (seg[0] === 'crm10' && idAt(1) && method === 'PATCH') {
    if (needAuth()) return true;
    const c = one('SELECT * FROM crm10_contacts WHERE id=? AND owner_id=?', idAt(1), me.id);
    if (!c) return fail(404, 'যোগাযোগ পাওয়া যায়নি');
    run(`UPDATE crm10_contacts SET name=?,phone=?,email=?,note=?,follow_up=?,status=?,
      updated_at=datetime('now') WHERE id=?`,
      body.name !== undefined ? (S(body.name, 300) || c.name) : c.name,
      body.phone !== undefined ? S(body.phone, 60) : c.phone,
      body.email !== undefined ? S(body.email, 300) : c.email,
      body.note !== undefined ? S(body.note, 2000) : c.note,
      body.follow_up !== undefined ? S(body.follow_up, 40) : c.follow_up,
      body.status !== undefined ? (S(body.status, 40) || c.status) : c.status, c.id);
    return ok({ contact: one('SELECT * FROM crm10_contacts WHERE id=?', c.id) });
  }
  if (seg[0] === 'crm10' && idAt(1) && method === 'DELETE') {
    if (needAuth()) return true;
    const c = one('SELECT * FROM crm10_contacts WHERE id=? AND owner_id=?', idAt(1), me.id);
    if (!c) return fail(404, 'যোগাযোগ পাওয়া যায়নি');
    run('DELETE FROM crm10_contacts WHERE id=?', c.id);
    return ok({ ok: true });
  }

  // ================= ১০ক. নিলাম =================
  const auctionOut = (a) => {
    const top = one(`SELECT b.*,u.name bidder_name FROM auction10_bids b
      JOIN users u ON u.id=b.bidder_id WHERE b.auction_id=?
      ORDER BY b.amount DESC,b.id ASC LIMIT 1`, a.id);
    const ended = new Date(a.ends_at).getTime() <= Date.now();
    const current = top ? top.amount : a.start_price;
    return { ...a, seller_name: userName(a.seller_id),
      status: ended ? 'ended' : 'open', current_price: current,
      next_min_bid: round2(current + (top ? a.min_increment : 0)),
      bid_count: one('SELECT COUNT(*) c FROM auction10_bids WHERE auction_id=?', a.id).c,
      highest_bidder_id: top?.bidder_id || null,
      winner: ended && top ? { user_id: top.bidder_id, name: top.bidder_name,
        amount: top.amount } : null,
      winner_id: ended && top ? top.bidder_id : null,
      winner_name: ended && top ? top.bidder_name : '' };
  };
  if (seg[0] === 'auctions10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'নিলামের শিরোনাম দিন');
    const startPrice = num(body.start_price);
    const minIncrement = num(body.min_increment) ?? 1;
    const endsAt = S(body.ends_at, 60);
    if (startPrice === null || Number.isNaN(startPrice) || startPrice < 0)
      return fail(400, 'শুরুর দাম দিন');
    if (Number.isNaN(minIncrement) || minIncrement <= 0)
      return fail(400, 'সর্বনিম্ন বাড়তি পরিমাণ ঠিক নয়');
    if (!endsAt || Number.isNaN(new Date(endsAt).getTime()))
      return fail(400, 'নিলাম শেষের সময় দিন');
    const r = run('INSERT INTO auctions10(seller_id,title,description,image_url,start_price,min_increment,ends_at) VALUES(?,?,?,?,?,?,?)',
      me.id, S(body.title, 300), S(body.description, 3000), S(body.image_url, 2000),
      startPrice, minIncrement, new Date(endsAt).toISOString());
    return ok({ auction: auctionOut(one('SELECT * FROM auctions10 WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'auctions10' && !seg[1] && method === 'GET') {
    return ok({ auctions: q('SELECT * FROM auctions10 ORDER BY id DESC LIMIT 100').map(auctionOut) });
  }
  if (seg[0] === 'auctions10' && idAt(1) && seg[2] === 'bid' && method === 'POST') {
    if (needAuth()) return true;
    const auction = one('SELECT * FROM auctions10 WHERE id=?', idAt(1));
    if (!auction) return fail(404, 'নিলাম পাওয়া যায়নি');
    if (auction.seller_id === me.id) return fail(403, 'নিজের নিলামে নিজে দাম হাঁকতে পারবেন না');
    if (new Date(auction.ends_at).getTime() <= Date.now())
      return fail(409, 'নিলামের সময় শেষ হয়ে গেছে');
    const amount = num(body.amount);
    if (amount === null || Number.isNaN(amount)) return fail(400, 'সঠিক দাম দিন');
    const current = auctionOut(auction);
    const minimum = current.bid_count
      ? current.current_price + auction.min_increment : auction.start_price;
    if (amount < minimum)
      return fail(400, `কমপক্ষে ${toBnDigits(round2(minimum))} টাকা দাম হাঁকতে হবে`);
    const r = run('INSERT INTO auction10_bids(auction_id,bidder_id,amount) VALUES(?,?,?)',
      auction.id, me.id, amount);
    notify(auction.seller_id, me.id, 'auction_bid',
      `আপনার নিলামে নতুন দাম উঠেছে: ${auction.title} — ${amount} টাকা`, auction.id);
    return ok({ bid: one('SELECT * FROM auction10_bids WHERE id=?', Number(r.lastInsertRowid)),
      auction: auctionOut(auction) }, 201);
  }

  // ================= ১০খ. গ্রুপ কেনাকাটা =================
  const groupbuyOut = (g) => {
    const joined = one('SELECT COUNT(*) c FROM groupbuy10_joins WHERE groupbuy_id=?', g.id).c;
    const ended = g.ends_at && new Date(g.ends_at).getTime() <= Date.now();
    return { ...g, owner_name: userName(g.owner_id), joined_count: joined,
      target_reached: joined >= g.target_count,
      status: ended ? 'ended' : 'open',
      my_joined: me ? !!one('SELECT 1 x FROM groupbuy10_joins WHERE groupbuy_id=? AND user_id=?', g.id, me.id) : false };
  };
  if (seg[0] === 'groupbuy10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'শিরোনাম দিন');
    const price = num(body.price) ?? 0;
    const target = Math.round(num(body.target_count) || 1);
    if (Number.isNaN(price) || price < 0 || target < 1)
      return fail(400, 'দাম ও লক্ষ্য সংখ্যা ঠিক নয়');
    const endsAt = S(body.ends_at, 60);
    if (endsAt && Number.isNaN(new Date(endsAt).getTime()))
      return fail(400, 'শেষের সময় ঠিক নয়');
    const r = run('INSERT INTO groupbuy10(owner_id,title,description,image_url,price,target_count,ends_at) VALUES(?,?,?,?,?,?,?)',
      me.id, S(body.title, 300), S(body.description, 3000), S(body.image_url, 2000),
      price, target, endsAt ? new Date(endsAt).toISOString() : '');
    return ok({ groupbuy: groupbuyOut(one('SELECT * FROM groupbuy10 WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'groupbuy10' && !seg[1] && method === 'GET') {
    return ok({ groupbuys: q('SELECT * FROM groupbuy10 ORDER BY id DESC LIMIT 100').map(groupbuyOut),
      items: q('SELECT * FROM groupbuy10 ORDER BY id DESC LIMIT 100').map(groupbuyOut) });
  }
  if (seg[0] === 'groupbuy10' && idAt(1) && seg[2] === 'join' && method === 'POST') {
    if (needAuth()) return true;
    const g = one('SELECT * FROM groupbuy10 WHERE id=?', idAt(1));
    if (!g) return fail(404, 'গ্রুপ কেনাকাটা পাওয়া যায়নি');
    if (g.ends_at && new Date(g.ends_at).getTime() <= Date.now())
      return fail(409, 'সময় শেষ হয়ে গেছে');
    if (one('SELECT 1 x FROM groupbuy10_joins WHERE groupbuy_id=? AND user_id=?', g.id, me.id))
      return fail(409, 'আপনি ইতিমধ্যে যোগ দিয়েছেন');
    run('INSERT INTO groupbuy10_joins(groupbuy_id,user_id) VALUES(?,?)', g.id, me.id);
    return ok({ groupbuy: groupbuyOut(g), joined: true });
  }

  // ================= ১০গ. কুপন =================
  const couponOut = (c) => {
    const discountNum = Number(c.discount);
    return { ...c, shop_owner_name: userName(c.shop_owner_id),
      discount: c.discount !== '' && Number.isFinite(discountNum) ? discountNum : c.discount,
      expired: !!(c.expires_at && new Date(c.expires_at).getTime() <= Date.now()),
      redeemed_count: one('SELECT COUNT(*) c FROM coupon10_redemptions WHERE coupon_id=?', c.id).c,
      my_redeemed: me ? !!one('SELECT 1 x FROM coupon10_redemptions WHERE coupon_id=? AND user_id=?', c.id, me.id) : false };
  };
  if (seg[0] === 'coupons10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.code, 60) || !S(body.title, 300)) return fail(400, 'কুপন কোড ও শিরোনাম দিন');
    const couponCode = S(body.code, 60).toUpperCase();
    if (one('SELECT 1 x FROM coupons10 WHERE upper(code)=?', couponCode))
      return fail(409, 'এই কোডের কুপন ইতিমধ্যে আছে');
    const expiresAt = S(body.expires_at, 60);
    if (expiresAt && Number.isNaN(new Date(expiresAt).getTime()))
      return fail(400, 'মেয়াদ শেষের তারিখ ঠিক নয়');
    const r = run('INSERT INTO coupons10(shop_owner_id,code,title,shop_name,discount,expires_at) VALUES(?,?,?,?,?,?)',
      me.id, couponCode, S(body.title, 300), S(body.shop_name, 200),
      S(body.discount, 100), expiresAt ? new Date(expiresAt).toISOString() : '');
    return ok({ coupon: couponOut(one('SELECT * FROM coupons10 WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'coupons10' && !seg[1] && method === 'GET') {
    const rows = q('SELECT * FROM coupons10 ORDER BY id DESC LIMIT 100').map(couponOut)
      .filter((c) => !c.expired);
    return ok({ coupons: rows });
  }
  if (seg[0] === 'coupons10' && seg[1] === 'redeem' && method === 'POST') {
    if (needAuth()) return true;
    const coupon = one('SELECT * FROM coupons10 WHERE upper(code)=upper(?)', S(body.code, 60));
    if (!coupon) return fail(404, 'কুপন পাওয়া যায়নি');
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now())
      return fail(409, 'কুপনের মেয়াদ শেষ');
    if (one('SELECT 1 x FROM coupon10_redemptions WHERE coupon_id=? AND user_id=?', coupon.id, me.id))
      return fail(409, 'আপনি এই কুপন ইতিমধ্যে ব্যবহার করেছেন');
    const r = run('INSERT INTO coupon10_redemptions(coupon_id,user_id) VALUES(?,?)', coupon.id, me.id);
    return ok({ redemption: one('SELECT * FROM coupon10_redemptions WHERE id=?', Number(r.lastInsertRowid)),
      coupon: couponOut(coupon) }, 201);
  }

  // ================= ১১ক. রেফারেল পয়েন্ট (টাকার মূল্য নেই) =================
  const referralRow = (userId) => {
    let row = one('SELECT * FROM referral10_codes WHERE user_id=?', userId);
    if (!row) {
      const referralCode = uniqueCode('referral10_codes', 'code', 'JS', 8);
      run('INSERT INTO referral10_codes(user_id,code,points) VALUES(?,?,0)', userId, referralCode);
      row = one('SELECT * FROM referral10_codes WHERE user_id=?', userId);
    }
    return row;
  };
  if (seg[0] === 'referral10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const row = referralRow(me.id);
    return ok({ my_code: row.code, code: row.code, my_points: row.points,
      points: row.points,
      invited_count: one('SELECT COUNT(*) c FROM referral10_uses WHERE inviter_id=?', me.id).c,
      applied: !!one('SELECT 1 x FROM referral10_uses WHERE invitee_id=?', me.id),
      note: 'টাকার মূল্য নেই' });
  }
  if (seg[0] === 'referral10' && seg[1] === 'apply' && method === 'POST') {
    if (needAuth()) return true;
    const target = one('SELECT * FROM referral10_codes WHERE upper(code)=upper(?)', S(body.code, 40));
    if (!target) return fail(404, 'রেফারেল কোড পাওয়া যায়নি');
    if (target.user_id === me.id) return fail(400, 'নিজের কোড নিজে ব্যবহার করা যাবে না');
    if (one('SELECT 1 x FROM referral10_uses WHERE invitee_id=?', me.id))
      return fail(409, 'আপনি ইতিমধ্যে একটি রেফারেল কোড ব্যবহার করেছেন');
    referralRow(me.id);
    run('INSERT INTO referral10_uses(invitee_id,inviter_id,code) VALUES(?,?,?)',
      me.id, target.user_id, target.code);
    run('UPDATE referral10_codes SET points=points+50 WHERE user_id IN (?,?)',
      me.id, target.user_id);
    notify(target.user_id, me.id, 'referral',
      'আপনার রেফারেল কোড ব্যবহার হয়েছে — ৫০ পয়েন্ট যোগ হয়েছে (টাকার মূল্য নেই)', null);
    const mine = one('SELECT * FROM referral10_codes WHERE user_id=?', me.id);
    return ok({ ok: true, my_code: mine.code, my_points: mine.points,
      points_added: 50, note: 'টাকার মূল্য নেই' });
  }

  // ================= ১১খ. লয়্যালটি স্ট্যাম্প কার্ড =================
  const loyaltyCardOut = (card) => {
    const shop = one('SELECT * FROM loyalty10_shops WHERE id=?', card.shop_id);
    return { ...card, shop_name: shop?.shop_name || '', reward: shop?.reward || '',
      shop_owner_id: shop?.owner_id || null,
      customer_name: userName(card.customer_id),
      reward_ready: card.stamps >= 10 };
  };
  if (seg[0] === 'loyalty10' && seg[1] === 'shops' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.shop_name, 300)) return fail(400, 'দোকানের নাম দিন');
    const r = run('INSERT INTO loyalty10_shops(owner_id,shop_name,reward) VALUES(?,?,?)',
      me.id, S(body.shop_name, 300), S(body.reward, 500));
    const shop = one('SELECT * FROM loyalty10_shops WHERE id=?', Number(r.lastInsertRowid));
    return ok({ shop: { ...shop, owner_name: userName(shop.owner_id) } }, 201);
  }
  if (seg[0] === 'loyalty10' && seg[1] === 'shops' && !seg[2] && method === 'GET') {
    const shops = q('SELECT * FROM loyalty10_shops ORDER BY id DESC LIMIT 100')
      .map((s) => ({ ...s, owner_name: userName(s.owner_id),
        member_count: one('SELECT COUNT(*) c FROM loyalty10_cards WHERE shop_id=?', s.id).c,
        my_card: me ? (() => {
          const card = one('SELECT * FROM loyalty10_cards WHERE shop_id=? AND customer_id=?', s.id, me.id);
          return card ? loyaltyCardOut(card) : null;
        })() : null }));
    return ok({ shops });
  }
  if (seg[0] === 'loyalty10' && seg[1] === 'shops' && idAt(2) && seg[3] === 'join' && method === 'POST') {
    if (needAuth()) return true;
    const shop = one('SELECT * FROM loyalty10_shops WHERE id=?', idAt(2));
    if (!shop) return fail(404, 'দোকান পাওয়া যায়নি');
    let card = one('SELECT * FROM loyalty10_cards WHERE shop_id=? AND customer_id=?', shop.id, me.id);
    if (!card) {
      const r = run('INSERT INTO loyalty10_cards(shop_id,customer_id) VALUES(?,?)', shop.id, me.id);
      card = one('SELECT * FROM loyalty10_cards WHERE id=?', Number(r.lastInsertRowid));
      return ok({ card: loyaltyCardOut(card) }, 201);
    }
    return ok({ card: loyaltyCardOut(card) });
  }
  // Compatibility: POST /loyalty10/cards {shop_name} creates a shop + own card.
  if (seg[0] === 'loyalty10' && seg[1] === 'cards' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (body.shop_id) {
      const shop = one('SELECT * FROM loyalty10_shops WHERE id=?', Number(body.shop_id));
      if (!shop) return fail(404, 'দোকান পাওয়া যায়নি');
      let card = one('SELECT * FROM loyalty10_cards WHERE shop_id=? AND customer_id=?', shop.id, me.id);
      if (!card) {
        const r = run('INSERT INTO loyalty10_cards(shop_id,customer_id) VALUES(?,?)', shop.id, me.id);
        card = one('SELECT * FROM loyalty10_cards WHERE id=?', Number(r.lastInsertRowid));
      }
      return ok({ card: loyaltyCardOut(card) }, 201);
    }
    if (!S(body.shop_name, 300)) return fail(400, 'দোকানের নাম দিন');
    const r = run('INSERT INTO loyalty10_shops(owner_id,shop_name,reward) VALUES(?,?,?)',
      me.id, S(body.shop_name, 300), S(body.reward, 500));
    const shop = one('SELECT * FROM loyalty10_shops WHERE id=?', Number(r.lastInsertRowid));
    const cr = run('INSERT INTO loyalty10_cards(shop_id,customer_id) VALUES(?,?)', shop.id, me.id);
    return ok({ shop: { ...shop, owner_name: userName(shop.owner_id) },
      card: loyaltyCardOut(one('SELECT * FROM loyalty10_cards WHERE id=?', Number(cr.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'loyalty10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const cards = q('SELECT * FROM loyalty10_cards WHERE customer_id=? ORDER BY id DESC LIMIT 100', me.id)
      .map(loyaltyCardOut);
    const myShops = q('SELECT * FROM loyalty10_shops WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id)
      .map((s) => ({ ...s, owner_name: userName(s.owner_id),
        cards: q('SELECT * FROM loyalty10_cards WHERE shop_id=? ORDER BY id DESC LIMIT 200', s.id)
          .map(loyaltyCardOut) }));
    return ok({ cards, shops: myShops, my_shops: myShops });
  }
  if (seg[0] === 'loyalty10' && seg[1] === 'cards' && idAt(2) && seg[3] === 'stamp' && method === 'POST') {
    if (needAuth()) return true;
    const card = one('SELECT * FROM loyalty10_cards WHERE id=?', idAt(2));
    if (!card) return fail(404, 'কার্ড পাওয়া যায়নি');
    const shop = one('SELECT * FROM loyalty10_shops WHERE id=?', card.shop_id);
    if (!shop || shop.owner_id !== me.id)
      return fail(403, 'শুধু দোকানের মালিক স্ট্যাম্প দিতে পারবেন');
    run("UPDATE loyalty10_cards SET stamps=stamps+1,updated_at=datetime('now') WHERE id=?", card.id);
    const updated = loyaltyCardOut(one('SELECT * FROM loyalty10_cards WHERE id=?', card.id));
    notify(card.customer_id, me.id, 'loyalty_stamp',
      `${shop.shop_name}-এ আপনার কার্ডে স্ট্যাম্প যোগ হয়েছে (${updated.stamps}/১০)`, card.id);
    return ok({ card: updated });
  }

  // ================= ১২. গেম স্কোর =================
  if (seg[0] === 'games10' && seg[1] === 'score' && method === 'POST') {
    if (needAuth()) return true;
    if (!['sudoku', 'word', 'memory', 'math'].includes(body.game))
      return fail(400, 'গেমের ধরন ঠিক নয় (sudoku/word/memory/math)');
    const score = num(body.score);
    if (score === null || Number.isNaN(score) || score < 0) return fail(400, 'সঠিক স্কোর দিন');
    const r = run('INSERT INTO game_scores(user_id,game,score) VALUES(?,?,?)',
      me.id, body.game, Math.round(score));
    return ok({ score: one('SELECT * FROM game_scores WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'games10' && seg[1] === 'leaderboard' && method === 'GET') {
    const game = param('game') || 'sudoku';
    const leaderboard = q(`SELECT g.user_id,u.name user_name,MAX(g.score) best_score,
      COUNT(*) plays FROM game_scores g JOIN users u ON u.id=g.user_id
      WHERE g.game=? GROUP BY g.user_id ORDER BY best_score DESC LIMIT 20`, game);
    const mine = me ? one(`SELECT MAX(score) best_score,COUNT(*) plays
      FROM game_scores WHERE game=? AND user_id=?`, game, me.id) : null;
    return ok({ game, leaderboard, top: leaderboard,
      mine: mine && mine.plays ? { user_id: me.id, best_score: mine.best_score,
        plays: mine.plays } : null });
  }

  // ================= ১৩ক. ব্যবহারকারীর ই-বই =================
  const ebookOut = (b, withChapters = false) => ({ ...b,
    author_name: userName(b.author_id), published: !!b.published,
    chapter_count: one('SELECT COUNT(*) c FROM ebook10_chapters WHERE ebook_id=?', b.id).c,
    ...(withChapters ? { chapters: q(
      'SELECT id,idx,title,body FROM ebook10_chapters WHERE ebook_id=? ORDER BY idx ASC', b.id) } : {}) });
  if (seg[0] === 'ebooks10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'বইয়ের নাম দিন');
    const chapters = Array.isArray(body.chapters) ? body.chapters.slice(0, 200) : [];
    const r = run('INSERT INTO ebooks10(author_id,title,description,cover_url,published) VALUES(?,?,?,?,?)',
      me.id, S(body.title, 300), S(body.description, 3000), S(body.cover_url, 2000),
      body.published === false ? 0 : 1);
    const bookId = Number(r.lastInsertRowid);
    chapters.forEach((ch, i) => {
      run('INSERT INTO ebook10_chapters(ebook_id,idx,title,body) VALUES(?,?,?,?)',
        bookId, i, S(ch?.title, 500) || `অধ্যায় ${toBnDigits(i + 1)}`, S(ch?.body, 50000));
    });
    return ok({ ebook: ebookOut(one('SELECT * FROM ebooks10 WHERE id=?', bookId), true),
      book: ebookOut(one('SELECT * FROM ebooks10 WHERE id=?', bookId), true) }, 201);
  }
  if (seg[0] === 'ebooks10' && !seg[1] && method === 'GET') {
    const rows = me
      ? q('SELECT * FROM ebooks10 WHERE published=1 OR author_id=? ORDER BY id DESC LIMIT 100', me.id)
      : q('SELECT * FROM ebooks10 WHERE published=1 ORDER BY id DESC LIMIT 100');
    return ok({ ebooks: rows.map((b) => ebookOut(b)), books: rows.map((b) => ebookOut(b)) });
  }
  if (seg[0] === 'ebooks10' && idAt(1) && method === 'GET') {
    const book = one('SELECT * FROM ebooks10 WHERE id=?', idAt(1));
    if (!book) return fail(404, 'বই পাওয়া যায়নি');
    if (!book.published && (!me || book.author_id !== me.id))
      return fail(403, 'বইটি এখনো প্রকাশিত হয়নি');
    return ok({ ebook: ebookOut(book, true), book: ebookOut(book, true) });
  }

  // ================= ১৩খ. মজা: কৌতুক/প্রবাদ/কমিক =================
  if (seg[0] === 'fun10' && !seg[1] && method === 'GET') {
    if (!one("SELECT 1 x FROM fun10_items WHERE source='জাগো সীমান্ত সংগ্রহ' LIMIT 1")) {
      for (const text of PROVERB_SEED)
        run("INSERT INTO fun10_items(author_id,kind,title,body,source) VALUES(NULL,'proverb','',?,'জাগো সীমান্ত সংগ্রহ')", text);
    }
    const kind = param('kind');
    const rows = kind
      ? q('SELECT * FROM fun10_items WHERE kind=? ORDER BY id DESC LIMIT 100', kind)
      : q('SELECT * FROM fun10_items ORDER BY id DESC LIMIT 100');
    return ok({ items: rows.map((i) => ({ ...i,
      author_name: i.author_id ? userName(i.author_id) : 'জাগো সীমান্ত' })) });
  }
  if (seg[0] === 'fun10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const kind = ['joke', 'proverb', 'comic'].includes(body.kind) ? body.kind : 'joke';
    if (!S(body.body, 5000) && !S(body.title, 300) && !S(body.image_url, 2000))
      return fail(400, 'লেখা বা ছবি দিন');
    const r = run("INSERT INTO fun10_items(author_id,kind,title,body,image_url,source) VALUES(?,?,?,?,?,'ব্যবহারকারী জমা')",
      me.id, kind, S(body.title, 300), S(body.body, 5000), S(body.image_url, 2000));
    const item = one('SELECT * FROM fun10_items WHERE id=?', Number(r.lastInsertRowid));
    return ok({ item: { ...item, author_name: userName(me.id) } }, 201);
  }

  // ================= ১৪. বিদেশে চাকরি + সরকারি গাইড =================
  if (seg[0] === 'foreignjobs10' && seg[1] === 'guides' && method === 'GET') {
    return ok({ guides: FOREIGN_GUIDES,
      note: 'গাইডের লিংকগুলো সরকারি ওয়েবসাইটের (বাহ্যিক) — আবেদন ও ফি সেখানেই যাচাই করুন' });
  }
  if (seg[0] === 'foreignjobs10' && !seg[1] && method === 'GET') {
    const rows = q('SELECT * FROM foreign_jobs10 ORDER BY id DESC LIMIT 100')
      .map((j) => ({ ...j, poster_name: userName(j.poster_id),
        label: 'ব্যবহারকারী জমা — যাচাই করে নিন' }));
    return ok({ jobs: rows, foreign_jobs: rows });
  }
  if (seg[0] === 'foreignjobs10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'চাকরির শিরোনাম দিন');
    const r = run(`INSERT INTO foreign_jobs10(poster_id,title,country,company,salary,
      deadline,details,contact,source) VALUES(?,?,?,?,?,?,?,?,'ব্যবহারকারী জমা')`,
      me.id, S(body.title, 300), S(body.country, 200), S(body.company, 300),
      S(body.salary, 200), S(body.deadline, 40), S(body.details, 5000), S(body.contact, 300));
    const job = one('SELECT * FROM foreign_jobs10 WHERE id=?', Number(r.lastInsertRowid));
    return ok({ job: { ...job, poster_name: userName(me.id),
      label: 'ব্যবহারকারী জমা — যাচাই করে নিন' } }, 201);
  }

  // ================= ১৫. নিউজলেটার (SMTP ছাড়া পাঠানো হয় না) =================
  if (seg[0] === 'newsletter10' && seg[1] === 'subscribe' && method === 'POST') {
    if (rateLimited(ip, 'newsletter10', 20, 60_000))
      return fail(429, 'অনেক বেশি অনুরোধ — একটু পরে চেষ্টা করুন');
    const email = S(body.email, 300).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'সঠিক ইমেইল দিন');
    const existing = one('SELECT * FROM newsletter10_subscribers WHERE email=?', email);
    if (existing) return ok({ ok: true, already_subscribed: true,
      message: 'এই ইমেইল ইতিমধ্যে সাবস্ক্রাইব করা আছে' });
    const r = run('INSERT INTO newsletter10_subscribers(email,name) VALUES(?,?)',
      email, S(body.name, 200));
    return ok({ ok: true, already_subscribed: false,
      subscriber: one('SELECT * FROM newsletter10_subscribers WHERE id=?', Number(r.lastInsertRowid)),
      message: 'সাবস্ক্রাইব হয়েছে — ধন্যবাদ!' }, 201);
  }
  if (seg[0] === 'newsletter10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    if (!isStaff(me)) return fail(403, 'শুধু অ্যাডমিন/মডারেটর নিউজলেটার দেখতে পারবেন');
    return ok({
      subscribers: q('SELECT * FROM newsletter10_subscribers ORDER BY id DESC LIMIT 500'),
      subscriber_count: one('SELECT COUNT(*) c FROM newsletter10_subscribers').c,
      issues: q('SELECT * FROM newsletter10_issues ORDER BY id DESC LIMIT 100') });
  }
  if (seg[0] === 'newsletter10' && seg[1] === 'issues' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!isStaff(me)) return fail(403, 'শুধু অ্যাডমিন/মডারেটর সংখ্যা তৈরি করতে পারবেন');
    if (!S(body.title, 300)) return fail(400, 'সংখ্যার শিরোনাম দিন');
    let issueBody = S(body.body, 50000);
    if (!issueBody) {
      const news = latestNewsPosts(q, 5);
      issueBody = news.length
        ? news.map((p, i) => `${toBnDigits(i + 1)}. ${p.headline || p.title || ''}\n${(p.body || '').slice(0, 500)}\n${origin}/post/${p.id}`).join('\n\n')
        : 'এখনো কোনো খবর প্রকাশিত হয়নি।';
    }
    const r = run('INSERT INTO newsletter10_issues(created_by,title,body) VALUES(?,?,?)',
      me.id, S(body.title, 300), issueBody);
    return ok({ issue: one('SELECT * FROM newsletter10_issues WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'newsletter10' && seg[1] === 'issues' && idAt(2) && seg[3] === 'send' && method === 'POST') {
    if (needAuth()) return true;
    if (!isStaff(me)) return fail(403, 'শুধু অ্যাডমিন/মডারেটর পাঠাতে পারবেন');
    const issue = one('SELECT * FROM newsletter10_issues WHERE id=?', idAt(2));
    if (!issue) return fail(404, 'সংখ্যা পাওয়া যায়নি');
    // Honest: no SMTP configured in this backend, so nothing is sent and
    // the issue stays a draft. Never report a fake "sent".
    return ok({ status: 'config_required', sent: false, issue,
      subscriber_count: one('SELECT COUNT(*) c FROM newsletter10_subscribers').c,
      note: 'ইমেইল পাঠানোর SMTP সেটআপ করা নেই — তাই কিছুই পাঠানো হয়নি। SMTP (হোস্ট, পোর্ট, ব্যবহারকারী, পাসওয়ার্ড) সেট করলে পাঠানো যাবে।' });
  }

  // ================= ১৬. RSS / সাইটম্যাপ (কাঁচা XML) =================
  if (seg[0] === 'feed10' && seg[1] === 'rss' && method === 'GET')
    return rawXml(buildRssXml(q, origin));
  if (seg[0] === 'feed10' && seg[1] === 'sitemap' && method === 'GET')
    return rawXml(buildSitemapXml(q, origin), 'application/xml; charset=utf-8');

  // ================= ১৭. অফলাইন সেভ (নিজের) =================
  if (seg[0] === 'offline10' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    return ok({ items: q('SELECT * FROM offline10_items WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id) });
  }
  if (seg[0] === 'offline10' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!['post', 'book', 'video'].includes(body.kind))
      return fail(400, 'ধরন ঠিক নয় (post/book/video)');
    const refId = S(body.ref_id, 200);
    if (!refId) return fail(400, 'ref_id দিন');
    run(`INSERT INTO offline10_items(owner_id,kind,ref_id,title,url) VALUES(?,?,?,?,?)
      ON CONFLICT(owner_id,kind,ref_id) DO UPDATE SET title=excluded.title,url=excluded.url`,
      me.id, body.kind, refId, S(body.title, 500), S(body.url, 2000));
    const item = one('SELECT * FROM offline10_items WHERE owner_id=? AND kind=? AND ref_id=?',
      me.id, body.kind, refId);
    return ok({ item }, 201);
  }
  if (seg[0] === 'offline10' && idAt(1) && method === 'DELETE') {
    if (needAuth()) return true;
    const item = one('SELECT * FROM offline10_items WHERE id=? AND owner_id=?', idAt(1), me.id);
    if (!item) return fail(404, 'অফলাইন আইটেম পাওয়া যায়নি');
    run('DELETE FROM offline10_items WHERE id=?', item.id);
    return ok({ ok: true });
  }

  // ---- frontend companion endpoints ----
  if (seg[0] === 'sheets10' && ['code', 'shared'].includes(seg[1]) && seg[2] && method === 'GET') {
    const sheet = one('SELECT * FROM sheets10 WHERE share_code=?', seg[2]);
    if (!sheet) return fail(404, 'শিট পাওয়া যায়নি');
    return ok({ sheet });
  }
  if (seg[0] === 'ebooks10' && idAt(1) && seg[2] === 'chapters' && method === 'POST') {
    if (needAuth()) return true;
    const book = one('SELECT * FROM ebooks10 WHERE id=?', idAt(1));
    if (!book) return fail(404, 'বই পাওয়া যায়নি');
    if (book.author_id !== me.id) return fail(403, 'শুধু লেখক অধ্যায় যোগ করতে পারবেন');
    const idx = one('SELECT COALESCE(MAX(idx),-1)+1 n FROM ebook10_chapters WHERE ebook_id=?', book.id).n;
    run('INSERT INTO ebook10_chapters(ebook_id,idx,title,body) VALUES(?,?,?,?)',
      book.id, idx, S(body.title, 500) || `অধ্যায় ${idx + 1}`, S(body.body, 50000));
    return ok({ ok: true, chapter_count: idx + 1 }, 201);
  }
  if (seg[0] === 'fun10' && idAt(1) && seg[2] === 'like' && method === 'POST') {
    if (needAuth()) return true;
    const item = one('SELECT * FROM fun10_items WHERE id=?', idAt(1));
    if (!item) return fail(404, 'পাওয়া যায়নি');
    // Likes reuse reactions-style count via game_scores-free simple counter table-less:
    // store as notification-free acknowledgement; count kept in fun10_likes if present.
    try {
      run('INSERT OR IGNORE INTO fun10_likes(item_id,user_id) VALUES(?,?)', item.id, me.id);
      return ok({ ok: true, likes: one('SELECT COUNT(*) c FROM fun10_likes WHERE item_id=?', item.id).c });
    } catch { return ok({ ok: true, likes: 0 }); }
  }
  if (seg[0] === 'foreignjobs10' && idAt(1) && seg[2] === 'apply' && method === 'POST') {
    if (needAuth()) return true;
    const job = one('SELECT * FROM foreign_jobs10 WHERE id=?', idAt(1));
    if (!job) return fail(404, 'চাকরি পাওয়া যায়নি');
    if (job.poster_id) notify(job.poster_id, me.id, 'foreign_job_apply',
      `${me.name} আপনার বিদেশি চাকরির পোস্টে আগ্রহ দেখিয়েছেন: ${job.title}`, job.id);
    return ok({ ok: true, note: 'আগ্রহ পাঠানো হয়েছে — যোগাযোগের তথ্য যাচাই করে, দালালকে টাকা দেবেন না।' });
  }

  return false;
}
