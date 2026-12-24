/* Full-UI translation layer (Facebook-style language switch).
   Every hardcoded Bengali UI string in src/ was audited and translated
   into en/ar/hi/ur dictionaries (src/dicts/*.json, Bengali source ->
   translation). This layer applies the chosen language to all rendered
   UI text + placeholder/title/aria-label/alt attributes, live, via a
   MutationObserver — so feed chips, story card, menu grid, post meta,
   sheets and every deep screen switch together, exactly like Facebook.
   User content (post body/headline, comments, messages, book/service
   names from the server) is NOT translated: elements marked
   data-no-i18n and form values are skipped, and only exact/fragment
   matches of known UI strings are replaced.
   Brand stays "Jago Simanta" in every language.
   Languages without a dictionary honestly fall back to English UI
   (the language screen says so). Bengali mode uses the original UI,
   with a small English->Bengali map for hardcoded English labels. */
import { initialLanguage } from './i18n';


type Dict = Record<string, string>;

const EN_TO_BN: Dict = {
  Cancel: 'বাতিল', Done: 'সম্পন্ন', Next: 'পরের', Previous: 'আগের',
  'Just now': 'এখনই', user: 'ব্যবহারকারী', moderator: 'মডারেটর', admin: 'অ্যাডমিন',
  Public: 'সবার জন্য', Friends: 'বন্ধুদের জন্য', 'Only me': 'শুধু আমি',
  'Close Friends': 'ঘনিষ্ঠ বন্ধু', 'Share now': 'এখনই শেয়ার করুন',
  'Copy link': 'লিংক কপি করুন', 'See all': 'সব দেখুন', 'See more': 'আরও দেখুন',
  'Turn on': 'চালু করুন', Insights: 'ইনসাইট', Dashboard: 'ড্যাশবোর্ড',
  Monetisation: 'আর্নিং', Monetization: 'আর্নিং', Audience: 'দর্শক',
  Caption: 'ক্যাপশন', Title: 'শিরোনাম', Description: 'বিবরণ', Hashtag: 'হ্যাশট্যাগ',
  Schedule: 'সময় ঠিক করুন', Publish: 'প্রকাশ করুন', Back: 'ফিরে যান',
  Close: 'বন্ধ করুন', Save: 'সেভ করুন', Delete: 'মুছুন', Edit: 'সম্পাদনা',
  Search: 'খুঁজুন', Settings: 'সেটিংস', Profile: 'প্রোফাইল', Home: 'হোম',
  Menu: 'মেনু', Notifications: 'নোটিফিকেশন', Messages: 'মেসেজ',
  Groups: 'গ্রুপ', Pages: 'পেজ', Events: 'ইভেন্ট', Marketplace: 'মার্কেটপ্লেস',
  Reels: 'রিলস', Stories: 'স্টোরি', Photos: 'ছবি', Videos: 'ভিডিও',
  Live: 'লাইভ', News: 'খবর', Create: 'তৈরি করুন', Upload: 'আপলোড',
  Download: 'ডাউনলোড', Send: 'পাঠান', Reply: 'উত্তর দিন',
  'Log in': 'লগইন', 'Log out': 'লগআউট', 'Sign up': 'অ্যাকাউন্ট খুলুন',
  Loading: 'লোড হচ্ছে…', Retry: 'আবার চেষ্টা করুন', Report: 'রিপোর্ট করুন',
  Block: 'ব্লক করুন', Archive: 'আর্কাইভ', Follow: 'ফলো করুন',
  Following: 'ফলো করছেন', Like: 'লাইক', Comment: 'মন্তব্য', Share: 'শেয়ার',
  Post: 'পোস্ট', 'Go Live': 'লাইভে যান', 'Live Producer': 'লাইভ প্রোডিউসার',
  'Posting / Uploading…': 'পোস্ট হচ্ছে / আপলোড হচ্ছে…',
  'Posting…': 'পোস্ট হচ্ছে…', 'Uploading…': 'আপলোড হচ্ছে…',
  'Finishing…': 'শেষ হচ্ছে…', 'Post preview': 'পোস্টের নমুনা',
  Preview: 'নমুনা', 'Choose audience': 'দর্শক বাছুন',
  'Publish reel': 'রিল প্রকাশ করুন', 'Add video': 'ভিডিও যোগ করুন',
  'New post': 'নতুন পোস্ট', 'New reel': 'নতুন রিল', 'New story': 'নতুন স্টোরি',
};

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toWesternDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

let dict: Dict | null = null;
let pattern: RegExp | null = null;
let activeLang = 'bn';
let started = false;

const origText = new WeakMap<Text, string>();
const appliedText = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Map<string, string>>();
const appliedAttr = new WeakMap<Element, Map<string, string>>();

