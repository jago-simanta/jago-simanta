// Jago Simanta — Phase 11 backend: creator studio scripts, design
// creations (thumbnail/logo/card), letter + agreement templates/drafts,
// faraid (inheritance) common-case calculator, deen (namaz tracker, khatam
// plan, azkar, janaza notices), qurbani shares + hajj packages, restaurant
// menus (public code) + table bookings, clinic tokens + pharmacy orders,
// SOS emergency contacts/alerts, civic issues, fish/dry-fish/boat market,
// karaoke + voice recordings, meeting notes, mind maps, kanban boards,
// label designs, accessibility directory/sign lessons/audiobooks.
// Privacy: pharmacy prescriptions are visible only to the order owner,
// registered pharmacists and admins; SOS location only to the sender and
// the contacts they chose (no staff bypass). Honest labels: hajj/qurbani/
// directory listings are user/agency-submitted, faraid is educational only,
// SOS notifies inside the app only (no SMS/call) and never replaces 999.
import crypto from 'node:crypto';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toEnDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const parseJson = (v, fb) => { try { const x = JSON.parse(v || ''); return x ?? fb; } catch { return fb; } };
const round2 = (n) => Math.round(n * 100) / 100;
const round6 = (n) => Math.round(n * 1e6) / 1e6;
const code = (prefix, len = 8) =>
  prefix + crypto.randomBytes(len).toString('hex').slice(0, len).toUpperCase();
function parseDateStr(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(toEnDigits(String(s || '')).trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d, iso: dt.toISOString().slice(0, 10), utc: dt.getTime() };
}
const addDaysIso = (iso, days) =>
  new Date(parseDateStr(iso).utc + days * 86400_000).toISOString().slice(0, 10);

// ---------- seeded letter templates (original Bengali drafts) ----------
const LETTER_TEMPLATES = [
  { id: 'leave', kind: 'leave', title: 'ছুটির দরখাস্ত',
    fields: ['নাম', 'পদবি/শ্রেণি', 'প্রতিষ্ঠানের নাম', 'ছুটির কারণ', 'ছুটির তারিখ', 'মোট দিন'],
    body: 'বরাবর,\n[কর্তৃপক্ষের পদবি]\n[প্রতিষ্ঠানের নাম]\n\nবিষয়: ছুটির জন্য আবেদন।\n\nমহোদয়,\nবিনীত নিবেদন এই যে, আমি [নাম], [পদবি/শ্রেণি]। [ছুটির কারণ]-এর কারণে আগামী [ছুটির তারিখ] হতে [মোট দিন] দিনের ছুটি আমার একান্ত প্রয়োজন।\n\nঅতএব, মহোদয়ের নিকট বিনীত প্রার্থনা, আমাকে উক্ত ছুটি মঞ্জুর করে বাধিত করবেন।\n\nবিনীত,\n[নাম]\nতারিখ: [তারিখ]' },
  { id: 'complaint', kind: 'complaint', title: 'অভিযোগপত্র',
    fields: ['নাম', 'ঠিকানা', 'মোবাইল', 'অভিযোগের বিষয়', 'ঘটনার তারিখ', 'বিস্তারিত বিবরণ'],
    body: 'বরাবর,\n[কর্তৃপক্ষের পদবি]\n[দপ্তরের নাম ও ঠিকানা]\n\nবিষয়: [অভিযোগের বিষয়] প্রসঙ্গে অভিযোগ।\n\nমহোদয়,\nআমি [নাম], ঠিকানা: [ঠিকানা], মোবাইল: [মোবাইল]। গত [ঘটনার তারিখ] তারিখে [বিস্তারিত বিবরণ]। এ বিষয়ে প্রয়োজনীয় ব্যবস্থা গ্রহণের জন্য আপনার সদয় দৃষ্টি আকর্ষণ করছি।\n\nঅতএব, বিষয়টি তদন্তপূর্বক যথাযথ ব্যবস্থা নেওয়ার জন্য বিনীত অনুরোধ জানাচ্ছি।\n\nবিনীত,\n[নাম]\nতারিখ: [তারিখ]' },
  { id: 'govt', kind: 'govt', title: 'সরকারি আবেদন',
    fields: ['নাম', 'পিতা/মাতার নাম', 'ঠিকানা', 'জাতীয় পরিচয়পত্র নম্বর', 'মোবাইল', 'আবেদনের বিষয়', 'বিস্তারিত বিবরণ'],
    body: 'বরাবর,\n[কর্মকর্তার পদবি]\n[দপ্তরের নাম ও ঠিকানা]\n\nবিষয়: [আবেদনের বিষয়] প্রসঙ্গে আবেদন।\n\nমহোদয়,\nবিনীত নিবেদন এই যে, আমি [নাম], পিতা/মাতা: [পিতা/মাতার নাম], ঠিকানা: [ঠিকানা], জাতীয় পরিচয়পত্র নম্বর: [জাতীয় পরিচয়পত্র নম্বর], মোবাইল: [মোবাইল]। [বিস্তারিত বিবরণ]\n\nঅতএব, মহোদয়ের নিকট বিনীত প্রার্থনা, আমার আবেদনটি বিবেচনা করে প্রয়োজনীয় ব্যবস্থা গ্রহণে আপনার সদয় মর্জি হয়।\n\nবিনীত,\n[নাম]\nতারিখ: [তারিখ]' },
  { id: 'certificate', kind: 'certificate', title: 'প্রত্যয়নপত্রের আবেদন',
    fields: ['নাম', 'পিতা/মাতার নাম', 'ঠিকানা', 'প্রত্যয়নের বিষয়', 'উদ্দেশ্য'],
    body: 'বরাবর,\nচেয়ারম্যান/কাউন্সিলর\n[ইউনিয়ন পরিষদ/পৌরসভার নাম]\n\nবিষয়: প্রত্যয়নপত্র প্রদানের আবেদন।\n\nমহোদয়,\nবিনীত নিবেদন এই যে, আমি [নাম], পিতা/মাতা: [পিতা/মাতার নাম], ঠিকানা: [ঠিকানা]। [উদ্দেশ্য]-এর জন্য আমার [প্রত্যয়নের বিষয়] সংক্রান্ত একটি প্রত্যয়নপত্র একান্ত প্রয়োজন।\n\nঅতএব, মহোদয়ের নিকট বিনীত প্রার্থনা, আমাকে উক্ত প্রত্যয়নপত্র প্রদান করে বাধিত করবেন।\n\nবিনীত,\n[নাম]\nতারিখ: [তারিখ]' },
];
const AGREEMENT_DISCLAIMER =
  'এটি সাধারণ নমুনা মাত্র, আইনি পরামর্শ নয়। বড় অঙ্কের বা গুরুত্বপূর্ণ চুক্তির আগে আইনজীবী/নোটারি পাবলিকের পরামর্শ নিন এবং প্রয়োজনে স্ট্যাম্প পেপারে সম্পাদন করুন।';
const AGREEMENT_TEMPLATES = [
  { id: 'rent', kind: 'rent', title: 'বাসা/দোকান ভাড়ার চুক্তি', disclaimer: AGREEMENT_DISCLAIMER,
    fields: ['মালিকের নাম', 'ভাড়াটিয়ার নাম', 'ঠিকানা', 'মাসিক ভাড়া', 'অগ্রিম', 'মেয়াদ', 'শুরুর তারিখ'],
    body: 'ভাড়ার চুক্তিপত্র\n\nমালিক: [মালিকের নাম]\nভাড়াটিয়া: [ভাড়াটিয়ার নাম]\nভাড়ার সম্পত্তির ঠিকানা: [ঠিকানা]\n\n১. মাসিক ভাড়া: [মাসিক ভাড়া] টাকা, প্রতি মাসের নির্ধারিত তারিখে পরিশোধ করতে হবে।\n২. অগ্রিম/জামানত: [অগ্রিম] টাকা (চুক্তি শেষে ফেরতযোগ্য, বকেয়া থাকলে সমন্বয় সাপেক্ষে)।\n৩. চুক্তির মেয়াদ: [মেয়াদ], শুরু: [শুরুর তারিখ]।\n৪. বিদ্যুৎ/পানি/গ্যাস বিল ভাড়াটিয়া বহন করবেন (অন্যথা লিখিতভাবে উল্লেখ থাকলে তা প্রযোজ্য)।\n৫. যেকোনো পক্ষ লিখিত নোটিশ দিয়ে চুক্তি শেষ করতে পারবেন (নোটিশের মেয়াদ দুই পক্ষ মিলে ঠিক করে লিখুন)।\n৬. সম্পত্তির কোনো ক্ষতি হলে ভাড়াটিয়া মেরামত/ক্ষতিপূরণ দেবেন।\n\nমালিকের স্বাক্ষর: ____________  ভাড়াটিয়ার স্বাক্ষর: ____________\nসাক্ষী ১: ____________  সাক্ষী ২: ____________\nতারিখ: [তারিখ]' },
  { id: 'general', kind: 'general', title: 'সাধারণ চুক্তি', disclaimer: AGREEMENT_DISCLAIMER,
    fields: ['প্রথম পক্ষ', 'দ্বিতীয় পক্ষ', 'চুক্তির বিষয়', 'পরিমাণ/মূল্য', 'সময়সীমা', 'শর্তাবলি'],
    body: 'সাধারণ চুক্তিপত্র\n\nপ্রথম পক্ষ: [প্রথম পক্ষ]\nদ্বিতীয় পক্ষ: [দ্বিতীয় পক্ষ]\nচুক্তির বিষয়: [চুক্তির বিষয়]\nপরিমাণ/মূল্য: [পরিমাণ/মূল্য]\nসময়সীমা: [সময়সীমা]\n\nশর্তাবলি:\n[শর্তাবলি]\n\nউভয় পক্ষ সুস্থ মস্তিষ্কে, নিজ ইচ্ছায় এই চুক্তিতে স্বাক্ষর করলেন। কোনো বিরোধ দেখা দিলে প্রথমে আলোচনার মাধ্যমে, প্রয়োজনে আইনানুগ পথে সমাধান করা হবে।\n\nপ্রথম পক্ষের স্বাক্ষর: ____________  দ্বিতীয় পক্ষের স্বাক্ষর: ____________\nসাক্ষী ১: ____________  সাক্ষী ২: ____________\nতারিখ: [তারিখ]' },
];

