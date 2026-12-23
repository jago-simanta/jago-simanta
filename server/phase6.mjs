// JAGO SIMANTA — Phase 6 backend: audio rooms, podcasts, TV/radio channels,
// bookhouse (owner's 65 books), e-paper, anonymous tips, reporter system,
// Q&A + forum, agri prices, bus/ferry schedules, exam links, calendar/notes,
// quiz, QR matrix. Honest data only: seeds are the owner's books, external
// channel links/streams taken from the owner's existing site (labelled
// external), forum categories, official exam links, one labelled quiz set.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { qrMatrix, QR_MAX_BYTES } from './qr.mjs';

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s));

// External channels exactly as listed on the owner's existing site
// (your_files/jago-simanto-app/firebase-hosting/public/index.html, লাইভ টিভি/রেডিও).
// TV = official YouTube /live pages (kind 'link', opens on YouTube);
// radio = public stream URLs the owner's site already plays (kind 'stream').
const SEED_CHANNELS = [
  ['সময় টিভি', 'tv', 'link', 'https://www.youtube.com/@somoytvbd360/live'],
  ['যমুনা টিভি', 'tv', 'link', 'https://www.youtube.com/@JamunaTVbd/live'],
  ['চ্যানেল ২৪', 'tv', 'link', 'https://www.youtube.com/@channel24digital/live'],
  ['একাত্তর টিভি', 'tv', 'link', 'https://www.youtube.com/@ekattortelevision/live'],
  ['ইন্ডিপেন্ডেন্ট টিভি', 'tv', 'link', 'https://www.youtube.com/@IndependentTelevision/live'],
  ['ডিবিসি নিউজ', 'tv', 'link', 'https://www.youtube.com/@dbcnews/live'],
  ['এটিএন নিউজ', 'tv', 'link', 'https://www.youtube.com/@atnnewslive/live'],
  ['নিউজ২৪', 'tv', 'link', 'https://www.youtube.com/@news24tv/live'],
  ['বাংলাভিশন', 'tv', 'link', 'https://www.youtube.com/@BanglaVisionNEWS/live'],
  ['বাংলাদেশ বেতার', 'radio', 'stream', 'https://jago-simanto-share.pages.dev/radio/betar'],
  ['রেডিও টুডে ৮৯.৬', 'radio', 'stream', 'https://stream-285.surfernetwork.com/8wv4d8g4344tv'],
  ['রেডিও ফূর্তি', 'radio', 'stream', 'https://radiofoorti.fm/api/stream'],
  ['কুরআন তিলাওয়াত রেডিও', 'radio', 'stream', 'https://qurango.net/radio/mohammed_siddiq_alminshawi'],
];
const FORUM_CATEGORIES = ['সাধারণ আলোচনা', 'সীমান্ত', 'শিক্ষা', 'কৃষি', 'প্রযুক্তি'];
const EXAM_LINKS = [
  { name: 'শিক্ষা বোর্ড ফলাফল (সব বোর্ড)', url: 'https://www.educationboardresults.gov.bd/' },
  { name: 'ঢাকা শিক্ষা বোর্ড', url: 'https://dhakaeducationboard.gov.bd/' },
  { name: 'মাধ্যমিক ও উচ্চ শিক্ষা অধিদপ্তর (DSHE)', url: 'https://dshe.gov.bd/' },
  { name: 'শিক্ষা মন্ত্রণালয়', url: 'https://moedu.gov.bd/' },
  { name: 'প্রাথমিক শিক্ষা অধিদপ্তর', url: 'https://dpe.gov.bd/' },
  { name: 'কারিগরি শিক্ষা বোর্ড', url: 'https://bteb.gov.bd/' },
  { name: 'জাতীয় বিশ্ববিদ্যালয়', url: 'https://nu.ac.bd/' },
  { name: 'বাংলাদেশ উন্মুক্ত বিশ্ববিদ্যালয়', url: 'https://bou.ac.bd/' },
];
// One labelled general-knowledge seed set (answers kept server-side).
const SEED_QUIZ = {
  title: 'সাধারণ জ্ঞান — বাংলাদেশ (নমুনা সেট)',
  questions: [
    { q: 'বাংলাদেশের রাজধানী কোনটি?', options: ['চট্টগ্রাম', 'ঢাকা', 'খুলনা', 'রাজশাহী'], answer: 1 },
    { q: 'বাংলাদেশের জাতীয় ফল কোনটি?', options: ['আম', 'লিচু', 'কাঁঠাল', 'কলা'], answer: 2 },
    { q: 'বাংলাদেশের জাতীয় পাখি কোনটি?', options: ['দোয়েল', 'কাক', 'শালিক', 'টিয়া'], answer: 0 },
    { q: 'বাংলাদেশের মুক্তিযুদ্ধ কোন সালে হয়?', options: ['১৯৪৭', '১৯৫২', '১৯৭১', '১৯৯০'], answer: 2 },
    { q: 'আয়তনে বাংলাদেশের সবচেয়ে বড় জেলা কোনটি?', options: ['ঢাকা', 'রাঙ্গামাটি', 'কুমিল্লা', 'বরিশাল'], answer: 1 },
    { q: 'কক্সবাজার সমুদ্র সৈকতের দৈর্ঘ্য প্রায় কত?', options: ['৫০ কিমি', '৮০ কিমি', '১২০ কিমি', '২০০ কিমি'], answer: 2 },
    { q: 'পদ্মা সেতু কোন নদীর ওপর তৈরি?', options: ['যমুনা', 'মেঘনা', 'পদ্মা', 'বুড়িগঙ্গা'], answer: 2 },
    { q: 'বাংলাদেশের মুদ্রার নাম কী?', options: ['রুপি', 'টাকা', 'ডলার', 'পাউন্ড'], answer: 1 },
    { q: 'সূর্য কোন দিকে ওঠে?', options: ['পশ্চিম', 'উত্তর', 'দক্ষিণ', 'পূর্ব'], answer: 3 },
    { q: 'পানির রাসায়নিক সংকেত কোনটি?', options: ['CO₂', 'H₂O', 'O₂', 'NaCl'], answer: 1 },
  ],
};

