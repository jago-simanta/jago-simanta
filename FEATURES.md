# JAGO SIMANTA (জাগো সীমান্ত) — ৩২ মডিউল চেকলিস্ট

**Tagline:** সত্যের সন্ধানে, মানুষের পাশে।

একটাই unified প্রজেক্ট: Facebook-familiar ডিজাইন + full-stack সোর্স কোড
(React/TypeScript/Vite + Node `node:http`/`node:sqlite`/scrypt) + ৩২ মডিউল।
আসল JAGO SIMANTA ব্র্যান্ডিং, Facebook-এর লোগো/কোড নয়। অ্যাপ খালি অবস্থায়
শুরু হয়; নমুনা ডাটা শুধু স্ক্রিনশটে, "নমুনা/ডেমো" লেখাসহ।

## Brand colours: navy + gold, no Facebook blue (owner, 2026-12-24)

Where Facebook uses its logo blue (active tabs, primary buttons, links,
badges), we use our JS eagle logo colours: dark navy #040a28 / deep blue
#0d2a54 gradient primary surfaces with white text, golden #c9a227/#e6c65c
highlights (active underlines, story ring, focus ring, gold-tint active
chips). Facebook blue #1877f2 removed everywhere in the UI.

## Side-by-side visual fixes (2026-12-24)

Header search/create grey circles; tab icons bolder, filled when active
(24px) with longer blue underline; composer avatar green online dot,
green 28px photo icon labelled ফটো; story card স্টোরি তৈরি করুন; post
✕ removed (hide-post inside … menu), avatar blue story ring + green
online dot, counts row above actions; Reels full-screen black with no
white header; menu shortcuts large coloured icon cards (two tools
📚 বইঘর / 🛎 সেবা ঘর unchanged); Search = back + rounded field + filter
chips, no top nav, no extra forms; Language = back + long list, no
save button, no global header; Settings = back + search field filtering
the rows. Brand JAGO SIMANTA unchanged.

## Facebook-style redesign (2026-12-23, owner screenshot)

Owner said the live mobile design did not look like Facebook. Rebuilt to his
screenshot structure (original জাগো সীমান্ত name/eagle only): white top bar
(☰, bold dark title, ⊕ create, search, messenger with real unread badge),
one-line pill composer opening the full composer as a sheet (all options kept),
tall story cards (Create story first, blue +), no feed-filter chips row
(Facebook home has none — removed 2026-12-24; composer → stories → posts),
Facebook-style
post cards (square-rounded avatar, bold name + blue follow, grey relative time ·
globe, … menu with all extra actions, ✕ hide, full-bleed media, counts row,
Like/Comment/Share SVG row, 7 reactions kept), icon-only white bottom nav
(reels/home/news/menu/bell with real badge/profile avatar, blue active),
white/grey/blue design system, clean SVG icons in header/nav/post actions.
No module removed; strict per-section filtering and distinct upload forms kept.
Verified locally: build OK, smoke tests 413/413, phone 390px screenshots in
`workspace/your_files/jago-simanta-samples-fb/` (demo data labelled নমুনা),
no horizontal overflow, desktop 3-column intact.
Still emoji in menu grid/deep screens; monetization/payments etc. unchanged
(config-required). Live redeploy: see report — free Render disk ephemeral.

## স্ট্যাটাস মানে

- ✅ **Completed + tested** — লোকাল বিল্ডে কাজ করে, পরীক্ষা করা।
- 🟡 **Partial** — আসল কার্যকর core আছে; বাকি sub-feature ঠিক কোনটা, তা লেখা আছে।
- ⚙️ **Awaiting external configuration** — কাঠামো তৈরি, বাইরের অ্যাকাউন্ট/চাবি/
  হোস্টিং ছাড়া সত্যি করে চালু করা যায় না। ভুয়া বিকল্প দেখানো হয় না।

**ভুয়া আয়/পেমেন্ট কখনো নয়।** আয়, পেআউট, বিজ্ঞাপন খরচ, অর্ডারের টাকা —
শুধু যাচাই করা আসল রেকর্ড থেকে।

## চেকলিস্ট (Phase 5, 2026-12-23)

