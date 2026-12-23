// JAGO SIMANTA — Phase 8 backend: sports (staff-entered matches, predictions,
// favourite team, official external live-score links only), mosques directory,
// emergency directory (seeded ONLY with well-known national helplines — local
// numbers are user-submitted, never invented), property listings, biodata
// (18+ verified from profile dob; phone hidden unless owner opted in or an
// interest was accepted), approximate tides + staff boat info, travel places/
// reviews/itineraries, NGO/union/helpline directory, points & badges computed
// live from real activity (no money value), contests with voting, music
// tracks/playlists (own/permitted uploads only), documents with sharing,
// saved creations and CVs. Honest data only: seeds are labelled, sources are
// labelled, nothing is fabricated.
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toEnDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const dhakaToday = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

const SPORTS_LINKS = [
  { label: 'ICC — আন্তর্জাতিক ক্রিকেট (অফিসিয়াল বাইরের লিংক)', url: 'https://www.icc-cricket.com/' },
  { label: 'ESPNcricinfo — লাইভ ক্রিকেট স্কোর (বাইরের লিংক)', url: 'https://www.espncricinfo.com/' },
  { label: 'বাংলাদেশ ক্রিকেট বোর্ড (অফিসিয়াল বাইরের লিংক)', url: 'https://www.tigercricket.com.bd/' },
  { label: 'FIFA — আন্তর্জাতিক ফুটবল (অফিসিয়াল বাইরের লিংক)', url: 'https://www.fifa.com/' },
];
// Well-known national helplines only. Local numbers must come from users.
const EMERGENCY_SEED = [
  ['জরুরি', 'জাতীয় জরুরি সেবা', '999', 'পুলিশ, ফায়ার সার্ভিস ও অ্যাম্বুলেন্স — ফ্রি কল'],
  ['ফায়ার', 'ফায়ার সার্ভিস', '102', 'আগুন ও উদ্ধার'],
  ['সরকারি তথ্য', 'সরকারি তথ্য ও সেবা', '333', 'সরকারি সেবার তথ্য'],
  ['নারী ও শিশু', 'নারী ও শিশু নির্যাতন প্রতিরোধ', '109', 'নারী ও শিশুর প্রতি সহিংসতা প্রতিরোধে সহায়তা'],
  ['শিশু সহায়তা', 'শিশু সহায়তা হেল্পলাইন', '1098', 'শিশুদের সহায়তা'],
  ['দুদক', 'দুর্নীতি দমন কমিশন (দুদক)', '106', 'দুর্নীতির অভিযোগ'],
  ['স্বাস্থ্য', 'স্বাস্থ্য বাতায়ন', '16263', 'স্বাস্থ্য পরামর্শ ও তথ্য'],
  ['আইনি সহায়তা', 'জাতীয় আইনি সহায়তা', '16430', 'বিনামূল্যে আইনি সহায়তা'],
];
const ORG_SEED = [
  ['সরকারি তথ্য ও সেবা', 'সরকারি সেবার তথ্য', '333'],
  ['নারী ও শিশু নির্যাতন প্রতিরোধ', 'নারী ও শিশুর প্রতি সহিংসতা প্রতিরোধে সহায়তা', '109'],
  ['জাতীয় আইনি সহায়তা', 'বিনামূল্যে আইনি সহায়তা', '16430'],
  ['স্বাস্থ্য বাতায়ন', 'স্বাস্থ্য পরামর্শ ও তথ্য', '16263'],
];
const TRAVEL_SEED = [
  ['কক্সবাজার সমুদ্রসৈকত', 'কক্সবাজার', 'সমুদ্রসৈকত',
    'বিশ্বের দীর্ঘতম প্রাকৃতিক বালুকাময় সমুদ্রসৈকতগুলোর একটি। সূর্যাস্ত, ঢেউ আর বালুকাবেলার জন্য বিখ্যাত।'],
  ['টেকনাফ', 'টেকনাফ', 'শহর',
    'বাংলাদেশের দক্ষিণের উপজেলা শহর; নাফ নদীর তীরে, সেন্টমার্টিন যাওয়ার নৌঘাটের জন্য পরিচিত।'],
  ['সেন্টমার্টিন', 'টেকনাফ', 'দ্বীপ',
    'বাংলাদেশের একমাত্র প্রবাল দ্বীপ, বঙ্গোপসাগরে অবস্থিত। নীল পানি ও প্রবালের জন্য পরিচিত; টেকনাফ থেকে নৌকা/জাহাজে যেতে হয়।'],
  ['উখিয়া', 'উখিয়া', 'উপজেলা',
    'কক্সবাজার জেলার উপজেলা — পাহাড়, সবুজ প্রকৃতি ও সীমান্ত এলাকার জনপদ।'],
  ['হিমছড়ি', 'কক্সবাজার', 'পাহাড় ও ঝরনা',
    'কক্সবাজার থেকে দক্ষিণে পাহাড় ও ঝরনার জন্য পরিচিত পর্যটন এলাকা; পাহাড়ের ওপর থেকে সমুদ্র দেখা যায়।'],
  ['ইনানী', 'উখিয়া', 'সমুদ্রসৈকত',
    'পাথুরে সমুদ্রসৈকতের জন্য পরিচিত — ভাটার সময় পাথরগুলো স্পষ্ট দেখা যায়।'],
];

