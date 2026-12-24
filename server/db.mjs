// Jago Simanta — database layer (node:sqlite; PostgreSQL mirror in db/schema.postgres.sql)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function openDb(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

function migrate(db) {
  const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
  const add = (t, c, def) => { if (!cols(t).includes(c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
  // Phase 3 columns (idempotent; existing DBs keep working)
  add('users', 'totp_secret', "TEXT DEFAULT ''");
  add('users', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0');
  add('users', 'deactivated_at', "TEXT DEFAULT ''");
  add('users', 'verified', 'INTEGER NOT NULL DEFAULT 0');
  add('users', 'admin_role', "TEXT DEFAULT ''");
  add('users', 'strikes', 'INTEGER NOT NULL DEFAULT 0');
  add('users', 'last_active_at', "TEXT DEFAULT ''");
  for (const c of ['education', 'workplace', 'city', 'hometown', 'thought']) add('profiles', c, "TEXT DEFAULT ''");
  add('profiles', 'featured_post_id', 'INTEGER');
  add('profiles', 'notif_prefs', "TEXT DEFAULT '{}'");
  add('profiles', 'ad_personalized', 'INTEGER NOT NULL DEFAULT 1');
  add('profiles', 'privacy_checkup_done', 'INTEGER NOT NULL DEFAULT 0');
  add('profiles', 'language_set', 'INTEGER NOT NULL DEFAULT 0');
  add('sessions', 'user_agent', "TEXT DEFAULT ''");
  add('sessions', 'ip', "TEXT DEFAULT ''");
  for (const c of ['feeling', 'checkin', 'bg_color', 'captions', 'scheduled_at']) add('posts', c, "TEXT DEFAULT ''");
  add('posts', 'publish_state', "TEXT NOT NULL DEFAULT 'published'");
  add('posts', 'pinned', 'INTEGER NOT NULL DEFAULT 0');
  add('posts', 'spam_flag', 'INTEGER NOT NULL DEFAULT 0');
  add('posts', 'edited_at', "TEXT DEFAULT ''");
  add('comments', 'parent_id', 'INTEGER');
  add('stories', 'audience', "TEXT NOT NULL DEFAULT 'public'");
  add('conversations', 'title', "TEXT DEFAULT ''");
  add('conversations', 'is_group', 'INTEGER NOT NULL DEFAULT 0');
  add('conversations', 'disappearing_seconds', 'INTEGER NOT NULL DEFAULT 0');
  add('conversation_members', 'archived', 'INTEGER NOT NULL DEFAULT 0');
  add('conversation_members', 'muted', 'INTEGER NOT NULL DEFAULT 0');
  add('messages', 'media_url', "TEXT DEFAULT ''");
  add('messages', 'reply_to_id', 'INTEGER');
  add('messages', 'edited', 'INTEGER NOT NULL DEFAULT 0');
  add('messages', 'unsent', 'INTEGER NOT NULL DEFAULT 0');
  add('messages', 'expires_at', "TEXT DEFAULT ''");
  add('groups_tbl', 'privacy_level', "TEXT NOT NULL DEFAULT 'public'");
  add('groups_tbl', 'rules', "TEXT DEFAULT ''");
  add('groups_tbl', 'announcement', "TEXT DEFAULT ''");
  add('groups_tbl', 'approval_required', 'INTEGER NOT NULL DEFAULT 0');
  add('groups_tbl', 'cover_url', "TEXT DEFAULT ''");
  add('pages', 'username', "TEXT DEFAULT ''");
  add('pages', 'cover_url', "TEXT DEFAULT ''");
  // Professional mode + creator dashboard (idempotent). page_followers
  // created_at stays NULL for pre-existing follows so net-follower
  // insights never invent a join date.
  add('profiles', 'pro_mode', 'INTEGER NOT NULL DEFAULT 0');
  add('profiles', 'pro_mode_since', "TEXT DEFAULT ''");
  add('page_followers', 'created_at', 'TEXT');
  // Facebook-notes alignment: custom/exclude audience, event cover/privacy
  add('posts', 'audience_include', "TEXT DEFAULT '[]'");
  add('posts', 'audience_exclude', "TEXT DEFAULT '[]'");
  add('events', 'cover_url', "TEXT DEFAULT ''");
  add('events', 'privacy', "TEXT NOT NULL DEFAULT 'public'");
  add('events', 'ends_at', "TEXT DEFAULT ''");
  add('support_tickets', 'assignee_id', 'INTEGER');
  add('support_tickets', 'category', "TEXT DEFAULT 'general'");
  add('reports', 'appeal_status', "TEXT DEFAULT ''");
  add('reports', 'appeal_text', "TEXT DEFAULT ''");
  add('ads', 'impressions', 'INTEGER NOT NULL DEFAULT 0');
  add('ads', 'clicks', 'INTEGER NOT NULL DEFAULT 0');
  add('ads', 'approved', 'INTEGER NOT NULL DEFAULT 0');
  add('campaigns', 'targeting', "TEXT DEFAULT ''");
  // Phase 4 columns (idempotent; existing DBs keep working)
  add('users', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
  add('users', 'active_sub_profile_id', 'INTEGER');
  add('profiles', 'dob', "TEXT DEFAULT ''");
  add('profiles', 'gender', "TEXT DEFAULT ''");
  add('profiles', 'email_notif_prefs', "TEXT DEFAULT '{}'");
  add('sessions', 'active_sub_profile_id', 'INTEGER');
  for (const c of ['bg_color', 'sticker', 'question', 'music_label', 'poll_options']) add('stories', c, "TEXT DEFAULT ''");
  for (const c of ['quality_urls', 'caption_vtt_url', 'cover_url', 'link_url', 'link_title', 'link_description', 'link_image', 'media_urls'])
    add('posts', c, c === 'media_urls' ? "TEXT DEFAULT '[]'" : c === 'quality_urls' ? "TEXT DEFAULT '{}'" : "TEXT DEFAULT ''");
  add('posts', 'trim_start', 'REAL');
  add('posts', 'trim_end', 'REAL');
  add('posts', 'remix_of_id', 'INTEGER');
  add('comments', 'media_url', "TEXT DEFAULT ''");
  add('messages', 'kind', "TEXT NOT NULL DEFAULT 'text'");
  add('messages', 'file_name', "TEXT DEFAULT ''");
  add('messages', 'file_size', 'INTEGER NOT NULL DEFAULT 0');
  add('conversations', 'request_status', "TEXT NOT NULL DEFAULT 'accepted'");
  add('conversations', 'requester_id', 'INTEGER');
  add('products', 'video_url', "TEXT DEFAULT ''");
  add('products', 'quantity', 'INTEGER NOT NULL DEFAULT 1');
  add('products', 'shop_name', "TEXT DEFAULT ''");
  add('orders', 'fulfillment_status', "TEXT NOT NULL DEFAULT 'pending'");
  for (const c of ['placement', 'target_gender', 'target_location', 'target_interests']) add('ads', c, "TEXT DEFAULT ''");
  add('ads', 'carousel_urls', "TEXT DEFAULT '[]'");
  add('ads', 'target_age_min', 'INTEGER');
  add('ads', 'target_age_max', 'INTEGER');
  add('campaigns', 'daily_budget', 'REAL NOT NULL DEFAULT 0');
  add('creator_accounts', 'tax_info', "TEXT DEFAULT ''");
  add('creator_accounts', 'kyc_status', "TEXT NOT NULL DEFAULT 'not_submitted'");
  db.exec(PHASE3_SCHEMA);
  db.exec(PHASE4_SCHEMA);
  // Phase 5 columns (idempotent; live_* tables exist only after PHASE4_SCHEMA)
  add('posts', 'age_gate', 'INTEGER NOT NULL DEFAULT 0');
  add('posts', 'comment_approval', 'INTEGER NOT NULL DEFAULT 0');
  add('posts', 'cross_post_of', 'INTEGER');
  add('live_chat', 'pinned', 'INTEGER NOT NULL DEFAULT 0');
  add('live_chat', 'deleted', 'INTEGER NOT NULL DEFAULT 0');
  add('live_sessions', 'slow_mode_seconds', 'INTEGER NOT NULL DEFAULT 0');
  // Live Producer setup: description + audience on live/scheduled lives.
  add('live_sessions', 'description', "TEXT DEFAULT ''");
  add('live_sessions', 'audience', "TEXT NOT NULL DEFAULT 'public'");
  add('profiles', 'a11y_font_size', "TEXT NOT NULL DEFAULT 'normal'");
  add('profiles', 'a11y_reduce_motion', 'INTEGER NOT NULL DEFAULT 0');
  add('profiles', 'a11y_high_contrast', 'INTEGER NOT NULL DEFAULT 0');
  add('profiles', 'a11y_data_saver', 'INTEGER NOT NULL DEFAULT 0');
  db.exec(PHASE5_SCHEMA);
  add('scheduled_lives', 'description', "TEXT DEFAULT ''");
  add('scheduled_lives', 'audience', "TEXT NOT NULL DEFAULT 'public'");
  add('business_customers', 'phone', "TEXT DEFAULT ''");
  add('business_customers', 'email', "TEXT DEFAULT ''");
  db.exec(PHASE6_SCHEMA);
  db.exec(PHASE7_SCHEMA);
  db.exec(PHASE8_SCHEMA);
  db.exec(PHASE9_SCHEMA);
  db.exec(PHASE10_SCHEMA);
  db.exec(PHASE11_SCHEMA);
  // Facebook cross-post outbox/ledger + Page import (idempotent).
  // fb_crosspost is captured on the record at upload time (owner switch);
  // fb_status only becomes 'posted' with a real Graph API post id.
  add('posts', 'fb_crosspost', 'INTEGER NOT NULL DEFAULT 0');
  add('posts', 'fb_status', "TEXT NOT NULL DEFAULT 'not_requested'");
  add('posts', 'fb_post_id', "TEXT DEFAULT ''");
  add('posts', 'fb_error', "TEXT DEFAULT ''");
  add('posts', 'fb_attempts', 'INTEGER NOT NULL DEFAULT 0');
  add('posts', 'fb_last_attempt_at', "TEXT DEFAULT ''");
  add('posts', 'fb_posted_at', "TEXT DEFAULT ''");
  add('posts', 'fb_source', "TEXT DEFAULT ''");
  add('posts', 'fb_source_id', "TEXT DEFAULT ''");
  db.exec("CREATE INDEX IF NOT EXISTS idx_posts_fb_outbox ON posts(fb_crosspost,fb_status,id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_posts_fb_source ON posts(fb_source_id)");
  // Unified multi-platform spread: chosen platforms captured at upload;
  // one outbox row per post+platform (facebook mirrored from fb_* columns).
  add('posts', 'spread_platforms', "TEXT DEFAULT ''");
  // Facebook-style composer: album, AI label, own music, tagged people,
  // Close Friends audience (stored private+audience_close: posts.audience
  // CHECK predates 'close'; canSeePost/decoratePost translate honestly).
  add('posts', 'album_id', 'INTEGER');
  add('posts', 'ai_label', 'INTEGER NOT NULL DEFAULT 0');
  add('posts', 'music_url', "TEXT DEFAULT ''");
  add('posts', 'music_label', "TEXT DEFAULT ''");
  add('posts', 'tagged_user_ids', "TEXT DEFAULT '[]'");
  add('posts', 'audience_close', 'INTEGER NOT NULL DEFAULT 0');
  db.exec(`CREATE TABLE IF NOT EXISTS albums(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  db.exec("CREATE INDEX IF NOT EXISTS idx_albums_owner ON albums(owner_id,id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_posts_album ON posts(album_id)");
  db.exec(`CREATE TABLE IF NOT EXISTS social_outbox(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    external_id TEXT DEFAULT '', external_url TEXT DEFAULT '',
    error TEXT DEFAULT '', attempts INTEGER NOT NULL DEFAULT 0,
    last_attempt_at TEXT DEFAULT '', posted_at TEXT DEFAULT '',
    approved_by INTEGER, approved_at TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(post_id, platform))`);
  db.exec("CREATE INDEX IF NOT EXISTS idx_social_outbox ON social_outbox(platform,status,id)");
}

// Phase 11: creator studio scripts, design creations, letter/agreement
// drafts, deen (namaz tracker, khatam plan, janaza notices), qurbani shares
// + hajj packages, restaurant menus/bookings, clinic tokens + pharmacy
// orders (prescription visible only to owner + pharmacists/admin), SOS
// contacts/alerts (location only to chosen contacts, no staff bypass),
// civic issues, fish/dry-fish/boat listings, karaoke/voice, meeting notes,
// mind maps, kanban, label designs, accessibility directory (31 tables).
const PHASE11_SCHEMA = `
CREATE TABLE IF NOT EXISTS studio11_scripts(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',text TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS design11_creations(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('thumbnail','logo','card')),title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS letters11_drafts(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT '',title TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS agreements11_drafts(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT '',title TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS deen11_namaz(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,date TEXT NOT NULL,prayer TEXT NOT NULL CHECK(prayer IN ('fajr','dhuhr','asr','maghrib','isha')),done INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(user_id,date,prayer));
CREATE TABLE IF NOT EXISTS deen11_khatam(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,total_pages INTEGER NOT NULL DEFAULT 604,per_day INTEGER NOT NULL DEFAULT 20,start_date TEXT NOT NULL DEFAULT '',progress_pages INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS deen11_janaza(id INTEGER PRIMARY KEY AUTOINCREMENT,poster_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,mosque TEXT DEFAULT '',area TEXT DEFAULT '',datetime TEXT NOT NULL DEFAULT '',note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS qurbani11_listings(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,area TEXT DEFAULT '',price_per_share REAL NOT NULL DEFAULT 0,shares_total INTEGER NOT NULL DEFAULT 7,contact TEXT DEFAULT '',note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS qurbani11_bookings(id INTEGER PRIMARY KEY AUTOINCREMENT,listing_id INTEGER NOT NULL REFERENCES qurbani11_listings(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,shares INTEGER NOT NULL DEFAULT 1,name TEXT DEFAULT '',phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS hajj11_packages(id INTEGER PRIMARY KEY AUTOINCREMENT,poster_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,agency TEXT NOT NULL DEFAULT '',title TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,days INTEGER NOT NULL DEFAULT 0,details TEXT DEFAULT '',contact TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'এজেন্সি জমা দিয়েছে',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS menu11_restaurants(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT DEFAULT '',code TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS menu11_items(id INTEGER PRIMARY KEY AUTOINCREMENT,restaurant_id INTEGER NOT NULL REFERENCES menu11_restaurants(id) ON DELETE CASCADE,name TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,category TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS menu11_bookings(id INTEGER PRIMARY KEY AUTOINCREMENT,restaurant_id INTEGER NOT NULL REFERENCES menu11_restaurants(id) ON DELETE CASCADE,user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL DEFAULT '',phone TEXT DEFAULT '',people INTEGER NOT NULL DEFAULT 1,datetime TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS clinic11_clinics(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',doctor TEXT DEFAULT '',now_serving INTEGER NOT NULL DEFAULT 0,serving_date TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS clinic11_tokens(id INTEGER PRIMARY KEY AUTOINCREMENT,clinic_id INTEGER NOT NULL REFERENCES clinic11_clinics(id) ON DELETE CASCADE,user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL DEFAULT '',phone TEXT DEFAULT '',token_no INTEGER NOT NULL,date TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'waiting',created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(clinic_id,date,token_no));
CREATE TABLE IF NOT EXISTS pharmacy11_profiles(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL DEFAULT '',area TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS pharmacy11_orders(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,pharmacy_name TEXT DEFAULT '',items_text TEXT NOT NULL DEFAULT '',prescription_media_id TEXT DEFAULT '',address TEXT DEFAULT '',phone TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','ready','delivered','cancelled')),created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sos11_contacts(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,contact_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,name TEXT DEFAULT '',phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sos11_alerts(id INTEGER PRIMARY KEY AUTOINCREMENT,sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,lat REAL, lng REAL,note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sos11_alert_recipients(alert_id INTEGER NOT NULL REFERENCES sos11_alerts(id) ON DELETE CASCADE,contact_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(alert_id,contact_user_id));
CREATE TABLE IF NOT EXISTS issues11(id INTEGER PRIMARY KEY AUTOINCREMENT,reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,category TEXT DEFAULT '',area TEXT DEFAULT '',description TEXT DEFAULT '',media_id TEXT DEFAULT '',lat REAL,lng REAL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','resolved')),created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS issues11_upvotes(issue_id INTEGER NOT NULL REFERENCES issues11(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(issue_id,user_id));
CREATE TABLE IF NOT EXISTS fish11_listings(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,type TEXT NOT NULL CHECK(type IN ('fish','dryfish','boat')),title TEXT NOT NULL,area TEXT DEFAULT '',price REAL NOT NULL DEFAULT 0,unit TEXT DEFAULT '',contact TEXT DEFAULT '',description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS music11_karaoke(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,lyrics TEXT DEFAULT '',media_id TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS voice11_recordings(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',media_id TEXT DEFAULT '',duration REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS notes11_meetings(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',agenda TEXT DEFAULT '',decisions TEXT DEFAULT '',actions TEXT DEFAULT '',shared_with TEXT NOT NULL DEFAULT '[]',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS mind11_maps(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS kanban11_boards(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS kanban11_cards(id INTEGER PRIMARY KEY AUTOINCREMENT,board_id INTEGER NOT NULL REFERENCES kanban11_boards(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',column_name TEXT NOT NULL DEFAULT 'করতে হবে',assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,position INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS labels11_designs(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS access11_directory(id INTEGER PRIMARY KEY AUTOINCREMENT,submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT DEFAULT '',service TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;

// Phase 10: calendar (no table), greeting cards, scans, sheets/forms/
// petitions, todo/habits/pomodoro, private fitness, transparent ledgers,
// private HR/CRM, auctions/group-buy/coupons, referral/loyalty, e-books,
// fun items, foreign jobs, newsletter, offline saves (37 tables).
// Owner/member-only tables have no staff bypass.
const PHASE10_SCHEMA = `
CREATE TABLE IF NOT EXISTS greeting_cards(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT 'general',recipient TEXT DEFAULT '',message TEXT DEFAULT '',template TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS scan_records(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT 'document' CHECK(kind IN ('document','qr','barcode')),code TEXT DEFAULT '',title TEXT DEFAULT '',image_url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sheets10(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT 'নতুন শিট',cells TEXT NOT NULL DEFAULT '{}',share_code TEXT UNIQUE,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS forms10(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',fields TEXT NOT NULL DEFAULT '[]',code TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS form10_responses(id INTEGER PRIMARY KEY AUTOINCREMENT,form_id INTEGER NOT NULL REFERENCES forms10(id) ON DELETE CASCADE,answers TEXT NOT NULL DEFAULT '{}',ip_hash TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS petitions10(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',target TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS petition10_signatures(petition_id INTEGER NOT NULL REFERENCES petitions10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(petition_id,user_id));
CREATE TABLE IF NOT EXISTS todo10(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,due_date TEXT DEFAULT '',priority TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS habits10(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS habit10_checks(habit_id INTEGER NOT NULL REFERENCES habits10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,date TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(habit_id,date));
CREATE TABLE IF NOT EXISTS pomodoro10(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,minutes INTEGER NOT NULL DEFAULT 25,label TEXT DEFAULT '',date TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS fitness10_entries(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('water','sleep','mood','weight')),value REAL NOT NULL DEFAULT 0,note TEXT DEFAULT '',date TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS ledgers10(id INTEGER PRIMARY KEY AUTOINCREMENT,treasurer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT 'society' CHECK(kind IN ('mosque','club','society')),name TEXT NOT NULL,description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS ledger10_members(ledger_id INTEGER NOT NULL REFERENCES ledgers10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'member',joined_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(ledger_id,user_id));
CREATE TABLE IF NOT EXISTS ledger10_entries(id INTEGER PRIMARY KEY AUTOINCREMENT,ledger_id INTEGER NOT NULL REFERENCES ledgers10(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('income','expense')),amount REAL NOT NULL,category TEXT DEFAULT '',note TEXT DEFAULT '',date TEXT NOT NULL DEFAULT '',created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS ledger10_dues(id INTEGER PRIMARY KEY AUTOINCREMENT,ledger_id INTEGER NOT NULL REFERENCES ledgers10(id) ON DELETE CASCADE,member_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,amount REAL NOT NULL DEFAULT 0,month TEXT DEFAULT '',paid INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS hr10_employees(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,position TEXT DEFAULT '',phone TEXT DEFAULT '',email TEXT DEFAULT '',salary REAL NOT NULL DEFAULT 0,joined_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS hr10_attendance(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,employee_id INTEGER NOT NULL REFERENCES hr10_employees(id) ON DELETE CASCADE,date TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'present',created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(employee_id,date));
CREATE TABLE IF NOT EXISTS hr10_salaries(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,employee_id INTEGER NOT NULL REFERENCES hr10_employees(id) ON DELETE CASCADE,month TEXT NOT NULL,amount REAL NOT NULL DEFAULT 0,paid INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(employee_id,month));
CREATE TABLE IF NOT EXISTS crm10_contacts(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,phone TEXT DEFAULT '',email TEXT DEFAULT '',note TEXT DEFAULT '',follow_up TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'new',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS auctions10(id INTEGER PRIMARY KEY AUTOINCREMENT,seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',image_url TEXT DEFAULT '',start_price REAL NOT NULL DEFAULT 0,min_increment REAL NOT NULL DEFAULT 1,ends_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS auction10_bids(id INTEGER PRIMARY KEY AUTOINCREMENT,auction_id INTEGER NOT NULL REFERENCES auctions10(id) ON DELETE CASCADE,bidder_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,amount REAL NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS groupbuy10(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',image_url TEXT DEFAULT '',price REAL NOT NULL DEFAULT 0,target_count INTEGER NOT NULL DEFAULT 1,ends_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS groupbuy10_joins(groupbuy_id INTEGER NOT NULL REFERENCES groupbuy10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(groupbuy_id,user_id));
CREATE TABLE IF NOT EXISTS coupons10(id INTEGER PRIMARY KEY AUTOINCREMENT,shop_owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,title TEXT NOT NULL,shop_name TEXT DEFAULT '',discount TEXT DEFAULT '',expires_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS coupon10_redemptions(id INTEGER PRIMARY KEY AUTOINCREMENT,coupon_id INTEGER NOT NULL REFERENCES coupons10(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(coupon_id,user_id));
CREATE TABLE IF NOT EXISTS referral10_codes(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,points INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS referral10_uses(invitee_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,inviter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS loyalty10_shops(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,shop_name TEXT NOT NULL,reward TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS loyalty10_cards(id INTEGER PRIMARY KEY AUTOINCREMENT,shop_id INTEGER NOT NULL REFERENCES loyalty10_shops(id) ON DELETE CASCADE,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,stamps INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(shop_id,customer_id));
CREATE TABLE IF NOT EXISTS ebooks10(id INTEGER PRIMARY KEY AUTOINCREMENT,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',cover_url TEXT DEFAULT '',published INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS ebook10_chapters(id INTEGER PRIMARY KEY AUTOINCREMENT,ebook_id INTEGER NOT NULL REFERENCES ebooks10(id) ON DELETE CASCADE,idx INTEGER NOT NULL,title TEXT DEFAULT '',body TEXT DEFAULT '',UNIQUE(ebook_id,idx));
CREATE TABLE IF NOT EXISTS fun10_items(id INTEGER PRIMARY KEY AUTOINCREMENT,author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,kind TEXT NOT NULL DEFAULT 'joke' CHECK(kind IN ('joke','proverb','comic')),title TEXT DEFAULT '',body TEXT DEFAULT '',image_url TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS fun10_likes(item_id INTEGER NOT NULL REFERENCES fun10_items(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(item_id,user_id));
CREATE TABLE IF NOT EXISTS foreign_jobs10(id INTEGER PRIMARY KEY AUTOINCREMENT,poster_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,country TEXT DEFAULT '',company TEXT DEFAULT '',salary TEXT DEFAULT '',deadline TEXT DEFAULT '',details TEXT DEFAULT '',contact TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS newsletter10_subscribers(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT NOT NULL UNIQUE,name TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS newsletter10_issues(id INTEGER PRIMARY KEY AUTOINCREMENT,created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'draft',sent_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS offline10_items(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('post','book','video')),ref_id TEXT NOT NULL,title TEXT DEFAULT '',url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(owner_id,kind,ref_id));
`;

// Phase 9: POS, delivery, home services, freelance, school, MCQ exams,
// tournaments, board games (chess/ludo), watch party, invitations,
// certificates, health (medicine/EPI), private vault, agri advice,
// market/gold, driving, family tree, villages (40 tables). Owner-only
// tables (pos_*, vault_files, family_members, school_*) have no staff bypass.
const PHASE9_SCHEMA = `
CREATE TABLE IF NOT EXISTS pos_products(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,stock INTEGER NOT NULL DEFAULT 0,unit TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS pos_customers(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL DEFAULT '',phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS pos_sales(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,customer_id INTEGER REFERENCES pos_customers(id) ON DELETE SET NULL,customer_name TEXT DEFAULT '',customer_phone TEXT DEFAULT '',total REAL NOT NULL DEFAULT 0,paid REAL NOT NULL DEFAULT 0,due REAL NOT NULL DEFAULT 0,items TEXT NOT NULL DEFAULT '[]',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS pos_sale_items(id INTEGER PRIMARY KEY AUTOINCREMENT,sale_id INTEGER NOT NULL REFERENCES pos_sales(id) ON DELETE CASCADE,product_id INTEGER REFERENCES pos_products(id) ON DELETE SET NULL,name TEXT NOT NULL DEFAULT '',price REAL NOT NULL DEFAULT 0,qty INTEGER NOT NULL DEFAULT 1,line_total REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS delivery_riders(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,area TEXT DEFAULT '',phone TEXT DEFAULT '',vehicle TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS delivery_orders(id INTEGER PRIMARY KEY AUTOINCREMENT,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,rider_id INTEGER REFERENCES delivery_riders(id) ON DELETE SET NULL,tracking_code TEXT NOT NULL UNIQUE,title TEXT NOT NULL,from_area TEXT DEFAULT '',to_area TEXT DEFAULT '',receiver_name TEXT DEFAULT '',receiver_phone TEXT DEFAULT '',charge REAL NOT NULL DEFAULT 0,note TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','assigned','picked','on-way','delivered','cancelled')),created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS home_service_providers(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,cat TEXT DEFAULT '',area TEXT DEFAULT '',phone TEXT DEFAULT '',details TEXT DEFAULT '',rate REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS home_service_bookings(id INTEGER PRIMARY KEY AUTOINCREMENT,provider_id INTEGER NOT NULL REFERENCES home_service_providers(id) ON DELETE CASCADE,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,date TEXT DEFAULT '',details TEXT DEFAULT '',address TEXT DEFAULT '',phone TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','completed','cancelled')),created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS home_service_reviews(id INTEGER PRIMARY KEY AUTOINCREMENT,booking_id INTEGER NOT NULL UNIQUE REFERENCES home_service_bookings(id) ON DELETE CASCADE,provider_id INTEGER NOT NULL REFERENCES home_service_providers(id) ON DELETE CASCADE,customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),text TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS freelance_gigs(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,cat TEXT DEFAULT '',budget REAL NOT NULL DEFAULT 0,deadline TEXT DEFAULT '',details TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','assigned','submitted','completed','cancelled')),assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,submission_note TEXT DEFAULT '',submission_link TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS freelance_proposals(id INTEGER PRIMARY KEY AUTOINCREMENT,gig_id INTEGER NOT NULL REFERENCES freelance_gigs(id) ON DELETE CASCADE,freelancer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,price REAL NOT NULL DEFAULT 0,days INTEGER NOT NULL DEFAULT 1,message TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(gig_id,freelancer_id));
CREATE TABLE IF NOT EXISTS school_institutions(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,kind TEXT NOT NULL DEFAULT 'school' CHECK(kind IN ('school','madrasa','coaching')),area TEXT DEFAULT '',details TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS school_classes(id INTEGER PRIMARY KEY AUTOINCREMENT,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,name TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS school_students(id INTEGER PRIMARY KEY AUTOINCREMENT,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,class_id INTEGER REFERENCES school_classes(id) ON DELETE SET NULL,name TEXT NOT NULL,roll TEXT DEFAULT '',guardian_phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS school_attendance(id INTEGER PRIMARY KEY AUTOINCREMENT,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,date TEXT NOT NULL,present INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(student_id,date));
CREATE TABLE IF NOT EXISTS school_results(id INTEGER PRIMARY KEY AUTOINCREMENT,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,exam TEXT DEFAULT '',subject TEXT DEFAULT '',marks REAL NOT NULL DEFAULT 0,total REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS school_fees(id INTEGER PRIMARY KEY AUTOINCREMENT,institution_id INTEGER NOT NULL REFERENCES school_institutions(id) ON DELETE CASCADE,student_id INTEGER NOT NULL REFERENCES school_students(id) ON DELETE CASCADE,month TEXT DEFAULT '',amount REAL NOT NULL DEFAULT 0,paid REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS mcq_exams(id INTEGER PRIMARY KEY AUTOINCREMENT,creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,subject TEXT DEFAULT '',duration_min INTEGER NOT NULL DEFAULT 10,one_attempt INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS mcq_questions(id INTEGER PRIMARY KEY AUTOINCREMENT,exam_id INTEGER NOT NULL REFERENCES mcq_exams(id) ON DELETE CASCADE,idx INTEGER NOT NULL,q TEXT NOT NULL,options TEXT NOT NULL,answer_index INTEGER NOT NULL,UNIQUE(exam_id,idx));
CREATE TABLE IF NOT EXISTS mcq_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT,exam_id INTEGER NOT NULL REFERENCES mcq_exams(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,started_at TEXT NOT NULL,deadline TEXT NOT NULL,submitted_at TEXT DEFAULT '',answers TEXT DEFAULT '[]',score INTEGER,total INTEGER NOT NULL DEFAULT 0,percent REAL,timed_out INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tournaments(id INTEGER PRIMARY KEY AUTOINCREMENT,creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,sport TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tournament_teams(id INTEGER PRIMARY KEY AUTOINCREMENT,tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,name TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tournament_fixtures(id INTEGER PRIMARY KEY AUTOINCREMENT,tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,home_team_id INTEGER NOT NULL REFERENCES tournament_teams(id) ON DELETE CASCADE,away_team_id INTEGER NOT NULL REFERENCES tournament_teams(id) ON DELETE CASCADE,date TEXT DEFAULT '',home_score INTEGER,away_score INTEGER,status TEXT NOT NULL DEFAULT 'scheduled',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS board_games(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL CHECK(kind IN ('chess','ludo')),creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,opponent_id INTEGER REFERENCES users(id) ON DELETE SET NULL,vs_computer INTEGER NOT NULL DEFAULT 1,state TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','finished')),winner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,turn_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS watch_rooms(id INTEGER PRIMARY KEY AUTOINCREMENT,host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,video_url TEXT DEFAULT '',post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,playing INTEGER NOT NULL DEFAULT 0,position REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS watch_room_members(room_id INTEGER NOT NULL REFERENCES watch_rooms(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,joined_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(room_id,user_id));
CREATE TABLE IF NOT EXISTS watch_room_chat(id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL REFERENCES watch_rooms(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,text TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS invitations(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code TEXT NOT NULL UNIQUE,kind TEXT NOT NULL DEFAULT 'occasion' CHECK(kind IN ('wedding','occasion')),title TEXT NOT NULL,host_names TEXT DEFAULT '',date TEXT DEFAULT '',venue TEXT DEFAULT '',details TEXT DEFAULT '',template TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS invitation_rsvps(id INTEGER PRIMARY KEY AUTOINCREMENT,invitation_id INTEGER NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,name TEXT NOT NULL,attending INTEGER NOT NULL DEFAULT 1,guests INTEGER NOT NULL DEFAULT 0,phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS certificates(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,verify_code TEXT NOT NULL UNIQUE,recipient TEXT NOT NULL,course TEXT DEFAULT '',date TEXT DEFAULT '',issuer TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS health_medicines(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,dose TEXT DEFAULT '',times TEXT DEFAULT '',note TEXT DEFAULT '',last_taken_at TEXT DEFAULT '',taken_count INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS health_children(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,birthdate TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS health_vaccinations(id INTEGER PRIMARY KEY AUTOINCREMENT,child_id INTEGER NOT NULL REFERENCES health_children(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,age_label TEXT DEFAULT '',days INTEGER NOT NULL DEFAULT 0,due_date TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,done_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS vault_files(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,category TEXT DEFAULT '',expiry_date TEXT DEFAULT '',file_name TEXT DEFAULT '',mime TEXT DEFAULT '',size INTEGER NOT NULL DEFAULT 0,data_url TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS agri_questions(id INTEGER PRIMARY KEY AUTOINCREMENT,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',cat TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS agri_answers(id INTEGER PRIMARY KEY AUTOINCREMENT,question_id INTEGER NOT NULL REFERENCES agri_questions(id) ON DELETE CASCADE,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS gold_prices(id INTEGER PRIMARY KEY AUTOINCREMENT,entered_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,price_per_bhori REAL NOT NULL,date TEXT NOT NULL,source TEXT NOT NULL DEFAULT 'ম্যানুয়াল এন্ট্রি',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS vehicle_docs(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,vehicle TEXT NOT NULL,doc_type TEXT DEFAULT '',expiry_date TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS family_members(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,relation TEXT DEFAULT '',birth_year INTEGER,note TEXT DEFAULT '',parent_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,spouse_id INTEGER REFERENCES family_members(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS villages(id INTEGER PRIMARY KEY AUTOINCREMENT,submitted_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,upazila TEXT DEFAULT '',district TEXT DEFAULT '',details TEXT DEFAULT '',notable TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;

// Phase 8: sports, mosques, emergency/org directory, property, biodata,
// boat info, travel, contests, music, documents, creations/CV (23 tables).
const PHASE8_SCHEMA = `
CREATE TABLE IF NOT EXISTS sports_matches(id INTEGER PRIMARY KEY AUTOINCREMENT,created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,sport TEXT NOT NULL CHECK(sport IN ('cricket','football')),home TEXT NOT NULL,away TEXT NOT NULL,venue TEXT DEFAULT '',starts_at TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','live','finished')),home_score INTEGER,away_score INTEGER,note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sports_favorites(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,team TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sports_predictions(match_id INTEGER NOT NULL REFERENCES sports_matches(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,choice TEXT NOT NULL CHECK(choice IN ('home','draw','away')),created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(match_id,user_id));
CREATE TABLE IF NOT EXISTS mosques(id INTEGER PRIMARY KEY AUTOINCREMENT,submitted_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',address TEXT DEFAULT '',imam TEXT DEFAULT '',phone TEXT DEFAULT '',fajr TEXT DEFAULT '',dhuhr TEXT DEFAULT '',asr TEXT DEFAULT '',maghrib TEXT DEFAULT '',isha TEXT DEFAULT '',jumuah TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS emergency_contacts(id INTEGER PRIMARY KEY AUTOINCREMENT,submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,cat TEXT DEFAULT '',name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT NOT NULL,note TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',seeded INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS property_listings(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,cat TEXT NOT NULL CHECK(cat IN ('rent','land','vehicle')),title TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,area TEXT DEFAULT '',address TEXT DEFAULT '',contact TEXT DEFAULT '',details TEXT DEFAULT '',image_url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS biodata(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,gender TEXT DEFAULT '',marital_status TEXT DEFAULT '',education TEXT DEFAULT '',profession TEXT DEFAULT '',area TEXT DEFAULT '',height TEXT DEFAULT '',religion TEXT DEFAULT '',about TEXT DEFAULT '',phone TEXT DEFAULT '',photo_url TEXT DEFAULT '',partner_expectation TEXT DEFAULT '',show_phone INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS biodata_interests(id INTEGER PRIMARY KEY AUTOINCREMENT,from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,to_biodata_id INTEGER NOT NULL REFERENCES biodata(id) ON DELETE CASCADE,to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(from_user_id,to_biodata_id));
CREATE TABLE IF NOT EXISTS boat_info(id INTEGER PRIMARY KEY AUTOINCREMENT,created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,route TEXT NOT NULL,details TEXT DEFAULT '',time TEXT DEFAULT '',note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS travel_places(id INTEGER PRIMARY KEY AUTOINCREMENT,submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,name TEXT NOT NULL,area TEXT DEFAULT '',cat TEXT DEFAULT '',description TEXT DEFAULT '',image_url TEXT DEFAULT '',seeded INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS travel_reviews(id INTEGER PRIMARY KEY AUTOINCREMENT,place_id INTEGER NOT NULL REFERENCES travel_places(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),body TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(place_id,user_id));
CREATE TABLE IF NOT EXISTS travel_itineraries(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,days INTEGER NOT NULL DEFAULT 1,plan TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS org_directory(id INTEGER PRIMARY KEY AUTOINCREMENT,submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,kind TEXT NOT NULL CHECK(kind IN ('ngo','union','helpline')),name TEXT NOT NULL,area TEXT DEFAULT '',services TEXT DEFAULT '',contact TEXT DEFAULT '',address TEXT DEFAULT '',source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',seeded INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS contests(id INTEGER PRIMARY KEY AUTOINCREMENT,created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('photo','talent')),description TEXT DEFAULT '',deadline TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS contest_entries(id INTEGER PRIMARY KEY AUTOINCREMENT,contest_id INTEGER NOT NULL REFERENCES contests(id) ON DELETE CASCADE,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT DEFAULT '',image_url TEXT DEFAULT '',video_url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS contest_votes(contest_id INTEGER NOT NULL REFERENCES contests(id) ON DELETE CASCADE,entry_id INTEGER NOT NULL REFERENCES contest_entries(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(contest_id,user_id));
CREATE TABLE IF NOT EXISTS music_tracks(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,artist TEXT DEFAULT '',audio_url TEXT NOT NULL,plays INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS music_playlists(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS music_playlist_tracks(playlist_id INTEGER NOT NULL REFERENCES music_playlists(id) ON DELETE CASCADE,track_id INTEGER NOT NULL REFERENCES music_tracks(id) ON DELETE CASCADE,added_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(playlist_id,track_id));
CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS document_shares(id INTEGER PRIMARY KEY AUTOINCREMENT,document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(document_id,to_user_id));
CREATE TABLE IF NOT EXISTS user_cvs(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL DEFAULT '',data TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS saved_creations(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('poster','drawing','idcard','passport')),title TEXT DEFAULT '',image_url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;

const PHASE7_SCHEMA = `
CREATE TABLE IF NOT EXISTS courses(id INTEGER PRIMARY KEY AUTOINCREMENT,teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS course_lessons(id INTEGER PRIMARY KEY AUTOINCREMENT,course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,idx INTEGER NOT NULL DEFAULT 0,title TEXT NOT NULL,body TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS course_progress(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,lesson_id INTEGER NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,done INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(user_id,lesson_id));
CREATE TABLE IF NOT EXISTS appointments(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,type TEXT NOT NULL CHECK(type IN ('doctor','legal')),provider_name TEXT NOT NULL,phone TEXT DEFAULT '',date TEXT NOT NULL,time TEXT DEFAULT '',note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tuition_posts(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL CHECK(role IN ('teacher','student')),subject TEXT NOT NULL,area TEXT DEFAULT '',contact TEXT DEFAULT '',details TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS food_shops(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT DEFAULT '',description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS food_menu(id INTEGER PRIMARY KEY AUTOINCREMENT,shop_id INTEGER NOT NULL REFERENCES food_shops(id) ON DELETE CASCADE,item TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS food_orders(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,shop_id INTEGER NOT NULL REFERENCES food_shops(id) ON DELETE CASCADE,items TEXT NOT NULL,note TEXT DEFAULT '',phone TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS hotels(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT DEFAULT '',price_note TEXT DEFAULT '',description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS lost_found(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL CHECK(kind IN ('lost','found')),title TEXT NOT NULL,area TEXT DEFAULT '',contact TEXT DEFAULT '',details TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS classifieds(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,category TEXT DEFAULT '',title TEXT NOT NULL,price REAL NOT NULL DEFAULT 0,area TEXT DEFAULT '',contact TEXT DEFAULT '',details TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS volunteers(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,area TEXT DEFAULT '',skills TEXT DEFAULT '',contact TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS places(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,cat TEXT NOT NULL DEFAULT 'other' CHECK(cat IN ('mosque','hospital','school','market','other')),name TEXT NOT NULL,area TEXT DEFAULT '',address TEXT DEFAULT '',lat REAL,lng REAL,phone TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,amount REAL NOT NULL,category TEXT DEFAULT '',date TEXT NOT NULL,kind TEXT NOT NULL DEFAULT 'expense' CHECK(kind IN ('expense','income')),created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS savings_goals(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,target REAL NOT NULL,saved REAL NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS factchecks(id INTEGER PRIMARY KEY AUTOINCREMENT,submitter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,claim TEXT NOT NULL,link TEXT DEFAULT '',verdict TEXT NOT NULL DEFAULT 'যাচাই চলছে',explanation TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS translations(id INTEGER PRIMARY KEY AUTOINCREMENT,text_hash TEXT NOT NULL,target TEXT NOT NULL,translated TEXT NOT NULL,source TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(text_hash,target));
`;

const PHASE6_SCHEMA = `
CREATE TABLE IF NOT EXISTS audio_rooms(id INTEGER PRIMARY KEY AUTOINCREMENT,host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,topic TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'open',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS audio_room_members(room_id INTEGER NOT NULL REFERENCES audio_rooms(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'listener' CHECK(role IN ('speaker','listener')),hand_raised INTEGER NOT NULL DEFAULT 0,joined_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(room_id,user_id));
CREATE TABLE IF NOT EXISTS audio_room_chat(id INTEGER PRIMARY KEY AUTOINCREMENT,room_id INTEGER NOT NULL REFERENCES audio_rooms(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS podcasts(id INTEGER PRIMARY KEY AUTOINCREMENT,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,series TEXT DEFAULT '',description TEXT DEFAULT '',audio_url TEXT NOT NULL,plays INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS podcast_subscriptions(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,series TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(user_id,series));
CREATE TABLE IF NOT EXISTS channels(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN ('tv','radio')),kind TEXT NOT NULL DEFAULT 'link' CHECK(kind IN ('embed','stream','link')),url TEXT NOT NULL,logo_text TEXT DEFAULT '',seeded INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS channel_favorites(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(user_id,channel_id));
CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY AUTOINCREMENT,slug TEXT NOT NULL UNIQUE,title TEXT NOT NULL,cat TEXT DEFAULT '',icon TEXT DEFAULT '',scene TEXT DEFAULT '',colors TEXT DEFAULT '[]',description TEXT DEFAULT '',chapter_count INTEGER NOT NULL DEFAULT 0,sort INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS book_chapters(id INTEGER PRIMARY KEY AUTOINCREMENT,book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,idx INTEGER NOT NULL,title TEXT NOT NULL,text TEXT NOT NULL,UNIQUE(book_id,idx));
CREATE TABLE IF NOT EXISTS book_progress(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,chapter_idx INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(user_id,book_id));
CREATE TABLE IF NOT EXISTS tips(id INTEGER PRIMARY KEY AUTOINCREMENT,code TEXT NOT NULL UNIQUE,title TEXT NOT NULL,details TEXT NOT NULL,contact TEXT DEFAULT '',ip_hash TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','seen','investigating','published','closed')),note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reporter_applications(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,area TEXT DEFAULT '',experience TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),created_at TEXT NOT NULL DEFAULT (datetime('now')),decided_at TEXT DEFAULT '',decided_by INTEGER);
CREATE TABLE IF NOT EXISTS news_submissions(id INTEGER PRIMARY KEY AUTOINCREMENT,reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,headline TEXT NOT NULL,category TEXT DEFAULT '',place TEXT DEFAULT '',details TEXT NOT NULL,image_url TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),note TEXT DEFAULT '',post_id INTEGER,created_at TEXT NOT NULL DEFAULT (datetime('now')),decided_at TEXT DEFAULT '',decided_by INTEGER);
CREATE TABLE IF NOT EXISTS qa_questions(id INTEGER PRIMARY KEY AUTOINCREMENT,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',accepted_answer_id INTEGER,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS qa_answers(id INTEGER PRIMARY KEY AUTOINCREMENT,question_id INTEGER NOT NULL REFERENCES qa_questions(id) ON DELETE CASCADE,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS qa_votes(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,target_type TEXT NOT NULL CHECK(target_type IN ('question','answer')),target_id INTEGER NOT NULL,dir INTEGER NOT NULL CHECK(dir IN (1,-1)),created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(user_id,target_type,target_id));
CREATE TABLE IF NOT EXISTS forum_categories(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,sort INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS forum_threads(id INTEGER PRIMARY KEY AUTOINCREMENT,category_id INTEGER NOT NULL REFERENCES forum_categories(id) ON DELETE CASCADE,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS forum_replies(id INTEGER PRIMARY KEY AUTOINCREMENT,thread_id INTEGER NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS agri_prices(id INTEGER PRIMARY KEY AUTOINCREMENT,item TEXT NOT NULL,market TEXT NOT NULL,price REAL NOT NULL,unit TEXT DEFAULT '',date TEXT NOT NULL,source TEXT NOT NULL DEFAULT 'ব্যবহারকারী জমা',submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS schedules(id INTEGER PRIMARY KEY AUTOINCREMENT,type TEXT NOT NULL CHECK(type IN ('bus','ferry')),route TEXT DEFAULT '',from_place TEXT DEFAULT '',to_place TEXT DEFAULT '',time TEXT DEFAULT '',days TEXT DEFAULT '',note TEXT DEFAULT '',created_by INTEGER,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS calendar_events(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,date TEXT NOT NULL,time TEXT DEFAULT '',note TEXT DEFAULT '',remind INTEGER NOT NULL DEFAULT 0,reminded_date TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT DEFAULT '',body TEXT DEFAULT '',pinned INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS quiz_sets(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,created_by INTEGER,seeded INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS quiz_questions(id INTEGER PRIMARY KEY AUTOINCREMENT,set_id INTEGER NOT NULL REFERENCES quiz_sets(id) ON DELETE CASCADE,idx INTEGER NOT NULL,q TEXT NOT NULL,options TEXT NOT NULL,answer INTEGER NOT NULL,UNIQUE(set_id,idx));
CREATE TABLE IF NOT EXISTS quiz_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,set_id INTEGER NOT NULL REFERENCES quiz_sets(id) ON DELETE CASCADE,score INTEGER NOT NULL,total INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;

const PHASE5_SCHEMA = `
CREATE TABLE IF NOT EXISTS blood_donors(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,blood_group TEXT NOT NULL,area TEXT DEFAULT '',phone TEXT DEFAULT '',available INTEGER NOT NULL DEFAULT 1,note TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY AUTOINCREMENT,poster_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,company TEXT DEFAULT '',location TEXT DEFAULT '',type TEXT DEFAULT '',description TEXT DEFAULT '',salary TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS job_applications(id INTEGER PRIMARY KEY AUTOINCREMENT,job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,message TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(job_id,user_id));
CREATE TABLE IF NOT EXISTS business_directory(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,category TEXT DEFAULT '',area TEXT DEFAULT '',phone TEXT DEFAULT '',description TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS directory_reviews(id INTEGER PRIMARY KEY AUTOINCREMENT,business_id INTEGER NOT NULL REFERENCES business_directory(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,rating INTEGER NOT NULL,body TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(business_id,user_id));
CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY AUTOINCREMENT,caller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,callee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,kind TEXT NOT NULL DEFAULT 'audio' CHECK(kind IN ('audio','video')),status TEXT NOT NULL DEFAULT 'ringing' CHECK(status IN ('ringing','answered','ended','rejected','missed')),created_at TEXT NOT NULL DEFAULT (datetime('now')),answered_at TEXT DEFAULT '',ended_at TEXT DEFAULT '',duration_sec INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS call_signals(id INTEGER PRIMARY KEY AUTOINCREMENT,call_id INTEGER NOT NULL REFERENCES calls(id) ON DELETE CASCADE,from_id INTEGER NOT NULL,type TEXT NOT NULL,data TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS live_reactions(id INTEGER PRIMARY KEY AUTOINCREMENT,live_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,user_id INTEGER NOT NULL,reaction TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS scheduled_lives(id INTEGER PRIMARY KEY AUTOINCREMENT,host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,scheduled_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS business_customers(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,user_id INTEGER,name TEXT NOT NULL,label TEXT DEFAULT '',note TEXT DEFAULT '',phone TEXT DEFAULT '',email TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS blocked_keywords(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,keyword TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(user_id,keyword));
CREATE TABLE IF NOT EXISTS login_failures(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT NOT NULL,ip TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_login_failures ON login_failures(email,ip,created_at);
CREATE TABLE IF NOT EXISTS captcha_challenges(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT DEFAULT '',ip TEXT DEFAULT '',question TEXT NOT NULL,answer_hash TEXT NOT NULL,expires_at TEXT NOT NULL,used INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;

const PHASE4_SCHEMA = `
CREATE TABLE IF NOT EXISTS recovery_codes(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,code_hash TEXT NOT NULL,used_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS email_verify_tokens(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,token_hash TEXT NOT NULL,expires_at TEXT NOT NULL,used_at TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS trusted_devices(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,label TEXT DEFAULT '',user_agent TEXT DEFAULT '',ip TEXT DEFAULT '',trusted INTEGER NOT NULL DEFAULT 0,revoked INTEGER NOT NULL DEFAULT 0,last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sub_profiles(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,bio TEXT DEFAULT '',avatar_url TEXT DEFAULT '',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS story_poll_votes(story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,user_id INTEGER NOT NULL,option_index INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(story_id,user_id));
CREATE TABLE IF NOT EXISTS channel_subscriptions(subscriber_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,channel_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(subscriber_id,channel_user_id));
CREATE TABLE IF NOT EXISTS live_sessions(id INTEGER PRIMARY KEY AUTOINCREMENT,host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'live' CHECK(status IN ('live','ended')),created_at TEXT NOT NULL DEFAULT (datetime('now')),ended_at TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS live_viewers(live_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,user_id INTEGER NOT NULL,joined_at TEXT NOT NULL DEFAULT (datetime('now')),left_at TEXT DEFAULT '',PRIMARY KEY(live_id,user_id));
CREATE TABLE IF NOT EXISTS live_chat(id INTEGER PRIMARY KEY AUTOINCREMENT,live_id INTEGER NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,user_id INTEGER NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS refund_requests(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,buyer_id INTEGER NOT NULL,reason TEXT DEFAULT '',status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS push_subscriptions(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,endpoint TEXT NOT NULL,keys_json TEXT DEFAULT '{}',created_at TEXT NOT NULL DEFAULT (datetime('now')),UNIQUE(user_id,endpoint));
CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS favorites(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,type TEXT NOT NULL CHECK(type IN ('post','page','group','product')),ref_id INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT (datetime('now')),PRIMARY KEY(user_id,type,ref_id));
CREATE TABLE IF NOT EXISTS fundraisers(id INTEGER PRIMARY KEY AUTOINCREMENT,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,goal REAL NOT NULL DEFAULT 0,description TEXT DEFAULT '',currency TEXT NOT NULL DEFAULT 'BDT',status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS donations_intent(id INTEGER PRIMARY KEY AUTOINCREMENT,fundraiser_id INTEGER NOT NULL REFERENCES fundraisers(id) ON DELETE CASCADE,donor_id INTEGER NOT NULL,amount REAL NOT NULL,status TEXT NOT NULL DEFAULT 'config_required' CHECK(status IN ('config_required','pending','succeeded','failed')),created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;

const PHASE3_SCHEMA = `
CREATE TABLE IF NOT EXISTS login_activity(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER,ip TEXT DEFAULT '',user_agent TEXT DEFAULT '',success INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS close_friends(user_id INTEGER NOT NULL, friend_id INTEGER NOT NULL, PRIMARY KEY(user_id,friend_id));
CREATE TABLE IF NOT EXISTS polls(post_id INTEGER PRIMARY KEY, question TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS poll_options(id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS poll_votes(post_id INTEGER NOT NULL, option_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(post_id,user_id));
CREATE TABLE IF NOT EXISTS hidden_posts(user_id INTEGER NOT NULL, post_id INTEGER NOT NULL, PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS snoozed_authors(user_id INTEGER NOT NULL, author_id INTEGER NOT NULL, until TEXT NOT NULL, PRIMARY KEY(user_id,author_id));
CREATE TABLE IF NOT EXISTS comment_reactions(comment_id INTEGER NOT NULL, user_id INTEGER NOT NULL, type TEXT NOT NULL DEFAULT 'like', PRIMARY KEY(comment_id,user_id));
CREATE TABLE IF NOT EXISTS story_views(story_id INTEGER NOT NULL, user_id INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY(story_id,user_id));
CREATE TABLE IF NOT EXISTS story_reactions(story_id INTEGER NOT NULL, user_id INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY(story_id,user_id));
CREATE TABLE IF NOT EXISTS highlights(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, title TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS highlight_stories(highlight_id INTEGER NOT NULL, story_id INTEGER NOT NULL, PRIMARY KEY(highlight_id,story_id));
CREATE TABLE IF NOT EXISTS watch_history(user_id INTEGER NOT NULL, post_id INTEGER NOT NULL, progress REAL NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS playlists(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS playlist_items(playlist_id INTEGER NOT NULL, post_id INTEGER NOT NULL, PRIMARY KEY(playlist_id,post_id));
CREATE TABLE IF NOT EXISTS message_reactions(message_id INTEGER NOT NULL, user_id INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY(message_id,user_id));
CREATE TABLE IF NOT EXISTS restricted_users(user_id INTEGER NOT NULL, restricted_id INTEGER NOT NULL, PRIMARY KEY(user_id,restricted_id));
CREATE TABLE IF NOT EXISTS group_join_requests(group_id INTEGER NOT NULL, user_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY(group_id,user_id));
CREATE TABLE IF NOT EXISTS group_invites(id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, inviter_id INTEGER NOT NULL, invitee_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS page_roles(page_id INTEGER NOT NULL, user_id INTEGER NOT NULL, role TEXT NOT NULL DEFAULT 'editor', PRIMARY KEY(page_id,user_id));
CREATE TABLE IF NOT EXISTS product_favorites(user_id INTEGER NOT NULL, product_id INTEGER NOT NULL, PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS cart_items(user_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS product_reviews(id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL, user_id INTEGER NOT NULL, rating INTEGER NOT NULL, body TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(product_id,user_id));
CREATE TABLE IF NOT EXISTS event_invites(event_id INTEGER NOT NULL, inviter_id INTEGER NOT NULL, invitee_id INTEGER NOT NULL, PRIMARY KEY(event_id,invitee_id));
CREATE TABLE IF NOT EXISTS event_comments(id INTEGER PRIMARY KEY AUTOINCREMENT, event_id INTEGER NOT NULL, user_id INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS event_reminders(event_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(event_id,user_id));
CREATE TABLE IF NOT EXISTS saved_collections(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS collection_items(collection_id INTEGER NOT NULL, post_id INTEGER NOT NULL, PRIMARY KEY(collection_id,post_id));
CREATE TABLE IF NOT EXISTS search_history(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, term TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS verification_requests(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, note TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS business_members(id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER, owner_id INTEGER NOT NULL, user_id INTEGER NOT NULL, role TEXT NOT NULL DEFAULT 'member', UNIQUE(owner_id,user_id));
CREATE TABLE IF NOT EXISTS strikes_log(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, admin_id INTEGER, reason TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','moderator','admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','deleted')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS profiles(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  username TEXT UNIQUE, bio TEXT DEFAULT '', avatar_url TEXT DEFAULT '', cover_url TEXT DEFAULT '',
  location TEXT DEFAULT '', website TEXT DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public','friends','private')),
  default_audience TEXT NOT NULL DEFAULT 'public',
  language TEXT NOT NULL DEFAULT '', language_set INTEGER NOT NULL DEFAULT 0, theme TEXT NOT NULL DEFAULT 'light');
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS friends(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(requester_id,addressee_id));
CREATE TABLE IF NOT EXISTS followers(
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(follower_id,following_id));
CREATE TABLE IF NOT EXISTS groups_tbl(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT DEFAULT '',
  privacy TEXT NOT NULL DEFAULT 'public' CHECK(privacy IN ('public','private')),
  owner_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS group_members(
  group_id INTEGER NOT NULL REFERENCES groups_tbl(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  PRIMARY KEY(group_id,user_id));
CREATE TABLE IF NOT EXISTS pages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT DEFAULT '',
  description TEXT DEFAULT '', owner_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS page_followers(
  page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(page_id,user_id));
CREATE TABLE IF NOT EXISTS posts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'text' CHECK(type IN ('text','photo','video','reel','news','story')),
  body TEXT DEFAULT '', title TEXT DEFAULT '', description TEXT DEFAULT '', hashtags TEXT DEFAULT '',
  headline TEXT DEFAULT '', category TEXT DEFAULT '', place TEXT DEFAULT '',
  media_url TEXT DEFAULT '', media_kind TEXT DEFAULT '',
  audience TEXT NOT NULL DEFAULT 'public' CHECK(audience IN ('public','friends','private')),
  group_id INTEGER REFERENCES groups_tbl(id) ON DELETE SET NULL,
  page_id INTEGER REFERENCES pages(id) ON DELETE SET NULL,
  shared_from_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  views INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','removed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_posts_type ON posts(type,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_group ON posts(group_id);
CREATE INDEX IF NOT EXISTS idx_posts_page ON posts(page_id);
CREATE TABLE IF NOT EXISTS media(
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL REFERENCES users(id),
  url TEXT NOT NULL, kind TEXT NOT NULL, size INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reactions(
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('like','love','care','haha','wow','sad','angry')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(post_id,user_id));
CREATE TABLE IF NOT EXISTS comments(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id);
CREATE TABLE IF NOT EXISTS shares(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  new_post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS stories(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT DEFAULT '', media_url TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL DEFAULT (datetime('now','+24 hours')));
CREATE TABLE IF NOT EXISTS conversations(
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS conversation_members(
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT DEFAULT '',
  PRIMARY KEY(conversation_id,user_id));
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id,id);
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT DEFAULT '',
  location TEXT DEFAULT '', starts_at TEXT NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS event_rsvps(
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('going','interested','declined')),
  PRIMARY KEY(event_id,user_id));
CREATE TABLE IF NOT EXISTS products(
  id INTEGER PRIMARY KEY AUTOINCREMENT, seller_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL, description TEXT DEFAULT '', price REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BDT', category TEXT DEFAULT '', image_url TEXT DEFAULT '',
  location TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  buyer_id INTEGER NOT NULL REFERENCES users(id),
  note TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'enquiry'
    CHECK(status IN ('enquiry','confirmed','cancelled','completed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS notifications(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL, text TEXT NOT NULL, ref_id INTEGER,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id,is_read);
CREATE TABLE IF NOT EXISTS saved_posts(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS blocks(
  blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(blocker_id,blocked_id));
CREATE TABLE IF NOT EXISTS reports(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL CHECK(target_type IN ('post','comment','user','product')),
  target_id INTEGER NOT NULL, reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','actioned','dismissed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS moderation_actions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  moderator_id INTEGER NOT NULL REFERENCES users(id),
  report_id INTEGER REFERENCES reports(id) ON DELETE SET NULL,
  action TEXT NOT NULL, note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS creator_accounts(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'applied' CHECK(status IN ('applied','approved','rejected')),
  payout_method TEXT DEFAULT '', payout_details TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS earnings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  source TEXT NOT NULL, amount REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'BDT',
  verified INTEGER NOT NULL DEFAULT 0, reference TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS payouts(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'BDT',
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK(status IN ('requested','approved','paid','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS business_accounts(
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS advertisers(
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL REFERENCES users(id),
  business_id INTEGER REFERENCES business_accounts(id) ON DELETE SET NULL,
  name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS campaigns(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  advertiser_id INTEGER NOT NULL REFERENCES advertisers(id) ON DELETE CASCADE,
  name TEXT NOT NULL, objective TEXT DEFAULT '', budget REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BDT',
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','paused','ended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS ads(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  headline TEXT NOT NULL, body TEXT DEFAULT '', link_url TEXT DEFAULT '',
  image_url TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS transactions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  provider TEXT NOT NULL, purpose TEXT NOT NULL, amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  status TEXT NOT NULL DEFAULT 'config_required'
    CHECK(status IN ('config_required','pending','succeeded','failed')),
  provider_ref TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS support_tickets(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  subject TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','answered','closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS support_replies(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS admin_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL, details TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS game_scores(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL, score INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
`;