// ---------- seeded azkar (well-known, with source labels) ----------
const AZKAR = [
  { id: 'az-m1', period: 'morning', title: 'সাইয়্যিদুল ইস্তিগফার', count: 1,
    text: 'আল্লাহুম্মা আনতা রাব্বি, লা ইলাহা ইল্লা আনতা, খালাকতানি ওয়া আনা আবদুকা, ওয়া আনা আলা আহদিকা ওয়া ওয়াদিকা মাস্তাতাতু, আউযু বিকা মিন শাররি মা সানাতু, আবুউ লাকা বিনিমাতিকা আলাইয়া, ওয়া আবুউ বিযাম্বি, ফাগফিরলি, ফাইন্নাহু লা ইয়াগফিরুয যুনুবা ইল্লা আনতা।',
    source: 'সহিহ বুখারি' },
  { id: 'az-m2', period: 'morning', title: 'রাদিতু বিল্লাহি রাব্বা', count: 3,
    text: 'রাদিতু বিল্লাহি রাব্বা, ওয়া বিল ইসলামি দীনা, ওয়া বি-মুহাম্মাদিন সাল্লাল্লাহু আলাইহি ওয়া সাল্লামা নাবিয়্যা। (আল্লাহকে রব, ইসলামকে দ্বীন ও মুহাম্মদ ﷺ-কে নবী হিসেবে পেয়ে সন্তুষ্ট হলাম)',
    source: 'আবু দাউদ, তিরমিজি' },
  { id: 'az-m3', period: 'morning', title: 'বিসমিল্লাহিল্লাজি লা ইয়াদুররু', count: 3,
    text: 'বিসমিল্লাহিল্লাজি লা ইয়াদুররু মাআস-মিহি শাইউন ফিল আরদি ওয়ালা ফিস সামায়ি, ওয়া হুয়াস সামিউল আলিম।',
    source: 'আবু দাউদ, তিরমিজি' },
  { id: 'az-m4', period: 'morning', title: 'সুবহানাল্লাহি ওয়া বিহামদিহি', count: 100,
    text: 'সুবহানাল্লাহি ওয়া বিহামদিহি।',
    source: 'সহিহ মুসলিম' },
  { id: 'az-m5', period: 'morning', title: 'লা ইলাহা ইল্লাল্লাহু ওয়াহদাহু', count: 10,
    text: 'লা ইলাহা ইল্লাল্লাহু ওয়াহদাহু লা শারিকা লাহু, লাহুল মুলকু ওয়ালাহুল হামদু, ওয়া হুয়া আলা কুল্লি শাইয়িন কাদির।',
    source: 'সহিহ বুখারি, মুসলিম' },
  { id: 'az-m6', period: 'morning', title: 'আল্লাহুম্মা বিকা আসবাহনা', count: 1,
    text: 'আল্লাহুম্মা বিকা আসবাহনা, ওয়া বিকা আমসাইনা, ওয়া বিকা নাহইয়া, ওয়া বিকা নামুতু, ওয়া ইলাইকান নুশুর।',
    source: 'তিরমিজি' },
  { id: 'az-e1', period: 'evening', title: 'সাইয়্যিদুল ইস্তিগফার', count: 1,
    text: 'আল্লাহুম্মা আনতা রাব্বি, লা ইলাহা ইল্লা আনতা, খালাকতানি ওয়া আনা আবদুকা, ওয়া আনা আলা আহদিকা ওয়া ওয়াদিকা মাস্তাতাতু, আউযু বিকা মিন শাররি মা সানাতু, আবুউ লাকা বিনিমাতিকা আলাইয়া, ওয়া আবুউ বিযাম্বি, ফাগফিরলি, ফাইন্নাহু লা ইয়াগফিরুয যুনুবা ইল্লা আনতা।',
    source: 'সহিহ বুখারি' },
  { id: 'az-e2', period: 'evening', title: 'আউযু বিকালিমাতিল্লাহিত তাম্মাতি', count: 3,
    text: 'আউযু বিকালিমাতিল্লাহিত তাম্মাতি মিন শাররি মা খালাক।',
    source: 'সহিহ মুসলিম' },
  { id: 'az-e3', period: 'evening', title: 'বিসমিল্লাহিল্লাজি লা ইয়াদুররু', count: 3,
    text: 'বিসমিল্লাহিল্লাজি লা ইয়াদুররু মাআস-মিহি শাইউন ফিল আরদি ওয়ালা ফিস সামায়ি, ওয়া হুয়াস সামিউল আলিম।',
    source: 'আবু দাউদ, তিরমিজি' },
  { id: 'az-e4', period: 'evening', title: 'তাসবিহ ফাতিমি', count: 33,
    text: 'সুবহানাল্লাহ (৩৩ বার), আলহামদুলিল্লাহ (৩৩ বার), আল্লাহু আকবার (৩৪ বার)।',
    source: 'সহিহ বুখারি, মুসলিম' },
  { id: 'az-e5', period: 'evening', title: 'আল্লাহুম্মা আজিরনি মিনান নার', count: 7,
    text: 'আল্লাহুম্মা আজিরনি মিনান নার। (হে আল্লাহ, আমাকে জাহান্নামের আগুন থেকে রক্ষা করুন)',
    source: 'আবু দাউদ' },
  { id: 'az-e6', period: 'evening', title: 'আল্লাহুম্মা বিকা আমসাইনা', count: 1,
    text: 'আল্লাহুম্মা বিকা আমসাইনা, ওয়া বিকা আসবাহনা, ওয়া বিকা নাহইয়া, ওয়া বিকা নামুতু, ওয়া ইলাইকাল মাসির।',
    source: 'তিরমিজি' },
];

// ---------- seeded fish/salt guides (original) ----------
const FISH_GUIDES = [
  { id: 'guide-salt', category: 'লবণ চাষ', title: 'লবণ মাঠে ভালো ফলনের মূল কাজ',
    body: 'শুকনো মৌসুমের শুরুতে মাঠ সমান করে কাদা শক্ত করুন, যাতে পানি চুইয়ে না যায়। সমুদ্রের পানি ধাপে ধাপে ঘন করে শেষ ধাপে লবণ জমতে দিন। বৃষ্টির আভাস পেলে তৈরি লবণ দ্রুত ঢেকে ফেলুন বা গুদামে তুলুন। পলিথিন বিছিয়ে লবণ চাষে লবণ পরিষ্কার হয় ও ফলন বাড়ে, তবে খরচের হিসাব আগে মিলিয়ে নিন।' },
  { id: 'guide-dryfish', category: 'শুঁটকি', title: 'পরিষ্কার ও নিরাপদ শুঁটকি তৈরি',
    body: 'তাজা মাছ ভালো করে ধুয়ে পেট পরিষ্কার করুন, পর্যাপ্ত লবণ মেখে রোদে শুকান। মাছি ঠেকাতে জাল/নেট ব্যবহার করুন, ক্ষতিকর কীটনাশক কখনোই নয়। শুকানো শেষে আর্দ্রতা কম থাকলে শুঁটকি বেশি দিন ভালো থাকে; বায়ুরোধী প্যাকেটে সংরক্ষণ করুন।' },
  { id: 'guide-pond', category: 'পুকুরের মাছ', title: 'পুকুরে মাছ চাষের শুরু',
    body: 'পুকুর শুকিয়ে চুন দিয়ে প্রস্তুত করুন, তারপর পানি ভরে সার দিয়ে প্রাকৃতিক খাদ্য (প্লাংকটন) তৈরি করুন। সুস্থ পোনা ছাড়ুন, অতিরিক্ত ঘনত্বে মাছ বাড়ে না। নিয়মিত খাবার দিন, ভোরে মাছ ভেসে উঠলে অক্সিজেন কম বুঝে পানি নাড়াচাড়া/বদলের ব্যবস্থা করুন।' },
  { id: 'guide-boat', category: 'নৌকা', title: 'নৌকার যত্ন ও নিরাপত্তা',
    body: 'প্রতি মৌসুমে নৌকার তলা পরিষ্কার করে আলকাতরা/রং দিন, ফাটল থাকলে মেরামত করুন। সাগরে যাওয়ার আগে আবহাওয়ার খবর শুনুন, লাইফ জ্যাকেট ও টর্চ রাখুন, পরিবারকে কোথায় যাচ্ছেন জানিয়ে যান। খারাপ আবহাওয়ার সতর্ক সংকেত থাকলে সাগরে যাবেন না।' },
  { id: 'guide-price', category: 'বাজার', title: 'মাছ বিক্রিতে ন্যায্য দাম পেতে',
    body: 'ভোরের আড়তে দাম তুলনা করে বিক্রি করুন, বরফ দিয়ে মাছ তাজা রাখলে দাম ভালো মেলে। ওজন নিজে দেখে নিন, বাকিতে বিক্রি করলে লিখিত হিসাব রাখুন। সমবায়/দলবদ্ধভাবে বিক্রি করলে দর কষাকষির শক্তি বাড়ে।' },
];

// ---------- seeded basic sign lessons (original text descriptions) ----------
const SIGN_NOTE = 'এগুলো প্রাথমিক ধারণা মাত্র — বাংলাদেশি ইশারা ভাষা (BdSL) শিখতে প্রশিক্ষিত শিক্ষক/প্রতিষ্ঠানের কোর্স করুন। এলাকাভেদে ইশারা কিছুটা ভিন্ন হতে পারে।';
const SIGN_LESSONS = [
  ['আসসালামু আলাইকুম', 'ডান হাত কপালের কাছে তুলে সালামের ভঙ্গিতে সামান্য মাথা ঝুঁকিয়ে হাত নামান।'],
  ['ধন্যবাদ', 'ডান হাতের আঙুল ঠোঁটে ছুঁইয়ে হাত সামনের দিকে এগিয়ে দিন।'],
  ['হ্যাঁ', 'মুষ্টিবদ্ধ হাত সামনে ধরে কবজি থেকে দুইবার নিচের দিকে ঝাঁকান (মাথা নাড়ার মতো)।'],
  ['না', 'তর্জনী ও মধ্যমা আঙুল বুড়ো আঙুলের সঙ্গে দুইবার ঠেকান, অথবা খোলা হাত দুই পাশে নাড়ান।'],
  ['পানি', 'তিন আঙুল (মধ্যমা) ঠোঁটে ছোঁয়ানোর ভঙ্গি করুন — পান করার ইশারা।'],
  ['খাবার', 'আঙুলের ডগা একত্র করে মুখের কাছে বারবার নিন — খাওয়ার ইশারা।'],
  ['সাহায্য', 'এক হাতের মুষ্টি অন্য হাতের তালুর ওপর রেখে দুই হাত একসঙ্গে ওপরে তুলুন।'],
  ['ডাক্তার', 'এক হাতের কবজিতে অন্য হাতের দুই আঙুল রেখে নাড়ি দেখার ভঙ্গি করুন।'],
  ['বাড়ি', 'দুই হাতের আঙুলের ডগা মিলিয়ে ছাদের আকৃতি বানান।'],
  ['মা', 'খোলা হাতের বুড়ো আঙুল চিবুকে ছোঁয়ান।'],
  ['বাবা', 'খোলা হাতের বুড়ো আঙুল কপালে ছোঁয়ান।'],
  ['ভালোবাসা', 'দুই হাত বুকের ওপর আড়াআড়ি করে জড়িয়ে ধরার ভঙ্গি করুন।'],
  ['বন্ধু', 'দুই হাতের তর্জনী একে অপরের সঙ্গে আংটার মতো আটকে দিন।'],
  ['স্কুল', 'দুই হাত তালি দেওয়ার ভঙ্গিতে দুইবার ঠেকান।'],
].map(([word, description], i) => ({
  id: 'sign-' + (i + 1), word, title: word, description, category: 'প্রাথমিক', note: SIGN_NOTE,
}));

