// Jago Simanta — Phase 7 backend: জাগো চ্যাট (local-first routing + optional
// Gemini), সেবা ঘর (261 services from the owner's site, services-seed.json),
// ইসলামিক (114 surah index, short-surah texts, hadith, duas, hajj summary),
// education (courses + English), local help/classifieds, weather alerts,
// disaster info, money tracker, fact-check desk, post translation cache.
// Honest data only: no invented counts, external links labelled external,
// AI answers labelled, failures reported plainly.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const dhakaNow = () => new Date(Date.now() + 6 * 3600_000);
const dhakaToday = () => dhakaNow().toISOString().slice(0, 10);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s));
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const bn = (v) => String(v).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
const toEnDigits = (s) => String(s).replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const COX = { lat: 21.9162, lng: 92.15, name: 'কক্সবাজার' };

async function fetchJson(url, timeoutMs = 6000, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...opts, signal: ctrl.signal,
      headers: { Accept: 'application/json', ...(opts.headers || {}) } });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return await resp.json();
  } finally { clearTimeout(timer); }
}

// Prayer times: same solar math as phase5 (not exported there, so the
// minimal calculation is duplicated here). Fajr 18°, Isha 17°, Asr factor 1.
function prayerTimes(lat, lng, tzOffsetMin, dateLocal) {
  const rad = Math.PI / 180;
  const sin = (d) => Math.sin(d * rad), cos = (d) => Math.cos(d * rad);
  const tan = (d) => Math.tan(d * rad);
  const fixAngle = (a) => ((a % 360) + 360) % 360;
  const fixHour = (h) => ((h % 24) + 24) % 24;
  const [y, m, d] = dateLocal.split('-').map(Number);
  let yy = y, mm = m;
  if (mm <= 2) { yy -= 1; mm += 12; }
  const A = Math.floor(yy / 100), B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (yy + 4716)) + Math.floor(30.6001 * (mm + 1)) + d + B - 1524.5;
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const qLon = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(qLon + 1.915 * sin(g) + 0.020 * sin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  let RA = fixHour(Math.atan2(cos(e) * sin(L), cos(L)) / rad / 15);
  const decl = Math.asin(sin(e) * sin(L)) / rad;
  let eqT = qLon / 15 - RA;
  if (eqT > 12) eqT -= 24; if (eqT < -12) eqT += 24;
  const dhuhr = 12 + tzOffsetMin / 60 - lng / 15 - eqT;
  const hourAngle = (altDeg) => {
    const c = (sin(altDeg) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
    if (c < -1 || c > 1) return null;
    return Math.acos(c) / rad / 15;
  };
  const asrAlt = Math.atan(1 / (1 + tan(Math.abs(lat - decl)))) / rad;
  const hFajr = hourAngle(-18), hSun = hourAngle(-0.833);
  const hAsr = hourAngle(asrAlt), hIsha = hourAngle(-17);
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
const bnTime12 = (hhmm) => {
  if (!hhmm) return '—';
  let [h, m] = hhmm.split(':').map(Number);
  const period = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল'
    : h < 16 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  h = h % 12 || 12;
  return `${period} ${bn(h)}:${bn(String(m).padStart(2, '0'))}`;
};

// Safe arithmetic evaluator: digits, + - * / % parentheses, decimals.
// Recursive descent — never eval(). Bengali digits and × ÷ accepted.
function evalMath(raw) {
  const s = toEnDigits(raw).replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!/^[\d.+\-*/%()]+$/.test(s) || !/\d/.test(s) || !/[+\-*/%]/.test(s.slice(1))) return null;
  let i = 0;
  const peek = () => s[i];
  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') { const op = s[i++]; const r = term(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  function term() {
    let v = factor();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = s[i++]; const r = factor();
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  }
  function factor() {
    if (peek() === '-') { i++; return -factor(); }
    if (peek() === '+') { i++; return factor(); }
    if (peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error('paren'); i++; return v; }
    const m = /^\d*\.?\d+/.exec(s.slice(i));
    if (!m) throw new Error('num');
    i += m[0].length;
    return Number(m[0]);
  }
  try {
    const v = expr();
    if (i !== s.length || !Number.isFinite(v)) return null;
    return Math.round(v * 1e10) / 1e10;
  } catch { return null; }
}

