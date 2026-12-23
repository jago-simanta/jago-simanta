import React, { useEffect, useState } from 'react';
import { api } from './api';
import { Avatar, Empty, toast, errMsg, FbSheet } from './components';
import { useBackStack } from './nav';

/* Professional mode + creator dashboard (Facebook-notes layout, Bengali).
   Profile … → Turn on pro mode → benefits → blue Turn on pill (real
   server toggle). Dashboard: identity card + Your tools (Insights /
   Monetisation / Content / Audience / Community), insights metric
   cards with real counts, monetisation programmes + eligibility
   checklist + honest ৳0 payout card. No fake earnings anywhere. */

const bnNum = (n: any) => Number(n || 0).toLocaleString('bn-BD');
const BLUE = '#1877f2';

const toolRow = (icon: string, color: string, name: string, desc: string, onClick: () => void) => (
  <button key={name} onClick={onClick} style={{
    display: 'flex', alignItems: 'center', gap: 13, width: '100%', textAlign: 'left',
    background: 'none', border: 0, borderBottom: '1px solid var(--fb-line,var(--border))',
    color: 'var(--text)', padding: '13px 4px', cursor: 'pointer', fontSize: 16,
  }}>
    <span style={{
      width: 42, height: 42, borderRadius: '50%', background: color, color: '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flex: 'none',
    }}>{icon}</span>
    <span style={{ flex: 1, minWidth: 0 }}>
      <b style={{ display: 'block' }}>{name}</b>
      <span className="muted" style={{ fontSize: 13.5 }}>{desc}</span>
    </span>
    <span aria-hidden style={{ fontSize: 22, color: 'var(--muted)' }}>›</span>
  </button>
);

/* ---- Benefits screen: profile … → Turn on pro mode → this → Turn on ---- */
export function ProModeBenefits({ me, onClose, onChanged, go }: any) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const turnOn = async () => {
    setBusy(true);
    try {
      const r = await api('/pro-mode', 'POST', { on: true });
      toast(r.note || 'প্রফেশনাল মোড চালু হয়েছে ✅');
      setDone(true);
      onChanged?.(true);
    } catch (e) { errMsg(e); } finally { setBusy(false); }
  };
  const rows: [string, string, string][] = [
    ['📣', 'আরও মানুষের কাছে পৌঁছান', 'আপনার পোস্ট ও ভিডিও আরও বেশি মানুষ দেখতে পাবেন, ফলোয়ার বাড়বে।'],
    ['👥', 'ফলো সুবিধা', 'মানুষ বন্ধু না হয়েও আপনাকে ফলো করে আপনার পোস্ট পাবেন।'],
    ['📊', 'ইনসাইট (Insights)', 'ভিউ, পৌঁছানো, এনগেজমেন্ট আর নতুন ফলোয়ার — আসল সংখ্যায় ড্যাশবোর্ডে দেখুন।'],
    ['💰', 'আর্নিংয়ের সুযোগ', 'যোগ্যতা পূরণ হলে কনটেন্ট মনিটাইজেশন, স্টারস ও সাবস্ক্রিপশন থেকে আয়ের রাস্তা খুলবে।'],
  ];
  return (
    <FbSheet title="প্রফেশনাল মোড" onClose={onClose} tall>
      <div style={{ textAlign: 'center', padding: '4px 6px 10px' }}>
        <Avatar user={me} size={72} />
        <h3 style={{ margin: '10px 0 4px', fontSize: 21 }}>প্রফেশনাল মোড চালু করুন</h3>
        <p className="muted" style={{ margin: 0 }}>
          আপনার প্রোফাইলটাই ক্রিয়েটর প্রোফাইল হয়ে যাবে — বন্ধু, পোস্ট সব আগের মতোই থাকবে।
        </p>
      </div>
      {rows.map(([icon, name, desc]) => (
        <div key={name} style={{ display: 'flex', gap: 13, padding: '12px 4px', alignItems: 'flex-start' }}>
          <span style={{
            width: 44, height: 44, borderRadius: '50%', background: BLUE, color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21, flex: 'none',
          }}>{icon}</span>
          <span><b style={{ display: 'block', fontSize: 16.5 }}>{name}</b>
            <span className="muted" style={{ fontSize: 14 }}>{desc}</span></span>
        </div>
      ))}
      <p className="muted" style={{ fontSize: 13.5 }}>
        সত্যি কথা: আয় শুরু হতে যোগ্যতা (ফলোয়ার, পোস্ট) আর পেমেন্ট সেটআপ লাগবে —
        ড্যাশবোর্ডে সব অবস্থা সৎভাবে দেখানো হবে, ভুয়া আয় নয়।
      </p>
      {!done
        ? <button className="fb-bigblue" disabled={busy} onClick={turnOn}
            style={{ borderRadius: 999 }}>{busy ? 'চালু হচ্ছে…' : 'চালু করুন (Turn on)'}</button>
        : <>
            <div style={{ textAlign: 'center', fontSize: 17, padding: '8px 0' }}>✅ প্রফেশনাল মোড চালু হয়েছে</div>
            <button className="fb-bigblue" style={{ borderRadius: 999 }}
              onClick={() => { onClose(); go?.('prodash'); }}>📊 ড্যাশবোর্ডে যান</button>
          </>}
    </FbSheet>
  );
}