| # | মডিউল | স্ট্যাটাস | বিস্তারিত |
|---|--------|---------|----------|
| 1 | Design System | ✅ | Desktop 3-column, tablet, phone; light/dark/system; বাংলা/English/العربية+RTL; loading/empty/error, confirmation, focus outline। |
| 2 | Account & Identity | 🟡 | Register/login, scrypt, TOTP 2FA, sessions, login activity + **login alerts**, deactivation, data export, verified badge, **recovery codes (hashed, single-use) + password recovery, email-verification token flow, trusted devices, account status, sub-profiles/profile switching, DOB/gender** ✅। ⚙️ বাকি: email পাঠানো (SMTP/provider), phone/OTP, Google/Apple, passkeys — provider account লাগবে। |
| 3 | Personal Profile | ✅ | Cover/avatar, username + `/@username` URL, bio, শিক্ষা/কর্মস্থল/শহর/নিজের এলাকা/ওয়েবসাইট, বন্ধু/ফলোয়ার আসল সংখ্যা, featured/pinned পোস্ট, tabs (সব/ছবি/রিলস/ভিডিও/খবর — শুধু সেই type), follow/friend/block/report। |
| 4 | News Feed | ✅ | Feed tabs (সব/বন্ধু/ফলো/সর্বশেষ), composer, **polls** (তৈরি/ভোট/ফলাফল %), feeling, check-in, রঙিন background পোস্ট, **drafts + scheduled** (সময় হলে feed load-এ প্রকাশ), edit/delete/pin/hide/snooze, copy link, mentions (@username → notification)। |
| 5 | Reactions & Comments | ✅ | ৭ reaction, comment replies/reactions/edit/delete, **image/GIF comment + emoji picker**, share to feed/group/page/messenger, mentions। |
| 6 | Stories | 🟡 | ছবি/ভিডিও/**রঙিন টেক্সট**, ২৪ঘণ্টা expiry, close friends, replies, reactions, viewers, archive, highlights, **sticker/emoji overlay, question, poll story + vote, music label** ✅। ⚙️ licensed music/effects — licence লাগবে। |
| 7 | Reels | 🟡 | শুধু reel, vertical player, upload, follow, speed, drafts/scheduled, **SD/HD quality switcher, .vtt captions, trim, cover, remix** ✅। ⚙️ transcoding/adaptive streaming/recommendation infra, licensed music। |
| 8 | Video Watch | 🟡 | শুধু video, watch history/continue, playlists, **trending (আসল views), channel subscriptions, quality/captions/trim/cover/remix, live room (chat + আসল viewer count + নিজের ক্যামেরা preview), **chat pin/delete, slow mode, live reactions, scheduled live** ✅। ⚙️ আসল live broadcast + transcoding — streaming server। |
| 9 | Messenger | 🟡 | 1-1/group, SSE real-time, image/**voice/file/sticker/GIF** messages, reactions, reply/edit/unsend/**forward**, archive/mute, search, presence, disappearing, **message requests, client-side AES-GCM encrypted option** ✅। ⚙️ screen sharing — WebRTC/TURN service (WebRTC audio/video call signalling (SSE offer/answer/ICE, STUN, call history, missed-call notification) ✅ — media আসল ফোনে পরীক্ষা বাকি, কিছু network-এ TURN ⚙️। |
| 10 | Friends | ✅ | Request/accept/reject, **suggested (mutual-friend ভিত্তিক) + mutual count**, follow/unfollow, unfriend, restricted list, block। |
| 11 | Groups | ✅ | Public/**private (join request+approve)**/**hidden**, invites, rules, announcement, member roles (admin/moderator), content approval queue, group posts। |
| 12 | Pages | ✅ | তৈরি, username, follow, **roles (admin/editor/moderator, username দিয়ে)**, editor post-as-page, **insights** (আসল counts)। |
| 13 | Marketplace | 🟡 | Listing, category/location filter, favorites, cart/checkout, reviews/rating, seller dashboard, **product video, inventory/quantity + sold-out, shop page, order status workflow, refund request records** ✅। ⚙️ payment gateway/shipping — provider+KYC। |
| 14 | Events | ✅ | তৈরি, going/interested/declined + আসল counts, invite friends, discussion comments, reminder notification। ⚙️ ticketing — payment লাগবে। |
| 15 | Gaming | ✅ | Snake + **Quiz** (দুটোই খেলার মতো), leaderboard (game অনুযায়ী), player stats। |
| 16 | Creator Economy | ✅ | Dashboard আসল stats, **analytics (followers by day, top posts), content calendar (scheduled/drafts), eligibility checklist, application। **প্রফেশনাল মোড** (প্রোফাইল … → সুবিধার পর্দা → Turn on, সার্ভারে সংরক্ষিত) + **প্রফেশনাল ড্যাশবোর্ড** প্রোফাইল ও পেজ দুটোতেই: পরিচয় কার্ড, Your tools (Insights/Monetisation/Content/Audience/Community), তারিখ পিলসহ মেট্রিক কার্ড (আসল DB সংখ্যা), সেরা কনটেন্ট, প্রোগ্রাম কার্ড + যোগ্যতা চেকলিস্ট (আসল অগ্রগতি) + ৳০ পেআউট কার্ড। |
| 17 | Monetization | ⚙️ | Verified-only ledger (০ থেকে), payout রেকর্ড, **eligibility checker (আসল criteria progress), payout settings + tax/KYC form records, wallet (ledger থেকে)** ✅ কাঠামো। আসল আয়/পেআউট: ⚙️ payment provider + bank/mobile-banking + KYC যাচাই। |
| 18 | Advertising | 🟡 | Campaign/ad CRUD, preview, আসল impression/click/CTR, approval, **carousel ads, story/reels placement, audience targeting (বয়স/লিঙ্গ/এলাকা/আগ্রহ) + matching, budget pacing, invoice (আসল spend ০)** ✅। Activation payment config ছাড়া blocked — আসল delivery/spend ⚙️ payment। |
| 19 | Business Suite | ✅ | Business account, **unified inbox** (order/ticket/page/group), **team members + roles**, pages/products, ads/marketplace লিংক। |
| 20 | Payments | ⚙️ | Stripe/bKash structure, env config, transactions, intent=`config_required` (fake-confirm নয়) ✅ কাঠামো। চালু: ⚙️ Stripe/bKash merchant + KYC। |
| 21 | Notifications | 🟡 | আসল action থেকে, unread, mark-all-read, per-type preferences, **Web Push subscribe/unsubscribe (local VAPID + service worker), email preferences** ✅। ⚙️ push পাঠানো (HTTPS hosting + push service), email পাঠানো (SMTP/provider)। |
| 22 | Search & Discovery | ✅ | Typed search (বিভাগে শুধু সেই type), **search history, suggestions, hashtag search, trending hashtags (আসল পোস্ট থেকে)**। |
| 23 | Memories & Saved | ✅ | Save/unsave, **collections, search saved, on-this-day memories**। |
| 24 | Settings & Privacy | ✅ | Visibility/audience, ভাষা/থিম, privacy checkup, ad preferences, notification preferences, 2FA/sessions, password, deactivate/delete, terms/privacy/standards (বাংলা), connected apps সৎ config-required। |
| 25 | Trust, Safety & Moderation | ✅ | Report, block, moderation queue, **appeals (আপিল→admin সিদ্ধান্ত, overturn-এ content ফেরত), account strikes**, community standards, spam heuristics → moderation queue। |
| 26 | Admin Control Center | ✅ | **Granular roles** (super/platform/finance/monetization/ads/moderator/support/technical) + permission checks, stats incl. **DAU/MAU/new registrations**, user management, **verification queue, appeals queue, strikes**, creator/payout/earnings, audit logs। |
| 27 | Customer Support | ✅ | **Help center search**, ticket/reply/close, **assignment + status**, my-reports + appeal। |
| 28 | AI & Intelligence | 🟡 | Local assistant, caption suggestion, spam heuristics, **recommendations (আসল activity থেকে), feed ranking toggle (সর্বশেষ/প্রস্তাবিত), creator/business insights summary** ✅। ⚙️ Gemini key ছাড়া অনুবাদ/বড় AI config-required। |
| 29 | Backend Architecture | ✅ | REST API, auth+RBAC, validation, parameterized SQL, rate limit, security headers, upload checks, audit log, SSE। ⚙️ Redis/queues/CDN scale-এর জন্য পরে। |
| 30 | Database | ✅ | SQLite runtime (**99 tables** Phase 5) + `db/schema.postgres.sql` mirror (99 CREATE TABLE), indexes, idempotent migrations (পুরনো DB reopen করে যাচাই)। Live PostgreSQL-এ চালানো হয়নি (মেশিনে নেই)। |
| 31 | Performance & Security | 🟡 | Scrypt, TOTP, sessions, XSS/SQLi protection, upload checks, rate limit, **PWA manifest + service worker offline shell, client image compression, lazy loading, CSRF (Bearer-only, cookie-only 401 পরীক্ষিত), backup script (VACUUM INTO + integrity ok), load test (~585 req/s local)** ✅। ⚙️ CDN/transcoding/HTTPS — hosting deploy-এর সময়। |
| 32 | Frontend & Final Delivery | 🟡 | সব screen navigable, **explore, live, fundraisers (donate-intent config-required, raised ৳০), favorites, contacts, birthdays, keyboard shortcuts, tooltips, PWA install**; phone/tablet/desktop পরীক্ষিত; zip/README/TEST-REPORT ✅। ⚙️ Public deployment বাকি (hosting সিদ্ধান্ত owner-এর)। |

