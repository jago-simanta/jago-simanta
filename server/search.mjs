// Jago Simanta — enhanced search: 261 services + 14 tools + 65 books,
// external web (Brave HTML, Wikipedia fallback) and YouTube videos.
// Honest data only: every external result comes from a real fetch; nothing
// is invented. All external calls are cached 10 minutes and time-boxed so
// search never hangs. Set SEARCH_EXTERNAL=off to disable external fetches.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const externalOff = () => process.env.SEARCH_EXTERNAL === 'off';

// ---------- seeds (services / books) ----------
let servicesSeed = null, booksSeed = null;
export function loadServicesSeed() {
  if (servicesSeed) return servicesSeed;
  try { servicesSeed = JSON.parse(fs.readFileSync(path.join(here, 'services-seed.json'), 'utf8')); }
  catch { servicesSeed = { tools: [], services: [], total: 0 }; }
  return servicesSeed;
}
export function loadBooksSeed() {
  if (booksSeed) return booksSeed;
  try { booksSeed = JSON.parse(fs.readFileSync(path.join(here, 'books-seed.json'), 'utf8')); }
  catch { booksSeed = []; }
  return booksSeed;
}

// A link is a DIRECT official/main link only when it is not a Google search.
export const isDirectLink = (url) => /^https?:\/\//.test(url || '') && !/google\.com\/search/.test(url);

export function serviceAudit(seed = loadServicesSeed()) {
  const services = seed.services || [];
  const direct = services.filter((s) => (s.links || []).some((l) => isDirectLink(l.url)));
  const googleOnly = services.filter((s) => (s.links || []).length
    && !(s.links || []).some((l) => isDirectLink(l.url)));
  const noLink = services.filter((s) => !(s.links || []).length);
  return {
    total: services.length,
    direct_official: direct.length,
    google_search_only: googleOnly.length,
    no_link: noLink.length,
    tools: (seed.tools || []).length,
    books: loadBooksSeed().length,
  };
}

// English / common-word synonyms so "passport", "nid", "weather" also find
// the Bengali service. Only words that map to services that exist.
const SYNONYMS = {
  passport: 'পাসপোর্ট', nid: 'জাতীয় পরিচয়পত্র', 'national id': 'জাতীয় পরিচয়পত্র',
  birth: 'জন্ম নিবন্ধন', 'birth certificate': 'জন্ম নিবন্ধন', weather: 'আবহাওয়া',
  prayer: 'নামাজ', namaz: 'নামাজ', job: 'চাকরি', jobs: 'চাকরি', result: 'ফলাফল',
  exam: 'পরীক্ষা', hospital: 'হাসপাতাল', doctor: 'ডাক্তার', blood: 'রক্ত',
  dollar: 'ডলার', gold: 'স্বর্ণ', price: 'দাম', train: 'ট্রেন', bus: 'বাস',
  visa: 'ভিসা', police: 'পুলিশ', quran: 'কুরআন', hadith: 'হাদিস', dua: 'দোয়া',
  calculator: 'ক্যালকুলেটর', clock: 'ঘড়ি', time: 'সময়', news: 'খবর',
  agriculture: 'কৃষি', fish: 'মাছ', bank: 'ব্যাংক', bkash: 'বিকাশ',
  electricity: 'বিদ্যুৎ', land: 'জমি', marriage: 'বিয়ে', school: 'স্কুল',
  madrasa: 'মাদ্রাসা', university: 'বিশ্ববিদ্যালয়', admission: 'ভর্তি',
  trade: 'ট্রেড লাইসেন্স', licence: 'লাইসেন্স', license: 'লাইসেন্স',
  emergency: 'জরুরি', ambulance: 'অ্যাম্বুলেন্স', fire: 'ফায়ার',
};

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

function scoreMatch(hay, term, words) {
  let score = 0;
  if (hay === term) score += 100;
  if (hay.startsWith(term)) score += 40;
  if (hay.includes(term)) score += 30;
  for (const w of words) if (w.length >= 2 && hay.includes(w)) score += 8;
  return score;
}

