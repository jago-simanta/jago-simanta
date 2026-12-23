# TEST-REPORT — JAGO SIMANTA (জাগো সীমান্ত)

Date: 2026-12-23. Environment: Node v24.22.1, npm 10.9.4 (this machine).

## What was actually run

| Check | Command | Result |
|---|---|---|
| Install | `npm install` | ✅ 67 packages installed |
| Smoke tests | `npm test` (`tests/smoke.mjs`) | ✅ **53 passed, 0 failed** |
| TypeScript + frontend build | `npm run build` (`tsc --noEmit && vite build`) | ✅ built, dist JS 206 kB (gzip 63 kB), CSS 5.6 kB |
| Serve built app | `PORT=3210 node server/index.mjs` + `curl` | ✅ `/` serves the React app, `/api/health` → `{"ok":true}`, `/logo.jpg` → 200 (91 kB, original eagle logo), `/api/config` honestly reports payments/AI `config_required` |

## Smoke test coverage (53 checks, temp DB, test port 3199)

Health; register (first user = admin, second = normal user); duplicate email rejected;
wrong password rejected; login; text post; news post with headline/category/place;
**news section shows only news**; **reels section empty with no filler**;
7-type reaction (love) with real count; comment; share; save;
notifications generated from reaction/comment/share;
friend request/accept/list; follow; story create/list (24h expiry in schema);
conversation + message send/receive; group create/join/post;
page create/follow/post-as-page (owner allowed, non-owner denied 403);
product create; order enquiry (status `enquiry`, no fake payment);
event create/RSVP; typed search (news-only, users-only);
creator balance starts at 0; payout above balance rejected;
ad campaign draft; ad activation blocked without payment config;
payment intent returns `config_required` (never fake-confirmed);
report create; moderation denied for normal user; admin denied for normal user;
admin stats for admin; moderation action; support ticket + admin reply;
AI local assistant answer; game score saved; profile/privacy update;
unauthenticated post denied (401).

## Not tested / honest limits

- **Phone-width screenshot: not done** — no headless browser (Chromium/Playwright) is
  installed in this environment, and installing one was out of scope. The UI is
  responsive CSS with a mobile bottom nav (হোম/খবর/রিলস/ভিডিও/মেনু), but the owner
  must verify on his phone after deployment.
- Media upload (photo/video base64) is implemented with type/size checks but was not
  exercised by the smoke test; test it on the phone with a real photo/video.
- Messenger real-time uses Server-Sent Events (implemented server + client, with
  typing indicator); the smoke test verified REST send/receive, not the live SSE push
  in a browser.
- Payments (Stripe/bKash), Gemini AI, and public hosting are **config-required** —
  no provider account/key was available, so no live payment/AI call was tested.
  The app never fake-confirms payments or invents earnings.
- PostgreSQL schema (`db/schema.postgres.sql`, 39 tables) mirrors the SQLite runtime
  schema but was not executed against a live PostgreSQL (none installed here).

## Phase 2 (2026-12-23) — phone UI fix + all-screen audit

Phone faults fixed from v1 samples: header name one line + tagline hidden on
phone (kept on login/desktop), search/bell/messenger/profile icons fully
visible, language/theme moved to menu/settings on phone; bottom nav
হোম/খবর/রিলস/মেনু/প্রোফাইল fully visible with labels; story cards normal size;
খবর/রিলস/ভিডিও/ছবি/স্টোরি content-first with ➕ আপলোড button + in-section
search (only that type); menu two-column grid incl. সেবা ঘর/বইঘর (external,
labelled) + Facebook follow + dark mode + language; admin stats 2-column,
user table in scrollable wrapper; profile cover/avatar/Add-story/Edit +
All/Photos/Reels/Video/News tabs; post Follow button state. Desktop
3-column (centre nav, left nav incl. Memories/Saved/Events/Favorites/Explore/
Fundraisers-honest-pending, right contacts/suggested/trending, sponsored only
if real ads), system theme, help-center FAQ, privacy checkup added.