## সারাংশ (৩২ মডিউল)

- ✅ Completed + tested: **19** (1, 3, 4, 5, 10, 11, 12, 14, 15, 16, 19, 22, 23, 24, 25, 26, 27, 29, 30)
- 🟡 Partial (আসল core চালু, বাকি উপরে লেখা): **11** (2, 6, 7, 8, 9, 13, 18, 21, 28, 31, 32)
- ⚙️ Awaiting external configuration (মূল অংশ): **2** (17, 20)
- ⚙️ Sub-feature বাকি, কারণসহ: email পাঠানো (SMTP) + phone/OTP + Google/Apple
  + passkeys (provider account), licensed music/effects (licence),
  transcoding/live broadcast (streaming server), calls/screen-share
  (WebRTC/TURN), push পাঠানো (HTTPS hosting), payment/shipping/ticketing/
  fundraiser টাকা (merchant+KYC), Gemini key, CDN/Redis/queues + public
  hosting (deploy সিদ্ধান্ত)। কোনোটাই যুক্ত বলে দাবি নয়।

## Owner-extra (সবসময় থাকবে)

- **খবর আপলোড** আলাদা: শিরোনাম/ক্যাটাগরি/জায়গা/বিস্তারিত/ছবি; খবর শুধু খবরে।
  Phase 5: ১২ ক্যাটাগরি (জাতীয়/সীমান্ত/কক্সবাজার/টেকনাফ/উখিয়া/খেলা/বিনোদন/
  আন্তর্জাতিক/অর্থনীতি/শিক্ষা/স্বাস্থ্য/অন্যান্য) আসল count সহ, breaking ticker
  (pinned আগে), আজকের খবর (শুধু আজকের Dhaka তারিখ, খালি হলে সৎ empty),
  সবচেয়ে পড়া (আসল views), সম্পর্কিত খবর, 🔊 শুনুন (speechSynthesis বাংলা),
  share text-এ ফেসবুক ফলো লাইন।
- **সেবা ও তথ্য** (অ্যাপের ভেতরে): নামাজের সময় স্থানীয় solar-math হিসাব
  (কক্সবাজার default, GPS অপশন; Fajr 18°/Isha 17°), আবহাওয়া Open-Meteo ফ্রি
  API, বাংলাদেশ + পাঠকের দেশের ঘড়ি, USD/BDT ফ্রি source (না পেলে সৎ
  unavailable, ভুয়া দর নয়), জরুরি নম্বর (999/102/333/109/106), রক্তদাতা
  তালিকা, চাকরির বোর্ড, স্থানীয় ব্যবসা ডিরেক্টরি + রিভিউ।
- **Phase 5 আরও:** WebRTC কল, i18n 52 key × বাংলা/English/العربية (মূল UI),
  accessibility (font size/reduce-motion/high-contrast/data-saver),
  creator post-insights/best-time/bulk-schedule/cross-post, business
  customers + catalog CSV import, keyword filter + comment approval +
  age-gate (18+), login rate-limit guard (হিসাব/CAPTCHA নেই — মালিকের নির্দেশ 2026-12-23; ১০ বার ভুল হলে ১৫ মিনিট বিরতি), impersonation report,
  people/nearby search, share link-card (QR encoder নেই — সৎভাবে বলা),
  admin platform config (নাম/tagline/registration/maintenance/announcement
  — সত্যি কাজ করে), health page, users/content CSV export।