export function searchServices(term, seed = loadServicesSeed(), limit = 12) {
  const raw = norm(term);
  if (!raw) return { services: [], tools: [] };
  const expanded = SYNONYMS[raw] || raw;
  const words = [...new Set([...raw.split(' '), ...expanded.split(' ')])];
  const services = (seed.services || []).map((s) => {
    const name = norm(s.name), cat = norm(s.cat), query = norm(s.query);
    let score = scoreMatch(name, expanded, words) * 3
      + scoreMatch(query, expanded, words)
      + scoreMatch(cat, expanded, words);
    if (name.includes(raw)) score += 50;
    const direct = (s.links || []).filter((l) => isDirectLink(l.url));
    const google = (s.links || []).find((l) => !isDirectLink(l.url));
    return {
      id: s.id, icon: s.icon, name: s.name, cat: s.cat, badge: s.badge,
      query: s.query || '',
      description: `${s.cat} বিভাগের সেবা — ${s.badge || ''}`.trim(),
      direct_links: direct,
      direct_url: direct[0]?.url || '',
      google_url: google?.url
        || ('https://www.google.com/search?q=' + encodeURIComponent(s.query || s.name)),
      has_direct: direct.length > 0,
      score,
    };
  }).filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .slice(0, limit)
    .map(({ score, ...rest }) => rest);
  const tools = (seed.tools || []).map((t) => ({
    name: t.name, icon: t.icon, count: t.count,
    score: scoreMatch(norm(t.name), expanded, words),
  })).filter((t) => t.score > 0).sort((a, b) => b.score - a.score)
    .map(({ score, ...rest }) => rest);
  // The 14th tool is the bookhouse (not in the 261).
  if (scoreMatch('জাগো সীমান্ত বইঘর বই book books', expanded, words) > 0
    || raw.includes('বই') || raw.includes('book'))
    tools.push({ name: 'জাগো সীমান্ত বইঘর', icon: '📚', count: loadBooksSeed().length, view: 'bookhouse' });
  return { services, tools };
}

export function searchBooks(term, limit = 8) {
  const raw = norm(term);
  if (!raw) return [];
  const words = raw.split(' ');
  return loadBooksSeed().map((b) => ({
    id: b.id, title: b.title, cat: b.cat, icon: b.icon, desc: b.desc || '',
    chapters: (b.chapters || []).length,
    score: scoreMatch(norm(b.title), raw, words) * 3
      + scoreMatch(norm(b.cat), raw, words)
      + scoreMatch(norm(b.desc), raw, words),
  })).filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score).slice(0, limit)
    .map(({ score, ...rest }) => rest);
}

// ---------- external fetch helpers (cache + timeout) ----------
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await fn();
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return value;
}
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
async function fetchText(url, fetchImpl, ms = 6000, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetchImpl(url, {
      ...opts,
      headers: { 'User-Agent': UA, 'Accept-Language': 'bn,en;q=0.8', ...(opts.headers || {}) },
      signal: ctrl.signal,
    });
    if (!res.ok) return '';
    return await res.text();
  } catch { return ''; } finally { clearTimeout(timer); }
}
const decodeEntities = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ');
const stripTags = (s) => decodeEntities(String(s || '').replace(/<[^>]*>/g, ' '))
  .replace(/\s+/g, ' ').trim();