Audit (Puppeteer chrome-headless-shell, 390×844, labelled নমুনা/ডেমো seed on
temp DB): **29 screens checked, 0 horizontal overflow, 0 page errors** —
login, feed, news, reels, menu, profile, watch, photos, stories, friends,
messenger list + open chat, groups, pages, marketplace, events, games,
creator, ads, business, saved, memories, search, AI, support, settings,
admin, notifications, dark feed. Desktop 1280px: left+right+centre nav, no
overflow. Tablet 820px: no overflow. Extra faults found by viewing
screenshots and fixed: profile big-avatar clipped, admin stats 1-column,
table headers wrapping, reel overlay under bottom nav.
Screenshots: `your_files/jago-simanta-samples-v2/01–11` (viewed: login, feed,
news, reels, menu, profile, messenger, admin, desktop).
Build ✅, smoke tests **53 passed, 0 failed** (unchanged API; upload fix
`Buffer.from(m[4])` kept). Demo DB/uploads deleted after audit; shipped app
starts empty. Still untested: real phone, live SSE in real browser beyond
headless, live PostgreSQL/payment/Gemini, public hosting.

## Phase 3 (2026-12-23) — complete-features expansion

Owner: "আরও ফিচার যোগ করো আগে" / "সম্পূর্ণ ফিচার যোগ করো" — every
locally-feasible missing sub-feature implemented real DB-backed with UI+API,
nothing silently omitted (remaining partial/config-required listed in
FEATURES.md with reasons).

Added: TOTP 2FA, sessions/revoke, login activity, deactivation/reactivation,
data export, verified badge flow; profile username URL + education/workplace/
city/hometown + featured pin; polls, feeling/check-in/bg posts, drafts +
scheduled, post edit/pin/hide/snooze, feed tabs, mentions; comment replies/
reactions/edit/delete, share to group/page/messenger; story close-friends/
viewers/reactions/replies/archive/highlights; watch history/continue/playlists,
reel speed/follow/captions; messenger group chat, image messages, reactions,
reply/edit/unsend, archive/mute, search, presence, disappearing timer;
suggested friends (mutual), unfriend, restricted; group private/hidden,
join requests, invites, rules/announcement, roles, content approval; page
roles/insights/username; marketplace favorites/cart/checkout (order records,
payment config_required), reviews/rating, category filter, seller dashboard;
event invite/remind/discussion; quiz game + leaderboard + player stats;
creator analytics/calendar; ad preview + real impression/click/CTR counting
(feed ads honestly empty until payment+approval); business unified inbox +
team roles; notification preferences; search history/suggestions/trending
hashtags; saved collections/search/on-this-day; appeals, strikes, granular
admin roles with permission checks, DAU/MAU/new registrations, verification
queue; help-center search, ticket assignment/status, my-reports; AI caption
suggestion + spam heuristics flagging to moderation, translation honest
config-required without Gemini key.

Tests: `npm run build` ✅; `npm test` **142 passed, 0 failed** (53 previous +
89 Phase 3 checks incl. TOTP login flow, poll vote, draft/scheduled, group
approval, cart checkout config_required, granular-role permission denial,
deactivate/reactivate). Three failures found and fixed during the run
(reports route shadowing appeal, ads campaign route shadowing ad-create,
Bengali hashtag regex missing combining marks).

Phone audit (Puppeteer headless-shell, 390×844, labelled নমুনা/ডেমো seed,
temp DB): **26 screens, 0 horizontal overflow, 0 page errors** — feed+poll,
messenger, group chat, marketplace, creator, profile, news, reels, watch,
photos, stories, friends, groups, pages, events, games, ads, business,
saved, memories, search, AI, support, settings, admin, notifications.
Screenshots `your_files/jago-simanta-samples-v3/01–06` viewed (poll results
50/50, group chat list, marketplace cart, creator ৳0 honest, profile fields,
admin stats); PostExtras button squeeze found in screenshot and fixed
(actions buttons wrap 3-per-row), re-shot. Demo DB/uploads deleted; shipped
app starts empty. Still untested: real phone, live PostgreSQL/payment/
Gemini/calls/live, public hosting.