- **সেবা ঘর / বইঘর** → https://jago-simanto.web.app (labelled external)।
- **ফেসবুক ফলো** → https://www.facebook.com/JagoSimanto
- নিয়ম: যেই অপশন, সেই অপশনের জিনিসই — খালি থাকলে সৎ empty state।
- **Phase 6 (owner-approved list):** 🎙 অডিও রুম (speaker/listener, হাত তোলা,
  রুম চ্যাট; কণ্ঠ সম্প্রচার hosting/TURN-এর অপেক্ষায় সৎ নোট) + পডকাস্ট
  (আপলোড/শোনা/subscribe); 📺 লাইভ টিভি ৯টি (official YouTube /live লিংক,
  external labelled) + রেডিও ৪টি stream (বিদ্যমান সাইটের তালিকা থেকে),
  পছন্দ + admin channel ব্যবস্থাপনা; 📚 **বইঘর ভেতরে: মালিকের ৬৫/৬৫ বই,
  ৪৪৬/৪৪৬ অধ্যায়** exact title/text আমদানি, খোঁজা/বিভাগ/পড়া/শোনা/
  bookmark/download; 🗞 ই-পেপার (তারিখ অনুযায়ী প্রথম পাতা + archive + print);
  🕵️ গোপন খবর বাক্স (অ্যাকাউন্ট ছাড়া, শুধু IP hash, কোড দিয়ে অবস্থা);
  🧑‍💼 সাংবাদিক ডেস্ক (আবেদন/অনুমোদন, খবর জমা→সম্পাদক অনুমোদনে প্রকাশ,
  প্রেস কার্ড QR সহ); 🎨 ছবি এডিটর (filter/rotate/crop/লেখা/স্টিকার, পোস্ট)
  + 🎬 ভিডিও এডিটর lite (trim/overlay/cover, non-destructive সৎ নোট);
  ❓ প্রশ্ন-উত্তর (ভোট/সেরা উত্তর) + 🗣 ফোরাম (৫ বিভাগ); 🌾 কৃষি বাজারদর
  (উৎস labelled, ভুয়া দর নয়), পরীক্ষার ফল ৮টি official লিংক, বাস-ফেরি সময়;
  🗓 ক্যালেন্ডার+reminder, 📝 নোট; 🧠 কুইজ (সময়সহ, leaderboard, daily);
  📷 নিজস্ব QR encoder (বাইরের API নয়, decoder দিয়ে যাচাই করা)।
  DB 125 tables। Checklist অপরিবর্তিত: ✅19 / 🟡11 / ⚙️2 — বাকি সব বাইরের
  সেবার অপেক্ষায় (hosting/TURN/SMTP/OTP/merchant+KYC/Gemini)।
- **Phase 7 (দ্বিতীয় অনুমোদিত তালিকা):** 🤖 **জাগো সীমান্ত চ্যাট** ভেতরে
  (খবর/আজকের খবর/এলাকার খবর কার্ডসহ, নামাজ, আবহাওয়া, তারিখ, সেবা খোঁজা,
  বই শুধু বই বললে, গণিত; Gemini key থাকলে Gemini, নইলে সৎ local উত্তর);
  🏛 **সেবা ঘর ভেতরে: ২৬১/২৬১ সেবা, ১৩ টুল + বইঘর = ১৪**
  (বিদ্যমান সাইট থেকে exact আমদানি; ব্যাজ অটো আপডেট ১৮৪ / খবরভিত্তিক ৫৯ /
  নিজেদের লেখা ১৮; ২৭ সরকারি সেবায় official লিংক + Google fallback);
  🕌 ইসলামিক (১১৪ সূরার তালিকা, ফাতিহা + শেষ ১০ সূরার আরবি পাঠ + বাংলা অর্থ,
  হাদিস ১৪ উৎসসহ, দোয়া ১৪, তসবিহ, যাকাত হিসাব, রমজান সেহরি-ইফতার, হজ
  গাইড সংক্ষেপ, কিবলা কম্পাস GPS/কক্সবাজার ২৮০° fallback সৎ নোটসহ);
  🎓 শিক্ষা (কোর্স/পাঠ/অগ্রগতি, ইংরেজি word-of-day + ৩৮ শব্দ flashcard +
  ৬ পাঠ, শিশুদের অক্ষর-সংখ্যা শুনুন, টাইপিং WPM); 🏥 ডাক্তার/আইনি
  অ্যাপয়েন্টমেন্ট, টিউশন; 🍔 খাবারের দোকান-মেনু-অর্ডার-ইচ্ছা (টাকা নেওয়া হয়
  না), হোটেল, টিকিট official লিংক; 🔍 হারানো-পাওয়া, ক্লাসিফাইড,
  স্বেচ্ছাসেবী; 🗺 কাছের জায়গা (মসজিদ/হাসপাতাল/স্কুল/বাজার, OSM লিংক,
  দূরত্ব); 🌦 আবহাওয়া সতর্কতা (Open-Meteo, সৎ), দুর্যোগ গাইড;
  💰 আয়-খরচ হিসাব + সঞ্চয়ের লক্ষ্য + EMI হিসাব; 📰 ফ্যাক্ট-চেক
  (দাবি জমা, সম্পাদকের রায় সত্য/মিথ্যা/বিভ্রান্তিকর); 🌐 পোস্ট অনুবাদ
  bn/en/ar (Gemini → MyMemory free → সৎ unavailable, cacheসহ);
  📱 android/ Capacitor + TWA config + বাংলা নির্দেশনা (APK বানানো হয়নি —
  আসল HTTPS ডোমেইন ছাড়া অর্থহীন; PWA ইনস্টল আগেই আছে)।
  DB 142 tables। Checklist অপরিবর্তিত: ✅19 / 🟡11 / ⚙️2।
