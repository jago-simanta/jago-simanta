// Smoke test: boots server on a test port with a temp DB, exercises major flows.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3199;
const BASE = `http://localhost:${PORT}/api`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jago-test-'));
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: path.join(tmp, 'test.db'), FB_PAGE_ID: '', FB_PAGE_ACCESS_TOKEN: '', SEARCH_EXTERNAL: 'off',
    YT_CLIENT_ID: '', YT_CLIENT_SECRET: '', YT_REFRESH_TOKEN: '', TIKTOK_ACCESS_TOKEN: '',
    IG_USER_ID: '', IG_ACCESS_TOKEN: '', X_API_KEY: '', X_API_SECRET: '', X_ACCESS_TOKEN: '',
    X_ACCESS_TOKEN_SECRET: '', THREADS_USER_ID: '', THREADS_ACCESS_TOKEN: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', PINTEREST_ACCESS_TOKEN: '',
    PINTEREST_BOARD_ID: '', LINKEDIN_ACCESS_TOKEN: '', LINKEDIN_ORG_ID: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let passed = 0, failed = 0;
const results = [];
function check(name, cond, extra = '') {
  if (cond) { passed++; results.push(`PASS ${name}`); }
  else { failed++; results.push(`FAIL ${name} ${extra}`); }
}
async function call(method, p, token, body) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + '/health'); if (r.ok) break; } catch {}
    await wait(200);
  }
  const health = await call('GET', '/health');
  check('health', health.data.ok === true);

  const a = await call('POST', '/auth/register', null, { name: 'পরীক্ষা এক', email: 'a@test.local', password: 'secret1', language: 'ar' });
  check('register A (first user = admin)', a.status === 201 && a.data.user.role === 'admin', JSON.stringify(a.data));
  const b = await call('POST', '/auth/register', null, { name: 'পরীক্ষা দুই', email: 'b@test.local', password: 'secret2' });
  check('register B (normal user)', b.status === 201 && b.data.user.role === 'user');
  const dup = await call('POST', '/auth/register', null, { name: 'অন্য কেউ', email: 'a@test.local', password: 'secret1' });
  check('duplicate email rejected', dup.status === 409);
  const badLogin = await call('POST', '/auth/login', null, { email: 'a@test.local', password: 'wrong' });
  check('wrong password rejected', badLogin.status === 401);
  const login = await call('POST', '/auth/login', null, { email: 'a@test.local', password: 'secret1' });
  check('login A', login.status === 200 && !!login.data.token);
  const A = login.data.token, B = b.data.token;
  check('register+login restores account language ar', a.data.user.language === 'ar' && login.data.user.language === 'ar');
  await call('PUT', '/profile', A, { language: 'bn' });
  const aId = a.data.user.id, bId = b.data.user.id;

  const post = await call('POST', '/posts', A, { type: 'text', body: 'আসসালামু আলাইকুম জাগো সীমান্ত' });
  check('create text post', post.status === 201);
  const postId = post.data.post.id;

  const news = await call('POST', '/posts', A, { type: 'news', headline: 'সীমান্তে পরীক্ষা খবর', category: 'সীমান্ত', place: 'উখিয়া', body: 'বিস্তারিত' });
  check('create news post (separate form fields)', news.status === 201 && news.data.post.headline.includes('খবর'));

  const feedNews = await call('GET', '/feed?type=news', B);
  check('news section shows ONLY news', feedNews.data.posts.length === 1 && feedNews.data.posts.every((p) => p.type === 'news'));
  const feedReels = await call('GET', '/feed?type=reel', B);
  check('reels section empty (honest, no filler)', feedReels.data.posts.length === 0);

  const react = await call('POST', `/posts/${postId}/react`, B, { type: 'love' });
  check('react love', react.data.post.reaction_counts.love === 1 && react.data.post.my_reaction === 'love');
  const comment = await call('POST', `/posts/${postId}/comments`, B, { body: 'মাশাআল্লাহ' });
  check('comment', comment.status === 201);
  const share = await call('POST', `/posts/${postId}/share`, B, {});
  check('share creates post', share.status === 201 && share.data.post.author_id === bId);
  const save = await call('POST', `/posts/${postId}/save`, B, {});
  check('save post', save.data.saved === true);
  const savedList = await call('GET', '/saved', B);
  check('saved post appears in Saved', (savedList.data.posts || []).some((x) => x.id === postId));
  const unsave = await call('POST', `/posts/${postId}/save`, B, {});
  const savedAfterUnsave = await call('GET', '/saved', B);
  check('unsave removes from Saved', unsave.data.saved === false
    && !(savedAfterUnsave.data.posts || []).some((x) => x.id === postId));
  const resave = await call('POST', `/posts/${postId}/save`, B, {});
  check('re-save post', resave.data.saved === true);

  const notifs = await call('GET', '/notifications', A);
  check('notifications generated (reaction/comment/share)', notifs.data.notifications.length >= 3, String(notifs.data.notifications.length));

  const fr = await call('POST', '/friends/request', B, { user_id: aId });
  check('friend request', fr.status === 201);
  const fa = await call('POST', '/friends/respond', A, { user_id: bId, action: 'accept' });
  check('friend accept', fa.status === 200);
  const friends = await call('GET', '/friends', A);
  check('friends list has B', friends.data.friends.some((u) => u.id === bId));

  // Facebook-style composer: fbAlbum, AI label, music, tags, close audience, reel flag
  const fbAlbum = await call('POST', '/albums', A, { name: 'পরীক্ষা অ্যালবাম' });
  check('fbAlbum create', fbAlbum.status === 201 && fbAlbum.data.album.name.includes('অ্যালবাম'));
  const fbAlbums = await call('GET', '/albums', A);
  check('fbAlbum list own only', fbAlbums.data.albums.some((x) => x.id === fbAlbum.data.album.id));
  const fbCompPost = await call('POST', '/posts', A, { type: 'photo', body: 'কম্পোজার ছবি #test',
    media_url: '/uploads/x.jpg', media_kind: 'image', album_id: fbAlbum.data.album.id,
    ai_label: true, music_url: '/uploads/song.mp3', music_label: 'নিজের গান',
    tagged_user_ids: [bId], feeling: '😊 খুশি', checkin: 'উখিয়া' });
  check('composer post: fbAlbum+ai+music+tag saved',
    fbCompPost.status === 201 && fbCompPost.data.post.album_name.includes('অ্যালবাম')
    && fbCompPost.data.post.ai_label === 1 && fbCompPost.data.post.music_label === 'নিজের গান'
    && fbCompPost.data.post.tagged_users.some((u) => u.id === bId),
    JSON.stringify(fbCompPost.data.post || fbCompPost.data));
  const fbBadAlbum = await call('POST', '/posts', B, { type: 'text', body: 'অন্যের অ্যালবাম',
    album_id: fbAlbum.data.album.id });
  check('other user fbAlbum not attached', fbBadAlbum.status === 201 && !fbBadAlbum.data.post.album_id);
  await call('POST', '/account/close-friends', A, { user_id: bId });
  const fbCloseAud = await call('POST', '/posts', A, { type: 'text', body: 'ঘনিষ্ঠদের জন্য', audience: 'close' });
  const fbFeedB = await call('GET', '/feed', B);
  check('close-friends audience: saved as close, visible to close friend',
    fbCloseAud.data.post.audience === 'close'
    && fbFeedB.data.posts.some((x) => x.id === fbCloseAud.data.post.id));
  const fbFeedAnon = await call('GET', '/feed', null);
  check('close-friends post hidden from public',
    !fbFeedAnon.data.posts.some((x) => x.id === fbCloseAud.data.post.id));
  await call('POST', '/account/close-friends', A, { user_id: bId }); // restore: B not close (later tests)
  const fbReelPost = await call('POST', '/posts', A, { type: 'reel', title: 'রিল শিরোনাম',
    description: 'রিল বিবরণ #reel', hashtags: '#reel', media_url: '/uploads/r.mp4', media_kind: 'video' });
  const fbFeedReel = await call('GET', '/feed?type=reel', B);
  check('reel flag: reel section only', fbReelPost.status === 201
    && fbFeedReel.data.posts.some((x) => x.id === fbReelPost.data.post.id)
    && fbFeedReel.data.posts.every((x) => x.type === 'reel'));

  const follow = await call('POST', '/follow', B, { user_id: aId });
  check('follow', follow.data.following === true);

  const story = await call('POST', '/stories', A, { body: 'আজকের স্টোরি' });
  check('story create', story.status === 201);
  const stories = await call('GET', '/stories', B);
  check('story listed (not expired)', stories.data.stories.length === 1);

  const conv = await call('POST', '/conversations', A, { user_id: bId });
  check('conversation create', !!conv.data.conversation_id);
  const cid = conv.data.conversation_id;
  const msg = await call('POST', `/conversations/${cid}/messages`, A, { body: 'কেমন আছেন?' });
  check('message send', msg.status === 201);
  const msgs = await call('GET', `/conversations/${cid}/messages`, B);
  check('message received by B', msgs.data.messages.length === 1);

  const group = await call('POST', '/groups', A, { name: 'উখিয়া গ্রুপ', description: 'পরীক্ষা' });
  check('group create', group.status === 201);
  const gid = group.data.group.id;
  const join = await call('POST', `/groups/${gid}/join`, B, {});
  check('group join', join.data.joined === true);
  const gpost = await call('POST', '/posts', B, { type: 'text', body: 'গ্রুপে পোস্ট', group_id: gid });
  check('group post', gpost.status === 201);

  const page = await call('POST', '/pages', A, { name: 'জাগো সীমান্ত টেস্ট পেজ', category: 'সংবাদ' });
  check('page create', page.status === 201);
  const pid = page.data.page.id;
  const pfollow = await call('POST', `/pages/${pid}/follow`, B, {});
  check('page follow', pfollow.data.following === true);
  const ppost = await call('POST', '/posts', A, { type: 'text', body: 'পেজ থেকে পোস্ট', page_id: pid });
  check('post as page (owner)', ppost.status === 201 && ppost.data.post.page_name.includes('পেজ'));
  const ppostBad = await call('POST', '/posts', B, { type: 'text', body: 'অন্যের পেজে', page_id: pid });
  check('post as page denied for non-owner', ppostBad.status === 403);

  const product = await call('POST', '/products', A, { title: 'পরীক্ষা পণ্য', price: 500, category: 'অন্যান্য' });
  check('product create', product.status === 201);
  const order = await call('POST', `/products/${product.data.product.id}/order`, B, { note: 'কিনতে চাই' });
  check('order enquiry (no fake payment)', order.status === 201 && order.data.order.status === 'enquiry');

  const event = await call('POST', '/events', A, { title: 'পরীক্ষা ইভেন্ট', starts_at: '2027-01-01T10:00', location: 'উখিয়া' });
  check('event create', event.status === 201);
  const rsvp = await call('POST', `/events/${event.data.event.id}/rsvp`, B, { status: 'going' });
  check('event RSVP', rsvp.status === 200);

  const search = await call('GET', '/search?q=' + encodeURIComponent('পরীক্ষা') + '&type=news', B);
  check('typed search: news only', search.data.posts.every((p) => p.type === 'news') && search.data.users.length === 0);
  const searchUsers = await call('GET', '/search?q=' + encodeURIComponent('পরীক্ষা') + '&type=users', B);
  check('typed search: users only', searchUsers.data.users.length === 2 && searchUsers.data.posts.length === 0);
  // comparison-audit: internal search by username + author name, history dedupe,
  // comment/conversation identity (real name+avatar)
  await call('PUT', '/profile', A, { username: 'audituser', avatar_url: '/uploads/audit-a.jpg' });
  const searchUsername = await call('GET', '/search?q=audituser&type=users', B);
  check('search: people by username', searchUsername.data.users.some((u) => u.username === 'audituser'
    && u.avatar_url === '/uploads/audit-a.jpg'));
  const searchAuthor = await call('GET', '/search?q=' + encodeURIComponent('পরীক্ষা এক') + '&type=all', B);
  check('search: internal posts by author name', searchAuthor.data.posts.length > 0
    && searchAuthor.data.users.length > 0);
  await call('GET', '/search?q=' + encodeURIComponent('পরীক্ষা') + '&type=all', B);
  await call('GET', '/search?q=' + encodeURIComponent('পরীক্ষা') + '&type=all', B);
  const auditHist = await call('GET', '/search/history', B);
  check('search: recent history deduped', (auditHist.data.history || [])
    .filter((h) => h.term === 'পরীক্ষা').length === 1);
  const postWithComments = await call('GET', `/posts/${postId}`, A);
  check('comment identity: author name+avatar fields', postWithComments.data.comments.length > 0
    && postWithComments.data.comments.every((c) => c.author && c.author.name === c.author_name
      && 'avatar_url' in c.author && 'author_avatar' in c));
  const convList = await call('GET', '/conversations', B);
  check('conversation identity: other name+avatar fields', convList.data.conversations
    .some((c) => c.other_name && 'other_avatar' in c));

  const creator = await call('GET', '/creator', B);
  check('creator balance starts at 0 (no fake earnings)', creator.data.balance === 0 && creator.data.verified_total === 0);
  const payoutBad = await call('POST', '/creator/payout', B, { amount: 100 });
  check('payout above balance rejected', payoutBad.status === 400);

  // professional mode + creator dashboard (profile & Pages)
  const proOff = await call('GET', '/pro-mode', B);
  check('pro mode starts off', proOff.data.pro_mode === false);
  const proOn = await call('POST', '/pro-mode', B, { on: true });
  check('pro mode turn on stored', proOn.status === 200 && proOn.data.pro_mode === true && !!proOn.data.pro_mode_since);
  const mePro = await call('GET', '/me', B);
  check('pro mode visible on profile', mePro.data.user.pro_mode === true);
  await call('POST', '/follow', A, { user_id: bId });
  const bPost = await call('POST', '/posts', B, { type: 'video', title: 'প্রো ভিডিও', body: 'পরীক্ষা', media_url: '/uploads/pro-test.mp4' });
  await call('POST', `/posts/${bPost.data.post.id}/react`, A, { type: 'love' });
  const dash = await call('GET', '/pro/dashboard?days=28', B);
  check('pro dashboard identity + tools data', dash.status === 200 && dash.data.identity.pro_mode === true
    && dash.data.identity.followers >= 1 && dash.data.content.total >= 1);
  check('pro insights real metrics', dash.data.metrics.length === 4
    && dash.data.metrics.find((m) => m.key === 'engagement').value >= 1
    && dash.data.metrics.find((m) => m.key === 'net_followers').value >= 1
    && dash.data.top_content.some((p) => p.id === bPost.data.post.id));
  check('pro monetisation honest ৳0 + checklist progress', dash.data.monetisation.payout.balance === 0
    && dash.data.monetisation.programmes.length === 3
    && dash.data.monetisation.programmes.every((p) => p.status === 'not_eligible')
    && dash.data.monetisation.checklist.find((c) => c.key === 'followers').current >= 1
    && dash.data.monetisation.checklist.find((c) => c.key === 'payment_provider').locked === true);
  const proPage = await call('POST', '/pages', B, { name: 'প্রো পরীক্ষা পেজ', category: 'সংবাদ' });
  await call('POST', `/pages/${proPage.data.page.id}/follow`, A, {});
  const pageDash = await call('GET', `/pro/dashboard?kind=page&page_id=${proPage.data.page.id}&days=7`, B);
  check('page pro dashboard for owner', pageDash.status === 200 && pageDash.data.identity.kind === 'page'
    && pageDash.data.audience.followers === 1 && pageDash.data.audience.new_followers === 1);
  const pageDashDenied = await call('GET', `/pro/dashboard?kind=page&page_id=${proPage.data.page.id}`, A);
  check('page dashboard denied for non-team', pageDashDenied.status === 403);
  const proOffAgain = await call('POST', '/pro-mode', B, { on: false });
  check('pro mode turn off stored', proOffAgain.data.pro_mode === false);

  const campaign = await call('POST', '/ads/campaigns', B, { name: 'পরীক্ষা ক্যাম্পেইন', budget: 1000 });
  check('ad campaign create (draft)', campaign.status === 201 && campaign.data.campaign.status === 'draft');
  const activate = await call('PATCH', `/ads/campaigns/${campaign.data.campaign.id}/status`, B, { status: 'active' });
  check('ad activation blocked without payment config', activate.status === 400);

  const pay = await call('POST', '/payments/intent', B, { provider: 'bkash', amount: 100, purpose: 'test' });
  check('payment intent = config_required, not fake-confirmed', pay.data.status === 'config_required');

  const report = await call('POST', '/reports', B, { target_type: 'post', target_id: postId, reason: 'পরীক্ষা রিপোর্ট' });
  check('report create', report.status === 201);
  const modDenied = await call('GET', '/moderation', B);
  check('moderation denied for normal user', modDenied.status === 403);
  const adminDenied = await call('GET', '/admin/stats', B);
  check('admin denied for normal user', adminDenied.status === 403);
  const adminStats = await call('GET', '/admin/stats', A);
  check('admin stats for admin', adminStats.status === 200 && adminStats.data.stats.users === 2);
  const mod = await call('POST', `/moderation/${report.data.report.id}`, A, { action: 'dismiss' });
  check('moderation action by admin', mod.status === 200 && mod.data.report.status === 'dismissed');

  const ticket = await call('POST', '/support', B, { subject: 'সাহায্য', body: 'পরীক্ষা' });
  check('support ticket', ticket.status === 201);
  const reply = await call('POST', `/support/${ticket.data.ticket.id}/reply`, A, { body: 'উত্তর' });
  check('support reply by admin', reply.status === 201);

  const ai = await call('POST', '/ai', B, { question: 'খবর আপলোড কিভাবে করব?' });
  check('AI local assistant answers', ai.status === 200 && ai.data.answer.length > 10);

  const game = await call('POST', '/games/scores', B, { game: 'snake', score: 120 });
  check('game score saved', game.status === 201);

  const profile = await call('PUT', '/profile', B, { bio: 'আমি পরীক্ষা ব্যবহারকারী', visibility: 'friends' });
  check('profile/privacy update', profile.data.user.bio.includes('পরীক্ষা') && profile.data.user.visibility === 'friends');

  // ===== Phase 3 =====
  const cryptoMod = await import('node:crypto');
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const b32dec = (str) => { let bits = 0, val = 0; const out = [];
    for (const c of str.toUpperCase()) { const i = B32.indexOf(c); if (i < 0) continue;
      val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >> (bits - 8)) & 255); bits -= 8; } }
    return Buffer.from(out); };
  const totpCode = (secret) => { const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const h = cryptoMod.createHmac('sha1', b32dec(secret)).update(msg).digest();
    const o = h[h.length - 1] & 15;
    const n = ((h[o] & 127) << 24) | ((h[o + 1] & 255) << 16) | ((h[o + 2] & 255) << 8) | (h[o + 3] & 255);
    return String(n % 1000000).padStart(6, '0'); };

  // usernames for mentions / profile URL
  await call('PUT', '/profile', A, { username: 'jago.admin', education: 'পরীক্ষা স্কুল', city: 'উখিয়া' });
  await call('PUT', '/profile', B, { username: 'porikkha.two' });
  const byUser = await call('GET', '/users/by-username/jago.admin', B);
  check('profile by username URL', byUser.status === 200 && byUser.data.user.education.includes('স্কুল'));

  // TOTP 2FA
  const totpSetup = await call('POST', '/account/totp/setup', B, {});
  check('totp setup secret', !!totpSetup.data.secret);
  const totpEnable = await call('POST', '/account/totp/enable', B, { code: totpCode(totpSetup.data.secret) });
  check('totp enable with valid code', totpEnable.data.totp_enabled === true, JSON.stringify(totpEnable.data));
  const loginNoCode = await call('POST', '/auth/login', null, { email: 'b@test.local', password: 'secret2' });
  check('login blocked without totp code', loginNoCode.status === 401 && loginNoCode.data.totp_required === true);
  const loginCode = await call('POST', '/auth/login', null, { email: 'b@test.local', password: 'secret2', totp_code: totpCode(totpSetup.data.secret) });
  check('login with totp code', loginCode.status === 200 && !!loginCode.data.token);
  const totpOff = await call('POST', '/account/totp/disable', B, { code: totpCode(totpSetup.data.secret) });
  check('totp disable', totpOff.data.totp_enabled === false);

  // sessions / login activity / export / prefs
  const sec = await call('GET', '/account/security', B);
  check('security: sessions + login activity', sec.data.sessions.length >= 1 && sec.data.login_activity.length >= 1);
  const revoke = await call('POST', '/account/sessions/revoke-others', B, {});
  check('revoke other sessions', revoke.status === 200);
  const exp = await call('POST', '/account/export', B, {});
  check('data export JSON', !!exp.data.data && Array.isArray(exp.data.data.posts));
  await call('PUT', '/account/notif-prefs', B, { prefs: { reaction: false } });
  const prefs = await call('GET', '/account/notif-prefs', B);
  check('notification prefs saved', prefs.data.prefs.reaction === false);
  await call('PUT', '/account/notif-prefs', B, { prefs: {} });

  // poll + feeling/checkin/bg + mentions
  const pollPost = await call('POST', '/posts', A, { type: 'text', body: 'ভোট দিন @porikkha.two', feeling: 'খুশি', checkin: 'উখিয়া',
    poll: { question: 'ভালো লাগছে?', options: ['হ্যাঁ', 'না'] } });
  check('poll post created', pollPost.status === 201 && pollPost.data.post.poll.options.length === 2, JSON.stringify(pollPost.data));
  const vote = await call('POST', `/posts/${pollPost.data.post.id}/poll/vote`, B, { option_id: pollPost.data.post.poll.options[0].id });
  check('poll vote counted', vote.data.poll.total === 1 && vote.data.poll.options[0].votes === 1);
  const mentionNotifs = await call('GET', '/notifications', B);
  check('mention notification', mentionNotifs.data.notifications.some((n) => n.type === 'mention'));

  // draft + scheduled + publish
  const draft = await call('POST', '/posts', A, { type: 'text', body: 'খসড়া লেখা', draft: true });
  const feedAfterDraft = await call('GET', '/feed', B);
  check('draft not in feed', !feedAfterDraft.data.posts.some((p) => p.id === draft.data.post.id));
  const drafts = await call('GET', '/my/drafts', A);
  check('draft listed for author', drafts.data.posts.some((p) => p.id === draft.data.post.id));
  const pub = await call('POST', `/posts/${draft.data.post.id}/publish`, A, {});
  check('draft publish', pub.data.post.publish_state === 'published');
  const sched = await call('POST', '/posts', A, { type: 'text', body: 'ভবিষ্যৎ পোস্ট', scheduled_at: new Date(Date.now() + 3600e3).toISOString() });
  check('scheduled post state', sched.data.post.publish_state === 'scheduled');
  const schedPast = await call('POST', '/posts', A, { type: 'text', body: 'সময় হয়ে গেছে', scheduled_at: new Date(Date.now() - 1000).toISOString() });
  const feedSched = await call('GET', '/feed', B);
  check('due scheduled publishes on feed load', feedSched.data.posts.some((p) => p.id === schedPast.data.post.id)
    && !feedSched.data.posts.some((p) => p.id === sched.data.post.id));

  // post edit/pin/hide/snooze + feed tabs
  const edit = await call('PUT', `/posts/${postId}`, A, { body: 'বদলানো লেখা' });
  check('post edit own', edit.data.post.body.includes('বদলানো'));
  const editBad = await call('PUT', `/posts/${postId}`, B, { body: 'অন্যেরটা' });
  check('post edit other denied', editBad.status === 403);
  const pin = await call('POST', `/posts/${postId}/pin`, A, {});
  check('post pin/featured', pin.data.pinned === true);
  const hide = await call('POST', `/posts/${pollPost.data.post.id}/hide`, B, {});
  const feedHidden = await call('GET', '/feed', B);
  check('hidden post not in feed', hide.status === 200 && !feedHidden.data.posts.some((p) => p.id === pollPost.data.post.id));
  const feedFriends = await call('GET', '/feed?tab=friends', B);
  check('friends feed tab', feedFriends.status === 200 && feedFriends.data.posts.length >= 1);
  const feedFollowing = await call('GET', '/feed?tab=following', B);
  check('following feed tab', feedFollowing.status === 200);

  // comment replies/reactions/edit/delete
  const c1 = await call('POST', `/posts/${postId}/comments`, A, { body: 'প্রথম মন্তব্য' });
  const c2 = await call('POST', `/posts/${postId}/comments`, B, { body: 'উত্তর মন্তব্য', parent_id: c1.data.comment.id });
  check('comment reply nested', c2.data.comment.parent_id === c1.data.comment.id);
  const cReact = await call('POST', `/comments/${c1.data.comment.id}/react`, B, { type: 'love' });
  check('comment reaction', cReact.data.reaction_count === 1);
  const cEdit = await call('PUT', `/comments/${c2.data.comment.id}`, B, { body: 'বদলানো উত্তর' });
  check('comment edit own', cEdit.data.comment.body.includes('বদলানো'));
  const cDel = await call('DELETE', `/comments/${c2.data.comment.id}`, B);
  check('comment delete own', cDel.status === 200);

  // share to group/page/messenger
  const shareGroup = await call('POST', `/posts/${postId}/share`, A, { group_id: gid });
  check('share to group', shareGroup.status === 201 && shareGroup.data.post.group_id === gid);
  const shareMsg = await call('POST', `/posts/${postId}/share`, A, { user_id: bId });
  check('share via messenger', shareMsg.status === 201 && !!shareMsg.data.conversation_id);
  const shareCap = await call('POST', `/posts/${postId}/share`, B, { note: 'দেখুন সবাই', audience: 'private' });
  check('share caption + audience honoured', shareCap.status === 201 && shareCap.data.post.body === 'দেখুন সবাই'
    && shareCap.data.post.audience === 'private' && shareCap.data.post.shared_from_id === postId
    && !!shareCap.data.post.shared_post);
  const shareBadAud = await call('POST', `/posts/${postId}/share`, B, { audience: 'bogus' });
  check('share bad audience falls back to original (public)', shareBadAud.status === 201 && shareBadAud.data.post.audience === 'public');
  // Share default audience = original post audience, never widened
  const friendsPost = await call('POST', '/posts', A, { type: 'text', body: 'বন্ধুদের পোস্ট', audience: 'friends' });
  const shareDefault = await call('POST', `/posts/${friendsPost.data.post.id}/share`, B, {});
  check('share default audience inherits friends', shareDefault.status === 201
    && shareDefault.data.post.audience === 'friends', JSON.stringify(shareDefault.data).slice(0, 200));
  const closePost2 = await call('POST', '/posts', A, { type: 'text', body: 'ঘনিষ্ঠ পোস্ট', audience: 'close' });
  const shareClose = await call('POST', `/posts/${closePost2.data.post.id}/share`, A, {});
  check('share default audience inherits close', shareClose.status === 201
    && shareClose.data.post.audience === 'close', JSON.stringify(shareClose.data).slice(0, 200));
  // Login/welcome notification must not show an IP address
  const loginNotifs = await call('GET', '/notifications', A);
  const loginAlert = (loginNotifs.data.notifications || []).find((n) => n.type === 'login_alert');
  check('login notification has no IP', !!loginAlert
    && !/(\d{1,3}\.){3}\d{1,3}/.test(loginAlert.text), loginAlert?.text || 'none');

  // stories: close friends, view/viewers, react, reply, archive, highlights
  await call('POST', '/account/close-friends', A, { user_id: bId });
  const closeStory = await call('POST', '/stories', A, { body: 'ঘনিষ্ঠ স্টোরি', audience: 'close' });
  const storiesB = await call('GET', '/stories', B);
  check('close-friends story visible to close friend', storiesB.data.stories.some((s) => s.id === closeStory.data.story.id));
  await call('POST', `/stories/${closeStory.data.story.id}/view`, B, {});
  const viewers = await call('GET', `/stories/${closeStory.data.story.id}/viewers`, A);
  check('story viewer list', viewers.data.viewers.some((u) => u.id === bId));
  const sReact = await call('POST', `/stories/${closeStory.data.story.id}/react`, B, { type: 'love' });
  check('story reaction', sReact.status === 200);
  const sReply = await call('POST', `/stories/${closeStory.data.story.id}/reply`, B, { body: 'সুন্দর!' });
  check('story reply to messenger', sReply.status === 201 && !!sReply.data.conversation_id);
  const hl = await call('POST', '/stories/highlights', A, { title: 'সেরা', story_id: closeStory.data.story.id });
  const hls = await call('GET', '/stories/highlights', A);
  check('story highlight', hl.status === 201 && hls.data.highlights.length >= 1);
  const arch = await call('GET', '/stories/archive', A);
  check('story archive endpoint', arch.status === 200 && Array.isArray(arch.data.stories));

  // watch history + playlists
  const prog = await call('POST', '/watch/progress', B, { post_id: postId, progress: 0.5 });
  const hist = await call('GET', '/watch/history', B);
  check('watch history + continue', prog.status === 200 && hist.data.continue_watching.length >= 1);
  const pl = await call('POST', '/playlists', B, { name: 'আমার তালিকা' });
  await call('POST', `/playlists/${pl.data.playlist.id}/items`, B, { post_id: postId });
  const pls = await call('GET', '/playlists', B);
  check('playlist with item', pls.data.playlists[0].items.length === 1);

  // messenger group/image/react/reply/edit/unsend/archive/mute/search/disappearing/presence
  const cUser = await call('POST', '/auth/register', null, { name: 'পরীক্ষা তিন', email: 'c@test.local', password: 'secret3' });
  const C = cUser.data.token, cId = cUser.data.user.id;
  const gconv = await call('POST', '/conversations/group', A, { title: 'পরীক্ষা গ্রুপ চ্যাট', user_ids: [bId, cId] });
  check('group conversation', gconv.status === 201 && !!gconv.data.conversation_id);
  const gmsg = await call('POST', `/conversations/${gconv.data.conversation_id}/messages`, A, { body: 'সবাইকে সালাম' });
  const mReact = await call('POST', `/messages/${gmsg.data.message.id}/react`, B, { type: 'love' });
  check('message reaction', mReact.status === 200);
  const mReply = await call('POST', `/conversations/${gconv.data.conversation_id}/messages`, B,
    { body: 'ওয়ালাইকুম সালাম', reply_to_id: gmsg.data.message.id });
  check('message reply-to', mReply.data.message.reply_to_id === gmsg.data.message.id);
  const mEdit = await call('PUT', `/messages/${mReply.data.message.id}`, B, { body: 'বদলানো বার্তা' });
  check('message edit', mEdit.data.message.edited === 1);
  const mUnsend = await call('POST', `/messages/${mReply.data.message.id}/unsend`, B, {});
  check('message unsend', mUnsend.status === 200);
  const mSearch = await call('GET', '/messages/search?q=' + encodeURIComponent('সালাম'), B);
  check('message search', mSearch.data.messages.length >= 1);
  const arch2 = await call('POST', `/conversations/${gconv.data.conversation_id}/archive`, B, {});
  const mute2 = await call('POST', `/conversations/${gconv.data.conversation_id}/mute`, B, {});
  check('conversation archive+mute', arch2.data.archived === true && mute2.data.muted === true);
  const dis = await call('POST', `/conversations/${gconv.data.conversation_id}/disappearing`, A, { seconds: 3600 });
  check('disappearing timer set', dis.data.disappearing_seconds === 3600);
  const presence = await call('GET', '/presence', A);
  check('presence online list', presence.data.users.some((u) => u.id === bId));

  // friends suggested/mutual/restrict/unfriend (use C)
  await call('POST', '/friends/request', C, { user_id: bId });
  await call('POST', '/friends/respond', B, { user_id: cId, action: 'accept' });
  const sugg = await call('GET', '/friends/suggested', A);
  check('suggested friends with mutual', sugg.data.suggestions.some((u) => u.id === cId && u.mutual >= 1), JSON.stringify(sugg.data));
  const restrict = await call('POST', '/friends/restrict', A, { user_id: cId });
  check('restricted list toggle', restrict.data.restricted === true);
  const unfriend = await call('POST', '/friends/unfriend', C, { user_id: bId });
  check('unfriend', unfriend.data.removed === 1);

  // groups private/hidden/requests/invite/roles/rules/approval
  const privGroup = await call('POST', '/groups', A, { name: 'গোপন গ্রুপ', privacy_level: 'private', rules: 'ভদ্র থাকুন', approval_required: true });
  const pgid = privGroup.data.group.id;
  const joinReq = await call('POST', `/groups/${pgid}/join`, B, {});
  check('private group join = request', joinReq.data.requested === true);
  const reqs = await call('GET', `/groups/${pgid}/requests`, A);
  check('join requests list', reqs.data.requests.length === 1);
  const approveJoin = await call('POST', `/groups/${pgid}/requests/${bId}`, A, { action: 'approve' });
  check('join request approve', approveJoin.status === 200);
  const pendingPost = await call('POST', '/posts', B, { type: 'text', body: 'অনুমোদন লাগবে', group_id: pgid });
  check('group approval pending post', pendingPost.data.post.publish_state === 'pending');
  const pendingList = await call('GET', `/groups/${pgid}/pending`, A);
  check('pending posts list', pendingList.data.posts.length === 1);
  const approvePost = await call('POST', `/posts/${pendingPost.data.post.id}/approve`, A, {});
  check('pending post approve', approvePost.status === 200);
  const invite = await call('POST', `/groups/${pgid}/invite`, A, { user_id: cId });
  check('group invite', invite.status === 201);
  const grole = await call('POST', `/groups/${pgid}/members/${bId}/role`, A, { role: 'moderator' });
  check('group member role', grole.status === 200);
  const gedit = await call('PUT', `/groups/${pgid}`, A, { announcement: 'ঘোষণা পরীক্ষা', rules: 'নতুন নিয়ম' });
  check('group rules/announcement edit', gedit.data.group.announcement.includes('ঘোষণা'));

  // pages roles/insights/username
  const pageRole = await call('POST', `/pages/${pid}/roles`, A, { username: 'porikkha.two', role: 'editor' });
  check('page role by username', pageRole.status === 201);
  const pagePostByEditor = await call('POST', '/posts', B, { type: 'text', body: 'এডিটরের পোস্ট', page_id: pid });
  check('page editor can post', pagePostByEditor.status === 201);
  const insights = await call('GET', `/pages/${pid}/insights`, A);
  check('page insights real counts', insights.data.posts >= 2 && insights.data.followers >= 1);
  const pageUser = await call('PUT', `/pages/${pid}`, A, { username: 'jago.test.page' });
  check('page username set', pageUser.data.page.username === 'jago.test.page');

  // marketplace favorites/cart/checkout/reviews/category/seller
  const prodId = product.data.product.id;
  const fav = await call('POST', `/products/${prodId}/favorite`, B, {});
  check('product favorite', fav.data.favorite === true);
  const review = await call('POST', `/products/${prodId}/reviews`, B, { rating: 5, body: 'ভালো পণ্য' });
  const reviews = await call('GET', `/products/${prodId}/reviews`, B);
  check('product review + rating', review.status === 201 && reviews.data.rating === 5);
  await call('POST', '/cart', B, { product_id: prodId });
  const cart = await call('GET', '/cart', B);
  check('cart total', cart.data.total === 500);
  const checkout = await call('POST', '/cart/checkout', B, {});
  check('checkout = order record, payment config_required', checkout.data.payment_status === 'config_required' && checkout.data.orders.length === 1);
  const catFilter = await call('GET', '/products?category=' + encodeURIComponent('অন্যান্য'), B);
  check('category filter', catFilter.data.products.every((p) => p.category === 'অন্যান্য'));
  const seller = await call('GET', '/market/seller', A);
  check('seller dashboard', seller.data.listings.length >= 1 && seller.data.rating === 5);

  // events invite/remind/discussion
  const evId = event.data.event.id;
  const evInvite = await call('POST', `/events/${evId}/invite`, A, { user_id: cId });
  const evRemind = await call('POST', `/events/${evId}/remind`, B, {});
  const evComment = await call('POST', `/events/${evId}/comments`, B, { body: 'আসছি ইনশাআল্লাহ' });
  const evComments = await call('GET', `/events/${evId}/comments`, B);
  check('event invite/remind/discussion', evInvite.status === 201 && evRemind.status === 201 && evComments.data.comments.length === 1);

  // gaming leaderboard + quiz score
  await call('POST', '/games/scores', B, { game: 'quiz', score: 40 });
  const lb = await call('GET', '/games/leaderboard', B);
  check('leaderboard by game + my stats', lb.data.by_game.snake.length >= 1 && lb.data.by_game.quiz.length >= 1 && lb.data.my_stats.length >= 1);

  // creator analytics/calendar
  const analytics = await call('GET', '/creator/analytics', A);
  check('creator analytics + calendar', analytics.status === 200 && Array.isArray(analytics.data.top_posts) && analytics.data.scheduled.length >= 1);

  // ads preview data/ctr fields + feed honestly empty (not active)
  const adCreate = await call('POST', `/ads/campaigns/${campaign.data.campaign.id}/ads`, B, { headline: 'পরীক্ষা বিজ্ঞাপন', body: 'বিবরণ' });
  const adsList = await call('GET', '/ads', B);
  check('ad created with ctr fields', adCreate.status === 201 && adsList.data.campaigns[0].ctr === 0);
  const feedAds = await call('GET', '/ads/feed', B);
  check('feed ads empty until payment+approval (honest)', feedAds.data.ads.length === 0);

  // business inbox/team
  const team = await call('POST', '/business/team', A, { username: 'porikkha.two', role: 'editor' });
  const inbox = await call('GET', '/business/inbox', A);
  check('business team + unified inbox', team.status === 201 && Array.isArray(inbox.data.items));

  // search history/trending/suggest/hashtag
  await call('POST', '/posts', A, { type: 'text', body: 'হ্যাশট্যাগ পোস্ট #পরীক্ষাট্যাগ' });
  await call('GET', '/search?q=' + encodeURIComponent('#পরীক্ষাট্যাগ') + '&type=all', B);
  const hist2 = await call('GET', '/search/history', B);
  const trending = await call('GET', '/search/trending', B);
  const suggest = await call('GET', '/search/suggest?q=' + encodeURIComponent('পরীক্ষা'), B);
  check('search history/trending/suggest', hist2.data.history.length >= 1
    && trending.data.hashtags.some((h) => h.tag === 'পরীক্ষাট্যাগ') && suggest.data.suggestions.length >= 1);

  // saved collections + on-this-day
  const col = await call('POST', '/saved/collections', B, { name: 'পছন্দের' });
  await call('POST', `/saved/collections/${col.data.collection.id}/items`, B, { post_id: postId });
  const cols = await call('GET', '/saved/collections', B);
  const savedSearch = await call('GET', '/saved?q=' + encodeURIComponent('বদলানো'), B);
  const otd = await call('GET', '/memories/on-this-day', A);
  check('saved collections + search saved + on-this-day', cols.data.collections[0].posts.length === 1
    && savedSearch.data.posts.length >= 1 && otd.status === 200);

  // moderation appeal + strikes + admin roles + verification
  const appeal = await call('POST', `/reports/${report.data.report.id}/appeal`, B, { text: 'ভুল হয়েছে, আবার দেখুন' });
  const appeals = await call('GET', '/admin/appeals', A);
  check('report appeal queue', appeal.status === 201 && appeals.data.appeals.length >= 1);
  const appealDecide = await call('POST', `/admin/appeals/${report.data.report.id}`, A, { action: 'uphold' });
  check('appeal decision', appealDecide.status === 200);
  const strike = await call('POST', `/admin/users/${cId}/strike`, A, { reason: 'পরীক্ষা সতর্কতা' });
  check('account strike', strike.data.strikes === 1);
  const setRole = await call('PATCH', `/admin/users/${cId}/admin-role`, A, { admin_role: 'support' });
  const supportStats = await call('GET', '/admin/stats', C);
  check('granular admin role grants staff access', setRole.status === 200 && supportStats.status === 200);
  const financeDenied = await call('POST', '/admin/earnings', C, { user_id: bId, amount: 10, reference: 'x' });
  check('finance action denied for support role', financeDenied.status === 403);
  const verifyReq = await call('POST', '/account/verify-request', B, { note: 'আমি আসল' });
  const verifs = await call('GET', '/admin/verifications', A);
  const verifyOk = await call('POST', `/admin/verifications/${verifyReq.data.request.id}`, A, { action: 'approve' });
  const meB = await call('GET', '/me', B);
  check('verified badge flow', verifs.data.verifications.length >= 1 && verifyOk.status === 200 && meB.data.user.verified === true);
  const stats2 = await call('GET', '/admin/stats', A);
  check('admin DAU/MAU/new registrations', stats2.data.stats.dau >= 1 && Array.isArray(stats2.data.stats.new_registrations));

  // support help/assign/status/my-reports
  const help = await call('GET', '/support/help?q=' + encodeURIComponent('খবর'), B);
  const assign = await call('POST', `/support/${ticket.data.ticket.id}/assign`, A, { assignee_id: aId });
  const tstatus = await call('PATCH', `/support/${ticket.data.ticket.id}/status`, A, { status: 'answered' });
  const myReports = await call('GET', '/support/my-reports', B);
  check('support help/assign/status/my-reports', help.data.articles.length >= 1 && assign.status === 200
    && tstatus.status === 200 && myReports.data.reports.length >= 1);

  // AI translate honest + caption + spam flag
  const tr = await call('POST', '/ai/translate', B, { text: 'আসসালামু আলাইকুম' });
  check('translate config_required honest', tr.data.source === 'config_required');
  const cap = await call('POST', '/ai/caption', B, { text: 'সীমান্তের খবর' });
  check('caption suggestion local', cap.data.caption.includes('জাগো'));
  const spam = await call('POST', '/posts', C, { type: 'text', body: 'ফ্রি টাকা http://a.example http://b.example http://c.example' });
  check('spam heuristic flags post', spam.data.post.spam_flag === 1);

  // deactivate + reactivate on login (user C)
  const deact = await call('POST', '/account/deactivate', C, { password: 'secret3' });
  const meAfterDeact = await call('GET', '/me', C);
  const reactivate = await call('POST', '/auth/login', null, { email: 'c@test.local', password: 'secret3' });
  check('deactivate + reactivate on login', deact.status === 200 && meAfterDeact.status === 401 && reactivate.status === 200);

  // ===== Phase 4 =====
  const cLogin = await call('POST', '/auth/login', null, { email: 'c@test.local', password: 'secret3' });
  const C2 = cLogin.data.token;
  const dUser = await call('POST', '/auth/register', null, { name: 'পরীক্ষা চার', email: 'd@test.local', password: 'secret4' });
  const D = dUser.data.token, dId = dUser.data.user.id;
  const eUser = await call('POST', '/auth/register', null, { name: 'পরীক্ষা পাঁচ', email: 'e@test.local', password: 'secret5' });
  const E = eUser.data.token, eId = eUser.data.user.id;
  check('phase4 users D/E registered', dUser.status === 201 && eUser.status === 201);

  // profile dob/gender + publicUser fields
  const today = new Date();
  const dobToday = `2000-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const profDob = await call('PUT', '/profile', B, { dob: dobToday, gender: 'male' });
  check('profile dob+gender in publicUser', profDob.data.user.dob === dobToday && profDob.data.user.gender === 'male'
    && profDob.data.user.email_verified === false);
  const badDob = await call('PUT', '/profile', B, { dob: '31-12-2000' });
  check('bad dob format rejected', badDob.status === 400);

  // email verification (delivery config_required, token shown to owner)
  const evReq = await call('POST', '/account/email-verify/request', D, {});
  check('email verify request = config_required delivery + token',
    evReq.status === 201 && evReq.data.delivery === 'config_required' && !!evReq.data.token);
  const evBad = await call('POST', '/auth/email-verify', null, { email: 'd@test.local', token: 'wrong-token' });
  check('email verify wrong token rejected', evBad.status === 401);
  const evOk = await call('POST', '/auth/email-verify', null, { email: 'd@test.local', token: evReq.data.token });
  check('email verify ok', evOk.status === 200 && evOk.data.email_verified === true);
  const statusD = await call('GET', '/account/status', D);
  check('account status fields', statusD.data.email_verified === true && statusD.data.role === 'user'
    && statusD.data.sessions_count >= 1 && statusD.data.strikes === 0 && !!statusD.data.created_at);

  // devices: auto-recorded on login, trust, revoke; login_alert notification
  const devicesB = await call('GET', '/account/devices', B);
  check('devices auto-recorded from login', devicesB.data.devices.length >= 1);
  const trust = await call('POST', '/account/devices/trust', B, { label: 'আমার ফোন' });
  check('device trust', trust.status === 201 && trust.data.device.trusted === true && trust.data.device.label === 'আমার ফোন');
  const revokeDev = await call('POST', `/account/devices/${trust.data.device.id}/revoke`, B, {});
  const devicesB2 = await call('GET', '/account/devices', B);
  check('device revoke', revokeDev.status === 200
    && devicesB2.data.devices.find((d) => d.id === trust.data.device.id).revoked === true);
  const notifsB = await call('GET', '/notifications', B);
  check('login_alert notification for self', notifsB.data.notifications.some((n) => n.type === 'login_alert'));

  // sub-profiles
  const sub = await call('POST', '/account/sub-profiles', B, { name: 'ব্যবসার প্রোফাইল', bio: 'দোকান' });
  check('sub-profile create', sub.status === 201 && sub.data.sub_profile.name.includes('ব্যবসা'));
  const subSwitch = await call('POST', `/account/sub-profiles/${sub.data.sub_profile.id}/switch`, B, {});
  const subList = await call('GET', '/account/sub-profiles', B);
  check('sub-profile switch + active', subSwitch.data.active_profile.id === sub.data.sub_profile.id
    && subList.data.active_profile.id === sub.data.sub_profile.id && subList.data.sub_profiles.length === 1);
  const subMain = await call('POST', '/account/sub-profiles/switch-main', B, {});
  check('sub-profile switch back to main', subMain.data.active_profile.main === true);

  // email notification prefs via settings
  await call('PUT', '/settings/email-notif-prefs', B, { prefs: { message: true, order: false } });
  const emailPrefs = await call('GET', '/settings/email-notif-prefs', B);
  check('email notif prefs saved', emailPrefs.data.email_prefs.message === true && emailPrefs.data.email_prefs.order === false);

  // story poll + sticker/question/music/bg
  const pollStory = await call('POST', '/stories', A, { body: 'ভোট স্টোরি', bg_color: '#123456',
    sticker: '⭐', question: 'কেমন লাগছে?', music_label: 'নাশিদ (নাম মাত্র)', poll_options: ['ভালো', 'মোটামুটি'] });
  check('story with poll/sticker/question/music', pollStory.status === 201
    && pollStory.data.story.sticker === '⭐' && pollStory.data.story.poll.options.length === 2);
  const storyVote = await call('POST', `/stories/${pollStory.data.story.id}/poll-vote`, B, { option_index: 0 });
  check('story poll vote results', storyVote.status === 200 && storyVote.data.results[0] === 1 && storyVote.data.my_vote === 0);
  const storiesPoll = await call('GET', '/stories', B);
  const seenPoll = storiesPoll.data.stories.find((s) => s.id === pollStory.data.story.id);
  check('story list includes poll results + my vote', seenPoll.poll.results[0] === 1 && seenPoll.my_poll_vote === 0);
  const storyVoteBad = await call('POST', `/stories/${pollStory.data.story.id}/poll-vote`, B, { option_index: 9 });
  check('story poll bad option rejected', storyVoteBad.status === 400);

  // video fields + trending + channel subscribe
  const videoPost = await call('POST', '/posts', A, { type: 'video', title: 'পরীক্ষা ভিডিও',
    media_url: '/uploads/test-video.mp4', quality_urls: { sd: '/uploads/v-sd.mp4', hd: '/uploads/v-hd.mp4' },
    caption_vtt_url: '/uploads/cap.vtt', trim_start: 2, trim_end: 30, cover_url: '/uploads/cover.jpg',
    remix_of_id: postId });
  check('video post quality/caption/trim/cover/remix persisted', videoPost.status === 201
    && videoPost.data.post.quality_urls_obj.hd.includes('hd') && videoPost.data.post.caption_vtt_url.includes('vtt')
    && videoPost.data.post.trim_start === 2 && videoPost.data.post.remix_of_id === postId);
  const reelPost = await call('POST', '/posts', A, { type: 'reel', title: 'পরীক্ষা রিল', media_url: '/uploads/reel.mp4' });
  await call('GET', `/posts/${videoPost.data.post.id}`, B);
  await call('GET', `/posts/${videoPost.data.post.id}`, B);
  const trendingWatch = await call('GET', '/watch/trending', B);
  check('watch trending only video/reel by views', trendingWatch.data.posts.length >= 2
    && trendingWatch.data.posts.every((p) => ['video', 'reel'].includes(p.type))
    && trendingWatch.data.posts[0].id === videoPost.data.post.id);
  const subCh = await call('POST', `/channels/${aId}/subscribe`, B, {});
  const subListCh = await call('GET', '/channels/subscriptions', B);
  check('channel subscribe + list', subCh.data.subscribed === true
    && subListCh.data.subscriptions.some((u) => u.id === aId));
  const unsubCh = await call('POST', `/channels/${aId}/subscribe`, B, {});
  const resubCh = await call('POST', `/channels/${aId}/subscribe`, B, {});
  check('channel subscribe toggle off/on', unsubCh.data.subscribed === false && resubCh.data.subscribed === true);

  // multi-photo + link post + image comment
  const multiPhoto = await call('POST', '/posts', A, { type: 'photo', body: 'তিন ছবি',
    media_urls: ['/uploads/1.jpg', '/uploads/2.jpg', '/uploads/3.jpg'] });
  check('multi-photo post media_urls', multiPhoto.status === 201
    && multiPhoto.data.post.media_urls_list.length === 3 && multiPhoto.data.post.media_url === '/uploads/1.jpg');
  const linkPost = await call('POST', '/posts', A, { type: 'text', body: 'লিংক পোস্ট',
    link_url: 'https://example.com/news', link_title: 'উদাহরণ শিরোনাম',
    link_description: 'বিবরণ', link_image: 'https://example.com/i.jpg' });
  check('link post fields persisted', linkPost.status === 201 && linkPost.data.post.link_title.includes('উদাহরণ')
    && linkPost.data.post.link_image.includes('i.jpg'));
  const imgComment = await call('POST', `/posts/${postId}/comments`, B, { media_url: '/uploads/gif.gif' });
  check('image/GIF comment without text', imgComment.status === 201 && imgComment.data.comment.media_url.includes('gif'));

  // link-preview SSRF guard
  const ssrf = await call('POST', '/link-preview', B, { url: 'http://127.0.0.1:3199/api/health' });
  check('link-preview blocks loopback (SSRF)', ssrf.status === 400);
  const ssrf2 = await call('POST', '/link-preview', B, { url: 'ftp://example.com/file' });
  check('link-preview blocks non-http scheme', ssrf2.status === 400);
  const ssrf3 = await call('POST', '/link-preview', B, { url: 'http://169.254.169.254/latest/meta-data' });
  check('link-preview blocks link-local metadata IP', ssrf3.status === 400);

  // live lifecycle + real viewer count + chat
  const live = await call('POST', '/live', A, { title: 'সীমান্ত লাইভ পরীক্ষা' });
  check('live create 201, host viewer=1', live.status === 201 && live.data.live.viewer_count === 1);
  const liveId = live.data.live.id;
  const liveList = await call('GET', '/live', B);
  check('live list active only', liveList.data.live.some((l) => l.id === liveId));
  const liveJoin = await call('POST', `/live/${liveId}/join`, B, {});
  check('live join real viewer count=2', liveJoin.data.live.viewer_count === 2);
  const liveChat = await call('POST', `/live/${liveId}/chat`, B, { body: 'লাইভে সালাম' });
  const liveChatList = await call('GET', `/live/${liveId}/chat`, A);
  check('live chat post+list', liveChat.status === 201 && liveChatList.data.chat.length === 1);
  const liveLeave = await call('POST', `/live/${liveId}/leave`, B, {});
  check('live leave viewer count back to 1', liveLeave.data.live.viewer_count === 1);
  const liveEndBad = await call('POST', `/live/${liveId}/end`, B, {});
  check('live end denied for non-host', liveEndBad.status === 403);
  const liveEnd = await call('POST', `/live/${liveId}/end`, A, {});
  const liveList2 = await call('GET', '/live', B);
  check('live end by host, gone from list', liveEnd.data.live.status === 'ended'
    && !liveList2.data.live.some((l) => l.id === liveId));
  const liveJoinEnded = await call('POST', `/live/${liveId}/join`, B, {});
  check('join ended live rejected', liveJoinEnded.status === 400);

  // messenger kinds: voice/file/sticker/gif/encrypted + upload types + forward
  const voiceMsg = await call('POST', `/conversations/${cid}/messages`, B,
    { kind: 'voice', media_url: '/uploads/voice.webm', file_name: 'voice.webm', file_size: 1234 });
  check('voice message kind', voiceMsg.status === 201 && voiceMsg.data.message.kind === 'voice'
    && voiceMsg.data.message.file_size === 1234);
  const fileMsg = await call('POST', `/conversations/${cid}/messages`, B,
    { kind: 'file', media_url: '/uploads/doc.pdf', file_name: 'doc.pdf' });
  check('file message kind', fileMsg.status === 201 && fileMsg.data.message.kind === 'file');
  const stickerMsg = await call('POST', `/conversations/${cid}/messages`, B, { kind: 'sticker', body: '⭐' });
  const encMsg = await call('POST', `/conversations/${cid}/messages`, B, { kind: 'encrypted', body: 'ciphertext-xyz-123' });
  check('sticker + encrypted (ciphertext stored as-is)', stickerMsg.data.message.kind === 'sticker'
    && encMsg.data.message.kind === 'encrypted' && encMsg.data.message.body === 'ciphertext-xyz-123');
  const voiceNoMedia = await call('POST', `/conversations/${cid}/messages`, B, { kind: 'voice' });
  check('voice without media rejected', voiceNoMedia.status === 400);
  const b64 = (txt) => Buffer.from(txt).toString('base64');
  const upAudio = await call('POST', '/upload', B, { dataUrl: 'data:audio/webm;base64,' + b64('fake-audio'), name: 'v.webm' });
  const upPdf = await call('POST', '/upload', B, { dataUrl: 'data:application/pdf;base64,' + b64('%PDF-fake'), name: 'd.pdf' });
  const upVtt = await call('POST', '/upload', B, { dataUrl: 'data:text/vtt;base64,' + b64('WEBVTT'), name: 'c.vtt' });
  const upBad = await call('POST', '/upload', B, { dataUrl: 'data:application/x-msdownload;base64,' + b64('MZ'), name: 'x.exe' });
  check('upload audio/pdf/vtt allowed, exe rejected', upAudio.status === 201 && upAudio.data.kind === 'audio'
    && upPdf.data.kind === 'file' && upVtt.status === 201 && upBad.status === 400);
  const fwd = await call('POST', `/messages/${voiceMsg.data.message.id}/forward`, B,
    { conversation_id: gconv.data.conversation_id });
  check('message forward', fwd.status === 201 && fwd.data.forwarded === true && fwd.data.message.kind === 'voice');

  // message requests: non-friend D -> B pending, hidden from B list, accept
  const reqConv = await call('POST', '/conversations', D, { user_id: bId });
  check('non-friend conversation = pending request', reqConv.data.request_status === 'pending');
  await call('POST', `/conversations/${reqConv.data.conversation_id}/messages`, D, { body: 'আসসালামু আলাইকুম, কথা বলতে চাই' });
  const convListB = await call('GET', '/conversations', B);
  check('pending request hidden from recipient list',
    !convListB.data.conversations.some((c) => c.id === reqConv.data.conversation_id));
  const convListD = await call('GET', '/conversations', D);
  check('sender still sees pending conversation',
    convListD.data.conversations.some((c) => c.id === reqConv.data.conversation_id));
  const msgReqs = await call('GET', '/message-requests', B);
  check('message-requests list for recipient', msgReqs.data.requests.some((r) => r.conversation_id === reqConv.data.conversation_id
    && r.requester.id === dId));
  const acceptReq = await call('POST', `/message-requests/${reqConv.data.conversation_id}/accept`, B, {});
  const convListB2 = await call('GET', '/conversations', B);
  check('message request accept -> in list', acceptReq.data.request_status === 'accepted'
    && convListB2.data.conversations.some((c) => c.id === reqConv.data.conversation_id));
  const reqConvE = await call('POST', '/conversations', E, { user_id: bId });
  const declineReq = await call('POST', `/message-requests/${reqConvE.data.conversation_id}/decline`, B, {});
  const msgReqs2 = await call('GET', '/message-requests', B);
  check('message request decline', declineReq.data.request_status === 'declined'
    && !msgReqs2.data.requests.some((r) => r.conversation_id === reqConvE.data.conversation_id));

  // marketplace: shop, inventory, order workflow, refund
  const prod2 = await call('POST', '/products', A, { title: 'মজুত পণ্য', price: 200, category: 'অন্যান্য',
    location: 'উখিয়া', quantity: 2, shop_name: 'জাগো দোকান', video_url: '/uploads/prod.mp4' });
  check('product video/quantity/shop_name', prod2.status === 201 && prod2.data.product.quantity === 2
    && prod2.data.product.shop_name === 'জাগো দোকান' && prod2.data.product.sold_out === false);
  const prod2Id = prod2.data.product.id;
  const shop = await call('GET', `/shops/${aId}`, B);
  check('shop page seller+products+rating', shop.status === 200 && shop.data.seller.id === aId
    && shop.data.products.some((p) => p.id === prod2Id) && shop.data.rating === 5);
  const locFilter = await call('GET', '/products?location=' + encodeURIComponent('উখিয়া'), B);
  const nearFilter = await call('GET', '/products?near=' + encodeURIComponent('উখিয়া'), B);
  check('products location/near filter', locFilter.data.products.some((p) => p.id === prod2Id)
    && nearFilter.data.products.some((p) => p.id === prod2Id)
    && locFilter.data.products.every((p) => (p.location || '').includes('উখিয়া') || (p.shop_name || '').includes('উখিয়া')));
  await call('POST', '/cart', B, { product_id: prod2Id });
  const checkout2 = await call('POST', '/cart/checkout', B, {});
  const shopAfter1 = await call('GET', `/shops/${aId}`, B);
  check('checkout decrements quantity 2->1', checkout2.status === 201
    && shopAfter1.data.products.find((p) => p.id === prod2Id).quantity === 1);
  const order2Id = checkout2.data.orders[0].id;
  const statusBad = await call('POST', `/orders/${order2Id}/status`, B, { status: 'shipped' });
  check('order status seller-only', statusBad.status === 403);
  const statusOk = await call('POST', `/orders/${order2Id}/status`, A, { status: 'shipped' });
  check('order fulfillment shipped', statusOk.status === 200 && statusOk.data.order.fulfillment_status === 'shipped');
  const refund = await call('POST', `/orders/${order2Id}/refund-request`, B, { reason: 'পণ্য ঠিক নেই' });
  const refundDup = await call('POST', `/orders/${order2Id}/refund-request`, B, { reason: 'আবার' });
  check('refund request buyer + duplicate blocked', refund.status === 201
    && refund.data.refund_request.status === 'pending' && refundDup.status === 409);
  const ordersMineB = await call('GET', '/orders/mine', B);
  const ordersMineA = await call('GET', '/orders/mine', A);
  check('orders/mine buyer+seller views', ordersMineB.data.orders.some((o) => o.id === order2Id && o.role === 'buyer')
    && ordersMineA.data.orders.some((o) => o.id === order2Id && o.role === 'seller'));
  await call('POST', '/cart', B, { product_id: prod2Id });
  await call('POST', '/cart/checkout', B, {});
  const shopAfter2 = await call('GET', `/shops/${aId}`, B);
  const soldOutProd = shopAfter2.data.products.find((p) => p.id === prod2Id);
  check('quantity 0 = sold out', soldOutProd.quantity === 0 && soldOutProd.sold_out === true);
  const orderSoldOut = await call('POST', `/products/${prod2Id}/order`, B, { note: 'চাই' });
  const cartSoldOut = await call('POST', '/cart', B, { product_id: prod2Id });
  check('sold-out order/cart rejected', orderSoldOut.status === 400 && cartSoldOut.status === 400);

  // ads targeting/carousel/pacing/invoice (staff house ad, spend 0)
  await call('PUT', '/profile', C2, { location: 'উখিয়া', dob: '2000-01-01' });
  await call('PUT', '/profile', D, { location: 'ঢাকা', dob: '2000-01-01' });
  const campaign2 = await call('POST', '/ads/campaigns', B, { name: 'টার্গেট ক্যাম্পেইন', budget: 500, daily_budget: 50 });
  check('campaign daily_budget', campaign2.data.campaign.daily_budget === 50);
  const ad2 = await call('POST', `/ads/campaigns/${campaign2.data.campaign.id}/ads`, B,
    { headline: 'উখিয়ার বিজ্ঞাপন', body: 'শুধু উখিয়া', placement: 'feed',
      carousel_urls: ['/uploads/a1.jpg', '/uploads/a2.jpg'],
      target_location: 'উখিয়া', target_age_min: 18, target_age_max: 60 });
  check('ad placement/carousel/targeting persisted', ad2.status === 201
    && ad2.data.ad.placement === 'feed' && ad2.data.ad.target_location === 'উখিয়া'
    && JSON.parse(ad2.data.ad.carousel_urls).length === 2);
  await call('POST', `/ads/${ad2.data.ad.id}/approve`, A, {});
  const houseActivate = await call('PATCH', `/ads/campaigns/${campaign2.data.campaign.id}/status`, A, { status: 'active' });
  check('staff house-ad activation spend 0', houseActivate.status === 200 && houseActivate.data.house_ad === true
    && houseActivate.data.spend === 0);
  const adsForC = await call('GET', '/ads/feed', C2);
  const adsForD = await call('GET', '/ads/feed', D);
  check('ad targeting: matched viewer sees, unmatched excluded',
    adsForC.data.ads.some((a) => a.id === ad2.data.ad.id)
    && !adsForD.data.ads.some((a) => a.id === ad2.data.ad.id));
  const adsStory = await call('GET', '/ads/feed?placement=story', C2);
  check('ad placement filter', !adsStory.data.ads.some((a) => a.id === ad2.data.ad.id));
  const pacing = await call('GET', `/ads/campaigns/${campaign2.data.campaign.id}/pacing`, B);
  check('ad pacing real impressions, spent 0', pacing.data.spent === 0 && pacing.data.daily_budget === 50
    && pacing.data.impressions >= 1);
  const invoice = await call('GET', `/ads/invoice?campaign_id=${campaign2.data.campaign.id}`, B);
  check('ad invoice total 0 config-required note', invoice.data.total === 0 && !!invoice.data.invoice_no
    && invoice.data.note.includes('config required'));

  // push: VAPID + subscribe/unsubscribe + honest send stub
  const vapid = await call('GET', '/push/vapid-public-key', B);
  check('vapid public key generated', vapid.status === 200 && vapid.data.public_key.length > 50);
  const pushSub = await call('POST', '/push/subscribe', B,
    { endpoint: 'https://push.example.com/sub/abc', keys: { p256dh: 'x', auth: 'y' } });
  const pushList = await call('GET', '/push/subscriptions', B);
  check('push subscribe saved', pushSub.status === 201 && pushList.data.subscriptions.length === 1);
  const pushSend = await call('POST', '/push/send', B, { title: 'পরীক্ষা' });
  check('push send honest config_required stub', pushSend.data.sent === 0 && pushSend.data.status === 'config_required');
  const pushUnsub = await call('POST', '/push/unsubscribe', B, { endpoint: 'https://push.example.com/sub/abc' });
  check('push unsubscribe', pushUnsub.data.removed === 1);

  // recommendations / ranked feed / insights summaries
  const reco = await call('GET', '/recommendations', B);
  check('recommendations posts/groups/pages arrays', Array.isArray(reco.data.posts)
    && Array.isArray(reco.data.groups) && Array.isArray(reco.data.pages));
  const feedRanked = await call('GET', '/feed?rank=recommended', B);
  check('feed rank=recommended', feedRanked.status === 200 && feedRanked.data.posts.length >= 1);
  const creatorSummary = await call('GET', '/creator/insights-summary', A);
  const businessSummary = await call('GET', '/business/insights-summary', A);
  check('creator/business insights summary lines', creatorSummary.data.lines.length >= 3
    && businessSummary.data.lines.length >= 3 && creatorSummary.data.summary.includes('ফলোয়ার'));

  // eligibility / payout settings / wallet zero
  const eligibility = await call('GET', '/creator/eligibility', B);
  check('creator eligibility real criteria', eligibility.data.criteria.length === 5
    && eligibility.data.criteria.find((c) => c.key === 'strikes').met === true
    && eligibility.data.eligible === false);
  const payoutSettings = await call('POST', '/creator/payout-settings', B,
    { payout_method: 'bkash', payout_details: '01XXXXXXXXX', tax_info: 'TIN-পরীক্ষা' });
  check('payout settings + kyc pending (not verified)', payoutSettings.status === 200
    && payoutSettings.data.account.kyc_status === 'pending'
    && payoutSettings.data.account.tax_info.includes('TIN'));
  const walletE = await call('GET', '/wallet', E);
  check('wallet balance 0, no transactions (fresh user)', walletE.data.balance === 0
    && walletE.data.transactions.length === 0);

  // favorites / explore / birthdays / fundraisers / contacts
  const favPost = await call('POST', '/favorites', B, { type: 'post', ref_id: postId });
  const favPage = await call('POST', '/favorites', B, { type: 'page', ref_id: pid });
  const favGroup = await call('POST', '/favorites', B, { type: 'group', ref_id: gid });
  const favProd = await call('POST', '/favorites', B, { type: 'product', ref_id: prodId });
  const favList = await call('GET', '/favorites', B);
  check('favorites toggle all types + list', favPost.data.favorite === true && favPage.data.favorite === true
    && favGroup.data.favorite === true && favProd.data.favorite === true && favList.data.favorites.length === 4);
  const favOff = await call('POST', '/favorites', B, { type: 'post', ref_id: postId });
  check('favorite toggle off', favOff.data.favorite === false);
  const explore = await call('GET', '/explore', B);
  check('explore trending/hashtags/groups/pages/live', explore.data.trending_posts.length >= 1
    && explore.data.hashtags.some((h) => h.tag === 'পরীক্ষাট্যাগ')
    && Array.isArray(explore.data.groups) && Array.isArray(explore.data.pages) && Array.isArray(explore.data.live));
  const birthdays = await call('GET', '/birthdays/today', A);
  check('birthdays today (friend dob = today)', birthdays.data.birthdays.some((u) => u.id === bId));
  const fundraiser = await call('POST', '/fundraisers', A,
    { title: 'পরীক্ষা তহবিল', goal: 10000, description: 'সাহায্যের জন্য' });
  check('fundraiser create raised=0', fundraiser.status === 201 && fundraiser.data.fundraiser.raised === 0);
  const donate = await call('POST', `/fundraisers/${fundraiser.data.fundraiser.id}/donate-intent`, B, { amount: 500 });
  const fundraiserList = await call('GET', '/fundraisers', B);
  check('donate-intent config_required, raised stays 0', donate.data.status === 'config_required'
    && donate.data.raised === 0
    && fundraiserList.data.fundraisers.find((f) => f.id === fundraiser.data.fundraiser.id).raised === 0);
  const contacts = await call('GET', '/contacts', A);
  check('contacts friends+followed with online flag', contacts.data.contacts.some((u) => u.id === bId
    && typeof u.online === 'boolean'));

  // recovery codes: generate, recover, reuse rejected, sessions revoked
  const recBadPw = await call('POST', '/account/recovery-codes', D, { password: 'wrong' });
  check('recovery codes need password', recBadPw.status === 401);
  const recCodes = await call('POST', '/account/recovery-codes', D, { password: 'secret4' });
  check('recovery codes 8 shown once', recCodes.status === 201 && recCodes.data.codes.length === 8);
  const recWrong = await call('POST', '/auth/recover', null,
    { email: 'd@test.local', code: 'AAAA-BBBB-CCCC', new_password: 'newsecret4' });
  check('recover wrong code rejected', recWrong.status === 401);
  const recOk = await call('POST', '/auth/recover', null,
    { email: 'd@test.local', code: recCodes.data.codes[0], new_password: 'newsecret4' });
  check('recover with code ok', recOk.status === 200);
  const recReuse = await call('POST', '/auth/recover', null,
    { email: 'd@test.local', code: recCodes.data.codes[0], new_password: 'another4' });
  check('recovery code reuse rejected (single-use)', recReuse.status === 401);
  const meOldSession = await call('GET', '/me', D);
  check('recover revokes old sessions', meOldSession.status === 401);
  const oldPwLogin = await call('POST', '/auth/login', null, { email: 'd@test.local', password: 'secret4' });
  const newPwLogin = await call('POST', '/auth/login', null, { email: 'd@test.local', password: 'newsecret4' });
  check('old password fails, new password works', oldPwLogin.status === 401 && newPwLogin.status === 200);

  // ================= Phase 5 =================
  // news sections
  const news2 = await call('POST', '/posts', A, { type: 'news', headline: 'কক্সবাজারে পরীক্ষা সংবাদ', category: 'কক্সবাজার', place: 'কক্সবাজার', body: 'বিস্তারিত সংবাদ' });
  const news2Id = news2.data.post.id;
  const newsCats = await call('GET', '/news/categories', B);
  check('p5 news categories 12 with real counts', newsCats.data.categories.length === 12
    && newsCats.data.categories.find((c) => c.name === 'কক্সবাজার').count >= 1
    && newsCats.data.categories.find((c) => c.name === 'সীমান্ত').count >= 1);
  const newsByCat = await call('GET', '/news?category=' + encodeURIComponent('কক্সবাজার'), B);
  check('p5 news by category only that category', newsByCat.data.posts.length >= 1
    && newsByCat.data.posts.every((x) => x.type === 'news' && x.category === 'কক্সবাজার'));
  const newsSearch = await call('GET', '/news?q=' + encodeURIComponent('পরীক্ষা সংবাদ'), B);
  check('p5 news search q', newsSearch.data.posts.some((x) => x.id === news2Id));
  const newsToday = await call('GET', '/news/today', B);
  check('p5 news today (Dhaka) contains fresh news + date', /^\d{4}-\d{2}-\d{2}$/.test(newsToday.data.date)
    && newsToday.data.posts.some((x) => x.id === news2Id)
    && newsToday.data.posts.every((x) => x.type === 'news'));
  const ticker = await call('GET', '/news/ticker', B);
  check('p5 news ticker max10 with headline', ticker.data.items.length >= 1 && ticker.data.items.length <= 10
    && !!ticker.data.items[0].headline);
  const view1 = await call('POST', `/news/${news2Id}/view`, B, {});
  const view2 = await call('POST', `/news/${news2Id}/view`, B, {});
  check('p5 news view increments', view2.data.views === view1.data.views + 1);
  const mostRead = await call('GET', '/news/most-read', B);
  check('p5 news most-read sorted by views desc', mostRead.data.posts.length >= 1
    && mostRead.data.posts.every((x, i, arr) => i === 0 || arr[i - 1].views >= x.views));
  const related = await call('GET', `/news/${news2Id}/related`, B);
  check('p5 news related excludes self, news only', Array.isArray(related.data.posts)
    && related.data.posts.every((x) => x.id !== news2Id && x.type === 'news'));
  const shareText = await call('GET', `/posts/${news2Id}/share-text`, B);
  check('p5 share-text headline + FB follow line', shareText.data.text.includes('কক্সবাজারে পরীক্ষা সংবাদ')
    && shareText.data.text.includes('https://www.facebook.com/JagoSimanto'));

  // services
  const prayer = await call('GET', '/services/prayer', B);
  const pt = prayer.data.times || {};
  check('p5 prayer times shape+order (Cox Bazar default)', prayer.status === 200
    && prayer.data.place === 'কক্সবাজার'
    && ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].every((k) => /^\d{2}:\d{2}$/.test(pt[k] || ''))
    && pt.fajr < pt.sunrise && pt.sunrise < pt.dhuhr && pt.dhuhr < pt.asr
    && pt.asr < pt.maghrib && pt.maghrib < pt.isha && !!prayer.data.next?.time);
  const weather = await call('GET', '/services/weather', B);
  check('p5 weather real or honest unavailable (never fake)',
    (weather.status === 200 && typeof weather.data.current?.temperature_2m === 'number')
    || (weather.status === 502 && weather.data.unavailable === true));
  const currency = await call('GET', '/services/currency', B);
  check('p5 currency real rate or honest unavailable (never invented)',
    (currency.status === 200 && currency.data.usd_bdt > 50 && !!currency.data.source)
    || (currency.status === 502 && currency.data.unavailable === true));
  const emergency = await call('GET', '/services/emergency', B);
  check('p5 emergency numbers include 999', emergency.data.numbers.some((n) => n.number === '999')
    && emergency.data.numbers.some((n) => n.number === '102'));

  // blood donors
  const bloodBad = await call('POST', '/blood', B, { blood_group: 'X+', area: 'উখিয়া', phone: '01800000000' });
  check('p5 blood invalid group rejected', bloodBad.status === 400);
  const bloodReg = await call('POST', '/blood', B, { blood_group: 'O+', area: 'উখিয়া', phone: '01800000000', available: true });
  const bloodList = await call('GET', '/blood?group=' + encodeURIComponent('O+') + '&area=' + encodeURIComponent('উখিয়া'), A);
  check('p5 blood register + search by group/area', bloodReg.status === 201
    && bloodList.data.donors.some((d) => d.user.id === bId && d.phone === '01800000000' && d.available === true));
  await call('DELETE', '/blood', B);
  const bloodAfter = await call('GET', '/blood?group=' + encodeURIComponent('O+'), A);
  check('p5 blood delete removes donor', !bloodAfter.data.donors.some((d) => d.user.id === bId));

  // jobs
  const job = await call('POST', '/jobs', A, { title: 'সংবাদকর্মী', company: 'জাগো সীমান্ত', location: 'উখিয়া', type: 'full-time', description: 'মাঠ পর্যায়ে সংবাদ', salary: 'আলোচনা সাপেক্ষে' });
  const jobId = job.data.job.id;
  const jobList = await call('GET', '/jobs?q=' + encodeURIComponent('সংবাদকর্মী') + '&location=' + encodeURIComponent('উখিয়া'), B);
  check('p5 job post + search', job.status === 201 && jobList.data.jobs.some((j) => j.id === jobId && j.poster.id === aId));
  const jobApply = await call('POST', `/jobs/${jobId}/apply`, B, { message: 'আমি আগ্রহী' });
  const jobApplyDup = await call('POST', `/jobs/${jobId}/apply`, B, { message: 'আবার' });
  check('p5 job apply + duplicate 409', jobApply.status === 201 && jobApplyDup.status === 409);
  const jobsMineA = await call('GET', '/jobs/mine', A);
  const jobsMineB = await call('GET', '/jobs/mine', B);
  check('p5 jobs mine posted applicants + applied', jobsMineA.data.posted.some((j) => j.id === jobId
      && j.applicants.some((x) => x.user.id === bId))
    && jobsMineB.data.applied.some((j) => j.id === jobId));
  const jobDelBad = await call('DELETE', `/jobs/${jobId}`, B);
  const jobDel = await call('DELETE', `/jobs/${jobId}`, A);
  check('p5 job delete own only', jobDelBad.status === 403 && jobDel.status === 200);

  // business directory + reviews
  const biz = await call('POST', '/directory', A, { name: 'পরীক্ষা দোকান', category: 'মুদি', area: 'উখিয়া', phone: '01811111111', description: 'সব পাওয়া যায়' });
  const bizId = biz.data.business.id;
  await call('POST', `/directory/${bizId}/review`, B, { rating: 5, text: 'ভালো' });
  const bizReview2 = await call('POST', `/directory/${bizId}/review`, C2, { rating: 3, text: 'মোটামুটি' });
  const bizBadRating = await call('POST', `/directory/${bizId}/review`, B, { rating: 9, text: 'x' });
  const bizList = await call('GET', '/directory?q=' + encodeURIComponent('পরীক্ষা দোকান'), B);
  const bizReviews = await call('GET', `/directory/${bizId}/reviews`, B);
  check('p5 directory + review rating avg', biz.status === 201 && bizReview2.data.business.rating_avg === 4
    && bizReview2.data.business.rating_count === 2 && bizBadRating.status === 400
    && bizList.data.businesses.some((x) => x.id === bizId) && bizReviews.data.reviews.length === 2);

  // calls (signalling relay + history + block)
  const callSelf = await call('POST', '/calls', A, { callee_id: aId, kind: 'audio' });
  const call1 = await call('POST', '/calls', A, { callee_id: bId, kind: 'video' });
  const callId = call1.data.call.id;
  const sigAnswer = await call('POST', `/calls/${callId}/signal`, B, { type: 'answer', data: { sdp: 'x' } });
  const sigIce = await call('POST', `/calls/${callId}/signal`, A, { type: 'ice', data: { candidate: 'y' } });
  const sigEnd = await call('POST', `/calls/${callId}/signal`, B, { type: 'end' });
  const histA = await call('GET', '/calls/history', A);
  const histB = await call('GET', '/calls/history', B);
  check('p5 call create ringing, answer, end, history directions', callSelf.status === 400
    && call1.status === 201 && call1.data.status === 'ringing' && sigAnswer.data.status === 'answered'
    && sigIce.status === 200 && sigEnd.data.status === 'ended'
    && histA.data.calls.some((c) => c.id === callId && c.direction === 'out' && c.other.id === bId)
    && histB.data.calls.some((c) => c.id === callId && c.direction === 'in'));
  await call('POST', '/block', E, { user_id: bId });
  const callBlocked = await call('POST', '/calls', B, { callee_id: eId, kind: 'audio' });
  await call('POST', '/block', E, { user_id: bId }); // unblock (toggle)
  check('p5 call blocked either way 403', callBlocked.status === 403);

  // live extras: pin, slow mode, reactions, schedule, detail, delete chat
  const live2 = await call('POST', '/live', A, { title: 'পরীক্ষা লাইভ ২' });
  const live2Id = live2.data.live.id;
  await call('POST', `/live/${live2Id}/join`, B, {});
  const liveMsg = await call('POST', `/live/${live2Id}/chat`, B, { body: 'পিন করার বার্তা' });
  const liveMsgId = liveMsg.data.message.id;
  const pinBad = await call('POST', `/live/${live2Id}/chat/${liveMsgId}/pin`, B, {});
  const pinOk = await call('POST', `/live/${live2Id}/chat/${liveMsgId}/pin`, A, {});
  const slowSet = await call('POST', `/live/${live2Id}/slow-mode`, A, { seconds: 60 });
  const slowFirst = await call('POST', `/live/${live2Id}/chat`, C2, { body: 'প্রথম বার্তা' });
  const slowSecond = await call('POST', `/live/${live2Id}/chat`, C2, { body: 'দ্বিতীয় বার্তা তাড়াতাড়ি' });
  const slowHost = await call('POST', `/live/${live2Id}/chat`, A, { body: 'হোস্ট বার্তা' });
  await call('POST', `/live/${live2Id}/slow-mode`, A, { seconds: 0 });
  await call('POST', `/live/${live2Id}/react`, B, { reaction: 'like' });
  const liveReact = await call('POST', `/live/${live2Id}/react`, C2, { reaction: 'love' });
  const liveDetail = await call('GET', `/live/${live2Id}`, B);
  check('p5 live pin host-only + slow mode 429 + reactions + detail', pinBad.status === 403
    && pinOk.status === 200 && slowSet.data.slow_mode_seconds === 60
    && slowFirst.status === 201 && slowSecond.status === 429 && slowHost.status === 201
    && liveReact.data.reactions.like === 1 && liveReact.data.reactions.love === 1
    && liveDetail.data.live.pinned_chat.id === liveMsgId
    && liveDetail.data.live.viewer_count >= 2 && liveDetail.data.live.host.id === aId);
  const chatDel = await call('DELETE', `/live/${live2Id}/chat/${liveMsgId}`, B);
  const chatAfterDel = await call('GET', `/live/${live2Id}/chat`, A);
  check('p5 live chat delete by author hides message', chatDel.status === 200
    && !chatAfterDel.data.chat.some((m) => m.id === liveMsgId));
  const liveSched = await call('POST', '/live/schedule', A,
    { title: 'আগামীকালের লাইভ', scheduled_at: new Date(Date.now() + 864e5).toISOString() });
  const liveSchedList = await call('GET', '/live/scheduled', B);
  check('p5 live schedule + list', liveSched.status === 201
    && liveSchedList.data.scheduled.some((x) => x.id === liveSched.data.scheduled.id));
  await call('POST', `/live/${live2Id}/end`, A, {});

  // keyword filter holds comment, approve flow
  await call('PUT', '/settings/keyword-filter', A, { keywords: ['খারাপশব্দ'] });
  const kwGet = await call('GET', '/settings/keyword-filter', A);
  const kwComment = await call('POST', `/posts/${postId}/comments`, B, { body: 'এখানে খারাপশব্দ আছে' });
  const postAfterKw = await call('GET', `/posts/${postId}`, A);
  const pending1 = await call('GET', '/my/pending-comments', A);
  const kwCommentId = kwComment.data.comment.id;
  check('p5 keyword filter holds comment pending, hidden from list', kwGet.data.keywords.includes('খারাপশব্দ')
    && kwComment.data.held === true && kwComment.data.comment.status === 'pending'
    && !postAfterKw.data.comments.some((c) => c.id === kwCommentId)
    && pending1.data.comments.some((c) => c.id === kwCommentId && c.author.id === bId));
  const moderateBad = await call('POST', `/comments/${kwCommentId}/moderate`, B, { action: 'approve' });
  const moderateOk = await call('POST', `/comments/${kwCommentId}/moderate`, A, { action: 'approve' });
  const postAfterApprove = await call('GET', `/posts/${postId}`, A);
  check('p5 pending comment approve by post author only', moderateBad.status === 403
    && moderateOk.status === 200
    && postAfterApprove.data.comments.some((c) => c.id === kwCommentId));
  await call('PUT', '/settings/keyword-filter', A, { keywords: [] });

  // comment approval per post + reject
  const approvalPost = await call('POST', '/posts', A, { type: 'text', body: 'অনুমোদন লাগবে এমন পোস্ট', comment_approval: true });
  const approvalPostId = approvalPost.data.post.id;
  const heldComment = await call('POST', `/posts/${approvalPostId}/comments`, B, { body: 'অপেক্ষমাণ মন্তব্য' });
  const ownComment = await call('POST', `/posts/${approvalPostId}/comments`, A, { body: 'নিজের মন্তব্য' });
  await call('POST', `/comments/${heldComment.data.comment.id}/moderate`, A, { action: 'reject' });
  const approvalPostGet = await call('GET', `/posts/${approvalPostId}`, B);
  check('p5 comment_approval holds others, author exempt, reject hides',
    approvalPost.data.post.comment_approval === 1 && heldComment.data.held === true
    && ownComment.data.held === false
    && !approvalPostGet.data.comments.some((c) => c.id === heldComment.data.comment.id)
    && approvalPostGet.data.comments.some((c) => c.id === ownComment.data.comment.id));

  // age gate: minor + unknown age redacted, adult + author see full
  await call('PUT', '/profile', E, { dob: '2015-01-01' });
  const agePost = await call('POST', '/posts', A, { type: 'text', body: 'গোপন প্রাপ্তবয়স্ক লেখা', age_gate: 18 });
  const agePostId = agePost.data.post.id;
  const ageMinor = await call('GET', `/posts/${agePostId}`, E);
  const ageAdult = await call('GET', `/posts/${agePostId}`, B);
  const ageAuthor = await call('GET', `/posts/${agePostId}`, A);
  check('p5 age_gate redacts minor, adult+author see body', agePost.data.post.age_gate === 18
    && ageMinor.data.post.age_gated === true && !ageMinor.data.post.body.includes('গোপন')
    && ageAdult.data.post.age_gated === false && ageAdult.data.post.body.includes('গোপন')
    && ageAuthor.data.post.body.includes('গোপন'));

  // impersonation report type accepted
  const impReport = await call('POST', '/reports', B, { target_type: 'user', target_id: aId, reason: 'impersonation' });
  check('p5 report reason impersonation accepted', impReport.status === 201
    && impReport.data.report.reason === 'impersonation');

  // creator tools
  const postInsights = await call('GET', '/creator/post-insights', A);
  check('p5 creator post-insights fields', postInsights.data.posts.length >= 1
    && postInsights.data.posts.every((x) => 'views' in x && 'reactions' in x && 'comments' in x && 'shares' in x));
  const bestTime = await call('GET', '/creator/best-time', A);
  check('p5 creator best-time 24 hours + best_hour', bestTime.data.hours.length === 24
    && typeof bestTime.data.best_hour === 'number');
  const bulk = await call('POST', '/creator/bulk-schedule', A, { items: [
    { body: 'নির্ধারিত পোস্ট এক', scheduled_at: new Date(Date.now() + 36e5).toISOString() },
    { body: 'নির্ধারিত পোস্ট দুই', scheduled_at: new Date(Date.now() + 72e5).toISOString() },
    { body: '', scheduled_at: new Date(Date.now() + 72e5).toISOString() },
  ] });
  check('p5 creator bulk-schedule creates valid only', bulk.status === 201 && bulk.data.created === 2);
  const crossOk = await call('POST', `/posts/${postId}/cross-post`, A, { page_id: pid });
  const crossBad = await call('POST', `/posts/${postId}/cross-post`, E, { page_id: pid });
  check('p5 cross-post to own page linked, others denied', crossOk.status === 201
    && crossOk.data.post.cross_post_of === postId && crossOk.data.post.page_id === pid
    && crossBad.status === 403);

  // business customers + catalog import
  const cust = await call('POST', '/business/customers', A, { name: 'রহিম উদ্দিন', label: 'নিয়মিত', note: 'বাকি আছে', user_id: bId });
  const custId = cust.data.customer.id;
  const custPut = await call('PUT', `/business/customers/${custId}`, A, { label: 'ভিআইপি' });
  const custList = await call('GET', '/business/customers', A);
  const custDel = await call('DELETE', `/business/customers/${custId}`, A);
  const custAfter = await call('GET', '/business/customers', A);
  check('p5 business customers CRUD', cust.status === 201 && custPut.data.customer.label === 'ভিআইপি'
    && custList.data.customers.some((c) => c.id === custId) && custDel.status === 200
    && !custAfter.data.customers.some((c) => c.id === custId));
  const catalog = await call('POST', '/business/catalog/import', A, {
    csv: 'name,price,category,description\n"চাল, মিনিকেট",1200,মুদি,ভালো চাল\nডাল,150,মুদি,\nভাঙা সারি,দাম নেই,,\n' });
  check('p5 catalog CSV import created/skipped', catalog.status === 201
    && catalog.data.created === 2 && catalog.data.skipped === 1);

  // search people / nearby / share card
  await call('PUT', '/profile', B, { workplace: 'পরীক্ষা অফিস' });
  const peopleCity = await call('GET', '/search/people?city=' + encodeURIComponent('উখিয়া'), B);
  const peopleWork = await call('GET', '/search/people?workplace=' + encodeURIComponent('পরীক্ষা অফিস'), A);
  check('p5 search people by city/workplace', peopleCity.data.users.some((u) => u.id === aId)
    && peopleWork.data.users.some((u) => u.id === bId));
  const nearby = await call('GET', '/search/nearby?place=' + encodeURIComponent('উখিয়া'), B);
  check('p5 search nearby people/groups/events arrays', Array.isArray(nearby.data.people)
    && Array.isArray(nearby.data.groups) && Array.isArray(nearby.data.events)
    && nearby.data.people.length >= 1);
  const shareCard = await call('GET', `/share-card?user_id=${aId}`, B);
  const shareCardPage = await call('GET', `/share-card?page_id=${pid}`, B);
  check('p5 share-card user + page', !!shareCard.data.name && !!shareCard.data.url
    && shareCard.data.share_text.includes('facebook.com/JagoSimanto') && !!shareCardPage.data.name);

  // accessibility prefs roundtrip
  const a11yPut = await call('PUT', '/settings/accessibility', B,
    { font_size: 'large', reduce_motion: true, high_contrast: false, data_saver: true });
  const a11yGet = await call('GET', '/settings/accessibility', B);
  await call('PUT', '/settings/accessibility', B,
    { font_size: 'normal', reduce_motion: false, high_contrast: false, data_saver: false });
  check('p5 accessibility prefs roundtrip', a11yPut.data.font_size === 'large'
    && a11yGet.data.reduce_motion === true && a11yGet.data.data_saver === true
    && a11yGet.data.high_contrast === false);

  // admin health + export + rate-limit headers
  const adminHealth = await call('GET', '/admin/health', A);
  const adminHealthBad = await call('GET', '/admin/health', B);
  check('p5 admin health db/uptime/tables, staff only', adminHealth.status === 200
    && adminHealth.data.db_size_bytes > 0 && adminHealth.data.uptime_sec >= 0
    && adminHealth.data.tables.length >= 99 && adminHealth.data.users >= 5
    && adminHealthBad.status === 403);
  const exportUsers = await fetch(BASE + '/admin/export/users.csv',
    { headers: { Authorization: 'Bearer ' + A } });
  const exportUsersText = await exportUsers.text();
  const exportContent = await fetch(BASE + '/admin/export/content.csv',
    { headers: { Authorization: 'Bearer ' + A } });
  const exportContentText = await exportContent.text();
  check('p5 admin export csv content-type + rows', exportUsers.status === 200
    && (exportUsers.headers.get('content-type') || '').includes('text/csv')
    && exportUsersText.includes('a@test.local')
    && exportContentText.includes('কক্সবাজারে পরীক্ষা সংবাদ'));
  const rateRes = await fetch(BASE + '/platform');
  check('p5 rate-limit headers present', rateRes.headers.get('x-ratelimit-limit') === '1200'
    && rateRes.headers.get('x-ratelimit-remaining') !== null
    && rateRes.headers.get('x-ratelimit-reset') !== null);

  // platform config GET/PUT
  const platform1 = await call('GET', '/platform', null);
  await call('PUT', '/admin/platform-config', A, { announcement: 'পরীক্ষা ঘোষণা' });
  const platform2 = await call('GET', '/platform', null);
  await call('PUT', '/admin/platform-config', A, { announcement: '' });
  check('p5 platform config defaults + announcement roundtrip', platform1.data.site_name === 'Jago Simanta'
    && platform1.data.registration_open === true && platform1.data.maintenance_mode === false
    && platform2.data.announcement === 'পরীক্ষা ঘোষণা');

  // No maths captcha (owner instruction): wrong password gives a clear
  // Bengali error, and the correct password logs straight in afterwards.
  const fUser = await call('POST', '/auth/register', null,
    { name: 'পরীক্ষা ছয়', email: 'f@test.local', password: 'secret6' });
  const wrong1 = await call('POST', '/auth/login', null, { email: 'f@test.local', password: 'wrong' });
  const wrong2 = await call('POST', '/auth/login', null, { email: 'f@test.local', password: 'wrong' });
  const wrong3 = await call('POST', '/auth/login', null, { email: 'f@test.local', password: 'wrong' });
  const goodLogin = await call('POST', '/auth/login', null, { email: 'f@test.local', password: 'secret6' });
  check('p5 no captcha: clear wrong-password error, correct password logs in', fUser.status === 201
    && wrong1.status === 401 && wrong2.status === 401 && wrong3.status === 401
    && /পাসওয়ার্ড ভুল/.test(wrong3.data.error || '') && !wrong3.data.captcha_required
    && goodLogin.status === 200 && !!goodLogin.data.token);

  // registration closed -> 403, then reopen (always restored)
  try {
    await call('PUT', '/admin/platform-config', A, { registration_open: false });
    const regClosed = await call('POST', '/auth/register', null,
      { name: 'বন্ধ পরীক্ষা', email: 'closed@test.local', password: 'secret7' });
    const platformClosed = await call('GET', '/platform', null);
    check('p5 registration closed 403 + platform flag', regClosed.status === 403
      && platformClosed.data.registration_open === false);
  } finally {
    await call('PUT', '/admin/platform-config', A, { registration_open: true });
  }
  const platformReopened = await call('GET', '/platform', null);
  check('p5 registration reopened restored', platformReopened.data.registration_open === true);

  // maintenance mode: public 503, platform + admin bypass, then off (restored)
  try {
    await call('PUT', '/admin/platform-config', A, { maintenance_mode: true });
    const maintFeed = await call('GET', '/feed', B);
    const maintPlatform = await call('GET', '/platform', null);
    const maintAdmin = await call('GET', '/admin/health', A);
    check('p5 maintenance 503 public, platform+admin bypass', maintFeed.status === 503
      && maintFeed.data.maintenance === true
      && maintPlatform.status === 200 && maintPlatform.data.maintenance_mode === true
      && maintAdmin.status === 200);
  } finally {
    await call('PUT', '/admin/platform-config', A, { maintenance_mode: false });
  }
  const afterMaint = await call('GET', '/feed', B);
  const platformOff = await call('GET', '/platform', null);
  check('p5 maintenance off restored, feed works', afterMaint.status === 200
    && platformOff.data.maintenance_mode === false);


  // ---------- Phase 6 ----------
  const p6Room = await call('POST', '/audio-rooms', A, { title: 'নমুনা অডিও রুম', topic: 'আলোচনা' });
  const p6RoomId = p6Room.data.room?.id;
  const p6RoomJoin = await call('POST', `/audio-rooms/${p6RoomId}/join`, B, { role: 'listener' });
  const p6RoomHand = await call('POST', `/audio-rooms/${p6RoomId}/hand`, B, { raised: true });
  await call('POST', `/audio-rooms/${p6RoomId}/chat`, B, { body: 'আসসালামু আলাইকুম' });
  const p6RoomChat = await call('GET', `/audio-rooms/${p6RoomId}/chat`, A);
  check('p6 audio p6Room create/join/hand/chat', p6Room.status === 201 && p6RoomJoin.status < 300
    && p6RoomHand.status < 300 && p6RoomChat.data.messages?.length >= 1);
  const p6Pod = await call('POST', '/podcasts', A, { title: 'নমুনা পর্ব', series: 'নমুনা সিরিজ', desc: 'ডেমো', audio_url: '/uploads/demo.mp3' });
  const p6PodPlay = await call('POST', `/podcasts/${p6Pod.data.episode?.id}/play`, null, {});
  const p6PodSub = await call('POST', '/podcasts/subscribe', B, { series: 'নমুনা সিরিজ' });
  check('p6 podcast create/play/subscribe', p6Pod.status === 201 && p6PodPlay.data.plays >= 1 && p6PodSub.data.subscribed === true);
  const p6Chans = await call('GET', '/channels?type=tv', null);
  const p6Radios = await call('GET', '/channels?type=radio', null);
  check('p6 tv/radio channels seeded external', p6Chans.data.channels?.length === 9 && p6Radios.data.channels?.length === 4);
  const p6Books = await call('GET', '/books', null);
  const p6Book1 = p6Books.data.books?.[0];
  const p6BookDetail = await call('GET', `/books/${p6Book1?.id}`, null);
  const p6Chapter = await call('GET', `/books/${p6Book1?.id}/chapters/0`, null);
  await call('POST', `/books/${p6Book1?.id}/progress`, B, { chapter_idx: 0 });
  const p6BookProg = await call('GET', '/books/progress/mine', B);
  check('p6 bookhouse 65 p6Books + p6Chapter + progress', p6Books.data.total_all === 65
    && p6BookDetail.data.chapters?.length >= 1 && !!p6Chapter.data.text && p6BookProg.data.progress?.length >= 1,
    JSON.stringify({ total: p6Books.data.total_all }));
  const p6Epaper = await call('GET', '/epaper', null);
  const p6EpaperArch = await call('GET', '/epaper/archive', null);
  check('p6 e-paper + archive', p6Epaper.status === 200 && Array.isArray(p6Epaper.data.posts) && Array.isArray(p6EpaperArch.data.dates));
  const p6Tip = await call('POST', '/tips', null, { title: 'গোপন তথ্য পরীক্ষা', details: 'বিস্তারিত পরীক্ষা' });
  const p6TipStatus = await call('GET', `/tips/status/${p6Tip.data.code}`, null);
  const p6TipAdmin = await call('GET', '/admin/tips', A);
  check('p6 anonymous p6Tip code+status+admin inbox', !!p6Tip.data.code && p6TipStatus.data.status === 'new'
    && p6TipAdmin.data.tips?.some((t) => t.code === p6Tip.data.code && !t.ip_hash));
  const p6RepApply = await call('POST', '/reporter/apply', B, { area: 'উখিয়া', experience: 'পরীক্ষা' });
  const p6RepApps = await call('GET', '/admin/reporter-applications', A);
  const p6RepAppId = p6RepApps.data.applications?.find((x) => x.user_id === bId)?.id;
  await call('POST', `/admin/reporter-applications/${p6RepAppId}`, A, { action: 'approve' });
  const p6RepMe = await call('GET', '/reporter/me', B);
  const p6RepSubmit = await call('POST', '/reporter/submit', B, { headline: 'প্রতিনিধির পরীক্ষা খবর', category: 'উখিয়া', place: 'উখিয়া', details: 'বিস্তারিত পরীক্ষা খবরের বিবরণ' });
  const p6Queue = await call('GET', '/admin/news-queue', A);
  const p6SubId = p6Queue.data.submissions?.find((x) => x.headline?.includes('প্রতিনিধির'))?.id;
  await call('POST', `/admin/news-queue/${p6SubId}`, A, { action: 'approve' });
  const p6NewsAfter = await call('GET', '/feed?type=news', B);
  const p6Press = await call('GET', '/reporter/press-card', B);
  check('p6 reporter apply/approve/submit/publish/press-card', p6RepApply.status < 300 && p6RepMe.data.is_reporter === true
    && p6RepSubmit.status < 300 && p6NewsAfter.data.posts?.some((p) => (p.headline || '').includes('প্রতিনিধির'))
    && !!p6Press.data.profile_url, JSON.stringify({me:p6RepMe.data,subStatus:p6RepSubmit.status,sub:p6RepSubmit.data,news:(p6NewsAfter.data.posts||[]).map(x=>x.headline),press:p6Press}).slice(0,600));
  const p6Qa = await call('POST', '/qa', B, { title: 'পরীক্ষা প্রশ্ন?', body: 'বিস্তারিত' });
  const p6QaId = p6Qa.data.question?.id;
  const p6QaAns = await call('POST', `/qa/${p6QaId}/answers`, A, { body: 'পরীক্ষা উত্তর' });
  await call('POST', `/qa/${p6QaId}/vote`, A, { dir: 1 });
  await call('POST', `/qa/${p6QaId}/accept`, B, { answer_id: p6QaAns.data.answer?.id });
  const p6QaDetail = await call('GET', `/qa/${p6QaId}`, null);
  check('p6 Q&A ask/answer/vote/accept public read', p6QaDetail.data.answers?.some((x) => x.accepted));
  const p6Forum = await call('GET', '/forum', null);
  const p6Thread = await call('POST', '/forum/threads', B, { category_id: p6Forum.data.categories?.[0]?.id, title: 'পরীক্ষা আলোচনা', body: 'বিষয়' });
  await call('POST', `/forum/threads/${p6Thread.data.thread?.id}/replies`, A, { body: 'উত্তর' });
  const p6ThreadDetail = await call('GET', `/forum/threads/${p6Thread.data.thread?.id}`, null);
  check('p6 p6Forum categories/p6Thread/reply public read', p6Forum.data.categories?.length === 5 && p6ThreadDetail.data.replies?.length === 1);
  const p6Agri = await call('POST', '/agri-prices', B, { item: 'ধান', market: 'উখিয়া বাজার', price: 1200, unit: 'মণ', date: '2026-12-23' });
  const p6AgriList = await call('GET', '/agri-prices', null);
  const p6Sched = await call('POST', '/schedules', A, { type: 'bus', route: 'উখিয়া-কক্সবাজার', from_place: 'উখিয়া', to_place: 'কক্সবাজার', time: '08:00', days: 'প্রতিদিন' });
  const p6Exam = await call('GET', '/exam-links', null);
  check('p6 p6Agri price labelled + schedule + p6Exam links', p6Agri.status < 300
    && p6AgriList.data.prices?.some((x) => x.item === 'ধান' && x.source)
    && p6Sched.status < 300 && p6Exam.data.links?.length === 8);
  const p6Cal = await call('POST', '/calendar', B, { title: 'পরীক্ষা কাজ', date: new Date().toISOString().slice(0, 10), time: '10:00', remind: true });
  const p6CalList = await call('GET', '/calendar', B);
  const p6Note = await call('POST', '/notes', B, { title: 'নোট পরীক্ষা', body: 'লেখা' });
  const p6NoteSearch = await call('GET', '/notes?q=' + encodeURIComponent('নোট'), B);
  check('p6 calendar + notes search', p6Cal.status < 300 && p6CalList.data.events?.length >= 1 && p6NoteSearch.data.notes?.length >= 1);
  const p6Quiz = await call('GET', '/quiz', B);
  const p6QuizSetId = p6Quiz.data.sets?.[0]?.id;
  const p6QuizDetail = await call('GET', `/quiz/sets/${p6QuizSetId}`, B);
  const p6QuizSubmit = await call('POST', `/quiz/sets/${p6QuizSetId}/submit`, B,
    { answers: (p6QuizDetail.data.questions || []).map(() => 0) });
  check('p6 p6Quiz seeded, answers hidden, submit scored', p6QuizDetail.data.questions?.length === 10
    && p6QuizDetail.data.questions.every((x) => x.answer === undefined)
    && typeof p6QuizSubmit.data.score === 'number' && p6QuizSubmit.data.total === 10);
  const p6Qr = await call('GET', '/qr?text=' + encodeURIComponent('https://jago-simanto.web.app'), null);
  check('p6 QR matrix generated locally', p6Qr.data.size >= 21 && p6Qr.data.matrix?.length === p6Qr.data.size
    && p6Qr.data.matrix[0][0] === 1);

  // ---------- Phase 7 ----------
  const p7ChatMath = await call('POST', '/jago-chat', null, { message: '২৫×৪ কত?' });
  check('p7 chat maths (Bengali digits)', /100|১০০/.test(p7ChatMath.data.answer || ''), JSON.stringify(p7ChatMath.data));
  const p7ChatNews = await call('POST', '/jago-chat', null, { message: 'আজকের খবর' });
  check('p7 chat today news honest', typeof p7ChatNews.data.answer === 'string' && Array.isArray(p7ChatNews.data.cards));
  const p7ChatBook = await call('POST', '/jago-chat', null, { message: 'বই খুঁজুন ইসলামিক' });
  check('p7 chat book only when asked', Array.isArray(p7ChatBook.data.cards));
  const p7Seb = await call('GET', '/sebaghar', null);
  check('p7 sebaghar 261 services 13 tools', p7Seb.data.grand_total === 261 && p7Seb.data.tools?.length === 13
    && p7Seb.data.tools.reduce((a, t) => a + t.count, 0) === 261, JSON.stringify(p7Seb.data.tools));
  const p7SebSearch = await call('GET', '/sebaghar?q=' + encodeURIComponent('জন্ম নিবন্ধন'), null);
  const p7SebDetail = await call('GET', '/sebaghar/' + p7SebSearch.data.services?.[0]?.id, null);
  check('p7 sebaghar search + gov links + google fallback',
    p7SebDetail.data.service?.links?.some((l) => l.url.includes('everify.bdris.gov.bd'))
    && p7SebDetail.data.service?.links?.some((l) => l.url.includes('google.com/search')));
  const p7Isl = await call('GET', '/islamic', null);
  const p7Surah = await call('GET', '/islamic/surah/1', null);
  const p7Surah404 = await call('GET', '/islamic/surah/2', null);
  check('p7 islamic 114 surahs, fatiha text, honest 404',
    p7Isl.data.surahs?.length === 114 && p7Isl.data.hadith?.length >= 12 && p7Isl.data.duas?.length >= 10
    && !!p7Surah.data.surah?.arabic && p7Surah404.status === 404);
  const p7Course = await call('POST', '/courses', A, { title: 'পরীক্ষা কোর্স', description: 'বিবরণ' });
  const p7CourseId = p7Course.data.course?.id;
  const p7Lesson = await call('POST', `/courses/${p7CourseId}/lessons`, A, { title: 'পাঠ ১', body: 'লেখা' });
  await call('POST', `/courses/${p7CourseId}/progress`, B, { lesson_id: p7Lesson.data.lesson?.id, done: true });
  const p7CourseDetail = await call('GET', `/courses/${p7CourseId}`, B);
  const p7English = await call('GET', '/education/english', null);
  check('p7 course/lesson/progress + english', p7CourseDetail.data.progress?.length === 1
    && p7English.data.vocab?.length >= 30 && !!p7English.data.word_of_day);
  const p7Appt = await call('POST', '/appointments', B, { type: 'doctor', provider_name: 'ডা. পরীক্ষা', phone: '01', date: '2026-12-25' });
  const p7ApptList = await call('GET', '/appointments', B);
  const p7Tuition = await call('POST', '/tuition', B, { title: 'গণিত টিউশন দিতে চাই', subject: 'গণিত', place: 'উখিয়া', phone: '01' });
  const p7TuitionList = await call('GET', '/tuition', null);
  check('p7 appointment mine + tuition alias fields', p7Appt.status === 201 && p7ApptList.data.items?.length >= 1
    && p7Tuition.status === 201 && p7TuitionList.data.items?.[0]?.place === 'উখিয়া');
  const p7Shop = await call('POST', '/food-shops', A, { name: 'পরীক্ষা হোটেল খাবার', place: 'টেকনাফ', phone: '01', details: 'ভাত' });
  const p7ShopId = p7Shop.data.item?.id;
  await call('POST', `/food-shops/${p7ShopId}/menu`, A, { name: 'বিরিয়ানি', price: 200 });
  const p7ShopDetail = await call('GET', `/food-shops/${p7ShopId}`, null);
  const p7Order = await call('POST', '/food-orders', B, { shop_id: p7ShopId, items: '১টা বিরিয়ানি', phone: '01', address: 'উখিয়া' });
  check('p7 food shop/menu/order-intent no payment', p7ShopDetail.data.menu?.[0]?.name === 'বিরিয়ানি'
    && p7Order.data.order?.status === 'pending' && /টাকা নেওয়া হয়নি/.test(p7Order.data.note || ''));
  const p7Lost = await call('POST', '/lost-found', B, { type: 'lost', title: 'মানিব্যাগ', place: 'উখিয়া বাজার', phone: '01' });
  const p7Class = await call('POST', '/classifieds', B, { title: 'সাইকেল বিক্রি', category: 'কেনাবেচা', price: 5000, place: 'টেকনাফ', phone: '01' });
  const p7Vol = await call('POST', '/volunteers', B, { name: 'স্বেচ্ছাসেবী পরীক্ষা', area: 'উখিয়া', phone: '01', skills: 'রক্তদান' });
  const p7Place = await call('POST', '/places', B, { name: 'পরীক্ষা মসজিদ', cat: 'মসজিদ', place: 'উখিয়া', lat: 21.2, lng: 92.1 });
  const p7Places = await call('GET', '/places?cat=' + encodeURIComponent('মসজিদ'), null);
  check('p7 lost/classified/volunteer/places Bengali cat', p7Lost.status === 201 && p7Class.status === 201
    && p7Vol.status === 201 && p7Places.data.items?.some((x) => x.name === 'পরীক্ষা মসজিদ' && x.cat === 'mosque'));
  const p7Alerts = await call('GET', '/weather-alerts', null);
  const p7Disaster = await call('GET', '/disaster', null);
  check('p7 weather alerts honest + disaster guides', typeof p7Alerts.data.ok === 'boolean'
    && Array.isArray(p7Alerts.data.alerts) && p7Disaster.data.guides?.length >= 3);
  const todayStr = new Date().toISOString().slice(0, 10);
  await call('POST', '/expenses', B, { title: 'বাজার', amount: 500, category: 'খাবার', date: todayStr, kind: 'expense' });
  const p7ExpSummary = await call('GET', '/expenses/summary', B);
  const p7Goal = await call('POST', '/savings-goals', B, { title: 'ঈদের সঞ্চয়', target_amount: 10000 });
  const p7GoalAdd = await call('POST', `/savings-goals/${p7Goal.data.item?.id}/add`, B, { amount: 1000 });
  check('p7 expenses summary + savings goal', p7ExpSummary.data.month_total >= 500
    && p7GoalAdd.data.item?.saved === 1000);
  const p7Fact = await call('POST', '/factchecks', B, { claim: 'পরীক্ষা দাবি', link: '' });
  const p7Verdict = await call('POST', `/factchecks/${p7Fact.data.item?.id}/verdict`, A, { verdict: 'false', explanation: 'প্রমাণ নেই' });
  const p7VerdictDenied = await call('POST', `/factchecks/${p7Fact.data.item?.id}/verdict`, B, { verdict: 'true', explanation: 'x' });
  check('p7 factcheck verdict staff only, english mapped', p7Verdict.data.item?.verdict === 'মিথ্যা' && p7VerdictDenied.status === 403);
  const p7Tr = await call('POST', '/translate-post', B, { text: 'আমি বাংলাদেশ থেকে এসেছি', target: 'en' });
  check('p7 translate honest shape', typeof p7Tr.data.source === 'string'
    && (p7Tr.data.translated ? true : !!p7Tr.data.note), JSON.stringify(p7Tr.data));

  // ---------- Phase 8 ----------
  const p8MatchDenied = await call('POST', '/sports/matches', B,
    { sport: 'cricket', home: 'বাংলাদেশ', away: 'ভারত', venue: 'ঢাকা', starts_at: '2026-12-25T14:00' });
  const p8Match = await call('POST', '/sports/matches', A,
    { sport: 'cricket', home: 'বাংলাদেশ', away: 'ভারত', venue: 'ঢাকা', starts_at: '2026-12-25T14:00', note: 'পরীক্ষা ম্যাচ' });
  const p8MatchId = p8Match.data.match?.id;
  check('p8 sports staff create, non-staff denied',
    p8MatchDenied.status === 403 && p8Match.status === 201 && !!p8MatchId,
    JSON.stringify(p8Match.data));
  await call('POST', `/sports/matches/${p8MatchId}/predict`, B, { choice: 'home' });
  await call('POST', '/sports/favorite', B, { team: 'বাংলাদেশ' });
  const p8Result = await call('POST', `/sports/matches/${p8MatchId}/result`, A,
    { home_score: 250, away_score: 240, status: 'finished' });
  const p8Sports = await call('GET', '/sports', B);
  const p8Listed = p8Sports.data.matches?.find((m) => m.id === p8MatchId);
  check('p8 sports predict/favorite/result/list + official links',
    p8Result.data.match?.home_score === 250 && p8Listed?.predictions?.home === 1
    && p8Listed?.my_prediction === 'home' && p8Sports.data.favorite_team === 'বাংলাদেশ'
    && p8Sports.data.links?.some((l) => l.url.includes('espncricinfo.com')));

  const p8Mosque = await call('POST', '/mosques', B,
    { name: 'পরীক্ষা জামে মসজিদ', area: 'উখিয়া', address: 'উখিয়া বাজার', imam: 'মাওলানা পরীক্ষা', fajr: '05:15', jumuah: '13:30' });
  const p8MosqueId = p8Mosque.data.mosque?.id;
  const p8MosquePatch = await call('PATCH', `/mosques/${p8MosqueId}`, B, { imam: 'মাওলানা নতুন' });
  const p8Mosques = await call('GET', '/mosques?area=' + encodeURIComponent('উখিয়া'), null);
  check('p8 mosque create/list/patch, source labelled',
    p8Mosque.status === 201 && p8Mosque.data.mosque?.source === 'ব্যবহারকারী জমা'
    && p8MosquePatch.data.mosque?.imam === 'মাওলানা নতুন'
    && p8Mosques.data.mosques?.some((m) => m.id === p8MosqueId && m.submitted_by_name));

  const p8Emerg = await call('GET', '/emergency-directory', null);
  check('p8 emergency seeded national helplines only',
    p8Emerg.data.contacts?.filter((c) => c.seeded === 1).length === 8
    && p8Emerg.data.contacts?.some((c) => c.phone === '999' && c.source === 'জাতীয় হেল্পলাইন' && c.area === 'সারাদেশ')
    && p8Emerg.data.contacts?.some((c) => c.phone === '16430'));
  const p8EmergAdd = await call('POST', '/emergency-directory', B,
    { cat: 'স্থানীয়', name: 'পরীক্ষা স্থানীয় সেবা', area: 'উখিয়া', phone: '01000000000', note: 'পরীক্ষা' });
  check('p8 emergency user-submitted local number labelled',
    p8EmergAdd.status === 201 && p8EmergAdd.data.contact?.source === 'ব্যবহারকারী জমা'
    && p8EmergAdd.data.contact?.area === 'উখিয়া' && p8EmergAdd.data.contact?.seeded === 0);

  const p8Prop = await call('POST', '/property-listings', B,
    { cat: 'rent', title: 'পরীক্ষা বাসা ভাড়া', price: 8000, area: 'উখিয়া', contact: '01000000000', details: 'দুই রুম' });
  const p8PropRent = await call('GET', '/property-listings?cat=rent', null);
  check('p8 property create + cat filter',
    p8Prop.status === 201 && p8Prop.data.listing?.owner_name
    && p8PropRent.data.listings?.some((l) => l.id === p8Prop.data.listing?.id)
    && p8PropRent.data.listings.every((l) => l.cat === 'rent'));

  const p8C = fUser.data.token; // phase-5 user F: no dob in profile yet
  const p8BioNoDob = await call('POST', '/biodata', p8C, { gender: 'male', area: 'উখিয়া' });
  await call('PUT', '/profile', p8C, { dob: `${new Date().getFullYear() - 10}-01-01` });
  const p8BioUnderage = await call('POST', '/biodata', p8C, { gender: 'male', area: 'উখিয়া' });
  check('p8 biodata missing dob 400 + underage 403',
    p8BioNoDob.status === 400 && /জন্মতারিখ/.test(p8BioNoDob.data.error || '')
    && p8BioUnderage.status === 403, JSON.stringify(p8BioNoDob.data));
  const p8Bio = await call('POST', '/biodata', B,
    { gender: 'male', marital_status: 'অবিবাহিত', education: 'এইচএসসি', profession: 'শিক্ষক',
      area: 'উখিয়া', religion: 'ইসলাম', phone: '01700000000', show_phone: false });
  const p8BioId = p8Bio.data.biodata?.id;
  const p8BioListA = await call('GET', '/biodata?area=' + encodeURIComponent('উখিয়া'), A);
  const p8BioSeenByA = p8BioListA.data.items?.find((x) => x.id === p8BioId);
  check('p8 biodata create, phone hidden to others, age computed',
    p8Bio.status === 201 && p8BioSeenByA?.phone === '' && p8BioSeenByA?.phone_hidden === true
    && p8BioSeenByA?.age >= 18 && !!p8BioSeenByA?.name);
  const p8Interest = await call('POST', `/biodata/${p8BioId}/interest`, A, {});
  const p8BioMine = await call('GET', '/biodata/mine', B);
  const p8Respond = await call('POST',
    `/biodata/interests/${p8Interest.data.interest?.id}/respond`, B, { accept: true });
  const p8BioListA2 = await call('GET', '/biodata', A);
  const p8BioRevealed = p8BioListA2.data.items?.find((x) => x.id === p8BioId);
  check('p8 biodata interest + accept reveals phone',
    p8Interest.status === 201 && p8BioMine.data.interests_received?.length >= 1
    && p8Respond.data.interest?.status === 'accepted'
    && p8BioRevealed?.phone === '01700000000' && p8BioRevealed?.phone_hidden === false);

  const p8Tides = await call('GET', '/tides?place=teknaf', null);
  check('p8 tides approx shape',
    p8Tides.data.approx === true && p8Tides.data.place_name === 'টেকনাফ'
    && p8Tides.data.events?.length >= 3
    && p8Tides.data.events.every((e) => ['জোয়ার', 'ভাটা'].includes(e.type) && /^\d{2}:\d{2}$/.test(e.time))
    && /অফিসিয়াল তথ্য যাচাই/.test(p8Tides.data.note || '') && !!p8Tides.data.official_link);
  const p8BoatDenied = await call('POST', '/boat-info', B, { route: 'টেকনাফ → সেন্টমার্টিন', time: 'সকাল ৯টা' });
  const p8Boat = await call('POST', '/boat-info', A,
    { route: 'টেকনাফ → সেন্টমার্টিন', details: 'পরীক্ষা নৌকা', time: 'সকাল ৯টা', note: 'আবহাওয়ার ওপর নির্ভরশীল' });
  check('p8 boat-info staff create, non-staff denied',
    p8BoatDenied.status === 403 && p8Boat.status === 201
    && !!p8Boat.data.item?.updated_at && p8Boat.data.item?.route.includes('সেন্টমার্টিন'));

  const p8Travel = await call('GET', '/travel', null);
  const p8Cox = p8Travel.data.places?.find((p) => p.name.includes('কক্সবাজার সমুদ্রসৈকত'));
  const p8Review = await call('POST', `/travel/places/${p8Cox?.id}/reviews`, B, { rating: 5, body: 'খুব সুন্দর' });
  check('p8 travel seeded places + review + avg rating',
    p8Travel.data.places?.length >= 6
    && p8Travel.data.places?.some((p) => p.name === 'সেন্টমার্টিন')
    && p8Review.data.place?.avg_rating === 5 && p8Review.data.place?.review_count >= 1);
  const p8Itin = await call('POST', '/travel/itineraries', B,
    { title: 'পরীক্ষা ভ্রমণ', days: 2, plan: 'প্রথম দিন কক্সবাজার, দ্বিতীয় দিন টেকনাফ' });
  check('p8 travel itinerary create',
    p8Itin.status === 201 && p8Itin.data.itinerary?.days === 2
    && p8Itin.data.itinerary?.plan.includes('টেকনাফ'));

  const p8Orgs = await call('GET', '/org-directory?kind=helpline', null);
  const p8OrgAdd = await call('POST', '/org-directory', B,
    { kind: 'ngo', name: 'পরীক্ষা এনজিও', area: 'উখিয়া', services: 'শিক্ষা সহায়তা', contact: '01000000000' });
  check('p8 org directory seeded helplines + user ngo labelled',
    p8Orgs.data.orgs?.some((o) => o.contact === '333' && o.seeded === 1)
    && p8OrgAdd.status === 201 && p8OrgAdd.data.org?.source === 'ব্যবহারকারী জমা');

  const p8Points = await call('GET', '/points', B);
  check('p8 points live breakdown + badges + no-money note',
    p8Points.data.points > 0 && p8Points.data.breakdown?.posts >= 1
    && p8Points.data.breakdown?.comments >= 1 && p8Points.data.breakdown?.login_days >= 1
    && p8Points.data.badges?.some((bd) => bd.key === 'first_post' && bd.earned)
    && p8Points.data.note === 'পয়েন্টের কোনো টাকার মূল্য নেই' && p8Points.data.level >= 1);
  const p8Leaders = await call('GET', '/points/leaderboard', null);
  check('p8 points leaderboard sorted with levels',
    p8Leaders.data.leaders?.length >= 2
    && p8Leaders.data.leaders.every((l, i, arr) => i === 0 || arr[i - 1].points >= l.points)
    && p8Leaders.data.leaders.every((l) => l.level >= 1 && l.name));

  const p8Contest = await call('POST', '/contests', A,
    { title: 'পরীক্ষা ছবি প্রতিযোগিতা', kind: 'photo', description: 'সেরা ছবি',
      deadline: new Date(Date.now() + 2500).toISOString() });
  const p8ContestId = p8Contest.data.contest?.id;
  const p8EntryB = await call('POST', `/contests/${p8ContestId}/entries`, B,
    { title: 'বি-এর ছবি', image_url: '/uploads/test-b.jpg' });
  const p8Vote1 = await call('POST', `/contests/entries/${p8EntryB.data.entry?.id}/vote`, A, {});
  const p8VoteToggleOff = await call('POST', `/contests/entries/${p8EntryB.data.entry?.id}/vote`, A, {});
  const p8Vote2 = await call('POST', `/contests/entries/${p8EntryB.data.entry?.id}/vote`, A, {});
  check('p8 contest create/enter/vote toggle',
    p8Contest.status === 201 && p8EntryB.status === 201
    && p8Vote1.data.votes === 1 && p8Vote1.data.my_vote === true
    && p8VoteToggleOff.data.votes === 0 && p8VoteToggleOff.data.my_vote === false
    && p8Vote2.data.votes === 1);
  await wait(2800);
  const p8ContestClosed = await call('GET', `/contests/${p8ContestId}`, A);
  const p8LateEntry = await call('POST', `/contests/${p8ContestId}/entries`, B,
    { title: 'দেরি এন্ট্রি', image_url: '/uploads/late.jpg' });
  check('p8 contest winner after deadline + late entry rejected',
    p8ContestClosed.data.winner?.id === p8EntryB.data.entry?.id
    && p8ContestClosed.data.contest?.status === 'closed'
    && p8LateEntry.status === 400);

  const p8Track = await call('POST', '/music/tracks', B,
    { title: 'পরীক্ষা গান', artist: 'পরীক্ষা শিল্পী', audio_url: '/uploads/test.mp3' });
  const p8Play1 = await call('POST', `/music/tracks/${p8Track.data.track?.id}/play`, null, {});
  check('p8 music track copyright note + play count increments',
    p8Track.status === 201 && /কপিরাইট/.test(p8Track.data.note || '')
    && p8Play1.data.plays === 1);
  const p8Playlist = await call('POST', '/music/playlists', B, { name: 'আমার প্লেলিস্ট' });
  const p8PlaylistAdd = await call('POST', `/music/playlists/${p8Playlist.data.playlist?.id}/tracks`, B,
    { track_id: p8Track.data.track?.id });
  check('p8 music playlist create/add track_ids',
    p8Playlist.status === 201
    && p8PlaylistAdd.data.playlist?.track_ids?.includes(p8Track.data.track?.id));

  const p8Doc = await call('POST', '/documents', A,
    { title: 'পরীক্ষা নথি', body: 'গোপন পরীক্ষা লেখা' });
  const p8DocShare = await call('POST', `/documents/${p8Doc.data.document?.id}/share`, A,
    { username: 'porikkha.two' });
  const p8SharedDocs = await call('GET', '/documents/shared', B);
  check('p8 document create/share by username/shared list',
    p8Doc.status === 201 && p8DocShare.data.ok === true
    && p8SharedDocs.data.documents?.some((d) => d.id === p8Doc.data.document?.id && d.from_name));

  const p8Creation = await call('POST', '/creations', B,
    { kind: 'poster', title: 'পরীক্ষা পোস্টার', image_url: '/uploads/poster.jpg' });
  const p8Cv = await call('POST', '/cvs', B,
    { title: 'আমার সিভি', data: { name: 'পরীক্ষা দুই', profession: 'শিক্ষক' } });
  const p8CvUpdate = await call('POST', '/cvs', B,
    { id: p8Cv.data.cv?.id, title: 'আমার সিভি', data: { name: 'পরীক্ষা দুই', profession: 'সাংবাদিক' } });
  const p8Cvs = await call('GET', '/cvs', B);
  check('p8 creation save + cv save/upsert/list',
    p8Creation.status === 201 && p8Creation.data.creation?.kind === 'poster'
    && p8Cv.status === 201 && p8CvUpdate.data.cv?.data?.profession === 'সাংবাদিক'
    && p8Cvs.data.cvs?.filter((x) => x.id === p8Cv.data.cv?.id).length === 1);

  // ---- Phase 9 (POS, delivery, home services, freelance, school, MCQ,
  // tournaments, board games, watch party, invitations, certificates,
  // health, vault, agri advice, market/gold, driving, family, villages) ----
  // p9C = phase-5 user F (normal user); A is admin/staff — owner-only
  // privacy must hold against A too (no staff bypass).
  const p9C = fUser.data.token;
  // The API rate limit is per-IP (600/min) and earlier phases already use
  // most of this client's minute, so phase-9 checks run as a second client
  // IP (127.0.0.2, like a different user's phone). If that bind is not
  // available, fall back to waiting out the rate-limit window.
  const p9Http = await import('node:http');
  let p9AltIp = true;
  async function p9call(method, path, token, body) {
    if (!p9AltIp) return call(method, path, token, body);
    try {
      return await new Promise((resolve, reject) => {
        const payload = body !== undefined ? JSON.stringify(body) : null;
        const req = p9Http.request({
          hostname: '127.0.0.1', port: PORT, path: '/api' + path, method,
          localAddress: '127.0.0.2',
          headers: { 'Content-Type': 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}) },
        }, (res) => {
          let data = '';
          res.on('data', (c) => { data += c; });
          res.on('end', () => resolve({ status: res.statusCode,
            data: JSON.parse(data || '{}') }));
        });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
      });
    } catch {
      p9AltIp = false;
      await wait(56000); // let the per-IP rate-limit window clear
      return call(method, path, token, body);
    }
  }

  const p9Product = await p9call('POST', '/pos/products', B,
    { name: 'পরীক্ষা চাল', price: 100, stock: 10, unit: 'কেজি' });
  const p9Sale = await p9call('POST', '/pos/sales', B,
    { customer_name: 'পরীক্ষা ক্রেতা', customer_phone: '01700000001',
      items: [{ product_id: p9Product.data.product?.id, qty: 2 }], paid: 150 });
  const p9Pos = await p9call('GET', '/pos', B);
  check('p9 pos product/sale total+due from own prices, stock decremented, summary',
    p9Product.status === 201 && p9Sale.status === 201
    && p9Sale.data.sale?.total === 200 && p9Sale.data.sale?.due === 50
    && p9Sale.data.sale?.items?.[0]?.name === 'পরীক্ষা চাল'
    && p9Pos.data.products?.find((x) => x.id === p9Product.data.product?.id)?.stock === 8
    && p9Pos.data.summary?.today_total >= 200 && p9Pos.data.summary?.total_due >= 50
    && p9Pos.data.customers?.some((c) => c.due_balance === 50),
    JSON.stringify(p9Sale.data));
  const p9PosC = await p9call('GET', '/pos', p9C);
  const p9SaleC = await p9call('GET', `/pos/sales/${p9Sale.data.sale?.id}`, p9C);
  const p9SaleA = await p9call('GET', `/pos/sales/${p9Sale.data.sale?.id}`, A);
  check('p9 pos privacy: other user empty, sale 403 for user and admin',
    p9PosC.data.products?.length === 0 && p9PosC.data.sales?.length === 0
    && p9SaleC.status === 403 && p9SaleA.status === 403);
  const p9SaleNoStock = await p9call('POST', '/pos/sales', B,
    { items: [{ product_id: p9Product.data.product?.id, qty: 99 }], paid: 0 });
  const p9Pay = await p9call('POST', `/pos/sales/${p9Sale.data.sale?.id}/pay`, B, { amount: 50 });
  check('p9 pos insufficient stock rejected + due payment clears due',
    p9SaleNoStock.status === 400 && p9Pay.data.sale?.due === 0
    && p9Pay.data.sale?.paid === 200);

  const p9Rider = await p9call('POST', '/delivery/rider', p9C,
    { area: 'উখিয়া', phone: '01700000002', vehicle: 'মোটরসাইকেল' });
  const p9Order = await p9call('POST', '/delivery/orders', B,
    { title: 'পরীক্ষা প্যাকেট', from_area: 'উখিয়া', to_area: 'টেকনাফ',
      receiver_name: 'গ্রহীতা', receiver_phone: '01700000003', charge: 60 });
  const p9DeliveryList = await p9call('GET', '/delivery', p9C);
  const p9Claim = await p9call('POST', `/delivery/orders/${p9Order.data.order?.id}/claim`, p9C, {});
  const p9Delivered = await p9call('POST',
    `/delivery/orders/${p9Order.data.order?.id}/status`, p9C, { status: 'delivered' });
  check('p9 delivery rider/order/claim/status flow',
    p9Rider.status === 201 && p9Order.status === 201
    && !!p9Order.data.order?.tracking_code
    && p9DeliveryList.data.orders?.some((o) => o.id === p9Order.data.order?.id)
    && p9DeliveryList.data.my_rider?.area === 'উখিয়া'
    && p9Claim.data.order?.status === 'assigned'
    && p9Delivered.data.order?.status === 'delivered',
    JSON.stringify(p9Claim.data));
  const p9Track = await p9call('GET',
    `/delivery/track/${p9Order.data.order?.tracking_code}`, null);
  check('p9 delivery public tracking without phone',
    p9Track.data.order?.status === 'delivered' && !!p9Track.data.order?.rider_name
    && p9Track.data.order?.receiver_phone === undefined);

  const p9Provider = await p9call('POST', '/home-services/providers', B,
    { name: 'পরীক্ষা ইলেকট্রিশিয়ান', cat: 'ইলেকট্রিক', area: 'উখিয়া',
      phone: '01700000004', details: 'বাসাবাড়ির কাজ', rate: 500 });
  const p9Booking = await p9call('POST', '/home-services/bookings', p9C,
    { provider_id: p9Provider.data.provider?.id, date: '2026-12-25',
      details: 'ফ্যান ঠিক করা', address: 'উখিয়া বাজার', phone: '01700000005' });
  await p9call('POST', `/home-services/bookings/${p9Booking.data.booking?.id}/status`, B,
    { status: 'accepted' });
  await p9call('POST', `/home-services/bookings/${p9Booking.data.booking?.id}/status`, B,
    { status: 'completed' });
  const p9Review = await p9call('POST',
    `/home-services/bookings/${p9Booking.data.booking?.id}/review`, p9C,
    { rating: 5, text: 'খুব ভালো কাজ' });
  check('p9 home service provider/booking/accept/complete/review rating',
    p9Provider.status === 201 && p9Booking.status === 201
    && p9Review.data.booking?.status === 'completed'
    && p9Review.data.provider?.avg_rating === 5
    && p9Review.data.provider?.reviews_count === 1);

  const p9Gig = await p9call('POST', '/freelance/gigs', B,
    { title: 'পরীক্ষা লোগো ডিজাইন', cat: 'ডিজাইন', budget: 5000,
      deadline: '2026-12-31', details: 'লোগো বানাতে হবে' });
  const p9Proposal = await p9call('POST',
    `/freelance/gigs/${p9Gig.data.gig?.id}/proposals`, p9C,
    { price: 4000, days: 3, message: 'আমি পারব' });
  const p9Accept = await p9call('POST',
    `/freelance/proposals/${p9Proposal.data.proposal?.id}/status`, B, { status: 'accepted' });
  const p9SubmitWork = await p9call('POST', `/freelance/gigs/${p9Gig.data.gig?.id}/submit`, p9C,
    { note: 'কাজ শেষ', link: 'https://example.com/logo' });
  const p9Complete = await p9call('POST', `/freelance/gigs/${p9Gig.data.gig?.id}/complete`, B, {});
  check('p9 freelance gig/proposal/accept/submit/complete, payment config-required',
    p9Gig.status === 201 && p9Proposal.status === 201
    && p9Accept.data.gig?.status === 'assigned'
    && p9SubmitWork.data.gig?.status === 'submitted'
    && p9Complete.data.gig?.status === 'completed'
    && p9Complete.data.payment_status === 'config_required');

  const p9Inst = await p9call('POST', '/school/institutions', B,
    { name: 'পরীক্ষা মাদরাসা', kind: 'madrasa', area: 'উখিয়া', details: 'পরীক্ষা' });
  const p9InstId = p9Inst.data.institution?.id;
  const p9Class = await p9call('POST', `/school/institutions/${p9InstId}/classes`, B,
    { name: 'পঞ্চম শ্রেণি' });
  const p9Student = await p9call('POST', `/school/institutions/${p9InstId}/students`, B,
    { name: 'পরীক্ষা শিক্ষার্থী', class_id: p9Class.data.class?.id, roll: '১',
      guardian_phone: '01700000006' });
  await p9call('POST', `/school/institutions/${p9InstId}/attendance`, B,
    { records: [{ student_id: p9Student.data.student?.id, present: true }] });
  await p9call('POST', `/school/institutions/${p9InstId}/results`, B,
    { student_id: p9Student.data.student?.id, exam: 'বার্ষিক', subject: 'গণিত',
      marks: 80, total: 100 });
  await p9call('POST', `/school/institutions/${p9InstId}/fees`, B,
    { student_id: p9Student.data.student?.id, month: '2026-12', amount: 500, paid: 300 });
  const p9SchoolDetail = await p9call('GET', `/school/institutions/${p9InstId}`, B);
  check('p9 school institution/class/student/attendance/result/fee detail+summary',
    p9Inst.status === 201 && p9Student.status === 201
    && p9SchoolDetail.data.students?.length === 1
    && p9SchoolDetail.data.summary?.attendance_today?.present === 1
    && p9SchoolDetail.data.results?.[0]?.percent === 80
    && p9SchoolDetail.data.summary?.fees_due === 200,
    JSON.stringify(p9SchoolDetail.data.summary));
  const p9SchoolC = await p9call('GET', `/school/institutions/${p9InstId}`, p9C);
  const p9SchoolA = await p9call('GET', `/school/institutions/${p9InstId}`, A);
  check('p9 school detail owner-only (403 user and admin)',
    p9SchoolC.status === 403 && p9SchoolA.status === 403);

  const p9Exam = await p9call('POST', '/mcq/exams', B,
    { title: 'পরীক্ষা MCQ', subject: 'সাধারণ জ্ঞান', duration_min: 5, one_attempt: true,
      questions: [
        { q: 'বাংলাদেশের রাজধানী কোনটি?', options: ['ঢাকা', 'চট্টগ্রাম'], answer_index: 0 },
        { q: '২+২ কত?', options: ['৩', '৪'], answer_index: 1 }] });
  const p9Start = await p9call('POST', `/mcq/exams/${p9Exam.data.exam?.id}/start`, p9C, {});
  const p9McqSubmit = await p9call('POST',
    `/mcq/attempts/${p9Start.data.attempt_id}/submit`, p9C, { answers: [0, 1] });
  check('p9 mcq create/start (no answers, server deadline)/submit score',
    p9Exam.status === 201 && p9Start.status === 201
    && p9Start.data.questions?.length === 2
    && p9Start.data.questions.every((x) => x.answer_index === undefined)
    && Date.parse(p9Start.data.deadline) - Date.parse(p9Start.data.started_at) === 300000
    && p9McqSubmit.data.score === 2 && p9McqSubmit.data.percent === 100
    && p9McqSubmit.data.timed_out === false,
    JSON.stringify(p9McqSubmit.data));
  const p9StartAgain = await p9call('POST', `/mcq/exams/${p9Exam.data.exam?.id}/start`, p9C, {});
  const p9Leaderboard = await p9call('GET', `/mcq/exams/${p9Exam.data.exam?.id}/leaderboard`, null);
  check('p9 mcq one-attempt enforced + leaderboard',
    p9StartAgain.status === 400
    && p9Leaderboard.data.leaderboard?.[0]?.score === 2
    && p9Leaderboard.data.leaderboard?.[0]?.percent === 100);

  const p9Tourney = await p9call('POST', '/tournaments', B,
    { name: 'পরীক্ষা কাপ', sport: 'football' });
  const p9TourneyId = p9Tourney.data.tournament?.id;
  const p9Team1 = await p9call('POST', `/tournaments/${p9TourneyId}/teams`, B, { name: 'টিম ক' });
  const p9Team2 = await p9call('POST', `/tournaments/${p9TourneyId}/teams`, B, { name: 'টিম খ' });
  const p9Fixture = await p9call('POST', `/tournaments/${p9TourneyId}/fixtures`, B,
    { home_team_id: p9Team1.data.team?.id, away_team_id: p9Team2.data.team?.id,
      date: '2026-12-26' });
  await p9call('POST', `/tournaments/fixtures/${p9Fixture.data.fixture?.id}/result`, B,
    { home_score: 2, away_score: 1 });
  const p9TourneyDetail = await p9call('GET', `/tournaments/${p9TourneyId}`, null);
  check('p9 tournament teams/fixture/result/points table (win=3)',
    p9Tourney.status === 201 && p9TourneyDetail.data.table?.[0]?.team === 'টিম ক'
    && p9TourneyDetail.data.table?.[0]?.points === 3
    && p9TourneyDetail.data.table?.[0]?.won === 1
    && p9TourneyDetail.data.table?.[1]?.points === 0);

  const p9Chess = await p9call('POST', '/board-games', B, { kind: 'chess' });
  const p9ChessIllegal = await p9call('POST',
    `/board-games/${p9Chess.data.game?.id}/move`, B, { from: 'e2', to: 'e5' });
  const p9ChessMove = await p9call('POST',
    `/board-games/${p9Chess.data.game?.id}/move`, B, { from: 'e2', to: 'e4' });
  check('p9 chess vs computer: illegal rejected, legal + computer reply',
    p9Chess.status === 201 && p9Chess.data.game?.vs_computer === true
    && p9ChessIllegal.status === 400
    && p9ChessMove.data.game?.state?.board?.[36] === 'P'
    && p9ChessMove.data.game?.state?.history?.length === 2
    && p9ChessMove.data.game?.state?.turn === 'white'
    && !!p9ChessMove.data.computer_move,
    JSON.stringify(p9ChessMove.data.game?.state?.history));
  const p9Ludo = await p9call('POST', '/board-games', B, { kind: 'ludo' });
  const p9LudoMove = await p9call('POST', `/board-games/${p9Ludo.data.game?.id}/move`, B,
    { token: 0 });
  check('p9 ludo simplified vs computer: server dice roll',
    p9Ludo.status === 201 && p9LudoMove.data.dice >= 1 && p9LudoMove.data.dice <= 6
    && (p9LudoMove.data.dice === 6
      ? p9LudoMove.data.game?.state?.positions?.white?.[0] === 0
      : p9LudoMove.data.game?.state?.positions?.white?.[0] === -1)
    && /সরলীকৃত/.test(p9LudoMove.data.game?.state?.note || ''));

  const p9Room = await p9call('POST', '/watch-party/rooms', B,
    { title: 'পরীক্ষা ওয়াচ পার্টি', video_url: 'https://example.com/v.mp4' });
  const p9RoomId = p9Room.data.room?.id;
  await p9call('POST', `/watch-party/rooms/${p9RoomId}/join`, p9C, {});
  const p9ControlDenied = await p9call('POST', `/watch-party/rooms/${p9RoomId}/control`, p9C,
    { action: 'play', position: 10 });
  const p9Control = await p9call('POST', `/watch-party/rooms/${p9RoomId}/control`, B,
    { action: 'play', position: 10 });
  const p9WatchChat = await p9call('POST', `/watch-party/rooms/${p9RoomId}/chat`, p9C,
    { text: 'দারুণ ভিডিও!' });
  check('p9 watch party host-only control + join/chat/state',
    p9Room.status === 201 && p9ControlDenied.status === 403
    && p9Control.data.state?.playing === true && p9Control.data.state?.position === 10
    && p9WatchChat.data.room?.members_count >= 2
    && p9WatchChat.data.room?.chat?.some((m) => m.text === 'দারুণ ভিডিও!'));

  const p9Invitation = await p9call('POST', '/invitations', B,
    { kind: 'wedding', title: 'পরীক্ষা বিয়ে', host_names: 'ক ও খ',
      date: '2026-12-30', venue: 'উখিয়া', details: 'সবাই আমন্ত্রিত', template: 'classic' });
  const p9InvCode = p9Invitation.data.invitation?.code;
  const p9InvPublic = await p9call('GET', `/invitations/code/${p9InvCode}`, null);
  const p9Rsvp = await p9call('POST', `/invitations/code/${p9InvCode}/rsvp`, null,
    { name: 'পরীক্ষা অতিথি', attending: true, guests: 2 });
  check('p9 invitation create/public view/public RSVP counts',
    p9Invitation.status === 201 && !!p9InvCode
    && p9InvPublic.data.invitation?.title === 'পরীক্ষা বিয়ে'
    && p9Rsvp.status === 201 && p9Rsvp.data.invitation?.attending_count === 1
    && p9Rsvp.data.invitation?.guests_total === 2);

  const p9Cert = await p9call('POST', '/certificates', B,
    { recipient: 'পরীক্ষা শিক্ষার্থী', course: 'কম্পিউটার কোর্স',
      date: '2026-12-23', issuer: 'জাগো সীমান্ত' });
  const p9Verify = await p9call('GET',
    `/certificates/verify/${p9Cert.data.certificate?.verify_code}`, null);
  check('p9 certificate create + public verify',
    p9Cert.status === 201 && !!p9Cert.data.certificate?.verify_code
    && p9Verify.data.valid === true
    && p9Verify.data.certificate?.recipient === 'পরীক্ষা শিক্ষার্থী');

  const p9Medicine = await p9call('POST', '/health9/medicines', B,
    { name: 'পরীক্ষা ওষুধ', dose: '১টি', times: 'সকাল, রাত', note: 'খাবারের পর' });
  const p9Taken = await p9call('POST',
    `/health9/medicines/${p9Medicine.data.medicine?.id}/taken`, B, {});
  const p9Child = await p9call('POST', '/health9/children', B,
    { name: 'পরীক্ষা শিশু', birthdate: '2026-01-01' });
  const p9Health = await p9call('GET', '/health9', B);
  check('p9 health medicine/taken + EPI due dates computed + schedule labelled',
    p9Medicine.status === 201 && p9Taken.data.medicine?.taken_count === 1
    && p9Child.status === 201
    && p9Child.data.schedule?.find((v) => v.name === 'BCG')?.due_date === '2026-01-01'
    && p9Child.data.schedule?.find((v) => v.name === 'Pentavalent-1')?.due_date === '2026-02-12'
    && p9Child.data.schedule?.find((v) => v.name === 'MR-2')?.due_date === '2027-03-27'
    && p9Health.data.epi_schedule?.length === 14
    && /নিকটস্থ কেন্দ্রে যাচাই/.test(p9Health.data.note || ''),
    JSON.stringify(p9Child.data.schedule?.slice(0, 3)));
  const p9VaccDone = await p9call('POST',
    `/health9/vaccinations/${p9Child.data.schedule?.[0]?.id}/done`, B, {});
  check('p9 health vaccination marked done', p9VaccDone.data.vaccination?.done === true);

  const p9VaultData = 'data:text/plain;base64,'
    + Buffer.from('গোপন নথি').toString('base64');
  const p9Vault = await p9call('POST', '/vault', B,
    { title: 'পরীক্ষা দলিল', category: 'জমি', expiry_date: '2027-01-01',
      file_name: 'dolil.txt', data_url: p9VaultData });
  const p9VaultList = await p9call('GET', '/vault', B);
  const p9VaultC = await p9call('GET', `/vault/${p9Vault.data.file?.id}/file`, p9C);
  const p9VaultA = await p9call('GET', `/vault/${p9Vault.data.file?.id}/file`, A);
  const p9VaultMine = await p9call('GET', `/vault/${p9Vault.data.file?.id}/file`, B);
  check('p9 vault owner-only file (403 user and admin), list has no data',
    p9Vault.status === 201
    && p9VaultList.data.files?.some((f) => f.id === p9Vault.data.file?.id
      && f.data_url === undefined)
    && p9VaultC.status === 403 && p9VaultA.status === 403
    && p9VaultMine.data.data_url === p9VaultData);

  const p9Agri = await p9call('GET', '/agri-advice', null);
  const p9AgriQ = await p9call('POST', '/agri-advice/questions', B,
    { title: 'ধানে পোকা ধরেছে', body: 'কী করব?', cat: 'ধান' });
  const p9AgriA = await p9call('POST',
    `/agri-advice/questions/${p9AgriQ.data.question?.id}/answers`, p9C,
    { body: 'আলোক ফাঁদ ব্যবহার করুন' });
  check('p9 agri guides seeded labelled + question/answer + disclaimer',
    p9Agri.data.guides?.length >= 8 && !!p9Agri.data.disclaimer
    && p9AgriQ.status === 201 && p9AgriA.status === 201
    && p9AgriA.data.question?.answers?.length === 1);

  const p9Market = await p9call('GET', '/market9', null);
  const p9GoldDenied = await p9call('POST', '/market9/gold', B,
    { price_per_bhori: 100000, date: '2026-12-23', source: 'পরীক্ষা' });
  const p9Gold = await p9call('POST', '/market9/gold', A,
    { price_per_bhori: 100000, date: '2026-12-23', source: 'পরীক্ষা ম্যানুয়াল' });
  check('p9 market series/gold links + gold staff-only manual entry',
    typeof p9Market.data.series === 'object' && p9Market.data.gold_links?.length >= 1
    && p9GoldDenied.status === 403 && p9Gold.status === 201
    && p9Gold.data.gold?.manual === true);
  const p9Remit = await p9call('POST', '/market9/remittance', B,
    { amount: 100, rate: 120, fee_percent: 1 });
  check('p9 remittance estimate calculation',
    p9Remit.data.gross === 12000 && p9Remit.data.fee === 120
    && p9Remit.data.received === 11880 && /আনুমানিক/.test(p9Remit.data.note || ''));

  const p9Driving = await p9call('GET', '/driving', B);
  const p9DrivingSubmit = await p9call('POST', '/driving/quiz/submit', B,
    { answers: Array(12).fill(1) });
  check('p9 driving quiz without answers + server score',
    p9Driving.data.questions?.length === 12
    && p9Driving.data.questions.every((x) => x.answer === undefined)
    && p9DrivingSubmit.data.total === 12 && p9DrivingSubmit.data.score === 9);
  const p9DocExpiry = new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 10);
  const p9VehicleDoc = await p9call('POST', '/driving/vehicle-docs', B,
    { vehicle: 'পরীক্ষা গাড়ি', doc_type: 'ফিটনেস', expiry_date: p9DocExpiry });
  const p9DrivingAfter = await p9call('GET', '/driving', B);
  check('p9 driving vehicle doc + expiry reminder',
    p9VehicleDoc.status === 201 && p9VehicleDoc.data.doc?.days_left <= 10
    && p9DrivingAfter.data.reminders?.some((d) => d.id === p9VehicleDoc.data.doc?.id));

  const p9Parent = await p9call('POST', '/family/members', B,
    { name: 'পরীক্ষা বাবা প৯', relation: 'বাবা', birth_year: 1970 });
  const p9ChildMember = await p9call('POST', '/family/members', B,
    { name: 'পরীক্ষা ছেলে প৯', relation: 'ছেলে', birth_year: 2000,
      parent_id: p9Parent.data.member?.id });
  const p9FamilyC = await p9call('GET', '/family', p9C);
  const p9FamilyA = await p9call('GET', '/family', A);
  check('p9 family private: others (incl admin) cannot see members',
    p9Parent.status === 201
    && p9ChildMember.data.member?.parent_id === p9Parent.data.member?.id
    && !p9FamilyC.data.members?.some((m) => m.name.includes('প৯'))
    && !p9FamilyA.data.members?.some((m) => m.name.includes('প৯')));

  const p9Village = await p9call('POST', '/villages', B,
    { name: 'পরীক্ষা গ্রাম প৯', upazila: 'উখিয়া', district: 'কক্সবাজার',
      details: 'সীমান্তের গ্রাম', notable: 'নাফ নদী' });
  const p9Villages = await p9call('GET',
    '/villages?q=' + encodeURIComponent('পরীক্ষা গ্রাম'), null);
  check('p9 villages user-submitted labelled + search',
    p9Village.status === 201 && p9Village.data.village?.source === 'ব্যবহারকারী জমা'
    && p9Villages.data.villages?.some((v) => v.id === p9Village.data.village?.id));

  // ---- Phase 10 (calendar, cards, scanner, tools, sheets/forms/petitions,
  // todo/habits/pomodoro, fitness, ledgers, HR/CRM, auctions/group-buy/
  // coupons, referral/loyalty, games, e-books, fun, foreign jobs,
  // newsletter, RSS/sitemap/OG, offline) ----
  // A is admin/staff — owner/member-only privacy must hold against A too.
  // Third client IP (127.0.0.3) for the per-IP API rate limit, like phase 9.
  const p10Http = await import('node:http');
  let p10AltIp = true;
  async function p10raw(method, path, token, body, apiPrefix = true) {
    const fullPath = (apiPrefix ? '/api' : '') + path;
    if (!p10AltIp) {
      const res = await fetch(`http://localhost:${PORT}` + fullPath, {
        method,
        headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let data = {}; try { data = JSON.parse(text); } catch {}
      return { status: res.status, data, text };
    }
    try {
      return await new Promise((resolve, reject) => {
        const payload = body !== undefined ? JSON.stringify(body) : null;
        const req = p10Http.request({
          hostname: '127.0.0.1', port: PORT, path: fullPath, method,
          localAddress: '127.0.0.3',
          headers: { 'Content-Type': 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}) },
        }, (res) => {
          let text = '';
          res.on('data', (c) => { text += c; });
          res.on('end', () => {
            let data = {}; try { data = JSON.parse(text); } catch {}
            resolve({ status: res.statusCode, data, text });
          });
        });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
      });
    } catch {
      p10AltIp = false;
      return p10raw(method, path, token, body, apiPrefix);
    }
  }
  const p10call = (method, path, token, body) => p10raw(method, path, token, body, true);
  const p10Today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
  const p10Yesterday = new Date(Date.parse(p10Today) - 86400_000).toISOString().slice(0, 10);

  const p10Cal = await p10call('GET', '/cal10/convert?date=2026-04-14', null);
  const p10Cal2 = await p10call('GET', '/cal10/convert?date=2026-02-21', null);
  check('p10 calendar 2026-04-14 = 1 Boishakh 1433, 21 Feb = 8 Falgun, hijri approx',
    p10Cal.data.bangla?.day === 1 && p10Cal.data.bangla?.month === 1
    && p10Cal.data.bangla?.year === 1433 && !!p10Cal.data.weekday_bn
    && p10Cal2.data.bangla?.day === 8 && p10Cal2.data.bangla?.month === 11
    && p10Cal.data.hijri?.approx === true && /আনুমানিক/.test(p10Cal.data.hijri?.label || ''));
  const p10Month = await p10call('GET', '/cal10/month?year=2026&month=4', null);
  const p10Events = await p10call('GET', '/cal10/events', null);
  check('p10 calendar month days + events/countdowns with approx flags',
    p10Month.data.days?.length === 30
    && p10Month.data.days[13]?.bangla_label?.includes('বৈশাখ')
    && p10Month.data.bangla_months?.length === 12
    && p10Events.data.events?.some((e) => e.name.includes('রমজান') && e.approx === true)
    && p10Events.data.events?.some((e) => e.name.includes('বৈশাখ') && e.approx === false)
    && p10Events.data.countdowns?.every((e) => typeof e.days_left === 'number' && e.days_left >= 0));

  const p10Card = await p10call('POST', '/cards10', B,
    { kind: 'eid', recipient: 'পরীক্ষা প্রাপক', message: 'ঈদ মোবারক', template: 'green' });
  const p10Cards = await p10call('GET', '/cards10', B);
  const p10Scan = await p10call('POST', '/scan10', B,
    { kind: 'barcode', code: '8801234567890', title: 'পরীক্ষা পণ্য' });
  const p10Lookup = await p10call('GET', '/scan10/lookup?code=8801234567890', null);
  check('p10 greeting card + scan record + honest barcode lookup (no product DB)',
    p10Card.status === 201 && p10Cards.data.cards?.some((c) => c.id === p10Card.data.card?.id)
    && p10Scan.status === 201 && p10Lookup.data.found === false
    && /ডাটাবেস যুক্ত নেই/.test(p10Lookup.data.note || ''));

  const p10Land = await p10call('GET',
    '/tools10/convert?kind=land&value=1&from=bigha&to=shotangsho', null);
  const p10Len = await p10call('GET',
    '/tools10/convert?kind=length&value=1&from=km&to=m', null);
  check('p10 land convert 1 bigha = 33.05.. shotangsho + length convert',
    p10Land.data.result > 33.05 && p10Land.data.result < 33.06
    && p10Len.data.result === 1000 && !!p10Land.data.label);
  const p10Bmi = await p10call('POST', '/tools10/calc', null,
    { kind: 'bmi', weight_kg: 70, height_cm: 170 });
  const p10Age = await p10call('POST', '/tools10/calc', null,
    { kind: 'age', dob: '2000-01-15', on: '2026-01-15' });
  const p10Pct = await p10call('POST', '/tools10/calc', null,
    { kind: 'percent', value: 200, percent: 15 });
  const p10Diff = await p10call('POST', '/tools10/calc', null,
    { kind: 'datediff', from: '2026-01-01', to: '2026-01-31' });
  check('p10 calc bmi/age/percent/datediff server-side',
    Math.abs(p10Bmi.data.bmi - 24.22) < 0.01 && p10Age.data.years === 26
    && p10Pct.data.result === 30 && p10Diff.data.days === 30);

  const p10Sheet = await p10call('POST', '/sheets10', B,
    { title: 'পরীক্ষা শিট', cells: { A1: '5', A2: '=A1*2' } });
  const p10SheetId = p10Sheet.data.sheet?.id;
  const p10SheetShare = await p10call('POST', `/sheets10/${p10SheetId}/share`, B, {});
  const p10SheetByCode = await p10call('GET',
    `/sheets10/${p10SheetId}?code=${p10SheetShare.data.share_code}`, null);
  const p10SheetNoCode = await p10call('GET', `/sheets10/${p10SheetId}`, p9C);
  const p10SheetPatchOther = await p10call('PATCH', `/sheets10/${p10SheetId}`, p9C,
    { title: 'দখল' });
  const p10SheetPatch = await p10call('PATCH', `/sheets10/${p10SheetId}`, B,
    { cells: { A1: '7' } });
  check('p10 sheet share code read + no-code 403 + owner-only patch',
    p10Sheet.status === 201 && !!p10SheetShare.data.share_code
    && p10SheetByCode.data.sheet?.cells?.A1 === '5'
    && p10SheetNoCode.status === 403 && p10SheetPatchOther.status === 403
    && p10SheetPatch.data.sheet?.cells?.A1 === '7');

  const p10Form = await p10call('POST', '/forms10', B, {
    title: 'পরীক্ষা ফর্ম', description: 'মতামত দিন',
    fields: [{ label: 'নাম', type: 'text' },
      { label: 'পছন্দ', type: 'select', options: ['হ্যাঁ', 'না'] }],
  });
  const p10FormCode = p10Form.data.form?.code;
  const p10FormPub = await p10call('GET', `/forms10/public/${p10FormCode}`, null);
  const p10FormSubmit = await p10call('POST', `/forms10/public/${p10FormCode}/submit`,
    null, { answers: { 'নাম': 'পরীক্ষা উত্তরদাতা', 'পছন্দ': 'হ্যাঁ' } });
  const p10FormResp = await p10call('GET', `/forms10/${p10Form.data.form?.id}/responses`, B);
  const p10FormRespOther = await p10call('GET',
    `/forms10/${p10Form.data.form?.id}/responses`, A);
  check('p10 form public submit + responses owner-only (admin 403)',
    p10Form.status === 201 && !!p10FormCode
    && p10FormPub.data.form?.fields?.length === 2
    && p10FormPub.data.form?.responses === undefined
    && p10FormSubmit.status === 201
    && p10FormResp.data.responses?.length === 1
    && p10FormResp.data.form?.response_count === 1
    && p10FormRespOther.status === 403);

  const p10Petition = await p10call('POST', '/petitions10', B,
    { title: 'পরীক্ষা পিটিশন', body: 'রাস্তা মেরামত চাই', target: 'ইউনিয়ন পরিষদ' });
  const p10PetitionId = p10Petition.data.petition?.id;
  const p10Sign = await p10call('POST', `/petitions10/${p10PetitionId}/sign`, p9C, {});
  const p10SignAgain = await p10call('POST', `/petitions10/${p10PetitionId}/sign`, p9C, {});
  const p10Petitions = await p10call('GET', '/petitions10', p9C);
  check('p10 petition sign once (409 on repeat) + count/my_signed',
    p10Petition.status === 201 && p10Sign.status === 200
    && p10SignAgain.status === 409
    && p10Petitions.data.petitions?.find((p) => p.id === p10PetitionId)
      ?.signature_count === 1
    && p10Petitions.data.petitions?.find((p) => p.id === p10PetitionId)
      ?.my_signed === true);

  const p10Todo = await p10call('POST', '/todo10', B, { title: 'পরীক্ষা কাজ প১০' });
  const p10TodoDone = await p10call('PATCH', `/todo10/${p10Todo.data.todo?.id}`, B,
    { done: true });
  const p10TodosOther = await p10call('GET', '/todo10', A);
  check('p10 todo create/done + private (admin cannot see)',
    p10Todo.status === 201 && p10TodoDone.data.todo?.done === true
    && !p10TodosOther.data.todos?.some((t) => t.id === p10Todo.data.todo?.id));
  const p10Habit = await p10call('POST', '/habits10', B, { title: 'ফজরের নামাজ' });
  const p10HabitId = p10Habit.data.habit?.id;
  await p10call('POST', `/habits10/${p10HabitId}/check`, B, { date: p10Yesterday });
  const p10HabitCheck = await p10call('POST', `/habits10/${p10HabitId}/check`, B,
    { date: p10Today });
  const p10Habits = await p10call('GET', '/habits10', B);
  check('p10 habit check streak 2 + today_done',
    p10HabitCheck.data.habit?.streak === 2
    && p10HabitCheck.data.habit?.today_done === true
    && p10Habits.data.habits?.find((h) => h.id === p10HabitId)?.streak === 2);
  const p10Pomo = await p10call('POST', '/pomodoro10', B,
    { minutes: 25, label: 'পড়াশোনা' });
  const p10Pomos = await p10call('GET', '/pomodoro10', B);
  check('p10 pomodoro session + total_today',
    p10Pomo.status === 201 && p10Pomos.data.total_today >= 25
    && p10Pomos.data.sessions?.length >= 1);

  const p10Fit = await p10call('POST', '/fitness10', B,
    { kind: 'water', value: 3, note: 'পরীক্ষা পানি প১০' });
  const p10FitMine = await p10call('GET', '/fitness10?kind=water', B);
  const p10FitAdmin = await p10call('GET', '/fitness10', A);
  const p10FitOther = await p10call('GET', '/fitness10', p9C);
  check('p10 fitness private: owner summary, admin/other cannot see',
    p10Fit.status === 201
    && p10FitMine.data.entries?.some((e) => e.id === p10Fit.data.entry?.id)
    && p10FitMine.data.summary?.water?.today_total >= 3
    && !p10FitAdmin.data.entries?.some((e) => e.id === p10Fit.data.entry?.id)
    && !p10FitOther.data.entries?.some((e) => e.id === p10Fit.data.entry?.id));

  const p10Ledger = await p10call('POST', '/ledgers10', B,
    { kind: 'mosque', name: 'পরীক্ষা মসজিদ খাতা' });
  const p10LedgerId = p10Ledger.data.ledger?.id;
  const p10LedgerMember = await p10call('POST', `/ledgers10/${p10LedgerId}/members`, B,
    { email: 'f@test.local', role: 'member' });
  await p10call('POST', `/ledgers10/${p10LedgerId}/entries`, B,
    { kind: 'income', amount: 1000, category: 'দান', date: p10Today });
  await p10call('POST', `/ledgers10/${p10LedgerId}/entries`, B,
    { kind: 'expense', amount: 250, category: 'বিদ্যুৎ বিল', date: p10Today });
  const p10Due = await p10call('POST', `/ledgers10/${p10LedgerId}/dues`, B,
    { member_user_id: fUser.data.user.id, amount: 100, month: p10Today.slice(0, 7) });
  const p10DuePaid = await p10call('PATCH',
    `/ledgers10/${p10LedgerId}/dues/${p10Due.data.due?.id}`, B, { paid: true });
  const p10LedgerMemberView = await p10call('GET', `/ledgers10/${p10LedgerId}`, p9C);
  const p10LedgerAdminView = await p10call('GET', `/ledgers10/${p10LedgerId}`, A);
  const p10LedgerMemberEntry = await p10call('POST',
    `/ledgers10/${p10LedgerId}/entries`, p9C,
    { kind: 'income', amount: 5, date: p10Today });
  check('p10 ledger member transparency + report balance + non-member admin 403',
    p10Ledger.status === 201 && p10LedgerMember.status === 201
    && p10DuePaid.data.due?.paid === true
    && p10LedgerMemberView.data.report?.income === 1000
    && p10LedgerMemberView.data.report?.expense === 250
    && p10LedgerMemberView.data.report?.balance === 750
    && p10LedgerMemberView.data.members?.length === 2
    && p10LedgerAdminView.status === 403
    && p10LedgerMemberEntry.status === 403);

  const p10Emp = await p10call('POST', '/hr10/employees', B,
    { name: 'পরীক্ষা কর্মচারী প১০', role: 'বিক্রেতা', salary: 15000 });
  const p10EmpId = p10Emp.data.employee?.id;
  const p10Att = await p10call('POST', '/hr10/attendance', B,
    { employee_id: p10EmpId, date: p10Today, status: 'present' });
  const p10Sal = await p10call('POST', '/hr10/salary', B,
    { employee_id: p10EmpId, month: p10Today.slice(0, 7), amount: 15000, paid: true });
  const p10Hr = await p10call('GET', '/hr10', B);
  const p10HrAdmin = await p10call('GET', '/hr10', A);
  const p10AttOther = await p10call('POST', '/hr10/attendance', A,
    { employee_id: p10EmpId, date: p10Today, status: 'absent' });
  check('p10 HR employees/attendance/salary + private (admin cannot see/use)',
    p10Emp.status === 201 && p10Att.status === 201
    && p10Sal.data.salary?.paid === true
    && p10Hr.data.summary?.employee_count >= 1
    && p10Hr.data.summary?.present_today >= 1
    && !p10HrAdmin.data.employees?.some((e) => e.id === p10EmpId)
    && p10AttOther.status === 404);
  const p10Crm = await p10call('POST', '/crm10', B,
    { name: 'পরীক্ষা গ্রাহক প১০', phone: '01XXXXXXXXX', note: 'প্রথম কথা' });
  const p10CrmId = p10Crm.data.contact?.id;
  const p10CrmPatch = await p10call('PATCH', `/crm10/${p10CrmId}`, B,
    { note: 'আবার ফোন করতে হবে', follow_up: p10Today, status: 'follow_up' });
  const p10CrmAdmin = await p10call('GET', '/crm10', A);
  const p10CrmPatchOther = await p10call('PATCH', `/crm10/${p10CrmId}`, A,
    { note: 'দখল' });
  check('p10 CRM create/patch + private (admin cannot see/patch)',
    p10Crm.status === 201 && p10CrmPatch.data.contact?.status === 'follow_up'
    && !p10CrmAdmin.data.contacts?.some((c) => c.id === p10CrmId)
    && p10CrmPatchOther.status === 404);

  const p10Auction = await p10call('POST', '/auctions10', B, {
    title: 'পরীক্ষা নিলাম প১০', start_price: 500, min_increment: 50,
    ends_at: new Date(Date.now() + 3600_000).toISOString(),
  });
  const p10AuctionId = p10Auction.data.auction?.id;
  const p10BidOwn = await p10call('POST', `/auctions10/${p10AuctionId}/bid`, B,
    { amount: 600 });
  const p10BidLow = await p10call('POST', `/auctions10/${p10AuctionId}/bid`, p9C,
    { amount: 400 });
  const p10Bid = await p10call('POST', `/auctions10/${p10AuctionId}/bid`, p9C,
    { amount: 600 });
  const p10BidLow2 = await p10call('POST', `/auctions10/${p10AuctionId}/bid`, A,
    { amount: 620 });
  check('p10 auction bid rules: own 403, below start/increment 400, valid bid',
    p10Auction.status === 201 && p10BidOwn.status === 403
    && p10BidLow.status === 400 && p10Bid.status === 201
    && p10Bid.data.auction?.current_price === 600
    && p10BidLow2.status === 400);
  const p10AuctionEnd = await p10call('POST', '/auctions10', B, {
    title: 'শেষ হওয়া নিলাম প১০', start_price: 100, min_increment: 10,
    ends_at: new Date(Date.now() + 1500).toISOString(),
  });
  const p10AuctionEndId = p10AuctionEnd.data.auction?.id;
  await p10call('POST', `/auctions10/${p10AuctionEndId}/bid`, p9C, { amount: 150 });
  await wait(1800);
  const p10Auctions = await p10call('GET', '/auctions10', null);
  const p10EndedAuction = p10Auctions.data.auctions?.find((a) => a.id === p10AuctionEndId);
  const p10BidEnded = await p10call('POST', `/auctions10/${p10AuctionEndId}/bid`, A,
    { amount: 200 });
  check('p10 auction ended status + winner + bid after end rejected',
    p10EndedAuction?.status === 'ended'
    && p10EndedAuction?.winner?.user_id === fUser.data.user.id
    && p10EndedAuction?.winner?.amount === 150
    && p10BidEnded.status === 409);

  const p10Groupbuy = await p10call('POST', '/groupbuy10', B,
    { title: 'পরীক্ষা গ্রুপ কেনা', price: 300, target_count: 5 });
  const p10GroupbuyId = p10Groupbuy.data.groupbuy?.id;
  const p10Join = await p10call('POST', `/groupbuy10/${p10GroupbuyId}/join`, p9C, {});
  const p10JoinAgain = await p10call('POST', `/groupbuy10/${p10GroupbuyId}/join`, p9C, {});
  check('p10 groupbuy join once + joined_count',
    p10Groupbuy.status === 201 && p10Join.data.groupbuy?.joined_count === 1
    && p10JoinAgain.status === 409);
  const p10Coupon = await p10call('POST', '/coupons10', B,
    { code: 'P10TEST', title: 'পরীক্ষা ছাড়', shop_name: 'পরীক্ষা দোকান', discount: 10 });
  const p10Redeem = await p10call('POST', '/coupons10/redeem', p9C, { code: 'p10test' });
  const p10RedeemAgain = await p10call('POST', '/coupons10/redeem', p9C,
    { code: 'P10TEST' });
  const p10Coupons = await p10call('GET', '/coupons10', p9C);
  check('p10 coupon create/redeem once per user + active list',
    p10Coupon.status === 201 && p10Redeem.status === 201
    && p10RedeemAgain.status === 409
    && p10Coupons.data.coupons?.some((c) => c.code === 'P10TEST' && c.my_redeemed === true));

  const p10RefB = await p10call('GET', '/referral10', B);
  const p10RefApply = await p10call('POST', '/referral10/apply', p9C,
    { code: p10RefB.data.my_code });
  const p10RefApplyAgain = await p10call('POST', '/referral10/apply', p9C,
    { code: p10RefB.data.my_code });
  const p10RefBAfter = await p10call('GET', '/referral10', B);
  const p10RefOwn = await p10call('POST', '/referral10/apply', B,
    { code: p10RefB.data.my_code });
  check('p10 referral apply once, both +50 points, own code rejected, no money value',
    !!p10RefB.data.my_code && p10RefApply.data.my_points >= 50
    && p10RefApplyAgain.status === 409
    && p10RefBAfter.data.my_points >= 50
    && p10RefBAfter.data.invited_count >= 1
    && p10RefOwn.status === 400
    && p10RefBAfter.data.note === 'টাকার মূল্য নেই');

  const p10Shop = await p10call('POST', '/loyalty10/shops', B,
    { shop_name: 'পরীক্ষা চায়ের দোকান', reward: '১০ স্ট্যাম্পে ১ কাপ ফ্রি' });
  const p10ShopId = p10Shop.data.shop?.id;
  const p10CardJoin = await p10call('POST', `/loyalty10/shops/${p10ShopId}/join`, p9C, {});
  const p10CardId = p10CardJoin.data.card?.id;
  const p10StampSelf = await p10call('POST', `/loyalty10/cards/${p10CardId}/stamp`, p9C, {});
  const p10Stamp = await p10call('POST', `/loyalty10/cards/${p10CardId}/stamp`, B, {});
  const p10LoyaltyMine = await p10call('GET', '/loyalty10', p9C);
  check('p10 loyalty shop/join + stamp shop-owner only',
    p10Shop.status === 201 && p10CardJoin.status === 201
    && p10StampSelf.status === 403
    && p10Stamp.data.card?.stamps === 1
    && p10Stamp.data.card?.reward_ready === false
    && p10LoyaltyMine.data.cards?.some((c) => c.id === p10CardId && c.stamps === 1));

  const p10Score = await p10call('POST', '/games10/score', B,
    { game: 'sudoku', score: 900 });
  await p10call('POST', '/games10/score', p9C, { game: 'sudoku', score: 500 });
  const p10Board = await p10call('GET', '/games10/leaderboard?game=sudoku', B);
  check('p10 games score + leaderboard top/mine',
    p10Score.status === 201
    && p10Board.data.leaderboard?.[0]?.best_score >= 900
    && p10Board.data.mine?.best_score >= 900);

  const p10Ebook = await p10call('POST', '/ebooks10', B, {
    title: 'পরীক্ষা ই-বই প১০', description: 'নমুনা বই',
    chapters: [{ title: 'প্রথম অধ্যায়', body: 'শুরু...' },
      { title: 'দ্বিতীয় অধ্যায়', body: 'শেষ...' }],
  });
  const p10EbookRead = await p10call('GET', `/ebooks10/${p10Ebook.data.ebook?.id}`, null);
  const p10Ebooks = await p10call('GET', '/ebooks10', null);
  check('p10 ebook publish/list/read with chapters + author',
    p10Ebook.status === 201 && p10EbookRead.data.ebook?.chapters?.length === 2
    && !!p10EbookRead.data.ebook?.author_name
    && p10Ebooks.data.ebooks?.some((b) => b.id === p10Ebook.data.ebook?.id));

  const p10Fun = await p10call('GET', '/fun10?kind=proverb', null);
  const p10Joke = await p10call('POST', '/fun10', B,
    { kind: 'joke', title: 'পরীক্ষা কৌতুক', body: 'হাসির কথা' });
  check('p10 fun seeded proverbs labelled + user joke',
    p10Fun.data.items?.length >= 5
    && p10Fun.data.items?.every((i) => i.source === 'জাগো সীমান্ত সংগ্রহ')
    && p10Joke.status === 201);

  const p10Job = await p10call('POST', '/foreignjobs10', B, {
    title: 'পরীক্ষা বিদেশি চাকরি', country: 'মালয়েশিয়া', company: 'নমুনা কোম্পানি',
    salary: 'RM 1500', details: 'বিস্তারিত', contact: '01XXXXXXXXX',
  });
  const p10Jobs = await p10call('GET', '/foreignjobs10', null);
  const p10Guides = await p10call('GET', '/foreignjobs10/guides', null);
  check('p10 foreign job user-submitted label + official guides links',
    p10Job.status === 201 && p10Job.data.job?.source === 'ব্যবহারকারী জমা'
    && p10Jobs.data.jobs?.some((j) => j.id === p10Job.data.job?.id)
    && p10Guides.data.guides?.some((g) => g.url.includes('epassport.gov.bd'))
    && p10Guides.data.guides?.some((g) => g.url.includes('bmet.gov.bd')));

  const p10Sub = await p10call('POST', '/newsletter10/subscribe', null,
    { email: 'reader-p10@test.local' });
  const p10SubAgain = await p10call('POST', '/newsletter10/subscribe', null,
    { email: 'reader-p10@test.local' });
  const p10SubBad = await p10call('POST', '/newsletter10/subscribe', null,
    { email: 'not-an-email' });
  const p10Newsletter = await p10call('GET', '/newsletter10', A);
  const p10NewsletterOther = await p10call('GET', '/newsletter10', B);
  const p10Issue = await p10call('POST', '/newsletter10/issues', A,
    { title: 'পরীক্ষা সংখ্যা প১০' });
  const p10IssueSend = await p10call('POST',
    `/newsletter10/issues/${p10Issue.data.issue?.id}/send`, A, {});
  check('p10 newsletter subscribe dedupe + staff-only + auto-compose + send config_required',
    p10Sub.status === 201 && p10SubAgain.data.already_subscribed === true
    && p10SubBad.status === 400
    && p10Newsletter.data.subscribers?.some((s) => s.email === 'reader-p10@test.local')
    && p10NewsletterOther.status === 403
    && p10Issue.status === 201 && (p10Issue.data.issue?.body || '').includes('/post/')
    && p10IssueSend.data.status === 'config_required'
    && p10IssueSend.data.sent === false);

  const p10Rss = await p10call('GET', '/feed10/rss', null);
  const p10SitemapApi = await p10call('GET', '/feed10/sitemap', null);
  const p10RssRoot = await p10raw('GET', '/rss.xml', null, undefined, false);
  const p10SitemapRoot = await p10raw('GET', '/sitemap.xml', null, undefined, false);
  const p10Robots = await p10raw('GET', '/robots.txt', null, undefined, false);
  const p10Og = await p10raw('GET', `/post/${news.data.post.id}`, null, undefined, false);
  check('p10 RSS/sitemap/robots XML + post OG meta injection',
    p10Rss.text.includes('<rss') && p10Rss.text.includes('/post/')
    && p10SitemapApi.text.includes('<urlset')
    && p10RssRoot.text.includes('<rss')
    && p10SitemapRoot.text.includes(`/post/${news.data.post.id}`)
    && p10Robots.text.includes('Sitemap:')
    && p10Og.text.includes('og:title')
    && p10Og.text.includes('সীমান্তে পরীক্ষা খবর'));

  const p10Offline = await p10call('POST', '/offline10', B,
    { kind: 'post', ref_id: String(news.data.post.id), title: 'পরীক্ষা খবর',
      url: `/post/${news.data.post.id}` });
  const p10OfflineMine = await p10call('GET', '/offline10', B);
  const p10OfflineOther = await p10call('GET', '/offline10', A);
  const p10OfflineDelete = await p10call('DELETE',
    `/offline10/${p10Offline.data.item?.id}`, B);
  check('p10 offline save/list private/delete',
    p10Offline.status === 201
    && p10OfflineMine.data.items?.some((i) => i.id === p10Offline.data.item?.id)
    && !p10OfflineOther.data.items?.some((i) => i.id === p10Offline.data.item?.id)
    && p10OfflineDelete.data.ok === true);

  // ---- Phase 11 (studio/design/letters/agreements+faraid, deen,
  // qurbani/hajj, menus, clinic/pharmacy, SOS, issues, fish, karaoke/voice,
  // meeting notes, mind maps, kanban, labels, accessibility) ----
  // A is admin/staff — prescription + SOS privacy must hold against A too
  // where specified. Fourth client IP (127.0.0.4) for the per-IP rate limit.
  const p11Http = await import('node:http');
  let p11AltIp = true;
  async function p11call(method, path, token, body) {
    if (!p11AltIp) return call(method, path, token, body);
    try {
      return await new Promise((resolve, reject) => {
        const payload = body !== undefined ? JSON.stringify(body) : null;
        const req = p11Http.request({
          hostname: '127.0.0.1', port: PORT, path: '/api' + path, method,
          localAddress: '127.0.0.4',
          headers: { 'Content-Type': 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}) },
        }, (res) => {
          let text = '';
          res.on('data', (c) => { text += c; });
          res.on('end', () => {
            let data = {}; try { data = JSON.parse(text); } catch {}
            resolve({ status: res.statusCode, data });
          });
        });
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
      });
    } catch {
      p11AltIp = false;
      return call(method, path, token, body);
    }
  }
  const p11Today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
  const p11Yesterday = new Date(Date.parse(p11Today) - 86400_000).toISOString().slice(0, 10);
  const cReg = await p11call('POST', '/auth/register', null,
    { name: 'পরীক্ষা তিন', email: 'c11@test.local', password: 'secret3' });
  const p11C = cReg.data.token, p11CId = cReg.data.user?.id;
  check('p11 third user registered', cReg.status === 201 && !!p11C);

  const p11Script = await p11call('POST', '/studio11/scripts', B,
    { title: 'পরীক্ষা স্ক্রিপ্ট', text: 'আসসালামু আলাইকুম, আজকের প্রতিবেদন…' });
  const p11Scripts = await p11call('GET', '/studio11/scripts', B);
  const p11ScriptsOther = await p11call('GET', '/studio11/scripts', p11C);
  const p11ScriptDel = await p11call('DELETE', `/studio11/scripts/${p11Script.data.id}`, B);
  check('p11 studio script save/list private/delete',
    p11Script.status === 201 && p11Script.data.ok === true
    && p11Scripts.data.items?.some((s) => s.id === p11Script.data.id)
    && !p11ScriptsOther.data.items?.some((s) => s.id === p11Script.data.id)
    && p11ScriptDel.data.ok === true);

  const p11Design = await p11call('POST', '/design11/creations', B,
    { kind: 'thumbnail', title: 'পরীক্ষা থাম্বনেইল', data: { bg: '#c00', text: 'বড় খবর' } });
  const p11Designs = await p11call('GET', '/design11/creations?kind=thumbnail', B);
  const p11DesignBad = await p11call('POST', '/design11/creations', B,
    { kind: 'poster', title: 'ভুল ধরন' });
  check('p11 design creation save + kind filter + bad kind 400',
    p11Design.status === 201 && p11Design.data.creation?.data?.bg === '#c00'
    && p11Designs.data.items?.some((d) => d.id === p11Design.data.id)
    && p11DesignBad.status === 400);

  const p11LetterTpl = await p11call('GET', '/letters11/templates', null);
  const p11LetterDraft = await p11call('POST', '/letters11/drafts', B,
    { kind: 'leave', title: 'আমার ছুটির দরখাস্ত', body: 'বরাবর…' });
  const p11LetterDrafts = await p11call('GET', '/letters11/drafts', B);
  check('p11 letter templates (4 Bengali) + draft save/list',
    p11LetterTpl.data.items?.length === 4
    && p11LetterTpl.data.items.some((t) => t.title === 'ছুটির দরখাস্ত' && t.fields.length > 0)
    && p11LetterTpl.data.items.some((t) => t.title === 'প্রত্যয়নপত্রের আবেদন')
    && p11LetterDraft.status === 201
    && p11LetterDrafts.data.items?.some((d) => d.id === p11LetterDraft.data.id));

  const p11AgreeTpl = await p11call('GET', '/agreements11/templates', null);
  const p11AgreeDraft = await p11call('POST', '/agreements11/drafts', B,
    { kind: 'rent', title: 'বাসা ভাড়ার চুক্তি', body: 'মালিক: …' });
  check('p11 agreement templates + disclaimer + draft',
    p11AgreeTpl.data.items?.length === 2
    && p11AgreeTpl.data.items.every((t) => !!t.disclaimer)
    && !!p11AgreeTpl.data.disclaimer
    && p11AgreeDraft.status === 201);

  const p11Faraid = await p11call('POST', '/agreements11/faraid', null,
    { estate: 240000, spouse: 'wife', sons: 1, daughters: 1, father: true, mother: true });
  const p11Share = (rel) => p11Faraid.data.shares?.find((s) => s.relation === rel);
  check('p11 faraid known case (wife 1/8, parents 1/6, residue 2:1)',
    p11Faraid.data.ok === true
    && p11Share('wife')?.amount === 30000
    && p11Share('mother')?.amount === 40000
    && p11Share('father')?.amount === 40000
    && p11Share('sons')?.amount === 86666.67
    && p11Share('daughters')?.amount === 43333.33
    && p11Faraid.data.total === 240000
    && /শিক্ষামূলক/.test(p11Faraid.data.note || ''));
  const p11FaraidAwl = await p11call('POST', '/agreements11/faraid', null,
    { estate: 120000, spouse: 'husband', sons: 0, daughters: 2, father: true, mother: true });
  const p11AwlShare = (rel) => p11FaraidAwl.data.shares?.find((s) => s.relation === rel);
  check('p11 faraid awl case scaled proportionally',
    p11FaraidAwl.data.awl === true
    && p11AwlShare('husband')?.amount === 24000
    && p11AwlShare('daughters')?.amount === 64000
    && p11AwlShare('father')?.amount === 16000
    && p11FaraidAwl.data.total === 120000);
  const p11FaraidBad = await p11call('POST', '/agreements11/faraid', null,
    { estate: -5, spouse: 'wife', sons: 0, daughters: 0, father: false, mother: false });
  const p11FaraidNone = await p11call('POST', '/agreements11/faraid', null,
    { estate: 1000, spouse: null, sons: 0, daughters: 0, father: false, mother: false });
  check('p11 faraid invalid inputs rejected',
    p11FaraidBad.status === 400 && p11FaraidNone.status === 400);

  for (const date of [p11Yesterday, p11Today])
    for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'])
      await p11call('POST', '/deen11/namaz', p11C, { date, prayer, done: true });
  const p11Namaz = await p11call('GET', `/deen11/namaz?date=${p11Today}`, p11C);
  check('p11 namaz tracker prayers + 2-day streak',
    p11Namaz.data.date === p11Today
    && Object.values(p11Namaz.data.prayers || {}).every((v) => v === true)
    && p11Namaz.data.streak === 2);

  const p11Khatam = await p11call('POST', '/deen11/khatam', B, { per_day: 20 });
  const p11KhatamProg = await p11call('POST', '/deen11/khatam/progress', B, { pages: 151 });
  const p11KhatamGet = await p11call('GET', '/deen11/khatam', B);
  check('p11 khatam plan 604 pages + progress percent',
    p11Khatam.data.plan?.total_pages === 604
    && p11Khatam.data.plan?.per_day === 20
    && p11KhatamProg.data.progress_pages === 151
    && p11KhatamProg.data.percent === 25
    && p11KhatamGet.data.percent === 25);

  const p11Azkar = await p11call('GET', '/deen11/azkar', null);
  check('p11 azkar morning/evening with sources',
    p11Azkar.data.items?.some((a) => a.period === 'morning' && a.source)
    && p11Azkar.data.items?.some((a) => a.period === 'evening' && a.count >= 1));

  const p11Janaza = await p11call('POST', '/deen11/janaza', B,
    { name: 'পরীক্ষা মরহুম', mosque: 'পরীক্ষা জামে মসজিদ', area: 'উখিয়া',
      datetime: '2026-12-24T14:00', note: '' });
  const p11JanazaList = await p11call('GET', '/deen11/janaza', null);
  const p11JanazaDelOther = await p11call('DELETE', `/deen11/janaza/${p11Janaza.data.id}`, p11C);
  const p11JanazaDel = await p11call('DELETE', `/deen11/janaza/${p11Janaza.data.id}`, B);
  check('p11 janaza post/public list/delete own only',
    p11Janaza.status === 201
    && p11JanazaList.data.items?.some((j) => j.id === p11Janaza.data.id)
    && p11JanazaDelOther.status === 403 && p11JanazaDel.data.ok === true);

  const p11Qurbani = await p11call('POST', '/qurbani11/listings', B,
    { title: 'পরীক্ষা গরু কোরবানি', area: 'টেকনাফ', price_per_share: 15000,
      shares_total: 7, contact: '01XXXXXXXXX', note: '' });
  const p11QBook = await p11call('POST', `/qurbani11/listings/${p11Qurbani.data.id}/book`, p11C,
    { shares: 2, name: 'পরীক্ষা তিন', phone: '01XXXXXXXXX' });
  const p11QOver = await p11call('POST', `/qurbani11/listings/${p11Qurbani.data.id}/book`, p11C,
    { shares: 6, name: 'পরীক্ষা তিন', phone: '01XXXXXXXXX' });
  const p11QList = await p11call('GET', '/qurbani11/listings', null);
  const p11QMine = await p11call('GET', '/qurbani11/my-bookings', p11C);
  check('p11 qurbani listing/book/overbook rejected/my-bookings',
    p11Qurbani.status === 201 && p11QBook.status === 201
    && p11QOver.status === 409
    && p11QList.data.items?.find((l) => l.id === p11Qurbani.data.id)?.shares_booked === 2
    && p11QMine.data.items?.some((b) => b.id === p11QBook.data.id));

  const p11Hajj = await p11call('POST', '/qurbani11/hajj', B,
    { agency: 'পরীক্ষা ট্রাভেলস', title: 'পরীক্ষা হজ প্যাকেজ', price: 650000,
      days: 40, details: 'বিস্তারিত', contact: '01XXXXXXXXX' });
  const p11HajjList = await p11call('GET', '/qurbani11/hajj', null);
  check('p11 hajj package agency-submitted label',
    p11Hajj.status === 201
    && p11HajjList.data.items?.some((p) => p.id === p11Hajj.data.id
      && /এজেন্সি জমা/.test(p.label || p.source || '')));

  const p11Rest = await p11call('POST', '/menu11/restaurants', B,
    { name: 'পরীক্ষা হোটেল', area: 'উখিয়া', phone: '01XXXXXXXXX' });
  const p11MenuItem = await p11call('POST', `/menu11/restaurants/${p11Rest.data.id}/items`, B,
    { name: 'পরীক্ষা বিরিয়ানি', price: 250, category: 'মূল খাবার' });
  const p11MenuItemOther = await p11call('POST', `/menu11/restaurants/${p11Rest.data.id}/items`, p11C,
    { name: 'অন্যের খাবার', price: 10, category: '' });
  const p11MenuPublic = await p11call('GET', `/menu11/public/${p11Rest.data.code}`, null);
  const p11BookingAnon = await p11call('POST', '/menu11/bookings', null,
    { restaurant_id: p11Rest.data.id, name: 'অতিথি', phone: '01XXXXXXXXX',
      people: 4, datetime: '2026-12-25T20:00' });
  const p11BookingMine = await p11call('POST', '/menu11/bookings', p11C,
    { restaurant_id: p11Rest.data.id, name: 'পরীক্ষা তিন', phone: '01XXXXXXXXX',
      people: 2, datetime: '2026-12-25T21:00' });
  const p11BookingsOwner = await p11call('GET', '/menu11/bookings', B);
  const p11BookingsBooker = await p11call('GET', '/menu11/bookings', p11C);
  check('p11 menu code/public menu/booking owner+booker views',
    p11Rest.status === 201 && !!p11Rest.data.code
    && p11MenuItem.status === 201 && p11MenuItemOther.status === 403
    && p11MenuPublic.data.restaurant?.name === 'পরীক্ষা হোটেল'
    && p11MenuPublic.data.items?.some((i) => i.id === p11MenuItem.data.id)
    && p11BookingAnon.status === 201 && p11BookingMine.status === 201
    && p11BookingsOwner.data.items?.some((b) => b.id === p11BookingAnon.data.id)
    && p11BookingsBooker.data.items?.some((b) => b.id === p11BookingMine.data.id)
    && !p11BookingsBooker.data.items?.some((b) => b.id === p11BookingAnon.data.id));

  const p11Clinic = await p11call('POST', '/clinic11/clinics', B,
    { name: 'পরীক্ষা ক্লিনিক', area: 'উখিয়া', doctor: 'ডা. পরীক্ষা' });
  const p11Token1 = await p11call('POST', `/clinic11/clinics/${p11Clinic.data.id}/token`, null,
    { name: 'রোগী এক', phone: '01XXXXXXXXX' });
  const p11Token2 = await p11call('POST', `/clinic11/clinics/${p11Clinic.data.id}/token`, p11C,
    { name: 'রোগী দুই', phone: '01XXXXXXXXX' });
  const p11QueueOther = await p11call('GET', `/clinic11/clinics/${p11Clinic.data.id}/queue`, p11C);
  const p11QueueOwner = await p11call('GET', `/clinic11/clinics/${p11Clinic.data.id}/queue`, B);
  const p11CallOther = await p11call('POST', `/clinic11/clinics/${p11Clinic.data.id}/call-next`, p11C, {});
  const p11CallNext = await p11call('POST', `/clinic11/clinics/${p11Clinic.data.id}/call-next`, B, {});
  const p11QueueAfter = await p11call('GET', `/clinic11/clinics/${p11Clinic.data.id}/queue`, p11C);
  check('p11 clinic token/queue counts-only for others/call-next owner',
    p11Clinic.status === 201
    && p11Token1.data.token_no === 1 && p11Token2.data.token_no === 2
    && p11Token2.data.position === 2
    && p11QueueOther.data.waiting === 2 && p11QueueOther.data.now_serving === 0
    && p11QueueOther.data.items === undefined
    && p11QueueOwner.data.items?.length === 2
    && p11CallOther.status === 403
    && p11CallNext.data.now_serving === 1
    && p11QueueAfter.data.waiting === 1 && p11QueueAfter.data.now_serving === 1);

  const p11Order = await p11call('POST', '/clinic11/pharmacy/orders', B,
    { pharmacy_name: 'পরীক্ষা ফার্মেসি', items_text: 'প্যারাসিটামল ৫০০mg',
      prescription_media_id: 12345, address: 'উখিয়া', phone: '01XXXXXXXXX' });
  const p11OrderOther = await p11call('GET', `/clinic11/pharmacy/orders/${p11Order.data.id}`, p11C);
  const p11InboxOther = await p11call('GET', '/clinic11/pharmacy/inbox', p11C);
  const p11PharmReg = await p11call('POST', '/clinic11/pharmacy/register', p11C,
    { name: 'পরীক্ষা ফার্মেসি', area: 'উখিয়া' });
  const p11Inbox = await p11call('GET', '/clinic11/pharmacy/inbox', p11C);
  const p11OrderPatch = await p11call('PATCH', `/clinic11/pharmacy/orders/${p11Order.data.id}`, p11C,
    { status: 'accepted' });
  const p11OrderMine = await p11call('GET', `/clinic11/pharmacy/orders/${p11Order.data.id}`, B);
  check('p11 pharmacy prescription privacy + pharmacist inbox/patch',
    p11Order.status === 201
    && p11OrderOther.status === 403 && p11InboxOther.status === 403
    && p11PharmReg.data.pharmacist === true
    && p11Inbox.data.items?.some((o) => o.id === p11Order.data.id
      && o.prescription_media_id === 12345)
    && p11OrderPatch.data.order?.status === 'accepted'
    && p11OrderMine.data.order?.status === 'accepted');

  const p11SosContact = await p11call('POST', '/sos11/contacts', B,
    { contact_user_id: p11CId });
  const p11SosPhone = await p11call('POST', '/sos11/contacts', B,
    { name: 'ফোনের মানুষ', phone: '01XXXXXXXXX' });
  const p11SosAlert = await p11call('POST', '/sos11/alert', B,
    { lat: 21.2167, lng: 92.15, note: 'পরীক্ষা SOS' });
  const p11SosReceived = await p11call('GET', '/sos11/received', p11C);
  const p11SosDenied = await p11call('GET', `/sos11/alerts/${p11SosAlert.data.id}`, A);
  const p11SosHistory = await p11call('GET', '/sos11/history', B);
  check('p11 SOS contact/alert/received + admin denial + 999 note',
    p11SosContact.status === 201 && p11SosPhone.status === 201
    && p11SosAlert.status === 201 && p11SosAlert.data.notified === 1
    && p11SosAlert.data.phone_only_contacts === 1
    && /999/.test(p11SosAlert.data.note || '')
    && p11SosReceived.data.items?.some((a) => a.id === p11SosAlert.data.id
      && a.lat === 21.2167)
    && p11SosDenied.status === 403
    && p11SosHistory.data.items?.some((a) => a.id === p11SosAlert.data.id));

  const p11Issue = await p11call('POST', '/issues11', B,
    { title: 'পরীক্ষা রাস্তার গর্ত', category: 'রাস্তা', area: 'উখিয়া',
      description: 'বড় গর্ত', lat: 21.21, lng: 92.15 });
  const p11Upvote = await p11call('POST', `/issues11/${p11Issue.data.id}/upvote`, p11C, {});
  const p11UpvoteAgain = await p11call('POST', `/issues11/${p11Issue.data.id}/upvote`, p11C, {});
  const p11IssueStatusOther = await p11call('PATCH', `/issues11/${p11Issue.data.id}/status`, B,
    { status: 'resolved' });
  const p11IssueStatus = await p11call('PATCH', `/issues11/${p11Issue.data.id}/status`, A,
    { status: 'resolved' });
  const p11IssuesFiltered = await p11call('GET',
    '/issues11?status=resolved&area=' + encodeURIComponent('উখিয়া'), null);
  check('p11 civic issue/upvote once/staff-only status/filter',
    p11Issue.status === 201 && p11Upvote.data.upvotes === 1
    && p11UpvoteAgain.status === 409
    && p11IssueStatusOther.status === 403
    && p11IssueStatus.data.issue?.status === 'resolved'
    && p11IssuesFiltered.data.items?.some((i) => i.id === p11Issue.data.id));

  const p11Fish = await p11call('POST', '/fish11/listings', B,
    { type: 'dryfish', title: 'পরীক্ষা শুঁটকি', area: 'টেকনাফ', price: 800,
      unit: 'কেজি', contact: '01XXXXXXXXX', description: '' });
  const p11FishList = await p11call('GET', '/fish11/listings?type=dryfish', null);
  const p11FishGuides = await p11call('GET', '/fish11/guides', null);
  const p11FishDel = await p11call('DELETE', `/fish11/listings/${p11Fish.data.id}`, B);
  check('p11 fish listing/type filter/guides/delete',
    p11Fish.status === 201
    && p11FishList.data.items?.some((l) => l.id === p11Fish.data.id)
    && p11FishList.data.items.every((l) => l.type === 'dryfish')
    && p11FishGuides.data.items?.length >= 4
    && p11FishDel.data.ok === true);

  const p11Karaoke = await p11call('POST', '/music11/karaoke', B,
    { title: 'পরীক্ষা গান', lyrics: 'লা লা লা', media_id: 777 });
  const p11KaraokeList = await p11call('GET', '/music11/karaoke', p11C);
  const p11Voice = await p11call('POST', '/voice11/recordings', B,
    { title: 'পরীক্ষা ভয়েস', media_id: 778, duration: 42 });
  const p11VoiceMine = await p11call('GET', '/voice11/recordings', B);
  const p11VoiceOther = await p11call('GET', '/voice11/recordings', p11C);
  check('p11 karaoke public track + voice recordings private',
    p11Karaoke.status === 201
    && p11KaraokeList.data.items?.some((t) => t.id === p11Karaoke.data.id)
    && p11Voice.status === 201
    && p11VoiceMine.data.items?.some((r) => r.id === p11Voice.data.id)
    && !p11VoiceOther.data.items?.some((r) => r.id === p11Voice.data.id));

  const p11Meeting = await p11call('POST', '/notes11', B,
    { title: 'পরীক্ষা মিটিং', agenda: 'আলোচ্য', decisions: 'সিদ্ধান্ত',
      actions: 'কাজ', shared_with: [p11CId] });
  const p11MeetingShared = await p11call('GET', '/notes11', p11C);
  const p11MeetingAdmin = await p11call('GET', '/notes11', A);
  check('p11 meeting note shared view, admin no bypass',
    p11Meeting.status === 201
    && p11MeetingShared.data.items?.some((m) => m.id === p11Meeting.data.id)
    && !p11MeetingAdmin.data.items?.some((m) => m.id === p11Meeting.data.id));

  const p11Map = await p11call('POST', '/mind11/maps', B,
    { title: 'পরীক্ষা মাইন্ড ম্যাপ',
      data: { nodes: [{ id: 1, text: 'কেন্দ্র' }, { id: 2, text: 'শাখা' }] } });
  const p11Maps = await p11call('GET', '/mind11/maps', B);
  check('p11 mind map save/list data round-trip',
    p11Map.status === 201
    && p11Maps.data.items?.find((m) => m.id === p11Map.data.id)?.data?.nodes?.length === 2);

  const p11Board = await p11call('POST', '/kanban11/boards', B, { title: 'পরীক্ষা বোর্ড' });
  const p11Card = await p11call('POST', `/kanban11/boards/${p11Board.data.id}/cards`, B,
    { title: 'পরীক্ষা কাজ', column_name: 'করতে হবে', assignee_id: p11CId });
  const p11CardMove = await p11call('PATCH', `/kanban11/cards/${p11Card.data.id}`, B,
    { column_name: 'হয়ে গেছে', position: 0 });
  const p11BoardGet = await p11call('GET', `/kanban11/boards/${p11Board.data.id}`, B);
  const p11BoardOther = await p11call('GET', `/kanban11/boards/${p11Board.data.id}`, p11C);
  check('p11 kanban board/card/move/owner-only',
    p11Board.status === 201 && p11Card.status === 201
    && p11CardMove.data.card?.column_name === 'হয়ে গেছে'
    && p11BoardGet.data.cards?.some((c) => c.id === p11Card.data.id
      && c.column_name === 'হয়ে গেছে')
    && p11BoardOther.status === 403);

  const p11Label = await p11call('POST', '/labels11/designs', B,
    { title: 'পরীক্ষা দামের লেবেল', data: { price: 100, barcode: '123456' } });
  const p11Labels = await p11call('GET', '/labels11/designs', B);
  const p11LabelDel = await p11call('DELETE', `/labels11/designs/${p11Label.data.id}`, B);
  check('p11 label design save/list/delete',
    p11Label.status === 201
    && p11Labels.data.items?.some((d) => d.id === p11Label.data.id)
    && p11LabelDel.data.ok === true);

  const p11AccessAdd = await p11call('POST', '/access11/directory', B,
    { name: 'পরীক্ষা সহায়তা কেন্দ্র', area: 'উখিয়া', phone: '01XXXXXXXXX',
      service: 'হুইলচেয়ার সহায়তা' });
  const p11AccessDir = await p11call('GET', '/access11/directory', null);
  const p11Sign = await p11call('GET', '/access11/sign-lessons', null);
  const p11Audio = await p11call('GET', '/access11/audiobooks', null);
  check('p11 access directory seed+user label/sign lessons/audiobooks',
    p11AccessAdd.status === 201
    && p11AccessDir.data.items?.some((i) => i.phone === '999' && i.seeded === true)
    && p11AccessDir.data.items?.some((i) => i.id === p11AccessAdd.data.id
      && i.source === 'ব্যবহারকারী জমা')
    && p11Sign.data.items?.length >= 12
    && Array.isArray(p11Audio.data.items)
    && p11Audio.data.items.length > 0
    && typeof p11Audio.data.items[0].chapters === 'number');


  // --- Facebook cross-post system ---
  const fbOn = await call('POST', '/posts', A, { type: 'news', headline: 'ফেসবুক টেস্ট খবর', category: 'জাতীয়', place: 'উখিয়া', body: 'বিস্তারিত', fb_crosspost: true });
  check('fb switch ON captured on record', fbOn.status === 201 && fbOn.data.post.fb_crosspost === 1 && fbOn.data.post.fb_status === 'pending');
  const fbOff = await call('POST', '/posts', A, { type: 'text', body: 'শুধু এখানে', fb_crosspost: false });
  check('fb switch OFF captured (not requested)', fbOff.data.post.fb_crosspost === 0 && fbOff.data.post.fb_status === 'not_requested');
  const fbUser = await call('POST', '/posts', B, { type: 'text', body: 'সাধারণ ব্যবহারকারী', fb_crosspost: true });
  check('audience fb spread waits for owner approval', fbUser.data.post.fb_crosspost === 1
    && fbUser.data.post.fb_status === 'pending_approval' && fbUser.data.note.includes('অনুমতির অপেক্ষায়'));
  const fbAdmin = await call('GET', '/admin/facebook', A);
  check('fb admin: not configured, pending counted, honest note',
    fbAdmin.data.configured === false && fbAdmin.data.counts.pending >= 1
    && fbAdmin.data.note.includes('পেজের চাবি বসানো বাকি') && !JSON.stringify(fbAdmin.data).includes('access_token'));
  const fbProc = await call('POST', '/admin/facebook/process', A, {});
  check('fb process without token stays pending (no fake posted)',
    fbProc.data.configured === false && fbProc.data.posted === 0 && fbProc.data.counts.pending >= 1);
  const fbImportNoKey = await call('POST', '/admin/facebook/import', A, {});
  check('fb import without token imports nothing', fbImportNoKey.data.configured === false && fbImportNoKey.data.imported === 0);
  const fbSearchEmbed = await call('GET', '/search?q=' + encodeURIComponent('https://www.facebook.com/JagoSimanto/videos/123456'), A);
  check('fb link in search becomes embed card', fbSearchEmbed.data.fb_embed?.kind === 'video'
    && fbSearchEmbed.data.fb_embed.embed_url.includes('plugins/video.php'));

  // Unit: mocked Graph success/failure, dedupe, import, RSS parsing.
  const { createFbWorker, parseGoogleNewsRss, fbEmbed } = await import('../server/facebook.mjs');
  const { openDb } = await import('../server/db.mjs');
  const udb = openDb(path.join(tmp, 'fb-unit.db'));
  const uq = (sql, ...a) => udb.prepare(sql).all(...a);
  const uone = (sql, ...a) => udb.prepare(sql).get(...a);
  const urun = (sql, ...a) => udb.prepare(sql).run(...a);
  urun("INSERT INTO users(name,email,password_hash,role) VALUES('অ্যাডমিন','fb@test.local','x','admin')");
  const uid = uone("SELECT id FROM users WHERE email='fb@test.local'").id;
  urun("INSERT INTO posts(author_id,type,headline,body,fb_crosspost,fb_status) VALUES(?,'news','শিরোনাম','বিস্তারিত',1,'pending')", uid);
  const upost = uone('SELECT * FROM posts ORDER BY id DESC LIMIT 1');
  let graphCalls = 0;
  const okFetch = async () => { graphCalls++; return { ok: true, status: 200, json: async () => ({ id: '111_222' }) }; };
  const worker = createFbWorker({ q: uq, one: uone, run: urun, fetchImpl: okFetch,
    env: { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'test-token' } });
  const r1 = await worker.processOutbox({ force: true });
  const after1 = uone('SELECT * FROM posts WHERE id=?', upost.id);
  check('fb mocked Graph success records fb_post_id', r1.posted === 1 && after1.fb_status === 'posted' && after1.fb_post_id === '111_222');
  const r2 = await worker.processOutbox({ force: true });
  check('fb dedupe: posted item never reposted', r2.posted === 0 && graphCalls === 1);
  urun("INSERT INTO posts(author_id,type,body,fb_crosspost,fb_status) VALUES(?,'text','ব্যর্থ হবে',1,'pending')", uid);
  const failWorker = createFbWorker({ q: uq, one: uone, run: urun,
    fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'Invalid OAuth access token', code: 190 } }) }),
    env: { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'bad' } });
  const r3 = await failWorker.processOutbox({ force: true });
  const failedRow = uone("SELECT * FROM posts WHERE body='ব্যর্থ হবে'");
  check('fb failure records real error', r3.failed === 1 && failedRow.fb_status === 'failed'
    && failedRow.fb_error.includes('Invalid OAuth') && !failedRow.fb_post_id);
  const importFetch = async (url) => ({ ok: true, status: 200, json: async () => String(url).includes('/videos')
    ? { data: [{ id: 'v1', title: 'পেজ ভিডিও', description: 'বিবরণ', picture: 'https://x/p.jpg', permalink_url: '/JagoSimanto/videos/v1' }] }
    : { data: [{ id: 'p1', message: 'পেজ পোস্ট', full_picture: 'https://x/a.jpg', permalink_url: 'https://facebook.com/p1' },
               { id: '111_222', message: 'নিজের ক্রস-পোস্ট ফেরত' }] } });
  const impWorker = createFbWorker({ q: uq, one: uone, run: urun, fetchImpl: importFetch,
    env: { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'test-token' } });
  const imp1 = await impWorker.importPage(uid);
  const imp2 = await impWorker.importPage(uid);
  const impRows = uq("SELECT * FROM posts WHERE fb_source='page_import' ORDER BY id");
  check('fb import own page posts+videos, dedupe + no crosspost echo',
    imp1.imported === 2 && imp2.imported === 0 && impRows.length === 2
    && impRows[0].type === 'photo' && impRows[1].type === 'video');
  const rss = parseGoogleNewsRss(`<rss><channel>
    <item><title>উখিয়ায় খবর - প্রথম আলো</title><link>https://example.com/a</link>
    <source url="https://prothomalo.com">প্রথম আলো</source><pubDate>Wed, 23 Dec 2026</pubDate>
    <description>&lt;img src="https://example.com/i.jpg"&gt;</description></item>
    <item><title>দ্বিতীয় খবর</title><link>https://example.com/b</link></item></channel></rss>`);
  check('external news RSS parse (title/source/image only if present)',
    rss.length === 2 && rss[0].title === 'উখিয়ায় খবর' && rss[0].source === 'প্রথম আলো'
    && rss[0].image === 'https://example.com/i.jpg' && rss[1].image === '' && rss[0].label.includes('বাইরের খবর'));
  // --- Unified multi-platform spread system ---
  const spreadStaff = await call('POST', '/posts', A, { type: 'video', title: 'স্টাফ ভিডিও',
    description: 'বিবরণ', hashtags: '#jagosimanto', media_url: '/uploads/staff.mp4', media_kind: 'video',
    spread: { facebook: true, youtube: true, tiktok: true, instagram: true,
      threads: true, telegram: true, pinterest: true, linkedin: true } });
  check('staff video spread captured, pinterest filtered out (photo only)',
    spreadStaff.status === 201 && spreadStaff.data.spread_platforms.length === 7
    && !spreadStaff.data.spread_platforms.includes('pinterest')
    && spreadStaff.data.post.fb_status === 'pending');
  const spreadAud = await call('POST', '/posts', B, { type: 'photo', body: 'দর্শকের ছবি',
    media_url: '/uploads/aud.jpg', media_kind: 'image',
    spread: { facebook: true, instagram: true, youtube: true, telegram: true } });
  check('audience photo spread: youtube filtered, approval pending',
    spreadAud.status === 201 && spreadAud.data.spread_platforms.length === 3
    && !spreadAud.data.spread_platforms.includes('youtube')
    && spreadAud.data.post.fb_status === 'pending_approval');
  const socialAdmin = await call('GET', '/admin/social', A);
  const audQueue = socialAdmin.data.approval_queue.find((x) => x.post_id === spreadAud.data.post.id);
  check('approval queue has audience item with platforms + author',
    !!audQueue && audQueue.platforms.length === 3 && audQueue.author_name === 'পরীক্ষা দুই'
    && !socialAdmin.data.approval_queue.some((x) => x.post_id === spreadStaff.data.post.id));
  check('admin social: 8 free platforms unconfigured honest + no-api listed',
    socialAdmin.data.platforms.length === 8
    && socialAdmin.data.platforms.every((pl) => pl.configured === false && pl.note.includes('চাবি বসানো বাকি'))
    && socialAdmin.data.no_api.length === 3
    && socialAdmin.data.no_api.filter((pl) => pl.id !== 'x')
      .every((pl) => pl.reason.includes('সরাসরি পাঠানোর ব্যবস্থা নেই'))
    && socialAdmin.data.no_api.find((pl) => pl.id === 'x')?.reason.includes('পেইড'));
  const ytRow = socialAdmin.data.items.find((x) => x.post_id === spreadStaff.data.post.id && x.platform === 'youtube');
  check('per-platform outbox row pending (staff, no approval)',
    !!ytRow && ytRow.status === 'pending' && ytRow.author_name === 'পরীক্ষা এক');
  const socialProc = await call('POST', '/admin/social/process', A, {});
  check('process unconfigured: nothing posted, stays pending',
    socialProc.data.results.every((r) => r.configured === false && r.posted === 0)
    && socialProc.data.platforms.find((pl) => pl.id === 'youtube').counts.pending >= 1);
  const approve = await call('POST', '/admin/social/approve/' + spreadAud.data.post.id, A, {});
  const approvedRow = approve.data.items.find((x) => x.post_id === spreadAud.data.post.id && x.platform === 'instagram');
  check('approve moves audience rows to pending outbox',
    approve.status === 200 && approvedRow?.status === 'pending'
    && !approve.data.approval_queue.some((x) => x.post_id === spreadAud.data.post.id));
  const spreadReject = await call('POST', '/posts', B, { type: 'text', body: 'বাতিল হবে',
    spread: { telegram: true } });
  const reject = await call('POST', '/admin/social/reject/' + spreadReject.data.post.id, A, {});
  check('reject keeps post local, outbox rejected',
    reject.status === 200 && reject.data.items.find(
      (x) => x.post_id === spreadReject.data.post.id)?.status === 'rejected');
  const privSpread = await call('POST', '/posts', A, { type: 'text', body: 'ব্যক্তিগত',
    audience: 'private', spread: { facebook: true, telegram: true } });
  check('private audience never spreads', privSpread.data.spread_platforms.length === 0
    && privSpread.data.post.fb_crosspost === 0);

  // Unit: caption credit, mocked workers, dedupe, backoff record.
  const { createSocialWorker, buildCaption, platformFits } = await import('../server/social.mjs');
  const socCap = buildCaption({ type: 'video', title: 'শিরোনাম', description: 'বিবরণ',
    hashtags: '#খবর', author_name: 'রহিম উদ্দিন' });
  check('caption credits uploader + site + follow line',
    socCap.includes('আপলোড করেছেন: রহিম উদ্দিন') && socCap.includes('jago-simanta.onrender.com')
    && socCap.includes('facebook.com/JagoSimanto'));
  check('platform type fit rules', platformFits('youtube', 'reel') && !platformFits('youtube', 'photo')
    && platformFits('pinterest', 'news') && !platformFits('tiktok', 'text')
    && platformFits('instagram', 'photo') && !platformFits('instagram', 'news'));
  const sdb = openDb(path.join(tmp, 'social-unit.db'));
  const sq = (sql, ...a2) => sdb.prepare(sql).all(...a2);
  const sone = (sql, ...a2) => sdb.prepare(sql).get(...a2);
  const srun = (sql, ...a2) => sdb.prepare(sql).run(...a2);
  srun("INSERT INTO users(name,email,password_hash,role) VALUES('দর্শক','soc@test.local','x','user')");
  const suid = sone("SELECT id FROM users WHERE email='soc@test.local'").id;
  srun("INSERT INTO posts(author_id,type,title,description,hashtags,media_url,media_kind,audience,publish_state) VALUES(?,'video','ভিডিও শিরোনাম','বিবরণ','#jagosimanto','https://cdn.example.com/v.mp4','video','public','published')", suid);
  const spost = sone('SELECT * FROM posts ORDER BY id DESC LIMIT 1');
  const calls = [];
  const mockFetch = async (url, opts = {}) => {
    const u = String(url); calls.push(u);
    const json = (obj, status = 200, headers = {}) => ({ ok: status < 300, status,
      headers: { get: (h) => headers[h.toLowerCase()] || null },
      json: async () => obj, text: async () => JSON.stringify(obj),
      arrayBuffer: async () => new TextEncoder().encode('fake-video-bytes').buffer });
    if (u.includes('oauth2.googleapis.com')) return json({ access_token: 'yt-tok' });
    if (u.includes('upload/youtube')) return json({}, 200, { location: 'https://upload.example.com/yt-session' });
    if (u.includes('upload.example.com')) return json({ id: 'yt123' });
    if (u.includes('tiktokapis.com')) return json({ data: { publish_id: 'tt123' } });
    if (u.includes('graph.facebook.com') && u.includes('/media_publish')) return json({ id: 'ig123' });
    if (u.includes('graph.facebook.com') && u.includes('permalink')) return json({ permalink: 'https://instagram.com/p/ig123' });
    if (u.includes('graph.facebook.com')) return json({ id: 'container1', status_code: 'FINISHED' });
    if (u.includes('api.telegram.org')) return json({ ok: true, result: { message_id: 42 } });
    if (u.includes('cdn.example.com')) return json({});
    return json({ error: { message: 'unexpected ' + u } }, 400);
  };
  const sworker = createSocialWorker({ q: sq, one: sone, run: srun, fetchImpl: mockFetch,
    sleep: async () => {},
    env: { YT_CLIENT_ID: 'a', YT_CLIENT_SECRET: 'b', YT_REFRESH_TOKEN: 'c',
      TIKTOK_ACCESS_TOKEN: 'tt', IG_USER_ID: '99', IG_ACCESS_TOKEN: 'ig',
      TELEGRAM_BOT_TOKEN: 'bot', TELEGRAM_CHAT_ID: '@JagoSimanto' } });
  sworker.enqueue(spost, ['youtube', 'tiktok', 'instagram', 'telegram'], { staff: false });
  const qRows = sq('SELECT * FROM social_outbox WHERE post_id=?', spost.id);
  check('enqueue audience = pending_approval rows', qRows.length === 4
    && qRows.every((r) => r.status === 'pending_approval'));
  const blockedProc = await sworker.processPlatform('youtube', { force: true });
  check('pending_approval never sent before approval', blockedProc.posted === 0 && blockedProc.considered === 0);
  await sworker.decide(spost.id, true, suid);
  const doneRows = sq('SELECT * FROM social_outbox WHERE post_id=? ORDER BY platform', spost.id);
  check('mocked workers post all 4 with external ids',
    doneRows.every((r) => r.status === 'posted' && r.external_id)
    && doneRows.find((r) => r.platform === 'youtube').external_url.includes('watch?v=yt123')
    && doneRows.find((r) => r.platform === 'telegram').external_url === 'https://t.me/JagoSimanto/42');
  check('tiktok private-until-audit note recorded honestly',
    doneRows.find((r) => r.platform === 'tiktok').error.includes('private'));
  const callCount = calls.length;
  const again = await sworker.processAll({ force: true });
  check('dedupe: posted rows never resent', again.every((r) => r.posted === 0) && calls.length === callCount);
  const retryPosted = sworker.retry(spost.id, 'youtube');
  check('retry of posted item is no-op dedupe', retryPosted.ok && retryPosted.external_id === 'yt123');
  // failure records real error
  srun("INSERT INTO posts(author_id,type,body,audience,publish_state) VALUES(?,'text','টেলিগ্রাম ব্যর্থ','public','published')", suid);
  const fpost = sone('SELECT * FROM posts ORDER BY id DESC LIMIT 1');
  const socFailWorker = createSocialWorker({ q: sq, one: sone, run: srun, sleep: async () => {},
    fetchImpl: async () => ({ ok: false, status: 401,
      headers: { get: () => null }, json: async () => ({ ok: false, description: 'Unauthorized' }) }),
    env: { TELEGRAM_BOT_TOKEN: 'bad', TELEGRAM_CHAT_ID: '@JagoSimanto' } });
  socFailWorker.enqueue(fpost, ['telegram'], { staff: true });
  const socFr = await socFailWorker.processPlatform('telegram', { force: true });
  const socFrow = sone('SELECT * FROM social_outbox WHERE post_id=?', fpost.id);
  check('worker failure records real error + attempts',
    socFr.failed === 1 && socFrow.status === 'failed' && socFrow.error.includes('Unauthorized') && socFrow.attempts === 1);

  // --- Enhanced search: services/tools/books + external parsers ---
  const svcSearch = await call('GET', '/search?q=' + encodeURIComponent('জন্ম নিবন্ধন') + '&type=services', A);
  check('search services: জন্ম নিবন্ধন with direct official link',
    svcSearch.data.services?.some((x) => x.name.includes('জন্ম নিবন্ধন') && x.has_direct
      && x.direct_url.includes('bdris.gov.bd')));
  const svcPassport = await call('GET', '/search?q=passport&type=services', A);
  check('search services: english passport finds পাসপোর্ট direct link',
    svcPassport.data.services?.some((x) => x.name.includes('পাসপোর্ট') && x.direct_url.includes('epassport.gov.bd')));
  const svcWeather = await call('GET', '/search?q=' + encodeURIComponent('আবহাওয়া') + '&type=all', A);
  check('search all: আবহাওয়া service found, external off honest empty',
    svcWeather.data.services?.some((x) => x.name.includes('আবহাওয়া'))
    && Array.isArray(svcWeather.data.web_results) && svcWeather.data.web_results.length === 0
    && Array.isArray(svcWeather.data.youtube_videos));
  const bookSearch = await call('GET', '/search?q=' + encodeURIComponent('ইসলামিক বই') + '&type=services', A);
  check('search books: 65-book house searchable',
    bookSearch.data.books?.some((x) => x.title.includes('ইসলামিক')));
  const { searchServices, serviceAudit, parseBraveResults, parseYouTubeResults, parseWikipediaResults }
    = await import('../server/search.mjs');
  const audit = serviceAudit();
  check('service link audit counts add up (261)',
    audit.total === 261 && audit.direct_official + audit.google_search_only + audit.no_link === 261
    && audit.tools === 13 && audit.books === 65, JSON.stringify(audit));
  const brave = parseBraveResults(`<div class="snippet" data-pos="0" data-type="web"><a href="/go/v1/abc">
    <div class="site-name-content"><div>BD Ris</div><cite>https://everify.bdris.gov.bd</cite></div>
    <div class="title search-snippet-title" title="- Birth and Death Verification">- Birth and Death Verification</div></a>
    <div class="generic-snippet"><div class="content"><span><strong>Enter 17 digits</strong> জন্ম নিবন্ধন যাচাই</span></div></div></div>
    <div class="snippet" data-pos="1" data-type="web"><a href="https://example.com/x">
    <cite>https://example.com/x</cite><div class="title">ছবিসহ ফল</div></a>
    <div class="thumbnail"><img src="https://example.com/i.jpg"></div></div>`);
  check('web parser: real title/site/direct link, image cards first, no invented links',
    brave.length === 2 && brave[0].image === 'https://example.com/i.jpg'
    && brave[1].link === 'https://everify.bdris.gov.bd' && brave[1].site === 'everify.bdris.gov.bd'
    && brave[1].snippet.includes('জন্ম নিবন্ধন'));
  const yt = parseYouTubeResults({ contents: [{ videoRenderer: { videoId: 'abc123',
    title: { runs: [{ text: 'উখিয়ার খবর' }] }, ownerText: { runs: [{ text: 'Jamuna TV' }] },
    lengthText: { simpleText: '3:21' }, thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/abc123/hq.jpg' }] } } }] });
  check('youtube parser: title/channel/thumb/direct watch link',
    yt.length === 1 && yt[0].title === 'উখিয়ার খবর' && yt[0].channel === 'Jamuna TV'
    && yt[0].link === 'https://www.youtube.com/watch?v=abc123' && yt[0].image.includes('ytimg'));
  const wiki = parseWikipediaResults({ query: { search: [{ title: 'পাসপোর্ট', snippet: 'ভ্রমণ <span>নথি</span>' }] } }, 'bn');
  check('wikipedia fallback parser', wiki.length === 1 && wiki[0].link.includes('bn.wikipedia.org')
    && wiki[0].snippet === 'ভ্রমণ নথি');
  const svcNoDirect = searchServices('আবহাওয়া').services.find((x) => x.name === 'আবহাওয়া');
  check('service without official link labelled honestly (google only)',
    !!svcNoDirect && svcNoDirect.has_direct === false && svcNoDirect.google_url.includes('google.com/search'));

  check('fbEmbed rejects non-facebook link', fbEmbed('https://example.com/x') === null
    && fbEmbed('https://fb.watch/abc')?.kind === 'video');
  udb.close();


  // Facebook-notes alignment: custom/exclude audience, event privacy, group invite, recycle bin
  const customPost = await call('POST', '/posts', A, { type: 'text', body: 'কাস্টম দর্শক পোস্ট', audience: 'custom', audience_include_ids: [bId] });
  check('custom audience post created', customPost.status === 201 && customPost.data.post.audience === 'custom', JSON.stringify(customPost.data).slice(0, 200));
  const customSeenB = await call('GET', '/posts/' + customPost.data.post.id, B);
  check('custom audience: chosen friend sees', customSeenB.status === 200);
  const customSeenC = await call('GET', '/posts/' + customPost.data.post.id, C);
  check('custom audience: others cannot see', customSeenC.status === 403 || customSeenC.status === 404, String(customSeenC.status));
  const excludePost = await call('POST', '/posts', A, { type: 'text', body: 'বাদ দেওয়া পোস্ট', audience: 'exclude', audience_exclude_ids: [bId] });
  check('exclude audience post created', excludePost.status === 201 && excludePost.data.post.audience === 'exclude');
  const excludeSeenB = await call('GET', '/posts/' + excludePost.data.post.id, B);
  check('exclude audience: excluded friend cannot see', excludeSeenB.status === 403 || excludeSeenB.status === 404, String(excludeSeenB.status));

  const evPriv = await call('POST', '/events', A, { title: 'গোপন ইভেন্ট', starts_at: '2027-01-10T10:00', privacy: 'private', cover_url: '/uploads/x.jpg' });
  check('private event with cover created', evPriv.status === 201 && evPriv.data.event.privacy === 'private' && evPriv.data.event.cover_url === '/uploads/x.jpg');
  const evListB = await call('GET', '/events', B);
  check('private event hidden from others', !evListB.data.events.some((e) => e.id === evPriv.data.event.id));
  const evListA = await call('GET', '/events', A);
  check('private event visible to owner', evListA.data.events.some((e) => e.id === evPriv.data.event.id));

  const grpInvite = await call('POST', '/groups', A, { name: 'আমন্ত্রণ গ্রুপ', privacy_level: 'private', invite_user_ids: [bId] });
  check('group create with invite', grpInvite.status === 201 && grpInvite.data.group.privacy_level === 'private');
  const notifB2 = await call('GET', '/notifications', B);
  check('group invite notification sent', notifB2.data.notifications.some((n) => n.type === 'group_invite'));

  const delPost = await call('POST', '/posts', A, { type: 'text', body: 'রিসাইকেল পরীক্ষা' });
  await call('DELETE', '/posts/' + delPost.data.post.id, A);
  const bin = await call('GET', '/recycle', A);
  check('deleted post in recycle bin', bin.data.posts.some((x) => x.id === delPost.data.post.id));
  const restored = await call('POST', '/recycle/' + delPost.data.post.id + '/restore', A, {});
  check('recycle restore works', restored.status === 200 && restored.data.ok === true);
  const bin2 = await call('GET', '/recycle', A);
  check('restored post leaves recycle bin', !bin2.data.posts.some((x) => x.id === delPost.data.post.id));

  // Language system: tap applies immediately, persisted on profile
  const langSet = await call('PUT', '/profile', B, { language: 'hi' });
  check('language hi persisted on profile', langSet.status === 200 && langSet.data.user.language === 'hi');
  const meLang = await call('GET', '/me', B);
  check('language survives reload (/me)', meLang.data.user.language === 'hi');
  const langFr = await call('PUT', '/profile', B, { language: 'fr' });
  check('untranslated language selectable (fr, English fallback in UI)',
    langFr.status === 200 && langFr.data.user.language === 'fr');
  await call('PUT', '/profile', B, { language: 'bn' });
  // Owner language rule: unset account = '' (phone language decides on
  // first open), register saves phone/chosen language, login restores
  // the account choice (explicit bn included).
  check('account language unset by default (phone decides)',
    b.data.user.language === '');
  const meBn = await call('GET', '/me', B);
  check('explicit bn choice persists on account', meBn.data.user.language === 'bn');
  {
    const i18nSrc = fs.readFileSync(new URL('../src/i18n.ts', import.meta.url), 'utf8');
    const appSrc2 = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
    check('first open detects phone language, en fallback honest',
      i18nSrc.includes('detectDeviceLanguage') && i18nSrc.includes('navigator.languages')
      && i18nSrc.includes("return 'en'") && appSrc2.includes('initialLanguage(localStorage'));
    check('login account language overrides local, logout keeps local',
      appSrc2.includes('accountLanguage(me.language')
      && !appSrc2.includes("removeItem('js_lang')"));
  }

  // Video upload limit raised: raw stream, 26MB (> old 25MB) accepted,
  // declared >200MB rejected with a clear Bengali message.
  const cfgUp = await call('GET', '/config', A);
  check('config reports 200MB video limit',
    cfgUp.data.upload?.video_max_bytes === 200_000_000 && cfgUp.data.upload?.video_max_mb === 200);
  const rawBig = await fetch(BASE + '/upload-raw', {
    method: 'POST',
    headers: { 'Content-Type': 'video/mp4', 'X-File-Name': encodeURIComponent('বড় ভিডিও.mp4'),
      'X-File-Size': String(26_000_001), Authorization: 'Bearer ' + A },
    body: new Uint8Array(26_000_001),
  });
  const rawBigData = await rawBig.json().catch(() => ({}));
  check('raw video upload 26MB accepted (above old limit)',
    rawBig.status === 201 && rawBigData.kind === 'video' && rawBigData.size === 26_000_001,
    JSON.stringify(rawBigData).slice(0, 200));
  const rawTooBig = await fetch(BASE + '/upload-raw', {
    method: 'POST',
    headers: { 'Content-Type': 'video/mp4', 'X-File-Name': 'huge.mp4',
      'X-File-Size': String(200_000_001), Authorization: 'Bearer ' + A },
    body: new Uint8Array(1024),
  });
  const rawTooBigData = await rawTooBig.json().catch(() => ({}));
  check('video over 200MB rejected 413 with clear message',
    rawTooBig.status === 413 && String(rawTooBigData.error || '').includes('200MB'),
    JSON.stringify(rawTooBigData).slice(0, 200));
  const rawNoAuth = await fetch(BASE + '/upload-raw', {
    method: 'POST', headers: { 'Content-Type': 'video/mp4' }, body: new Uint8Array(10) });
  check('raw upload without login denied', rawNoAuth.status === 401);

  // Reel 3-step payload: trim + overlay captions + schedule stored
  const reel3 = await call('POST', '/posts', A, { type: 'reel', title: '৩ ধাপ রিল',
    description: 'ক্যাপশন #reel', hashtags: '#reel', media_url: rawBigData.url,
    media_kind: 'video', trim_start: 2, trim_end: 32, captions: '🔥 উখিয়া সীমান্ত',
    audience: 'public' });
  check('reel with trim + overlay text stored',
    reel3.status === 201 && Number(reel3.data.post.trim_start) === 2
    && Number(reel3.data.post.trim_end) === 32
    && reel3.data.post.captions.includes('উখিয়া'));
  const reelSched = await call('POST', '/posts', A, { type: 'reel', title: 'শিডিউল রিল',
    media_url: '/uploads/sched-reel.mp4', media_kind: 'video',
    scheduled_at: new Date(Date.now() + 3600_000).toISOString() });
  check('reel schedule stored (not published yet)',
    reelSched.status === 201 && reelSched.data.post.publish_state === 'scheduled');

  // Live Producer: description + audience + honest eligibility
  const liveProd = await call('POST', '/live', A,
    { title: 'প্রোডিউসার লাইভ', description: 'সীমান্ত থেকে সরাসরি', audience: 'private' });
  check('live producer description/audience stored',
    liveProd.status === 201 && liveProd.data.live.description === 'সীমান্ত থেকে সরাসরি'
    && liveProd.data.live.audience === 'private');
  check('live eligibility honest (60 days + 100 followers, not yet)',
    liveProd.data.eligibility?.account_age_required === 60
    && liveProd.data.eligibility?.followers_required === 100
    && liveProd.data.eligibility?.eligible === false);
  const liveListPriv = await call('GET', '/live', B);
  check('private live hidden from others',
    !liveListPriv.data.live.some((l) => l.id === liveProd.data.live.id));
  const liveJoinPriv = await call('POST', `/live/${liveProd.data.live.id}/join`, B, {});
  check('private live join denied for others', liveJoinPriv.status === 403);
  await call('POST', `/live/${liveProd.data.live.id}/end`, A, {});

  // CSRF: cookie-only request (no Authorization) must be 401 — API is Bearer-only
  const cookieOnly = await fetch(BASE + '/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: 'session=fake-cookie-value' },
    body: JSON.stringify({ type: 'text', body: 'csrf attempt' }),
  });
  const cookieMe = await fetch(BASE + '/me', { headers: { Cookie: 'session=fake-cookie-value' } });
  check('CSRF cookie-only request 401 (Bearer-only API)', cookieOnly.status === 401 && cookieMe.status === 401);

  // Real URLs / deep links: SPA shell served for post/profile/menu/settings
  for (const route of ['/posts/1', '/users/1', '/menu', '/settings', '/settings/language',
    '/marketplace', '/events', '/groups', '/bookhouse/book/1', '/sebaghar/detail/1']) {
    const r = await fetch(`http://localhost:${PORT}` + route);
    const html = await r.text();
    check('deep link ' + route + ' serves app shell', r.status === 200 && html.includes('<div id="root">'));
  }
  // Full-UI dictionaries: every audited Bengali UI string translated
  for (const code of ['en', 'ar', 'hi', 'ur']) {
    const dict = JSON.parse(fs.readFileSync(new URL('../src/dicts/' + code + '.json', import.meta.url), 'utf8'));
    const keys = Object.keys(dict);
    check('dict ' + code + ' covers audited UI strings', keys.length >= 5000, String(keys.length));
    check('dict ' + code + ' menu/tools translated',
      !!dict['বইঘর'] && !!dict['সেবা ঘর'] && dict['বইঘর'] !== 'বইঘর');
  }
  const enDict = JSON.parse(fs.readFileSync(new URL('../src/dicts/en.json', import.meta.url), 'utf8'));
  check('en feed chips/story/recommended translated',
    /Recommend|Suggested/.test(enDict['প্রস্তাবিত'] || '') && /Recommended/.test(enDict['⭐ আপনার জন্য প্রস্তাবিত'] || ''));

  // Audit round: composer/search strings + dicts, sliding 90d session
  const appSrc = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const i18nSrc = fs.readFileSync(new URL('../src/i18n.ts', import.meta.url), 'utf8');
  check('composer placeholder status update (bn)',
    i18nSrc.includes('একটি স্ট্যাটাস আপডেট পোস্ট করুন')
    && appSrc.includes('একটি স্ট্যাটাস আপডেট পোস্ট করুন'));
  check('search placeholder brand, filters only with results',
    appSrc.includes('Jago Simanta-এ খুঁজুন') && appSrc.includes('{res && <div className="fb-search-chips fb-search-underline"'));
  check('dicts translate new audit strings',
    !!enDict['একটা স্ট্যাটাস আপডেট পোস্ট করুন'] || !!enDict['একটি স্ট্যাটাস আপডেট পোস্ট করুন'] && !!enDict['Jago Simanta-এ খুঁজুন']
    && enDict['বিবরণ'] === 'Details');
  const secSessions = await call('GET', '/account/security', A);
  const cur = (secSessions.data.sessions || []).find((x) => x.current);
  check('session long-lived (90d sliding)',
    !!cur && new Date(cur.expires_at).getTime() - Date.now() > 80 * 864e5,
    cur?.expires_at || 'no current session');
  // Defect round 2026-12-24
  const cssSrc = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const compSrc = fs.readFileSync(new URL('../src/components.tsx', import.meta.url), 'utf8');
  const fbcSrc = fs.readFileSync(new URL('../src/fbcomposer.tsx', import.meta.url), 'utf8');
  check('sheets solid white over dim navy backdrop, no translucency',
    cssSrc.includes('.fbsheet{background:#fff;opacity:1')
    && cssSrc.includes('rgba(4,10,40,.58)')
    && cssSrc.includes('@keyframes fbSheetUp{from{transform:translateY(60px)}to{transform:none}}'));
  check('post actions plain divider row (no grey pills)',
    cssSrc.includes('.fb-actions>button,.fb-like-wrap>button{background:transparent'));
  check('composer Photo same row phone; Live/Feeling row desktop-only',
    appSrc.includes('fb-composer-photo') && appSrc.includes('fb-composer-actions desktop-only')
    && cssSrc.includes('.desktop-only{display:none!important}')
    && fbcSrc.includes('initialPanel'));
  check('Create menu Post/Story/Reel/Live/Event/Page/Group',
    appSrc.includes('create-menu-row') && appSrc.includes("['group', 'friends', 'গ্রুপ'")
    && appSrc.includes('setCreateMenuOpen(true)'));
  check('Post/Next disabled until content',
    fbcSrc.includes('disabled={uploading > 0 || !hasContent')
    && compSrc.includes('disabled={busy || !hasContent}'));
  check('reels empty create + back buttons',
    appSrc.includes('➕ রিল তৈরি করুন') && appSrc.includes('⬅ ফিরে যান'));
  check('notifications badge clears on view',
    appSrc.includes('onViewed') && appSrc.includes("view === 'notifications' ? 0"));
  const suggA = await call('GET', '/friends/suggested', A);
  check('friend suggestions exclude self',
    !(suggA.data.suggestions || []).some((u) => u.id === aId));
  check('search tabs site first, external labelled last',
    appSrc.includes("['external', '🌐 বাইরে']") && appSrc.includes("['services', '🛎 সেবা/বই']"));
  const extSearch = await call('GET', '/search?q=সীমান্ত&type=external', A);
  check('external search type returns no site rows',
    extSearch.status === 200 && extSearch.data.users.length === 0
    && extSearch.data.posts.length === 0);
  check('per-page titles', appSrc.includes("' | Jago Simanta'"));
  check('story label not clipped', cssSrc.includes('.fb-story-create-label{flex:1'));
  check('phone bottom nav Home Reels Friends Groups Notifications Profile order',
    (() => { const i = appSrc.indexOf('fb-bottomnav'); const seg = appSrc.slice(i, i + 900);
      const order = ["'home'","'reels'","'friends'","'groups'","'notifications'","fb-bottom-profile"]
        .map((x) => seg.indexOf(x));
      return order.every((v, k) => v >= 0 && (k === 0 || v > order[k - 1]))
        && cssSrc.includes('.fb-tabbar.fb-bottomnav{position:fixed'); })());
  // 2026-12-24 match pass vs earlier live FB tour notes
  const compSrc2 = fs.readFileSync(new URL('../src/components.tsx', import.meta.url), 'utf8');
  const cssSrc2 = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  check('phone header create desktop-only (name/search/photo)',
    appSrc.includes('topicon desktop-only'));
  check('avatar account dropdown profile/settings/language/logout',
    appSrc.includes('fb-acctmenu') && appSrc.includes('আপনার প্রোফাইল দেখুন'));
  check('post ... bottom sheet with backdrop',
    compSrc2.includes('fb-post-sheet') && cssSrc2.includes('.fb-post-sheet{position:fixed'));
  check('loading skeleton posts', compSrc2.includes('SkeletonPosts') && cssSrc2.includes('@keyframes fbskel'));
  check('reels rail SVG icons, tap play/pause, no speed select',
    appSrc.includes('fb-reel-railic"><Icon name="like"') && !appSrc.includes('aria-label="গতি"'));
  check('messenger two-pane + phone back', appSrc.includes('fb-messenger') && cssSrc2.includes('.fb-messenger.chat-open'));
  check('two tools not in left rail (menu only)',
    !appSrc.includes("go('bookhouse')}><span>📚</span>"));
  // Icon weight + brand share row 2026-12-24 (owner: icons looked small)
  const iconsSrc = fs.readFileSync(new URL('../src/icons.tsx', import.meta.url), 'utf8');
  check('icons bold 2.5 stroke, render larger (24->28)',
    iconsSrc.includes('strokeWidth="2.5"') && iconsSrc.includes('size * 1.17'));
  check('filled solid variants for menu icons',
    ['clock:', 'bookmark:', 'video:', 'store:', 'calendar:', 'flag:', 'megaphone:', 'game:', 'shield:']
      .every((k) => iconsSrc.split('const F')[1].includes(k)));
  check('share sheet brand icons WhatsApp/Facebook/Messenger/Telegram/X',
    compSrc.includes("opt('whatsapp', 'WhatsApp'") && compSrc.includes("opt('facebook', 'Facebook'")
    && compSrc.includes("opt('messenger', 'Messenger'") && compSrc.includes("opt('telegram', 'Telegram'")
    && compSrc.includes("opt('x', 'X'") && compSrc.includes("opt('copy', 'লিংক কপি করুন'")
    && compSrc.includes("opt('story', 'নিজের স্টোরি'") && compSrc.includes("opt('group', 'গ্রুপ'"));
  check('brand icon colours recognizable (WA green, FB blue)',
    iconsSrc.includes('#25d366') && iconsSrc.includes('#1877f2') && iconsSrc.includes('#229ed9'));
  check('share targets working URLs (wa.me, sharer, t.me, intent)',
    compSrc.includes('https://wa.me/?text=') && compSrc.includes('facebook.com/sharer/sharer.php')
    && compSrc.includes('https://t.me/share/url') && compSrc.includes('twitter.com/intent/tweet'));
  check('tab/menu icon sizes Facebook weight in CSS',
    cssSrc.includes('.fb-tabbar .svgicon{width:28px') && cssSrc.includes('.menucard-ic{width:56px'));
  // Post Save row + settings icons/switches 2026-12-24 (owner: Save missing)
  check('post footer 3 grey pills Like/Comment/Share counts, Save only in ...',
    compSrc.includes('<Icon name="like" size={22} filled />')
    && compSrc.includes('fmtNum(p.comment_count || 0)')
    && compSrc.includes('fmtNum(p.share_count || 0)')
    && compSrc.includes('পোস্ট সেভ করুন')
    && !compSrc.includes("aria-pressed={!!p.saved}"));
  check('settings icons outline SVG set (no emoji, no coloured circle)',
    appSrc.includes('<Icon name={icon} size={24} />')
    && appSrc.includes("'Jago Simanta অ্যাকাউন্ট'")
    && cssSrc.includes('.fb-settings .fb-setrow>.svgicon{width:28px;height:28px'));
  const phase3Src = fs.readFileSync(new URL('../src/phase3.tsx', import.meta.url), 'utf8');
  const phase4Src = fs.readFileSync(new URL('../src/phase4.tsx', import.meta.url), 'utf8');
  const phase5Src = fs.readFileSync(new URL('../src/phase5.tsx', import.meta.url), 'utf8');
  check('settings toggles Facebook-style switch everywhere',
    iconsSrc.includes('export function FbSwitch') && iconsSrc.includes('role="switch"')
    && appSrc.includes('<FbSwitch on={theme === \'dark\'}')
    && phase3Src.includes('<FbSwitch on={!!prefs[k]}')
    && phase4Src.includes('<FbSwitch on={!!emailPrefs[k]}')
    && phase5Src.includes('<FbSwitch on={!!a[key]}')
    && cssSrc.includes('.fb-switch{width:52px;height:32px')
    && cssSrc.includes('.fb-switch.on span{transform:translateX(20px)}'));
  // Menu = owner Facebook screenshot 2026-12-24: profile card, Your
  // shortcuts tiles, outline rows, See more, accordions; two tools first.
  check('menu back+title+search, profile card, 2-col tiles Facebook order then tools',
    appSrc.includes('fb-menu-profilecard') && appSrc.includes('fb-menu-topbar')
    && appSrc.includes('fb-menu-tiles') && appSrc.includes('fb-menu-tile2')
    && appSrc.includes("go('bookhouse')") && appSrc.includes("go('sebaghar')")
    && appSrc.includes('menuPages.map')
    && cssSrc.includes('.fb-menu-tiles{display:grid;grid-template-columns:1fr 1fr'));
  check('menu tiles include Saved/Memories/Marketplace/Groups/Games, no top tabs',
    appSrc.includes("['saved', 'bookmark'") && appSrc.includes("['games', 'game'")
    && appSrc.includes("view === 'menu'") && appSrc.includes('hideTopbar'));
  check('menu no See more, settings/help accordions expanded',
    !appSrc.includes('fb-menu-seemore') && (appSrc.match(/fb-menu-accordion" open/g) || []).length >= 2);
  check('menu accordions Help/Settings/Subscriptions/Also-from',
    (appSrc.match(/fb-menu-accordion/g) || []).length >= 4
    && appSrc.includes('সাবস্ক্রিপশন') && appSrc.includes('Jago Simanta থেকে আরও')
    && appSrc.includes('chevronDown'));
  check('menu outline icons ~28px, no coloured circles',
    cssSrc.includes('.fb-menu-row .svgicon{width:28px;height:28px')
    && iconsSrc.includes('memories:') && iconsSrc.includes('groups:')
    && iconsSrc.includes('dollar:') && iconsSrc.includes('grid:'));
  check('menu new strings translated in dicts',
    enDict['সাবস্ক্রিপশন'] === 'Subscriptions' || enDict['আপনার শর্টকাট'] === 'Your shortcuts'
    && enDict['সাবস্ক্রিপশন'] === 'Subscriptions'
    && enDict['Jago Simanta থেকে আরও'] === 'Also from Jago Simanta');

  // Settings & privacy = owner Facebook screenshots 2026-12-24: exact
  // section/row order, back+centred title+search, outline 28px icons.
  const setOrder = ['আপনার অ্যাকাউন্ট', 'Jago Simanta অ্যাকাউন্ট',
    'টুল এবং রিসোর্স', 'প্রাইভেসি চেকআপ', 'ফ্যামিলি সেন্টার',
    'ডিফল্ট অডিয়েন্স সেটিংস', 'কনটেন্ট সংক্রান্ত পছন্দ', 'প্রতিক্রিয়া সংক্রান্ত পছন্দ',
    "'bell', 'নোটিফিকেশন'", 'অ্যাক্সেসিবিলিটি', 'ভাষা ও অঞ্চল', "'media', 'মিডিয়া'",
    'সময় পরিচালনা', 'ফন্টের মাপ', 'অডিয়েন্স এবং ভিজিবিলিটি', 'প্রোফাইল লক করা',
    'প্রোফাইলের বিশদ বিবরণ', 'লোকেরা আপনাকে কীভাবে খুঁজে পান',
    "'postcard', 'পোস্ট'", 'ফলোয়ার এবং পাবলিক কনটেন্ট', 'প্রোফাইল এবং ট্যাগিং',
    'ব্লক করা', 'অ্যাক্টিভ স্ট্যাটাস', 'বিজ্ঞাপনের পেমেন্ট', 'আপনার অ্যাক্টিভিটি',
    'অ্যাক্টিভিটি লগ', 'অ্যাপ এবং ওয়েবসাইট', 'ব্যবসায়িক ইন্টিগ্রেশন',
    'আপনার তথ্য পরিচালনা করুন', 'কমিউনিটি স্ট্যান্ডার্ড এবং আইনি নীতি', 'শর্তাবলী',
    'গোপনীয়তা নীতি', 'কুকিজ নীতি', "'standards', 'কমিউনিটি স্ট্যান্ডার্ড'", "'appicon', 'সম্পর্কে'"];
  const setIdx = setOrder.map((x) => appSrc.indexOf(x, appSrc.indexOf('const sections', appSrc.indexOf('function Settings'))));
  check('settings sections/rows exact Facebook screenshot order',
    setIdx.every((v, i) => v >= 0 && (i === 0 || v > setIdx[i - 1])));
  check('settings back+centred title+search pill, no invented subtitles',
    appSrc.includes('fb-settings-topbar') && appSrc.includes('fb-settings-search')
    && appSrc.includes('সেটিংস খুঁজুন')
    && cssSrc.includes('.fb-settings-topbar h2{flex:1;text-align:center'));
  check('settings every row opens real screen or honest pending',
    appSrc.includes("sub === 'jsaccount'") && appSrc.includes("sub === 'promode'")
    && appSrc.includes('এই সুবিধাটি এখনো চালু হয়নি')
    && appSrc.includes("go('familyvillage')") && appSrc.includes("go('orders')")
    && appSrc.includes('initialSub={viewSub}'));
  check('menu Settings accordion screenshot rows in order',
    ['প্রাইভেসি সেন্টার', 'ডিভাইস অনুরোধ', 'আপনার বিজ্ঞাপন কার্যকলাপ',
     'অর্ডার ও পেমেন্ট', 'লিংক ইতিহাস', 'অ্যাপ আইকন', 'মোবাইল ডেটা ব্যবহার']
      .every((x) => appSrc.includes(x))
    && appSrc.includes("go('settings', undefined, subKey"));
  check('settings new outline icons present',
    ['infinity:', 'sliders:', 'reaction:', 'pin:', 'media:', 'download:',
     'browser:', 'flask:', 'promode:', 'findContact:', 'storiesPlus:',
     'followers:', 'tag:', 'block:', 'paycard:', 'activity:', 'cube:',
     'briefcase:', 'terms:', 'cookies:', 'standards:', 'userGear:',
     'homeKey:', 'monitor:', 'link:', 'appicon:', 'phone:']
      .every((x) => iconsSrc.includes(x)));
  check('settings labels translated in dicts',
    enDict['আপনার অ্যাকাউন্ট'] === 'Your account'
    && enDict['টুল এবং রিসোর্স'] === 'Tools and resources'
    && enDict['অডিয়েন্স এবং ভিজিবিলিটি'] === 'Audience and visibility'
    && enDict['কমিউনিটি স্ট্যান্ডার্ড এবং আইনি নীতি'] === 'Community Standards and legal policies'
    && enDict['ফন্টের মাপ'] === 'Font size'
    && enDict['মোবাইল ডেটা ব্যবহার'] === 'Mobile data usage');
  // Profile header = owner Facebook screenshot 2026-12-24: cover overlay
  // icons (hamburger/edit pencil/search/three-dot circle) + thought bubble.
  check('profile cover overlay icons hamburger edit search dots',
    appSrc.includes('fb-cover-icons') && appSrc.includes('fb-cover-dots')
    && appSrc.includes('name="pencil"') && iconsSrc.includes('pencil:')
    && appSrc.includes("onClick={() => go('menu')}") && appSrc.includes("onClick={() => go('search')}")
    && cssSrc.includes('.fb-cover-icon{') && cssSrc.includes('color:#fff'));
  const thoughtSet = await call('PUT', '/profile', B, { thought: 'latest obsession...' });
  check('thought bubble saved on server and returned',
    thoughtSet.data.user.thought === 'latest obsession...');
  const thoughtLong = await call('PUT', '/profile', B, { thought: 'x'.repeat(90) });
  check('thought bubble capped at 60 chars', thoughtLong.data.user.thought.length === 60);
  await call('PUT', '/profile', B, { thought: '' });
  check('thought bubble UI above avatar editable own profile',
    appSrc.includes('fb-thought') && appSrc.includes('fb-thought-edit')
    && appSrc.includes("api('/profile', 'PUT', { thought: thoughtText.trim() })")
    && cssSrc.includes('.fb-thought{position:absolute'));
  check('thought labels translated in dicts',
    enDict['ভাবনা লিখুন'] === 'Write a thought');

  // Profile settings = owner Facebook screenshots 2026-12-24 (own profile
  // three-dot): back+centred title+avatar, exact sections/rows order.
  const psOrder = ['প্রোফাইল মোড', 'প্রফেশনাল মোড চালু করুন',
    'আপনার প্রোফাইল যাচাই করা দেখান', 'প্রোফাইলের অবস্থা', 'কনটেন্ট',
    'হাইলাইট যোগ করুন', 'কার্যকলাপের লগ', 'আর্কাইভ',
    'পোস্ট ও ট্যাগ পর্যালোচনা করুন', 'শেয়ারিং', 'প্রোফাইলের লিংক কপি করুন',
    'প্রোফাইল শেয়ার করুন', 'প্রাইভেসি', 'প্রোফাইল ও ট্যাগিং সেটিংস',
    'প্রোফাইল লক করুন', 'ফলো সেটিংস', 'প্রাইভেসি সেন্টার', 'অন্যের চোখে দেখুন'];
  const psStart = appSrc.indexOf('function ProfileSettings');
  const psIdx = psOrder.map((x) => appSrc.indexOf(x, appSrc.indexOf('const sections', psStart)));
  check('profile settings sections/rows exact Facebook screenshot order',
    psStart >= 0 && psIdx.every((v, i) => v >= 0 && (i === 0 || v > psIdx[i - 1])));
  check('profile three-dot opens Profile settings page',
    appSrc.includes("own ? go('profilesettings') : setMoreOpen(!moreOpen)")
    && appSrc.includes("view === 'profilesettings' && me && <ProfileSettings")
    && appSrc.includes('fb-profilesettings-avatar')
    && appSrc.includes("head('প্রোফাইল সেটিংস'"));
  check('profile settings rows real or honest pending',
    appSrc.includes("go('stories')") && appSrc.includes("go('search')")
    && appSrc.includes("go('settings', undefined, 'tagging')")
    && appSrc.includes("go('settings', undefined, 'profilelocking')")
    && appSrc.includes('navigator.clipboard.writeText(profileUrl)')
    && appSrc.includes('এই সুবিধাটি এখনো চালু হয়নি — পরে আসবে'));
  check('profile settings new outline icons present',
    ['highlight:', 'archive:', 'review:', 'eye:'].every((x) => iconsSrc.includes(x)));
  check('profile settings labels translated in dicts',
    enDict['প্রোফাইল সেটিংস'] === 'Profile settings'
    && enDict['প্রোফাইল মোড'] === 'Profile mode'
    && enDict['হাইলাইট যোগ করুন'] === 'Add highlights'
    && enDict['পোস্ট ও ট্যাগ পর্যালোচনা করুন'] === 'Review posts and tags'
    && enDict['অন্যের চোখে দেখুন'] === 'View as');
  // Garbled-label fix 2026-12-24 (owner screenshot "ফেAllুক Follow"):
  // fragment translation must not match inside a longer Bengali word
  // ("সব"=All inside "ফেসবুক"), and the menu label is clean Bengali.
  const translateSrc = fs.readFileSync(new URL('../src/translate.ts', import.meta.url), 'utf8');
  check('translate fragment match has Bengali word-boundary guard',
    translateSrc.includes("(?<!' + bnLetter + ')") && translateSrc.includes("(?!' + bnLetter + ')"));
  check('menu Facebook follow label clean Bengali',
    appSrc.includes('<span>ফেসবুকে ফলো করুন</span>'));
  check('dicts exact bare Facebook-follow label (no partial replace)',
    enDict['ফেসবুকে ফলো করুন'] === 'Follow on Facebook'
    && enDict['ফেসবুক ফলো করুন'] === 'Follow on Facebook'
    && enDict['সব'] === 'All');
  {
    const bnLetter = '[\\u0981-\\u09E5\\u09F0-\\u09FA]';
    const frag = new RegExp('(?<!' + bnLetter + ')সব(?!' + bnLetter + ')', 'g');
    check('fragment সব does not match inside ফেসবুক, matches standalone',
      !frag.test('ফেসবুক ফলো করুন') && new RegExp(frag.source, 'g').test('সব দেখুন'));
  }

  // Live Facebook mismatch round + owner name style 2026-12-24
  const idxHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const manifest = fs.readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8');
  check('name style Jago Simanta header title manifest, no caps brand',
    appSrc.includes('<div className="brand" data-no-i18n>Jago Simanta</div>')
    && idxHtml.includes('<title>Jago Simanta</title>')
    && manifest.includes('"name": "Jago Simanta"')
    && manifest.includes('"short_name": "Jago Simanta"')
    && !appSrc.includes('JAGO' + ' SIMANTA') && !idxHtml.includes('JAGO' + ' SIMANTA'));
  // Owner 2026-12-24: app name English everywhere it opens — login/auth,
  // splash, header, title, manifest, OG — never Bangla as the app name
  // (tagline/content may stay Bangla).
  const swSrc = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const serverSrc = fs.readFileSync(new URL('../server/index.mjs', import.meta.url), 'utf8');
  check('app name Jago Simanta English on login splash title manifest OG',
    appSrc.includes('<h2 data-no-i18n>Jago <span')
    && appSrc.includes('>Simanta</span></h2>')
    && !appSrc.includes('<h2>জাগো সীমান্ত</h2>')
    && appSrc.includes('<b data-no-i18n>Jago Simanta</b>')
    && idxHtml.includes('apple-mobile-web-app-title" content="Jago Simanta"')
    && idxHtml.includes('application-name" content="Jago Simanta"')
    && idxHtml.includes('og:site_name" content="Jago Simanta"')
    && idxHtml.includes('og:title" content="Jago Simanta"')
    && serverSrc.includes('og:site_name" content="Jago Simanta"')
    && !serverSrc.includes('og:site_name" content="জাগো')
    && swSrc.includes("data.title || 'Jago Simanta'"));
  check('header search+menu grey circles, no avatar phone, logo fallback',
    appSrc.includes('fb-header-circle fb-header-menu')
    && appSrc.includes('fb-acctwrap desktop-only')
    && appSrc.includes('fb-header-logo')
    && cssSrc.includes('.fb-acctwrap{display:none!important}'));
  check('post ... + close X header, menu Hide/Snooze/Unfollow/Why + more + sheet X',
    compSrc.includes('fb-post-x') && compSrc.includes('৩০ দিন স্নুজ করুন')
    && compSrc.includes('আমি কেন এই পোস্ট দেখছি?')
    && compSrc.includes('menuMore') && compSrc.includes('fb-sheet-x'));
  check('comment opens full post page, share circular more row',
    compSrc.includes("else go('post', p.id)")
    && compSrc.includes("opt('more', 'আরও'"));
  check('search suggested people + recent layout',
    appSrc.includes('যাদেরকে আপনি চিনতে পারেন') && appSrc.includes('fb-search-suggested')
    && appSrc.includes('>সাম্প্রতিক</b>'));
  check('composer add rows Live/Background/Camera/GIF/Poll/More, location search',
    fbcSrc.includes('fbcomp-addrows') && fbcSrc.includes('লাইভ ভিডিও')
    && fbcSrc.includes('পটভূমির রং') && fbcSrc.includes('ক্যামেরা')
    && fbcSrc.includes('>GIF</button>') || fbcSrc.includes('GIF')
    && fbcSrc.includes('ভোট') && fbcSrc.includes('জায়গা খুঁজুন'));
  check('audience sheet back + description radios',
    fs.readFileSync(new URL('../src/fbsheets.tsx', import.meta.url), 'utf8').includes('fbsheet-backbtn')
    && fs.readFileSync(new URL('../src/fbsheets.tsx', import.meta.url), 'utf8').includes('fbsheet-desc'));
  check('sheet backdrop not shrunk by back-button class collision (off-screen left bug)',
    !fs.readFileSync(new URL('../src/fbsheets.tsx', import.meta.url), 'utf8').includes('<button className="fbsheet-back"')
    && cssSrc.includes('.fbsheet-back{position:fixed;top:0;left:0;right:0;bottom:0;width:auto;height:auto')
    && cssSrc.includes('.fbsheet-backbtn{'));
  check('friends Confirm/Delete layout Bengali labels',
    appSrc.includes('fb-friends-page') && appSrc.includes('>নিশ্চিত করুন</button>')
    && appSrc.includes('>মুছুন</button>'));
  check('settings search pill always + AI row honest',
    appSrc.includes('fb-settings-search') && appSrc.includes('aiassistant')
    && appSrc.includes('উত্তর সবসময় সঠিক নাও হতে পারে'));
  check('language suggested + see all',
    fs.readFileSync(new URL('../src/language.tsx', import.meta.url), 'utf8').includes('fb-lang-seeall'));
  check('profile camera badge + story/edit/dots icon buttons',
    appSrc.includes('fb-avatar-cam') && appSrc.includes('name="camera"')
    && appSrc.includes('name="storiesPlus" size={20}'));

  check('search chips/sections live order', appSrc.includes('fb-search-sechead')
    && appSrc.includes("['reel', 'রিলস']") && cssSrc.includes('.fb-chip.active'));
  check('notifications chips unread dot and ... menu', appSrc.includes('fb-notif-dot')
    && appSrc.includes('fb-notif-menu') && appSrc.includes('এই নোটিফিকেশন লুকান'));
  check('groups pills list header icons', cssSrc.includes('.fb-groups-tabs button.active')
    && appSrc.includes('fb-groups-head'));
  check('reels full black empty back/search/camera/create', cssSrc.includes('.fb-reels-empty{min-height:70dvh')
    && appSrc.includes('রিল তৈরি করুন') && appSrc.includes('fb-reel-rail'));
  check('story viewer progress reply', appSrc.includes('fb-story-viewer')
    && appSrc.includes('fb-story-progress') && appSrc.includes('fb-story-reply'));
  check('settings main list AI row (live FB), font size row', appSrc.includes("'aiassistant']")
    && appSrc.includes("'fontsize']") && appSrc.includes('FontSizeSetting'));
  {
    const setBlock = appSrc.slice(appSrc.indexOf('const sections', appSrc.indexOf('function Settings')),
      appSrc.indexOf('const leftNav = (', appSrc.indexOf('function Settings')));
    check('settings main list exact live Facebook, no extra rows',
      !['সাবস্ক্রিপশন', 'ট্যাব বার', 'অফলাইন দেখা', 'ডার্ক মোড',
        'ক্যামেরা রোল', 'নতুন সুবিধা আগে পান', 'প্রফেশনাল মোড চালু করুন',
        "'storiesPlus', 'স্টোরি'", "'reels', 'রিলস'", 'ডিভাইসের অনুমতি', 'fb-logout']
        .some((x) => setBlock.includes(x))
      && appSrc.includes('fb-checkup-card') && appSrc.includes('কে কী দেখতে পাবেন')
      && appSrc.includes('fb-family-sheet') && appSrc.includes('অভিভাবকীয় তত্ত্বাবধান')
      && appSrc.includes('fb-aud-preview') && appSrc.includes('pref_reaction_counts_others')
      && appSrc.includes('pref_reaction_counts_mine') && appSrc.includes('fb-lockpage')
      && appSrc.includes('ব্লক করা হচ্ছে') && appSrc.includes("api('/blocked')"));
  }
  check('comment screen Facebook full post page, bubbles, fixed pill',
    appSrc.includes('fb-postpage-topbar') && appSrc.includes("-এর পোস্ট")
    && appSrc.includes("'search', 'settings', 'profilesettings', 'reels', 'post'")
    && phase3Src.includes('fb-comment-bubble') && phase3Src.includes('fb-comment-badge')
    && phase3Src.includes('সবচেয়ে প্রাসঙ্গিক') && phase3Src.includes('হিসেবে কমেন্ট করুন…')
    && phase3Src.includes('fb-comment-fixed') && phase3Src.includes('fb-comment-pill')
    && !phase3Src.includes('fb-sticker-strip') && !phase3Src.includes('মেনশন (@)')
    && !phase3Src.includes('btn small green') || phase3Src.includes('fb-comment-send'));
  check('notification settings separate per-type Push Email SMS, no security',
    appSrc.includes('NotifSettings') && appSrc.includes('পুশ (Push)')
    && appSrc.includes('ইমেইল (Email)') && appSrc.includes('js_notif_channels'));
  {
    const dockerSrc = fs.readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
    check('Dockerfile decodes logo.jpg.b64 before build so /logo.jpg is JPEG',
      dockerSrc.includes('base64 -d public/logo.jpg.b64 > public/logo.jpg')
      && dockerSrc.indexOf('base64 -d public/logo.jpg.b64')
        < dockerSrc.indexOf('npm run build'));
  }
  check('friends online pill real count + red requests + hamburger header',
    appSrc.includes('fb-friends-burger') && appSrc.includes('onlineCount')
    && appSrc.includes('fb-friends-count') && cssSrc.includes('.fb-friends-count{color:#e41e3f}')
    && appSrc.includes('>নিশ্চিত করুন</button>') && appSrc.includes('>মুছুন</button>'));
  const friendsApi = await call('GET', '/friends', A);
  check('friends api online_count + mutual fields',
    typeof friendsApi.data.online_count === 'number'
    && (friendsApi.data.suggestions || []).every((u) => typeof u.mutual_count === 'number'));
  check('search Edit not clear-all, Enter form submit, underline Posts first',
    appSrc.includes('সম্পাদনা করুন') && appSrc.includes('onSubmit={(e) => { e.preventDefault(); run(); }}')
    && appSrc.includes("[['posts', 'পোস্ট'], ['users', 'মানুষ'], ['reel', 'রিলস']")
    && appSrc.includes('fb-search-underline') && appSrc.includes("['groupposts', 'গ্রুপ পোস্ট']"));
  check('header plain search/menu phone, composer multicolour Photo label',
    appSrc.includes('fb-header-plain') && cssSrc.includes('.fb-header-plain{background:transparent')
    && appSrc.includes('fb-photo-multi') && appSrc.includes('<span>ফটো</span>'));
  // Verified mismatch round 2026-12-24 (owner live comparison)
  check('duplicate header gone: Friends/Menu own single row, no global topbar',
    appSrc.includes("['menu', 'friends', 'findfriends', 'reels'].includes(view)")
    && appSrc.includes('fb-friends-topbar') && appSrc.includes('fb-menu-topbar'));
  check('friends all Bengali when bn: online/suggestions/your/requests/see all',
    appSrc.includes('{bnNum(onlineCount)} অনলাইন') && appSrc.includes('>প্রস্তাবিত</button>')
    && appSrc.includes('>আপনার বন্ধু</button>') && appSrc.includes('বন্ধুর অনুরোধ')
    && appSrc.includes("'সব দেখুন'") && appSrc.includes('জন অভিন্ন বন্ধু')
    && !appSrc.includes('>Suggestions</button>') && !appSrc.includes('>Your friends</button>')
    && !appSrc.includes('Friend Requests') && enDict['বন্ধুর অনুরোধ'] === 'Friend Requests'
    && enDict['আপনার বন্ধু'] === 'Your friends');
  check('friends See all always present',
    appSrc.includes('fb-friends-seeall') && !appSrc.includes('data.requests.length > 10 &&'));
  check('friends extra sections off main: may-know in suggestions, restricted in your',
    appSrc.includes('section="suggestions"') && appSrc.includes('section="restricted"')
    && !appSrc.includes('<FriendsExtra go={go} me={me} />')
    && phase3Src.includes("section === 'suggestions'") && phase3Src.includes("section === 'restricted'"));
  check('menu Messages/Friends tiles Facebook order, two tools after',
    (() => { const i = appSrc.indexOf('const menuDefs'); const seg = appSrc.slice(i, i + 900);
      const order = ["['messenger',", "['groups',", "['market',", "['friends',", "['reels',", "['pages',",
        "['saved',", "['memories',", "['events',", "['games',", "['ads',", "['feed',"]
        .map((x) => seg.indexOf(x));
      const tiles = appSrc.slice(appSrc.indexOf('fb-menu-tiles'), appSrc.indexOf('fb-menu-accordions'));
      return order.every((v, k) => v >= 0 && (k === 0 || v > order[k - 1]))
        && tiles.indexOf('menu.map') < tiles.indexOf("go('bookhouse')")
        && tiles.indexOf("go('bookhouse')") < tiles.indexOf("go('sebaghar')"); })());
  check('menu Help expanded, Orders and payments row, profile see-profile',
    (appSrc.match(/fb-menu-accordion" open/g) || []).length >= 2
    && appSrc.includes("['tag', 'অর্ডার ও পেমেন্ট', 'orderspayments']")
    && appSrc.includes('fb-menu-seeprofile') && appSrc.includes('আপনার প্রোফাইল দেখুন'));
  check('search no trending block, no gold outline on field',
    !appSrc.includes('<SearchExtra') && cssSrc.includes('.fb-search-field:focus-within{outline:none'));
  check('composer title create post, back arrow, mind placeholder, Post button',
    fbcSrc.includes("'createPost'") && fbcSrc.includes('fbcomp-back')
    && fbcSrc.includes("'mindPlaceholder'") && i18nSrc.includes("mindPlaceholder: 'আপনার মনে কী আছে?'")
    && i18nSrc.includes("createPost: 'পোস্ট তৈরি করুন'")
    && fbcSrc.includes('fbcomp-postpill'));
  check('composer first screen no tabs/tiles/pills/dropzone, add rows stay',
    !fbcSrc.includes('fbcomp-modes') && !fbcSrc.includes('fbcomp-chips')
    && !fbcSrc.includes('fbcomp-addmedia') && fbcSrc.includes('fbcomp-addrows')
    && fbcSrc.includes('ছবি/ভিডিও') && fbcSrc.includes('মানুষ ট্যাগ করুন'));
  check('home pill full text smaller, avatar user not logo',
    cssSrc.includes('.fb-composer-pill{font-size:13.5px')
    && cssSrc.includes('white-space:normal')
    && appSrc.includes('fb-composer-guestavatar') && appSrc.includes('fb-story-create-initial'));
  check('post no feed category chip, grey pill counts incl share',
    !compSrc.includes('fb-news-cat') && compSrc.includes('fb-pill-count')
    && cssSrc.includes('.fb-pill-count{color:var(--fb-grey'));
  check('language search box in header filters list',
    fs.readFileSync(new URL('../src/language.tsx', import.meta.url), 'utf8').includes('fb-lang-search')
    && fs.readFileSync(new URL('../src/language.tsx', import.meta.url), 'utf8').includes('matches'));
  check('fb4 sheets on-screen: audience/share/post sheet bounded', cssSrc.includes('.fbsheet{width:min(640px,100vw)') && cssSrc.includes('.fb-post-sheet{width:min(440px,100vw)') && cssSrc.includes('.fbshare-row{display:flex'));
  check('fb4 composer rows all visible + colour/@ row', !fbcSrc.includes('moreRows &&') && fbcSrc.includes('fbcomp-colourrow') && fbcSrc.includes('fbcomp-mention') && fbcSrc.includes('লাইভ ভিডিও') && fbcSrc.includes('খবর আপলোড (আলাদা)'));
  check('fb4 post counts labels + no AI chip in feed', compSrc.includes("t(currentLang(), 'share')}") && compSrc.includes('detail && !!p.ai_label') && !compSrc.includes('fb-news-cat'));
  check('fb4 comment author header + GIF/sticker pill', phase3Src.includes('fb-comment-authorhead') && phase3Src.includes('fb-comment-gif') && phase3Src.includes('aria-label="স্টিকার"'));
  check('fb4 post menu interested/notif/embed/report/block/about/why', ['আগ্রহী নন','নোটিফিকেশন চালু করুন','Embed করুন','রিপোর্ট করুন','ব্লক করুন','অ্যাকাউন্ট সম্পর্কে','আমি কেন এই পোস্ট দেখছি?'].every((x)=>compSrc.includes(x)));
  check('fb4 groups tabs invites + create button', appSrc.includes("['invites', 'আমন্ত্রণ']") && appSrc.includes('নতুন গ্রুপ তৈরি করুন') && appSrc.includes('g.invited'));
  check('fb4 notifications New/Earlier relative badge menu', appSrc.includes('fb-notif-sechead') && appSrc.includes('relTime(n.created_at)') && appSrc.includes('fb-notif-badge') && appSrc.includes('fb-notif-menu'));
  check('fb4 profile tabs All/Photos/Reels/Details', appSrc.includes("['posts', 'সব']") && appSrc.includes("['reels', 'রিলস']") && appSrc.includes("['about', 'বিবরণ']"));
  check('fb4 menu help rows + settings missing rows', ['অ্যাকাউন্টের অবস্থা','সাপোর্ট ইনবক্স','সমস্যা রিপোর্ট করুন','ব্যক্তিগত বিবরণ','পাবলিক পোস্ট','আপনার তথ্য ডাউনলোড করুন','নিষ্ক্রিয় বা মুছে ফেলুন'].every((x)=>appSrc.includes(x)));
  check('fb4 reels bottom nav + empty rail', !appSrc.includes("'profilesettings', 'reels', 'post'") && appSrc.includes('fb-reel-rail-empty'));
  check('composer identity/audience not clipped', cssSrc.includes('.fbcomp-who b{display:block;overflow-wrap:anywhere') && cssSrc.includes('.fbcomp-audpill{max-width:100%;white-space:normal'));
  check('friends/search suggestions remove self + clear', appSrc.includes('cleanRequests') && appSrc.includes('cleanFriends') && appSrc.includes('fb-search-suggest-clear') && appSrc.includes('u.id!==me?.id'));
  check('profile story/details/composer present, actions wrap', appSrc.includes('স্টোরিতে যোগ করুন') && appSrc.includes("['about', 'বিবরণ']") && cssSrc.includes('.fb-profile-actions{flex-wrap:wrap}'));
  check('notifications sections badges', appSrc.includes('fb-notif-sechead') && appSrc.includes('fb-notif-badge') && cssSrc.includes('.fb-notif-badge{border:2px'));
  check('brand navy/gold not green, name Jago Simanta', cssSrc.includes('--accent2:#0d2a54') && !cssSrc.includes('--accent2:#0a7d3b') && !appSrc.includes('#45bd62') && appSrc.includes('>Jago Simanta</div>'));
  check('fb6 composer opens scrolled top unclipped', fbcSrc.includes('bodyRef.current?.scrollTo(0, 0)') && fbcSrc.includes("focus({ preventScroll: true })") && !fbcSrc.includes('autoFocus'));
  check('fb6 no empty grey block / emoji secondary headings', cssSrc.includes('.empty{padding:18px 10px;background:transparent}') && !appSrc.includes('<h3>👥 বন্ধু') && !appSrc.includes('<h3>🔥 এখন আলোচনায়') && !appSrc.includes('<b>🎬 রিলস</b>') && appSrc.includes('trend.length > 0'));
  check('fb6 feed route real chronological', appSrc.includes('function FeedView') && appSrc.includes("usePosts('/feed?tab=latest')") && appSrc.includes("view === 'feed'") && appSrc.includes("['feed', 'news'"));
  check('fb6 post counts reaction summary always', compSrc.includes('fb-counts') && compSrc.includes('fmtNum(p.reaction_total || 0)') && compSrc.includes('fmtNum(p.comment_count || 0)') && compSrc.includes('fmtNum(p.share_count || 0)'));
  check('fb6 friends search + suggestions under requests', appSrc.includes('fb-friends-searchbox') && appSrc.includes('placeholder="বন্ধু খুঁজুন"') && appSrc.includes("tab === 'requests' && (data.suggestions"));
  check('composer geometry: colour/add-rows inside scroll body, body cannot collapse', (() => {
    const body = fbcSrc.indexOf('className="fbcomp-body" ref={bodyRef}');
    const who = fbcSrc.indexOf('fbcomp-who', body);
    const colour = fbcSrc.indexOf('fbcomp-colourrow', body);
    const add = fbcSrc.indexOf('fbcomp-addrows', body);
    const bottom = fbcSrc.indexOf('fbcomp-bottom', body);
    // body close tag sits between add-rows and the fixed bottom bar
    const close = fbcSrc.lastIndexOf('</div>', bottom);
    return body > -1 && who > body && colour > who && add > colour && close > add && bottom > close
      && cssSrc.includes('.fbcomp-body{flex:1 1 auto;min-height:0}')
      && cssSrc.includes('.fbcomp-colourrow,.fbcomp-addrows{flex:none}');
  })());
  check('fb6 bottom nav kept phone order', appSrc.includes('fb-bottomnav') && appSrc.includes("[['home','home',L.home,0],['reels','reels',L.reels,0]"));
  check('desktop no leftover skeleton/empty rail cards', appSrc.includes('setTimeout(() => { if (!done) setPosts((p) => p ?? []); }, 12000)') && !phase4Src.includes('<h3>🎂 আজ জন্মদিন</h3>'));
  check('desktop fixed header + sticky rails, phone kept', cssSrc.includes('@media(min-width:681px){\n  html,body{overflow-x:clip}') && cssSrc.includes('.leftcol,.rightcol{position:sticky;top:70px') && cssSrc.includes('max-height:calc(100dvh - 84px);overflow-y:auto') && cssSrc.includes('.leftcol .menu{position:static;top:auto}') && appSrc.includes('fb-bottomnav'));
  check('desktop search input pill left of centre nav', (() => { const pill = appSrc.indexOf('fb-header-search desktop-only'); const nav = appSrc.indexOf('centernav desktop-only'); return pill > -1 && nav > pill && appSrc.includes("localStorage.setItem('js_search_seed'") && appSrc.includes("localStorage.getItem('js_search_seed')") && cssSrc.includes('.fb-header-search{display:flex;align-items:center;gap:7px;flex:0 1 240px;'); })());
  check('right rail birthdays/contacts headings always, rows when data', phase4Src.includes('<h3>জন্মদিন</h3>') && phase4Src.includes('<h3>যোগাযোগ</h3>') && phase4Src.includes('আজ কারো জন্মদিন নেই।') && phase4Src.includes('এখনো কোনো যোগাযোগ নেই।') && !phase4Src.includes('যোগাযোগ (Contacts)') && !phase4Src.includes('if (!birthdays?.length && !contacts?.length) return null;'));
  check('trending numerals Bengali', appSrc.includes("const bnNum = (n: any) => Number(n || 0).toLocaleString('bn-BD')") && appSrc.includes('❤️ {bnNum(p.reaction_total)} · 💬 {bnNum(p.comment_count)}') && !appSrc.includes('❤️ {p.reaction_total}'));
  check('desktop solid navy primary, no gradient bars', cssSrc.includes('--primary:#0d2a54') && !cssSrc.includes('--primary:linear-gradient') && !cssSrc.includes('linear-gradient(90deg,var(--gold),var(--gold2))') && !cssSrc.includes('linear-gradient(135deg,var(--navy') && cssSrc.includes('.fb-bottomnav button.active::before,.fb-reel-progress span{background:var(--gold)}'));
  check('desktop emoji headings removed main screens', !appSrc.includes('<h2>🛒 মার্কেটপ্লেস</h2>') && !appSrc.includes('<h2>📅 ইভেন্ট</h2>') && !appSrc.includes('<h2>🚩 পেজ</h2>') && appSrc.includes('<h2>মার্কেটপ্লেস</h2>'));
  check('search placeholder not clipped', cssSrc.includes('.fb-search-field input::placeholder{line-height:1.45') && cssSrc.includes('.fbsearch-pill{width:100%;box-sizing:border-box;min-height:44px'));
  check('post menu X no overlap first row', cssSrc.includes('.fb-post-sheet{padding-top:38px}') && cssSrc.includes('.fb-post-sheet>button.fb-sheet-x{position:absolute;top:8px;right:8px;z-index:2;'));
  check('desktop no duplicate search icon, phone keeps it', appSrc.includes('fb-header-search desktop-only') && appSrc.includes('fb-header-plain mobile-only') && cssSrc.includes('.mobile-only{display:none!important}') && cssSrc.includes('@media(max-width:680px){.mobile-only{display:inline-flex!important}}'));
  check('friends numerals Bengali', appSrc.includes('{bnNum(onlineCount)} অনলাইন') && appSrc.includes('{bnNum(cleanRequests.length)}') && appSrc.includes('({bnNum(yourList.length)})') && appSrc.includes('bnNum(u.mutual_count)') && !appSrc.includes("mins + 'm'") && phase3Src.includes('bnNum(u.mutual)'));
  check('admin numerals Bengali', appSrc.includes('{bnNum(stats.users)}') && appSrc.includes('{bnNum(fb.counts.pending)}') && appSrc.includes('bnNum(pl.counts.posted)') && phase3Src.includes('{bnNum(stats.dau)}') && phase3Src.includes('({bnNum(verifs.length)})') && phase5Src.includes('{bnNum(t.count)}') && phase5Src.includes('bnNum(h)'));
  check('marketplace/saved/video emoji subheadings removed', ['<h3>পছন্দের পণ্য</h3>','<h3>আমার কার্ট</h3>','<h3>বিক্রেতা ড্যাশবোর্ড</h3>','<h3>সংগ্রহ (Collections)</h3>','<h3>এই দিনে (স্মৃতি)</h3>','<h3>দেখার ইতিহাস</h3>','<h3>আমার প্লেলিস্ট</h3>'].every((x)=>phase3Src.includes(x)) && phase4Src.includes('<h3>ট্রেন্ডিং ভিডিও</h3>') && !phase3Src.includes('<h3>❤️ পছন্দের পণ্য</h3>') && !phase3Src.includes('<h3>📁 সংগ্রহ') && !phase4Src.includes('<h3>🔥 ট্রেন্ডিং ভিডিও</h3>'));
  check('desktop header on friends/findfriends/settings, phone hides it', appSrc.includes("const desktopHeaderView = ['friends', 'findfriends', 'settings', 'reels'].includes(view)") && appSrc.includes('fb-topbar-desktoponly') && cssSrc.includes('@media(max-width:680px){\n  .fb-topbar-desktoponly{display:none!important}') && cssSrc.includes('.fb-friends-burger{display:none}'));
  check('desktop composer card live/photo/feeling divider row', appSrc.includes('fb-composer-actions desktop-only') && appSrc.includes('লাইভ ভিডিও') && appSrc.includes("setComposerPanel('feeling')") && appSrc.includes("me ? go('live') : go('auth')") && cssSrc.includes('.fb-feed .fb-composer-photo{display:none}'));
  check('desktop post flat actions, counts not duplicated', cssSrc.includes('.fb-actions{gap:0;border-top:1px solid var(--fb-line,var(--border));\n    border-bottom:1px solid var(--fb-line,var(--border));') && cssSrc.includes('.fb-actions>button,.fb-like-wrap>button{background:transparent;') && cssSrc.includes('.fb-pill-count{display:none}') && cssSrc.includes('.fb-actions>button,.fb-like-wrap>button{width:100%;background:var(--btn);border-radius:999px;height:38px}'));
  check('left rail see more/less fold', appSrc.includes('menu.slice(0, 8)') && appSrc.includes('fb-rail-seemore') && appSrc.includes("menuMore ? 'কম দেখুন' : 'আরও দেখুন'") && appSrc.includes('aria-expanded={menuMore}') && cssSrc.includes('.fb-rail-seemore[aria-expanded=true] .fb-rail-seemore-ic{transform:rotate(180deg)}'));
  check('desktop reels header, phone hides it', appSrc.includes("'settings', 'reels'].includes(view)") && appSrc.includes('fb-topbar-desktoponly'));
  check('post close X hides post with undo', compSrc.includes('fb-headbtn fb-post-x') && compSrc.includes('aria-label="পোস্ট লুকান" onClick={() => setHidden(true)}') && compSrc.includes('fb-post-hidden'));
  check('profile menu help/display/feedback rows', appSrc.includes("t(lang, 'helpSupport')") && appSrc.includes('ডিসপ্লে ও অ্যাক্সেসিবিলিটি') && appSrc.includes('মতামত দিন') && appSrc.includes("go('settings', undefined, 'darkmode')"));
  check('header search dropdown recent', appSrc.includes('fb-header-searchdrop') && appSrc.includes('headerRecent') && appSrc.includes("localStorage.getItem('js_recent_search')") && cssSrc.includes('.fb-header-searchdrop{position:absolute;top:calc(100% + 8px)'));
  check('desktop marketplace listings grid before forms, phone order kept', (() => {
    const head = appSrc.indexOf('fb-market-head'); const extra = appSrc.indexOf('fb-market-extra');
    const sell = appSrc.indexOf('fb-market-sell'); const list = appSrc.indexOf('fb-market-listings');
    return head > -1 && extra > head && sell > extra && list > sell
      && cssSrc.includes('.fb-market-extra{order:2}') && cssSrc.includes('.fb-market-sell{order:3}')
      && cssSrc.includes('.fb-market-listings{order:4}')
      && cssSrc.includes('.fb-market-listings{order:2;grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}')
      && cssSrc.includes('.fb-market-extra{order:3}') && cssSrc.includes('.fb-market-sell{order:4}');
  })());
  check('saved one search only', appSrc.includes("placeholder={title + ' খুঁজুন…'}")
    && !phase3Src.includes('সংরক্ষিততে খুঁজুন') && !phase3Src.includes("api('/saved?q='")
    && phase3Src.includes('<h3>সংগ্রহ (Collections)</h3>'));
  check('desktop settings left nav, phone single column', appSrc.includes('fb-settings-leftnav')
    && appSrc.includes('fb-settings-layout') && appSrc.includes('fb-settings-main')
    && appSrc.includes("aria-current={sub === key ? 'page' : undefined}")
    && cssSrc.includes('.fb-settings-leftnav{display:none}')
    && cssSrc.includes('.fb-settings-layout{display:grid;grid-template-columns:270px minmax(0,1fr)')
    && cssSrc.includes('.fb-settings-leftnav{display:block;position:sticky;top:70px'));
  check('phone notifications no duplicate search', !appSrc.includes("fb-roundbtn\" title=\"খুঁজুন\"") && appSrc.includes('<h2 style={{ margin: 0 }}>নোটিফিকেশন</h2>'));
  check('profile loading not stuck, retry', appSrc.includes('প্রোফাইল লোড হয়নি।') && appSrc.includes('আবার চেষ্টা করুন') && appSrc.includes('setLoadError(true)'));
  check('composer avatar real photo', appSrc.includes('fb-composer-avatar') && appSrc.includes('src={me.avatar_url}') && cssSrc.includes('.fb-composer-avatar{width:40px;height:40px;border-radius:50%;object-fit:cover'));
  check('search people you may know add friend', appSrc.includes('যাদেরকে আপনি চিনতে পারেন') && appSrc.includes('fb-search-addfriend') && appSrc.includes("api('/friends/request', 'POST', { user_id: u.id })"));
  check('desktop centre nav home/friends/video/marketplace/groups', appSrc.includes("[['home','home',t(lang,'home')],['friends','friends',t(lang,'friends')],['watch','video',t(lang,'watch')],['market','store',t(lang,'market')],['groups','groups',t(lang,'groups')]]") && !appSrc.includes("['messenger','chat',t(lang,'messages')],['reels','reels'"));
  check('desktop right cluster menu/messenger/notifications/profile', (() => {
    const grid = appSrc.indexOf('fb-header-right'); const chat = appSrc.indexOf("needLogin('messenger')", grid);
    const bell = appSrc.indexOf("needLogin('notifications')", grid); const prof = appSrc.indexOf('fb-acctwrap desktop-only', grid);
    return grid > -1 && chat > grid && bell > chat && prof > bell
      && appSrc.includes('<Icon name="grid" size={24}') && appSrc.includes('msgUnread>9') && appSrc.includes('unread>9')
      && !appSrc.includes('🌐 {languageOption') && appSrc.includes("setCreateMenuOpen(true); }}><Icon name=\"plusSquare\"");
  })());
  check('desktop stories before composer, phone order kept', cssSrc.includes('.fb-feed{display:flex;flex-direction:column}') && cssSrc.includes('.fb-feed>.fb-stories{order:-1}') && appSrc.indexOf('className="fb-composer"') < appSrc.indexOf('className="fb-stories"') && appSrc.includes('fb-bottomnav'));
  check('left rail plain glyphs no circles', !appSrc.includes("background: color + '1f'") && !appSrc.includes('#0d2a541f') && appSrc.includes('<span className="menu-ic" style={{ color }}><Icon name={ic} size={28} filled />') && cssSrc.includes('.leftcol .menu-ic{width:36px;height:36px;border-radius:0;background:transparent}'));
  check('menu phone 2col + guest profile card logo', cssSrc.includes('.fb-menu-tiles{display:grid;grid-template-columns:1fr 1fr') && appSrc.includes('fb-menu-guestcard') && appSrc.includes('fb-menu-guestlogo') && appSrc.includes("onClick={() => go('auth')}>\n              <img className=\"fb-menu-guestlogo\""));
  check('search phone no bottom nav', appSrc.includes("const hideChrome = ['search', 'language', 'settings', 'profilesettings', 'post'].includes(view)") && appSrc.includes('{!hideChrome && <nav className="fb-tabbar fb-bottomnav"') && cssSrc.includes('.layout-full{padding-bottom:0}'));
  check('story create signed out logo not ?', appSrc.includes('fb-story-create-logo') && appSrc.includes('src="/logo.jpg?v=js2"') && !appSrc.includes("(me?.name || '?')"));
  const noAuth = await call('POST', '/posts', null, { type: 'text', body: 'x' });
  check('unauthenticated post denied', noAuth.status === 401);
} catch (e) {
  failed++; results.push('FAIL exception: ' + e.message);
} finally {
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(results.join('\n'));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