## Phase 4 (2026-12-23) — even more features

Owner chose "আরও ফিচার যোগ করো" again over hosting. Backend and frontend
built in parallel against one API contract, then integrated and re-verified.

Added: recovery codes (hashed, single-use) + password recovery, email
verification token flow (sending = config-required), trusted devices, login
alerts, account status, sub-profiles/switching, DOB/gender; story bg colours,
sticker/question/poll/music label; video SD/HD quality, .vtt captions, trim,
cover, remix, trending, channel subscriptions; live rooms (real viewer count,
chat, local camera preview, broadcast honestly config-required); messenger
voice/file/sticker/GIF messages, forward, message requests, client-side
AES-GCM encrypted option, call screen config-required; multi-photo posts,
image/GIF comments, link preview with SSRF guard (private IPs blocked);
marketplace product video, inventory/sold-out, shop pages, order status
workflow, refund requests; ads carousel/placement/targeting+matching, pacing,
invoice (spend 0); Web Push VAPID subscribe/unsubscribe + service worker,
email preferences; recommendations, feed ranking toggle, insights summaries;
monetization eligibility checker, payout/tax/KYC form records, wallet;
explore, fundraisers (donate-intent config-required, raised 0), favorites,
contacts, birthdays, keyboard shortcuts; PWA manifest/offline shell, client
image compression, lazy loading.

Tests: `npm run build` ✅ (350 kB JS, gzip 101 kB); `npm test`
**233 passed, 0 failed** (142 previous + 91 Phase 4 checks incl. recovery-code
reuse rejected, sessions revoked on recover, story poll, live lifecycle with
real viewer count, message-request accept flow, link-preview SSRF block,
sold-out order rejected, ad targeting/invoice total 0, push subscribe,
eligibility, wallet 0, fundraiser raised stays 0, CSRF cookie-only 401).
DB 86 tables (migrations idempotent, verified reopening existing DB;
PostgreSQL mirror 86 CREATE TABLE, not run live — no PostgreSQL on machine).
Backup script run: VACUUM INTO copy, integrity_check ok, restore instructions.
Load test (local only): 300 requests, ~585 req/s, avg 33ms, p95 81ms, 0 errors.

Phone audit (Puppeteer headless-shell, 390×844, labelled নমুনা/ডেমো seed,
temp DB): **32 screens checked, 0 horizontal-overflow failures, 0 page
errors** — feed, news, reels, watch, photos, stories, friends, groups, pages,
events, games, creator, ads, business, saved, memories, search, AI, support,
admin, favorites, orders, explore, live + live room, fundraisers, marketplace
+ shop, messenger list + voice chat, settings + security. Screenshots
`your_files/jago-simanta-samples-v4/01–06` viewed (live room with real
2 viewers + honest broadcast note, voice message player + sticker + call
buttons, explore trending, fundraiser, recovery-code/email-verify/devices/
sub-profiles settings, marketplace shop). Demo DB/uploads deleted; shipped
app starts empty. Still untested: real phone (camera/mic/push need HTTPS
hosting), live PostgreSQL/payment/Gemini/calls/live broadcast, public hosting.

## Phase 5 (2026-12-23) — more features