- **Phase 8 (তৃতীয় অনুমোদিত তালিকা):** 🖼 পোস্টার মেকার (ছবি+শিরোনাম+তারিখ+ঈগল লোগো+ট্যাগলাইন,
  1:1/9:16/16:9, PNG ডাউনলোড, ফিডে পোস্ট); 🪪 পাসপোর্ট সাইজ ছবি (35×45, ৮ কপির শিট);
  📄 সিভি বিল্ডার (ছাপানো/PDF, সেভ); 🆔 আইডি কার্ড ডিজাইন (QR সহ, সরকারি কার্ড নয় নোট);
  📕 PDF টুল (ছবি→PDF নিজস্ব generator; merge/split pdf-lib MIT, lazy-load);
  🎤 কণ্ঠে লেখা (bn-BD, না থাকলে সৎ fallback) + শুনুন; 🏏 খেলার মাঠ (admin ম্যাচ/ফলাফল,
  ভবিষ্যদ্বাণী ভোট, পছন্দের দল, official live-score বাইরের লিংক — ভুয়া স্কোর নয়);
  🕌 মসজিদ ও জামাতের সময় (ব্যবহারকারী জমা, উৎস labelled); 🚑 জরুরি নম্বর
  (৮টি জাতীয় হেল্পলাইন seed: 999/102/333/109/1098/106/16263/16430; এলাকার নম্বর
  শুধু ব্যবহারকারী জমা, বানানো নয়); 🏠 বাসা ভাড়া/জমি/গাড়ি তালিকা;
  💍 বিয়ের বায়োডাটা (১৮+ যাচাই, মোবাইল লুকানো — আগ্রহ গ্রহণে দেখা যায়);
  🌊 জোয়ার-ভাটা আনুমানিক হিসাব (টেকনাফ/কক্সবাজার, BIWTA অফিসিয়াল লিংক) + নৌকার তথ্য;
  🏖 ভ্রমণ গাইড (৬টি পরিচিত স্থান seed, রিভিউ, ভ্রমণ পরিকল্পনা);
  🤝 এনজিও/ইউনিয়ন পরিষদ ডিরেক্টরি (জাতীয় হেল্পলাইন seed, বাকি ব্যবহারকারী জমা);
  🏅 পয়েন্ট-ব্যাজ (আসল কাজ থেকে live হিসাব, ৭ ব্যাজ, ৬ লেভেল, leaderboard —
  টাকার মূল্য নেই স্পষ্ট নোট); 📸 ছবি প্রতিযোগিতা/প্রতিভা ভোট (আসল ভোটে বিজয়ী);
  🎵 গান (নিজের আপলোড, প্লেলিস্ট, queue/shuffle/repeat, কপিরাইট নোট);
  ✏️ আঁকার বোর্ড + 📝 ডকুমেন্ট (তৈরি/শেয়ার/ছাপানো)।
  DB 165 tables। Checklist অপরিবর্তিত: ✅19 / 🟡11 / ⚙️2।
- **Phase 9 (চতুর্থ অনুমোদিত তালিকা):** 🧾 দোকান POS (পণ্য/মজুত/বিক্রি/বাকি খাতা/রসিদ/
  দিন-মাসের সারাংশ — শুধু নিজের দোকান, অ্যাডমিনও অন্যেরটা দেখতে পারে না);
  🛵 ডেলিভারি (রাইডার/অর্ডার/claim-assign/অবস্থা/ট্র্যাকিং কোড — পাবলিক ট্র্যাকে মোবাইল
  নম্বর দেখায় না); 🔧 বাসার সেবা বুকিং + রিভিউ; 💼 ফ্রিল্যান্সিং (gig/proposal/জমা/
  সম্পন্ন — পেমেন্ট config-required সৎ নোট); 🏫 স্কুল-মাদ্রাসা-কোচিং (ক্লাস/ছাত্র/
  হাজিরা/ফলাফল/ফি — বিস্তারিত শুধু মালিকের); 📝 অনলাইন MCQ (সার্ভার-ঘড়ি timer,
  one-attempt, অটো ফলাফল, মেধা তালিকা, উত্তর লুকানো); 🏆 টুর্নামেন্ট (দল/ম্যাচ/
  ফলাফল/পয়েন্ট টেবিল অটো: জয় ৩ ড্র ১); ♟ দাবা (পূর্ণ বৈধ চাল: ক্যাসলিং, en-passant,
  প্রমোশন, চেক/চেকমেট — সহজ কম্পিউটার, সৎ নোট) + লুডু সরলীকৃত (সার্ভার ছক্কা,
  বন্ধুর সঙ্গে turn-based + notification); 🎬 ওয়াচ পার্টি (হোস্ট play/pause/seek
  sync SSE+polling, চ্যাট); 🖼 মিম/স্টিকার/কোলাজ মেকার (download/ফিডে পোস্ট);
  💌 ডিজিটাল দাওয়াত কার্ড + public RSVP; 🏅 সার্টিফিকেট + verify কোড;
  💊 ওষুধ রিমাইন্ডার + শিশুর টিকা (BD EPI ১৪ ডোজের সময়সূচি, জন্মতারিখ থেকে
  তারিখ হিসাব, "কেন্দ্রে যাচাই করুন" নোট); 📂 কাগজপত্র ভল্ট (private, মেয়াদ
  রিমাইন্ডার — ফাইল শুধু মালিকের, অ্যাডমিনও 403); 🌾 কৃষি পরামর্শ (নিজের লেখা
  ৮ গাইড labelled + প্রশ্ন-উত্তর); 📈 বাজারদরের গ্রাফ (আসল রেকর্ড থেকে), সোনার দর
  (শুধু staff-এর হাতে-লেখা entry labelled + অফিসিয়াল বাইরের লিংক, বানানো দর নয়),
  রেমিট্যান্স হিসাব (আনুমানিক labelled); 🚗 ড্রাইভিং কুইজ ১২ প্রশ্ন (উত্তর সার্ভারে) +
  গাড়ির কাগজের মেয়াদ রিমাইন্ডার; 👨‍👩‍👧 বংশতালিকা (private, গাছের আকারে);
  🏘 গ্রামের ডিরেক্টরি (ব্যবহারকারী জমা labelled)।
  DB 205 tables। Checklist অপরিবর্তিত: ✅19 / 🟡11 / ⚙️2।