function buildPattern(d: Dict) {
  const keys = Object.keys(d)
    .filter((k) => k.trim().length >= 2 && /[\u0980-\u09FF]/.test(k))
    .sort((a, b) => b.length - a.length);
  if (!keys.length) return null;
  const esc = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Word-boundary guard: a dictionary fragment must never match INSIDE a
  // longer Bengali word. Without this, "সব" (All) matched inside
  // "ফেসবুক" and the menu label rendered garbled as "ফেAllুক Follow".
  // Bengali letters/marks (not digits, so "২৬১টি" still works) on either
  // side block the match; spaces/punctuation/emoji/digits allow it.
  const bnLetter = '[\\u0981-\\u09E5\\u09F0-\\u09FA]';
  return new RegExp('(?<!' + bnLetter + ')(?:' + esc.join('|') + ')(?!' + bnLetter + ')', 'g');
}

const EN_TO_BN_KEYS = Object.keys(EN_TO_BN).sort((a, b) => b.length - a.length);
export function translateString(s: string): string {
  if (!s || activeLang === 'bn') {
    if (!s) return s;
    const trimmed = s.trim();
    if (EN_TO_BN[trimmed]) return s.replace(trimmed, EN_TO_BN[trimmed]);
    // Composite labels ("👁 Audience", "Post preview · …") must not stay
    // mixed English in Bengali mode: replace known phrases in place.
    let out = s;
    for (const k of EN_TO_BN_KEYS) {
      if (!out.includes(k)) continue;
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp('(^|[^A-Za-z])' + esc + '(?![A-Za-z])', 'g'),
        (_m, pre) => pre + EN_TO_BN[k]);
    }
    return out;
  }
  if (!dict) return s;
  const trimmed = s.trim();
  if (dict[trimmed] !== undefined) return s.replace(trimmed, dict[trimmed]);
  if (!/[\u0980-\u09FF]/.test(s)) return s;
  let out = s;
  if (pattern) {
    pattern.lastIndex = 0;
    out = out.replace(pattern, (m) => (dict && dict[m] !== undefined ? dict[m] : m));
  }
  return toWesternDigits(out);
}

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
function skipped(el: Element | null): boolean {
  if (!el) return true;
  if (el.closest('[data-no-i18n], [contenteditable="true"], script, style, textarea')) return true;
  return false;
}

function applyText(node: Text) {
  const parent = node.parentElement;
  if (!parent || skipped(parent)) return;
  const current = node.nodeValue || '';
  if (appliedText.get(node) !== current) origText.set(node, current); // React re-rendered
  const original = origText.get(node) ?? current;
  const next = translateString(original);
  if (next !== current) node.nodeValue = next;
  appliedText.set(node, next);
}

function applyAttrs(el: Element) {
  if (skipped(el)) return;
  for (const attr of ATTRS) {
    const current = el.getAttribute(attr);
    if (current === null) continue;
    let orig = origAttr.get(el); if (!orig) { orig = new Map(); origAttr.set(el, orig); }
    let applied = appliedAttr.get(el); if (!applied) { applied = new Map(); appliedAttr.set(el, applied); }
    if (applied.get(attr) !== current) orig.set(attr, current);
    const next = translateString(orig.get(attr) ?? current);
    if (next !== current) el.setAttribute(attr, next);
    applied.set(attr, next);
  }
}

function applyTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { applyText(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  const el = root as Element;
  if (el.nodeType === Node.ELEMENT_NODE) applyAttrs(el);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if (n.nodeType === Node.TEXT_NODE) applyText(n as Text);
    else applyAttrs(n as Element);
  }
}

async function loadDict(lang: string): Promise<Dict | null> {
  const code = ['en', 'ar', 'hi', 'ur'].includes(lang) ? lang : 'en'; // honest English fallback
  try {
    const mod = code === 'en' ? await import('./dicts/en.json')
      : code === 'ar' ? await import('./dicts/ar.json')
      : code === 'hi' ? await import('./dicts/hi.json')
      : await import('./dicts/ur.json');
    return (mod as any).default as Dict;
  } catch { return null; }
}

export async function setUiLanguage(lang: string) {
  activeLang = lang;
  dict = lang === 'bn' ? null : await loadDict(lang);
  if (activeLang !== lang) return; // user switched again meanwhile
  pattern = dict ? buildPattern(dict) : null;
  // Per-page title is owned by App (view effect); do not overwrite it here.
  applyTree(document.body);
}

export function initUiTranslation() {
  if (started || typeof document === 'undefined') return;
  started = true;
  const lang = (() => { try { return initialLanguage(localStorage.getItem('js_lang')); } catch { return initialLanguage(null); } })();
  void setUiLanguage(lang);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') applyText(m.target as Text);
      else if (m.type === 'attributes') applyAttrs(m.target as Element);
      else m.addedNodes.forEach((n) => applyTree(n));
    }
  });
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ATTRS,
  });
  // App writes js_lang + document lang on switch; follow it live.
  new MutationObserver(() => {
    const next = document.documentElement.lang || initialLanguage(null);
    if (next !== activeLang) void setUiLanguage(next);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}