Added: news categories/ticker/today(Dhaka)/most-read/related/listen/share-text;
services (prayer local solar math Cox's Bazar default + GPS, weather Open-Meteo,
clocks BD+reader, USD/BDT free source, emergency numbers), blood donors, jobs
board, business directory+reviews; WebRTC call signalling over SSE
(offer/answer/ICE relay, history, missed-call notification; media untestable
headless — real phone + TURN for some networks still pending); live chat
pin/delete/slow-mode/reactions/scheduled; i18n 52 keys bn/en/ar main UI + RTL;
accessibility (font size, reduce motion, high contrast, data saver); creator
post-insights/best-time/bulk-schedule/cross-post; business customers + catalog
CSV import; keyword filter, comment approval, age-gate 18+, login math CAPTCHA
after 3 failures, impersonation report type, rate-limit headers; people/nearby
search, share link-card (no QR encoder — stated honestly); admin platform
config (registration open/close + maintenance mode actually enforced),
announcement banner, health page, users/content CSV export.

Tests: `npm run build` ✅; `npm test` **283 passed, 0 failed** (233 previous +
50 Phase 5 checks incl. categories/today/ticker/most-read/related, prayer shape,
weather/currency live-or-honest-unavailable, blood/jobs/directory flows, call
signalling + history, live pin/slow-mode, keyword hold + approve, age-gate
redaction, CAPTCHA flow, registration-closed, maintenance 503 + admin bypass,
platform config, health/CSV export, accessibility roundtrip). Weather and
currency were live-reachable from this machine (USD/BDT 125.14 at check time;
never invented when unavailable). DB 99 tables, PostgreSQL mirror 99
CREATE TABLE (not run live).