/* ---- Dashboard (profile, or a Page when pageId is given) ---- */
export function ProDashboard({ me, go, pageId }: any) {
  const [screen, setScreen] = useState('home');
  const [days, setDays] = useState(28);
  const [data, setData] = useState<any>(null);
  const [openProg, setOpenProg] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [f, setF] = useState({ payout_method: '', payout_details: '' });
  const load = () => api('/pro/dashboard?days=' + days + (pageId ? '&kind=page&page_id=' + pageId : ''))
    .then(setData).catch(errMsg);
  useEffect(() => { load(); }, [days, pageId]);
  useBackStack(() => {
    if (screen !== 'home') { setScreen('home'); return true; }
    return false;
  });
  if (!data) return <Empty text="ড্যাশবোর্ড লোড হচ্ছে…" />;
  const idn = data.identity; const mon = data.monetisation;

  const head = (title: string) => (
    <div className="row" style={{ alignItems: 'center', gap: 8, marginBottom: 4 }}>
      {screen !== 'home' && <button className="fbsheet-x" aria-label="ফিরে যান"
        onClick={() => setScreen('home')}>‹</button>}
      <h2 style={{ margin: 0, fontSize: 21 }}>{title}</h2>
    </div>
  );
  const datePills = (
    <div className="row" style={{ gap: 8, margin: '10px 0' }} role="tablist" aria-label="সময়">
      {([[7, 'শেষ ৭ দিন'], [28, 'শেষ ২৮ দিন'], [90, 'শেষ ৯০ দিন']] as const).map(([d, label]) => (
        <button key={d} role="tab" aria-selected={days === d} onClick={() => setDays(d)} style={{
          border: 0, borderRadius: 999, padding: '8px 16px', fontWeight: 700, cursor: 'pointer',
          background: days === d ? BLUE : 'var(--btn)', color: days === d ? '#fff' : 'var(--text)',
        }}>{label}</button>))}
    </div>
  );

  const checklist = (
    <div>
      {mon.checklist.map((c: any) => (
        <div key={c.key} style={{ padding: '9px 2px', borderBottom: '1px solid var(--fb-line,var(--border))' }}>
          <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <span>{c.ok ? '✅' : c.locked ? '🔒' : '⬜'} {c.label}</span>
            <b style={{ flexShrink: 0 }}>{typeof c.current === 'number'
              ? bnNum(c.current) + (typeof c.target === 'number' && c.target > 0 ? ' / ' + bnNum(c.target) : '')
              : String(c.current)}</b>
          </div>
          {typeof c.target === 'number' && c.target > 0 && (
            <div style={{ height: 8, background: 'var(--btn)', borderRadius: 5, marginTop: 6 }}>
              <div style={{ height: 8, width: c.progress + '%', borderRadius: 5,
                background: c.ok ? '#16a34a' : BLUE }} />
            </div>)}
        </div>))}
    </div>
  );

  if (screen === 'insights') return <div>
    <div className="card">{head('📊 ইনসাইট (Insights)')}{datePills}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {data.metrics.map((m: any) => (
          <div key={m.key} style={{ background: 'var(--btn)', borderRadius: 14, padding: 14 }}>
            <div className="muted" style={{ fontSize: 13.5, fontWeight: 700 }}>{m.label}</div>
            <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.25 }}>{bnNum(m.value)}</div>
            <div style={{ fontSize: 13.5, fontWeight: 700,
              color: m.change_pct === null ? BLUE : m.change_pct >= 0 ? '#16a34a' : '#dc2626' }}>
              {m.change_pct === null ? '🆕 নতুন (আগের সময়ে ০ ছিল)'
                : (m.change_pct >= 0 ? '▲ ' : '▼ ') + bnNum(Math.abs(m.change_pct)) + '% আগের ' + bnNum(days) + ' দিনের তুলনায়'}
            </div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>{m.hint}</div>
          </div>))}
      </div>
    </div>
    <div className="card"><h3 style={{ marginTop: 0 }}>🔥 সেরা কনটেন্ট (শেষ {bnNum(days)} দিন)</h3>
      {data.top_content.length === 0 && <p className="muted">এই সময়ে কোনো পোস্ট নেই — পোস্ট করলে সেরাগুলো এখানে আসবে।</p>}
      {data.top_content.map((p: any) => (
        <button key={p.id} onClick={() => go('post', p.id)} style={{
          display: 'flex', gap: 11, width: '100%', textAlign: 'left', background: 'none', border: 0,
          borderBottom: '1px solid var(--fb-line,var(--border))', color: 'var(--text)',
          padding: '10px 2px', cursor: 'pointer', alignItems: 'center',
        }}>
          {p.media_url && p.media_kind === 'image'
            ? <img loading="lazy" src={p.media_url} alt="" style={{ width: 54, height: 54, borderRadius: 10, objectFit: 'cover', flex: 'none' }} />
            : <span style={{ width: 54, height: 54, borderRadius: 10, background: 'var(--btn)', flex: 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
                {p.type === 'video' || p.type === 'reel' ? '🎬' : p.type === 'news' ? '📰' : '📝'}</span>}
          <span style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</b>
            <span className="muted" style={{ fontSize: 13 }}>
              👁 {bnNum(p.views)} ভিউ · ❤️ {bnNum(p.reactions)} · 💬 {bnNum(p.comments)} · ↗ {bnNum(p.shares)}
            </span>
          </span><span aria-hidden style={{ color: 'var(--muted)', fontSize: 20 }}>›</span>
        </button>))}
    </div>
  </div>;

  if (screen === 'monetisation') return <div>
    <div className="card">{head('💰 আর্নিং (Monetisation)')}
      <div style={{ background: 'var(--btn)', borderRadius: 14, padding: 16, marginTop: 8 }}>
        <div className="muted" style={{ fontWeight: 700, fontSize: 13.5 }}>তোলার মতো ব্যালেন্স</div>
        <div style={{ fontSize: 34, fontWeight: 800 }}>৳{bnNum(mon.payout.balance)}</div>
        <div className="muted" style={{ fontSize: 13.5 }}>
          যাচাই করা মোট আয় ৳{bnNum(mon.payout.verified_total)} · তোলা হয়েছে ৳{bnNum(mon.payout.paid_out)}
          {mon.payout.pending > 0 && <> · অপেক্ষায় ৳{bnNum(mon.payout.pending)}</>}
        </div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{mon.payout.note}</div>
      </div>
      {!mon.payment_configured && <p style={{ fontSize: 14 }}>
        🔒 পেমেন্ট সেটআপ বাকি: টাকা পাঠানোর জন্য bKash/Stripe মার্চেন্ট অ্যাকাউন্ট সার্ভারে
        যুক্ত করতে হবে (config required)। যুক্ত না হওয়া পর্যন্ত কোনো টাকা কাটা বা পাঠানো হবে না।
      </p>}
    </div>
    <div className="card"><h3 style={{ marginTop: 0 }}>আয়ের প্রোগ্রাম</h3>
      {mon.programmes.map((p: any) => (
        <div key={p.key}>
          {toolRow(p.icon, p.status === 'ready' ? '#16a34a' : BLUE, p.name,
            p.desc + ' — ' + p.status_label,
            () => setOpenProg(openProg === p.key ? null : p.key))}
          {openProg === p.key && <div style={{ padding: '4px 2px 10px' }}>
            <b>যোগ্যতার তালিকা</b>{checklist}
          </div>}
        </div>))}
    </div>
    <div className="card"><h3 style={{ marginTop: 0 }}>✅ যোগ্যতার অবস্থা</h3>{checklist}
      {!setupOpen
        ? <button className="fb-bigblue" style={{ borderRadius: 999 }} onClick={() => setSetupOpen(true)}>
            শুরু করুন (Get started)</button>
        : <div>
            <label className="fb-fieldlabel">পেমেন্ট মাধ্যম</label>
            <select value={f.payout_method} onChange={(e) => setF({ ...f, payout_method: e.target.value })}>
              <option value="">পেমেন্ট মাধ্যম বেছে নিন</option>
              <option>বিকাশ (bKash)</option><option>নগদ (Nagad)</option><option>ব্যাংক অ্যাকাউন্ট</option>
            </select>
            <label className="fb-fieldlabel">নম্বর / অ্যাকাউন্ট তথ্য</label>
            <input placeholder="নম্বর / অ্যাকাউন্ট তথ্য" value={f.payout_details}
              onChange={(e) => setF({ ...f, payout_details: e.target.value })} />
            <button className="fb-bigblue" style={{ borderRadius: 999 }} disabled={!f.payout_method}
              onClick={async () => {
                try {
                  const r = await api('/creator/apply', 'POST', f);
                  toast(r.note); setSetupOpen(false); load();
                } catch (e) { errMsg(e); }
              }}>আবেদন জমা দিন</button>
            <p className="muted" style={{ fontSize: 13 }}>
              আবেদন জমা দিলে অ্যাডমিন যাচাই করে অনুমোদন করবেন। পেমেন্ট মাধ্যম যুক্ত না হওয়া
              পর্যন্ত টাকা পাঠানো যাবে না — এটা আগেই জানিয়ে রাখলাম।
            </p>
          </div>}
    </div>
  </div>;

  if (screen === 'content') {
    const labels: [string, string, string][] = [
      ['text', '📝', 'লেখা পোস্ট'], ['photo', '🖼', 'ছবি'], ['video', '🎬', 'ভিডিও'],
      ['reel', '🎞', 'রিলস'], ['news', '📰', 'খবর'], ['story', '⭕', 'স্টোরি'],
    ];
    return <div><div className="card">{head('🗂 কনটেন্ট (Content)')}
      <p className="muted">মোট কনটেন্ট: <b>{bnNum(data.content.total)}</b>টি</p>
      {labels.map(([t, icon, label]) => toolRow(icon, BLUE, label,
        bnNum(data.content.by_type[t] || 0) + 'টি আছে',
        () => go(t === 'reel' ? 'reels' : t === 'video' ? 'watch' : t === 'photo' ? 'photos'
          : t === 'news' ? 'news' : t === 'story' ? 'stories' : 'home')))}
    </div></div>;
  }

  if (screen === 'audience') return <div>
    <div className="card">{head('👥 দর্শক (Audience)')}{datePills}
      <div className="statgrid">
        <div><b>{bnNum(data.audience.followers)}</b><br /><span className="muted">মোট ফলোয়ার</span></div>
        <div><b>{bnNum(data.audience.new_followers)}</b><br /><span className="muted">নতুন ফলোয়ার (শেষ {bnNum(days)} দিন)</span></div>
        {idn.kind === 'profile' && <>
          <div><b>{bnNum(data.audience.friends)}</b><br /><span className="muted">বন্ধু</span></div>
          <div><b>{bnNum(data.audience.following)}</b><br /><span className="muted">ফলো করছেন</span></div>
        </>}
      </div>
    </div>
    <div className="card"><h3 style={{ marginTop: 0 }}>❤️ সবচেয়ে সক্রিয় দর্শক</h3>
      {data.audience.top_engagers.length === 0 &&
        <p className="muted">এই সময়ে কেউ রিঅ্যাক্ট/মন্তব্য করেননি এখনো।</p>}
      {data.audience.top_engagers.map((u: any) => (
        <div key={u.id} className="row" style={{ padding: '7px 0', alignItems: 'center' }}>
          <Avatar user={u} size={38} />
          <b style={{ flex: 1, cursor: 'pointer' }} onClick={() => go('profile', u.id)}>{u.name}</b>
          <span className="muted">{bnNum(u.actions)} বার সক্রিয়</span>
        </div>))}
    </div>
  </div>;

  if (screen === 'community') return <div>
    <div className="card">{head('🤝 কমিউনিটি (Community)')}{datePills}
      <div className="statgrid">
        <div><b>{bnNum(data.community.followers)}</b><br /><span className="muted">ফলোয়ার</span></div>
        <div><b>{bnNum(data.community.reactions)}</b><br /><span className="muted">রিঅ্যাকশন (শেষ {bnNum(days)} দিন)</span></div>
        <div><b>{bnNum(data.community.comments)}</b><br /><span className="muted">মন্তব্য</span></div>
        <div><b>{bnNum(data.community.shares)}</b><br /><span className="muted">শেয়ার</span></div>
      </div>
      <p className="muted">মন্তব্যের উত্তর দিন, পোস্টে ধন্যবাদ জানান — কমিউনিটি এভাবেই বড় হয়।</p>
      <button className="fb-pillbtn primary" style={{ width: '100%' }}
        onClick={() => go('notifications')}>🔔 নোটিফিকেশন দেখুন</button>
    </div>
  </div>;

  /* ---- Dashboard home: identity card + Your tools ---- */
  return <div>
    <div className="card">
      {head('📊 প্রফেশনাল ড্যাশবোর্ড')}
      <div className="row" style={{ alignItems: 'center', gap: 13, marginTop: 8 }}>
        {idn.avatar_url
          ? <img loading="lazy" src={idn.avatar_url} alt="" style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }} />
          : <Avatar user={{ name: idn.name } as any} size={64} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontSize: 19, display: 'block' }}>{idn.name}
            {idn.pro_mode && <span style={{ color: BLUE }} title="প্রফেশনাল মোড"> ⭐</span>}</b>
          <span className="muted" style={{ fontSize: 13.5 }}>
            {idn.username ? '@' + idn.username + ' · ' : ''}{idn.subtitle} · {bnNum(idn.followers)} ফলোয়ার
          </span>
        </div>
      </div>
      {idn.kind === 'profile' && !idn.pro_mode && (
        <p style={{ fontSize: 14 }}>প্রফেশনাল মোড এখন বন্ধ — প্রোফাইলের … বাটন থেকে চালু করলে
          ফলো সুবিধা ও আর্নিংয়ের রাস্তা খুলবে।</p>)}
    </div>
    <div className="card"><h3 style={{ marginTop: 0 }}>আপনার টুলস (Your tools)</h3>
      {toolRow('📊', BLUE, 'ইনসাইট (Insights)',
        'ভিউ ' + bnNum(data.metrics[0].value) + ' · এনগেজমেন্ট ' + bnNum(data.metrics[2].value) + ' (শেষ ' + bnNum(days) + ' দিন)',
        () => setScreen('insights'))}
      {toolRow('💰', '#16a34a', 'আর্নিং (Monetisation)',
        'ব্যালেন্স ৳' + bnNum(mon.payout.balance) + ' · ' + (mon.eligible ? 'যোগ্যতা পূরণ হয়েছে' : 'যোগ্যতা পূরণ বাকি'),
        () => setScreen('monetisation'))}
      {toolRow('🗂', '#7c3aed', 'কনটেন্ট (Content)',
        'মোট ' + bnNum(data.content.total) + 'টি পোস্ট/ভিডিও/রিলস',
        () => setScreen('content'))}
      {toolRow('👥', '#f59e0b', 'দর্শক (Audience)',
        bnNum(data.audience.followers) + ' ফলোয়ার · নতুন ' + bnNum(data.audience.new_followers),
        () => setScreen('audience'))}
      {toolRow('🤝', '#ec4899', 'কমিউনিটি (Community)',
        'মন্তব্য ' + bnNum(data.community.comments) + ' · শেয়ার ' + bnNum(data.community.shares),
        () => setScreen('community'))}
    </div>
  </div>;
}