export async function handlePhase6(ctx) {
  const { res, url, method, seg, body, me, ip, send, err, needAuth,
    q, one, run, notify, audit, publicUser, decoratePost, canSeePost,
    pushEvent, isStaff, rateLimited, S, db } = ctx;
  const param = (k) => (url.searchParams.get(k) || '').trim();
  const userName = (id) => one('SELECT name FROM users WHERE id=?', id)?.name || '';
  const staffOnly = () => {
    if (needAuth()) return true;
    if (!isStaff(me)) { err(res, 403, 'শুধু অ্যাডমিন/মডারেটর'); return true; }
    return false;
  };

  // ---------- seeds (once only, marker in app_settings so an admin who
  // deletes every seeded row does not get them back) ----------
  const seedOnce = (key, table, fn) => {
    if (one('SELECT value FROM app_settings WHERE key=?', key)) return;
    if (!one(`SELECT COUNT(*) c FROM ${table}`).c) fn();
    run("INSERT OR IGNORE INTO app_settings(key,value) VALUES(?,'1')", key);
  };
  const seedChannels = () => seedOnce('seeded_channels', 'channels', () => {
    for (const [name, type, kind, u] of SEED_CHANNELS)
      run('INSERT INTO channels(name,type,kind,url,logo_text,seeded) VALUES(?,?,?,?,?,1)',
        name, type, kind, u, name.slice(0, 2));
  });
  const seedForum = () => seedOnce('seeded_forum', 'forum_categories', () => {
    FORUM_CATEGORIES.forEach((name, i) =>
      run('INSERT INTO forum_categories(name,sort) VALUES(?,?)', name, i));
  });
  const seedQuiz = () => seedOnce('seeded_quiz', 'quiz_sets', () => {
    const r = run('INSERT INTO quiz_sets(title,created_by,seeded) VALUES(?,NULL,1)', SEED_QUIZ.title);
    const setId = Number(r.lastInsertRowid);
    SEED_QUIZ.questions.forEach((qq, i) =>
      run('INSERT INTO quiz_questions(set_id,idx,q,options,answer) VALUES(?,?,?,?,?)',
        setId, i, qq.q, JSON.stringify(qq.options), qq.answer));
  });
  const seedBooks = () => seedOnce('seeded_books', 'books', () => {
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'books-seed.json');
    let books;
    try { books = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; }
    const insertBook = db.prepare(`INSERT OR IGNORE INTO books
      (slug,title,cat,icon,scene,colors,description,chapter_count,sort) VALUES(?,?,?,?,?,?,?,?,?)`);
    const insertChapter = db.prepare(
      'INSERT OR IGNORE INTO book_chapters(book_id,idx,title,text) VALUES(?,?,?,?)');
    db.exec('BEGIN');
    try {
      books.forEach((b, sort) => {
        const r = insertBook.run(b.id, b.title, b.cat || '', b.icon || '', b.scene || '',
          JSON.stringify(b.colors || []), b.desc || '', (b.chapters || []).length, sort);
        const bookId = Number(r.lastInsertRowid)
          || one('SELECT id FROM books WHERE slug=?', b.id)?.id;
        (b.chapters || []).forEach((ch, idx) =>
          insertChapter.run(bookId, idx, String(ch[0] ?? ''), String(ch[1] ?? '')));
      });
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  });

  // ---------- 1. audio rooms ----------
  const roomRow = (r) => ({
    id: r.id, title: r.title, topic: r.topic, host_id: r.host_id,
    host_name: userName(r.host_id), status: r.status, created_at: r.created_at,
    member_count: one('SELECT COUNT(*) c FROM audio_room_members WHERE room_id=?', r.id).c,
    speaker_count: one("SELECT COUNT(*) c FROM audio_room_members WHERE room_id=? AND role='speaker'", r.id).c,
  });
  if (seg[0] === 'audio-rooms' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    const rooms = q("SELECT * FROM audio_rooms WHERE status='open' ORDER BY id DESC LIMIT 100").map(roomRow);
    return send(res, 200, { rooms }), true;
  }
  if (seg[0] === 'audio-rooms' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (S(body.title, 150).length < 2) return err(res, 400, 'রুমের নাম দিন'), true;
    const r = run('INSERT INTO audio_rooms(host_id,title,topic) VALUES(?,?,?)',
      me.id, S(body.title, 150), S(body.topic, 200));
    const id = Number(r.lastInsertRowid);
    run("INSERT INTO audio_room_members(room_id,user_id,role) VALUES(?,?,'speaker')", id, me.id);
    return send(res, 201, { room: roomRow(one('SELECT * FROM audio_rooms WHERE id=?', id)) }), true;
  }
  if (seg[0] === 'audio-rooms' && seg[1]) {
    if (needAuth()) return true;
    const room = one('SELECT * FROM audio_rooms WHERE id=?', Number(seg[1]));
    if (!room) return err(res, 404, 'রুম পাওয়া যায়নি'), true;
    const member = () => one('SELECT * FROM audio_room_members WHERE room_id=? AND user_id=?', room.id, me.id);
    const ensureMember = () => {
      if (!member())
        run("INSERT INTO audio_room_members(room_id,user_id,role) VALUES(?,?,'listener')", room.id, me.id);
    };
    if (method === 'GET' && !seg[2]) {
      const members = q('SELECT * FROM audio_room_members WHERE room_id=? ORDER BY joined_at, user_id', room.id)
        .map((m) => ({ user_id: m.user_id, name: userName(m.user_id), role: m.role,
          hand_raised: !!m.hand_raised, user: publicUser(one('SELECT * FROM users WHERE id=?', m.user_id)) }));
      return send(res, 200, { room: roomRow(room), members }), true;
    }
    if (method === 'POST' && seg[2] === 'join') {
      const role = body.role === 'speaker' ? 'speaker' : 'listener';
      run(`INSERT INTO audio_room_members(room_id,user_id,role) VALUES(?,?,?)
        ON CONFLICT(room_id,user_id) DO UPDATE SET role=excluded.role`, room.id, me.id, role);
      return send(res, 200, { ok: true, room: roomRow(room), role }), true;
    }
    if (method === 'POST' && seg[2] === 'leave') {
      run('DELETE FROM audio_room_members WHERE room_id=? AND user_id=?', room.id, me.id);
      return send(res, 200, { ok: true, room: roomRow(room) }), true;
    }
    if (method === 'POST' && seg[2] === 'hand') {
      ensureMember();
      run('UPDATE audio_room_members SET hand_raised=? WHERE room_id=? AND user_id=?',
        body.raised ? 1 : 0, room.id, me.id);
      return send(res, 200, { ok: true, hand_raised: !!body.raised }), true;
    }
    if (seg[2] === 'chat' && method === 'GET') {
      const messages = q('SELECT * FROM audio_room_chat WHERE room_id=? ORDER BY id DESC LIMIT 100', room.id)
        .reverse().map((m) => ({ id: m.id, room_id: m.room_id, user_id: m.user_id,
          name: userName(m.user_id), body: m.body, created_at: m.created_at }));
      return send(res, 200, { messages }), true;
    }
    if (seg[2] === 'chat' && method === 'POST') {
      if (!S(body.body, 1000)) return err(res, 400, 'বার্তা লিখুন'), true;
      ensureMember();
      const r = run('INSERT INTO audio_room_chat(room_id,user_id,body) VALUES(?,?,?)',
        room.id, me.id, S(body.body, 1000));
      const m = one('SELECT * FROM audio_room_chat WHERE id=?', Number(r.lastInsertRowid));
      const message = { id: m.id, room_id: m.room_id, user_id: m.user_id,
        name: me.name, body: m.body, created_at: m.created_at };
      for (const mem of q('SELECT user_id FROM audio_room_members WHERE room_id=? AND user_id<>?', room.id, me.id))
        pushEvent(mem.user_id, 'audio-room-chat', { room_id: room.id, message });
      return send(res, 201, { message }), true;
    }
    return err(res, 404, 'পাওয়া যায়নি'), true;
  }

  // ---------- 1b. podcasts ----------
  const podcastRow = (p) => ({ id: p.id, title: p.title, series: p.series, desc: p.description,
    description: p.description, audio_url: p.audio_url, author_id: p.author_id,
    author_name: userName(p.author_id), plays: p.plays, created_at: p.created_at });
  if (seg[0] === 'podcasts' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    const episodes = q('SELECT * FROM podcasts ORDER BY id DESC LIMIT 200').map(podcastRow);
    const subs = new Set(q('SELECT series FROM podcast_subscriptions WHERE user_id=?', me.id).map((r) => r.series));
    const seriesMap = new Map();
    for (const e of episodes) if (e.series)
      seriesMap.set(e.series, (seriesMap.get(e.series) || 0) + 1);
    const series = [...seriesMap.entries()].map(([name, count]) =>
      ({ name, series: name, count, subscribed: subs.has(name) }));
    return send(res, 200, { episodes, series, subscribed_series: [...subs] }), true;
  }
  if (seg[0] === 'podcasts' && method === 'POST' && seg[1] === 'subscribe') {
    if (needAuth()) return true;
    const series = S(body.series, 150);
    if (!series) return err(res, 400, 'সিরিজের নাম দিন'), true;
    const existing = one('SELECT 1 x FROM podcast_subscriptions WHERE user_id=? AND series=?', me.id, series);
    if (existing) run('DELETE FROM podcast_subscriptions WHERE user_id=? AND series=?', me.id, series);
    else run('INSERT INTO podcast_subscriptions(user_id,series) VALUES(?,?)', me.id, series);
    return send(res, 200, { subscribed: !existing, series }), true;
  }
  if (seg[0] === 'podcasts' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (S(body.title, 200).length < 2) return err(res, 400, 'পর্বের নাম দিন'), true;
    if (!/^https?:\/\//.test(S(body.audio_url, 500)) && !S(body.audio_url, 500).startsWith('/uploads/'))
      return err(res, 400, 'সঠিক অডিও লিংক দিন'), true;
    const r = run('INSERT INTO podcasts(author_id,title,series,description,audio_url) VALUES(?,?,?,?,?)',
      me.id, S(body.title, 200), S(body.series, 150), S(body.desc ?? body.description, 2000),
      S(body.audio_url, 500));
    return send(res, 201, { episode: podcastRow(one('SELECT * FROM podcasts WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'podcasts' && seg[1] && seg[2] === 'play' && method === 'POST') {
    const p = one('SELECT * FROM podcasts WHERE id=?', Number(seg[1]));
    if (!p) return err(res, 404, 'পর্ব পাওয়া যায়নি'), true;
    run('UPDATE podcasts SET plays=plays+1 WHERE id=?', p.id);
    return send(res, 200, { plays: one('SELECT plays FROM podcasts WHERE id=?', p.id).plays }), true;
  }

  // ---------- 2. TV / radio channels (public read) ----------
  const channelRow = (c) => ({ id: c.id, name: c.name, type: c.type, url: c.url, kind: c.kind,
    logo_text: c.logo_text || c.name.slice(0, 2), seeded: !!c.seeded,
    external: true, created_at: c.created_at,
    fav: me ? !!one('SELECT 1 x FROM channel_favorites WHERE user_id=? AND channel_id=?', me.id, c.id) : false });
  if (seg[0] === 'channels' && method === 'GET' && !seg[1]) {
    seedChannels();
    const type = param('type');
    let rows = q('SELECT * FROM channels ORDER BY seeded DESC, id');
    if (type === 'tv' || type === 'radio') rows = rows.filter((c) => c.type === type);
    return send(res, 200, { channels: rows.map(channelRow),
      note: 'বাইরের চ্যানেল — টিভি তাদের অফিসিয়াল ইউটিউব লাইভে খুলবে, রেডিও সরাসরি স্ট্রিম বাজবে।' }), true;
  }
  if (seg[0] === 'channels' && method === 'POST' && !seg[1]) {
    if (staffOnly()) return true;
    seedChannels();
    if (S(body.name, 120).length < 2) return err(res, 400, 'চ্যানেলের নাম দিন'), true;
    if (!['tv', 'radio'].includes(body.type)) return err(res, 400, 'ধরন tv বা radio দিন'), true;
    if (!/^https?:\/\//.test(S(body.url, 500))) return err(res, 400, 'সঠিক লিংক দিন'), true;
    const kind = ['embed', 'stream', 'link'].includes(body.kind) ? body.kind : 'link';
    const r = run('INSERT INTO channels(name,type,kind,url,logo_text) VALUES(?,?,?,?,?)',
      S(body.name, 120), body.type, kind, S(body.url, 500), S(body.logo_text, 10));
    audit(me.id, 'channel_add', S(body.name, 120));
    return send(res, 201, { channel: channelRow(one('SELECT * FROM channels WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'channels' && seg[1] && seg[2] === 'fav' && method === 'POST') {
    if (needAuth()) return true;
    seedChannels();
    const c = one('SELECT * FROM channels WHERE id=?', Number(seg[1]));
    if (!c) return err(res, 404, 'চ্যানেল পাওয়া যায়নি'), true;
    const existing = one('SELECT 1 x FROM channel_favorites WHERE user_id=? AND channel_id=?', me.id, c.id);
    if (existing) run('DELETE FROM channel_favorites WHERE user_id=? AND channel_id=?', me.id, c.id);
    else run('INSERT INTO channel_favorites(user_id,channel_id) VALUES(?,?)', me.id, c.id);
    return send(res, 200, { fav: !existing, channel: channelRow(c) }), true;
  }
  if (seg[0] === 'channels' && seg[1] && method === 'DELETE' && !seg[2]) {
    if (staffOnly()) return true;
    const c = one('SELECT * FROM channels WHERE id=?', Number(seg[1]));
    if (!c) return err(res, 404, 'চ্যানেল পাওয়া যায়নি'), true;
    run('DELETE FROM channels WHERE id=?', c.id);
    audit(me.id, 'channel_delete', c.name);
    return send(res, 200, { ok: true }), true;
  }

  // ---------- 3. bookhouse (public read; owner's 65 books) ----------
  const bookRow = (b) => ({ id: b.id, slug: b.slug, title: b.title, cat: b.cat,
    icon: b.icon, scene: b.scene, colors: (() => { try { return JSON.parse(b.colors || '[]'); } catch { return []; } })(),
    desc: b.description, description: b.description, chapter_count: b.chapter_count });
  const findBook = (key) => (/^\d+$/.test(key)
    ? one('SELECT * FROM books WHERE id=?', Number(key))
    : one('SELECT * FROM books WHERE slug=?', key));
  if (seg[0] === 'books' && method === 'GET' && seg[1] === 'progress' && seg[2] === 'mine') {
    if (needAuth()) return true;
    seedBooks();
    const progress = q(`SELECT p.book_id, b.slug, b.title, p.chapter_idx, p.updated_at
      FROM book_progress p JOIN books b ON b.id=p.book_id WHERE p.user_id=? ORDER BY p.updated_at DESC`, me.id);
    return send(res, 200, { progress }), true;
  }
  if (seg[0] === 'books' && method === 'GET' && !seg[1]) {
    seedBooks();
    const term = param('q').toLowerCase(), cat = param('cat');
    let rows = q('SELECT * FROM books ORDER BY sort, id');
    const totalAll = rows.length;
    if (cat) rows = rows.filter((b) => b.cat === cat);
    if (term) rows = rows.filter((b) => [b.title, b.cat, b.description]
      .join(' ').toLowerCase().includes(term));
    const cats = q('SELECT cat, COUNT(*) count FROM books GROUP BY cat ORDER BY MIN(sort)')
      .map((r) => ({ cat: r.cat, count: r.count }));
    return send(res, 200, { books: rows.map(bookRow), cats,
      total: rows.length, total_all: totalAll }), true;
  }
  if (seg[0] === 'books' && seg[1] && seg[2] === 'chapters' && seg[3] !== undefined && method === 'GET') {
    seedBooks();
    const book = findBook(seg[1]);
    if (!book) return err(res, 404, 'বই পাওয়া যায়নি'), true;
    const idx = Number(seg[3]);
    const ch = Number.isInteger(idx)
      ? one('SELECT * FROM book_chapters WHERE book_id=? AND idx=?', book.id, idx) : null;
    if (!ch) return err(res, 404, 'অধ্যায় পাওয়া যায়নি'), true;
    return send(res, 200, { book_id: book.id, slug: book.slug, idx: ch.idx, n: ch.idx + 1,
      title: ch.title, text: ch.text, total: book.chapter_count }), true;
  }
  if (seg[0] === 'books' && seg[1] && seg[2] === 'progress' && method === 'POST') {
    if (needAuth()) return true;
    seedBooks();
    const book = findBook(seg[1]);
    if (!book) return err(res, 404, 'বই পাওয়া যায়নি'), true;
    const idx = Math.floor(Number(body.chapter_idx));
    if (!Number.isInteger(idx) || idx < 0 || idx >= Math.max(1, book.chapter_count))
      return err(res, 400, 'সঠিক অধ্যায় নম্বর দিন'), true;
    run(`INSERT INTO book_progress(user_id,book_id,chapter_idx,updated_at)
      VALUES(?,?,?,datetime('now'))
      ON CONFLICT(user_id,book_id) DO UPDATE SET chapter_idx=excluded.chapter_idx,
        updated_at=datetime('now')`, me.id, book.id, idx);
    return send(res, 200, { ok: true, book_id: book.id, chapter_idx: idx }), true;
  }
  if (seg[0] === 'books' && seg[1] && method === 'GET' && !seg[2]) {
    seedBooks();
    const book = findBook(seg[1]);
    if (!book) return err(res, 404, 'বই পাওয়া যায়নি'), true;
    const chapters = q('SELECT idx,title FROM book_chapters WHERE book_id=? ORDER BY idx', book.id)
      .map((c) => ({ idx: c.idx, n: c.idx + 1, title: c.title }));
    const progress = me
      ? one('SELECT chapter_idx FROM book_progress WHERE user_id=? AND book_id=?', me.id, book.id) : null;
    return send(res, 200, { book: bookRow(book), chapters,
      my_progress: progress ? progress.chapter_idx : null }), true;
  }

  // ---------- 4. e-paper (public) ----------
  const newsWhere = "type='news' AND status='active' AND publish_state='published'";
  if (seg[0] === 'epaper' && method === 'GET' && seg[1] === 'archive') {
    const dates = q(`SELECT date(created_at,'+6 hours') date, COUNT(*) count FROM posts
      WHERE ${newsWhere} GROUP BY date ORDER BY date DESC LIMIT 90`);
    return send(res, 200, { dates }), true;
  }
  if (seg[0] === 'epaper' && method === 'GET' && !seg[1]) {
    const date = param('date') || dhakaToday();
    if (!isDate(date)) return err(res, 400, 'তারিখ YYYY-MM-DD আকারে দিন'), true;
    const rows = q(`SELECT * FROM posts WHERE ${newsWhere}
      AND date(created_at,'+6 hours')=? ORDER BY pinned DESC, id DESC LIMIT 200`, date)
      .filter((p) => canSeePost(p, me));
    const catMap = new Map();
    for (const p of rows) catMap.set(p.category || 'অন্যান্য',
      (catMap.get(p.category || 'অন্যান্য') || 0) + 1);
    return send(res, 200, { date, posts: rows.map((p) => decoratePost(p, me?.id)),
      categories: [...catMap.entries()].map(([cat, count]) => ({ cat, count })) }), true;
  }

  // ---------- 5. anonymous tips ----------
  if (seg[0] === 'tips' && method === 'POST' && !seg[1]) {
    if (rateLimited(ip, 'tips', 5, 3600_000))
      return err(res, 429, 'অনেকবার পাঠানো হয়েছে — এক ঘণ্টা পরে আবার চেষ্টা করুন'), true;
    if (S(body.title, 200).length < 2) return err(res, 400, 'শিরোনাম দিন'), true;
    if (S(body.details, 5000).length < 5) return err(res, 400, 'বিস্তারিত লিখুন'), true;
    let salt = one("SELECT value FROM app_settings WHERE key='tip_salt'")?.value;
    if (!salt) {
      salt = crypto.randomBytes(16).toString('hex');
      run("INSERT OR IGNORE INTO app_settings(key,value) VALUES('tip_salt',?)", salt);
      salt = one("SELECT value FROM app_settings WHERE key='tip_salt'")?.value || salt;
    }
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let tries = 0; tries < 20 && !code; tries++) {
      const candidate = [...crypto.randomBytes(8)]
        .map((b) => alphabet[b % alphabet.length]).join('');
      if (!one('SELECT id FROM tips WHERE code=?', candidate)) code = candidate;
    }
    if (!code) return err(res, 500, 'কোড তৈরি করা যায়নি — আবার চেষ্টা করুন'), true;
    run('INSERT INTO tips(code,title,details,contact,ip_hash) VALUES(?,?,?,?,?)',
      code, S(body.title, 200), S(body.details, 5000), S(body.contact, 200),
      sha256(ip + ':' + salt));
    return send(res, 201, { code, status: 'new',
      note: 'এই কোডটি লিখে রাখুন — কোড দিয়ে পরে অবস্থা দেখতে পারবেন। আপনার নাম/পরিচয় রাখা হয়নি।' }), true;
  }
  if (seg[0] === 'tips' && method === 'GET' && seg[1] === 'status' && seg[2]) {
    const tip = one('SELECT code,status,created_at,updated_at FROM tips WHERE code=?',
      String(seg[2]).toUpperCase());
    if (!tip) return err(res, 404, 'এই কোডে কোনো তথ্য পাওয়া যায়নি'), true;
    return send(res, 200, tip), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'tips' && method === 'GET' && !seg[2]) {
    if (staffOnly()) return true;
    const tips = q(`SELECT id,code,title,details,contact,status,note,created_at,updated_at
      FROM tips ORDER BY id DESC LIMIT 200`);
    return send(res, 200, { tips }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'tips' && seg[2] && method === 'POST') {
    if (staffOnly()) return true;
    const tip = one('SELECT * FROM tips WHERE id=?', Number(seg[2]));
    if (!tip) return err(res, 404, 'তথ্য পাওয়া যায়নি'), true;
    if (!['new', 'seen', 'investigating', 'published', 'closed'].includes(body.status))
      return err(res, 400, 'ভুল অবস্থা'), true;
    run("UPDATE tips SET status=?, note=?, updated_at=datetime('now') WHERE id=?",
      body.status, body.note !== undefined ? S(body.note, 1000) : tip.note, tip.id);
    audit(me.id, 'tip_status', `${tip.code} -> ${body.status}`);
    const fresh = one(`SELECT id,code,title,details,contact,status,note,created_at,updated_at
      FROM tips WHERE id=?`, tip.id);
    return send(res, 200, { ok: true, tip: fresh }), true;
  }

  // ---------- 6. reporter system ----------
  const myApplication = () => (me
    ? one('SELECT * FROM reporter_applications WHERE user_id=?', me.id) : null);
  const isReporter = () => myApplication()?.status === 'approved';
  const submissionRow = (s) => ({ id: s.id, reporter_id: s.reporter_id,
    reporter_name: userName(s.reporter_id), headline: s.headline, category: s.category,
    place: s.place, details: s.details, image_url: s.image_url, status: s.status,
    note: s.note, post_id: s.post_id, created_at: s.created_at, decided_at: s.decided_at });
  if (seg[0] === 'reporter' && seg[1] === 'apply' && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.area, 150)) return err(res, 400, 'আপনার এলাকা দিন'), true;
    const existing = myApplication();
    if (existing?.status === 'approved')
      return send(res, 200, { application: existing, is_reporter: true }), true;
    run(`INSERT INTO reporter_applications(user_id,area,experience,status)
      VALUES(?,?,?,'pending')
      ON CONFLICT(user_id) DO UPDATE SET area=excluded.area,
        experience=excluded.experience, status='pending', decided_at='', decided_by=NULL`,
      me.id, S(body.area, 150), S(body.experience, 2000));
    return send(res, 201, { application: myApplication(), is_reporter: false }), true;
  }
  if (seg[0] === 'reporter' && seg[1] === 'me' && method === 'GET') {
    if (needAuth()) return true;
    const stats = {
      submitted: one('SELECT COUNT(*) c FROM news_submissions WHERE reporter_id=?', me.id).c,
      approved: one("SELECT COUNT(*) c FROM news_submissions WHERE reporter_id=? AND status='approved'", me.id).c,
      rejected: one("SELECT COUNT(*) c FROM news_submissions WHERE reporter_id=? AND status='rejected'", me.id).c,
      pending: one("SELECT COUNT(*) c FROM news_submissions WHERE reporter_id=? AND status='pending'", me.id).c,
    };
    return send(res, 200, { application: myApplication() || null,
      is_reporter: isReporter(), stats }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'reporter-applications' && method === 'GET' && !seg[2]) {
    if (staffOnly()) return true;
    const applications = q('SELECT * FROM reporter_applications ORDER BY id DESC LIMIT 200')
      .map((a) => ({ ...a, name: userName(a.user_id),
        user: publicUser(one('SELECT * FROM users WHERE id=?', a.user_id)) }));
    return send(res, 200, { applications }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'reporter-applications' && seg[2] && method === 'POST') {
    if (staffOnly()) return true;
    const app = one('SELECT * FROM reporter_applications WHERE id=?', Number(seg[2]));
    if (!app) return err(res, 404, 'আবেদন পাওয়া যায়নি'), true;
    if (!['approve', 'reject'].includes(body.action)) return err(res, 400, 'ভুল অ্যাকশন'), true;
    const status = body.action === 'approve' ? 'approved' : 'rejected';
    run("UPDATE reporter_applications SET status=?, decided_at=datetime('now'), decided_by=? WHERE id=?",
      status, me.id, app.id);
    notify(app.user_id, me.id, 'reporter_application',
      status === 'approved' ? 'অভিনন্দন! আপনি জাগো সীমান্তের প্রতিনিধি হয়েছেন।'
        : 'আপনার প্রতিনিধি আবেদন অনুমোদিত হয়নি।', app.id);
    audit(me.id, 'reporter_' + status, String(app.user_id));
    return send(res, 200, { ok: true,
      application: one('SELECT * FROM reporter_applications WHERE id=?', app.id) }), true;
  }
  if (seg[0] === 'reporter' && seg[1] === 'submit' && method === 'POST') {
    if (needAuth()) return true;
    if (!isReporter() && !isStaff(me))
      return err(res, 403, 'শুধু অনুমোদিত প্রতিনিধি খবর পাঠাতে পারবেন'), true;
    if (S(body.headline, 300).length < 3) return err(res, 400, 'খবরের শিরোনাম দিন'), true;
    if (S(body.details, 10000).length < 10) return err(res, 400, 'খবরের বিস্তারিত লিখুন'), true;
    const r = run(`INSERT INTO news_submissions
      (reporter_id,headline,category,place,details,image_url) VALUES(?,?,?,?,?,?)`,
      me.id, S(body.headline, 300), S(body.category, 80), S(body.place, 150),
      S(body.details, 10000), S(body.image_url, 500));
    return send(res, 201, { submission: submissionRow(
      one('SELECT * FROM news_submissions WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'reporter' && seg[1] === 'submissions' && method === 'GET') {
    if (needAuth()) return true;
    const submissions = q('SELECT * FROM news_submissions WHERE reporter_id=? ORDER BY id DESC LIMIT 100', me.id)
      .map(submissionRow);
    return send(res, 200, { submissions }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'news-queue' && method === 'GET' && !seg[2]) {
    if (staffOnly()) return true;
    const status = param('status');
    let rows = q('SELECT * FROM news_submissions ORDER BY id DESC LIMIT 200');
    if (['pending', 'approved', 'rejected'].includes(status))
      rows = rows.filter((s) => s.status === status);
    return send(res, 200, { submissions: rows.map(submissionRow) }), true;
  }
  if (seg[0] === 'admin' && seg[1] === 'news-queue' && seg[2] && method === 'POST') {
    if (staffOnly()) return true;
    const sub = one('SELECT * FROM news_submissions WHERE id=?', Number(seg[2]));
    if (!sub) return err(res, 404, 'জমা দেওয়া খবর পাওয়া যায়নি'), true;
    if (!['approve', 'reject'].includes(body.action)) return err(res, 400, 'ভুল অ্যাকশন'), true;
    if (sub.status !== 'pending') return err(res, 409, 'এই খবর আগেই নিষ্পত্তি হয়েছে'), true;
    let post = null;
    if (body.action === 'approve') {
      const r = run(`INSERT INTO posts
        (author_id,type,body,headline,category,place,media_url,media_kind,audience,publish_state)
        VALUES(?,'news',?,?,?,?,?,?,'public','published')`,
        sub.reporter_id, sub.details, sub.headline, sub.category, sub.place,
        sub.image_url, sub.image_url ? 'image' : '');
      const postId = Number(r.lastInsertRowid);
      run(`UPDATE news_submissions SET status='approved', note=?, post_id=?,
        decided_at=datetime('now'), decided_by=? WHERE id=?`,
        S(body.note, 1000), postId, me.id, sub.id);
      post = decoratePost(one('SELECT * FROM posts WHERE id=?', postId), me.id);
      notify(sub.reporter_id, me.id, 'news_approved',
        `আপনার খবর প্রকাশিত হয়েছে: ${sub.headline}`, postId);
    } else {
      run(`UPDATE news_submissions SET status='rejected', note=?,
        decided_at=datetime('now'), decided_by=? WHERE id=?`,
        S(body.note, 1000), me.id, sub.id);
      notify(sub.reporter_id, me.id, 'news_rejected',
        `আপনার খবরটি প্রকাশ করা হয়নি: ${sub.headline}`, sub.id);
    }
    audit(me.id, 'news_queue_' + body.action, String(sub.id));
    return send(res, 200, { ok: true, post,
      submission: submissionRow(one('SELECT * FROM news_submissions WHERE id=?', sub.id)) }), true;
  }
  if (seg[0] === 'reporter' && seg[1] === 'press-card' && method === 'GET') {
    if (needAuth()) return true;
    const app = myApplication();
    if (!app || app.status !== 'approved')
      return err(res, 403, 'আপনি এখনো অনুমোদিত প্রতিনিধি নন'), true;
    const pub = publicUser(me);
    return send(res, 200, { name: me.name, area: app.area, role: 'প্রতিনিধি',
      since: app.decided_at || app.created_at, profile_url: pub.profile_url,
      avatar_url: pub.avatar_url, user_id: me.id,
      brand: 'জাগো সীমান্ত', tagline: 'সত্যের সন্ধানে, মানুষের পাশে।' }), true;
  }

  // ---------- 7. Q&A ----------
  const voteSum = (type, id) => one(
    'SELECT COALESCE(SUM(dir),0) s FROM qa_votes WHERE target_type=? AND target_id=?', type, id).s;
  const questionRow = (qq) => ({ id: qq.id, title: qq.title, body: qq.body,
    author_id: qq.author_id, author_name: userName(qq.author_id),
    answers_count: one('SELECT COUNT(*) c FROM qa_answers WHERE question_id=?', qq.id).c,
    votes: voteSum('question', qq.id),
    accepted: !!qq.accepted_answer_id, accepted_answer_id: qq.accepted_answer_id,
    created_at: qq.created_at });
  const answerRow = (a, acceptedId) => ({ id: a.id, question_id: a.question_id, body: a.body,
    author_id: a.author_id, author_name: userName(a.author_id),
    votes: voteSum('answer', a.id), accepted: a.id === acceptedId, created_at: a.created_at });
  if (seg[0] === 'qa' && method === 'GET' && !seg[1]) {
    const term = param('q').toLowerCase();
    let rows = q('SELECT * FROM qa_questions ORDER BY id DESC LIMIT 200');
    if (term) rows = rows.filter((x) => (x.title + ' ' + x.body).toLowerCase().includes(term));
    return send(res, 200, { questions: rows.map(questionRow) }), true;
  }
  if (seg[0] === 'qa' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (S(body.title, 300).length < 3) return err(res, 400, 'প্রশ্নের শিরোনাম দিন'), true;
    const r = run('INSERT INTO qa_questions(author_id,title,body) VALUES(?,?,?)',
      me.id, S(body.title, 300), S(body.body, 5000));
    return send(res, 201, { question: questionRow(
      one('SELECT * FROM qa_questions WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'qa' && seg[1] === 'answers' && seg[2] && seg[3] === 'vote' && method === 'POST') {
    if (needAuth()) return true;
    const a = one('SELECT * FROM qa_answers WHERE id=?', Number(seg[2]));
    if (!a) return err(res, 404, 'উত্তর পাওয়া যায়নি'), true;
    const dir = Number(body.dir) === -1 ? -1 : Number(body.dir) === 1 ? 1 : 0;
    if (!dir) return err(res, 400, 'ভোট 1 বা -1 দিন'), true;
    run(`INSERT INTO qa_votes(user_id,target_type,target_id,dir) VALUES(?,'answer',?,?)
      ON CONFLICT(user_id,target_type,target_id) DO UPDATE SET dir=excluded.dir`, me.id, a.id, dir);
    const qq = one('SELECT * FROM qa_questions WHERE id=?', a.question_id);
    return send(res, 200, { ok: true, votes: voteSum('answer', a.id),
      answer: answerRow(a, qq?.accepted_answer_id) }), true;
  }
  if (seg[0] === 'qa' && seg[1]) {
    if (method !== 'GET' && needAuth()) return true;
    const qq = one('SELECT * FROM qa_questions WHERE id=?', Number(seg[1]));
    if (!qq) return err(res, 404, 'প্রশ্ন পাওয়া যায়নি'), true;
    if (method === 'GET' && !seg[2]) {
      const answers = q('SELECT * FROM qa_answers WHERE question_id=? ORDER BY id', qq.id)
        .map((a) => answerRow(a, qq.accepted_answer_id))
        .sort((a, b) => (b.accepted - a.accepted) || (b.votes - a.votes) || (a.id - b.id));
      return send(res, 200, { question: questionRow(qq), answers }), true;
    }
    if (method === 'POST' && seg[2] === 'answers') {
      if (!S(body.body, 5000)) return err(res, 400, 'উত্তর লিখুন'), true;
      const r = run('INSERT INTO qa_answers(question_id,author_id,body) VALUES(?,?,?)',
        qq.id, me.id, S(body.body, 5000));
      notify(qq.author_id, me.id, 'qa_answer', `${me.name} আপনার প্রশ্নে উত্তর দিয়েছেন: ${qq.title}`, qq.id);
      return send(res, 201, { answer: answerRow(
        one('SELECT * FROM qa_answers WHERE id=?', Number(r.lastInsertRowid)),
        qq.accepted_answer_id) }), true;
    }
    if (method === 'POST' && seg[2] === 'vote') {
      const dir = Number(body.dir) === -1 ? -1 : Number(body.dir) === 1 ? 1 : 0;
      if (!dir) return err(res, 400, 'ভোট 1 বা -1 দিন'), true;
      run(`INSERT INTO qa_votes(user_id,target_type,target_id,dir) VALUES(?,'question',?,?)
        ON CONFLICT(user_id,target_type,target_id) DO UPDATE SET dir=excluded.dir`, me.id, qq.id, dir);
      return send(res, 200, { ok: true, votes: voteSum('question', qq.id),
        question: questionRow(qq) }), true;
    }
    if (method === 'POST' && seg[2] === 'accept') {
      if (qq.author_id !== me.id)
        return err(res, 403, 'শুধু প্রশ্নকর্তা উত্তর গ্রহণ করতে পারবেন'), true;
      const a = one('SELECT * FROM qa_answers WHERE id=? AND question_id=?',
        Number(body.answer_id), qq.id);
      if (!a) return err(res, 404, 'উত্তর পাওয়া যায়নি'), true;
      run('UPDATE qa_questions SET accepted_answer_id=? WHERE id=?', a.id, qq.id);
      notify(a.author_id, me.id, 'qa_accepted', 'আপনার উত্তরটি গৃহীত হয়েছে!', qq.id);
      return send(res, 200, { ok: true,
        question: questionRow(one('SELECT * FROM qa_questions WHERE id=?', qq.id)) }), true;
    }
    return err(res, 404, 'পাওয়া যায়নি'), true;
  }

  // ---------- 7b. forum ----------
  const threadRow = (t) => ({ id: t.id, category_id: t.category_id,
    category_name: one('SELECT name FROM forum_categories WHERE id=?', t.category_id)?.name || '',
    author_id: t.author_id, author_name: userName(t.author_id), title: t.title, body: t.body,
    replies_count: one('SELECT COUNT(*) c FROM forum_replies WHERE thread_id=?', t.id).c,
    created_at: t.created_at });
  if (seg[0] === 'forum' && method === 'GET' && !seg[1]) {
    seedForum();
    const categories = q('SELECT * FROM forum_categories ORDER BY sort, id').map((c) => ({
      id: c.id, name: c.name,
      threads_count: one('SELECT COUNT(*) c FROM forum_threads WHERE category_id=?', c.id).c }));
    const catId = Number(param('category_id')) || null;
    let rows = q('SELECT * FROM forum_threads ORDER BY id DESC LIMIT 200');
    if (catId) rows = rows.filter((t) => t.category_id === catId);
    return send(res, 200, { categories, threads: rows.map(threadRow) }), true;
  }
  if (seg[0] === 'forum' && seg[1] === 'threads' && method === 'POST' && !seg[2]) {
    if (needAuth()) return true;
    seedForum();
    const cat = one('SELECT * FROM forum_categories WHERE id=?', Number(body.category_id));
    if (!cat) return err(res, 400, 'সঠিক বিভাগ বেছে নিন'), true;
    if (S(body.title, 300).length < 3) return err(res, 400, 'শিরোনাম দিন'), true;
    const r = run('INSERT INTO forum_threads(category_id,author_id,title,body) VALUES(?,?,?,?)',
      cat.id, me.id, S(body.title, 300), S(body.body, 10000));
    return send(res, 201, { thread: threadRow(
      one('SELECT * FROM forum_threads WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'forum' && seg[1] === 'threads' && seg[2]) {
    if (method !== 'GET' && needAuth()) return true;
    const t = one('SELECT * FROM forum_threads WHERE id=?', Number(seg[2]));
    if (!t) return err(res, 404, 'আলোচনা পাওয়া যায়নি'), true;
    if (method === 'GET' && !seg[3]) {
      const replies = q('SELECT * FROM forum_replies WHERE thread_id=? ORDER BY id LIMIT 500', t.id)
        .map((r) => ({ id: r.id, thread_id: r.thread_id, author_id: r.author_id,
          author_name: userName(r.author_id), body: r.body, created_at: r.created_at }));
      return send(res, 200, { thread: threadRow(t), replies }), true;
    }
    if (method === 'POST' && seg[3] === 'replies') {
      if (!S(body.body, 5000)) return err(res, 400, 'উত্তর লিখুন'), true;
      const r = run('INSERT INTO forum_replies(thread_id,author_id,body) VALUES(?,?,?)',
        t.id, me.id, S(body.body, 5000));
      const row = one('SELECT * FROM forum_replies WHERE id=?', Number(r.lastInsertRowid));
      notify(t.author_id, me.id, 'forum_reply', `${me.name} আপনার আলোচনায় উত্তর দিয়েছেন: ${t.title}`, t.id);
      return send(res, 201, { reply: { id: row.id, thread_id: row.thread_id,
        author_id: row.author_id, author_name: me.name, body: row.body,
        created_at: row.created_at } }), true;
    }
    return err(res, 404, 'পাওয়া যায়নি'), true;
  }

  // ---------- 8. info: agri prices / schedules / exam links ----------
  if (seg[0] === 'agri-prices' && method === 'GET' && !seg[1]) {
    const market = param('market').toLowerCase(), item = param('item').toLowerCase();
    let rows = q('SELECT * FROM agri_prices ORDER BY date DESC, id DESC LIMIT 300');
    if (market) rows = rows.filter((r) => r.market.toLowerCase().includes(market));
    if (item) rows = rows.filter((r) => r.item.toLowerCase().includes(item));
    return send(res, 200, { prices: rows.map((r) => ({ id: r.id, item: r.item,
      market: r.market, price: r.price, unit: r.unit, date: r.date, source: r.source,
      submitted_by: r.submitted_by,
      submitted_by_name: r.submitted_by ? userName(r.submitted_by) : '',
      created_at: r.created_at })) }), true;
  }
  if (seg[0] === 'agri-prices' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (!S(body.item, 100)) return err(res, 400, 'পণ্যের নাম দিন'), true;
    if (!S(body.market, 120)) return err(res, 400, 'বাজারের নাম দিন'), true;
    const price = Number(String(body.price ?? '').replace(/[০-৯]/g,
      (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)));
    if (!Number.isFinite(price) || price <= 0) return err(res, 400, 'সঠিক দাম দিন'), true;
    const date = S(body.date, 10) || dhakaToday();
    if (!isDate(date)) return err(res, 400, 'তারিখ YYYY-MM-DD আকারে দিন'), true;
    const r = run(`INSERT INTO agri_prices(item,market,price,unit,date,source,submitted_by)
      VALUES(?,?,?,?,?,'ব্যবহারকারী জমা',?)`,
      S(body.item, 100), S(body.market, 120), price, S(body.unit, 40) || 'কেজি', date, me.id);
    const row = one('SELECT * FROM agri_prices WHERE id=?', Number(r.lastInsertRowid));
    return send(res, 201, { price: { ...row, submitted_by_name: me.name } }), true;
  }
  if (seg[0] === 'schedules' && method === 'GET' && !seg[1]) {
    const type = param('type');
    let rows = q('SELECT * FROM schedules ORDER BY type, route, time, id LIMIT 300');
    if (type === 'bus' || type === 'ferry') rows = rows.filter((r) => r.type === type);
    return send(res, 200, { schedules: rows }), true;
  }
  if (seg[0] === 'schedules' && method === 'POST' && !seg[1]) {
    if (staffOnly()) return true;
    if (!['bus', 'ferry'].includes(body.type)) return err(res, 400, 'ধরন bus বা ferry দিন'), true;
    if (!S(body.route, 200) && !(S(body.from_place, 100) && S(body.to_place, 100)))
      return err(res, 400, 'রুট বা কোথা থেকে–কোথায় দিন'), true;
    if (!S(body.time, 30)) return err(res, 400, 'ছাড়ার সময় দিন'), true;
    const r = run(`INSERT INTO schedules(type,route,from_place,to_place,time,days,note,created_by)
      VALUES(?,?,?,?,?,?,?,?)`, body.type, S(body.route, 200), S(body.from_place, 100),
      S(body.to_place, 100), S(body.time, 30), S(body.days, 100), S(body.note, 500), me.id);
    return send(res, 201, { schedule: one('SELECT * FROM schedules WHERE id=?',
      Number(r.lastInsertRowid)) }), true;
  }
  if (seg[0] === 'exam-links' && method === 'GET' && !seg[1]) {
    return send(res, 200, { links: EXAM_LINKS,
      note: 'অফিসিয়াল সরকারি ওয়েবসাইটের লিংক — ফলাফল ও নোটিশ সেখানেই যাচাই করুন।' }), true;
  }

  // ---------- 9. calendar + notes ----------
  const eventRow = (e) => ({ id: e.id, title: e.title, date: e.date, time: e.time,
    note: e.note, remind: !!e.remind, created_at: e.created_at });
  if (seg[0] === 'calendar' && seg[1] === 'reminders' && method === 'GET') {
    if (needAuth()) return true;
    const today = dhakaToday();
    const events = q('SELECT * FROM calendar_events WHERE user_id=? AND date=? AND remind=1 ORDER BY time, id',
      me.id, today);
    for (const e of events) {
      if (e.reminded_date === today) continue;
      run('UPDATE calendar_events SET reminded_date=? WHERE id=?', today, e.id);
      notify(me.id, null, 'calendar_reminder',
        `আজকের মনে করিয়ে দেওয়া: ${e.title}${e.time ? ' (' + e.time + ')' : ''}`, e.id);
    }
    return send(res, 200, { date: today, events: events.map(eventRow),
      reminders: events.map(eventRow) }), true;
  }
  if (seg[0] === 'calendar' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    let rows = q('SELECT * FROM calendar_events WHERE user_id=? ORDER BY date, time, id LIMIT 500', me.id);
    if (param('date')) rows = rows.filter((e) => e.date === param('date'));
    if (param('month')) rows = rows.filter((e) => e.date.startsWith(param('month')));
    return send(res, 200, { events: rows.map(eventRow) }), true;
  }
  if (seg[0] === 'calendar' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (!S(body.title, 200)) return err(res, 400, 'শিরোনাম দিন'), true;
    if (!isDate(S(body.date, 10))) return err(res, 400, 'তারিখ YYYY-MM-DD আকারে দিন'), true;
    const r = run('INSERT INTO calendar_events(user_id,title,date,time,note,remind) VALUES(?,?,?,?,?,?)',
      me.id, S(body.title, 200), S(body.date, 10), S(body.time, 10), S(body.note, 1000),
      body.remind ? 1 : 0);
    return send(res, 201, { event: eventRow(
      one('SELECT * FROM calendar_events WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'calendar' && seg[1] && (method === 'PUT' || method === 'DELETE')) {
    if (needAuth()) return true;
    const e = one('SELECT * FROM calendar_events WHERE id=? AND user_id=?', Number(seg[1]), me.id);
    if (!e) return err(res, 404, 'ইভেন্ট পাওয়া যায়নি'), true;
    if (method === 'DELETE') {
      run('DELETE FROM calendar_events WHERE id=?', e.id);
      return send(res, 200, { ok: true }), true;
    }
    const date = body.date !== undefined ? S(body.date, 10) : e.date;
    if (!isDate(date)) return err(res, 400, 'তারিখ YYYY-MM-DD আকারে দিন'), true;
    run('UPDATE calendar_events SET title=?, date=?, time=?, note=?, remind=? WHERE id=?',
      S(body.title, 200) || e.title, date,
      body.time !== undefined ? S(body.time, 10) : e.time,
      body.note !== undefined ? S(body.note, 1000) : e.note,
      body.remind !== undefined ? (body.remind ? 1 : 0) : e.remind, e.id);
    return send(res, 200, { event: eventRow(one('SELECT * FROM calendar_events WHERE id=?', e.id)) }), true;
  }
  const noteRow = (n) => ({ id: n.id, title: n.title, body: n.body, pinned: !!n.pinned,
    created_at: n.created_at, updated_at: n.updated_at });
  if (seg[0] === 'notes' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    const term = param('q').toLowerCase();
    let rows = q('SELECT * FROM notes WHERE user_id=? ORDER BY pinned DESC, updated_at DESC, id DESC LIMIT 500', me.id);
    if (term) rows = rows.filter((n) => (n.title + ' ' + n.body).toLowerCase().includes(term));
    return send(res, 200, { notes: rows.map(noteRow) }), true;
  }
  if (seg[0] === 'notes' && method === 'POST' && !seg[1]) {
    if (needAuth()) return true;
    if (!S(body.title, 200) && !S(body.body, 10000)) return err(res, 400, 'নোট লিখুন'), true;
    const r = run('INSERT INTO notes(user_id,title,body,pinned) VALUES(?,?,?,?)',
      me.id, S(body.title, 200), S(body.body, 10000), body.pinned ? 1 : 0);
    return send(res, 201, { note: noteRow(one('SELECT * FROM notes WHERE id=?', Number(r.lastInsertRowid))) }), true;
  }
  if (seg[0] === 'notes' && seg[1] && (method === 'PUT' || method === 'DELETE')) {
    if (needAuth()) return true;
    const n = one('SELECT * FROM notes WHERE id=? AND user_id=?', Number(seg[1]), me.id);
    if (!n) return err(res, 404, 'নোট পাওয়া যায়নি'), true;
    if (method === 'DELETE') {
      run('DELETE FROM notes WHERE id=?', n.id);
      return send(res, 200, { ok: true }), true;
    }
    run("UPDATE notes SET title=?, body=?, pinned=?, updated_at=datetime('now') WHERE id=?",
      body.title !== undefined ? S(body.title, 200) : n.title,
      body.body !== undefined ? S(body.body, 10000) : n.body,
      body.pinned !== undefined ? (body.pinned ? 1 : 0) : n.pinned, n.id);
    return send(res, 200, { note: noteRow(one('SELECT * FROM notes WHERE id=?', n.id)) }), true;
  }

  // ---------- 10. quiz (+ games score alias; canonical is /games/scores) ----------
  const setRow = (s) => ({ id: s.id, title: s.title, seeded: !!s.seeded,
    questions_count: one('SELECT COUNT(*) c FROM quiz_questions WHERE set_id=?', s.id).c,
    created_at: s.created_at });
  if (seg[0] === 'quiz' && method === 'GET' && !seg[1]) {
    if (needAuth()) return true;
    seedQuiz();
    const sets = q('SELECT * FROM quiz_sets ORDER BY id').map(setRow);
    const dayNumber = Math.floor(Date.parse(dhakaToday() + 'T00:00:00Z') / 864e5);
    const daily = sets.length
      ? { ...sets[dayNumber % sets.length], date: dhakaToday() } : null;
    const leaderboard = q(`SELECT a.user_id, u.name, MAX(a.score) score, a.total
      FROM quiz_attempts a JOIN users u ON u.id=a.user_id
      GROUP BY a.user_id ORDER BY score DESC, a.id ASC LIMIT 20`)
      .map((r) => ({ user_id: r.user_id, name: r.name, score: r.score, total: r.total }));
    return send(res, 200, { sets, daily, leaderboard }), true;
  }
  if (seg[0] === 'quiz' && seg[1] === 'sets' && method === 'POST' && !seg[2]) {
    if (staffOnly()) return true;
    seedQuiz();
    if (S(body.title, 200).length < 2) return err(res, 400, 'কুইজ সেটের নাম দিন'), true;
    const questions = Array.isArray(body.questions) ? body.questions.slice(0, 50) : [];
    if (!questions.length) return err(res, 400, 'কমপক্ষে একটি প্রশ্ন দিন'), true;
    for (const qq of questions) {
      if (!S(qq?.q, 500) || !Array.isArray(qq.options) || qq.options.length !== 4
        || qq.options.some((o) => !S(o, 200))
        || !Number.isInteger(Number(qq.answer)) || Number(qq.answer) < 0 || Number(qq.answer) > 3)
        return err(res, 400, 'প্রতিটি প্রশ্নে ৪টি অপশন ও সঠিক উত্তরের নম্বর (0–3) দিন'), true;
    }
    const r = run('INSERT INTO quiz_sets(title,created_by) VALUES(?,?)', S(body.title, 200), me.id);
    const setId = Number(r.lastInsertRowid);
    questions.forEach((qq, i) => run(
      'INSERT INTO quiz_questions(set_id,idx,q,options,answer) VALUES(?,?,?,?,?)',
      setId, i, S(qq.q, 500), JSON.stringify(qq.options.map((o) => S(o, 200))), Number(qq.answer)));
    return send(res, 201, { set: setRow(one('SELECT * FROM quiz_sets WHERE id=?', setId)) }), true;
  }
  if (seg[0] === 'quiz' && seg[1] === 'sets' && seg[2] && method === 'GET' && !seg[3]) {
    if (needAuth()) return true;
    seedQuiz();
    const set = one('SELECT * FROM quiz_sets WHERE id=?', Number(seg[2]));
    if (!set) return err(res, 404, 'কুইজ সেট পাওয়া যায়নি'), true;
    const questions = q('SELECT * FROM quiz_questions WHERE set_id=? ORDER BY idx', set.id)
      .map((qq) => ({ id: qq.id, idx: qq.idx, q: qq.q,
        options: (() => { try { return JSON.parse(qq.options); } catch { return []; } })() }));
    return send(res, 200, { set: setRow(set), questions }), true;
  }
  if (seg[0] === 'quiz' && seg[1] === 'sets' && seg[2] && seg[3] === 'submit' && method === 'POST') {
    if (needAuth()) return true;
    seedQuiz();
    const set = one('SELECT * FROM quiz_sets WHERE id=?', Number(seg[2]));
    if (!set) return err(res, 404, 'কুইজ সেট পাওয়া যায়নি'), true;
    const questions = q('SELECT * FROM quiz_questions WHERE set_id=? ORDER BY idx', set.id);
    const answers = Array.isArray(body.answers) ? body.answers : [];
    let score = 0;
    const results = questions.map((qq, i) => {
      const given = Number(answers[i]);
      const correct = given === qq.answer;
      if (correct) score++;
      return { idx: qq.idx, given: Number.isInteger(given) ? given : null,
        correct, answer: qq.answer };
    });
    run('INSERT INTO quiz_attempts(user_id,set_id,score,total) VALUES(?,?,?,?)',
      me.id, set.id, score, questions.length);
    return send(res, 200, { score, total: questions.length, results }), true;
  }
  if (seg[0] === 'games' && seg[1] === 'score' && method === 'POST') {
    if (needAuth()) return true;
    const score = Math.max(0, Math.min(100000, Math.floor(Number(body.score) || 0)));
    run('INSERT INTO game_scores(user_id,game,score) VALUES(?,?,?)',
      me.id, S(body.game, 40) || 'snake', score);
    return send(res, 201, { ok: true, score }), true;
  }
  if (seg[0] === 'games' && seg[1] === 'score' && method === 'GET') {
    return send(res, 200, { scores: q(`SELECT g.*, u.name user_name FROM game_scores g
      JOIN users u ON u.id=g.user_id ORDER BY g.score DESC LIMIT 20`) }), true;
  }

  // ---------- 11. QR matrix (public, rate-limited) ----------
  if (seg[0] === 'qr' && method === 'GET' && !seg[1]) {
    if (rateLimited(ip, 'qr', 60, 60_000))
      return err(res, 429, 'অনেক বেশি অনুরোধ — একটু পরে চেষ্টা করুন'), true;
    const text = url.searchParams.get('text') || '';
    if (!text.trim()) return err(res, 400, 'QR-এর জন্য লেখা/লিংক দিন (?text=...)'), true;
    if (Buffer.byteLength(text, 'utf8') > QR_MAX_BYTES)
      return err(res, 400, `লেখা অনেক বড় — সর্বোচ্চ ${QR_MAX_BYTES} বাইট`), true;
    try {
      const { matrix, size, version, mask, ec_level, mode } = qrMatrix(text);
      return send(res, 200, { matrix, size, version, mask, ec_level, mode }), true;
    } catch {
      return err(res, 400, 'QR তৈরি করা যায়নি — লেখা ছোট করুন'), true;
    }
  }

  return false;
}