// ---------- external web results (Brave HTML; Wikipedia fallback) ----------
export function parseBraveResults(html, limit = 8) {
  const out = [];
  const blocks = String(html || '').split('data-type="web"').slice(1);
  for (const block of blocks) {
    if (out.length >= limit) break;
    const titleM = block.match(/class="title[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const citeM = block.match(/<cite[^>]*>([\s\S]*?)<\/cite>/);
    const hrefM = block.match(/<a href="([^"]+)"/);
    const snipM = block.match(/generic-snippet[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/);
    const imgM = block.match(/class="thumbnail[^"]*"[^>]*>\s*<img[^>]+src="([^"]+)"/)
      || block.match(/<img[^>]+class="[^"]*thumbnail[^"]*"[^>]+src="([^"]+)"/);
    const title = stripTags(titleM?.[1]).replace(/^- /, '');
    const cite = stripTags(citeM?.[1]).replace(/\s/g, '');
    let link = '';
    if (/^https?:\/\/[^\s]+\.[^\s]+$/.test(cite)) link = cite;
    else if (hrefM && hrefM[1].startsWith('/go/')) link = 'https://search.brave.com' + hrefM[1];
    else if (hrefM && /^https?:\/\//.test(hrefM[1])) link = hrefM[1];
    if (!title || !link) continue;
    let site = '';
    try { site = new URL(link).hostname.replace(/^www\./, ''); } catch {}
    if (site === 'search.brave.com' && cite) site = cite.replace(/^https?:\/\//, '').split('/')[0];
    out.push({
      title, link, site, snippet: stripTags(snipM?.[1]).slice(0, 220),
      image: imgM && /^https?:\/\//.test(imgM[1]) ? imgM[1] : '',
      label: '🔎 ওয়েব থেকে',
    });
  }
  // Image cards first (owner rule), stable within each group.
  return [...out.filter((r) => r.image), ...out.filter((r) => !r.image)];
}

export function parseWikipediaResults(json, lang = 'bn', limit = 5) {
  const rows = json?.query?.search || [];
  return rows.slice(0, limit).map((r) => ({
    title: r.title,
    link: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, '_'))}`,
    site: `${lang}.wikipedia.org`,
    snippet: stripTags(r.snippet).slice(0, 220),
    image: '',
    label: '📖 উইকিপিডিয়া',
  }));
}

export async function externalWeb(term, fetchImpl = fetch) {
  if (externalOff() || !term) return [];
  return cached('web:' + norm(term), 10 * 60 * 1000, async () => {
    const html = await fetchText(
      'https://search.brave.com/search?q=' + encodeURIComponent(term) + '&source=web', fetchImpl);
    const brave = parseBraveResults(html);
    if (brave.length) return brave;
    // Fallback: Wikipedia (Bengali first, then English) — real API, no key.
    for (const lang of ['bn', 'en']) {
      const text = await fetchText(
        `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=`
        + encodeURIComponent(term) + '&format=json&srlimit=5', fetchImpl);
      try {
        const rows = parseWikipediaResults(JSON.parse(text), lang);
        if (rows.length) return rows;
      } catch {}
    }
    return [];
  });
}

// ---------- YouTube videos (innertube search, no key; verified live) ----------
export function parseYouTubeResults(json, limit = 8) {
  const out = [];
  const seen = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object' || out.length >= limit) return;
    const vr = node.videoRenderer || node.compactVideoRenderer;
    if (vr?.videoId) {
      const v = vr;
      if (!seen.has(v.videoId)) {
        seen.add(v.videoId);
        const thumbs = v.thumbnail?.thumbnails || [];
        out.push({
          video_id: v.videoId,
          title: (v.title?.runs || []).map((r) => r.text).join('') || v.title?.simpleText || '',
          channel: (v.ownerText?.runs || v.longBylineText?.runs || []).map((r) => r.text).join(''),
          duration: v.lengthText?.simpleText || '',
          published: v.publishedTimeText?.simpleText || '',
          views: v.viewCountText?.simpleText || '',
          image: thumbs.length ? thumbs[thumbs.length - 1].url : '',
          link: 'https://www.youtube.com/watch?v=' + v.videoId,
          embed_url: 'https://www.youtube-nocookie.com/embed/' + v.videoId,
          label: '📺 ইউটিউব ভিডিও',
        });
      }
      return;
    }
    for (const value of Object.values(node)) walk(value);
  };
  walk(json);
  return out.filter((v) => v.title);
}

export async function youtubeVideos(term, fetchImpl = fetch) {
  if (externalOff() || !term) return [];
  return cached('yt:' + norm(term), 10 * 60 * 1000, async () => {
    const text = await fetchText('https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
      fetchImpl, 7000, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20240101.00.00', hl: 'bn', gl: 'BD' } },
          query: term,
        }),
      });
    try { return parseYouTubeResults(JSON.parse(text)); } catch { return []; }
  });
}