- **Phase 10 (পঞ্চম অনুমোদিত তালিকা):** 🗓 বাংলা-হিজরি ক্যালেন্ডার (সংশোধিত
  বাংলাদেশি পঞ্জিকা: ২০২৬-০৪-১৪ = ১ বৈশাখ ১৪৩৩ যাচাই করা; হিজরি tabular
  হিসাব, চাঁদ দেখায় ±১ দিন হতে পারে বলে আনুমানিক labelled; মাসের grid,
  রমজান/ঈদ countdown আনুমানিক, গুরুত্বপূর্ণ দিন); 💌 শুভেচ্ছা কার্ড মেকার
  (ঈদ/জন্মদিন/বৈশাখসহ template, canvas PNG, ফিডে পোস্ট); 📷 ডকুমেন্ট
  স্ক্যানার (contrast enhance, PNG/PDF) + QR/বারকোড স্ক্যানার (BarcodeDetector
  থাকলে, না থাকলে সৎ fallback + হাতে কোড; পণ্যের ডাটাবেস নেই বলে lookup
  সৎভাবে found:false); 🧮 টুলস (ক্যালকুলেটর, বয়স, BMI, শতকরা, তারিখের
  ব্যবধান, একক রূপান্তর — জমি শতাংশ/কাঠা/বিঘা/একরসহ, ১ বিঘা = ৩৩.০৫
  শতাংশ যাচাই); 📊 স্প্রেডশিট lite (formula =SUM/AVG/A1+B2, save, share code,
  CSV export — কোড ছাড়া অন্যের শিট 403); 📝 ফর্ম/জরিপ builder (public code-এ
  জমা, উত্তর শুধু মালিকের — অ্যাডমিনও 403); ✍️ পিটিশন (আসল সই সংখ্যা,
  একবার সই); ✅ টুডু, অভ্যাস tracker (streak), পড়ার পোমোডোরো টাইমার;
  💪 ফিটনেস (পানি/ঘুম/মেজাজ/ওজন — সম্পূর্ণ ব্যক্তিগত, অ্যাডমিনও দেখে না);
  🕌 মসজিদ/ক্লাব/সমিতির হিসাব (কোষাধ্যক্ষ লেখে, সদস্যরা স্বচ্ছভাবে দেখে,
  অ-সদস্য অ্যাডমিনও 403, বাকি/dues, মাসের report); 👥 কর্মচারী হাজিরা-বেতন
  + ক্রেতা CRM (ব্যক্তিগত); 🔨 নিলাম (আসল ডাক, increment নিয়ম, নিজেরটায়
  ডাক নয়, সময় শেষে বিজয়ী), দলবেঁধে কেনা, কুপন (একবার redeem); 🎟 রেফারেল
  পয়েন্ট (দুজনেই +৫০, টাকার মূল্য নেই labelled) + দোকানের লয়ালটি কার্ড
  (stamp শুধু দোকান-মালিক, ১০-এ reward); 🧩 সুডোকু/বাংলা শব্দ/মেমোরি/
  গণিত যুদ্ধ + leaderboard; 🎨 ওয়ালপেপার মেকার, রিংটোন/অডিও এডিটর
  (trim/volume/fade, WAV export); 📚 নিজের ই-বই প্রকাশ (অধ্যায়, reader),
  কৌতুক/প্রবাদ/কমিক (নিজস্ব প্রবাদ seed labelled); 🌍 বিদেশে চাকরির বোর্ড
  (ব্যবহারকারী জমা labelled) + পাসপোর্ট/ভিসা সরকারি গাইড লিংক; 📰 নিউজলেটার
  (subscribe dedupe, staff compose সর্বশেষ খবর থেকে, পাঠানো SMTP ছাড়া
  config_required — ভুয়া sent নয়), RSS `/rss.xml`, sitemap `/sitemap.xml`,
  robots, পোস্টে OG meta; 📥 অফলাইন সেভ তালিকা (নিজের) + downloads manager।
  DB 243 tables। Checklist অপরিবর্তিত: ✅19 / 🟡11 / ⚙️2।