// ---------- seeded accessibility helplines (national numbers only) ----------
const ACCESS_SEED = [
  { id: 'seed-999', name: 'জাতীয় জরুরি সেবা', area: 'সারাদেশ', phone: '999',
    service: 'পুলিশ, ফায়ার সার্ভিস ও অ্যাম্বুলেন্স — ফ্রি কল', source: 'জাতীয় হেল্পলাইন', seeded: true },
  { id: 'seed-333', name: 'সরকারি তথ্য ও সেবা', area: 'সারাদেশ', phone: '333',
    service: 'সরকারি সেবা সম্পর্কে তথ্য ও অভিযোগ', source: 'জাতীয় হেল্পলাইন', seeded: true },
  { id: 'seed-16263', name: 'স্বাস্থ্য বাতায়ন', area: 'সারাদেশ', phone: '16263',
    service: 'চিকিৎসকের পরামর্শ ও স্বাস্থ্য তথ্য', source: 'জাতীয় হেল্পলাইন', seeded: true },
  { id: 'seed-109', name: 'নারী ও শিশু নির্যাতন প্রতিরোধ হেল্পলাইন', area: 'সারাদেশ', phone: '109',
    service: 'নারী ও শিশু নির্যাতনের অভিযোগ ও সহায়তা — ফ্রি কল', source: 'জাতীয় হেল্পলাইন', seeded: true },
  { id: 'seed-16430', name: 'জাতীয় আইনি সহায়তা', area: 'সারাদেশ', phone: '16430',
    service: 'বিনামূল্যে আইনি সহায়তা', source: 'জাতীয় হেল্পলাইন', seeded: true },
];

const SOS_NOTE = 'SOS শুধু অ্যাপের ভেতরে আপনার বেছে নেওয়া মানুষদের জানায় — ফোনে কল বা SMS যায় না। জীবন-মরণ জরুরি অবস্থায় অবশ্যই 999-এ কল করুন। এটি 999-এর বিকল্প নয়।';
const FARAID_NOTE = 'এটি সাধারণ ক্ষেত্রের (স্বামী/স্ত্রী, বাবা-মা, ছেলে-মেয়ে) শিক্ষামূলক হিসাব মাত্র, ফতোয়া বা আইনি পরামর্শ নয়। দাদা-দাদি, ভাই-বোন, নাতি-নাতনি ইত্যাদি থাকলে বা ওসিয়ত/ঋণ থাকলে হিসাব বদলে যায় — সম্পত্তি বণ্টনের আগে আলেম/আইনজীবীর পরামর্শ নিন।';

// ---------- faraid common-case calculation ----------
// Fixed shares (farz) + residuary (asaba). Awl: fixed shares scaled down
// proportionally when they exceed the estate. Radd: surplus returned to
// fixed-share heirs except spouse (majority view) when no residuary heir.
function computeFaraid({ estate, spouse, sons, daughters, father, mother }) {
  const hasChildren = sons + daughters > 0;
  const fixed = []; // {relation,label,fraction,count}
  if (spouse === 'husband')
    fixed.push({ relation: 'husband', label: 'স্বামী', fraction: hasChildren ? 1 / 4 : 1 / 2, count: 1 });
  if (spouse === 'wife')
    fixed.push({ relation: 'wife', label: 'স্ত্রী', fraction: hasChildren ? 1 / 8 : 1 / 4, count: 1 });
  if (mother) {
    // Umariyyah: spouse + father + mother, no children → mother takes
    // one-third of what remains after the spouse's share.
    const spouseFrac = fixed.find((f) => f.relation === 'husband' || f.relation === 'wife')?.fraction || 0;
    const frac = hasChildren ? 1 / 6
      : (spouse && father ? (1 - spouseFrac) / 3 : 1 / 3);
    fixed.push({ relation: 'mother', label: 'মা', fraction: frac, count: 1 });
  }
  if (father && hasChildren)
    fixed.push({ relation: 'father', label: 'বাবা', fraction: 1 / 6, count: 1 });
  if (daughters > 0 && sons === 0)
    fixed.push({ relation: 'daughters', label: 'মেয়ে', fraction: daughters === 1 ? 1 / 2 : 2 / 3, count: daughters });

  const residuary = sons > 0 ? 'children' : (father ? 'father' : null);
  const fixedSum = fixed.reduce((a, f) => a + f.fraction, 0);
  const shares = fixed.map((f) => ({ ...f }));
  let awl = false, radd = false;
  if (fixedSum > 1) {
    awl = true;
    for (const s of shares) s.fraction = s.fraction / fixedSum;
  } else if (fixedSum < 1) {
    const residue = 1 - fixedSum;
    if (residuary === 'children') {
      const units = sons * 2 + daughters;
      shares.push({ relation: 'sons', label: 'ছেলে', fraction: residue * (sons * 2) / units, count: sons });
      if (daughters > 0)
        shares.push({ relation: 'daughters', label: 'মেয়ে', fraction: residue * daughters / units, count: daughters });
    } else if (residuary === 'father') {
      const existing = shares.find((s) => s.relation === 'father');
      if (existing) existing.fraction += residue;
      else shares.push({ relation: 'father', label: 'বাবা', fraction: residue, count: 1 });
    } else {
      // Radd: surplus to fixed heirs other than spouse; spouse alone takes all.
      radd = true;
      const eligible = shares.filter((s) => s.relation !== 'husband' && s.relation !== 'wife');
      const pool = eligible.length ? eligible : shares;
      const poolSum = pool.reduce((a, s) => a + s.fraction, 0);
      for (const s of pool) s.fraction += residue * (s.fraction / poolSum);
    }
  }
  const order = { husband: 0, wife: 0, father: 1, mother: 2, sons: 3, daughters: 4 };
  shares.sort((a, b) => order[a.relation] - order[b.relation]);
  return {
    shares: shares.map((s) => ({
      relation: s.relation, label: s.label, count: s.count,
      fraction: round6(s.fraction), percent: round2(s.fraction * 100),
      amount: round2(estate * s.fraction),
      per_person_amount: round2((estate * s.fraction) / s.count),
    })),
    awl, radd,
  };
}