Phone audit (390×844, labelled নমুনা seed, temp DB): news, menu, services,
blood, jobs, call history, admin config, Arabic RTL — **0 overflow, 0 page
errors**. Screenshots `your_files/jago-simanta-samples-v5/01–07` viewed; a real
bug was caught and fixed (prayer times shown in browser timezone instead of
Cox's Bazar UTC+6 — now Fajr 05:07 etc. correct) plus call-history row wrap.
Demo DB deleted; shipped app starts empty. Still untested: real phone
camera/mic/call media/push (HTTPS hosting), live PostgreSQL/payment/Gemini,
live broadcast, public hosting.

## Phase 6
Tests: `npm run build` ✅; `npm test` **296 passed, 0 failed** (283 previous +
13 Phase 6 checks: audio room/chat, podcast, channels 9 TV + 4 radio, bookhouse
65 books + chapter + progress, e-paper/archive, anonymous tip code/status/admin,
reporter apply→approve→submit→publish→press-card, Q&A accept, forum reply,
agri price/schedule/exam links, calendar/notes, quiz hidden answers + scoring,
QR matrix). QR encoder additionally decode-verified with zxing-cpp (Bengali text,
URLs, up to 213 bytes). DB 125 tables, PostgreSQL mirror 125 CREATE TABLE
(not run live). CSP widened for external radio streams/embeds (https media/frame).
Phone audit (390×844, labelled নমুনা seed): audio, bookhouse reader, e-paper,
reporter, editor, QR, quiz, TV/radio, tips, Q&A, forum, info, calendar, notes,
podcasts — **0 overflow, 0 page errors**. Screenshots
`your_files/jago-simanta-samples-v6/01–07` viewed. Demo DB deleted; shipped app
starts empty (books/channels/forum cats/exam links/one labelled quiz seed only).
Still untested: real phone camera/mic/call media/push (HTTPS hosting), live
PostgreSQL/payment/Gemini, live broadcast, public hosting.

## Phase 7
Tests: `npm run build` ✅; `npm test` **310 passed, 0 failed** (296 previous +
14 Phase 7 checks: chat maths/today-news/book-rule, sebaghar 261/13 tools +
gov links + Google fallback, islamic 114 surahs/Fatiha/honest 404,
course/lesson/progress + English, appointment/tuition aliases,
food shop/menu/order-intent, lost/classified/volunteer/places Bengali cat,
weather-alerts honest + disaster, expenses/savings, factcheck staff verdict,
translate honest shape). DB 142 tables, PostgreSQL mirror 142 CREATE TABLE
(not run live). Phone audit (390×844, labelled নমুনা seed): chat, sebaghar,
sebaghar gov category, islamic, education, factcheck, money, nearby,
help-local — **0 overflow, 0 page errors**. Screenshots
`your_files/jago-simanta-samples-v7/01–08` viewed. Demo DB deleted.
Still untested: real phone camera/mic/call media/push/qibla sensor (HTTPS
hosting + real phone), live PostgreSQL/payment, Gemini live (no key),
MyMemory intermittent, APK build (needs real domain + Capacitor/Gradle
downloads), public hosting.

## Phase 8
Tests: `npm run build` ✅; `npm test` **332 passed, 0 failed** (310 previous +
22 Phase 8 checks: sports staff/predict/favorite/result, mosque, emergency
seeded national-only + user local labelled, property filter, biodata dob
400/underage 403/phone-hidden/interest-accept-reveals, tides approx,
boat-info staff, travel seed/review/itinerary, org seed, points live +
leaderboard, contest vote/winner/late-entry rejected, music play/playlist,
document share, creations/CV). DB 165 tables, PostgreSQL mirror 165 CREATE
TABLE (not run live); migration idempotent on old DB. Phone audit
(390×844, labelled নমুনা seed): tools/poster, sports, mosque, emergency,
property, biodata, tide/travel, org, points, contest, music, CV tab —
**0 overflow, 0 page errors** (badge-label + tab-wrap faults found in
screenshots and fixed, re-shot). Screenshots
`your_files/jago-simanta-samples-v8/01–07` viewed. Demo DB/uploads deleted.
Still untested: voice typing on real phone (browser support varies), PDF
merge/split with real-world PDFs beyond library handling, tide approximation
vs official tables, live PostgreSQL/payment/Gemini, public hosting.

## Phase 9
Tests: `npm run build` ✅; `npm test` **359 passed, 0 failed** (332 previous +
27 Phase 9 checks: POS total/due/stock/summary + privacy 403 for other user
AND admin + insufficient-stock + due payment; delivery rider/claim/status +
public tracking without phone; home-service booking/review; freelance flow with
payment config-required; school detail owner-only 403; MCQ hidden answers,
server deadline, one-attempt, leaderboard; tournament points table win=3;
chess illegal rejected + legal + computer reply (full rules incl. castling/
en-passant/promotion in engine); ludo server dice; watch-party host-only
control; invitation public RSVP; certificate public verify; medicine + EPI
due dates; vault file 403 for other user AND admin, list carries no data;
agri guides labelled; gold staff-only manual entry; remittance estimate;
driving quiz server score; vehicle-doc reminder; family private incl. admin;
villages labelled). DB 205 tables (165+40), PostgreSQL mirror 205 CREATE
TABLE (not run live). Phone audit (390×844, labelled নমুনা seed): POS,
delivery, MCQ, tournament, watch party, invitation, family tree screenshots
+ home-services/freelance/school/chess-ludo/meme/certificate/health/vault/
agri/market/driving/village tabs — **0 overflow, 0 page errors** (one 404 was
the demo room's placeholder video file). Screenshots
`your_files/jago-simanta-samples-v9/01–07` viewed. Demo DB/uploads deleted.
Still untested: real phone (hosting), watch-party sync with a real video file
across two devices, live PostgreSQL/payment, public hosting.

## Phase 10
Tests: `npm run build` ✅; `npm test` **387 passed, 0 failed** (359 previous +
28 Phase 10 checks: calendar anchors 2026-04-14 = 1 Boishakh 1433, 21 Feb =
8 Falgun, hijri approx flag; month/events/countdowns; card+scan+honest barcode
lookup; land convert 1 bigha = 33.05.. shotangsho; calc bmi/age/percent/
datediff; sheet share-code read + no-code 403 + owner-only patch; form public
submit + responses owner-only (admin 403); petition sign once 409; todo
private incl. admin; habit streak; pomodoro total; fitness private incl.
admin; ledger member transparency + report balance + non-member admin 403;
HR/CRM private incl. admin; auction own-bid 403, below-increment 400, ended
winner, bid-after-end rejected; groupbuy join once; coupon redeem once;
referral both +50, own code rejected, no money value; loyalty stamp
shop-owner only; games leaderboard; ebook publish/read; fun seeded proverbs
labelled; foreign job label + official guides; newsletter dedupe + staff-only
+ auto-compose + send config_required (sent:false); RSS/sitemap/robots XML +
post OG injection; offline save/list private/delete). DB 243 tables (205+38),
PostgreSQL mirror 243 CREATE TABLE (not run live). Phone audit (390×844,
labelled নমুনা seed): calendar, greeting card, tools, life/fitness, accounts,
auction, sudoku screenshots — **0 overflow**; a real React crash in the
calendar view (object rendered as text) was found by screenshot and fixed,
then re-shot and viewed. Screenshots `your_files/jago-simanta-samples-v10/01–07`.
Demo DB/uploads deleted. Still untested: real phone (hosting), camera/
BarcodeDetector on a real device, live PostgreSQL/SMTP/payment, public hosting.

## Phase 11
Tests: `npm run build` ✅; `npm test` **413 passed, 0 failed** (387 previous +
26 Phase 11 checks: studio script, design creation, letter templates+draft,
agreement templates, faraid known case + awl + invalid input, namaz streak,
khatam progress, azkar seeded, janaza post/list, qurbani booking +
over-booking 409, menu public-by-code + booking owner/booker views, clinic
token/call-next/queue privacy, pharmacy prescription privacy denial +
pharmacist inbox, SOS alert/received + third-user/admin denial, issue
upvote-once + staff-only status, fish listings, karaoke/voice records,
meeting note shared view, mind map, kanban card move, label design, access
directory seed labels + sign lessons + audiobooks from real books table).
DB 274 tables (243+31), PostgreSQL mirror 274 CREATE TABLE (not run live).
Phone audit (390×844, labelled নমুনা seed): 11 new screens (news studio,
design, deen/namaz, SOS/issues, food/health, kanban, piano, qurbani, docs,
fish, access) — **0 overflow, 0 page errors**; screenshots viewed
(studio teleprompter, namaz tracker 3/5 seeded, SOS 999-first layout correct).
Screenshots `your_files/jago-simanta-samples-v11/01–11`. Demo DB/uploads
deleted (temp dir). Still untested: real phone camera/mic/green-screen/
geolocation/SpeechRecognition (need HTTPS hosting), live PostgreSQL/SMTP/
payment, public hosting.

## Deployment preparation (2026-12-23)
Route changed after checking current terms: Hugging Face Docker Spaces now
require a paid PRO plan to create ($9/month, official Spaces overview), so
the free route is **Render free web service** (no card; sleeps after ~15 min
idle, ~1 min wake; ephemeral disk — SQLite/uploads can reset on restart;
750 free instance-hours/month, 512 MB RAM, 5 GB bandwidth).
Added: `Dockerfile`, `.dockerignore`, `render.yaml`, `DEPLOY-BN.md`,
`deploy/render/` (3-file GitHub bundle: Dockerfile + render.yaml + source
zip, no expiring link), `deploy/huggingface/` (kept, paid route).
Server now binds `0.0.0.0` explicitly and honours `UPLOAD_DIR` env.
Local verification: `npm run build` ✅; run on PORT=7860 with temp DB —
`GET /` 200, `/api/health` ok, first registered user role=admin ✅;
server stopped, temp DB deleted. `npm test` **413 passed, 0 failed**.
Source zip uploaded to Muse storage (public link, expires
2026-12-25T15:50:12Z); download could not be verified from this VM
(egress proxy blocks muse.ai) — the Render bundle avoids depending on it.
Not yet deployed: needs owner's GitHub + Render sign-in in browser.