- **Phase 11 (ষষ্ঠ অনুমোদিত তালিকা):** 🎬 নিউজ স্টুডিও (টেলিপ্রম্পটার
  স্ক্রিপ্ট সেভ/অটো-স্ক্রল/গতি/আকার/আয়না, ক্যামেরা + গ্রিন-স্ক্রিন chroma-key
  canvas, MediaRecorder রেকর্ড-ডাউনলোড; ক্যামেরা/HTTPS না থাকলে সৎ বার্তা);
  🖼 থাম্বনেইল (1280×720)/লোগো/ভিজিটিং কার্ড মেকার (canvas PNG, সেভ, ফিডে
  পোস্ট); ✉️ চিঠি-দরখাস্ত মেকার (ছুটি/অভিযোগ/সরকারি/প্রত্যয়ন টেমপ্লেট,
  ঘর পূরণ, ছাপা/ডাউনলোড, খসড়া); 📜 চুক্তিপত্র টেমপ্লেট (আইনি পরামর্শ নয়
  disclaimer) + ফারায়েজ হিসাব (স্বামী/স্ত্রী/বাবা-মা/ছেলে-মেয়ে ২:১, awl/radd/
  umariyyah, শিক্ষামূলক labelled); 🕌 নামাজ ট্র্যাকার (৫ ওয়াক্ত, streak),
  কুরআন খতম পরিকল্পনা (৬০৪ পৃষ্ঠা, অগ্রগতি), সকাল-সন্ধ্যার যিকির (৬+৬,
  উৎসসহ, ট্যাপ-কাউন্টার), জানাজার ঘোষণা; 🐄 কোরবানির ভাগ বুকিং (বেশি
  বুকিং 409, টাকা লেনদেন হয় না labelled) + হজ/উমরাহ প্যাকেজ (এজেন্সি-জমা
  labelled); 🍽 রেস্টুরেন্ট QR মেনু (কোডে পাবলিক মেনু, টেবিল বুকিং);
  🏥 ক্লিনিক সিরিয়াল টোকেন (কিউতে অন্যরা শুধু সংখ্যা দেখে, রোগীর নাম নয়),
  ফার্মেসি অর্ডার (প্রেসক্রিপশন শুধু মালিক + ফার্মাসিস্ট + অ্যাডমিন, অন্য user
  403); 🚨 SOS (জরুরি যোগাযোগ, লোকেশনসহ সতর্কবার্তা + আসল মেসেজ রেকর্ড,
  শুধু বাছাই করা যোগাযোগই দেখে — অ্যাডমিনও 403, 999-এর বিকল্প নয় note);
  🗺 এলাকার সমস্যা রিপোর্ট (ছবি/এলাকা/বিভাগ, আপভোট একবার, staff অবস্থা);
  🐟 মাছ/শুঁটকি/নৌকা তালিকা + লবণ চাষসহ ৫টি নিজের লেখা গাইড;
  🎹 হারমোনিয়াম (WebAudio সা রে গা মা), কারাওকে (নিজের অডিও + কথা স্ক্রল),
  কণ্ঠ রেকর্ডার, মিটিং নোট, মুখে-বলে-লেখা (না থাকলে সৎ fallback);
  🧠 মাইন্ড ম্যাপ, কানবান বোর্ড (করব/চলছে/হয়ে গেছে), দামের লেবেল (আসল
  EAN-13 বারকোড, ছাপার পাতা); ♿ প্রতিবন্ধী সেবা ডিরেক্টরি (জাতীয়
  হেল্পলাইন seed labelled + ব্যবহারকারী জমা), ইশারা ভাষার ১৪টি মৌলিক পাঠ
  (labelled basic), অডিও বই (আসল বইঘরের বই থেকে, TTS সৎ note)।
  DB 274 tables। Checklist অপরিবর্তিত: ✅19 / 🟡11 / ⚙️2।

## Deployment status (2026-12-23)
Prepared for **Render free** hosting (no card): Dockerfile, render.yaml,
DEPLOY-BN.md, deploy/render/ 3-file bundle. Hugging Face Docker Spaces
require paid PRO to create, so that route is parked in deploy/huggingface/.
Free disk is ephemeral — data can reset on restart; persistent DB/storage
still ⚙️ awaiting external configuration. Not deployed yet (owner sign-in
needed). Checklist unchanged: ✅19 / 🟡11 / ⚙️2.

- **Facebook cross-post + Page import + external search:** per-upload
  switch "📘 ফেসবুক পেজেও যাবে" (post/photo/video/reel/news forms,
  remembered per device; captured on the record at upload time —
  staff-only, public audience only), outbox ledger
  (fb_status pending/posted/failed, fb_post_id, fb_error, attempts,
  timestamps; worker every 60s + after publish; dedupe by fb_post_id,
  backoff retry cap 8). Graph API posting via env `FB_PAGE_ID` +
  `FB_PAGE_ACCESS_TOKEN` only (photo/video when a public media URL
  exists, else text+link); **⚙️ config-required: token not set yet —
  items stay honestly pending, nothing marked posted without a real
  Graph post id.** Admin panel "📘 ফেসবুক অটো-পোস্ট" (configured
  yes/no, counts, list, FB link, retry, import button). Own-Page
  import (posts→feed/photo, videos→video section, labelled
  "📘 ফেসবুক পেজ থেকে", dedupe by fb id, own cross-posts not echoed).
  Search: external Bengali news (Google News RSS, cached, labelled
  "🌐 বাইরের খবর", image only if feed provides) after local results;
  pasted Facebook link renders embed card in search and posts.
  "👍 জাগো সীমান্ত ফেসবুক ফলো করুন" on imported/video items.
  Setup: FACEBOOK-SETUP-BN.md. Tests 426 passed, 0 failed.