export async function handlePhase11(ctx) {
  const { url, method, seg, body, me, ip, send, res, err, needAuth,
    q, one, run, notify, isStaff, rateLimited, S } = ctx;
  const ROOTS = ['studio11', 'design11', 'letters11', 'agreements11', 'deen11',
    'qurbani11', 'menu11', 'clinic11', 'sos11', 'issues11', 'fish11',
    'music11', 'voice11', 'notes11', 'mind11', 'kanban11', 'labels11',
    'access11'];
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
  const intIn = (v, lo, hi) => {
    const n = num(v);
    return (n !== null && !Number.isNaN(n) && Number.isInteger(n) && n >= lo && n <= hi) ? n : null;
  };
  const userName = (id) => (id ? (one('SELECT name FROM users WHERE id=?', id)?.name || '') : '');
  const uniqueCode = (table, col, prefix, len = 8) => {
    for (let i = 0; i < 20; i++) {
      const c = code(prefix, len);
      if (!one(`SELECT 1 x FROM ${table} WHERE ${col}=?`, c)) return c;
    }
    return code(prefix, len + 4);
  };
  // data fields accept a JSON string or an object; stored as JSON text,
  // returned parsed when possible.
  const dataIn = (v) => {
    if (v === undefined || v === null) return '{}';
    if (typeof v === 'string') return v.slice(0, 100000) || '{}';
    return JSON.stringify(v).slice(0, 100000);
  };
  const dataOut = (row) => ({ ...row, data: parseJson(row.data, row.data) });
  const mediaIn = (v) => (v === undefined || v === null || v === '' ? '' : S(v, 200));
  const mediaOut = (v) => (/^\d+$/.test(v || '') ? Number(v) : (v || null));
  // Generic own-row CRUD helpers (owner-only, no staff bypass).
  const ownList = (table, alias) => {
    if (needAuth()) return true;
    const items = q(`SELECT * FROM ${table} WHERE owner_id=? ORDER BY id DESC LIMIT 200`, me.id);
    return ok({ items, [alias]: items });
  };
  const ownDelete = (table, label) => {
    if (needAuth()) return true;
    const row = one(`SELECT * FROM ${table} WHERE id=? AND owner_id=?`, idAt(1) ?? idAt(2), me.id);
    if (!row) return fail(404, label + ' পাওয়া যায়নি');
    run(`DELETE FROM ${table} WHERE id=?`, row.id);
    return ok({ ok: true, id: row.id });
  };

  // ================= ১. স্টুডিও: স্ক্রিপ্ট =================
  if (seg[0] === 'studio11' && seg[1] === 'scripts' && !seg[2] && method === 'GET')
    return ownList('studio11_scripts', 'scripts');
  if (seg[0] === 'studio11' && seg[1] === 'scripts' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500) && !S(body.text, 100000))
      return fail(400, 'স্ক্রিপ্টের শিরোনাম বা লেখা দিন');
    const r = run('INSERT INTO studio11_scripts(owner_id,title,text) VALUES(?,?,?)',
      me.id, S(body.title, 500) || 'নতুন স্ক্রিপ্ট', S(body.text, 100000));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id, script: one('SELECT * FROM studio11_scripts WHERE id=?', id) }, 201);
  }
  if (seg[0] === 'studio11' && seg[1] === 'scripts' && idAt(2) && method === 'DELETE')
    return ownDelete('studio11_scripts', 'স্ক্রিপ্ট');

  // ================= ২. ডিজাইন: থাম্বনেইল/লোগো/কার্ড =================
  if (seg[0] === 'design11' && seg[1] === 'creations' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const kind = param('kind');
    const rows = kind
      ? q('SELECT * FROM design11_creations WHERE owner_id=? AND kind=? ORDER BY id DESC LIMIT 200', me.id, kind)
      : q('SELECT * FROM design11_creations WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id);
    const items = rows.map(dataOut);
    return ok({ items, creations: items });
  }
  if (seg[0] === 'design11' && seg[1] === 'creations' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!['thumbnail', 'logo', 'card'].includes(body.kind))
      return fail(400, 'ডিজাইনের ধরন ঠিক নয় (thumbnail/logo/card)');
    const r = run('INSERT INTO design11_creations(owner_id,kind,title,data) VALUES(?,?,?,?)',
      me.id, body.kind, S(body.title, 500), dataIn(body.data));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      creation: dataOut(one('SELECT * FROM design11_creations WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'design11' && seg[1] === 'creations' && idAt(2) && method === 'DELETE')
    return ownDelete('design11_creations', 'ডিজাইন');

  // ================= ৩+৪. চিঠি ও চুক্তি: নমুনা + খসড়া =================
  const draftRoutes = (root, table, templates, extra) => {
    if (seg[0] !== root) return false;
    if (seg[1] === 'templates' && method === 'GET') {
      ok({ items: templates, templates, ...extra });
      return true;
    }
    if (seg[1] === 'drafts' && !seg[2] && method === 'GET') { ownList(table, 'drafts'); return true; }
    if (seg[1] === 'drafts' && !seg[2] && method === 'POST') {
      if (needAuth()) return true;
      if (!S(body.title, 500) && !S(body.body, 100000))
        { fail(400, 'শিরোনাম বা লেখা দিন'); return true; }
      const r = run(`INSERT INTO ${table}(owner_id,kind,title,body) VALUES(?,?,?,?)`,
        me.id, S(body.kind, 60), S(body.title, 500), S(body.body, 100000));
      const id = Number(r.lastInsertRowid);
      ok({ ok: true, id, draft: one(`SELECT * FROM ${table} WHERE id=?`, id) }, 201);
      return true;
    }
    if (seg[1] === 'drafts' && idAt(2) && method === 'DELETE') {
      ownDelete(table, 'খসড়া');
      return true;
    }
    return false;
  };
  if (draftRoutes('letters11', 'letters11_drafts', LETTER_TEMPLATES, {})) return true;
  if (draftRoutes('agreements11', 'agreements11_drafts', AGREEMENT_TEMPLATES,
    { disclaimer: AGREEMENT_DISCLAIMER })) return true;

  // ফারায়েজ (উত্তরাধিকার) হিসাব
  if (seg[0] === 'agreements11' && seg[1] === 'faraid' && method === 'POST') {
    const estate = num(body.estate);
    if (estate === null || Number.isNaN(estate) || estate <= 0)
      return fail(400, 'সম্পত্তির সঠিক পরিমাণ দিন');
    const spouse = (body.spouse === 'husband' || body.spouse === 'wife') ? body.spouse
      : (body.spouse === null || body.spouse === undefined || body.spouse === '' ? null : 'invalid');
    if (spouse === 'invalid') return fail(400, 'স্বামী/স্ত্রীর তথ্য ঠিক নয় (husband/wife)');
    const sons = intIn(body.sons ?? 0, 0, 50);
    const daughters = intIn(body.daughters ?? 0, 0, 50);
    if (sons === null || daughters === null)
      return fail(400, 'ছেলে-মেয়ের সংখ্যা সঠিকভাবে দিন');
    const father = !!body.father, mother = !!body.mother;
    if (!spouse && !father && !mother && sons + daughters === 0)
      return fail(400, 'অন্তত একজন উত্তরাধিকারীর তথ্য দিন');
    const result = computeFaraid({ estate, spouse, sons, daughters, father, mother });
    const total = round2(result.shares.reduce((a, s) => a + s.amount, 0));
    return ok({ ok: true, estate, shares: result.shares, total,
      awl: result.awl, radd: result.radd,
      note: FARAID_NOTE
        + (result.awl ? ' এখানে আউল হয়েছে: নির্দিষ্ট অংশের যোগফল সম্পত্তির চেয়ে বেশি হওয়ায় সব অংশ আনুপাতিকভাবে কমানো হয়েছে।' : '')
        + (result.radd ? ' এখানে রদ হয়েছে: অবশিষ্ট অংশ স্বামী/স্ত্রী ছাড়া বাকি নির্দিষ্ট অংশীদারদের মধ্যে ফেরত দেওয়া হয়েছে।' : '') });
  }

  // ================= ৫. দ্বীন: নামাজ/খতম/আজকার/জানাজা =================
  const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const PRAYER_ALIAS = { 'ফজর': 'fajr', 'যোহর': 'dhuhr', 'জোহর': 'dhuhr',
    'আসর': 'asr', 'মাগরিব': 'maghrib', 'এশা': 'isha', 'ইশা': 'isha' };
  const namazDay = (userId, date) => {
    const rows = q('SELECT prayer,done FROM deen11_namaz WHERE user_id=? AND date=?', userId, date);
    const prayers = Object.fromEntries(PRAYERS.map((p) => [p, false]));
    for (const r of rows) prayers[r.prayer] = !!r.done;
    return prayers;
  };
  const namazStreak = (userId) => {
    // Consecutive days with all five prayers done, ending today (or
    // yesterday if today is not complete yet).
    const complete = (date) => {
      const p = namazDay(userId, date);
      return PRAYERS.every((k) => p[k]);
    };
    const today = dhakaToday();
    let cursor = complete(today) ? today : addDaysIso(today, -1);
    let streak = 0;
    while (streak < 3650 && complete(cursor)) { streak++; cursor = addDaysIso(cursor, -1); }
    return streak;
  };
  if (seg[0] === 'deen11' && seg[1] === 'namaz' && method === 'GET') {
    if (needAuth()) return true;
    const date = param('date') ? parseDateStr(param('date')) : parseDateStr(dhakaToday());
    if (!date) return fail(400, 'সঠিক তারিখ দিন (YYYY-MM-DD)');
    const prayers = namazDay(me.id, date.iso);
    return ok({ date: date.iso, prayers, streak: namazStreak(me.id),
      done_count: PRAYERS.filter((p) => prayers[p]).length,
      note: 'ধারাবাহিকতা (streak) মানে টানা যত দিন পাঁচ ওয়াক্ত নামাজই পড়া হয়েছে' });
  }
  if (seg[0] === 'deen11' && seg[1] === 'namaz' && method === 'POST') {
    if (needAuth()) return true;
    const prayer = PRAYERS.includes(body.prayer) ? body.prayer : PRAYER_ALIAS[S(body.prayer, 20)];
    if (!prayer) return fail(400, 'নামাজের নাম ঠিক নয় (fajr/dhuhr/asr/maghrib/isha)');
    const date = body.date ? parseDateStr(body.date) : parseDateStr(dhakaToday());
    if (!date) return fail(400, 'সঠিক তারিখ দিন (YYYY-MM-DD)');
    const done = body.done === undefined ? 1 : (body.done ? 1 : 0);
    run(`INSERT INTO deen11_namaz(user_id,date,prayer,done) VALUES(?,?,?,?)
      ON CONFLICT(user_id,date,prayer) DO UPDATE SET done=excluded.done,updated_at=datetime('now')`,
      me.id, date.iso, prayer, done);
    const prayers = namazDay(me.id, date.iso);
    return ok({ ok: true, date: date.iso, prayer, done: !!done, prayers,
      streak: namazStreak(me.id),
      done_count: PRAYERS.filter((p) => prayers[p]).length });
  }
  const khatamOut = (row) => row ? {
    plan: { id: row.id, total_pages: row.total_pages, per_day: row.per_day,
      start_date: row.start_date,
      days_needed: Math.ceil(row.total_pages / Math.max(1, row.per_day)) },
    progress_pages: row.progress_pages,
    percent: round2((row.progress_pages / row.total_pages) * 100),
    remaining_pages: Math.max(0, row.total_pages - row.progress_pages),
  } : { plan: null, progress_pages: 0, percent: 0, remaining_pages: 604 };
  if (seg[0] === 'deen11' && seg[1] === 'khatam' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    return ok(khatamOut(one('SELECT * FROM deen11_khatam WHERE user_id=?', me.id)));
  }
  if (seg[0] === 'deen11' && seg[1] === 'khatam' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    const perDay = intIn(body.per_day, 1, 604);
    if (perDay === null) return fail(400, 'প্রতিদিন কত পৃষ্ঠা পড়বেন তা দিন (১–৬০৪)');
    const existing = one('SELECT * FROM deen11_khatam WHERE user_id=?', me.id);
    if (existing && !body.reset) {
      run("UPDATE deen11_khatam SET per_day=?,updated_at=datetime('now') WHERE user_id=?",
        perDay, me.id);
    } else if (existing) {
      run(`UPDATE deen11_khatam SET per_day=?,start_date=?,progress_pages=0,
        updated_at=datetime('now') WHERE user_id=?`, perDay, dhakaToday(), me.id);
    } else {
      run('INSERT INTO deen11_khatam(user_id,total_pages,per_day,start_date) VALUES(?,604,?,?)',
        me.id, perDay, dhakaToday());
    }
    return ok({ ok: true, ...khatamOut(one('SELECT * FROM deen11_khatam WHERE user_id=?', me.id)) }, 201);
  }
  if (seg[0] === 'deen11' && seg[1] === 'khatam' && seg[2] === 'progress' && method === 'POST') {
    if (needAuth()) return true;
    const pages = intIn(body.pages, 1, 604);
    if (pages === null) return fail(400, 'কত পৃষ্ঠা পড়েছেন তা দিন');
    const row = one('SELECT * FROM deen11_khatam WHERE user_id=?', me.id);
    if (!row) return fail(400, 'আগে খতমের পরিকল্পনা তৈরি করুন');
    const progress = Math.min(row.total_pages, row.progress_pages + pages);
    run("UPDATE deen11_khatam SET progress_pages=?,updated_at=datetime('now') WHERE user_id=?",
      progress, me.id);
    return ok({ ok: true, ...khatamOut(one('SELECT * FROM deen11_khatam WHERE user_id=?', me.id)) });
  }
  if (seg[0] === 'deen11' && seg[1] === 'azkar' && method === 'GET') {
    const period = param('period');
    const items = period ? AZKAR.filter((a) => a.period === period) : AZKAR;
    return ok({ items, azkar: items });
  }
  const janazaOut = (j) => ({ ...j, poster_name: userName(j.poster_id),
    is_mine: !!me && j.poster_id === me.id });
  if (seg[0] === 'deen11' && seg[1] === 'janaza' && !seg[2] && method === 'GET') {
    const items = q('SELECT * FROM deen11_janaza ORDER BY id DESC LIMIT 100').map(janazaOut);
    return ok({ items, janaza: items });
  }
  if (seg[0] === 'deen11' && seg[1] === 'janaza' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'মরহুম/মরহুমার নাম দিন');
    const r = run('INSERT INTO deen11_janaza(poster_id,name,mosque,area,datetime,note) VALUES(?,?,?,?,?,?)',
      me.id, S(body.name, 300), S(body.mosque, 300), S(body.area, 300),
      S(body.datetime, 60), S(body.note, 2000));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      item: janazaOut(one('SELECT * FROM deen11_janaza WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'deen11' && seg[1] === 'janaza' && idAt(2) && method === 'DELETE') {
    if (needAuth()) return true;
    const row = one('SELECT * FROM deen11_janaza WHERE id=?', idAt(2));
    if (!row) return fail(404, 'জানাজার খবর পাওয়া যায়নি');
    if (row.poster_id !== me.id && !isStaff(me))
      return fail(403, 'শুধু যিনি দিয়েছেন বা স্টাফ মুছতে পারবেন');
    run('DELETE FROM deen11_janaza WHERE id=?', row.id);
    return ok({ ok: true, id: row.id });
  }

  // ================= ৬. কোরবানির ভাগ + হজ প্যাকেজ =================
  const qurbaniOut = (l) => {
    const booked = one('SELECT COALESCE(SUM(shares),0) s FROM qurbani11_bookings WHERE listing_id=?', l.id).s;
    return { ...l, owner_name: userName(l.owner_id), shares_booked: booked,
      shares_left: Math.max(0, l.shares_total - booked),
      is_mine: !!me && l.owner_id === me.id,
      source: 'ব্যবহারকারী জমা — টাকা দেওয়ার আগে যাচাই করে নিন' };
  };
  if (seg[0] === 'qurbani11' && seg[1] === 'listings' && !seg[2] && method === 'GET') {
    const items = q('SELECT * FROM qurbani11_listings ORDER BY id DESC LIMIT 100').map(qurbaniOut);
    return ok({ items, listings: items });
  }
  if (seg[0] === 'qurbani11' && seg[1] === 'listings' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500)) return fail(400, 'কোরবানির বিবরণের শিরোনাম দিন');
    const price = num(body.price_per_share);
    if (price === null || Number.isNaN(price) || price < 0)
      return fail(400, 'প্রতি ভাগের সঠিক দাম দিন');
    const sharesTotal = intIn(body.shares_total ?? 7, 1, 100);
    if (sharesTotal === null) return fail(400, 'মোট ভাগের সংখ্যা ঠিক নয়');
    const r = run(`INSERT INTO qurbani11_listings(owner_id,title,area,price_per_share,
      shares_total,contact,note) VALUES(?,?,?,?,?,?,?)`,
      me.id, S(body.title, 500), S(body.area, 300), price, sharesTotal,
      S(body.contact, 200), S(body.note, 2000));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      listing: qurbaniOut(one('SELECT * FROM qurbani11_listings WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'qurbani11' && seg[1] === 'listings' && idAt(2)
      && seg[3] === 'book' && method === 'POST') {
    if (needAuth()) return true;
    const listing = one('SELECT * FROM qurbani11_listings WHERE id=?', idAt(2));
    if (!listing) return fail(404, 'কোরবানির তালিকা পাওয়া যায়নি');
    const shares = intIn(body.shares ?? 1, 1, 100);
    if (shares === null) return fail(400, 'কয় ভাগ নেবেন তা ঠিকভাবে দিন');
    const booked = one('SELECT COALESCE(SUM(shares),0) s FROM qurbani11_bookings WHERE listing_id=?',
      listing.id).s;
    if (booked + shares > listing.shares_total)
      return fail(409, `এত ভাগ বাকি নেই — বাকি আছে ${listing.shares_total - booked} ভাগ`);
    const r = run('INSERT INTO qurbani11_bookings(listing_id,user_id,shares,name,phone) VALUES(?,?,?,?,?)',
      listing.id, me.id, shares, S(body.name, 300) || me.name, S(body.phone, 60));
    const id = Number(r.lastInsertRowid);
    if (listing.owner_id !== me.id)
      notify(listing.owner_id, me.id, 'qurbani_booking',
        `${me.name} আপনার কোরবানিতে ${shares} ভাগ বুক করেছেন: ${listing.title}`, listing.id);
    return ok({ ok: true, id,
      booking: one('SELECT * FROM qurbani11_bookings WHERE id=?', id),
      listing: qurbaniOut(listing) }, 201);
  }
  if (seg[0] === 'qurbani11' && seg[1] === 'my-bookings' && method === 'GET') {
    if (needAuth()) return true;
    const items = q(`SELECT b.*,l.title listing_title,l.area,l.price_per_share
      FROM qurbani11_bookings b JOIN qurbani11_listings l ON l.id=b.listing_id
      WHERE b.user_id=? ORDER BY b.id DESC LIMIT 100`, me.id);
    return ok({ items, bookings: items });
  }
  if (seg[0] === 'qurbani11' && seg[1] === 'hajj' && method === 'GET') {
    const items = q('SELECT * FROM hajj11_packages ORDER BY id DESC LIMIT 100')
      .map((p) => ({ ...p, poster_name: userName(p.poster_id),
        label: 'এজেন্সি জমা দিয়েছে — সরকারি হজ পোর্টাল/এজেন্সির লাইসেন্স যাচাই করে টাকা দিন' }));
    return ok({ items, packages: items });
  }
  if (seg[0] === 'qurbani11' && seg[1] === 'hajj' && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500)) return fail(400, 'প্যাকেজের শিরোনাম দিন');
    const price = num(body.price ?? 0);
    if (price === null || Number.isNaN(price) || price < 0)
      return fail(400, 'সঠিক দাম দিন');
    const days = intIn(body.days ?? 0, 0, 365);
    if (days === null) return fail(400, 'দিনের সংখ্যা ঠিক নয়');
    const r = run(`INSERT INTO hajj11_packages(poster_id,agency,title,price,days,
      details,contact) VALUES(?,?,?,?,?,?,?)`,
      me.id, S(body.agency, 300), S(body.title, 500), price, days,
      S(body.details, 5000), S(body.contact, 200));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      package: one('SELECT * FROM hajj11_packages WHERE id=?', id) }, 201);
  }

  // ================= ৭. রেস্তোরাঁ মেনু + টেবিল বুকিং =================
  const restaurantOut = (r) => ({ ...r, owner_name: userName(r.owner_id),
    is_mine: !!me && r.owner_id === me.id,
    item_count: one('SELECT COUNT(*) c FROM menu11_items WHERE restaurant_id=?', r.id).c });
  if (seg[0] === 'menu11' && seg[1] === 'restaurants' && !seg[2] && method === 'GET') {
    const items = q('SELECT * FROM menu11_restaurants ORDER BY id DESC LIMIT 100').map(restaurantOut);
    return ok({ items, restaurants: items });
  }
  if (seg[0] === 'menu11' && seg[1] === 'restaurants' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'রেস্তোরাঁর নাম দিন');
    const menuCode = uniqueCode('menu11_restaurants', 'code', 'MENU', 8);
    const r = run('INSERT INTO menu11_restaurants(owner_id,name,area,phone,code) VALUES(?,?,?,?,?)',
      me.id, S(body.name, 300), S(body.area, 300), S(body.phone, 60), menuCode);
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id, code: menuCode,
      restaurant: restaurantOut(one('SELECT * FROM menu11_restaurants WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'menu11' && seg[1] === 'restaurants' && idAt(2)
      && seg[3] === 'items' && method === 'GET') {
    const restaurant = one('SELECT * FROM menu11_restaurants WHERE id=?', idAt(2));
    if (!restaurant) return fail(404, 'রেস্তোরাঁ পাওয়া যায়নি');
    const items = q('SELECT * FROM menu11_items WHERE restaurant_id=? ORDER BY category,name', restaurant.id);
    return ok({ items, restaurant: restaurantOut(restaurant) });
  }
  if (seg[0] === 'menu11' && seg[1] === 'restaurants' && idAt(2)
      && seg[3] === 'items' && method === 'POST') {
    if (needAuth()) return true;
    const restaurant = one('SELECT * FROM menu11_restaurants WHERE id=?', idAt(2));
    if (!restaurant) return fail(404, 'রেস্তোরাঁ পাওয়া যায়নি');
    if (restaurant.owner_id !== me.id)
      return fail(403, 'শুধু রেস্তোরাঁর মালিক মেনুতে খাবার যোগ করতে পারবেন');
    if (!S(body.name, 300)) return fail(400, 'খাবারের নাম দিন');
    const price = num(body.price ?? 0);
    if (price === null || Number.isNaN(price) || price < 0) return fail(400, 'সঠিক দাম দিন');
    const r = run('INSERT INTO menu11_items(restaurant_id,name,price,category) VALUES(?,?,?,?)',
      restaurant.id, S(body.name, 300), price, S(body.category, 200));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      item: one('SELECT * FROM menu11_items WHERE id=?', id) }, 201);
  }
  if (seg[0] === 'menu11' && seg[1] === 'items' && idAt(2) && method === 'DELETE') {
    if (needAuth()) return true;
    const item = one('SELECT * FROM menu11_items WHERE id=?', idAt(2));
    if (!item) return fail(404, 'খাবার পাওয়া যায়নি');
    const restaurant = one('SELECT * FROM menu11_restaurants WHERE id=?', item.restaurant_id);
    if (!restaurant || restaurant.owner_id !== me.id)
      return fail(403, 'শুধু রেস্তোরাঁর মালিক মেনু থেকে মুছতে পারবেন');
    run('DELETE FROM menu11_items WHERE id=?', item.id);
    return ok({ ok: true, id: item.id });
  }
  if (seg[0] === 'menu11' && seg[1] === 'public' && seg[2] && method === 'GET') {
    const restaurant = one('SELECT * FROM menu11_restaurants WHERE code=?', S(seg[2], 40));
    if (!restaurant) return fail(404, 'এই কোডের মেনু পাওয়া যায়নি');
    const items = q('SELECT * FROM menu11_items WHERE restaurant_id=? ORDER BY category,name', restaurant.id);
    const { owner_id, ...pub } = restaurantOut(restaurant);
    return ok({ restaurant: pub, items });
  }
  if (seg[0] === 'menu11' && seg[1] === 'bookings' && method === 'POST') {
    if (rateLimited(ip, 'menu11-booking', 20, 60_000))
      return fail(429, 'অনেক বেশি বুকিং অনুরোধ — একটু পরে চেষ্টা করুন');
    const restaurant = one('SELECT * FROM menu11_restaurants WHERE id=?',
      Number(body.restaurant_id) || 0);
    if (!restaurant) return fail(404, 'রেস্তোরাঁ পাওয়া যায়নি');
    if (!S(body.name, 300) || !S(body.phone, 60))
      return fail(400, 'নাম ও মোবাইল নম্বর দিন');
    const people = intIn(body.people ?? 1, 1, 200);
    if (people === null) return fail(400, 'কতজন আসবেন তা ঠিকভাবে দিন');
    const r = run(`INSERT INTO menu11_bookings(restaurant_id,user_id,name,phone,people,datetime)
      VALUES(?,?,?,?,?,?)`,
      restaurant.id, me?.id || null, S(body.name, 300), S(body.phone, 60),
      people, S(body.datetime, 60));
    const id = Number(r.lastInsertRowid);
    if (me && restaurant.owner_id !== me.id)
      notify(restaurant.owner_id, me.id, 'menu_booking',
        `${S(body.name, 300)} টেবিল বুক করেছেন (${people} জন)`, restaurant.id);
    return ok({ ok: true, id,
      booking: one('SELECT * FROM menu11_bookings WHERE id=?', id) }, 201);
  }
  if (seg[0] === 'menu11' && seg[1] === 'bookings' && method === 'GET') {
    if (needAuth()) return true;
    const items = q(`SELECT b.*,r.name restaurant_name,r.owner_id restaurant_owner_id
      FROM menu11_bookings b JOIN menu11_restaurants r ON r.id=b.restaurant_id
      WHERE r.owner_id=? OR b.user_id=? ORDER BY b.id DESC LIMIT 200`, me.id, me.id)
      .map((b) => ({ ...b, is_mine: b.user_id === me.id,
        for_my_restaurant: b.restaurant_owner_id === me.id }));
    return ok({ items, bookings: items });
  }

  // ================= ৮. ক্লিনিক টোকেন + ফার্মেসি =================
  const clinicOut = (c) => ({ ...c, owner_name: userName(c.owner_id),
    is_mine: !!me && c.owner_id === me.id });
  if (seg[0] === 'clinic11' && seg[1] === 'clinics' && !seg[2] && method === 'GET') {
    const items = q('SELECT * FROM clinic11_clinics ORDER BY id DESC LIMIT 100').map(clinicOut);
    return ok({ items, clinics: items });
  }
  if (seg[0] === 'clinic11' && seg[1] === 'clinics' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'ক্লিনিকের নাম দিন');
    const r = run('INSERT INTO clinic11_clinics(owner_id,name,area,doctor) VALUES(?,?,?,?)',
      me.id, S(body.name, 300), S(body.area, 300), S(body.doctor, 300));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      clinic: clinicOut(one('SELECT * FROM clinic11_clinics WHERE id=?', id)) }, 201);
  }
  const clinicToday = (clinic) => {
    const today = dhakaToday();
    const nowServing = clinic.serving_date === today ? clinic.now_serving : 0;
    return { today, nowServing };
  };
  if (seg[0] === 'clinic11' && seg[1] === 'clinics' && idAt(2)
      && seg[3] === 'token' && method === 'POST') {
    if (rateLimited(ip, 'clinic11-token', 30, 60_000))
      return fail(429, 'অনেক বেশি টোকেন অনুরোধ — একটু পরে চেষ্টা করুন');
    const clinic = one('SELECT * FROM clinic11_clinics WHERE id=?', idAt(2));
    if (!clinic) return fail(404, 'ক্লিনিক পাওয়া যায়নি');
    if (!S(body.name, 300)) return fail(400, 'রোগীর নাম দিন');
    const { today, nowServing } = clinicToday(clinic);
    const tokenNo = one('SELECT COALESCE(MAX(token_no),0)+1 n FROM clinic11_tokens WHERE clinic_id=? AND date=?',
      clinic.id, today).n;
    const r = run(`INSERT INTO clinic11_tokens(clinic_id,user_id,name,phone,token_no,date)
      VALUES(?,?,?,?,?,?)`,
      clinic.id, me?.id || null, S(body.name, 300), S(body.phone, 60), tokenNo, today);
    return ok({ ok: true, id: Number(r.lastInsertRowid), clinic_id: clinic.id,
      token_no: tokenNo, position: Math.max(1, tokenNo - nowServing),
      now_serving: nowServing, date: today }, 201);
  }
  if (seg[0] === 'clinic11' && seg[1] === 'clinics' && idAt(2)
      && seg[3] === 'queue' && method === 'GET') {
    const clinic = one('SELECT * FROM clinic11_clinics WHERE id=?', idAt(2));
    if (!clinic) return fail(404, 'ক্লিনিক পাওয়া যায়নি');
    const { today, nowServing } = clinicToday(clinic);
    const waiting = one(`SELECT COUNT(*) c FROM clinic11_tokens
      WHERE clinic_id=? AND date=? AND token_no>?`, clinic.id, today, nowServing).c;
    const out = { clinic_id: clinic.id, date: today, waiting, now_serving: nowServing };
    // Patient names/phones only for the clinic owner or staff; everyone
    // else sees counts only.
    if (me && (clinic.owner_id === me.id || isStaff(me)))
      out.items = q('SELECT * FROM clinic11_tokens WHERE clinic_id=? AND date=? ORDER BY token_no',
        clinic.id, today);
    return ok(out);
  }
  if (seg[0] === 'clinic11' && seg[1] === 'clinics' && idAt(2)
      && seg[3] === 'call-next' && method === 'POST') {
    if (needAuth()) return true;
    const clinic = one('SELECT * FROM clinic11_clinics WHERE id=?', idAt(2));
    if (!clinic) return fail(404, 'ক্লিনিক পাওয়া যায়নি');
    if (clinic.owner_id !== me.id)
      return fail(403, 'শুধু ক্লিনিকের মালিক পরের রোগী ডাকতে পারবেন');
    const { today, nowServing } = clinicToday(clinic);
    const next = one(`SELECT * FROM clinic11_tokens WHERE clinic_id=? AND date=?
      AND token_no>? ORDER BY token_no LIMIT 1`, clinic.id, today, nowServing);
    if (!next)
      return ok({ ok: true, clinic_id: clinic.id, now_serving: nowServing,
        note: 'আর কেউ অপেক্ষায় নেই' });
    run("UPDATE clinic11_tokens SET status='done' WHERE clinic_id=? AND date=? AND token_no=?",
      clinic.id, today, nowServing);
    run("UPDATE clinic11_tokens SET status='serving' WHERE id=?", next.id);
    run('UPDATE clinic11_clinics SET now_serving=?,serving_date=? WHERE id=?',
      next.token_no, today, clinic.id);
    if (next.user_id && next.user_id !== me.id)
      notify(next.user_id, me.id, 'clinic_token',
        `আপনার টোকেন ${next.token_no} ডাকা হয়েছে — ${clinic.name}`, clinic.id);
    return ok({ ok: true, clinic_id: clinic.id, now_serving: next.token_no,
      token: one('SELECT * FROM clinic11_tokens WHERE id=?', next.id) });
  }
  // ফার্মেসি: প্রেসক্রিপশন শুধু অর্ডারকারী + ফার্মাসিস্ট + অ্যাডমিন দেখবেন
  const isPharmacist = (u) => !!u
    && !!one('SELECT 1 x FROM pharmacy11_profiles WHERE user_id=?', u.id);
  const pharmacyOut = (o) => ({ ...o, owner_name: userName(o.owner_id),
    prescription_media_id: mediaOut(o.prescription_media_id),
    is_mine: !!me && o.owner_id === me.id });
  const canSeeOrder = (o) => !!me
    && (o.owner_id === me.id || isPharmacist(me) || me.role === 'admin');
  if (seg[0] === 'clinic11' && seg[1] === 'pharmacy' && seg[2] === 'register' && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'ফার্মেসির নাম দিন');
    run(`INSERT INTO pharmacy11_profiles(user_id,name,area) VALUES(?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,area=excluded.area`,
      me.id, S(body.name, 300), S(body.area, 300));
    return ok({ ok: true, pharmacist: true,
      profile: one('SELECT * FROM pharmacy11_profiles WHERE user_id=?', me.id) }, 201);
  }
  if (seg[0] === 'clinic11' && seg[1] === 'pharmacy' && seg[2] === 'orders'
      && !seg[3] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.items_text, 5000)) return fail(400, 'কোন ওষুধ লাগবে তা লিখুন');
    if (!S(body.phone, 60)) return fail(400, 'মোবাইল নম্বর দিন');
    const r = run(`INSERT INTO pharmacy11_orders(owner_id,pharmacy_name,items_text,
      prescription_media_id,address,phone) VALUES(?,?,?,?,?,?)`,
      me.id, S(body.pharmacy_name, 300), S(body.items_text, 5000),
      mediaIn(body.prescription_media_id), S(body.address, 1000), S(body.phone, 60));
    const id = Number(r.lastInsertRowid);
    for (const p of q('SELECT user_id FROM pharmacy11_profiles WHERE user_id<>? LIMIT 50', me.id))
      notify(p.user_id, me.id, 'pharmacy_order', 'ফার্মেসিতে নতুন ওষুধের অর্ডার এসেছে', id);
    return ok({ ok: true, id,
      order: pharmacyOut(one('SELECT * FROM pharmacy11_orders WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'clinic11' && seg[1] === 'pharmacy' && seg[2] === 'orders'
      && !seg[3] && method === 'GET') {
    if (needAuth()) return true;
    const rows = (isPharmacist(me) || me.role === 'admin')
      ? q('SELECT * FROM pharmacy11_orders ORDER BY id DESC LIMIT 200')
      : q('SELECT * FROM pharmacy11_orders WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id);
    const items = rows.map(pharmacyOut);
    return ok({ items, orders: items, pharmacist: isPharmacist(me) });
  }
  if (seg[0] === 'clinic11' && seg[1] === 'pharmacy' && seg[2] === 'inbox' && method === 'GET') {
    if (needAuth()) return true;
    if (!isPharmacist(me) && me.role !== 'admin')
      return fail(403, 'শুধু নিবন্ধিত ফার্মাসিস্ট অর্ডারের ইনবক্স দেখতে পারবেন');
    const items = q('SELECT * FROM pharmacy11_orders ORDER BY id DESC LIMIT 200').map(pharmacyOut);
    return ok({ items, orders: items });
  }
  if (seg[0] === 'clinic11' && seg[1] === 'pharmacy' && seg[2] === 'orders'
      && idAt(3) && method === 'GET') {
    if (needAuth()) return true;
    const order = one('SELECT * FROM pharmacy11_orders WHERE id=?', idAt(3));
    if (!order) return fail(404, 'অর্ডার পাওয়া যায়নি');
    if (!canSeeOrder(order))
      return fail(403, 'এই অর্ডার ও প্রেসক্রিপশন শুধু অর্ডারকারী ও ফার্মাসিস্ট দেখতে পারবেন');
    return ok({ order: pharmacyOut(order) });
  }
  if (seg[0] === 'clinic11' && seg[1] === 'pharmacy' && seg[2] === 'orders'
      && idAt(3) && method === 'PATCH') {
    if (needAuth()) return true;
    const order = one('SELECT * FROM pharmacy11_orders WHERE id=?', idAt(3));
    if (!order) return fail(404, 'অর্ডার পাওয়া যায়নি');
    if (!canSeeOrder(order))
      return fail(403, 'শুধু অর্ডারকারী বা ফার্মাসিস্ট অবস্থা বদলাতে পারবেন');
    if (!['pending', 'accepted', 'ready', 'delivered', 'cancelled'].includes(body.status))
      return fail(400, 'অবস্থা ঠিক নয় (pending/accepted/ready/delivered/cancelled)');
    run("UPDATE pharmacy11_orders SET status=?,updated_at=datetime('now') WHERE id=?",
      body.status, order.id);
    if (order.owner_id !== me.id)
      notify(order.owner_id, me.id, 'pharmacy_order',
        `আপনার ওষুধের অর্ডারের অবস্থা: ${body.status}`, order.id);
    return ok({ ok: true, id: order.id,
      order: pharmacyOut(one('SELECT * FROM pharmacy11_orders WHERE id=?', order.id)) });
  }

  // ================= ৯. SOS জরুরি যোগাযোগ =================
  const sosContactOut = (c) => ({ ...c,
    contact_name: c.contact_user_id ? userName(c.contact_user_id) : c.name,
    is_platform_user: !!c.contact_user_id });
  if (seg[0] === 'sos11' && seg[1] === 'contacts' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const items = q('SELECT * FROM sos11_contacts WHERE owner_id=? ORDER BY id', me.id)
      .map(sosContactOut);
    return ok({ items, contacts: items, note: SOS_NOTE });
  }
  if (seg[0] === 'sos11' && seg[1] === 'contacts' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    let contactUserId = null, name = S(body.name, 300), phone = S(body.phone, 60);
    if (body.contact_user_id) {
      const target = one('SELECT * FROM users WHERE id=?', Number(body.contact_user_id) || 0);
      if (!target) return fail(404, 'এই ব্যবহারকারী পাওয়া যায়নি');
      if (target.id === me.id) return fail(400, 'নিজেকে SOS যোগাযোগে যোগ করা যাবে না');
      contactUserId = target.id;
      name = name || target.name;
    } else if (!name || !phone) {
      return fail(400, 'অ্যাপের ব্যবহারকারী বাছুন, অথবা নাম ও মোবাইল নম্বর দিন');
    }
    if (contactUserId && one('SELECT 1 x FROM sos11_contacts WHERE owner_id=? AND contact_user_id=?',
      me.id, contactUserId))
      return fail(409, 'তিনি ইতিমধ্যে আপনার SOS তালিকায় আছেন');
    const r = run('INSERT INTO sos11_contacts(owner_id,contact_user_id,name,phone) VALUES(?,?,?,?)',
      me.id, contactUserId, name, phone);
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      contact: sosContactOut(one('SELECT * FROM sos11_contacts WHERE id=?', id)),
      note: SOS_NOTE }, 201);
  }
  if (seg[0] === 'sos11' && seg[1] === 'contacts' && idAt(2) && method === 'DELETE')
    return ownDelete('sos11_contacts', 'SOS যোগাযোগ');
  const sosAlertOut = (a) => ({ ...a, sender_name: userName(a.sender_id),
    maps_url: (a.lat !== null && a.lng !== null)
      ? `https://maps.google.com/?q=${a.lat},${a.lng}` : '',
    note_text: SOS_NOTE });
  if (seg[0] === 'sos11' && seg[1] === 'alert' && method === 'POST') {
    if (needAuth()) return true;
    if (rateLimited(ip, 'sos11-alert', 10, 60_000))
      return fail(429, 'অনেক বেশি SOS পাঠানো হয়েছে — জরুরি হলে 999-এ কল করুন');
    const lat = num(body.lat), lng = num(body.lng);
    if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)
        || lat < -90 || lat > 90 || lng < -180 || lng > 180)
      return fail(400, 'সঠিক অবস্থান (lat/lng) দিন — অবস্থান চালু করে আবার চেষ্টা করুন');
    const contacts = q('SELECT * FROM sos11_contacts WHERE owner_id=?', me.id);
    const platformContacts = contacts.filter((c) => c.contact_user_id);
    const r = run('INSERT INTO sos11_alerts(sender_id,lat,lng,note) VALUES(?,?,?,?)',
      me.id, lat, lng, S(body.note, 2000));
    const alertId = Number(r.lastInsertRowid);
    const text = `🆘 SOS! ${me.name} জরুরি সাহায্য চেয়েছেন। অবস্থান: https://maps.google.com/?q=${lat},${lng}`
      + (S(body.note, 2000) ? `\nবার্তা: ${S(body.note, 2000)}` : '');
    let notified = 0;
    for (const c of platformContacts) {
      run('INSERT OR IGNORE INTO sos11_alert_recipients(alert_id,contact_user_id) VALUES(?,?)',
        alertId, c.contact_user_id);
      notify(c.contact_user_id, me.id, 'sos_alert', text, alertId);
      // Also leave a real message in the 1-to-1 conversation.
      try {
        let conv = one(`SELECT c.id FROM conversations c
          JOIN conversation_members m1 ON m1.conversation_id=c.id AND m1.user_id=?
          JOIN conversation_members m2 ON m2.conversation_id=c.id AND m2.user_id=?
          WHERE c.is_group=0 LIMIT 1`, me.id, c.contact_user_id);
        if (!conv) {
          const cr = run('INSERT INTO conversations DEFAULT VALUES');
          const convId = Number(cr.lastInsertRowid);
          run('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?)', convId, me.id);
          run('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?)', convId, c.contact_user_id);
          conv = { id: convId };
        }
        run('INSERT INTO messages(conversation_id,sender_id,body) VALUES(?,?,?)',
          conv.id, me.id, text);
      } catch { /* notification already sent; message is best-effort */ }
      notified++;
    }
    return ok({ ok: true, id: alertId, notified,
      phone_only_contacts: contacts.length - platformContacts.length,
      alert: sosAlertOut(one('SELECT * FROM sos11_alerts WHERE id=?', alertId)),
      note: SOS_NOTE
        + (contacts.length === 0
          ? ' আপনার SOS তালিকায় কেউ নেই — আগে যোগাযোগ যোগ করুন, আর এখনই 999-এ কল করুন।' : '')
        + (contacts.length > platformContacts.length
          ? ' শুধু মোবাইল নম্বর দেওয়া যোগাযোগদের অ্যাপে জানানো যায়নি — তাদের নিজে কল করুন।' : ''),
    }, 201);
  }
  if (seg[0] === 'sos11' && seg[1] === 'history' && method === 'GET') {
    if (needAuth()) return true;
    const items = q('SELECT * FROM sos11_alerts WHERE sender_id=? ORDER BY id DESC LIMIT 100', me.id)
      .map((a) => ({ ...sosAlertOut(a),
        notified: one('SELECT COUNT(*) c FROM sos11_alert_recipients WHERE alert_id=?', a.id).c }));
    return ok({ items, alerts: items, note: SOS_NOTE });
  }
  if (seg[0] === 'sos11' && seg[1] === 'received' && method === 'GET') {
    if (needAuth()) return true;
    const items = q(`SELECT a.* FROM sos11_alerts a
      JOIN sos11_alert_recipients r ON r.alert_id=a.id AND r.contact_user_id=?
      ORDER BY a.id DESC LIMIT 100`, me.id).map(sosAlertOut);
    return ok({ items, alerts: items, note: SOS_NOTE });
  }
  if (seg[0] === 'sos11' && seg[1] === 'alerts' && idAt(2) && method === 'GET') {
    if (needAuth()) return true;
    const alert = one('SELECT * FROM sos11_alerts WHERE id=?', idAt(2));
    if (!alert) return fail(404, 'SOS বার্তা পাওয়া যায়নি');
    // Location only for the sender and the contacts they chose — no staff
    // bypass.
    const chosen = one('SELECT 1 x FROM sos11_alert_recipients WHERE alert_id=? AND contact_user_id=?',
      alert.id, me.id);
    if (alert.sender_id !== me.id && !chosen)
      return fail(403, 'এই SOS-এর অবস্থান শুধু পাঠানো ব্যক্তি ও তার বেছে নেওয়া মানুষেরা দেখতে পারবেন');
    return ok({ alert: sosAlertOut(alert), note: SOS_NOTE });
  }

  // ================= ১০. এলাকার সমস্যা (নাগরিক অভিযোগ) =================
  const issueOut = (i) => ({ ...i, reporter_name: userName(i.reporter_id),
    media_id: mediaOut(i.media_id),
    upvotes: one('SELECT COUNT(*) c FROM issues11_upvotes WHERE issue_id=?', i.id).c,
    my_upvoted: !!me && !!one('SELECT 1 x FROM issues11_upvotes WHERE issue_id=? AND user_id=?', i.id, me.id),
    is_mine: !!me && i.reporter_id === me.id });
  if (seg[0] === 'issues11' && !seg[1] && method === 'GET') {
    let rows = q('SELECT * FROM issues11 ORDER BY id DESC LIMIT 200');
    const area = param('area'), category = param('category'), status = param('status');
    if (area) rows = rows.filter((i) => (i.area || '').includes(area));
    if (category) rows = rows.filter((i) => i.category === category);
    if (status) rows = rows.filter((i) => i.status === status);
    const items = rows.map(issueOut);
    return ok({ items, issues: items });
  }
  if (seg[0] === 'issues11' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500)) return fail(400, 'সমস্যার শিরোনাম দিন');
    const lat = body.lat === undefined || body.lat === null || body.lat === '' ? null : num(body.lat);
    const lng = body.lng === undefined || body.lng === null || body.lng === '' ? null : num(body.lng);
    if ((lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90))
        || (lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180)))
      return fail(400, 'অবস্থান ঠিক নয়');
    const r = run(`INSERT INTO issues11(reporter_id,title,category,area,description,
      media_id,lat,lng) VALUES(?,?,?,?,?,?,?,?)`,
      me.id, S(body.title, 500), S(body.category, 200), S(body.area, 300),
      S(body.description, 5000), mediaIn(body.media_id), lat, lng);
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      issue: issueOut(one('SELECT * FROM issues11 WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'issues11' && idAt(1) && seg[2] === 'upvote' && method === 'POST') {
    if (needAuth()) return true;
    const issue = one('SELECT * FROM issues11 WHERE id=?', idAt(1));
    if (!issue) return fail(404, 'সমস্যাটি পাওয়া যায়নি');
    if (one('SELECT 1 x FROM issues11_upvotes WHERE issue_id=? AND user_id=?', issue.id, me.id))
      return fail(409, 'আপনি ইতিমধ্যে এই সমস্যায় সমর্থন দিয়েছেন');
    run('INSERT INTO issues11_upvotes(issue_id,user_id) VALUES(?,?)', issue.id, me.id);
    return ok({ ok: true, id: issue.id, issue: issueOut(issue),
      upvotes: one('SELECT COUNT(*) c FROM issues11_upvotes WHERE issue_id=?', issue.id).c });
  }
  if (seg[0] === 'issues11' && idAt(1) && seg[2] === 'status' && method === 'PATCH') {
    if (needAuth()) return true;
    if (!isStaff(me)) return fail(403, 'শুধু স্টাফ সমস্যার অবস্থা বদলাতে পারবেন');
    const issue = one('SELECT * FROM issues11 WHERE id=?', idAt(1));
    if (!issue) return fail(404, 'সমস্যাটি পাওয়া যায়নি');
    if (!['pending', 'in_progress', 'resolved'].includes(body.status))
      return fail(400, 'অবস্থা ঠিক নয় (pending/in_progress/resolved)');
    run("UPDATE issues11 SET status=?,updated_at=datetime('now') WHERE id=?",
      body.status, issue.id);
    if (issue.reporter_id !== me.id)
      notify(issue.reporter_id, me.id, 'issue_status',
        `আপনার জানানো সমস্যার অবস্থা বদলেছে: ${issue.title}`, issue.id);
    return ok({ ok: true, id: issue.id,
      issue: issueOut(one('SELECT * FROM issues11 WHERE id=?', issue.id)) });
  }

  // ================= ১১. মাছ/শুঁটকি/নৌকার বাজার =================
  const fishOut = (l) => ({ ...l, owner_name: userName(l.owner_id),
    is_mine: !!me && l.owner_id === me.id,
    source: 'ব্যবহারকারী জমা — কেনার আগে যাচাই করে নিন' });
  if (seg[0] === 'fish11' && seg[1] === 'listings' && !seg[2] && method === 'GET') {
    const type = param('type');
    const rows = type
      ? q('SELECT * FROM fish11_listings WHERE type=? ORDER BY id DESC LIMIT 100', type)
      : q('SELECT * FROM fish11_listings ORDER BY id DESC LIMIT 100');
    const items = rows.map(fishOut);
    return ok({ items, listings: items });
  }
  if (seg[0] === 'fish11' && seg[1] === 'listings' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!['fish', 'dryfish', 'boat'].includes(body.type))
      return fail(400, 'ধরন ঠিক নয় (fish/dryfish/boat)');
    if (!S(body.title, 500)) return fail(400, 'শিরোনাম দিন');
    const price = num(body.price ?? 0);
    if (price === null || Number.isNaN(price) || price < 0) return fail(400, 'সঠিক দাম দিন');
    const r = run(`INSERT INTO fish11_listings(owner_id,type,title,area,price,unit,
      contact,description) VALUES(?,?,?,?,?,?,?,?)`,
      me.id, body.type, S(body.title, 500), S(body.area, 300), price,
      S(body.unit, 100), S(body.contact, 200), S(body.description, 5000));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      listing: fishOut(one('SELECT * FROM fish11_listings WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'fish11' && seg[1] === 'listings' && idAt(2) && method === 'DELETE')
    return ownDelete('fish11_listings', 'তালিকা');
  if (seg[0] === 'fish11' && seg[1] === 'guides' && method === 'GET')
    return ok({ items: FISH_GUIDES, guides: FISH_GUIDES });

  // ================= ১২. কারাওকে + ভয়েস রেকর্ডিং =================
  if (seg[0] === 'music11' && seg[1] === 'karaoke' && method === 'GET') {
    const items = q('SELECT * FROM music11_karaoke ORDER BY id DESC LIMIT 100')
      .map((t) => ({ ...t, media_id: mediaOut(t.media_id),
        owner_name: userName(t.owner_id), is_mine: !!me && t.owner_id === me.id }));
    return ok({ items, tracks: items });
  }
  if (seg[0] === 'music11' && seg[1] === 'karaoke' && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500)) return fail(400, 'গানের নাম দিন');
    const r = run('INSERT INTO music11_karaoke(owner_id,title,lyrics,media_id) VALUES(?,?,?,?)',
      me.id, S(body.title, 500), S(body.lyrics, 20000), mediaIn(body.media_id));
    const id = Number(r.lastInsertRowid);
    const track = one('SELECT * FROM music11_karaoke WHERE id=?', id);
    return ok({ ok: true, id,
      track: { ...track, media_id: mediaOut(track.media_id) } }, 201);
  }
  if (seg[0] === 'voice11' && seg[1] === 'recordings' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const items = q('SELECT * FROM voice11_recordings WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id)
      .map((r) => ({ ...r, media_id: mediaOut(r.media_id) }));
    return ok({ items, recordings: items });
  }
  if (seg[0] === 'voice11' && seg[1] === 'recordings' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500) && !mediaIn(body.media_id))
      return fail(400, 'রেকর্ডিংয়ের নাম বা অডিও দিন');
    const duration = num(body.duration ?? 0);
    if (duration === null || Number.isNaN(duration) || duration < 0)
      return fail(400, 'সময়কাল ঠিক নয়');
    const r = run('INSERT INTO voice11_recordings(owner_id,title,media_id,duration) VALUES(?,?,?,?)',
      me.id, S(body.title, 500) || 'ভয়েস রেকর্ডিং', mediaIn(body.media_id), duration);
    const id = Number(r.lastInsertRowid);
    const recording = one('SELECT * FROM voice11_recordings WHERE id=?', id);
    return ok({ ok: true, id,
      recording: { ...recording, media_id: mediaOut(recording.media_id) } }, 201);
  }
  if (seg[0] === 'voice11' && seg[1] === 'recordings' && idAt(2) && method === 'DELETE')
    return ownDelete('voice11_recordings', 'রেকর্ডিং');

  // ================= ১৩. মিটিং নোট =================
  const meetingOut = (m) => ({ ...m, owner_name: userName(m.owner_id),
    shared_with: parseJson(m.shared_with, []),
    is_mine: !!me && m.owner_id === me.id });
  if (seg[0] === 'notes11' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const items = q('SELECT * FROM notes11_meetings ORDER BY id DESC LIMIT 500')
      .filter((m) => m.owner_id === me.id
        || parseJson(m.shared_with, []).includes(me.id))
      .map(meetingOut);
    return ok({ items, notes: items });
  }
  if (seg[0] === 'notes11' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500)) return fail(400, 'মিটিংয়ের শিরোনাম দিন');
    const sharedWith = Array.isArray(body.shared_with)
      ? [...new Set(body.shared_with.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n !== me.id))].slice(0, 50)
      : [];
    const r = run(`INSERT INTO notes11_meetings(owner_id,title,agenda,decisions,actions,shared_with)
      VALUES(?,?,?,?,?,?)`,
      me.id, S(body.title, 500), S(body.agenda, 10000), S(body.decisions, 10000),
      S(body.actions, 10000), JSON.stringify(sharedWith));
    const id = Number(r.lastInsertRowid);
    for (const uid of sharedWith)
      if (one('SELECT 1 x FROM users WHERE id=?', uid))
        notify(uid, me.id, 'meeting_note',
          `${me.name} একটি মিটিং নোট শেয়ার করেছেন: ${S(body.title, 500)}`, id);
    return ok({ ok: true, id,
      note: meetingOut(one('SELECT * FROM notes11_meetings WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'notes11' && idAt(1) && method === 'DELETE')
    return ownDelete('notes11_meetings', 'মিটিং নোট');

  // ================= ১৪. মাইন্ড ম্যাপ + কানবান =================
  if (seg[0] === 'mind11' && seg[1] === 'maps' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const items = q('SELECT * FROM mind11_maps WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id)
      .map(dataOut);
    return ok({ items, maps: items });
  }
  if (seg[0] === 'mind11' && seg[1] === 'maps' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500) && body.data === undefined)
      return fail(400, 'মাইন্ড ম্যাপের শিরোনাম বা তথ্য দিন');
    const r = run('INSERT INTO mind11_maps(owner_id,title,data) VALUES(?,?,?)',
      me.id, S(body.title, 500) || 'নতুন মাইন্ড ম্যাপ', dataIn(body.data));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      map: dataOut(one('SELECT * FROM mind11_maps WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'mind11' && seg[1] === 'maps' && idAt(2) && method === 'DELETE')
    return ownDelete('mind11_maps', 'মাইন্ড ম্যাপ');

  const boardOut = (b) => ({ ...b,
    card_count: one('SELECT COUNT(*) c FROM kanban11_cards WHERE board_id=?', b.id).c });
  const cardOut = (c) => ({ ...c,
    assignee_name: c.assignee_id ? userName(c.assignee_id) : '' });
  const ownBoard = (boardId) => {
    const board = one('SELECT * FROM kanban11_boards WHERE id=?', boardId);
    if (!board) return { error: [404, 'বোর্ড পাওয়া যায়নি'] };
    if (board.owner_id !== me.id) return { error: [403, 'শুধু বোর্ডের মালিক এটি ব্যবহার করতে পারবেন'] };
    return { board };
  };
  if (seg[0] === 'kanban11' && seg[1] === 'boards' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const items = q('SELECT * FROM kanban11_boards WHERE owner_id=? ORDER BY id DESC LIMIT 100', me.id)
      .map(boardOut);
    return ok({ items, boards: items });
  }
  if (seg[0] === 'kanban11' && seg[1] === 'boards' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500)) return fail(400, 'বোর্ডের নাম দিন');
    const r = run('INSERT INTO kanban11_boards(owner_id,title) VALUES(?,?)',
      me.id, S(body.title, 500));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      board: boardOut(one('SELECT * FROM kanban11_boards WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'kanban11' && seg[1] === 'boards' && idAt(2) && !seg[3] && method === 'GET') {
    if (needAuth()) return true;
    const { board, error } = ownBoard(idAt(2));
    if (error) return fail(error[0], error[1]);
    const cards = q('SELECT * FROM kanban11_cards WHERE board_id=? ORDER BY column_name,position,id',
      board.id).map(cardOut);
    return ok({ board: boardOut(board), cards, items: cards });
  }
  if (seg[0] === 'kanban11' && seg[1] === 'boards' && idAt(2)
      && seg[3] === 'cards' && method === 'POST') {
    if (needAuth()) return true;
    const { board, error } = ownBoard(idAt(2));
    if (error) return fail(error[0], error[1]);
    if (!S(body.title, 500)) return fail(400, 'কার্ডের শিরোনাম দিন');
    const assigneeId = body.assignee_id ? Number(body.assignee_id) : null;
    if (assigneeId && !one('SELECT 1 x FROM users WHERE id=?', assigneeId))
      return fail(404, 'দায়িত্বপ্রাপ্ত ব্যবহারকারী পাওয়া যায়নি');
    const position = intIn(body.position
      ?? one('SELECT COALESCE(MAX(position),-1)+1 n FROM kanban11_cards WHERE board_id=?', board.id).n,
      0, 100000);
    const r = run(`INSERT INTO kanban11_cards(board_id,title,column_name,assignee_id,position)
      VALUES(?,?,?,?,?)`,
      board.id, S(body.title, 500), S(body.column_name, 200) || 'করতে হবে',
      assigneeId, position ?? 0);
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      card: cardOut(one('SELECT * FROM kanban11_cards WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'kanban11' && seg[1] === 'cards' && idAt(2) && method === 'PATCH') {
    if (needAuth()) return true;
    const card = one('SELECT * FROM kanban11_cards WHERE id=?', idAt(2));
    if (!card) return fail(404, 'কার্ড পাওয়া যায়নি');
    const { error } = ownBoard(card.board_id);
    if (error) return fail(error[0], error[1]);
    const column = body.column_name !== undefined
      ? (S(body.column_name, 200) || card.column_name) : card.column_name;
    const position = body.position !== undefined
      ? intIn(body.position, 0, 100000) : card.position;
    if (position === null) return fail(400, 'অবস্থান (position) ঠিক নয়');
    const title = body.title !== undefined ? (S(body.title, 500) || card.title) : card.title;
    run(`UPDATE kanban11_cards SET title=?,column_name=?,position=?,
      updated_at=datetime('now') WHERE id=?`, title, column, position, card.id);
    return ok({ ok: true, id: card.id,
      card: cardOut(one('SELECT * FROM kanban11_cards WHERE id=?', card.id)) });
  }
  if (seg[0] === 'kanban11' && seg[1] === 'cards' && idAt(2) && method === 'DELETE') {
    if (needAuth()) return true;
    const card = one('SELECT * FROM kanban11_cards WHERE id=?', idAt(2));
    if (!card) return fail(404, 'কার্ড পাওয়া যায়নি');
    const { error } = ownBoard(card.board_id);
    if (error) return fail(error[0], error[1]);
    run('DELETE FROM kanban11_cards WHERE id=?', card.id);
    return ok({ ok: true, id: card.id });
  }

  // ================= ১৫. লেবেল ডিজাইন =================
  if (seg[0] === 'labels11' && seg[1] === 'designs' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const items = q('SELECT * FROM labels11_designs WHERE owner_id=? ORDER BY id DESC LIMIT 200', me.id)
      .map(dataOut);
    return ok({ items, designs: items });
  }
  if (seg[0] === 'labels11' && seg[1] === 'designs' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 500) && body.data === undefined)
      return fail(400, 'লেবেলের শিরোনাম বা তথ্য দিন');
    const r = run('INSERT INTO labels11_designs(owner_id,title,data) VALUES(?,?,?)',
      me.id, S(body.title, 500), dataIn(body.data));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      design: dataOut(one('SELECT * FROM labels11_designs WHERE id=?', id)) }, 201);
  }
  if (seg[0] === 'labels11' && seg[1] === 'designs' && idAt(2) && method === 'DELETE')
    return ownDelete('labels11_designs', 'লেবেল ডিজাইন');

  // ================= ১৬. সবার জন্য সেবা (accessibility) =================
  if (seg[0] === 'access11' && seg[1] === 'directory' && method === 'GET') {
    const userRows = q('SELECT * FROM access11_directory ORDER BY id DESC LIMIT 200')
      .map((r) => ({ ...r, seeded: false,
        submitted_by_name: r.submitted_by ? userName(r.submitted_by) : '' }));
    const items = [...ACCESS_SEED, ...userRows];
    return ok({ items, directory: items,
      note: 'জাতীয় হেল্পলাইন ছাড়া বাকিগুলো ব্যবহারকারী জমা দিয়েছেন — যোগাযোগের আগে যাচাই করে নিন' });
  }
  if (seg[0] === 'access11' && seg[1] === 'directory' && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 300)) return fail(400, 'সেবা/প্রতিষ্ঠানের নাম দিন');
    const r = run(`INSERT INTO access11_directory(submitted_by,name,area,phone,service)
      VALUES(?,?,?,?,?)`,
      me.id, S(body.name, 300), S(body.area, 300), S(body.phone, 60), S(body.service, 1000));
    const id = Number(r.lastInsertRowid);
    return ok({ ok: true, id,
      item: { ...one('SELECT * FROM access11_directory WHERE id=?', id), seeded: false } }, 201);
  }
  if (seg[0] === 'access11' && seg[1] === 'sign-lessons' && method === 'GET')
    return ok({ items: SIGN_LESSONS, lessons: SIGN_LESSONS, note: SIGN_NOTE });
  if (seg[0] === 'access11' && seg[1] === 'audiobooks' && method === 'GET') {
    let items = [];
    try {
      items = q(`SELECT b.id,b.slug,b.title,b.cat,b.description,b.chapter_count,
        (SELECT COUNT(*) FROM book_chapters c WHERE c.book_id=b.id) chapters
        FROM books b ORDER BY b.sort,b.id LIMIT 200`)
        .map((b) => ({ ...b, chapters: b.chapters || b.chapter_count || 0,
          listen_note: 'বইঘরে বই খুলে "শুনুন" চাপলে লেখা পড়ে শোনানো হবে (টেক্সট-টু-স্পিচ)' }));
    } catch { items = []; }
    return ok({ items, audiobooks: items,
      note: items.length
        ? 'জাগো সীমান্ত বইঘরের বই — শোনা যাবে টেক্সট-টু-স্পিচে, আলাদা রেকর্ড করা অডিও নয়'
        : 'বইঘরের বই এখনো তৈরি হয়নি — বইঘর খুললে বই তৈরি হবে' });
  }

  return false;
}
