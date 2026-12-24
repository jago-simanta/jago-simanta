// Jago Simanta — Professional mode + creator dashboard (profile & Pages).
// Layout follows FACEBOOK-LAYOUT-NOTES-BN.md (professional mode section):
// profile … → Turn on pro mode → benefits → Turn on; dashboard with
// identity card + Your tools (Insights/Monetisation/Content/Audience/
// Community); insights metric cards; monetisation programme cards +
// eligibility checklist + payout card. Every number is a real DB count;
// earnings come only from verified earnings records (start at ৳0) and
// payment-dependent setup is honestly config-required until a merchant
// provider key (Stripe/bKash) is configured on the server.

const bn = (n) => Number(n || 0);

export async function handleProDash(ctx) {
  const { res, url, method, seg, body, me, send, err, needAuth, q, one, run } = ctx;
  if (seg[0] !== 'pro-mode' && seg[0] !== 'pro') return false;
  if (needAuth()) return true;

  // ---- Turn professional mode on/off (stored on the profile) ----
  if (seg[0] === 'pro-mode' && method === 'POST' && !seg[1]) {
    const on = body.on === true || body.on === 1 || body.on === 'on';
    run('INSERT OR IGNORE INTO profiles(user_id) VALUES(?)', me.id);
    run("UPDATE profiles SET pro_mode=?, pro_mode_since=CASE WHEN ? THEN datetime('now') ELSE pro_mode_since END WHERE user_id=?",
      on ? 1 : 0, on ? 1 : 0, me.id);
    const p = one('SELECT pro_mode, pro_mode_since FROM profiles WHERE user_id=?', me.id);
    return send(res, 200, {
      pro_mode: !!p.pro_mode, pro_mode_since: p.pro_mode_since || '',
      note: on
        ? 'প্রফেশনাল মোড চালু হয়েছে ✅ এখন ড্যাশবোর্ডে ইনসাইট ও আর্নিংয়ের অবস্থা দেখতে পারবেন।'
        : 'প্রফেশনাল মোড বন্ধ হয়েছে। পোস্ট ও ফলোয়ার আগের মতোই থাকবে।',
    }), true;
  }
  if (seg[0] === 'pro-mode' && method === 'GET' && !seg[1]) {
    const p = one('SELECT pro_mode, pro_mode_since FROM profiles WHERE user_id=?', me.id) || {};
    return send(res, 200, { pro_mode: !!p.pro_mode, pro_mode_since: p.pro_mode_since || '' }), true;
  }

  // ---- Dashboard payload: profile (default) or a Page the user runs ----
  if (seg[0] === 'pro' && seg[1] === 'dashboard' && method === 'GET') {
    const days = [7, 28, 90].includes(Number(url.searchParams.get('days')))
      ? Number(url.searchParams.get('days')) : 28;
    const kind = url.searchParams.get('kind') === 'page' ? 'page' : 'profile';
    let identity, scopeSql, scopeArgs, followersTotal, netFollowers, prevNetFollowers;
    let ownerId = me.id;

    if (kind === 'page') {
      const pageId = Number(url.searchParams.get('page_id'));
      const page = one('SELECT * FROM pages WHERE id=?', pageId);
      const role = page && one('SELECT role FROM page_roles WHERE page_id=? AND user_id=?', page.id, me.id)?.role;
      if (!page || (page.owner_id !== me.id && !role))
        return err(res, 403, 'শুধু পেজ মালিক/টিম ড্যাশবোর্ড দেখতে পারবেন'), true;
      ownerId = page.owner_id;
      followersTotal = one('SELECT COUNT(*) c FROM page_followers WHERE page_id=?', page.id).c;
      netFollowers = one(`SELECT COUNT(*) c FROM page_followers WHERE page_id=?
        AND created_at >= datetime('now', ?)`, page.id, `-${days} days`).c;
      prevNetFollowers = one(`SELECT COUNT(*) c FROM page_followers WHERE page_id=?
        AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)`,
        page.id, `-${days * 2} days`, `-${days} days`).c;
      scopeSql = 'p.page_id=?'; scopeArgs = [page.id];
      identity = {
        kind, id: page.id, name: page.name, username: page.username || '',
        avatar_url: page.cover_url || '', category: page.category || '',
        followers: followersTotal, pro_mode: true,
        subtitle: (page.category ? page.category + ' · ' : '') + 'পেজ',
      };
    } else {
      const prof = one('SELECT * FROM profiles WHERE user_id=?', me.id) || {};
      followersTotal = one('SELECT COUNT(*) c FROM followers WHERE following_id=?', me.id).c;
      netFollowers = one(`SELECT COUNT(*) c FROM followers WHERE following_id=?
        AND created_at >= datetime('now', ?)`, me.id, `-${days} days`).c;
      prevNetFollowers = one(`SELECT COUNT(*) c FROM followers WHERE following_id=?
        AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)`,
        me.id, `-${days * 2} days`, `-${days} days`).c;
      scopeSql = 'p.author_id=? AND p.page_id IS NULL'; scopeArgs = [me.id];
      identity = {
        kind, id: me.id, name: me.name, username: prof.username || '',
        avatar_url: prof.avatar_url || '', category: '',
        followers: followersTotal, pro_mode: !!prof.pro_mode,
        pro_mode_since: prof.pro_mode_since || '',
        subtitle: prof.pro_mode ? 'প্রফেশনাল মোড চালু' : 'প্রফেশনাল মোড বন্ধ',
      };
    }

    const period = (from, to) => {
      // Views have no per-view timestamp, so views = views of posts
      // published in the period (labelled honestly in the UI).
      const views = one(`SELECT COALESCE(SUM(p.views),0) c FROM posts p
        WHERE ${scopeSql} AND p.status='active' AND p.publish_state='published'
        AND p.created_at >= datetime('now', ?) AND p.created_at < datetime('now', ?)`,
        ...scopeArgs, from, to).c;
      const reactions = one(`SELECT COUNT(*) c FROM reactions r JOIN posts p ON p.id=r.post_id
        WHERE ${scopeSql} AND r.created_at >= datetime('now', ?) AND r.created_at < datetime('now', ?)`,
        ...scopeArgs, from, to).c;
      const comments = one(`SELECT COUNT(*) c FROM comments c JOIN posts p ON p.id=c.post_id
        WHERE ${scopeSql} AND c.status='active'
        AND c.created_at >= datetime('now', ?) AND c.created_at < datetime('now', ?)`,
        ...scopeArgs, from, to).c;
      const shares = one(`SELECT COUNT(*) c FROM shares s JOIN posts p ON p.id=s.post_id
        WHERE ${scopeSql} AND s.created_at >= datetime('now', ?) AND s.created_at < datetime('now', ?)`,
        ...scopeArgs, from, to).c;
      // Reach = distinct people who actually engaged in the period
      // (no impression tracking exists; never invent one).
      const reach = one(`SELECT COUNT(*) c FROM (
          SELECT r.user_id uid FROM reactions r JOIN posts p ON p.id=r.post_id
            WHERE ${scopeSql} AND r.created_at >= datetime('now', ?) AND r.created_at < datetime('now', ?)
          UNION
          SELECT c.author_id FROM comments c JOIN posts p ON p.id=c.post_id
            WHERE ${scopeSql} AND c.status='active'
            AND c.created_at >= datetime('now', ?) AND c.created_at < datetime('now', ?)
          UNION
          SELECT s.user_id FROM shares s JOIN posts p ON p.id=s.post_id
            WHERE ${scopeSql} AND s.created_at >= datetime('now', ?) AND s.created_at < datetime('now', ?)
        )`, ...scopeArgs, from, to, ...scopeArgs, from, to, ...scopeArgs, from, to).c;
      return { views, reach, reactions, comments, shares, engagement: reactions + comments + shares };
    };
    const cur = period(`-${days} days`, '+1 day');
    const prev = period(`-${days * 2} days`, `-${days} days`);
    const metric = (key, label, value, prevValue, hint) => ({
      key, label, value: bn(value), prev: bn(prevValue), hint,
      change_pct: prevValue > 0 ? Math.round(((value - prevValue) / prevValue) * 1000) / 10
        : (value > 0 ? null : 0), // null = "নতুন" (no honest % from zero)
    });
    const metrics = [
      metric('views', 'ভিউ (Views)', cur.views, prev.views, 'এই সময়ে প্রকাশিত পোস্টের মোট ভিউ'),
      metric('reach', 'পৌঁছানো (Reach)', cur.reach, prev.reach, 'যতজন মানুষ রিঅ্যাক্ট/মন্তব্য/শেয়ার করেছেন'),
      metric('engagement', 'এনগেজমেন্ট', cur.engagement, prev.engagement, 'রিঅ্যাকশন + মন্তব্য + শেয়ার'),
      metric('net_followers', 'নতুন ফলোয়ার', netFollowers, prevNetFollowers, 'এই সময়ে যোগ হওয়া ফলোয়ার'),
    ];

    const topContent = q(`SELECT p.id, p.type, p.headline, p.title, p.body, p.media_url,
        p.media_kind, p.views, p.created_at,
        (SELECT COUNT(*) FROM reactions r WHERE r.post_id=p.id) reactions,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id AND c.status='active') comments,
        (SELECT COUNT(*) FROM shares s WHERE s.post_id=p.id) shares
      FROM posts p WHERE ${scopeSql} AND p.status='active' AND p.publish_state='published'
        AND p.created_at >= datetime('now', ?)
      ORDER BY (p.views + reactions * 3 + comments * 5 + shares * 5) DESC, p.id DESC LIMIT 5`,
      ...scopeArgs, `-${days} days`)
      .map((p) => ({ ...p, title: p.headline || p.title || (p.body || '').slice(0, 120) || ('পোস্ট #' + p.id) }));

    const contentCounts = {};
    for (const t of ['text', 'photo', 'video', 'reel', 'news', 'story'])
      contentCounts[t] = one(`SELECT COUNT(*) c FROM posts p WHERE ${scopeSql}
        AND p.status='active' AND p.type=?`, ...scopeArgs, t).c;
    const totalPosts = Object.values(contentCounts).reduce((a, b) => a + b, 0);

    const topEngagers = q(`SELECT u.id, u.name,
        COALESCE((SELECT avatar_url FROM profiles pr WHERE pr.user_id=u.id),'') avatar_url,
        COUNT(*) actions FROM (
          SELECT r.user_id uid FROM reactions r JOIN posts p ON p.id=r.post_id
            WHERE ${scopeSql} AND r.created_at >= datetime('now', ?)
          UNION ALL
          SELECT c.author_id FROM comments c JOIN posts p ON p.id=c.post_id
            WHERE ${scopeSql} AND c.status='active' AND c.created_at >= datetime('now', ?)
        ) x JOIN users u ON u.id=x.uid
        GROUP BY u.id ORDER BY actions DESC LIMIT 5`,
      ...scopeArgs, `-${days} days`, ...scopeArgs, `-${days} days`);

    // ---- Monetisation: honest status, verified earnings only ----
    const account = one('SELECT * FROM creator_accounts WHERE user_id=?', ownerId) || null;
    const earnings = q('SELECT * FROM earnings WHERE user_id=? ORDER BY id DESC', ownerId);
    const verifiedTotal = earnings.filter((e) => e.verified).reduce((a, e) => a + e.amount, 0);
    const paidOut = one("SELECT COALESCE(SUM(amount),0) c FROM payouts WHERE user_id=? AND status='paid'", ownerId).c;
    const pendingPayout = one("SELECT COALESCE(SUM(amount),0) c FROM payouts WHERE user_id=? AND status IN ('requested','approved')", ownerId).c;
    const paymentConfigured = !!(process.env.STRIPE_SECRET_KEY || process.env.BKASH_APP_KEY);
    const owner = one('SELECT * FROM users WHERE id=?', ownerId) || {};
    const checklist = [
      { key: 'pro_mode', label: kind === 'page' ? 'পেজ তৈরি আছে' : 'প্রফেশনাল মোড চালু',
        ok: kind === 'page' ? true : identity.pro_mode, current: identity.pro_mode ? 1 : 0, target: 1 },
      { key: 'followers', label: 'কমপক্ষে ১০০ ফলোয়ার', ok: followersTotal >= 100,
        current: followersTotal, target: 100 },
      { key: 'posts', label: 'কমপক্ষে ১০টি পোস্ট/ভিডিও', ok: totalPosts >= 10,
        current: totalPosts, target: 10 },
      { key: 'policy', label: 'নীতিমালা মেনে চলা (কোনো স্ট্রাইক নেই)', ok: !(owner.strikes > 0),
        current: owner.strikes || 0, target: 0 },
      { key: 'account', label: 'ক্রিয়েটর অ্যাকাউন্ট অনুমোদিত', ok: account?.status === 'approved',
        current: account?.status || 'আবেদন নেই', target: 'approved' },
      { key: 'payout_method', label: 'পেমেন্ট মাধ্যম দেওয়া আছে', ok: !!account?.payout_method,
        current: account?.payout_method || 'নেই', target: 'দেওয়া' },
      { key: 'payment_provider', label: 'পেমেন্ট সেটআপ (bKash/Stripe মার্চেন্ট)', ok: paymentConfigured,
        current: paymentConfigured ? 'যুক্ত আছে' : 'যুক্ত নেই', target: 'যুক্ত', locked: !paymentConfigured },
    ].map((c) => ({ ...c, progress: typeof c.target === 'number' && c.target > 0
      ? Math.min(100, Math.round((bn(c.current) / c.target) * 100)) : (c.ok ? 100 : 0) }));
    const eligible = checklist.filter((c) => c.key !== 'payment_provider').every((c) => c.ok);
    const progStatus = (needsPayment) => {
      if (!eligible) return { status: 'not_eligible', status_label: 'যোগ্যতা পূরণ বাকি আছে' };
      if (needsPayment && !paymentConfigured)
        return { status: 'config_required', status_label: 'পেমেন্ট সেটআপ বাকি — মার্চেন্ট অ্যাকাউন্ট যুক্ত হলে চালু হবে' };
      return { status: 'ready', status_label: 'চালু করার জন্য প্রস্তুত' };
    };
    const programmes = [
      { key: 'content', icon: '🎬', name: 'কনটেন্ট মনিটাইজেশন (Content monetisation)',
        desc: 'ভিডিও, রিলস ও পোস্ট থেকে আয়', ...progStatus(true) },
      { key: 'stars', icon: '⭐', name: 'স্টারস (Stars)',
        desc: 'ভক্তরা স্টার পাঠিয়ে সমর্থন করবেন', ...progStatus(true) },
      { key: 'subscriptions', icon: '💎', name: 'সাবস্ক্রিপশন (Subscriptions)',
        desc: 'মাসিক ফি দিয়ে বিশেষ কনটেন্ট', ...progStatus(true) },
    ];

    return send(res, 200, {
      identity, days, metrics, top_content: topContent,
      content: { total: totalPosts, by_type: contentCounts },
      audience: {
        followers: followersTotal, new_followers: netFollowers,
        following: kind === 'profile'
          ? one('SELECT COUNT(*) c FROM followers WHERE follower_id=?', me.id).c : 0,
        friends: kind === 'profile'
          ? one("SELECT COUNT(*) c FROM friends WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", me.id, me.id).c : 0,
        top_engagers: topEngagers,
      },
      community: {
        reactions: cur.reactions, comments: cur.comments, shares: cur.shares,
        followers: followersTotal,
      },
      monetisation: {
        programmes, checklist, eligible, payment_configured: paymentConfigured,
        account_status: account?.status || null,
        payout: {
          verified_total: verifiedTotal, balance: verifiedTotal - paidOut - pendingPayout,
          paid_out: paidOut, pending: pendingPayout, currency: 'BDT',
          note: 'আয় শুধু যাচাই করা আসল রেকর্ড থেকে যোগ হয় — শুরুতে ৳০। কোনো ভুয়া আয় দেখানো হয় না।',
        },
      },
    }), true;
  }

  return err(res, 404, 'পাওয়া যায়নি'), true;
}
