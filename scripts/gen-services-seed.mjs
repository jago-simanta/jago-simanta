// Generate server/services-seed.json (সেবা ঘর, 261 services / 13 tools)
// from the owner's existing site source (read-only):
// ~/workspace/your_files/jago-simanto-app/firebase-hosting/public/site.js
// Extracts var CATS / NEW24 / GOVLINKS / NEWSBASED / STATIC literals by
// balanced-bracket scanning, then evaluates each literal with Function.
// This is the owner's own file; only data literals are evaluated.
// Usage: node scripts/gen-services-seed.mjs [path-to-site.js]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = process.argv[2]
  || path.join(process.env.HOME, 'workspace/your_files/jago-simanto-app/firebase-hosting/public/site.js');
const text = fs.readFileSync(src, 'utf8');

function extractLiteral(name) {
  const marker = 'var ' + name + '=';
  const at = text.indexOf(marker);
  if (at < 0) throw new Error(name + ' not found in ' + src);
  let i = at + marker.length;
  while (/\s/.test(text[i])) i++;
  const open = text[i];
  const close = open === '[' ? ']' : '}';
  if (open !== '[' && open !== '{') throw new Error(name + ': expected [ or { at ' + i);
  let depth = 0, quote = null;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (quote) {
      if (c === '\\') j++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return text.slice(i, j + 1); }
  }
  throw new Error(name + ': unbalanced literal');
}
const literal = (name) => Function('"use strict"; return (' + extractLiteral(name) + ');')();

const CATS = literal('CATS');           // [[catName, [[icon,name,kind,query],...]], ...]
const NEW24 = literal('NEW24');         // [[icon,name,kind], ...]
const GOVLINKS = literal('GOVLINKS');   // {name: [[url,label,note], ...]}
const NEWSBASED = literal('NEWSBASED'); // {name: 1 | note}
const STATIC = literal('STATIC');       // {name: 1}

// Same regrouping as buildTools13() in site.js: 13 tools, government tool
// = 'সরকারি ও জরুরি সেবা' renamed + 3 services moved in.
const TOOL13 = [['📰', 'খবর ও এলাকা'], ['🕌', 'ইসলামিক'], ['🎓', 'শিক্ষা ও শেখা'],
  ['🏥', 'স্বাস্থ্য ও পরিবার'], ['💼', 'চাকরি ও ব্যবসা'], ['🌾', 'কৃষি ও মাছ'],
  ['💰', 'টাকা-পয়সা ও বাজার'], ['🧳', 'ভ্রমণ ও যাতায়াত'], ['🎬', 'বিনোদন'],
  ['⚽', 'খেলা'], ['🧰', 'টুল ও দরকারি'], ['🌍', 'নতুন অটো সেবা'], ['🏛', 'সরকারি সেবা']];
const GOV_EXTRA = new Set(['সরকারি চাকরি', 'মন্ত্রণালয়ের বিজ্ঞপ্তি', 'সরকারি ছুটির বাকি দিন']);
const stripEmoji = (s) => String(s).replace(/^[^\u0980-\u09FF]+/, '').trim();
const badgeFor = (name) => STATIC[name] ? 'নিজেদের লেখা'
  : NEWSBASED[name] ? 'খবরভিত্তিক' : 'অটো আপডেট';

const byCat = new Map(TOOL13.map(([, name]) => [name, []]));
const push = (cat, icon, name, kind, query) => {
  const target = GOV_EXTRA.has(name) ? 'সরকারি সেবা'
    : cat === 'সরকারি ও জরুরি সেবা' ? 'সরকারি সেবা' : cat;
  if (!byCat.has(target)) throw new Error('unknown category: ' + cat + ' (' + name + ')');
  byCat.get(target).push({ icon, name, cat: target, badge: badgeFor(name), kind, query: query || '' });
};
for (const [catRaw, items] of CATS) {
  const cat = stripEmoji(catRaw);
  for (const [icon, name, kind, query] of items) push(cat, icon, name, kind, query);
}
for (const [icon, name, kind] of NEW24) push('নতুন অটো সেবা', icon, name, kind, '');

const services = [];
const tools = TOOL13.map(([icon, name]) => {
  const items = byCat.get(name);
  for (const s of items) {
    const links = (GOVLINKS[s.name] || []).map(([url, label, note]) =>
      ({ url, label, note: note || '' }));
    links.push({
      url: 'https://www.google.com/search?q=' + encodeURIComponent(s.query || s.name),
      label: '🔎 গুগলে খুঁজুন', note: 'গুগল সার্চ (বাইরের লিংক)',
    });
    services.push({ id: services.length + 1, ...s, links });
  }
  return { name, icon, count: items.length };
});

const out = { tools, services, total: services.length };
const outPath = path.join(ROOT, 'server', 'services-seed.json');
fs.writeFileSync(outPath, JSON.stringify(out));
console.log(`services-seed.json written: ${out.total} services, ${tools.length} tools, ${fs.statSync(outPath).size} bytes`);
for (const t of tools) console.log(`  ${t.icon} ${t.name}: ${t.count}`);
if (out.total !== 261) console.warn('WARNING: expected 261 services, got ' + out.total);