export async function handlePhase8(ctx) {
  const { res, url, method, seg, body, me, ip, send, err, needAuth,
    q, one, run, notify, audit, isStaff, rateLimited, S } = ctx;
  const ROOTS = ['sports', 'mosques', 'emergency-directory', 'property-listings',
    'biodata', 'tides', 'boat-info', 'travel', 'org-directory', 'points',
    'contests', 'music', 'documents', 'creations', 'cvs'];
  if (!ROOTS.includes(seg[0])) return false;

  const param = (k) => (url.searchParams.get(k) || '').trim();
  const term = (k) => param(k).replace(/[%_]/g, '');
  const like = (v) => '%' + v + '%';
  const ok = (data, status = 200) => { send(res, status, data); return true; };
  const fail = (status, msg) => { err(res, status, msg); return true; };
  const staffOnly = () => {
    if (needAuth()) return true;
    if (!isStaff(me)) { err(res, 403, 'শুধু অ্যাডমিন/মডারেটর এই কাজ করতে পারবেন'); return true; }
    return false;
  };
  const idAt = (i) => (/^\d+$/.test(seg[i] || '') ? Number(seg[i]) : null);
  // Number from user input; Bengali digits and commas accepted, '' -> null.
  const num = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(toEnDigits(v).replace(/,/g, ''));
    return Number.isFinite(n) ? n : NaN;
  };
  const ageFromDob = (dob) => {
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
    const [y, m, d] = dob.split('-').map(Number);
    const t = new Date(Date.now() + 6 * 3600_000); // Dhaka date
    let a = t.getUTCFullYear() - y;
    if (t.getUTCMonth() + 1 < m || (t.getUTCMonth() + 1 === m && t.getUTCDate() < d)) a--;
    return a;
  };

  // Lazy seeds (only when the table is empty; labelled seeded=1).
  const seedEmergency = () => {
    if (one('SELECT COUNT(*) c FROM emergency_contacts').c > 0) return;
    for (const [cat, name, phone, note] of EMERGENCY_SEED)
      run(`INSERT INTO emergency_contacts(submitted_by,cat,name,area,phone,note,source,seeded)
        VALUES(NULL,?,?,'সারাদেশ',?,?,'জাতীয় হেল্পলাইন',1)`,
        cat, name, phone, note);
  };
  const seedOrgs = () => {
    if (one('SELECT COUNT(*) c FROM org_directory').c > 0) return;
    for (const [name, services, contact] of ORG_SEED)
      run(`INSERT INTO org_directory(submitted_by,kind,name,area,services,contact,address,source,seeded)
        VALUES(NULL,'helpline',?,'সারাদেশ',?,?,'','জাতীয় হেল্পলাইন',1)`, name, services, contact);
  };
  const seedTravel = () => {
    if (one('SELECT COUNT(*) c FROM travel_places').c > 0) return;
    for (const [name, area, cat, description] of TRAVEL_SEED)
      run(`INSERT INTO travel_places(submitted_by,name,area,cat,description,image_url,seeded)
        VALUES(NULL,?,?,?,?, '',1)`, name, area, cat, description);
  };

  // ================= ১. খেলাধুলা (sports) =================
  const matchOut = (m) => {
    const predictions = { home: 0, draw: 0, away: 0 };
    for (const r of q('SELECT choice, COUNT(*) c FROM sports_predictions WHERE match_id=? GROUP BY choice', m.id))
      predictions[r.choice] = r.c;
    return { id: m.id, sport: m.sport, home: m.home, away: m.away, venue: m.venue,
      starts_at: m.starts_at, status: m.status, home_score: m.home_score,
      away_score: m.away_score, note: m.note, created_at: m.created_at,
      my_prediction: me
        ? (one('SELECT choice FROM sports_predictions WHERE match_id=? AND user_id=?', m.id, me.id)?.choice || null)
        : null,
      predictions };
  };
  if (seg[0] === 'sports' && !seg[1] && method === 'GET') {
    const matches = q(`SELECT * FROM sports_matches
      ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END,
        starts_at ASC, id DESC LIMIT 100`).map(matchOut);
    return ok({ matches,
      favorite_team: me
        ? (one('SELECT team FROM sports_favorites WHERE user_id=?', me.id)?.team || '') : '',
      links: SPORTS_LINKS,
      note: 'লাইভ স্কোরের জন্য অফিসিয়াল বাইরের লিংক দেওয়া আছে — এখানে কোনো বানানো স্কোর দেখানো হয় না' });
  }
  if (seg[0] === 'sports' && seg[1] === 'matches' && !seg[2] && method === 'POST') {
    if (staffOnly()) return true;
    const sport = S(body.sport, 20), home = S(body.home, 120), away = S(body.away, 120);
    if (!['cricket', 'football'].includes(sport)) return fail(400, 'খেলা বেছে নিন: cricket বা football');
    if (!home || !away) return fail(400, 'দুই দলের নাম দিন');
    const r = run(`INSERT INTO sports_matches(created_by,sport,home,away,venue,starts_at,note)
      VALUES(?,?,?,?,?,?,?)`, me.id, sport, home, away,
      S(body.venue, 200), S(body.starts_at, 40), S(body.note, 500));
    audit(me.id, 'sports_match_create', String(Number(r.lastInsertRowid)));
    return ok({ match: matchOut(one('SELECT * FROM sports_matches WHERE id=?', Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'sports' && seg[1] === 'matches' && seg[3] === 'result' && method === 'POST') {
    if (staffOnly()) return true;
    const m = idAt(2) && one('SELECT * FROM sports_matches WHERE id=?', idAt(2));
    if (!m) return fail(404, 'ম্যাচ পাওয়া যায়নি');
    const hs = num(body.home_score), as = num(body.away_score);
    if (Number.isNaN(hs) || Number.isNaN(as))
      return fail(400, 'স্কোর সংখ্যায় দিন (বিস্তারিত স্কোর নোটে লিখুন)');
    const status = ['scheduled', 'live', 'finished'].includes(body.status) ? body.status : m.status;
    run(`UPDATE sports_matches SET home_score=?, away_score=?, status=?,
        note=CASE WHEN ?<>'' THEN ? ELSE note END, updated_at=datetime('now') WHERE id=?`,
      hs === null ? m.home_score : Math.trunc(hs),
      as === null ? m.away_score : Math.trunc(as),
      status, S(body.note, 500), S(body.note, 500), m.id);
    return ok({ match: matchOut(one('SELECT * FROM sports_matches WHERE id=?', m.id)) });
  }
  if (seg[0] === 'sports' && seg[1] === 'favorite' && method === 'POST') {
    if (needAuth()) return true;
    const team = S(body.team, 120);
    run(`INSERT INTO sports_favorites(user_id,team) VALUES(?,?)
      ON CONFLICT(user_id) DO UPDATE SET team=excluded.team, updated_at=datetime('now')`,
      me.id, team);
    return ok({ favorite_team: team });
  }
  if (seg[0] === 'sports' && seg[1] === 'matches' && seg[3] === 'predict' && method === 'POST') {
    if (needAuth()) return true;
    const m = idAt(2) && one('SELECT * FROM sports_matches WHERE id=?', idAt(2));
    if (!m) return fail(404, 'ম্যাচ পাওয়া যায়নি');
    if (!['home', 'draw', 'away'].includes(body.choice))
      return fail(400, 'পছন্দ বেছে নিন: home, draw বা away');
    run(`INSERT INTO sports_predictions(match_id,user_id,choice) VALUES(?,?,?)
      ON CONFLICT(match_id,user_id) DO UPDATE SET choice=excluded.choice`,
      m.id, me.id, body.choice);
    return ok({ ok: true, my_prediction: body.choice,
      predictions: matchOut(m).predictions });
  }

  // ================= ২. মসজিদ (mosques) =================
  const MOSQUE_FIELDS = ['name', 'area', 'address', 'imam', 'phone',
    'fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'];
  const mosqueRow = (id) => one(`SELECT m.*, u.name submitted_by_name
    FROM mosques m JOIN users u ON u.id=m.submitted_by WHERE m.id=?`, id);
  if (seg[0] === 'mosques' && !seg[1] && method === 'GET') {
    const qq = term('q'), area = term('area');
    const mosques = q(`SELECT m.*, u.name submitted_by_name
      FROM mosques m JOIN users u ON u.id=m.submitted_by
      WHERE (?='' OR m.name LIKE ? OR m.imam LIKE ? OR m.address LIKE ?)
        AND (?='' OR m.area LIKE ?)
      ORDER BY m.id DESC LIMIT 200`,
      qq, like(qq), like(qq), like(qq), area, like(area));
    return ok({ mosques });
  }
  if (seg[0] === 'mosques' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 200)) return fail(400, 'মসজিদের নাম দিন');
    const r = run(`INSERT INTO mosques(submitted_by,${MOSQUE_FIELDS.join(',')},source)
      VALUES(?,${MOSQUE_FIELDS.map(() => '?').join(',')},'ব্যবহারকারী জমা')`,
      me.id, ...MOSQUE_FIELDS.map((f) => S(body[f], f === 'address' ? 500 : 120)));
    return ok({ mosque: mosqueRow(Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'mosques' && seg[1] && !seg[2] && method === 'PATCH') {
    if (needAuth()) return true;
    const m = idAt(1) && one('SELECT * FROM mosques WHERE id=?', idAt(1));
    if (!m) return fail(404, 'মসজিদ পাওয়া যায়নি');
    if (m.submitted_by !== me.id && !isStaff(me))
      return fail(403, 'শুধু যিনি জমা দিয়েছেন বা অ্যাডমিন/মডারেটর বদলাতে পারবেন');
    for (const f of MOSQUE_FIELDS)
      if (body[f] !== undefined)
        run(`UPDATE mosques SET ${f}=?, updated_at=datetime('now') WHERE id=?`,
          S(body[f], f === 'address' ? 500 : 120), m.id);
    return ok({ mosque: mosqueRow(m.id) });
  }

  // ================= ৩. জরুরি নম্বর (emergency directory) =================
  if (seg[0] === 'emergency-directory' && !seg[1] && method === 'GET') {
    seedEmergency();
    const qq = term('q'), area = term('area'), cat = term('cat');
    const contacts = q(`SELECT id,cat,name,area,phone,note,source,seeded,created_at
      FROM emergency_contacts
      WHERE (?='' OR name LIKE ? OR phone LIKE ? OR note LIKE ?)
        AND (?='' OR area LIKE ?)
        AND (?='' OR cat LIKE ? OR name LIKE ?)
      ORDER BY seeded DESC, id ASC LIMIT 300`,
      qq, like(qq), like(qq), like(qq), area, like(area), cat, like(cat), like(cat));
    return ok({ contacts,
      note: 'জাতীয় হেল্পলাইনগুলো সরকারি জাতীয় নম্বর; স্থানীয় নম্বর ব্যবহারকারীদের জমা দেওয়া — ব্যবহারের আগে যাচাই করুন' });
  }
  if (seg[0] === 'emergency-directory' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    seedEmergency(); // seed national helplines before first user row
    const name = S(body.name, 200), phone = S(body.phone, 40);
    if (!name || !phone) return fail(400, 'নাম ও ফোন নম্বর দিন');
    const r = run(`INSERT INTO emergency_contacts(submitted_by,cat,name,area,phone,note,source,seeded)
      VALUES(?,?,?,?,?,?,'ব্যবহারকারী জমা',0)`,
      me.id, S(body.cat, 80), name, S(body.area, 120), phone, S(body.note, 500));
    return ok({ contact: one(`SELECT id,cat,name,area,phone,note,source,seeded,created_at
      FROM emergency_contacts WHERE id=?`, Number(r.lastInsertRowid)) }, 201);
  }

  // ================= ৪. সম্পত্তি (property listings) =================
  const listingRow = (id) => one(`SELECT p.*, u.name owner_name
    FROM property_listings p JOIN users u ON u.id=p.owner_id WHERE p.id=?`, id);
  if (seg[0] === 'property-listings' && !seg[1] && method === 'GET') {
    const cat = param('cat'), qq = term('q'), area = term('area');
    const listings = q(`SELECT p.*, u.name owner_name
      FROM property_listings p JOIN users u ON u.id=p.owner_id
      WHERE (?='' OR p.cat=?) AND (?='' OR p.title LIKE ? OR p.details LIKE ?)
        AND (?='' OR p.area LIKE ? OR p.address LIKE ?)
      ORDER BY p.id DESC LIMIT 200`,
      cat, cat, qq, like(qq), like(qq), area, like(area), like(area));
    return ok({ listings });
  }
  if (seg[0] === 'property-listings' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!['rent', 'land', 'vehicle'].includes(body.cat))
      return fail(400, 'ধরন বেছে নিন: rent (ভাড়া), land (জমি) বা vehicle (গাড়ি)');
    if (!S(body.title, 200)) return fail(400, 'শিরোনাম দিন');
    const price = num(body.price);
    if (Number.isNaN(price) || (price !== null && price < 0))
      return fail(400, 'দাম সংখ্যায় দিন');
    const r = run(`INSERT INTO property_listings(owner_id,cat,title,price,area,address,contact,details,image_url)
      VALUES(?,?,?,?,?,?,?,?,?)`, me.id, body.cat, S(body.title, 200), price || 0,
      S(body.area, 120), S(body.address, 500), S(body.contact, 120),
      S(body.details, 5000), S(body.image_url, 500000));
    return ok({ listing: listingRow(Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'property-listings' && seg[1] && !seg[2] && method === 'DELETE') {
    if (needAuth()) return true;
    const p = idAt(1) && one('SELECT * FROM property_listings WHERE id=?', idAt(1));
    if (!p) return fail(404, 'বিজ্ঞাপন পাওয়া যায়নি');
    if (p.owner_id !== me.id && !isStaff(me)) return fail(403, 'অনুমতি নেই');
    run('DELETE FROM property_listings WHERE id=?', p.id);
    return ok({ ok: true });
  }

  // ================= ৫. বায়োডাটা (biodata, 18+ ও ফোনের গোপনীয়তা) =================
  const BIODATA_FIELDS = ['gender', 'marital_status', 'education', 'profession',
    'area', 'height', 'religion', 'about', 'phone', 'photo_url', 'partner_expectation'];
  const biodataJoin = `SELECT b.*, u.name AS name, p.dob AS dob, p.avatar_url AS avatar_url
    FROM biodata b JOIN users u ON u.id=b.user_id
    LEFT JOIN profiles p ON p.user_id=b.user_id`;
  const biodataOut = (row, viewerId) => {
    const accepted = viewerId && row.user_id !== viewerId && !!one(
      `SELECT 1 x FROM biodata_interests WHERE status='accepted'
        AND ((from_user_id=? AND to_user_id=?) OR (from_user_id=? AND to_user_id=?))`,
      viewerId, row.user_id, row.user_id, viewerId);
    const phoneVisible = !!row.show_phone || row.user_id === viewerId || accepted;
    const photo = row.photo_url || row.avatar_url || '';
    return { id: row.id, user_id: row.user_id, name: row.name,
      age: ageFromDob(row.dob), gender: row.gender,
      marital_status: row.marital_status, education: row.education,
      profession: row.profession, area: row.area, height: row.height,
      religion: row.religion, about: row.about,
      phone: phoneVisible ? row.phone : '', phone_hidden: !phoneVisible,
      show_phone: !!row.show_phone, photo_url: photo, photo,
      partner_expectation: row.partner_expectation,
      is_mine: row.user_id === viewerId,
      my_interest_status: viewerId && row.user_id !== viewerId
        ? (one('SELECT status FROM biodata_interests WHERE from_user_id=? AND to_biodata_id=?',
            viewerId, row.id)?.status || null) : null,
      created_at: row.created_at, updated_at: row.updated_at };
  };
  if (seg[0] === 'biodata' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const dob = one('SELECT dob FROM profiles WHERE user_id=?', me.id)?.dob || '';
    if (!dob) return fail(400, 'আগে প্রোফাইলে জন্মতারিখ দিন (১৮+ যাচাই)');
    const age = ageFromDob(dob);
    if (age === null) return fail(400, 'আগে প্রোফাইলে জন্মতারিখ দিন (১৮+ যাচাই)');
    if (age < 18) return fail(403, 'বায়োডাটা দেওয়ার জন্য বয়স কমপক্ষে ১৮ হতে হবে');
    const vals = BIODATA_FIELDS.map((f) =>
      S(body[f], f === 'about' || f === 'partner_expectation' ? 5000
        : f === 'photo_url' ? 500000 : 200));
    const showPhone = body.show_phone ? 1 : 0;
    run(`INSERT INTO biodata(user_id,${BIODATA_FIELDS.join(',')},show_phone)
      VALUES(?,${BIODATA_FIELDS.map(() => '?').join(',')},?)
      ON CONFLICT(user_id) DO UPDATE SET
        ${BIODATA_FIELDS.map((f) => `${f}=excluded.${f}`).join(',')},
        show_phone=excluded.show_phone, updated_at=datetime('now')`,
      me.id, ...vals, showPhone);
    const row = one(biodataJoin + ' WHERE b.user_id=?', me.id);
    return ok({ biodata: biodataOut(row, me.id) }, 201);
  }
  if (seg[0] === 'biodata' && seg[1] === 'mine' && method === 'GET') {
    if (needAuth()) return true;
    const row = one(biodataJoin + ' WHERE b.user_id=?', me.id);
    const interests_received = q(`SELECT i.id, i.from_user_id, u.name from_name,
        i.to_biodata_id biodata_id, i.status, i.created_at
      FROM biodata_interests i JOIN users u ON u.id=i.from_user_id
      WHERE i.to_user_id=? ORDER BY i.id DESC`, me.id);
    const interests_sent = q(`SELECT i.id, i.to_user_id, u.name to_name,
        i.to_biodata_id biodata_id, i.status, i.created_at
      FROM biodata_interests i JOIN users u ON u.id=i.to_user_id
      WHERE i.from_user_id=? ORDER BY i.id DESC`, me.id);
    return ok({ biodata: row ? biodataOut(row, me.id) : null,
      interests_received, interests_sent });
  }
  if (seg[0] === 'biodata' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const gender = param('gender'), area = term('area'), qq = term('q');
    const rows = q(biodataJoin + `
      WHERE (?='' OR b.gender=?) AND (?='' OR b.area LIKE ?)
        AND (?='' OR u.name LIKE ? OR b.area LIKE ? OR b.profession LIKE ?
             OR b.education LIKE ? OR b.about LIKE ?)
      ORDER BY b.updated_at DESC, b.id DESC LIMIT 200`,
      gender, gender, area, like(area),
      qq, like(qq), like(qq), like(qq), like(qq), like(qq));
    return ok({ items: rows.map((r) => biodataOut(r, me.id)) });
  }
  if (seg[0] === 'biodata' && seg[1] === 'interests' && seg[3] === 'respond' && method === 'POST') {
    if (needAuth()) return true;
    const interest = idAt(2) && one('SELECT * FROM biodata_interests WHERE id=?', idAt(2));
    if (!interest) return fail(404, 'আগ্রহ পাওয়া যায়নি');
    if (interest.to_user_id !== me.id)
      return fail(403, 'শুধু যাঁর বায়োডাটায় আগ্রহ এসেছে তিনিই উত্তর দিতে পারবেন');
    const accept = body.accept === true || body.action === 'accept';
    const status = accept ? 'accepted' : 'rejected';
    run("UPDATE biodata_interests SET status=?, updated_at=datetime('now') WHERE id=?",
      status, interest.id);
    notify(interest.from_user_id, me.id, 'biodata_interest',
      accept ? `${me.name} আপনার বায়োডাটার আগ্রহ গ্রহণ করেছেন — এখন ফোন নম্বর দেখতে পারবেন`
             : `${me.name} আপনার বায়োডাটার আগ্রহ গ্রহণ করেননি`, interest.id);
    return ok({ interest: one('SELECT * FROM biodata_interests WHERE id=?', interest.id) });
  }
  if (seg[0] === 'biodata' && seg[2] === 'interest' && method === 'POST') {
    if (needAuth()) return true;
    const target = idAt(1) && one('SELECT * FROM biodata WHERE id=?', idAt(1));
    if (!target) return fail(404, 'বায়োডাটা পাওয়া যায়নি');
    if (target.user_id === me.id) return fail(400, 'নিজের বায়োডাটায় আগ্রহ পাঠানো যায় না');
    const existing = one(
      'SELECT * FROM biodata_interests WHERE from_user_id=? AND to_biodata_id=?',
      me.id, target.id);
    if (existing && existing.status !== 'rejected')
      return ok({ interest: existing, note: 'আগ্রহ আগেই পাঠানো হয়েছে' });
    if (existing)
      run("UPDATE biodata_interests SET status='pending', updated_at=datetime('now') WHERE id=?",
        existing.id);
    else
      run('INSERT INTO biodata_interests(from_user_id,to_biodata_id,to_user_id) VALUES(?,?,?)',
        me.id, target.id, target.user_id);
    notify(target.user_id, me.id, 'biodata_interest',
      `${me.name} আপনার বায়োডাটায় আগ্রহ দেখিয়েছেন`, target.id);
    const interest = one(
      'SELECT * FROM biodata_interests WHERE from_user_id=? AND to_biodata_id=?',
      me.id, target.id);
    return ok({ interest }, existing ? 200 : 201);
  }

  // ================= ৬. জোয়ার-ভাটা ও নৌকা (tides / boats) =================
  // Approximation method: semidiurnal M2 cycle (period 12.4206012h, high to
  // low = half period) anchored to a reference high tide at Cox's Bazar
  // (2024-01-01 03:00 Asia/Dhaka); Teknaf shifted 25 minutes earlier. This is
  // a rough estimate only — labelled approx:true, official link provided.
  if (seg[0] === 'tides' && method === 'GET') {
    const place = param('place') || 'cox';
    const PLACES = { cox: { name: 'কক্সবাজার', offsetMin: 0 },
                     teknaf: { name: 'টেকনাফ', offsetMin: -25 } };
    if (!PLACES[place]) return fail(400, 'জায়গা বেছে নিন: cox (কক্সবাজার) বা teknaf (টেকনাফ)');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(param('date')) ? param('date') : dhakaToday();
    const halfMs = (12.4206012 / 2) * 3600_000;
    const baseHighUtc = Date.UTC(2023, 11, 31, 21, 0) + PLACES[place].offsetMin * 60_000;
    const [y, m, d] = date.split('-').map(Number);
    const dayStartUtc = Date.UTC(y, m - 1, d) - 6 * 3600_000; // Dhaka midnight
    const events = [];
    const n0 = Math.floor((dayStartUtc - baseHighUtc) / halfMs) - 1;
    for (let n = n0; n < n0 + 8; n++) {
      const t = baseHighUtc + n * halfMs;
      if (t < dayStartUtc || t >= dayStartUtc + 24 * 3600_000) continue;
      const dhaka = new Date(t + 6 * 3600_000);
      const hh = String(dhaka.getUTCHours()).padStart(2, '0');
      const mm = String(dhaka.getUTCMinutes()).padStart(2, '0');
      events.push({ type: ((n % 2) + 2) % 2 === 0 ? 'জোয়ার' : 'ভাটা', time: `${hh}:${mm}` });
    }
    return ok({ place, place_name: PLACES[place].name, date, events,
      approx: true,
      note: 'আনুমানিক হিসাব — যাত্রার আগে অফিসিয়াল তথ্য যাচাই করুন',
      method: 'অর্ধ-দৈনিক (M2, ১২.৪২ ঘণ্টা) চক্রের সরল আনুমানিক হিসাব',
      official_link: 'https://biwta.gov.bd/' });
  }
  if (seg[0] === 'boat-info' && !seg[1] && method === 'GET') {
    const items = q(`SELECT id,route,details,time,note,updated_at,created_at
      FROM boat_info ORDER BY id DESC LIMIT 100`);
    return ok({ items,
      note: 'নৌকা/জাহাজের সময় বদলাতে পারে — যাত্রার আগে ঘাটে যাচাই করুন' });
  }
  if (seg[0] === 'boat-info' && !seg[1] && method === 'POST') {
    if (staffOnly()) return true;
    if (!S(body.route, 300)) return fail(400, 'রুট লিখুন (কোথা থেকে কোথায়)');
    const r = run('INSERT INTO boat_info(created_by,route,details,time,note) VALUES(?,?,?,?,?)',
      me.id, S(body.route, 300), S(body.details, 5000), S(body.time, 200), S(body.note, 1000));
    return ok({ item: one(`SELECT id,route,details,time,note,updated_at,created_at
      FROM boat_info WHERE id=?`, Number(r.lastInsertRowid)) }, 201);
  }

  // ================= ৭. ভ্রমণ (travel) =================
  const placeOut = (p) => {
    const agg = one(`SELECT AVG(rating) avg, COUNT(*) c FROM travel_reviews WHERE place_id=?`, p.id);
    return { id: p.id, name: p.name, area: p.area, cat: p.cat,
      description: p.description, image_url: p.image_url, seeded: p.seeded,
      avg_rating: agg.c ? Math.round(agg.avg * 10) / 10 : 0,
      review_count: agg.c, created_at: p.created_at };
  };
  if (seg[0] === 'travel' && !seg[1] && method === 'GET') {
    seedTravel();
    const qq = term('q'), area = term('area');
    const places = q(`SELECT * FROM travel_places
      WHERE (?='' OR name LIKE ? OR description LIKE ? OR cat LIKE ?)
        AND (?='' OR area LIKE ?)
      ORDER BY seeded DESC, id ASC LIMIT 200`,
      qq, like(qq), like(qq), like(qq), area, like(area)).map(placeOut);
    return ok({ places });
  }
  if (seg[0] === 'travel' && seg[1] === 'places' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    seedTravel();
    if (!S(body.name, 200)) return fail(400, 'জায়গার নাম দিন');
    const r = run(`INSERT INTO travel_places(submitted_by,name,area,cat,description,image_url,seeded)
      VALUES(?,?,?,?,?,?,0)`, me.id, S(body.name, 200), S(body.area, 120),
      S(body.cat, 80), S(body.description, 5000), S(body.image_url, 500000));
    return ok({ place: placeOut(one('SELECT * FROM travel_places WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'travel' && seg[1] === 'places' && seg[3] === 'reviews' && method === 'POST') {
    if (needAuth()) return true;
    const p = idAt(2) && one('SELECT * FROM travel_places WHERE id=?', idAt(2));
    if (!p) return fail(404, 'জায়গা পাওয়া যায়নি');
    const rating = Math.trunc(num(body.rating) ?? NaN);
    if (!(rating >= 1 && rating <= 5)) return fail(400, 'রেটিং ১ থেকে ৫-এর মধ্যে দিন');
    run(`INSERT INTO travel_reviews(place_id,user_id,rating,body) VALUES(?,?,?,?)
      ON CONFLICT(place_id,user_id) DO UPDATE SET rating=excluded.rating,
        body=excluded.body, updated_at=datetime('now')`,
      p.id, me.id, rating, S(body.body, 2000));
    return ok({ ok: true, place: placeOut(p) });
  }
  if (seg[0] === 'travel' && seg[1] === 'places' && seg[2] && !seg[3] && method === 'GET') {
    seedTravel();
    const p = idAt(2) && one('SELECT * FROM travel_places WHERE id=?', idAt(2));
    if (!p) return fail(404, 'জায়গা পাওয়া যায়নি');
    const reviews = q(`SELECT r.id,r.rating,r.body,r.created_at,r.user_id,u.name author_name
      FROM travel_reviews r JOIN users u ON u.id=r.user_id
      WHERE r.place_id=? ORDER BY r.id DESC LIMIT 100`, p.id);
    return ok({ place: placeOut(p), reviews });
  }
  const itineraryOut = (row) => {
    let plan = row.plan;
    try { const parsed = JSON.parse(row.plan); if (parsed && typeof parsed === 'object') plan = parsed; } catch {}
    return { ...row, plan };
  };
  if (seg[0] === 'travel' && seg[1] === 'itineraries' && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 200)) return fail(400, 'ভ্রমণ পরিকল্পনার শিরোনাম দিন');
    const days = Math.trunc(num(body.days) ?? 1);
    if (!(days >= 1 && days <= 365)) return fail(400, 'দিনের সংখ্যা ঠিক করে দিন');
    const plan = typeof body.plan === 'string' ? S(body.plan, 20000)
      : JSON.stringify(body.plan ?? '').slice(0, 20000);
    const r = run('INSERT INTO travel_itineraries(user_id,title,days,plan) VALUES(?,?,?,?)',
      me.id, S(body.title, 200), days, plan);
    return ok({ itinerary: itineraryOut(one('SELECT * FROM travel_itineraries WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'travel' && seg[1] === 'itineraries' && method === 'GET') {
    if (needAuth()) return true;
    const itineraries = q('SELECT * FROM travel_itineraries WHERE user_id=? ORDER BY id DESC LIMIT 100',
      me.id).map(itineraryOut);
    return ok({ itineraries });
  }

  // ================= ৮. সংস্থা তালিকা (org directory) =================
  if (seg[0] === 'org-directory' && !seg[1] && method === 'GET') {
    seedOrgs();
    const kind = param('kind'), qq = term('q'), area = term('area');
    const orgs = q(`SELECT id,kind,name,area,services,contact,address,source,seeded,created_at
      FROM org_directory
      WHERE (?='' OR kind=?) AND (?='' OR name LIKE ? OR services LIKE ?)
        AND (?='' OR area LIKE ? OR address LIKE ?)
      ORDER BY seeded DESC, id ASC LIMIT 300`,
      kind, kind, qq, like(qq), like(qq), area, like(area), like(area));
    return ok({ orgs });
  }
  if (seg[0] === 'org-directory' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    seedOrgs();
    if (!['ngo', 'union'].includes(body.kind))
      return fail(400, 'ধরন বেছে নিন: ngo (এনজিও) বা union (ইউনিয়ন পরিষদ)');
    if (!S(body.name, 200)) return fail(400, 'সংস্থার নাম দিন');
    const r = run(`INSERT INTO org_directory(submitted_by,kind,name,area,services,contact,address,source,seeded)
      VALUES(?,?,?,?,?,?,?,'ব্যবহারকারী জমা',0)`, me.id, body.kind, S(body.name, 200),
      S(body.area, 120), S(body.services, 2000), S(body.contact, 200), S(body.address, 500));
    return ok({ org: one(`SELECT id,kind,name,area,services,contact,address,source,seeded,created_at
      FROM org_directory WHERE id=?`, Number(r.lastInsertRowid)) }, 201);
  }

  // ================= ৯. পয়েন্ট ও ব্যাজ (points/badges, live হিসাব) =================
  const LEVELS = [
    [0, 'নতুন সদস্য'], [50, 'সক্রিয় সদস্য'], [150, 'পরিচিত মুখ'],
    [300, 'তারকা সদস্য'], [600, 'সুপার তারকা'], [1000, 'কিংবদন্তি'],
  ];
  const levelFor = (points) => {
    let level = 1, level_name = LEVELS[0][1];
    LEVELS.forEach(([min, name], i) => {
      if (points >= min) { level = i + 1; level_name = name; }
    });
    return { level, level_name };
  };
  const POINTS_SQL = `
    (SELECT COUNT(*) FROM posts WHERE author_id=u.id AND status='active' AND publish_state='published') AS posts,
    (SELECT COUNT(*) FROM comments WHERE author_id=u.id AND status='active') AS comments,
    (SELECT COUNT(*) FROM reactions r JOIN posts p ON p.id=r.post_id WHERE p.author_id=u.id) AS reactions_received,
    (SELECT COUNT(DISTINCT date(created_at)) FROM login_activity WHERE user_id=u.id AND success=1) AS login_days,
    (SELECT COUNT(*) FROM contest_votes v JOIN contest_entries e ON e.id=v.entry_id WHERE e.owner_id=u.id) AS contest_votes_received`;
  const pointsOf = (b) => b.posts * 10 + b.comments * 3 + b.reactions_received * 2
    + b.login_days * 5 + b.contest_votes_received * 2;
  if (seg[0] === 'points' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const b = one(`SELECT ${POINTS_SQL} FROM users u WHERE u.id=?`, me.id);
    const breakdown = { posts: b.posts, comments: b.comments,
      reactions_received: b.reactions_received, login_days: b.login_days,
      contest_votes_received: b.contest_votes_received };
    const points = pointsOf(breakdown);
    const badge = (key, label, icon, progress, target) => ({
      key, label, icon, earned: progress >= target,
      progress: Math.min(progress, target), target });
    const badges = [
      badge('first_post', 'প্রথম পোস্ট', '✍️', breakdown.posts, 1),
      badge('poster_10', '১০টি পোস্ট', '📰', breakdown.posts, 10),
      badge('commenter_10', '১০টি মন্তব্য', '💬', breakdown.comments, 10),
      badge('loved_10', '১০টি রিঅ্যাকশন পেয়েছেন', '❤️', breakdown.reactions_received, 10),
      badge('regular_7', '৭ দিন লগইন', '📅', breakdown.login_days, 7),
      badge('contest_5', 'প্রতিযোগিতায় ৫ ভোট', '🏆', breakdown.contest_votes_received, 5),
      badge('points_500', '৫০০ পয়েন্ট', '⭐', points, 500),
    ];
    return ok({ points, ...levelFor(points), badges, breakdown,
      note: 'পয়েন্টের কোনো টাকার মূল্য নেই' });
  }
  if (seg[0] === 'points' && seg[1] === 'leaderboard' && method === 'GET') {
    const rows = q(`SELECT u.id user_id, u.name, COALESCE(p.avatar_url,'') avatar_url,
        ${POINTS_SQL}
      FROM users u LEFT JOIN profiles p ON p.user_id=u.id
      WHERE u.status='active'`);
    const leaders = rows
      .map((r) => { const points = pointsOf(r);
        return { user_id: r.user_id, name: r.name, avatar_url: r.avatar_url,
          points, level: levelFor(points).level }; })
      .sort((a, b) => b.points - a.points || a.user_id - b.user_id)
      .slice(0, 20);
    return ok({ leaders, note: 'পয়েন্টের কোনো টাকার মূল্য নেই' });
  }

  // ================= ১০. প্রতিযোগিতা (contests) =================
  const deadlinePassed = (deadline) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(deadline || '')) return dhakaToday() > deadline;
    const t = Date.parse(deadline || '');
    return !Number.isNaN(t) && Date.now() > t;
  };
  const contestOut = (c) => ({ id: c.id, title: c.title, kind: c.kind,
    description: c.description, deadline: c.deadline,
    status: deadlinePassed(c.deadline) ? 'closed' : c.status,
    entry_count: one('SELECT COUNT(*) c FROM contest_entries WHERE contest_id=?', c.id).c,
    created_by: c.created_by,
    created_by_name: one('SELECT name FROM users WHERE id=?', c.created_by)?.name || '',
    created_at: c.created_at });
  const contestEntries = (contestId) => q(
    `SELECT e.*, u.name owner_name,
       (SELECT COUNT(*) FROM contest_votes v WHERE v.entry_id=e.id) votes
     FROM contest_entries e JOIN users u ON u.id=e.owner_id
     WHERE e.contest_id=? ORDER BY votes DESC, e.id ASC`, contestId)
    .map((e) => ({ id: e.id, contest_id: e.contest_id, title: e.title,
      image_url: e.image_url, video_url: e.video_url, owner_id: e.owner_id,
      owner_name: e.owner_name, votes: e.votes,
      my_vote: me ? !!one('SELECT 1 x FROM contest_votes WHERE contest_id=? AND user_id=? AND entry_id=?',
        contestId, me.id, e.id) : false,
      created_at: e.created_at }));
  if (seg[0] === 'contests' && !seg[1] && method === 'GET') {
    const contests = q('SELECT * FROM contests ORDER BY id DESC LIMIT 100').map(contestOut);
    return ok({ contests });
  }
  if (seg[0] === 'contests' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 200)) return fail(400, 'প্রতিযোগিতার শিরোনাম দিন');
    if (!['photo', 'talent'].includes(body.kind))
      return fail(400, 'ধরন বেছে নিন: photo (ছবি) বা talent (প্রতিভা)');
    const deadline = S(body.deadline, 40);
    if (!deadline || Number.isNaN(Date.parse(deadline)))
      return fail(400, 'শেষ তারিখ দিন (যেমন 2026-12-31)');
    const r = run('INSERT INTO contests(created_by,title,kind,description,deadline) VALUES(?,?,?,?,?)',
      me.id, S(body.title, 200), body.kind, S(body.description, 5000), deadline);
    return ok({ contest: contestOut(one('SELECT * FROM contests WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'contests' && seg[1] === 'entries' && seg[3] === 'vote' && method === 'POST') {
    if (needAuth()) return true;
    const entry = idAt(2) && one('SELECT * FROM contest_entries WHERE id=?', idAt(2));
    if (!entry) return fail(404, 'এন্ট্রি পাওয়া যায়নি');
    const mine = one('SELECT * FROM contest_votes WHERE contest_id=? AND user_id=?',
      entry.contest_id, me.id);
    let myVote = true;
    if (mine && mine.entry_id === entry.id) { // একই এন্ট্রিতে আবার ভোট = ভোট তুলে নেওয়া
      run('DELETE FROM contest_votes WHERE contest_id=? AND user_id=?',
        entry.contest_id, me.id);
      myVote = false;
    } else if (mine) { // ভোট অন্য এন্ট্রিতে সরানো (এক প্রতিযোগিতায় একজন এক ভোট)
      run('UPDATE contest_votes SET entry_id=? WHERE contest_id=? AND user_id=?',
        entry.id, entry.contest_id, me.id);
    } else {
      run('INSERT INTO contest_votes(contest_id,entry_id,user_id) VALUES(?,?,?)',
        entry.contest_id, entry.id, me.id);
    }
    const votes = one('SELECT COUNT(*) c FROM contest_votes WHERE entry_id=?', entry.id).c;
    return ok({ votes, my_vote: myVote, entry_id: entry.id });
  }
  if (seg[0] === 'contests' && seg[1] && !seg[2] && method === 'GET') {
    const c = idAt(1) && one('SELECT * FROM contests WHERE id=?', idAt(1));
    if (!c) return fail(404, 'প্রতিযোগিতা পাওয়া যায়নি');
    const entries = contestEntries(c.id);
    const winner = deadlinePassed(c.deadline) && entries.length ? entries[0] : null;
    return ok({ contest: contestOut(c), entries, winner });
  }
  if (seg[0] === 'contests' && seg[2] === 'entries' && method === 'POST') {
    if (needAuth()) return true;
    const c = idAt(1) && one('SELECT * FROM contests WHERE id=?', idAt(1));
    if (!c) return fail(404, 'প্রতিযোগিতা পাওয়া যায়নি');
    if (deadlinePassed(c.deadline))
      return fail(400, 'সময় শেষ — এই প্রতিযোগিতায় আর এন্ট্রি দেওয়া যাবে না');
    const title = S(body.title, 200);
    const imageUrl = S(body.image_url, 500000), videoUrl = S(body.video_url, 500000);
    if (!title && !imageUrl && !videoUrl)
      return fail(400, 'শিরোনাম, ছবি বা ভিডিও — কিছু একটা দিন');
    const r = run('INSERT INTO contest_entries(contest_id,owner_id,title,image_url,video_url) VALUES(?,?,?,?,?)',
      c.id, me.id, title, imageUrl, videoUrl);
    const entry = contestEntries(c.id).find((e) => e.id === Number(r.lastInsertRowid));
    return ok({ entry }, 201);
  }

  // ================= ১১. গান (music) =================
  const trackRow = (id) => one(`SELECT t.*, u.name owner_name
    FROM music_tracks t JOIN users u ON u.id=t.owner_id WHERE t.id=?`, id);
  const playlistOut = (p) => ({ id: p.id, name: p.name, owner_id: p.owner_id,
    track_ids: q('SELECT track_id FROM music_playlist_tracks WHERE playlist_id=? ORDER BY added_at, track_id',
      p.id).map((r) => r.track_id),
    created_at: p.created_at });
  if (seg[0] === 'music' && seg[1] === 'tracks' && !seg[2] && method === 'GET') {
    const qq = term('q');
    const tracks = q(`SELECT t.*, u.name owner_name
      FROM music_tracks t JOIN users u ON u.id=t.owner_id
      WHERE (?='' OR t.title LIKE ? OR t.artist LIKE ?)
      ORDER BY t.id DESC LIMIT 200`, qq, like(qq), like(qq));
    return ok({ tracks });
  }
  if (seg[0] === 'music' && seg[1] === 'tracks' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 200)) return fail(400, 'গানের নাম দিন');
    if (!S(body.audio_url, 500000)) return fail(400, 'অডিও আপলোড করুন বা লিংক দিন');
    const r = run('INSERT INTO music_tracks(owner_id,title,artist,audio_url) VALUES(?,?,?,?)',
      me.id, S(body.title, 200), S(body.artist, 200), S(body.audio_url, 500000));
    return ok({ track: trackRow(Number(r.lastInsertRowid)),
      note: 'শুধু নিজের বা অনুমতি পাওয়া গান আপলোড করুন — কপিরাইট লঙ্ঘন হলে গান মুছে ফেলা হবে' }, 201);
  }
  if (seg[0] === 'music' && seg[1] === 'tracks' && seg[3] === 'play' && method === 'POST') {
    if (rateLimited(ip, 'music-play', 120, 60_000))
      return fail(429, 'অনেক বেশি অনুরোধ — একটু পরে চেষ্টা করুন');
    const t = idAt(2) && one('SELECT * FROM music_tracks WHERE id=?', idAt(2));
    if (!t) return fail(404, 'গান পাওয়া যায়নি');
    run('UPDATE music_tracks SET plays=plays+1 WHERE id=?', t.id);
    return ok({ plays: one('SELECT plays FROM music_tracks WHERE id=?', t.id).plays });
  }
  if (seg[0] === 'music' && seg[1] === 'playlists' && !seg[2] && method === 'GET') {
    if (needAuth()) return true;
    const playlists = q('SELECT * FROM music_playlists WHERE owner_id=? ORDER BY id DESC',
      me.id).map(playlistOut);
    return ok({ playlists });
  }
  if (seg[0] === 'music' && seg[1] === 'playlists' && !seg[2] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.name, 200)) return fail(400, 'প্লেলিস্টের নাম দিন');
    const r = run('INSERT INTO music_playlists(owner_id,name) VALUES(?,?)',
      me.id, S(body.name, 200));
    return ok({ playlist: playlistOut(one('SELECT * FROM music_playlists WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'music' && seg[1] === 'playlists' && seg[3] === 'tracks' && method === 'POST') {
    if (needAuth()) return true;
    const p = idAt(2) && one('SELECT * FROM music_playlists WHERE id=?', idAt(2));
    if (!p) return fail(404, 'প্লেলিস্ট পাওয়া যায়নি');
    if (p.owner_id !== me.id) return fail(403, 'শুধু নিজের প্লেলিস্টে গান যোগ করা যাবে');
    const trackId = Number(body.track_id);
    if (!Number.isInteger(trackId) || !one('SELECT id FROM music_tracks WHERE id=?', trackId))
      return fail(404, 'গান পাওয়া যায়নি');
    run('INSERT OR IGNORE INTO music_playlist_tracks(playlist_id,track_id) VALUES(?,?)',
      p.id, trackId);
    return ok({ ok: true, playlist: playlistOut(p) });
  }
  if (seg[0] === 'music' && seg[1] === 'playlists' && seg[2] && !seg[3] && method === 'DELETE') {
    if (needAuth()) return true;
    const p = idAt(2) && one('SELECT * FROM music_playlists WHERE id=?', idAt(2));
    if (!p) return fail(404, 'প্লেলিস্ট পাওয়া যায়নি');
    if (p.owner_id !== me.id) return fail(403, 'শুধু নিজের প্লেলিস্ট মোছা যাবে');
    run('DELETE FROM music_playlists WHERE id=?', p.id);
    return ok({ ok: true });
  }

  // ================= ১২. নথি (documents) =================
  if (seg[0] === 'documents' && seg[1] === 'shared' && method === 'GET') {
    if (needAuth()) return true;
    const documents = q(`SELECT d.*, s.from_user_id, u.name from_name, s.created_at shared_at
      FROM document_shares s
      JOIN documents d ON d.id=s.document_id
      JOIN users u ON u.id=s.from_user_id
      WHERE s.to_user_id=? ORDER BY s.id DESC LIMIT 100`, me.id);
    return ok({ documents });
  }
  if (seg[0] === 'documents' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const documents = q('SELECT * FROM documents WHERE owner_id=? ORDER BY updated_at DESC, id DESC LIMIT 100',
      me.id);
    return ok({ documents });
  }
  if (seg[0] === 'documents' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!S(body.title, 300)) return fail(400, 'নথির শিরোনাম দিন');
    const r = run('INSERT INTO documents(owner_id,title,body) VALUES(?,?,?)',
      me.id, S(body.title, 300), S(body.body, 100000));
    return ok({ document: one('SELECT * FROM documents WHERE id=?',
      Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'documents' && seg[2] === 'share' && method === 'POST') {
    if (needAuth()) return true;
    const doc = idAt(1) && one('SELECT * FROM documents WHERE id=?', idAt(1));
    if (!doc) return fail(404, 'নথি পাওয়া যায়নি');
    if (doc.owner_id !== me.id) return fail(403, 'শুধু নিজের নথি শেয়ার করা যাবে');
    const username = S(body.username, 60).replace(/^@/, '');
    let target = null;
    if (username)
      target = one(`SELECT u.id, u.name FROM profiles p JOIN users u ON u.id=p.user_id
        WHERE p.username=?`, username);
    else if (body.user_id)
      target = one('SELECT id, name FROM users WHERE id=?', Number(body.user_id));
    if (!target) return fail(404, 'এই ইউজারনেমের ব্যবহারকারী পাওয়া যায়নি');
    if (target.id === me.id) return fail(400, 'নিজের কাছেই শেয়ার করা যায় না');
    run('INSERT OR IGNORE INTO document_shares(document_id,from_user_id,to_user_id) VALUES(?,?,?)',
      doc.id, me.id, target.id);
    notify(target.id, me.id, 'document_share',
      `${me.name} আপনার সঙ্গে একটি নথি শেয়ার করেছেন: ${doc.title}`, doc.id);
    return ok({ ok: true, shared_with: { id: target.id, name: target.name } });
  }
  if (seg[0] === 'documents' && seg[1] && !seg[2] && method === 'PATCH') {
    if (needAuth()) return true;
    const doc = idAt(1) && one('SELECT * FROM documents WHERE id=?', idAt(1));
    if (!doc) return fail(404, 'নথি পাওয়া যায়নি');
    if (doc.owner_id !== me.id) return fail(403, 'শুধু নিজের নথি বদলানো যাবে');
    if (body.title !== undefined && !S(body.title, 300))
      return fail(400, 'নথির শিরোনাম দিন');
    run(`UPDATE documents SET
        title=CASE WHEN ? THEN ? ELSE title END,
        body=CASE WHEN ? THEN ? ELSE body END,
        updated_at=datetime('now') WHERE id=?`,
      body.title !== undefined ? 1 : 0, S(body.title, 300),
      body.body !== undefined ? 1 : 0, S(body.body, 100000), doc.id);
    return ok({ document: one('SELECT * FROM documents WHERE id=?', doc.id) });
  }
  if (seg[0] === 'documents' && seg[1] && !seg[2] && method === 'DELETE') {
    if (needAuth()) return true;
    const doc = idAt(1) && one('SELECT * FROM documents WHERE id=?', idAt(1));
    if (!doc) return fail(404, 'নথি পাওয়া যায়নি');
    if (doc.owner_id !== me.id) return fail(403, 'শুধু নিজের নথি মোছা যাবে');
    run('DELETE FROM documents WHERE id=?', doc.id);
    return ok({ ok: true });
  }

  // ================= ১৩. সৃষ্টি ও সিভি (creations / CVs) =================
  if (seg[0] === 'creations' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    if (!['poster', 'drawing', 'idcard', 'passport'].includes(body.kind))
      return fail(400, 'ধরন বেছে নিন: poster, drawing, idcard বা passport');
    const r = run('INSERT INTO saved_creations(user_id,kind,title,image_url) VALUES(?,?,?,?)',
      me.id, body.kind, S(body.title, 200), S(body.image_url, 1000000));
    return ok({ creation: one('SELECT * FROM saved_creations WHERE id=?',
      Number(r.lastInsertRowid)) }, 201);
  }
  if (seg[0] === 'creations' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const creations = q('SELECT * FROM saved_creations WHERE user_id=? ORDER BY id DESC LIMIT 100',
      me.id);
    return ok({ creations });
  }
  const cvOut = (row) => {
    let data = {};
    try { data = JSON.parse(row.data || '{}'); } catch {}
    return { id: row.id, user_id: row.user_id, title: row.title, data,
      created_at: row.created_at, updated_at: row.updated_at };
  };
  if (seg[0] === 'cvs' && !seg[1] && method === 'POST') {
    if (needAuth()) return true;
    const data = (body.data && typeof body.data === 'object' && !Array.isArray(body.data))
      ? body.data : null;
    if (!data) return fail(400, 'সিভির তথ্য (data) দিন');
    const dataJson = JSON.stringify(data).slice(0, 100000);
    if (body.id) {
      const existing = one('SELECT * FROM user_cvs WHERE id=?', Number(body.id));
      if (!existing || existing.user_id !== me.id)
        return fail(404, 'সিভি পাওয়া যায়নি');
      run(`UPDATE user_cvs SET title=?, data=?, updated_at=datetime('now') WHERE id=?`,
        S(body.title, 200) || existing.title, dataJson, existing.id);
      return ok({ cv: cvOut(one('SELECT * FROM user_cvs WHERE id=?', existing.id)) });
    }
    const r = run('INSERT INTO user_cvs(user_id,title,data) VALUES(?,?,?)',
      me.id, S(body.title, 200), dataJson);
    return ok({ cv: cvOut(one('SELECT * FROM user_cvs WHERE id=?',
      Number(r.lastInsertRowid))) }, 201);
  }
  if (seg[0] === 'cvs' && !seg[1] && method === 'GET') {
    if (needAuth()) return true;
    const cvs = q('SELECT * FROM user_cvs WHERE user_id=? ORDER BY updated_at DESC, id DESC LIMIT 50',
      me.id).map(cvOut);
    return ok({ cvs });
  }
  if (seg[0] === 'cvs' && seg[1] && !seg[2] && method === 'DELETE') {
    if (needAuth()) return true;
    const cv = idAt(1) && one('SELECT * FROM user_cvs WHERE id=?', idAt(1));
    if (!cv) return fail(404, 'সিভি পাওয়া যায়নি');
    if (cv.user_id !== me.id) return fail(403, 'শুধু নিজের সিভি মোছা যাবে');
    run('DELETE FROM user_cvs WHERE id=?', cv.id);
    return ok({ ok: true });
  }

  return false;
}