async function geminiText(prompt, timeoutMs = 20000) {
  if (!process.env.GEMINI_API_KEY) return '';
  const data = await fetchJson(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
    timeoutMs, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
  return data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('')?.trim() || '';
}

// ---------- সেবা ঘর seed (generated by scripts/gen-services-seed.mjs) ----------
let servicesSeed = null;
function loadServices() {
  if (servicesSeed) return servicesSeed;
  try {
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'services-seed.json');
    servicesSeed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { servicesSeed = { tools: [], services: [], total: 0 }; }
  return servicesSeed;
}

const WEATHER_BN = (code) => code === 0 ? 'পরিষ্কার আকাশ'
  : code <= 2 ? 'আংশিক মেঘলা' : code === 3 ? 'মেঘলা'
  : code === 45 || code === 48 ? 'কুয়াশা'
  : code >= 51 && code <= 57 ? 'গুঁড়ি গুঁড়ি বৃষ্টি'
  : code >= 61 && code <= 67 ? 'বৃষ্টি'
  : code >= 71 && code <= 77 ? 'তুষারপাত'
  : code >= 80 && code <= 82 ? 'ঝরঝরে বৃষ্টি'
  : code >= 95 ? 'বজ্রসহ বৃষ্টি' : 'আবহাওয়া বদলাচ্ছে';

async function coxWeather() {
  return fetchJson('https://api.open-meteo.com/v1/forecast?latitude=' + COX.lat
    + '&longitude=' + COX.lng
    + '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m'
    + '&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum,'
    + 'precipitation_probability_max,wind_speed_10m_max&timezone=Asia%2FDhaka&forecast_days=3');
}

const TICKET_LINKS = [
  { name: 'বাংলাদেশ রেলওয়ে ই-টিকিট', url: 'https://eticket.railway.gov.bd/', note: 'ট্রেনের টিকিট — অফিসিয়াল সাইটে কিনুন (বাইরের লিংক)' },
  { name: 'বিমান বাংলাদেশ এয়ারলাইন্স', url: 'https://www.biman-airlines.com/', note: 'বিমানের টিকিট — অফিসিয়াল সাইট (বাইরের লিংক)' },
  { name: 'ইউএস-বাংলা এয়ারলাইন্স', url: 'https://www.usbair.com/', note: 'বিমানের টিকিট — অফিসিয়াল সাইট (বাইরের লিংক)' },
  { name: 'নভোএয়ার', url: 'https://www.flynovoair.com/', note: 'বিমানের টিকিট — অফিসিয়াল সাইট (বাইরের লিংক)' },
  { name: 'বিআইডব্লিউটিসি (লঞ্চ/ফেরি)', url: 'https://biwtc.gov.bd/', note: 'লঞ্চ ও ফেরির তথ্য — সরকারি সাইট (বাইরের লিংক)' },
  { name: 'বিআরটিএ', url: 'https://brta.gov.bd/', note: 'ড্রাইভিং লাইসেন্স ও যানবাহন সেবা — সরকারি সাইট (বাইরের লিংক)' },
];
const DISASTER_LINKS = [
  { name: 'বাংলাদেশ আবহাওয়া অধিদপ্তর (BMD)', url: 'https://www.bmd.gov.bd/', note: 'ঘূর্ণিঝড় সংকেত ও আবহাওয়ার সতর্কবার্তা — সরকারি সাইট' },
  { name: 'দুর্যোগ ব্যবস্থাপনা অধিদপ্তর (DDM)', url: 'https://ddm.gov.bd/', note: 'দুর্যোগ ও ত্রাণের সরকারি তথ্য' },
  { name: 'ঘূর্ণিঝড় প্রস্তুতি কর্মসূচি (CPP)', url: 'https://www.cpp.gov.bd/', note: 'উপকূলীয় এলাকায় ঘূর্ণিঝড় সতর্কতা ও আশ্রয়কেন্দ্র' },
  { name: 'জাতীয় জরুরি সেবা ৯৯৯', url: 'tel:999', note: 'পুলিশ, ফায়ার সার্ভিস, অ্যাম্বুলেন্স — ফ্রি কল' },
];
const DISASTER_GUIDES = [
  { title: 'ঘূর্ণিঝড়ের সময় করণীয়', text: 'সরকারি সংকেত শুনুন। বিপদ সংকেত বাড়লে কাছের আশ্রয়কেন্দ্রে যান। শুকনো খাবার, পানি, টর্চ, দরকারি কাগজপত্র সঙ্গে নিন। সমুদ্র ও নদীর পাড় থেকে দূরে থাকুন।' },
  { title: 'বন্যার সময় করণীয়', text: 'উঁচু জায়গায় উঠুন। বন্যার পানিতে হাঁটবেন না — স্রোতে ভেসে যাওয়ার ও সাপের ভয় থাকে। বিশুদ্ধ পানি পান করুন, বিদ্যুতের তার থেকে দূরে থাকুন।' },
  { title: 'ভূমিকম্পের সময় করণীয়', text: 'শক্ত টেবিলের নিচে আশ্রয় নিন, মাথা ঢাকুন। লিফট ব্যবহার করবেন না। কাঁপুনি থামলে খোলা জায়গায় বের হন, ভবনের পাশে দাঁড়াবেন না।' },
  { title: 'আগুন লাগলে', text: 'সঙ্গে সঙ্গে ৯৯৯-এ কল করুন। ধোঁয়ার মধ্যে নিচু হয়ে বের হন। লিফট নয়, সিঁড়ি ব্যবহার করুন। গায়ে আগুন লাগলে গড়াগড়ি দিন।' },
  { title: 'বজ্রপাতের সময়', text: 'খোলা মাঠ, গাছের নিচ ও পানির কাছ থেকে সরে ঘরে যান। ধাতব জিনিস ও মোবাইল চার্জার থেকে দূরে থাকুন। বজ্রপাত থামার ৩০ মিনিট পর বাইরে যান।' },
];

// ---------- ইসলামিক: ১১৪ সূরার তালিকা [বাংলা নাম, আরবি নাম, আয়াত সংখ্যা] ----------
const SURAHS = [
  ['ফাতিহা', 'الفاتحة', 7], ['বাকারা', 'البقرة', 286], ['আলে ইমরান', 'آل عمران', 200],
  ['নিসা', 'النساء', 176], ['মায়িদা', 'المائدة', 120], ['আনআম', 'الأنعام', 165],
  ['আরাফ', 'الأعراف', 206], ['আনফাল', 'الأنفال', 75], ['তাওবা', 'التوبة', 129],
  ['ইউনুস', 'يونس', 109], ['হুদ', 'هود', 123], ['ইউসুফ', 'يوسف', 111],
  ['রাদ', 'الرعد', 43], ['ইবরাহিম', 'إبراهيم', 52], ['হিজর', 'الحجر', 99],
  ['নাহল', 'النحل', 128], ['ইসরা', 'الإسراء', 111], ['কাহফ', 'الكهف', 110],
  ['মারইয়াম', 'مريم', 98], ['ত্বা-হা', 'طه', 135], ['আম্বিয়া', 'الأنبياء', 112],
  ['হজ', 'الحج', 78], ['মুমিনুন', 'المؤمنون', 118], ['নূর', 'النور', 64],
  ['ফুরকান', 'الفرقان', 77], ['শুআরা', 'الشعراء', 227], ['নামল', 'النمل', 93],
  ['কাসাস', 'القصص', 88], ['আনকাবুত', 'العنكبوت', 69], ['রূম', 'الروم', 60],
  ['লুকমান', 'لقمان', 34], ['সাজদা', 'السجدة', 30], ['আহযাব', 'الأحزاب', 73],
  ['সাবা', 'سبأ', 54], ['ফাতির', 'فاطر', 45], ['ইয়াসিন', 'يس', 83],
  ['সাফফাত', 'الصافات', 182], ['সোয়াদ', 'ص', 88], ['যুমার', 'الزمر', 75],
  ['গাফির', 'غافر', 85], ['ফুসসিলাত', 'فصلت', 54], ['শূরা', 'الشورى', 53],
  ['যুখরুফ', 'الزخرف', 89], ['দুখান', 'الدخان', 59], ['জাসিয়া', 'الجاثية', 37],
  ['আহকাফ', 'الأحقاف', 35], ['মুহাম্মাদ', 'محمد', 38], ['ফাতহ', 'الفتح', 29],
  ['হুজুরাত', 'الحجرات', 18], ['কাফ', 'ق', 45], ['যারিয়াত', 'الذاريات', 60],
  ['তূর', 'الطور', 49], ['নাজম', 'النجم', 62], ['কামার', 'القمر', 55],
  ['রাহমান', 'الرحمن', 78], ['ওয়াকিয়া', 'الواقعة', 96], ['হাদীদ', 'الحديد', 29],
  ['মুজাদালা', 'المجادلة', 22], ['হাশর', 'الحشر', 24], ['মুমতাহিনা', 'الممتحنة', 13],
  ['সফ', 'الصف', 14], ['জুমুআ', 'الجمعة', 11], ['মুনাফিকুন', 'المنافقون', 11],
  ['তাগাবুন', 'التغابن', 18], ['তালাক', 'الطلاق', 12], ['তাহরীম', 'التحريم', 12],
  ['মুলক', 'الملك', 30], ['কালাম', 'القلم', 52], ['হাক্কাহ', 'الحاقة', 52],
  ['মাআরিজ', 'المعارج', 44], ['নূহ', 'نوح', 28], ['জিন', 'الجن', 28],
  ['মুযযাম্মিল', 'المزمل', 20], ['মুদ্দাসসির', 'المدثر', 56], ['কিয়ামাহ', 'القيامة', 40],
  ['ইনসান', 'الإنسان', 31], ['মুরসালাত', 'المرسلات', 50], ['নাবা', 'النبأ', 40],
  ['নাযিয়াত', 'النازعات', 46], ['আবাসা', 'عبس', 42], ['তাকভীর', 'التكوير', 29],
  ['ইনফিতার', 'الانفطار', 19], ['মুতাফফিফীন', 'المطففين', 36], ['ইনশিকাক', 'الانشقاق', 25],
  ['বুরুজ', 'البروج', 22], ['তারিক', 'الطارق', 17], ['আলা', 'الأعلى', 19],
  ['গাশিয়া', 'الغاشية', 26], ['ফাজর', 'الفجر', 30], ['বালাদ', 'البلد', 20],
  ['শামস', 'الشمس', 15], ['লাইল', 'الليل', 21], ['দুহা', 'الضحى', 11],
  ['শারহ', 'الشرح', 8], ['তীন', 'التين', 8], ['আলাক', 'العلق', 19],
  ['কদর', 'القدر', 5], ['বাইয়্যিনাহ', 'البينة', 8], ['যিলযাল', 'الزلزلة', 8],
  ['আদিয়াত', 'العاديات', 11], ['কারিয়া', 'القارعة', 11], ['তাকাসুর', 'التكاثر', 8],
  ['আসর', 'العصر', 3], ['হুমাযাহ', 'الهمزة', 9], ['ফীল', 'الفيل', 5],
  ['কুরাইশ', 'قريش', 4], ['মাউন', 'الماعون', 7], ['কাওসার', 'الكوثر', 3],
  ['কাফিরুন', 'الكافرون', 6], ['নাসর', 'النصر', 3], ['লাহাব', 'المسد', 5],
  ['ইখলাস', 'الإخلاص', 4], ['ফালাক', 'الفلق', 5], ['নাস', 'الناس', 6],
];
// Full Arabic text for Al-Fatiha + 105–114 (short, widely memorised surahs).
// meaning_bn is our own plain translation, labelled as such in the response.
const SURAH_TEXT = {
  1: {
    arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ﴿١﴾ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ ﴿٢﴾ الرَّحْمَٰنِ الرَّحِيمِ ﴿٣﴾ مَالِكِ يَوْمِ الدِّينِ ﴿٤﴾ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ﴿٥﴾ اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ ﴿٦﴾ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ ﴿٧﴾',
    meaning_bn: 'পরম করুণাময়, অতি দয়ালু আল্লাহর নামে শুরু করছি। (১) সব প্রশংসা আল্লাহর, যিনি সব জগতের পালনকর্তা। (২) তিনি পরম করুণাময়, অতি দয়ালু। (৩) তিনি বিচার দিনের মালিক। (৪) আমরা শুধু তোমারই ইবাদত করি এবং শুধু তোমার কাছেই সাহায্য চাই। (৫) আমাদের সোজা পথ দেখাও। (৬) তাদের পথ, যাদের তুমি অনুগ্রহ করেছ — যাদের ওপর তোমার রাগ পড়েনি এবং যারা পথভ্রষ্ট হয়নি। (৭)',
  },
  105: {
    arabic: 'أَلَمْ تَرَ كَيْفَ فَعَلَ رَبُّكَ بِأَصْحَابِ الْفِيلِ ﴿١﴾ أَلَمْ يَجْعَلْ كَيْدَهُمْ فِي تَضْلِيلٍ ﴿٢﴾ وَأَرْسَلَ عَلَيْهِمْ طَيْرًا أَبَابِيلَ ﴿٣﴾ تَرْمِيهِمْ بِحِجَارَةٍ مِنْ سِجِّيلٍ ﴿٤﴾ فَجَعَلَهُمْ كَعَصْفٍ مَأْكُولٍ ﴿٥﴾',
    meaning_bn: 'তুমি কি দেখনি, তোমার পালনকর্তা হাতিওয়ালাদের সঙ্গে কী করেছিলেন? (১) তিনি কি তাদের ষড়যন্ত্র ব্যর্থ করে দেননি? (২) তিনি তাদের ওপর ঝাঁকে ঝাঁকে পাখি পাঠিয়েছিলেন। (৩) পাখিগুলো তাদের ওপর পোড়ামাটির পাথর ছুড়ছিল। (৪) তারপর তিনি তাদের খাওয়া খড়কুটোর মতো করে দিলেন। (৫)',
  },
  106: {
    arabic: 'لِإِيلَافِ قُرَيْشٍ ﴿١﴾ إِيلَافِهِمْ رِحْلَةَ الشِّتَاءِ وَالصَّيْفِ ﴿٢﴾ فَلْيَعْبُدُوا رَبَّ هَٰذَا الْبَيْتِ ﴿٣﴾ الَّذِي أَطْعَمَهُمْ مِنْ جُوعٍ وَآمَنَهُمْ مِنْ خَوْفٍ ﴿٤﴾',
    meaning_bn: 'কুরাইশদের অভ্যস্ত করার জন্য। (১) শীত ও গ্রীষ্মের সফরে তাদের অভ্যস্ত করার জন্য। (২) তাই তারা যেন এই ঘরের (কাবার) পালনকর্তার ইবাদত করে। (৩) যিনি তাদের ক্ষুধায় খাবার দিয়েছেন এবং ভয় থেকে নিরাপত্তা দিয়েছেন। (৪)',
  },
  107: {
    arabic: 'أَرَأَيْتَ الَّذِي يُكَذِّبُ بِالدِّينِ ﴿١﴾ فَذَٰلِكَ الَّذِي يَدُعُّ الْيَتِيمَ ﴿٢﴾ وَلَا يَحُضُّ عَلَىٰ طَعَامِ الْمِسْكِينِ ﴿٣﴾ فَوَيْلٌ لِلْمُصَلِّينَ ﴿٤﴾ الَّذِينَ هُمْ عَنْ صَلَاتِهِمْ سَاهُونَ ﴿٥﴾ الَّذِينَ هُمْ يُرَاءُونَ ﴿٦﴾ وَيَمْنَعُونَ الْمَاعُونَ ﴿٧﴾',
    meaning_bn: 'তুমি কি তাকে দেখেছ, যে বিচার দিনকে মিথ্যা বলে? (১) সে-ই এতিমকে ধাক্কা দিয়ে তাড়ায়। (২) আর মিসকিনকে খাবার দিতে উৎসাহ দেয় না। (৩) ধ্বংস সেই নামাজিদের জন্য। (৪) যারা নিজেদের নামাজে উদাসীন। (৫) যারা লোক দেখানোর জন্য করে। (৬) আর ছোটখাটো সাহায্যের জিনিসও দিতে চায় না। (৭)',
  },
  108: {
    arabic: 'إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ ﴿١﴾ فَصَلِّ لِرَبِّكَ وَانْحَرْ ﴿٢﴾ إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ ﴿٣﴾',
    meaning_bn: 'নিশ্চয় আমি তোমাকে কাওসার (অফুরন্ত কল্যাণ) দান করেছি। (১) তাই তুমি তোমার পালনকর্তার জন্য নামাজ পড়ো এবং কুরবানি করো। (২) নিশ্চয় তোমার শত্রুই নির্বংশ হবে। (৩)',
  },
  109: {
    arabic: 'قُلْ يَا أَيُّهَا الْكَافِرُونَ ﴿١﴾ لَا أَعْبُدُ مَا تَعْبُدُونَ ﴿٢﴾ وَلَا أَنْتُمْ عَابِدُونَ مَا أَعْبُدُ ﴿٣﴾ وَلَا أَنَا عَابِدٌ مَا عَبَدْتُمْ ﴿٤﴾ وَلَا أَنْتُمْ عَابِدُونَ مَا أَعْبُدُ ﴿٥﴾ لَكُمْ دِينُكُمْ وَلِيَ دِينِ ﴿٦﴾',
    meaning_bn: 'বলো, হে কাফিররা! (১) তোমরা যার ইবাদত করো, আমি তার ইবাদত করি না। (২) আর আমি যার ইবাদত করি, তোমরা তার ইবাদতকারী নও। (৩) তোমরা যার ইবাদত করেছ, আমি তার ইবাদতকারী নই। (৪) আর আমি যার ইবাদত করি, তোমরা তার ইবাদতকারী নও। (৫) তোমাদের ধর্ম তোমাদের জন্য, আর আমার ধর্ম আমার জন্য। (৬)',
  },
  110: {
    arabic: 'إِذَا جَاءَ نَصْرُ اللَّهِ وَالْفَتْحُ ﴿١﴾ وَرَأَيْتَ النَّاسَ يَدْخُلُونَ فِي دِينِ اللَّهِ أَفْوَاجًا ﴿٢﴾ فَسَبِّحْ بِحَمْدِ رَبِّكَ وَاسْتَغْفِرْهُ ۚ إِنَّهُ كَانَ تَوَّابًا ﴿٣﴾',
    meaning_bn: 'যখন আল্লাহর সাহায্য ও বিজয় আসবে। (১) আর তুমি দেখবে মানুষ দলে দলে আল্লাহর ধর্মে প্রবেশ করছে। (২) তখন তুমি তোমার পালনকর্তার প্রশংসাসহ পবিত্রতা ঘোষণা করো এবং তাঁর কাছে ক্ষমা চাও। নিশ্চয় তিনি খুব ক্ষমাশীল। (৩)',
  },
  111: {
    arabic: 'تَبَّتْ يَدَا أَبِي لَهَبٍ وَتَبَّ ﴿١﴾ مَا أَغْنَىٰ عَنْهُ مَالُهُ وَمَا كَسَبَ ﴿٢﴾ سَيَصْلَىٰ نَارًا ذَاتَ لَهَبٍ ﴿٣﴾ وَامْرَأَتُهُ حَمَّالَةَ الْحَطَبِ ﴿٤﴾ فِي جِيدِهَا حَبْلٌ مِنْ مَسَدٍ ﴿٥﴾',
    meaning_bn: 'আবু লাহাবের দুই হাত ধ্বংস হোক, আর সে নিজেও ধ্বংস হোক। (১) তার সম্পদ ও তার উপার্জন তার কোনো কাজে আসেনি। (২) সে শিখাযুক্ত আগুনে প্রবেশ করবে। (৩) আর তার স্ত্রীও, যে কাঠ বহন করত। (৪) তার গলায় থাকবে খেজুরের আঁশের পাকানো রশি। (৫)',
  },
  112: {
    arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ ﴿١﴾ اللَّهُ الصَّمَدُ ﴿٢﴾ لَمْ يَلِدْ وَلَمْ يُولَدْ ﴿٣﴾ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ ﴿٤﴾',
    meaning_bn: 'বলো, তিনি আল্লাহ, এক। (১) আল্লাহ অমুখাপেক্ষী, সবাই তাঁর মুখাপেক্ষী। (২) তিনি কাউকে জন্ম দেননি এবং তাঁকেও জন্ম দেওয়া হয়নি। (৩) আর তাঁর সমকক্ষ কেউ নেই। (৪)',
  },
  113: {
    arabic: 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ﴿١﴾ مِنْ شَرِّ مَا خَلَقَ ﴿٢﴾ وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ ﴿٣﴾ وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ﴿٤﴾ وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ ﴿٥﴾',
    meaning_bn: 'বলো, আমি ভোরের পালনকর্তার কাছে আশ্রয় চাই। (১) তিনি যা সৃষ্টি করেছেন তার অনিষ্ট থেকে। (২) অন্ধকার রাতের অনিষ্ট থেকে, যখন তা ছেয়ে যায়। (৩) গিঁটে ফুঁ দেওয়া জাদুকরদের অনিষ্ট থেকে। (৪) আর হিংসুকের অনিষ্ট থেকে, যখন সে হিংসা করে। (৫)',
  },
  114: {
    arabic: 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ ﴿١﴾ مَلِكِ النَّاسِ ﴿٢﴾ إِلَٰهِ النَّاسِ ﴿٣﴾ مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ﴿٤﴾ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ﴿٥﴾ مِنَ الْجِنَّةِ وَالنَّاسِ ﴿٦﴾',
    meaning_bn: 'বলো, আমি মানুষের পালনকর্তার কাছে আশ্রয় চাই। (১) মানুষের বাদশাহর কাছে। (২) মানুষের উপাস্যের কাছে। (৩) কুমন্ত্রণাদাতার অনিষ্ট থেকে, যে পিছিয়ে যায়। (৪) যে মানুষের বুকে কুমন্ত্রণা দেয়। (৫) জিন ও মানুষের মধ্য থেকে। (৬)',
  },
};
// Well-known hadith, own plain Bengali translation, source labelled with
// the numbering we are confident of.
const HADITH = [
  { text: 'সব কাজ নিয়তের ওপর নির্ভর করে, আর প্রত্যেক মানুষ তাই পাবে যা সে নিয়ত করেছে।', source: 'সহিহ বুখারি ১', book: 'সহিহ বুখারি' },
  { text: 'লজ্জা ঈমানের একটি শাখা।', source: 'সহিহ বুখারি ৯', book: 'সহিহ বুখারি' },
  { text: 'মুসলিম সেই ব্যক্তি, যার জিহ্বা ও হাত থেকে অন্য মুসলিমরা নিরাপদ থাকে।', source: 'সহিহ বুখারি ১০', book: 'সহিহ বুখারি' },
  { text: 'তোমাদের কেউ ততক্ষণ পূর্ণ মুমিন হতে পারবে না, যতক্ষণ না সে নিজের জন্য যা পছন্দ করে, তার ভাইয়ের জন্যও তা-ই পছন্দ করে।', source: 'সহিহ বুখারি ১৩', book: 'সহিহ বুখারি' },
  { text: 'সহজ করো, কঠিন করো না; সুসংবাদ দাও, মানুষকে দূরে ঠেলে দিও না।', source: 'সহিহ বুখারি ৬৯', book: 'সহিহ বুখারি' },
  { text: 'তোমাদের মধ্যে সর্বোত্তম সেই ব্যক্তি, যে কুরআন শেখে এবং অন্যকে শেখায়।', source: 'সহিহ বুখারি ৫০২৭', book: 'সহিহ বুখারি' },
  { text: 'যে ব্যক্তি আল্লাহ ও শেষ দিনের ওপর ঈমান রাখে, সে যেন ভালো কথা বলে, অথবা চুপ থাকে।', source: 'সহিহ বুখারি ৬০১৮', book: 'সহিহ বুখারি' },
  { text: 'জিবরাইল (আ.) প্রতিবেশীর ব্যাপারে আমাকে এত বেশি ওসিয়ত করতে থাকলেন যে আমার মনে হলো, প্রতিবেশীকে হয়তো উত্তরাধিকারী বানিয়ে দেওয়া হবে।', source: 'সহিহ বুখারি ৬০১৪', book: 'সহিহ বুখারি' },
  { text: 'দুনিয়াতে এমনভাবে থাকো, যেন তুমি একজন অপরিচিত মানুষ অথবা একজন পথিক।', source: 'সহিহ বুখারি ৬৪১৬', book: 'সহিহ বুখারি' },
  { text: 'পবিত্রতা ঈমানের অর্ধেক, আর আলহামদুলিল্লাহ মিজান (দাঁড়িপাল্লা) পূর্ণ করে দেয়।', source: 'সহিহ মুসলিম ২২৩', book: 'সহিহ মুসলিম' },
  { text: 'আল্লাহ সুন্দর এবং তিনি সৌন্দর্য পছন্দ করেন।', source: 'সহিহ মুসলিম ৯১', book: 'সহিহ মুসলিম' },
  { text: 'জ্ঞান অর্জন করা প্রত্যেক মুসলিমের ওপর ফরজ।', source: 'ইবনে মাজাহ ২২৪', book: 'সুনান ইবনে মাজাহ' },
  { text: 'দোয়াই হলো ইবাদত।', source: 'আবু দাউদ ১৪৭৯', book: 'সুনান আবু দাউদ' },
  { text: 'সাত শ্রেণির মানুষকে আল্লাহ তাঁর আরশের ছায়ায় জায়গা দেবেন, যেদিন তাঁর ছায়া ছাড়া কোনো ছায়া থাকবে না — তাদের একজন ন্যায়পরায়ণ শাসক, আরেকজন সেই যুবক যে আল্লাহর ইবাদতে বড় হয়েছে।', source: 'সহিহ বুখারি ৬৬০', book: 'সহিহ বুখারি' },
];
const DUAS = [
  { title: 'ঘুম থেকে ওঠার দোয়া', arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ', meaning_bn: 'সব প্রশংসা আল্লাহর, যিনি আমাদের মৃত্যুর (ঘুমের) পর আবার জীবিত করলেন; আর তাঁর দিকেই ফিরে যেতে হবে।' },
  { title: 'ঘুমানোর দোয়া', arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', meaning_bn: 'হে আল্লাহ! তোমার নামেই আমি মরি (ঘুমাই) এবং বাঁচি (জাগি)।' },
  { title: 'খাওয়ার আগে', arabic: 'بِسْمِ اللَّهِ', meaning_bn: 'আল্লাহর নামে (খাওয়া শুরু করছি)।' },
  { title: 'খাওয়ার পরে', arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَ وَسَقَى وَسَوَّغَهُ وَجَعَلَ لَهُ مَخْرَجًا', meaning_bn: 'সব প্রশংসা আল্লাহর, যিনি খাওয়ালেন, পান করালেন, সহজে গিলিয়ে দিলেন এবং তা বের হওয়ার পথ করে দিলেন।' },
  { title: 'বাথরুমে ঢোকার দোয়া', arabic: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْخُبُثِ وَالْخَبَائِثِ', meaning_bn: 'হে আল্লাহ! আমি তোমার কাছে আশ্রয় চাই সব খারাপ জিন ও শয়তান থেকে।' },
  { title: 'বাথরুম থেকে বের হওয়ার দোয়া', arabic: 'غُفْرَانَكَ', meaning_bn: '(হে আল্লাহ!) তোমার ক্ষমা চাই।' },
  { title: 'ঘর থেকে বের হওয়ার দোয়া', arabic: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', meaning_bn: 'আল্লাহর নামে বের হলাম, আল্লাহর ওপর ভরসা করলাম; আল্লাহ ছাড়া কোনো শক্তি ও ক্ষমতা নেই।' },
  { title: 'ঘরে ঢোকার দোয়া', arabic: 'بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى رَبِّنَا تَوَكَّلْنَا', meaning_bn: 'আল্লাহর নামে আমরা ঢুকলাম, আল্লাহর নামে আমরা বের হলাম, আর আমাদের পালনকর্তার ওপরই ভরসা করলাম।' },
  { title: 'মসজিদে ঢোকার দোয়া', arabic: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ', meaning_bn: 'হে আল্লাহ! আমার জন্য তোমার রহমতের দরজাগুলো খুলে দাও।' },
  { title: 'মসজিদ থেকে বের হওয়ার দোয়া', arabic: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ', meaning_bn: 'হে আল্লাহ! আমি তোমার কাছে তোমার অনুগ্রহ চাই।' },
  { title: 'পিতামাতার জন্য দোয়া', arabic: 'رَبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا', meaning_bn: 'হে আমার পালনকর্তা! তাঁদের দুজনের ওপর রহম করো, যেমন তাঁরা ছোটবেলায় আমাকে লালন-পালন করেছেন। (সূরা ইসরা ১৭:২৪)' },
  { title: 'জ্ঞান বৃদ্ধির দোয়া', arabic: 'رَبِّ زِدْنِي عِلْمًا', meaning_bn: 'হে আমার পালনকর্তা! আমার জ্ঞান বাড়িয়ে দাও। (সূরা ত্বা-হা ২০:১১৪)' },
  { title: 'দুনিয়া ও আখিরাতের কল্যাণের দোয়া', arabic: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', meaning_bn: 'হে আমাদের পালনকর্তা! আমাদের দুনিয়াতে কল্যাণ দাও, আখিরাতেও কল্যাণ দাও, আর আমাদের জাহান্নামের আগুনের শাস্তি থেকে বাঁচাও। (সূরা বাকারা ২:২০১)' },
  { title: 'অসুস্থের জন্য দোয়া', arabic: 'اللَّهُمَّ رَبَّ النَّاسِ، أَذْهِبِ الْبَاسَ، اشْفِ أَنْتَ الشَّافِي، لَا شِفَاءَ إِلَّا شِفَاؤُكَ، شِفَاءً لَا يُغَادِرُ سَقَمًا', meaning_bn: 'হে আল্লাহ, মানুষের পালনকর্তা! কষ্ট দূর করে দাও, সুস্থ করে দাও — তুমিই সুস্থতাদানকারী। তোমার সুস্থতা ছাড়া কোনো সুস্থতা নেই; এমন সুস্থতা দাও যাতে কোনো রোগ বাকি না থাকে।' },
];
const HAJJ = [
  { title: 'ইহরাম ও নিয়ত', text: 'মিকাত থেকে ইহরাম বেঁধে হজের নিয়ত করা হয় এবং তালবিয়া পড়া হয়: লাব্বাইক আল্লাহুম্মা লাব্বাইক…' },
  { title: 'মক্কায় পৌঁছে তাওয়াফ ও সাঈ', text: 'কাবা শরিফের চারদিকে সাতবার তাওয়াফ করা হয়, তারপর সাফা ও মারওয়া পাহাড়ের মধ্যে সাতবার সাঈ করা হয়।' },
  { title: '৮ জিলহজ — মিনা', text: '৮ জিলহজ হাজিরা মিনায় যান এবং সেখানে রাত কাটান, পাঁচ ওয়াক্ত নামাজ পড়েন।' },
  { title: '৯ জিলহজ — আরাফাত', text: '৯ জিলহজ আরাফাতের ময়দানে অবস্থান করা হজের সবচেয়ে বড় রুকন। দুপুর থেকে সূর্যাস্ত পর্যন্ত দোয়া ও জিকিরে কাটানো হয়।' },
  { title: 'মুযদালিফায় রাত', text: 'সূর্যাস্তের পর মুযদালিফায় গিয়ে মাগরিব ও এশা একসঙ্গে পড়া হয় এবং রাত কাটানো হয়; এখান থেকে কঙ্কর সংগ্রহ করা হয়।' },
  { title: '১০ জিলহজ — রমি, কুরবানি, মাথা মুণ্ডানো', text: 'বড় জামরায় সাতটি কঙ্কর মারা হয়, তারপর কুরবানি করা হয় এবং মাথা মুণ্ডানো বা চুল ছোট করা হয়।' },
  { title: 'তাওয়াফে জিয়ারত', text: 'মক্কায় ফিরে কাবা তাওয়াফ (তাওয়াফে জিয়ারত) করা হয়; যাঁরা আগে সাঈ করেননি তাঁরা সাঈও করেন।' },
  { title: 'মিনায় অবস্থান ও রমি', text: '১১, ১২ (ও প্রয়োজনে ১৩) জিলহজ মিনায় থেকে প্রতিদিন তিন জামরায় কঙ্কর মারা হয়।' },
  { title: 'বিদায়ী তাওয়াফ', text: 'মক্কা ছাড়ার আগে শেষবার কাবা তাওয়াফ করে বিদায় নেওয়া হয়।' },
];

// ---------- ইংরেজি শেখা (seed) ----------
const EN_VOCAB = [
  ['water', 'পানি', 'I drink water every day.'], ['food', 'খাবার', 'The food is hot.'],
  ['house', 'বাড়ি', 'My house is near the river.'], ['school', 'বিদ্যালয়', 'Children go to school.'],
  ['book', 'বই', 'This is a good book.'], ['friend', 'বন্ধু', 'He is my friend.'],
  ['morning', 'সকাল', 'Good morning!'], ['night', 'রাত', 'Good night.'],
  ['today', 'আজ', 'Today is Friday.'], ['tomorrow', 'আগামীকাল', 'We will go tomorrow.'],
  ['market', 'বাজার', 'The market is crowded.'], ['money', 'টাকা', 'I need some money.'],
  ['work', 'কাজ', 'I work every day.'], ['road', 'রাস্তা', 'The road is long.'],
  ['river', 'নদী', 'The river is wide.'], ['sea', 'সমুদ্র', 'Cox’s Bazar is by the sea.'],
  ['rain', 'বৃষ্টি', 'Rain is falling.'], ['sun', 'সূর্য', 'The sun rises in the east.'],
  ['mother', 'মা', 'My mother cooks rice.'], ['father', 'বাবা', 'My father is a farmer.'],
  ['child', 'শিশু', 'The child is playing.'], ['village', 'গ্রাম', 'Our village is beautiful.'],
  ['city', 'শহর', 'Dhaka is a big city.'], ['doctor', 'ডাক্তার', 'Call a doctor.'],
  ['teacher', 'শিক্ষক', 'Our teacher is kind.'], ['student', 'ছাত্র/ছাত্রী', 'I am a student.'],
  ['happy', 'খুশি', 'I am very happy.'], ['good', 'ভালো', 'You are a good man.'],
  ['big', 'বড়', 'It is a big fish.'], ['small', 'ছোট', 'A small boat.'],
  ['new', 'নতুন', 'A new phone.'], ['old', 'পুরোনো/বৃদ্ধ', 'An old house.'],
  ['come', 'আসা', 'Please come here.'], ['go', 'যাওয়া', 'I go to the market.'],
  ['eat', 'খাওয়া', 'We eat rice.'], ['read', 'পড়া', 'Read the news.'],
  ['write', 'লেখা', 'Write your name.'], ['speak', 'কথা বলা', 'Speak slowly, please.'],
].map(([en, bnw, example]) => ({ en, bn: bnw, example }));
const EN_LESSONS = [
  { title: 'পাঠ ১: পরিচয় দেওয়া', body: 'My name is … = আমার নাম …। I am from Bangladesh = আমি বাংলাদেশ থেকে এসেছি। I live in Ukhiya = আমি উখিয়ায় থাকি। Nice to meet you = আপনার সঙ্গে দেখা হয়ে ভালো লাগল।' },
  { title: 'পাঠ ২: প্রতিদিনের বাক্য', body: 'How are you? = আপনি কেমন আছেন? I am fine = আমি ভালো আছি। Thank you = ধন্যবাদ। Please = দয়া করে। Excuse me = মাফ করবেন।' },
  { title: 'পাঠ ৩: I am / You are / He is', body: 'I am a student = আমি একজন ছাত্র। You are my friend = তুমি আমার বন্ধু। He is a teacher = তিনি একজন শিক্ষক। She is happy = সে খুশি। They are farmers = তাঁরা কৃষক।' },
  { title: 'পাঠ ৪: প্রশ্ন করা', body: 'What is this? = এটা কী? Where is the market? = বাজার কোথায়? When will you come? = তুমি কখন আসবে? How much is it? = এটার দাম কত?' },
  { title: 'পাঠ ৫: সংখ্যা ১–১০', body: 'One ১, Two ২, Three ৩, Four ৪, Five ৫, Six ৬, Seven ৭, Eight ৮, Nine ৯, Ten ১০। যেমন: I have two books = আমার দুটি বই আছে।' },
  { title: 'পাঠ ৬: সময় বলা', body: 'What time is it? = এখন কয়টা বাজে? It is five o’clock = এখন পাঁচটা বাজে। In the morning = সকালে, at night = রাতে, every day = প্রতিদিন।' },
];

export async function handlePhase7(ctx) {
  const { res, url, method, seg, body, me, ip, send, err, needAuth,
    q, one, run, decoratePost, isStaff, rateLimited, S } = ctx;
  const param = (k) => (url.searchParams.get(k) || '').trim();
  const ok = (data, status = 200) => { send(res, status, data); return true; };
  const fail = (status, msg) => { err(res, status, msg); return true; };
  const userName = (id) => one('SELECT name FROM users WHERE id=?', id)?.name || '';
  const NEWS_WHERE = "type='news' AND status='active' AND publish_state='published'";

  // Frontend field aliases (phase7.tsx) -> backend contract names.
  if (body && typeof body === 'object') {
    body.area ??= body.place;
    body.contact ??= body.phone;
    body.desc ??= body.details ?? body.description;
    body.kind ??= body.type;
    body.target ??= body.target_amount;
    body.item ??= body.name;
    body.price_note ??= body.price != null && body.price !== '' ? String(body.price) : undefined;
    body.note ??= body.address;
    if (seg[0] === 'tuition' && !body.role)
      body.role = /চাই|খুঁজ/.test(String(body.title || '')) ? 'student' : 'teacher';
    if (seg[0] === 'tuition') {
      body.subject = [body.title, body.subject, body.class_level].filter(Boolean).join(' · ');
    }
    if (seg[0] === 'places') {
      const catMap = { 'মসজিদ': 'mosque', 'হাসপাতাল': 'hospital', 'স্কুল': 'school', 'বাজার': 'market', 'অন্যান্য': 'other' };
      if (catMap[body.cat]) body.cat = catMap[body.cat];
      body.address ??= body.place;
    }
    if (seg[0] === 'factchecks') {
      const vMap = { true: 'সত্য', false: 'মিথ্যা', misleading: 'বিভ্রান্তিকর', pending: 'যাচাই চলছে' };
      if (vMap[body.verdict]) body.verdict = vMap[body.verdict];
    }
  }
  // places ?cat= may arrive as Bengali label from the UI
  const placeCatParam = () => {
    const catMap = { 'মসজিদ': 'mosque', 'হাসপাতাল': 'hospital', 'স্কুল': 'school', 'বাজার': 'market', 'অন্যান্য': 'other' };
    const c = param('cat');
    return catMap[c] || c;
  };

  // ================= ১. জাগো চ্যাট =================
  if (seg[0] === 'jago-chat' && method === 'POST') {
    if (rateLimited(ip, 'jago-chat', 30, 60_000))
      return fail(429, 'অনেক বেশি প্রশ্ন — একটু পরে আবার চেষ্টা করুন');
    const msg = S(body.message, 1000);
    if (!msg) return fail(400, 'প্রশ্ন লিখুন');
    const SUGGESTIONS = ['আজকের খবর', 'নামাজের সময়', 'আবহাওয়া', 'সেবা ঘর', 'উখিয়ার খবর'];
    const reply = (answer, source, cards = [], note = '', suggestions = SUGGESTIONS) =>
      ok({ answer, source, cards, suggestions, note });
    const newsCards = (rows) => rows.map((p) => ({
      title: p.headline || String(p.body || '').slice(0, 80),
      image: p.media_url || '', view: 'news', id: p.id,
    }));
    const newsAnswer = (rows, emptyMsg) => rows.length
      ? reply('সর্বশেষ খবরগুলো নিচে দিলাম — কার্ডে চাপ দিলে পুরো খবর পড়তে পারবেন।',
        'local', newsCards(rows), 'জাগো সীমান্তের নিজের প্রকাশিত খবর থেকে')
      : reply(emptyMsg, 'local', [], 'জাগো সীমান্তের নিজের প্রকাশিত খবর থেকে');

    // গণিত — বার্তার ভেতর থেকে হিসাবের অংশটুকু বের করে নেওয়া হয়
    // ("২৫×৪ কত?", "হিসাব করো 120/4" ইত্যাদি)
    const mathPart = (msg.match(/[0-9০-৯(][0-9০-৯\s.+\-*/%()×÷]*/)?.[0] || '').trim();
    const mathVal = /[0-9০-৯]/.test(mathPart) && /[+\-*/%×÷]/.test(mathPart.slice(1))
      ? evalMath(mathPart) : null;
    if (mathVal !== null)
      return reply(`উত্তর: ${bn(mathVal)}`, 'local', [], 'সার্ভারে হিসাব করে দেওয়া হয়েছে');

    // সালাম / সম্ভাষণ
    if (/আসসালামু|সালাম|হ্যালো|hello|hi\b/i.test(msg) && msg.length <= 40)
      return reply('ওয়ালাইকুমুস সালাম! আমি জাগো সীমান্ত। খবর, নামাজের সময়, আবহাওয়া, সেবা ঘর — যা জানতে চান জিজ্ঞেস করুন।',
        'local');

    // নামাজের সময়
    if (/নামাজ|ফজর|যোহর|জোহর|আসর|মাগরিব|এশা|সেহরি|ইফতার/.test(msg)) {
      const t = prayerTimes(COX.lat, COX.lng, 360, dhakaToday());
      return reply(`আজ ${COX.name} এলাকার নামাজের সময় (বাংলাদেশ সময়):\n`
        + `🌅 ফজর: ${bnTime12(t.fajr)}\n☀️ সূর্যোদয়: ${bnTime12(t.sunrise)}\n`
        + `🕛 যোহর: ${bnTime12(t.dhuhr)}\n🌤️ আসর: ${bnTime12(t.asr)}\n`
        + `🌇 মাগরিব: ${bnTime12(t.maghrib)}\n🌙 এশা: ${bnTime12(t.isha)}`,
        'local', [], 'সূর্যের অবস্থান থেকে সার্ভারে হিসাব করা — মসজিদের সময়ের সঙ্গে মিলিয়ে নিন');
    }

    // আবহাওয়া
    if (/আবহাওয়া|বৃষ্টি হবে|তাপমাত্রা|গরম কেমন|weather/i.test(msg)) {
      try {
        const w = await coxWeather();
        const c = w.current || {};
        const d = w.daily || {};
        return reply(`আজ ${COX.name}র আবহাওয়া: ${WEATHER_BN(c.weather_code)}, তাপমাত্রা ${bn(Math.round(c.temperature_2m))}°C, `
          + `বাতাস ঘণ্টায় ${bn(Math.round(c.wind_speed_10m))} কিমি, আর্দ্রতা ${bn(Math.round(c.relative_humidity_2m))}%। `
          + `আজ সর্বোচ্চ ${bn(Math.round(d.temperature_2m_max?.[0]))}°C, সর্বনিম্ন ${bn(Math.round(d.temperature_2m_min?.[0]))}°C।`,
          'local', [], 'তথ্য: Open-Meteo (ফ্রি আবহাওয়া সেবা)');
      } catch {
        return reply('দুঃখিত, এখন আবহাওয়ার তথ্য আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।',
          'local', [], 'আবহাওয়া সেবা (Open-Meteo) থেকে তথ্য আসেনি — বানানো তথ্য দেওয়া হয় না');
      }
    }

    // তারিখ / সময়
    if (/তারিখ|আজ কী বার|আজ কি বার|কয়টা বাজে|সময় কত|এখন সময়/.test(msg)) {
      const d = dhakaNow();
      const days = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
      const months = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই',
        'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
      const hh = String(d.getUTCHours()).padStart(2, '0');
      const mm = String(d.getUTCMinutes()).padStart(2, '0');
      return reply(`আজ ${days[d.getUTCDay()]}, ${bn(d.getUTCDate())} ${months[d.getUTCMonth()]} ${bn(d.getUTCFullYear())}। `
        + `বাংলাদেশে এখন সময় ${bnTime12(hh + ':' + mm)}।`, 'local');
    }

    // কীভাবে… (সাহায্য)
    if (/কীভাবে|কিভাবে|কেমনে/.test(msg)) {
      const how = [
        [/খবর|সংবাদ/, 'খবর পাঠাতে: মেনু থেকে "রিপোর্টার" অংশে যান, অথবা অ্যাডমিন হলে "নতুন খবর লিখুন" থেকে শিরোনাম, এলাকা, বিবরণ ও ছবি দিয়ে প্রকাশ করুন। সাধারণ পাঠক খবর পাঠালে অ্যাডমিন যাচাই করে প্রকাশ করেন।'],
        [/পোস্ট/, 'পোস্ট করতে: হোমে ওপরের "কী ভাবছেন?" বাক্সে চাপ দিন, লেখা/ছবি/ভিডিও যোগ করে পোস্ট বোতামে চাপ দিন।'],
        [/রিল/, 'রিল বানাতে: রিলস অংশে গিয়ে ➕ আপলোড বোতামে চাপ দিন, ভিডিও বেছে শিরোনাম দিয়ে আপলোড করুন।'],
        [/গ্রুপ/, 'গ্রুপে যোগ দিতে: মেনু থেকে "গ্রুপ" খুলুন, পছন্দের গ্রুপে "যোগ দিন" চাপ দিন। নিজে গ্রুপ বানাতেও পারবেন একই জায়গা থেকে।'],
        [/অ্যাকাউন্ট|একাউন্ট|রেজিস্টার|লগইন/, 'অ্যাকাউন্ট খুলতে: প্রথম পর্দায় নাম, ইমেইল ও পাসওয়ার্ড দিয়ে "অ্যাকাউন্ট খুলুন" চাপ দিন। পরে একই ইমেইল-পাসওয়ার্ডে লগইন করবেন।'],
        [/বই/, 'বই পড়তে: মেনু থেকে "বইঘর" খুলুন — ৬৫টি বই আছে, যেকোনো বইয়ে চাপ দিলে অধ্যায় ধরে পড়া ও শোনা যাবে।'],
        [/সেবা/, 'সেবা পেতে: "সেবা ঘর" খুলুন — ১৩টি টুলে মোট ২৬১টি সেবা আছে। টুলে চাপ দিলে সেই বিষয়ের সেবাগুলো আসবে।'],
      ];
      for (const [re, text] of how) if (re.test(msg)) return reply(text, 'local');
      return reply('কী জানতে চান একটু বিস্তারিত লিখুন — যেমন: "কীভাবে পোস্ট করব?", "কীভাবে খবর পাঠাব?", "কীভাবে রিল আপলোড করব?"', 'local');
    }

    // বই — শুধু বই/book বললেই (মালিকের নিয়ম: চ্যাট বইয়ের সঙ্গে বাঁধা নয়)
    if (/বই|book/i.test(msg)) {
      const term = msg.replace(/বই|book|আছে|কি|কী|দেখাও|খুঁজুন|পড়তে চাই|[?？।,]/gi, '')
        .replace(/\s+/g, ' ').trim();
      const findBooks = (t) => q(`SELECT id,slug,title,cat FROM books
        WHERE title LIKE ? OR cat LIKE ? ORDER BY sort LIMIT 6`, '%' + t + '%', '%' + t + '%');
      let rows = term ? findBooks(term) : q('SELECT id,slug,title,cat FROM books ORDER BY sort LIMIT 6');
      if (!rows.length && term.includes(' '))
        for (const w of term.split(' ')) { if (w.length >= 3) { rows = findBooks(w); if (rows.length) break; } }
      if (!rows.length)
        return reply('এই নামে বইঘরে বই পাওয়া যায়নি। বইঘরে মোট ৬৫টি বই আছে — মেনু থেকে "বইঘর" খুলে দেখুন।', 'local');
      return reply('বইঘর থেকে এই বইগুলো পেলাম — কার্ডে চাপ দিলে বই খুলবে:',
        'local', rows.map((b) => ({ title: b.title, image: '', view: 'book', id: b.id })),
        'জাগো সীমান্ত বইঘর (৬৫টি বই)');
    }

    // আজকের খবর (ঢাকার তারিখ)
    if (/আজকের খবর|আজকের শিরোনাম/.test(msg)) {
      const rows = q(`SELECT * FROM posts WHERE ${NEWS_WHERE}
        AND date(created_at, '+6 hours') = ? ORDER BY id DESC LIMIT 6`, dhakaToday());
      return newsAnswer(rows, 'আজ এখনো কোনো খবর প্রকাশ হয়নি। পুরোনো খবরকে আজকের বলে দেখানো হয় না — সর্বশেষ খবর দেখতে লিখুন "সর্বশেষ খবর"।');
    }

    // এলাকার খবর
    const area = ['উখিয়া', 'টেকনাফ', 'কক্সবাজার', 'সীমান্ত'].find((a) => msg.includes(a));
    if (area && /খবর|সংবাদ|কী হচ্ছে|কি হচ্ছে/.test(msg)) {
      const rows = q(`SELECT * FROM posts WHERE ${NEWS_WHERE}
        AND (place LIKE ? OR headline LIKE ? OR body LIKE ? OR category LIKE ?)
        ORDER BY id DESC LIMIT 6`, ...Array(4).fill('%' + area + '%'));
      return newsAnswer(rows, `${area} এলাকার কোনো খবর এখনো আমাদের কাছে প্রকাশ হয়নি।`);
    }

    // সর্বশেষ খবর / শিরোনাম
    if (/খবর|শিরোনাম|সংবাদ/.test(msg)) {
      const rows = q(`SELECT * FROM posts WHERE ${NEWS_WHERE} ORDER BY id DESC LIMIT 6`);
      return newsAnswer(rows, 'এখনো কোনো খবর প্রকাশ হয়নি।');
    }

    // সেবা ঘর: "সেবা" বললে বা সেবার নাম মিললে
    const seed = loadServices();
    const svcMatch = seed.services
      .filter((s) => s.name.length >= 3 && msg.includes(s.name))
      .sort((a, b) => b.name.length - a.name.length).slice(0, 6);
    if (svcMatch.length)
      return reply('সেবা ঘরে এই সেবাগুলো আছে — কার্ডে চাপ দিলে সেবা খুলবে:', 'local',
        svcMatch.map((s) => ({ title: `${s.icon} ${s.name}`, image: '', view: 'sebaghar', id: s.id })),
        'জাগো সীমান্ত সেবা ঘর (২৬১টি সেবা)');
    if (/সেবা/.test(msg)) {
      const term = msg.replace(/সেবা ঘর|সেবা|আছে|কি|কী|দেখাও|খুঁজুন|চাই/g, '').trim();
      const found = term
        ? seed.services.filter((s) => s.name.includes(term) || s.cat.includes(term)
            || (s.query || '').includes(term)).slice(0, 6)
        : [];
      if (found.length)
        return reply('সেবা ঘরে এই সেবাগুলো পেলাম:', 'local',
          found.map((s) => ({ title: `${s.icon} ${s.name}`, image: '', view: 'sebaghar', id: s.id })),
          'জাগো সীমান্ত সেবা ঘর (২৬১টি সেবা)');
      return reply(`জাগো সীমান্ত সেবা ঘরে ১৩টি টুলে মোট ${bn(seed.total)}টি সেবা আছে:\n`
        + seed.tools.map((t) => `${t.icon} ${t.name} — ${bn(t.count)}টি`).join('\n')
        + '\nযে সেবা দরকার তার নাম লিখুন, যেমন: "জন্ম নিবন্ধন" বা "পাসপোর্ট"।',
        'local', [], 'জাগো সীমান্ত সেবা ঘর');
    }

    // Gemini (চাবি থাকলে), নইলে সৎ স্থানীয় উত্তর
    if (process.env.GEMINI_API_KEY) {
      try {
        const answer = await geminiText(
          'তুমি "জাগো সীমান্ত" নামের বাংলা সংবাদ অ্যাপের সহকারী। সহজ বাংলায়, সংক্ষেপে উত্তর দাও। '
          + 'নিশ্চিত না হলে তা বলে দাও, বানানো তথ্য দিও না। প্রশ্ন: ' + msg);
        if (answer)
          return reply(answer, 'gemini', [],
            'AI (Gemini) উত্তর — ভুল হতে পারে, গুরুত্বপূর্ণ তথ্য যাচাই করে নিন');
      } catch { /* নিচে সৎ বিকল্প */ }
    }
    return reply('এই প্রশ্নের উত্তর আমার নিজের তথ্যে নেই। আমি এসব জানি: আজকের খবর, এলাকার খবর, '
      + 'নামাজের সময়, আবহাওয়া, তারিখ-সময়, সেবা ঘরের ২৬১টি সেবা, বইঘরের বই, আর হিসাব (যেমন ২৫×৪)। '
      + 'নিচের যেকোনো একটিতে চাপ দিন বা ওইভাবে লিখুন।', 'local', [],
      process.env.GEMINI_API_KEY ? 'AI সেবা এখন সাড়া দিচ্ছে না'
        : 'সাধারণ প্রশ্নের AI উত্তর এখনো যুক্ত হয়নি (Gemini চাবি config required)');
  }

  // ================= ২. সেবা ঘর =================
  if (seg[0] === 'sebaghar' && method === 'GET' && !seg[1]) {
    const seed = loadServices();
    const query = param('q'), cat = param('cat');
    let services = seed.services;
    if (cat) services = services.filter((s) => s.cat === cat);
    if (query) services = services.filter((s) => s.name.includes(query)
      || s.cat.includes(query) || (s.query || '').includes(query));
    return ok({ tools: seed.tools, services, total: services.length, grand_total: seed.total });
  }
  if (seg[0] === 'sebaghar' && method === 'GET' && seg[1]) {
    const seed = loadServices();
    const service = seed.services.find((s) => s.id === Number(seg[1]));
    if (!service) return fail(404, 'সেবা পাওয়া যায়নি');
    const words = [...new Set((service.name + ' ' + (service.query || ''))
      .split(/[\s\-–—,()]+/).filter((w) => w.length >= 3))].slice(0, 4);
    let related = [];
    if (words.length) {
      const cond = words.map(() =>
        '(headline LIKE ? OR body LIKE ? OR place LIKE ? OR category LIKE ?)').join(' OR ');
      const args = words.flatMap((w) => Array(4).fill('%' + w + '%'));
      related = q(`SELECT * FROM posts WHERE ${NEWS_WHERE} AND (${cond})
        ORDER BY id DESC LIMIT 5`, ...args).map((p) => decoratePost(p, me?.id));
    }
    return ok({ service, related_news: related });
  }

  // ================= ৩. ইসলামিক =================
  if (seg[0] === 'islamic' && method === 'GET' && !seg[1]) {
    return ok({
      surahs: SURAHS.map(([name_bn, name_ar, ayahs], i) =>
        ({ n: i + 1, name_bn, name_ar, ayahs, has_text: !!SURAH_TEXT[i + 1] })),
      hadith: HADITH, duas: DUAS, hajj: HAJJ,
      source_note: 'সূরার আরবি মূল পাঠ কুরআন থেকে; বাংলা অর্থ সরল অনুবাদ। হাদিসের উৎস প্রতিটির সঙ্গে দেওয়া আছে। '
        + 'হজের ধাপগুলো সংক্ষেপ — বিস্তারিত জানতে আলেম বা অফিসিয়াল হজ গাইড দেখুন।',
    });
  }
  if (seg[0] === 'islamic' && seg[1] === 'surah' && method === 'GET') {
    const n = Number(seg[2]);
    if (!Number.isInteger(n) || n < 1 || n > 114) return fail(404, 'সূরা পাওয়া যায়নি');
    const [name_bn, name_ar, ayahs] = SURAHS[n - 1];
    const text = SURAH_TEXT[n];
    if (!text)
      return ok({ error: 'এই সূরার পাঠ এখনো যোগ হয়নি', has_text: false,
        surah: { n, name_bn, name_ar, ayahs } }, 404);
    return ok({ surah: { n, name_bn, name_ar, ayahs, arabic: text.arabic,
      meaning_bn: text.meaning_bn,
      source: 'কুরআন (আরবি মূল পাঠ); বাংলা অর্থ সরল অনুবাদ' } });
  }

  // ================= ৪. শিক্ষা: কোর্স + ইংরেজি =================
  if (seg[0] === 'education' && seg[1] === 'english' && method === 'GET') {
    const start = Date.UTC(dhakaNow().getUTCFullYear(), 0, 0);
    const dayOfYear = Math.floor((Date.UTC(dhakaNow().getUTCFullYear(),
      dhakaNow().getUTCMonth(), dhakaNow().getUTCDate()) - start) / 864e5);
    return ok({ word_of_day: EN_VOCAB[dayOfYear % EN_VOCAB.length],
      vocab: EN_VOCAB, lessons: EN_LESSONS });
  }
  if (seg[0] === 'courses' && method === 'GET' && !seg[1]) {
    const courses = q(`SELECT c.id, c.title, c.description AS desc, c.description, c.created_at,
        u.name AS teacher_name,
        (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id=c.id) AS lesson_count
      FROM courses c JOIN users u ON u.id=c.teacher_id ORDER BY c.id DESC LIMIT 100`);
    return ok({ courses });
  }
  if (seg[0] === 'courses' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const title = S(body.title, 200);
    if (!title) return fail(400, 'কোর্সের নাম দিন');
    const r = run('INSERT INTO courses(teacher_id,title,description) VALUES(?,?,?)',
      me.id, title, S(body.desc, 2000));
    return ok({ course: { id: Number(r.lastInsertRowid), title, desc: S(body.desc, 2000),
      teacher_name: me.name, lesson_count: 0 } }, 201);
  }
  if (seg[0] === 'courses' && seg[1] && method === 'GET' && !seg[2]) {
    const course = one(`SELECT c.id, c.title, c.description AS desc, c.description, c.created_at,
        c.teacher_id, u.name AS teacher_name,
        (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id=c.id) AS lesson_count
      FROM courses c JOIN users u ON u.id=c.teacher_id WHERE c.id=?`, Number(seg[1]));
    if (!course) return fail(404, 'কোর্স পাওয়া যায়নি');
    const lessons = q(`SELECT id,title,body,idx FROM course_lessons
      WHERE course_id=? ORDER BY idx, id`, course.id);
    const progress = me ? q(`SELECT lesson_id FROM course_progress
      WHERE user_id=? AND course_id=? AND done=1`, me.id, course.id).map((r) => r.lesson_id) : [];
    return ok({ course, lessons, progress });
  }
  if (seg[0] === 'courses' && seg[2] === 'lessons' && method === 'POST') {
    if (needAuth()) return true;
    const course = one('SELECT * FROM courses WHERE id=?', Number(seg[1]));
    if (!course) return fail(404, 'কোর্স পাওয়া যায়নি');
    if (course.teacher_id !== me.id && !isStaff(me))
      return fail(403, 'শুধু কোর্সের শিক্ষক বা অ্যাডমিন পাঠ যোগ করতে পারবেন');
    const title = S(body.title, 200);
    if (!title) return fail(400, 'পাঠের নাম দিন');
    const idx = one('SELECT COALESCE(MAX(idx),-1)+1 n FROM course_lessons WHERE course_id=?',
      course.id).n;
    const r = run('INSERT INTO course_lessons(course_id,idx,title,body) VALUES(?,?,?,?)',
      course.id, idx, title, S(body.body, 20000));
    return ok({ lesson: { id: Number(r.lastInsertRowid), title, body: S(body.body, 20000), idx } }, 201);
  }
  if (seg[0] === 'courses' && seg[2] === 'progress' && method === 'POST') {
    if (needAuth()) return true;
    const lesson = one('SELECT * FROM course_lessons WHERE id=? AND course_id=?',
      Number(body.lesson_id), Number(seg[1]));
    if (!lesson) return fail(404, 'পাঠ পাওয়া যায়নি');
    run(`INSERT INTO course_progress(user_id,course_id,lesson_id,done,updated_at)
      VALUES(?,?,?,?,datetime('now'))
      ON CONFLICT(user_id,lesson_id) DO UPDATE SET done=excluded.done, updated_at=datetime('now')`,
      me.id, lesson.course_id, lesson.id, body.done === false ? 0 : 1);
    const progress = q(`SELECT lesson_id FROM course_progress
      WHERE user_id=? AND course_id=? AND done=1`, me.id, lesson.course_id)
      .map((r) => r.lesson_id);
    return ok({ ok: true, progress });
  }

  // ================= ৫. স্থানীয় সাহায্য / বিজ্ঞাপন =================
  // Generic list+post for simple user-submitted boards. Public read,
  // login required to post, own-item delete.
  const board = (segName, table, fields, opts = {}) => {
    if (seg[0] !== segName) return false;
    if (method === 'GET' && !seg[1]) {
      if (opts.authRead && needAuth()) return true;
      let where = opts.mineOnly ? `WHERE t.${opts.ownerCol}=?` : '';
      const args = opts.mineOnly ? [me.id] : [];
      if (opts.filter) {
        const [col, val] = opts.filter();
        if (val) { where += (where ? ' AND ' : 'WHERE ') + `t.${col}=?`; args.push(val); }
      }
      if (opts.search) {
        const query = param('q');
        if (query) {
          where += (where ? ' AND ' : 'WHERE ')
            + '(' + opts.search.map((c) => `t.${c} LIKE ?`).join(' OR ') + ')';
          args.push(...opts.search.map(() => '%' + query + '%'));
        }
      }
      const items = q(`SELECT t.*, u.name AS user_name FROM ${table} t
        JOIN users u ON u.id=t.${opts.ownerCol} ${where} ORDER BY t.id DESC LIMIT 100`, ...args)
        .map((x) => ({ ...x, place: x.place ?? x.area, phone: x.phone ?? x.contact,
          details: x.details ?? x.description, type: x.type ?? x.kind,
          price: x.price ?? x.price_note }));
      ok({ items });
      return true;
    }
    if (method === 'POST' && !seg[1]) {
      if (needAuth()) return true;
      const vals = {};
      for (const [field, max, required] of fields) {
        vals[field] = S(body[field], max);
        if (required && !vals[field]) { fail(400, 'দরকারি তথ্য দিন: ' + field); return true; }
      }
      if (opts.validate) {
        const msg = opts.validate(vals);
        if (msg) { fail(400, msg); return true; }
      }
      const cols = fields.map(([f]) => opts.colMap?.[f] || f);
      const r = run(`INSERT INTO ${table}(${opts.ownerCol},${cols.join(',')})
        VALUES(${['?', ...cols.map(() => '?')].join(',')})`,
        me.id, ...fields.map(([f]) => vals[f]));
      const item = one(`SELECT t.*, u.name AS user_name FROM ${table} t
        JOIN users u ON u.id=t.${opts.ownerCol} WHERE t.id=?`, Number(r.lastInsertRowid));
      ok({ item }, 201);
      return true;
    }
    if (method === 'DELETE' && seg[1] && opts.deletable) {
      if (needAuth()) return true;
      const row = one(`SELECT * FROM ${table} WHERE id=?`, Number(seg[1]));
      if (!row) { fail(404, 'পাওয়া যায়নি'); return true; }
      if (row[opts.ownerCol] !== me.id && !isStaff(me)) { fail(403, 'শুধু নিজেরটি মুছতে পারবেন'); return true; }
      run(`DELETE FROM ${table} WHERE id=?`, row.id);
      ok({ ok: true });
      return true;
    }
    return false;
  };

  if (board('appointments', 'appointments',
    [['type', 20, 1], ['provider_name', 120, 1], ['phone', 40], ['date', 10, 1],
     ['time', 20], ['note', 500]],
    { ownerCol: 'user_id', authRead: true, mineOnly: true, deletable: true,
      validate: (v) => !['doctor', 'legal'].includes(v.type) ? 'ধরন ঠিক নয় (doctor/legal)'
        : !isDate(v.date) ? 'তারিখ ঠিক নয়' : '' })) return true;

  if (board('tuition', 'tuition_posts',
    [['role', 20, 1], ['subject', 120, 1], ['area', 120], ['contact', 120], ['details', 1000]],
    { ownerCol: 'user_id', deletable: true,
      validate: (v) => !['teacher', 'student'].includes(v.role) ? 'ভূমিকা ঠিক নয় (teacher/student)' : '' })) return true;

  if (board('hotels', 'hotels',
    [['name', 160, 1], ['area', 120], ['phone', 40], ['price_note', 200], ['desc', 1000]],
    { ownerCol: 'user_id', deletable: true, colMap: { desc: 'description' },
      search: ['name', 'area'] })) return true;

  if (board('lost-found', 'lost_found',
    [['kind', 20, 1], ['title', 200, 1], ['area', 120], ['contact', 120], ['details', 1000]],
    { ownerCol: 'user_id', deletable: true,
      validate: (v) => !['lost', 'found'].includes(v.kind) ? 'ধরন ঠিক নয় (lost/found)' : '' })) return true;

  if (seg[0] === 'classifieds' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const title = S(body.title, 200);
    if (!title) return fail(400, 'শিরোনাম দিন');
    const price = Number(body.price) || 0;
    const r = run(`INSERT INTO classifieds(user_id,category,title,price,area,contact,details)
      VALUES(?,?,?,?,?,?,?)`, me.id, S(body.category, 80), title, price,
      S(body.area, 120), S(body.contact, 120), S(body.details, 1000));
    return ok({ item: one(`SELECT t.*, u.name AS user_name FROM classifieds t
      JOIN users u ON u.id=t.user_id WHERE t.id=?`, Number(r.lastInsertRowid)) }, 201);
  }
  if (board('classifieds', 'classifieds', [], { ownerCol: 'user_id', deletable: true,
    filter: () => ['category', param('cat')], search: ['title', 'area', 'details'] })) return true;

  if (board('volunteers', 'volunteers',
    [['name', 120, 1], ['area', 120], ['skills', 300], ['contact', 120]],
    { ownerCol: 'user_id', deletable: true, search: ['name', 'area', 'skills'] })) return true;

  if (seg[0] === 'places' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const name = S(body.name, 160);
    if (!name) return fail(400, 'জায়গার নাম দিন');
    const cat = ['mosque', 'hospital', 'school', 'market', 'other'].includes(body.cat)
      ? body.cat : 'other';
    const lat = Number.isFinite(Number(body.lat)) && body.lat !== '' && body.lat != null
      ? Number(body.lat) : null;
    const lng = Number.isFinite(Number(body.lng)) && body.lng !== '' && body.lng != null
      ? Number(body.lng) : null;
    const r = run(`INSERT INTO places(user_id,cat,name,area,address,lat,lng,phone)
      VALUES(?,?,?,?,?,?,?,?)`, me.id, cat, name, S(body.area, 120),
      S(body.address, 300), lat, lng, S(body.phone, 40));
    return ok({ item: one(`SELECT t.*, u.name AS user_name FROM places t
      JOIN users u ON u.id=t.user_id WHERE t.id=?`, Number(r.lastInsertRowid)) }, 201);
  }
  if (board('places', 'places', [], { ownerCol: 'user_id', deletable: true,
    filter: () => ['cat', placeCatParam()], search: ['name', 'area', 'address'] })) return true;

  // খাবারের দোকান + মেনু + অর্ডার (অর্ডার-ইচ্ছা মাত্র, টাকা নেওয়া হয় না)
  if (seg[0] === 'food-shops' && method === 'GET' && !seg[1]) {
    const items = q(`SELECT t.*, t.description AS desc, u.name AS user_name,
        (SELECT COUNT(*) FROM food_menu m WHERE m.shop_id=t.id) AS menu_count
      FROM food_shops t JOIN users u ON u.id=t.owner_id ORDER BY t.id DESC LIMIT 100`);
    return ok({ items });
  }
  if (seg[0] === 'food-shops' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const name = S(body.name, 160);
    if (!name) return fail(400, 'দোকানের নাম দিন');
    const r = run('INSERT INTO food_shops(owner_id,name,area,phone,description) VALUES(?,?,?,?,?)',
      me.id, name, S(body.area, 120), S(body.phone, 40), S(body.desc, 1000));
    return ok({ item: one(`SELECT t.*, t.description AS desc, u.name AS user_name
      FROM food_shops t JOIN users u ON u.id=t.owner_id WHERE t.id=?`,
      Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'food-shops' && seg[1] && method === 'GET' && !seg[2]) {
    const shop = one(`SELECT t.*, t.description AS desc, u.name AS user_name
      FROM food_shops t JOIN users u ON u.id=t.owner_id WHERE t.id=?`, Number(seg[1]));
    if (!shop) return fail(404, 'দোকান পাওয়া যায়নি');
    return ok({ shop, menu: q('SELECT *, item AS name FROM food_menu WHERE shop_id=? ORDER BY id', shop.id) });
  }
  if (seg[0] === 'food-shops' && seg[2] === 'menu' && method === 'POST') {
    if (needAuth()) return true;
    const shop = one('SELECT * FROM food_shops WHERE id=?', Number(seg[1]));
    if (!shop) return fail(404, 'দোকান পাওয়া যায়নি');
    if (shop.owner_id !== me.id && !isStaff(me))
      return fail(403, 'শুধু দোকানের মালিক মেনু যোগ করতে পারবেন');
    const item = S(body.item, 160);
    if (!item) return fail(400, 'খাবারের নাম দিন');
    const r = run('INSERT INTO food_menu(shop_id,item,price) VALUES(?,?,?)',
      shop.id, item, Number(body.price) || 0);
    return ok({ menu_item: one('SELECT * FROM food_menu WHERE id=?',
      Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'food-orders' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const shop = one('SELECT * FROM food_shops WHERE id=?', Number(body.shop_id));
    if (!shop) return fail(404, 'দোকান পাওয়া যায়নি');
    const items = S(body.items, 1000);
    if (!items) return fail(400, 'কী অর্ডার করবেন লিখুন');
    const r = run(`INSERT INTO food_orders(user_id,shop_id,items,note,phone,status)
      VALUES(?,?,?,?,?,'pending')`, me.id, shop.id, items, S(body.note, 500), S(body.phone, 40));
    return ok({ order: one('SELECT * FROM food_orders WHERE id=?', Number(r.lastInsertRowid)),
      note: 'অর্ডারের অনুরোধ পাঠানো হয়েছে — এখানে কোনো টাকা নেওয়া হয়নি। দোকান থেকে ফোনে নিশ্চিত করলে তবেই অর্ডার চূড়ান্ত হবে।' }, 201);
  }
  if (seg[0] === 'food-orders' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    const items = q(`SELECT o.*, s.name AS shop_name FROM food_orders o
      JOIN food_shops s ON s.id=o.shop_id WHERE o.user_id=? ORDER BY o.id DESC LIMIT 100`, me.id);
    return ok({ items });
  }

  if (seg[0] === 'ticket-links' && method === 'GET' && !seg[1])
    return ok({ links: TICKET_LINKS,
      note: 'সব লিংক বাইরের অফিসিয়াল সাইটের — টিকিট কেনা ও টাকা দেওয়া ওই সাইটেই হবে, এখানে নয়।' });

  // ================= ৬. আবহাওয়া সতর্কতা + দুর্যোগ =================
  if (seg[0] === 'weather-alerts' && method === 'GET') {
    try {
      const w = await coxWeather();
      const c = w.current || {}, d = w.daily || {};
      const alerts = [];
      const windNow = Math.round(c.wind_speed_10m || 0);
      const windMax = Math.round(d.wind_speed_10m_max?.[0] || 0);
      if (windNow >= 40 || windMax >= 40)
        alerts.push(`⚠️ জোরে বাতাস: এখন ঘণ্টায় ${bn(windNow)} কিমি, আজ সর্বোচ্চ ${bn(windMax)} কিমি পর্যন্ত হতে পারে। সমুদ্রে যাওয়া ও নৌকা চলাচলে সাবধান থাকুন।`);
      const rainProb = d.precipitation_probability_max?.[0];
      const rainSum = d.precipitation_sum?.[0];
      if ((rainProb ?? 0) >= 80 || (rainSum ?? 0) >= 30)
        alerts.push(`🌧️ ভারী বৃষ্টির সম্ভাবনা: আজ বৃষ্টির সম্ভাবনা ${bn(rainProb ?? 0)}%, আনুমানিক ${bn(Math.round(rainSum ?? 0))} মিমি। নিচু এলাকায় পানি উঠতে পারে।`);
      const tempMax = Math.round(d.temperature_2m_max?.[0] || 0);
      if (tempMax >= 38 || (c.temperature_2m || 0) >= 38)
        alerts.push(`🥵 প্রচণ্ড গরম: আজ সর্বোচ্চ তাপমাত্রা ${bn(tempMax)}°C পর্যন্ত হতে পারে। বেশি পানি পান করুন, দুপুরে রোদে কম বের হন।`);
      return ok({ alerts, current: { temp: c.temperature_2m, wind: c.wind_speed_10m,
        code: c.weather_code, humidity: c.relative_humidity_2m },
        daily: { temp_max: d.temperature_2m_max?.[0], temp_min: d.temperature_2m_min?.[0],
          rain_probability: rainProb, precipitation: rainSum, wind_max: windMax },
        area: COX.name, source: 'Open-Meteo', ok: true });
    } catch {
      return ok({ ok: false, alerts: [], current: null, source: 'Open-Meteo',
        error: 'আবহাওয়ার তথ্য এখন আনা যাচ্ছে না — বানানো সতর্কতা দেখানো হয় না।' });
    }
  }
  if (seg[0] === 'disaster' && method === 'GET')
    return ok({ links: DISASTER_LINKS, guides: DISASTER_GUIDES });

  // ================= ৭. টাকা-পয়সা =================
  if (seg[0] === 'expenses' && seg[1] === 'summary' && method === 'GET') {
    if (needAuth()) return true;
    const month = dhakaToday().slice(0, 7);
    const sum = (kind) => one(`SELECT COALESCE(SUM(amount),0) s FROM expenses
      WHERE user_id=? AND kind=? AND substr(date,1,7)=?`, me.id, kind, month).s;
    const by_category = q(`SELECT category, SUM(amount) AS total FROM expenses
      WHERE user_id=? AND kind='expense' AND substr(date,1,7)=?
      GROUP BY category ORDER BY total DESC`, me.id, month);
    const rows = q(`SELECT date, SUM(amount) AS total FROM expenses
      WHERE user_id=? AND kind='expense' AND date>=date(?,'-29 days')
      GROUP BY date`, me.id, dhakaToday());
    const byDate = Object.fromEntries(rows.map((r) => [r.date, r.total]));
    const last30 = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.parse(dhakaToday()) - i * 864e5).toISOString().slice(0, 10);
      last30.push({ date: d, total: byDate[d] || 0 });
    }
    return ok({ month, month_total: sum('expense'), income_total: sum('income'),
      by_category, last30 });
  }
  if (seg[0] === 'expenses' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    return ok({ items: q('SELECT * FROM expenses WHERE user_id=? ORDER BY date DESC, id DESC LIMIT 200', me.id) });
  }
  if (seg[0] === 'expenses' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const title = S(body.title, 200);
    const amount = Number(body.amount);
    if (!title || !Number.isFinite(amount) || amount <= 0)
      return fail(400, 'নাম ও সঠিক টাকার পরিমাণ দিন');
    const date = isDate(body.date) ? body.date : dhakaToday();
    const kind = body.kind === 'income' ? 'income' : 'expense';
    const r = run('INSERT INTO expenses(user_id,title,amount,category,date,kind) VALUES(?,?,?,?,?,?)',
      me.id, title, amount, S(body.category, 80), date, kind);
    return ok({ item: one('SELECT * FROM expenses WHERE id=?', Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'expenses' && method === 'DELETE' && seg[1]) {
    if (needAuth()) return true;
    const row = one('SELECT * FROM expenses WHERE id=?', Number(seg[1]));
    if (!row) return fail(404, 'পাওয়া যায়নি');
    if (row.user_id !== me.id) return fail(403, 'শুধু নিজের হিসাব মুছতে পারবেন');
    run('DELETE FROM expenses WHERE id=?', row.id);
    return ok({ ok: true });
  }
  if (seg[0] === 'savings-goals' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    return ok({ items: q('SELECT * FROM savings_goals WHERE user_id=? ORDER BY id DESC', me.id) });
  }
  if (seg[0] === 'savings-goals' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const title = S(body.title, 200), target = Number(body.target);
    if (!title || !Number.isFinite(target) || target <= 0)
      return fail(400, 'নাম ও লক্ষ্যের টাকার পরিমাণ দিন');
    const r = run('INSERT INTO savings_goals(user_id,title,target) VALUES(?,?,?)',
      me.id, title, target);
    return ok({ item: one('SELECT * FROM savings_goals WHERE id=?',
      Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'savings-goals' && seg[2] === 'add' && method === 'POST') {
    if (needAuth()) return true;
    const goal = one('SELECT * FROM savings_goals WHERE id=?', Number(seg[1]));
    if (!goal) return fail(404, 'লক্ষ্য পাওয়া যায়নি');
    if (goal.user_id !== me.id) return fail(403, 'শুধু নিজের লক্ষ্যে টাকা যোগ করতে পারবেন');
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount === 0) return fail(400, 'টাকার পরিমাণ দিন');
    run('UPDATE savings_goals SET saved=MAX(0, saved+?) WHERE id=?', amount, goal.id);
    return ok({ item: one('SELECT * FROM savings_goals WHERE id=?', goal.id) });
  }

  // ================= ৮. ফ্যাক্ট-চেক =================
  if (seg[0] === 'factchecks' && method === 'GET' && !seg[1]) {
    const query = param('q');
    const items = q(`SELECT f.*, u.name AS submitter_name FROM factchecks f
      JOIN users u ON u.id=f.submitter_id
      ${query ? 'WHERE f.claim LIKE ? OR f.explanation LIKE ?' : ''}
      ORDER BY f.id DESC LIMIT 100`,
      ...(query ? ['%' + query + '%', '%' + query + '%'] : []));
    return ok({ items });
  }
  if (seg[0] === 'factchecks' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    const claim = S(body.claim, 1000);
    if (!claim) return fail(400, 'যাচাই করার দাবিটি লিখুন');
    const r = run('INSERT INTO factchecks(submitter_id,claim,link) VALUES(?,?,?)',
      me.id, claim, S(body.link, 500));
    return ok({ item: { ...one('SELECT * FROM factchecks WHERE id=?',
      Number(r.lastInsertRowid)), submitter_name: me.name } }, 201);
  }
  if (seg[0] === 'factchecks' && seg[2] === 'verdict' && method === 'POST') {
    if (needAuth()) return true;
    if (!isStaff(me)) return fail(403, 'শুধু অ্যাডমিন/মডারেটর রায় দিতে পারবেন');
    const row = one('SELECT * FROM factchecks WHERE id=?', Number(seg[1]));
    if (!row) return fail(404, 'পাওয়া যায়নি');
    if (!['সত্য', 'মিথ্যা', 'বিভ্রান্তিকর', 'যাচাই চলছে'].includes(body.verdict))
      return fail(400, 'রায় ঠিক নয় (সত্য/মিথ্যা/বিভ্রান্তিকর/যাচাই চলছে)');
    run(`UPDATE factchecks SET verdict=?, explanation=?, updated_at=datetime('now') WHERE id=?`,
      body.verdict, S(body.explanation, 2000), row.id);
    return ok({ item: { ...one('SELECT * FROM factchecks WHERE id=?', row.id),
      submitter_name: userName(row.submitter_id) } });
  }

  // ================= ৯. পোস্ট অনুবাদ =================
  if (seg[0] === 'translate-post' && method === 'POST') {
    if (needAuth()) return true;
    if (rateLimited(ip, 'translate-post', 30, 60_000))
      return fail(429, 'অনেক বেশি অনুরোধ — একটু পরে চেষ্টা করুন');
    const target = ['en', 'bn', 'ar'].includes(body.target) ? body.target : 'en';
    let text = S(body.text, 4000);
    if (!text && body.post_id) {
      const post = one('SELECT * FROM posts WHERE id=?', Number(body.post_id));
      if (!post) return fail(404, 'পোস্ট পাওয়া যায়নি');
      text = [post.headline, post.body].filter(Boolean).join('\n').slice(0, 4000);
    }
    if (!text) return fail(400, 'অনুবাদ করার লেখা দিন');
    const hash = sha256(text);
    const cached = one('SELECT * FROM translations WHERE text_hash=? AND target=?', hash, target);
    if (cached)
      return ok({ translated: cached.translated, source: cached.source, cached: true });
    const save = (translated, source) => {
      run(`INSERT OR IGNORE INTO translations(text_hash,target,translated,source)
        VALUES(?,?,?,?)`, hash, target, translated, source);
      return ok({ translated, source, cached: false });
    };
    const langName = { en: 'English', bn: 'Bengali', ar: 'Arabic' }[target];
    if (process.env.GEMINI_API_KEY) {
      try {
        const out = await geminiText(
          `Translate the following text to ${langName}. Reply with the translation only:\n${text}`);
        if (out) return save(out, 'gemini');
      } catch { /* MyMemory চেষ্টা হবে */ }
    }
    try {
      const srcLang = /[\u0980-\u09FF]/.test(text) ? 'bn' : 'en';
      if (srcLang === target) return ok({ translated: text, source: 'same', cached: false });
      const data = await fetchJson('https://api.mymemory.translated.net/get?q='
        + encodeURIComponent(text.slice(0, 450)) + '&langpair=' + srcLang + '|' + target);
      const out = data?.responseData?.translatedText?.trim();
      if (out && Number(data.responseStatus) === 200) return save(out, 'mymemory');
    } catch { /* নিচে সৎ ব্যর্থতা */ }
    return ok({ translated: '', source: 'unavailable', cached: false,
      note: 'অনুবাদ সেবা এখন পাওয়া যাচ্ছে না — বানানো অনুবাদ দেখানো হয় না। একটু পরে আবার চেষ্টা করুন।' });
  }

  return false;
}