- **Enhanced search (সেবা/বই/ওয়েব/ভিডিও):** one search bar, grouped
  labelled results with counts, local first — 🛎 সেবা (all 261 সেবা ঘর
  services + 14 tools searched by Bengali/English name/keywords, e.g.
  passport→পাসপোর্ট; each result has "🔗 সরাসরি সাইটে যান" when a real
  official/main link exists in service data, else honest "সরাসরি
  অফিসিয়াল সাইট নেই" + in-app open + Google fallback), 📚 বইঘরের বই
  (65 books), our posts/news/people/groups/pages/products, 📺 ইউটিউব
  ভিডিও (innertube search, no key, verified live; thumbnail/channel/
  duration, opens YouTube), 🌐 বাইরের খবর (Google News RSS), 🔎 ওয়েব
  থেকে (Brave web results, Wikipedia bn/en fallback; title/snippet/
  site/direct link, image cards first when a real image exists).
  Service-link audit: **27/261 services have a direct official/main
  link, 234/261 Google-search-only, 0 with no link** — no official URL
  was fabricated. Facebook videos: own Page import + pasted-link embed
  only (all-Facebook search is not possible). External fetches cached
  10 min, time-boxed, fail honest-empty; SEARCH_EXTERNAL=off disables.
  Tests 435 passed, 0 failed. Not deployed yet (folded into the same
  bundle as the Facebook cross-post build — one deploy).

- **Unified multi-platform spread (2026-12-23, owner: "বাকি সোশ্যালের
  সিস্টেম বানানো শুরু করো" + all platforms together, one system):**
  one switch list per upload (only platforms fitting content type —
  Facebook/Threads/Telegram/LinkedIn all types, YouTube/TikTok
  video+reel, Instagram photo/video/reel, Pinterest photo/news),
  remembered per device, captured on the record at upload
  (`spread_platforms`). Audience (non-staff) uploads CAN request spread
  but wait in one owner approval queue (admin "🌍 বাইরে ছড়ানো — অনুমতি
  ও অবস্থা", approve/reject per item); staff skip approval; only
  approved+public items enter the outbox. One ledger `social_outbox`
  (row per post+platform: pending_approval/pending/posted/failed/
  rejected, external id/url, error, attempts, timestamps; dedupe by
  UNIQUE(post,platform)+external_id, backoff retry cap 8, admin counts
  + item list + retry + "এখন পাঠান" per platform/all). Facebook worker
  unchanged and mirrored into the unified view (fb_post_id dedupe
  intact). Caption credits uploader ("আপলোড করেছেন: <name>") + site
  link + follow line on every platform. Workers env-config only:
  YouTube Data API v3 resumable upload (YT_CLIENT_ID/SECRET/
  REFRESH_TOKEN), TikTok Content Posting PULL_FROM_URL
  (TIKTOK_ACCESS_TOKEN; unaudited = SELF_ONLY private, recorded
  honestly, TIKTOK_PRIVACY_LEVEL after audit), Instagram Graph
  container+publish (IG_USER_ID/IG_ACCESS_TOKEN), Threads container+publish, Telegram bot
  sendMessage/Photo/Video, Pinterest v5 pins, LinkedIn rest/posts
  (image upload; video as article link). **⚙️ config-required: no keys
  set for any platform yet — rows stay honestly pending "চাবি বসানো
  বাকি", nothing marked posted without a real external id.**
  Owner decision 2026-12-23: only free direct-posting doors — final list 8 free platforms (Facebook, YouTube, TikTok, Instagram, Threads, Telegram, Pinterest, LinkedIn; all free for own-brand posting, some need app review/audit + daily quotas, none need payment). X dropped (free tier ~500 posts/month write cap, usable posting needs paid tier). WhatsApp Channel + Snapchat have no public posting API — listed in
  admin/docs as "সরাসরি পাঠানোর ব্যবস্থা নেই" with reason, never faked.
  Setup: SOCIAL-SETUP-BN.md (brand accounts, per-platform key steps,
  limits: TikTok audit/private, YouTube quota ~6 uploads/day, Instagram professional account). render.yaml
  env placeholders sync:false for all new vars. API rate limit raised
  600→1200/min (test suite + real use headroom). Tests 453 passed,
  0 failed; frontend build OK. Not deployed yet.

- **Language / Reel creation / Live Producer / 200MB video
  (2026-12-23, Facebook-notes deep pass):** Settings → Language and
  region → Suggested 6 + All 107 languages alphabetical, native names,
  search, tap applies immediately (no save button), persisted in
  localStorage + profile `language`; FULL UI translation bn/en/ar/hi/ur
  (2026-12-24: all 5,287 audited hardcoded Bengali UI strings in src/
  translated in src/dicts/{en,ar,hi,ur}.json, applied live to every
  screen incl. feed chips/story/menu grid/post meta via src/translate.ts;
  user content/book/service names untranslated; brand JAGO SIMANTA always;
  localised relative time/views, RTL-safe; real URLs /posts/:id,
  /users/:id, /menu, /settings — tap post text/media opens post+comments,
  back/refresh/deep-link work), other languages selectable with honest
  English fallback
  (note on screen). Reel creation 3 steps (Add video 9:16/3–90s dashed
  box → Edit trim/text/sticker/own audio → Share caption/audience/
  schedule/Publish) with step rail + 9:16 phone preview; trim_start/
  trim_end + overlay captions stored and honoured by the player.
  Live Producer setup (title/description/audience sheet, camera preview
  + mic toggle, Go Live) with honest eligibility checklist (account
  60 days + 100 followers, real counts); private/friends live hidden
  from others and join denied; real broadcast still streaming-server
  config-required. Video upload limit 25MB → **200MB** via streamed
  raw upload (`POST /api/upload-raw`, no base64 blow-up), clear Bengali
  413 over the limit, client pre-check with the same message.
  Tests 497 passed, 0 failed; build OK. Not deployed yet.

## মেনুতে দুই টুল (মালিকের নিয়ম, 2026-12-24)
বাড়তি সার্ভিস শুধু মেনু (☰) থেকে: ঠিক **দুটি টুল কার্ড** — 📚 **বইঘর**
(৬৫ বই) ও 🛎 **সেবা ঘর** (২৬১ সেবা + বাকি সব বাড়তি সার্ভিস সেবা ঘরের
ভিতরে ৮ ক্যাটাগরিতে: খবর ও মিডিয়া, ইসলামিক ও দ্বীন, শিক্ষা, স্বাস্থ্য ও
সাহায্য, কাজ ও টাকা-পয়সা, এলাকা ও ভ্রমণ, টুলস ও দরকারি, বিনোদন ও খেলা)।
হোম/ফিড/হেডার/মেনু শর্টকাটে ছড়ানো বাড়তি এন্ট্রি নেই; মেনু শর্টকাটে শুধু
Facebook-ধাঁচের আইটেম। খবর বিভাগ ও কম্পোজারে খবর আপলোড আগের মতোই।
মেনু শর্টকাট এখন শুধু Facebook-ধাঁচের ১৩টি: বন্ধু, স্মৃতি, সেভ করা, গ্রুপ,
ভিডিও, মার্কেটপ্লেস, ফিড, ইভেন্ট, পেজ, রিলস, বন্ধু খুঁজুন, অ্যাডস ম্যানেজার,
গেম — তার উপরে ঠিক দুটি টুল কার্ড (বইঘর/সেবা ঘর)। খবর, লাইভ, এক্সপ্লোর,
ক্রিয়েটর, বিজনেস, অর্ডার, AI, পছন্দের, কল ইতিহাস, তহবিল, ছবি, স্টোরিসহ
বাকি সব বাড়তি সার্ভিস সেবা ঘরের ক্যাটাগরির ভিতরে।
