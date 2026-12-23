import React, { useEffect, useRef, useState } from 'react';
import { api, uploadFile, fileToDataUrl } from './api';
import { Empty, toast, errMsg } from './components';

// Phase 9: দোকান POS/ডেলিভারি/বাসার সেবা/ফ্রিল্যান্সিং, স্কুল ও MCQ পরীক্ষা,
// টুর্নামেন্ট ও দাবা-লুডু, ওয়াচ পার্টি, মিম-স্টিকার-কোলাজ/দাওয়াত/সার্টিফিকেট,
// ওষুধ-টিকা/ভল্ট/কৃষি/বাজার-সোনা-রেমিট্যান্স/ড্রাইভিং, বংশতালিকা/গ্রাম।
// Backend contract অনুযায়ী; আকার অনিশ্চিত জায়গায় defensive parsing (arr/pick)।
// কোনো ভুয়া ডেটা নয় — খালি থাকলে সৎ খালি অবস্থা।

const bn = (n: any) => Number(n || 0).toLocaleString('bn-BD');
const taka = (n: any) => '৳' + Number(n || 0).toLocaleString('bn-BD', { maximumFractionDigits: 2 });
const dt = (s: any) => {
  if (!s) return '';
  const str = String(s);
  const d = new Date(str.length <= 10 ? str + 'T12:00:00' : str.endsWith('Z') || str.includes('+') ? str : str + 'Z');
  return isNaN(d.getTime()) ? str : d.toLocaleString('bn-BD');
};
const dOnly = (s: any) => {
  if (!s) return '';
  const d = new Date(String(s).slice(0, 10) + 'T12:00:00');
  return isNaN(d.getTime()) ? String(s) : d.toLocaleDateString('bn-BD');
};
const arr = (r: any, ...keys: string[]): any[] => {
  if (Array.isArray(r)) return r;
  for (const k of keys) if (Array.isArray(r?.[k])) return r[k];
  return [];
};
const pick = (x: any, ...keys: string[]) => {
  for (const k of keys) if (x?.[k] !== undefined && x?.[k] !== null && x?.[k] !== '') return x[k];
  return undefined;
};
const parseMaybe = (v: any, fb: any) => {
  if (v === undefined || v === null || v === '') return fb;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return fb; }
};
const isStaff = (me: any) => !!me && me.role !== 'user';
const today = () => new Date().toISOString().slice(0, 10);

function useLoad<T = any>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(!!path);
  const load = () => {
    if (!path) { setData(null); setLoading(false); return; }
    setLoading(true);
    api(path).then((r) => { setData(r); setErr(''); })
      .catch((e: any) => { setData(null); setErr(e?.message || 'লোড করা যায়নি'); })
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, deps);
  return { data, err, loading, load, setData };
}
const LoadErr = ({ err, retry }: { err: string; retry: () => void }) => (
  <div className="card empty">এখন লোড করা যাচ্ছে না ({err})।<br />
    <button className="btn small" style={{ marginTop: 8 }} onClick={retry}>আবার চেষ্টা করুন</button></div>
);
const LoginNote = ({ go, text }: { go: any; text: string }) => (
  <div className="card empty">{text}<br />
    <button className="btn small" style={{ marginTop: 8 }} onClick={() => go('auth')}>লগইন করুন</button></div>
);
function Tabs({ tabs, tab, set }: { tabs: [string, string][]; tab: string; set: (t: string) => void }) {
  return <div className="tabs p9-tabs" role="tablist">{tabs.map(([k, label]) => (
    <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => set(k)}>{label}</button>))}</div>;
}
function Chips({ items, value, set }: { items: [string, string][]; value: string; set: (v: string) => void }) {
  return <div className="chips">{items.map(([k, label]) => (
    <button key={k} className={'chip' + (value === k ? ' active' : '')} onClick={() => set(k)}>{label}</button>))}</div>;
}
// অজানা আকারের object সৎভাবে দেখানো (summary/result ইত্যাদি)
function Entries({ obj, labels }: { obj: any; labels?: Record<string, string> }) {
  if (!obj || typeof obj !== 'object') return null;
  const rows = Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object');
  if (!rows.length) return null;
  return <div className="p9-kv">{rows.map(([k, v]) => (
    <div key={k}><span className="muted">{labels?.[k] || k}: </span><b>{String(v)}</b></div>))}</div>;
}
async function act(fn: () => Promise<any>, msg: string, reload?: () => void) {
  try { const r = await fn(); if (msg) toast(msg); reload?.(); return r; }
  catch (e) { errMsg(e); return null; }
}
function printOnly() {
  document.body.classList.add('p9-printing');
  const off = () => { document.body.classList.remove('p9-printing'); window.removeEventListener('afterprint', off); };
  window.addEventListener('afterprint', off);
  setTimeout(() => window.print(), 60);
  setTimeout(off, 4000);
}

/* ================= 🧾 দোকান ও কাজ ================= */
export function Business9View({ me, go }: any) {
  const [tab, setTab] = useState('pos');
  return <div>
    <div className="card"><h2>🧾 দোকান ও কাজ</h2>
      <p className="muted">দোকানের হিসাব (POS), ডেলিভারি, বাসার সেবা আর ফ্রিল্যান্সিং কাজ — সব এক জায়গায়।</p>
      <Tabs tab={tab} set={setTab} tabs={[
        ['pos', '🧾 দোকান POS'], ['delivery', '🛵 ডেলিভারি'],
        ['home', '🔧 বাসার সেবা'], ['freelance', '💼 ফ্রিল্যান্সিং'],
      ]} />
    </div>
    {tab === 'pos' && <PosTab me={me} go={go} />}
    {tab === 'delivery' && <DeliveryTab me={me} go={go} />}
    {tab === 'home' && <HomeServicesTab me={me} go={go} />}
    {tab === 'freelance' && <FreelanceTab me={me} go={go} />}
  </div>;
}

/* ---- 🧾 POS ---- */
function PosTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad(me ? '/pos' : null, [me?.id]);
  const [pf, setPf] = useState<any>({ name: '', price: '', stock: '', unit: 'টি' });
  const [cart, setCart] = useState<Record<number, number>>({});
  const [cust, setCust] = useState<any>({ customer_name: '', customer_phone: '', paid: '' });
  const [stockEdit, setStockEdit] = useState<Record<number, string>>({});
  const [payAmt, setPayAmt] = useState<Record<number, string>>({});
  const [receipt, setReceipt] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  if (!me) return <LoginNote go={go} text="দোকানের হিসাব রাখতে আগে লগইন করুন।" />;
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const products = arr(data, 'products');
  const sales = arr(data, 'sales');
  const customers = arr(data, 'customers');
  const summary = data?.summary || {};
  const cartItems = products.filter((p: any) => (cart[p.id] || 0) > 0)
    .map((p: any) => ({ p, qty: cart[p.id] }));
  const total = cartItems.reduce((s: number, x: any) => s + Number(x.p.price || 0) * x.qty, 0);
  const paid = Number(cust.paid || 0);
  const dueOf = (s: any) => Number(pick(s, 'due', 'due_amount', 'baki') ??
    (Number(pick(s, 'total', 'total_amount', 'amount') || 0) - Number(pick(s, 'paid', 'paid_amount') || 0)));
  const dues = sales.filter((s: any) => dueOf(s) > 0);
  const saleItems = (s: any) => arr(parseMaybe(pick(s, 'items', 'items_json'), []), 'items');

  const addProduct = async () => {
    if (!pf.name.trim() || !(Number(pf.price) >= 0)) return toast('পণ্যের নাম ও দাম দিন');
    setBusy(true);
    const r = await act(() => api('/pos/products', 'POST', {
      name: pf.name.trim(), price: Number(pf.price), stock: Number(pf.stock || 0), unit: pf.unit || 'টি',
    }), 'পণ্য যোগ হয়েছে ✅', load);
    if (r) setPf({ name: '', price: '', stock: '', unit: 'টি' });
    setBusy(false);
  };
  const checkout = async () => {
    if (!cartItems.length) return toast('কার্টে পণ্য যোগ করুন');
    setBusy(true);
    try {
      const r = await api('/pos/sales', 'POST', {
        customer_name: cust.customer_name.trim(), customer_phone: cust.customer_phone.trim(),
        items: cartItems.map((x: any) => ({ product_id: x.p.id, qty: x.qty })), paid,
      });
      const sale = r?.sale || r;
      setReceipt({ ...sale, items: saleItems(sale).length ? saleItems(sale)
        : cartItems.map((x: any) => ({ name: x.p.name, qty: x.qty, price: x.p.price })),
        total: pick(sale, 'total', 'total_amount') ?? total,
        paid: pick(sale, 'paid', 'paid_amount') ?? paid,
        customer_name: pick(sale, 'customer_name') || cust.customer_name });
      setCart({}); setCust({ customer_name: '', customer_phone: '', paid: '' });
      toast('বিক্রি হয়েছে ✅'); load();
    } catch (e) { errMsg(e); }
    setBusy(false);
  };

  return <div>
    <div className="p9-statgrid">
      {[
        ['📦 পণ্য', pick(summary, 'products', 'product_count', 'total_products') ?? products.length],
        ['🧾 বিক্রি', pick(summary, 'sales', 'sale_count', 'total_sales') ?? sales.length],
        ['💰 মোট বিক্রি', taka(pick(summary, 'revenue', 'total_revenue', 'sales_total', 'total_amount') ??
          sales.reduce((s: number, x: any) => s + Number(pick(x, 'total', 'total_amount') || 0), 0))],
        ['📒 বাকি', taka(pick(summary, 'due', 'total_due', 'due_total') ??
          dues.reduce((s: number, x: any) => s + dueOf(x), 0))],
        ['👥 ক্রেতা', pick(summary, 'customers', 'customer_count') ?? customers.length],
        ['💵 আজকের বিক্রি', taka(pick(summary, 'today_revenue', 'today_sales', 'today_total') ?? 0)],
      ].map(([label, v]: any) => (
        <div key={label} className="card p9-stat"><div className="muted">{label}</div><b>{typeof v === 'number' ? bn(v) : v}</b></div>
      ))}
    </div>

    <div className="card"><h3>➕ নতুন পণ্য</h3>
      <input placeholder="পণ্যের নাম *" value={pf.name} onChange={(e) => setPf({ ...pf, name: e.target.value })} />
      <div className="p9-formgrid">
        <input type="number" min="0" placeholder="দাম (৳) *" value={pf.price} onChange={(e) => setPf({ ...pf, price: e.target.value })} />
        <input type="number" min="0" placeholder="মজুত (stock)" value={pf.stock} onChange={(e) => setPf({ ...pf, stock: e.target.value })} />
        <input placeholder="একক (টি/কেজি)" value={pf.unit} onChange={(e) => setPf({ ...pf, unit: e.target.value })} />
      </div>
      <button className="btn" disabled={busy} onClick={addProduct}>পণ্য যোগ করুন</button>
    </div>

    <div className="card"><h3>🛒 পণ্য ও কার্ট</h3>
      {products.length === 0 && <p className="muted">এখনো কোনো পণ্য নেই — উপরে প্রথম পণ্য যোগ করুন।</p>}
      {products.map((p: any) => (
        <div key={p.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{p.name}</b> <span className="pill">{taka(p.price)}/{p.unit || 'টি'}</span>
            <div className="muted">মজুত: {bn(p.stock)} {p.unit || 'টি'}{Number(p.stock) <= 0 ? ' ⚠️ শেষ' : ''}</div>
            <div className="row">
              <input type="number" min="0" style={{ width: 100 }} placeholder="নতুন মজুত"
                value={stockEdit[p.id] ?? ''} onChange={(e) => setStockEdit({ ...stockEdit, [p.id]: e.target.value })} />
              <button className="btn small grey" onClick={() => {
                const v = stockEdit[p.id]; if (v === undefined || v === '') return toast('মজুতের সংখ্যা লিখুন');
                act(() => api(`/pos/products/${p.id}/stock`, 'POST', { stock: Number(v) }), 'মজুত আপডেট হয়েছে ✅', load);
              }}>মজুত বদলান</button>
            </div>
          </div>
          <div className="p9-qty">
            <button aria-label="কমান" onClick={() => setCart({ ...cart, [p.id]: Math.max(0, (cart[p.id] || 0) - 1) })}>−</button>
            <b>{bn(cart[p.id] || 0)}</b>
            <button aria-label="বাড়ান" onClick={() => setCart({ ...cart, [p.id]: (cart[p.id] || 0) + 1 })}>+</button>
          </div>
        </div>
      ))}
      {cartItems.length > 0 && <>
        <div className="p9-total">
          {cartItems.map((x: any) => <div key={x.p.id} className="p9-row">
            <span style={{ flex: 1 }}>{x.p.name} × {bn(x.qty)}</span><b>{taka(Number(x.p.price) * x.qty)}</b></div>)}
          <div className="p9-row"><span style={{ flex: 1 }}><b>মোট</b></span><b>{taka(total)}</b></div>
          <div className="p9-row"><span style={{ flex: 1 }}>বাকি থাকবে</span><b>{taka(Math.max(0, total - paid))}</b></div>
        </div>
        <input placeholder="ক্রেতার নাম (বাকি হলে লিখুন)" value={cust.customer_name}
          onChange={(e) => setCust({ ...cust, customer_name: e.target.value })} />
        <div className="p9-formgrid">
          <input placeholder="ক্রেতার মোবাইল" inputMode="tel" value={cust.customer_phone}
            onChange={(e) => setCust({ ...cust, customer_phone: e.target.value })} />
          <input type="number" min="0" placeholder="পরিশোধ (৳)" value={cust.paid}
            onChange={(e) => setCust({ ...cust, paid: e.target.value })} />
        </div>
        <button className="btn green" disabled={busy} onClick={checkout}>✅ বিক্রি সম্পন্ন করুন ({taka(total)})</button>
      </>}
    </div>

    {receipt && <div className="card p9-print-target"><h3>🧾 রসিদ</h3>
      <div className="muted">জাগো সীমান্ত — দোকান POS{pick(receipt, 'id') ? ' · রসিদ নং ' + bn(receipt.id) : ''} · {dt(pick(receipt, 'created_at') || new Date().toISOString())}</div>
      {receipt.customer_name && <div>ক্রেতা: <b>{receipt.customer_name}</b>{receipt.customer_phone ? ' · ' + receipt.customer_phone : ''}</div>}
      <div className="tablewrap"><table><thead><tr><th>পণ্য</th><th>পরিমাণ</th><th>দাম</th><th>মোট</th></tr></thead>
        <tbody>{arr(receipt, 'items').map((it: any, i: number) => (
          <tr key={i}><td>{pick(it, 'name', 'product_name') || 'পণ্য'}</td><td>{bn(it.qty)}</td>
            <td>{taka(it.price)}</td><td>{taka(Number(it.price || 0) * Number(it.qty || 0))}</td></tr>))}</tbody></table></div>
      <div className="p9-row"><span style={{ flex: 1 }}>মোট</span><b>{taka(receipt.total)}</b></div>
      <div className="p9-row"><span style={{ flex: 1 }}>পরিশোধ</span><b>{taka(receipt.paid)}</b></div>
      <div className="p9-row"><span style={{ flex: 1 }}>বাকি</span><b>{taka(Math.max(0, Number(receipt.total || 0) - Number(receipt.paid || 0)))}</b></div>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn small" onClick={printOnly}>🖨 রসিদ প্রিন্ট করুন</button>
        <button className="btn small grey" onClick={() => setReceipt(null)}>বন্ধ করুন</button>
      </div>
    </div>}

    <div className="card"><h3>📒 বাকি খাতা ({bn(dues.length)})</h3>
      {dues.length === 0 && <p className="muted">কারো বাকি নেই। 🎉</p>}
      {dues.map((s: any) => (
        <div key={s.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{pick(s, 'customer_name', 'name') || 'ক্রেতা'}</b>
            {s.customer_phone ? <span className="muted"> · {s.customer_phone}</span> : null}
            <div className="muted">{dt(s.created_at)} · মোট {taka(pick(s, 'total', 'total_amount'))} · দিয়েছেন {taka(pick(s, 'paid', 'paid_amount'))}</div>
            <div>বাকি: <b>{taka(dueOf(s))}</b></div>
          </div>
          <div className="row">
            <input type="number" min="0" style={{ width: 100 }} placeholder="টাকা"
              value={payAmt[s.id] ?? ''} onChange={(e) => setPayAmt({ ...payAmt, [s.id]: e.target.value })} />
            <button className="btn small green" onClick={() => {
              const v = Number(payAmt[s.id]); if (!(v > 0)) return toast('টাকার পরিমাণ লিখুন');
              act(() => api(`/pos/sales/${s.id}/pay`, 'POST', { amount: v }), 'বাকি পরিশোধ হয়েছে ✅', load);
            }}>পরিশোধ</button>
          </div>
        </div>
      ))}
    </div>

    <div className="card"><h3>🧾 বিক্রির তালিকা ({bn(sales.length)})</h3>
      {sales.length === 0 && <p className="muted">এখনো কোনো বিক্রি হয়নি।</p>}
      {sales.map((s: any) => (
        <div key={s.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{pick(s, 'customer_name', 'name') || 'নগদ বিক্রি'}</b>
            <div className="muted">{dt(s.created_at)}
              {saleItems(s).length ? ' · ' + saleItems(s).map((it: any) =>
                `${pick(it, 'name', 'product_name') || 'পণ্য'}×${bn(it.qty)}`).join(', ') : ''}</div>
          </div>
          <div style={{ textAlign: 'right' }}><b>{taka(pick(s, 'total', 'total_amount'))}</b>
            <div className="muted">দিয়েছেন {taka(pick(s, 'paid', 'paid_amount'))}
              {dueOf(s) > 0 ? ' · বাকি ' + taka(dueOf(s)) : ' · পরিশোধিত ✅'}</div></div>
          <button className="btn small grey" onClick={() => setReceipt({
            ...s, items: saleItems(s), total: pick(s, 'total', 'total_amount'),
            paid: pick(s, 'paid', 'paid_amount') })}>রসিদ</button>
        </div>
      ))}
      {customers.length > 0 && <><h3 style={{ marginTop: 14 }}>👥 ক্রেতা</h3>
        {customers.map((c: any, i: number) => (
          <div key={c.id ?? i} className="p9-row"><span style={{ flex: 1 }}>
            <b>{pick(c, 'name', 'customer_name')}</b>{c.phone || c.customer_phone ? <span className="muted"> · {c.phone || c.customer_phone}</span> : null}</span>
            {pick(c, 'due', 'total_due') !== undefined && <span>বাকি {taka(pick(c, 'due', 'total_due'))}</span>}</div>))}</>}
    </div>
  </div>;
}

/* ---- 🛵 ডেলিভারি ---- */
const DELIVERY_STATUS: Record<string, string> = {
  pending: '⏳ অপেক্ষায়', claimed: '🙋 রাইডার নিয়েছেন', assigned: '🛵 রাইডার দেওয়া হয়েছে',
  picked_up: '📦 তোলা হয়েছে', on_the_way: '🛵 পথে আছে', delivered: '✅ পৌঁছেছে',
  cancelled: '❌ বাতিল', canceled: '❌ বাতিল',
};
function DeliveryTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad(me ? '/delivery' : null, [me?.id]);
  const [f, setF] = useState<any>({ title: '', from_area: '', to_area: '', receiver_name: '', receiver_phone: '', charge: '', note: '' });
  const [rf, setRf] = useState<any>({ area: '', phone: '', vehicle: '' });
  const [code, setCode] = useState('');
  const [tracked, setTracked] = useState<any>(null);
  const [created, setCreated] = useState('');
  const [assign, setAssign] = useState<Record<number, string>>({});
  const track = async (c?: string) => {
    const v = (c ?? code).trim(); if (!v) return toast('ট্র্যাকিং কোড লিখুন');
    try { setTracked(await api('/delivery/track/' + encodeURIComponent(v))); }
    catch (e) { setTracked(null); errMsg(e); }
  };
  const trackBox = <div className="card"><h3>🔎 পার্সেল ট্র্যাক করুন</h3>
    <div className="row">
      <input style={{ flex: 1 }} placeholder="ট্র্যাকিং কোড লিখুন" value={code}
        onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && track()} />
      <button className="btn" onClick={() => track()}>খুঁজুন</button>
    </div>
    {tracked && (() => { const o = tracked.order || tracked; return <div style={{ marginTop: 8 }}>
      <b>{pick(o, 'title', 'item') || 'পার্সেল'}</b>{' '}
      <span className="pill">{DELIVERY_STATUS[o.status] || o.status || ''}</span>
      <div className="muted">{pick(o, 'from_area') || ''} → {pick(o, 'to_area') || ''}
        {pick(o, 'rider_name') ? ' · রাইডার: ' + o.rider_name : ''} · {dt(o.created_at)}</div>
      <Entries obj={o} labels={{ tracking_code: 'ট্র্যাকিং কোড', charge: 'চার্জ (৳)' }} />
    </div>; })()}
  </div>;
  if (!me) return <div>{trackBox}<LoginNote go={go} text="ডেলিভারি অর্ডার করতে বা রাইডার হতে লগইন করুন। ট্র্যাকিং সবার জন্য খোলা।" /></div>;
  if (loading && !data) return <div>{trackBox}<Empty text="লোড হচ্ছে…" /></div>;
  if (err && !data) return <div>{trackBox}<LoadErr err={err} retry={load} /></div>;
  const orders = arr(data, 'orders');
  const riders = arr(data, 'riders');
  const myRider = data?.my_rider || null;
  const mine = (o: any) => Number(pick(o, 'user_id', 'customer_id', 'created_by')) === me.id;
  const myRide = (o: any) => myRider && Number(pick(o, 'rider_id')) === Number(myRider.id);

  return <div>
    {trackBox}
    <div className="card"><h3>📦 নতুন ডেলিভারি অর্ডার</h3>
      <input placeholder="কী পাঠাবেন? (শিরোনাম) *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="p9-formgrid">
        <input placeholder="কোথা থেকে (এলাকা)" value={f.from_area} onChange={(e) => setF({ ...f, from_area: e.target.value })} />
        <input placeholder="কোথায় যাবে (এলাকা)" value={f.to_area} onChange={(e) => setF({ ...f, to_area: e.target.value })} />
        <input placeholder="গ্রহীতার নাম" value={f.receiver_name} onChange={(e) => setF({ ...f, receiver_name: e.target.value })} />
        <input placeholder="গ্রহীতার মোবাইল" inputMode="tel" value={f.receiver_phone} onChange={(e) => setF({ ...f, receiver_phone: e.target.value })} />
        <input type="number" min="0" placeholder="ডেলিভারি চার্জ (৳)" value={f.charge} onChange={(e) => setF({ ...f, charge: e.target.value })} />
      </div>
      <textarea placeholder="নোট (ঠিকানা ইত্যাদি)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      <button className="btn green" onClick={async () => {
        if (!f.title.trim()) return toast('কী পাঠাবেন লিখুন');
        const r = await act(() => api('/delivery/orders', 'POST', { ...f, title: f.title.trim(), charge: Number(f.charge || 0) }),
          'অর্ডার হয়েছে ✅', load);
        const c = pick(r?.order || r, 'tracking_code', 'code');
        if (c) { setCreated(String(c)); setCode(String(c)); }
        if (r) setF({ title: '', from_area: '', to_area: '', receiver_name: '', receiver_phone: '', charge: '', note: '' });
      }}>অর্ডার করুন</button>
      {created && <div className="p9-note" style={{ marginTop: 10 }}>✅ আপনার ট্র্যাকিং কোড: <b>{created}</b>{' '}
        <button className="btn small grey" onClick={() => navigator.clipboard?.writeText(created).then(() => toast('কপি হয়েছে ✅'))}>কপি</button>
        <div className="muted">গ্রহীতাকে এই কোড দিলে তিনি উপরে ট্র্যাক করতে পারবেন।</div></div>}
    </div>

    <div className="card"><h3>🛵 রাইডার</h3>
      {myRider ? <p>✅ আপনি রাইডার হিসেবে আছেন — এলাকা: <b>{myRider.area || '—'}</b>
        {myRider.vehicle ? ' · ' + myRider.vehicle : ''}{myRider.phone ? ' · ' + myRider.phone : ''}</p>
        : <>
          <div className="p9-formgrid">
            <input placeholder="আপনার এলাকা" value={rf.area} onChange={(e) => setRf({ ...rf, area: e.target.value })} />
            <input placeholder="মোবাইল নম্বর" inputMode="tel" value={rf.phone} onChange={(e) => setRf({ ...rf, phone: e.target.value })} />
            <input placeholder="বাহন (মোটরসাইকেল/সাইকেল)" value={rf.vehicle} onChange={(e) => setRf({ ...rf, vehicle: e.target.value })} />
          </div>
          <button className="btn" onClick={() => act(() => api('/delivery/rider', 'POST', rf), 'রাইডার হিসেবে যোগ হয়েছেন ✅', load)}>রাইডার হোন</button>
        </>}
      {riders.length > 0 && <><h3 style={{ marginTop: 12 }}>রাইডার তালিকা ({bn(riders.length)})</h3>
        {riders.map((r: any) => <div key={r.id} className="p9-row">
          <span style={{ flex: 1 }}>🛵 <b>{pick(r, 'name', 'rider_name') || 'রাইডার'}</b>
            <span className="muted"> · {r.area || ''}{r.vehicle ? ' · ' + r.vehicle : ''}</span></span>
          {r.phone && <a className="btn small grey" href={'tel:' + r.phone}>📞 কল</a>}</div>)}</>}
    </div>

    <div className="card"><h3>📋 ডেলিভারি অর্ডার ({bn(orders.length)})</h3>
      {orders.length === 0 && <p className="muted">এখনো কোনো অর্ডার নেই।</p>}
      {orders.map((o: any) => (
        <div key={o.id} className="p9-item">
          <b>{pick(o, 'title', 'item') || 'পার্সেল'}</b>{' '}
          <span className="pill">{DELIVERY_STATUS[o.status] || o.status || ''}</span>
          {mine(o) && <span className="pill">আমার অর্ডার</span>}
          {myRide(o) && <span className="pill">আমি রাইডার</span>}
          <div className="muted">{pick(o, 'from_area') || '?'} → {pick(o, 'to_area') || '?'}
            {pick(o, 'receiver_name') ? ' · গ্রহীতা: ' + o.receiver_name : ''}
            {pick(o, 'charge') !== undefined ? ' · চার্জ ' + taka(o.charge) : ''} · {dt(o.created_at)}</div>
          {pick(o, 'tracking_code', 'code') && <div className="muted">ট্র্যাকিং কোড: <b>{pick(o, 'tracking_code', 'code')}</b></div>}
          {o.note && <div className="muted">{o.note}</div>}
          <div className="row" style={{ marginTop: 6 }}>
            {myRider && !pick(o, 'rider_id') && o.status !== 'delivered' && o.status !== 'cancelled' &&
              <button className="btn small green" onClick={() => act(() => api(`/delivery/orders/${o.id}/claim`, 'POST', {}), 'অর্ডারটি নিয়েছেন ✅', load)}>🙋 আমি নেব</button>}
            {riders.length > 0 && (mine(o) || isStaff(me)) && o.status !== 'delivered' && <>
              <select style={{ width: 'auto', flex: '1 1 140px' }} value={assign[o.id] ?? ''}
                onChange={(e) => setAssign({ ...assign, [o.id]: e.target.value })}>
                <option value="">রাইডার বাছুন…</option>
                {riders.map((r: any) => <option key={r.id} value={r.id}>{pick(r, 'name', 'rider_name') || 'রাইডার'} ({r.area || ''})</option>)}
              </select>
              <button className="btn small" onClick={() => {
                if (!assign[o.id]) return toast('রাইডার বাছুন');
                act(() => api(`/delivery/orders/${o.id}/assign`, 'POST', { rider_id: Number(assign[o.id]) }), 'রাইডার দেওয়া হয়েছে ✅', load);
              }}>রাইডার দিন</button></>}
            {(myRide(o) || mine(o) || isStaff(me)) && o.status !== 'delivered' && o.status !== 'cancelled' &&
              [['picked_up', '📦 তুলেছি'], ['on_the_way', '🛵 পথে আছি'], ['delivered', '✅ পৌঁছেছে'], ['cancelled', '❌ বাতিল']]
                .filter(([s]) => s !== o.status).map(([s, label]) => (
                  <button key={s} className="btn small grey" onClick={() =>
                    act(() => api(`/delivery/orders/${o.id}/status`, 'POST', { status: s }), 'অবস্থা আপডেট হয়েছে ✅', load)}>{label}</button>))}
          </div>
        </div>
      ))}
    </div>
  </div>;
}

/* ---- 🔧 বাসার সেবা ---- */
const HOME_CATS: [string, string][] = [
  ['', 'সব'], ['plumber', '🔧 প্লাম্বার'], ['electrician', '💡 ইলেকট্রিশিয়ান'],
  ['cleaning', '🧹 পরিষ্কার'], ['ac', '❄️ এসি মেরামত'], ['carpenter', '🪚 কাঠমিস্ত্রি'],
  ['painter', '🎨 রংমিস্ত্রি'], ['maid', '🏠 গৃহকর্মী'], ['other', '🛠 অন্যান্য'],
];
const BOOKING_STATUS: Record<string, string> = {
  pending: '⏳ অপেক্ষায়', confirmed: '✅ নিশ্চিত', accepted: '✅ গৃহীত',
  completed: '🎉 সম্পন্ন', cancelled: '❌ বাতিল', canceled: '❌ বাতিল', rejected: '❌ ফিরিয়ে দেওয়া',
};
function HomeServicesTab({ me, go }: any) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const path = '/home-services?q=' + encodeURIComponent(q) + '&cat=' + encodeURIComponent(cat);
  const { data, err, loading, load } = useLoad(path, [cat]);
  const [pf, setPf] = useState<any>({ name: '', category: 'plumber', area: '', phone: '', price: '', description: '' });
  const [sel, setSel] = useState<any>(null);
  const [bf, setBf] = useState<any>({ date: today(), details: '', address: '', phone: '' });
  const [review, setReview] = useState<Record<number, any>>({});
  const providers = arr(data, 'providers');
  const bookings = arr(data, 'my_bookings', 'bookings');
  return <div>
    <div className="card"><h3>🔧 সেবাদাতা খুঁজুন</h3>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="নাম/এলাকা দিয়ে খুঁজুন" value={q}
          onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
        <button className="btn" onClick={load}>খুঁজুন</button>
      </div>
      <Chips items={HOME_CATS} value={cat} set={setCat} />
      {loading && !data && <p className="muted">লোড হচ্ছে…</p>}
      {err && !data && <LoadErr err={err} retry={load} />}
      {data && providers.length === 0 && <p className="muted">এই খোঁজে কোনো সেবাদাতা পাওয়া যায়নি।</p>}
      {providers.map((p: any) => (
        <div key={p.id} className="p9-item">
          <b>{pick(p, 'name', 'provider_name') || 'সেবাদাতা'}</b>{' '}
          <span className="pill">{HOME_CATS.find(([k]) => k === p.category)?.[1] || p.category || 'সেবা'}</span>
          {pick(p, 'rating', 'avg_rating') !== undefined && Number(pick(p, 'rating', 'avg_rating')) > 0 &&
            <span className="pill">⭐ {Number(pick(p, 'rating', 'avg_rating')).toFixed(1)}</span>}
          <div className="muted">📍 {p.area || '—'}{pick(p, 'price', 'charge') !== undefined ? ' · ' + taka(pick(p, 'price', 'charge')) + ' থেকে' : ''}</div>
          {p.description && <div>{p.description}</div>}
          <div className="row" style={{ marginTop: 6 }}>
            {p.phone && <a className="btn small grey" href={'tel:' + p.phone}>📞 কল করুন</a>}
            <button className="btn small green" onClick={() => me ? setSel(sel?.id === p.id ? null : p) : go('auth')}>📅 বুকিং করুন</button>
          </div>
          {sel?.id === p.id && <div style={{ marginTop: 8 }}>
            <div className="p9-formgrid">
              <label>তারিখ<input type="date" value={bf.date} onChange={(e) => setBf({ ...bf, date: e.target.value })} /></label>
              <input placeholder="আপনার মোবাইল" inputMode="tel" value={bf.phone} onChange={(e) => setBf({ ...bf, phone: e.target.value })} />
            </div>
            <input placeholder="আপনার ঠিকানা" value={bf.address} onChange={(e) => setBf({ ...bf, address: e.target.value })} />
            <textarea placeholder="কী কাজ করাতে চান, বিস্তারিত লিখুন" value={bf.details} onChange={(e) => setBf({ ...bf, details: e.target.value })} />
            <button className="btn" onClick={async () => {
              const r = await act(() => api('/home-services/bookings', 'POST', { provider_id: p.id, ...bf }),
                'বুকিং হয়েছে ✅ সেবাদাতা যোগাযোগ করবেন', load);
              if (r) { setSel(null); setBf({ date: today(), details: '', address: '', phone: '' }); }
            }}>বুকিং নিশ্চিত করুন</button>
          </div>}
        </div>
      ))}
    </div>

    {me && bookings.length > 0 && <div className="card"><h3>📅 আমার বুকিং ({bn(bookings.length)})</h3>
      {bookings.map((b: any) => {
        const rv = review[b.id] || { rating: 5, text: '' };
        return <div key={b.id} className="p9-item">
          <b>{pick(b, 'provider_name', 'name') || 'বুকিং'}</b>{' '}
          <span className="pill">{BOOKING_STATUS[b.status] || b.status || ''}</span>
          <div className="muted">📅 {dOnly(b.date)}{b.address ? ' · ' + b.address : ''}</div>
          {b.details && <div>{b.details}</div>}
          {pick(b, 'my_rating', 'rating') !== undefined && b.review_text &&
            <div className="muted">আপনার রিভিউ: ⭐{bn(pick(b, 'my_rating', 'rating'))} {b.review_text}</div>}
          <div className="row" style={{ marginTop: 6 }}>
            {['pending', 'confirmed', 'accepted'].includes(b.status) && <>
              <button className="btn small grey" onClick={() =>
                act(() => api(`/home-services/bookings/${b.id}/status`, 'POST', { status: 'completed' }), 'সম্পন্ন হিসেবে দেওয়া হয়েছে ✅', load)}>🎉 কাজ শেষ</button>
              <button className="btn small grey" onClick={() => {
                if (confirm('বুকিং বাতিল করবেন?'))
                  act(() => api(`/home-services/bookings/${b.id}/status`, 'POST', { status: 'cancelled' }), 'বুকিং বাতিল হয়েছে', load);
              }}>❌ বাতিল</button></>}
          </div>
          {b.status === 'completed' && <div style={{ marginTop: 8 }}>
            <div className="row" role="radiogroup" aria-label="রেটিং">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} className="p9-star" aria-label={n + ' তারা'}
                  onClick={() => setReview({ ...review, [b.id]: { ...rv, rating: n } })}>{n <= rv.rating ? '⭐' : '☆'}</button>))}
            </div>
            <input placeholder="রিভিউ লিখুন" value={rv.text}
              onChange={(e) => setReview({ ...review, [b.id]: { ...rv, text: e.target.value } })} />
            <button className="btn small" onClick={() =>
              act(() => api(`/home-services/bookings/${b.id}/review`, 'POST', { rating: rv.rating, text: rv.text }),
                'রিভিউ দেওয়া হয়েছে ⭐', load)}>রিভিউ পাঠান</button>
          </div>}
        </div>;
      })}
    </div>}

    <div className="card"><h3>🛠 সেবাদাতা হিসেবে যোগ দিন</h3>
      {!me ? <p className="muted">যোগ দিতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        <input placeholder="আপনার/প্রতিষ্ঠানের নাম" value={pf.name} onChange={(e) => setPf({ ...pf, name: e.target.value })} />
        <div className="p9-formgrid">
          <select value={pf.category} onChange={(e) => setPf({ ...pf, category: e.target.value })}>
            {HOME_CATS.filter(([k]) => k).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <input placeholder="এলাকা" value={pf.area} onChange={(e) => setPf({ ...pf, area: e.target.value })} />
          <input placeholder="মোবাইল" inputMode="tel" value={pf.phone} onChange={(e) => setPf({ ...pf, phone: e.target.value })} />
          <input type="number" min="0" placeholder="শুরুর চার্জ (৳)" value={pf.price} onChange={(e) => setPf({ ...pf, price: e.target.value })} />
        </div>
        <textarea placeholder="আপনার কাজ সম্পর্কে লিখুন" value={pf.description} onChange={(e) => setPf({ ...pf, description: e.target.value })} />
        <button className="btn green" onClick={async () => {
          const r = await act(() => api('/home-services/providers', 'POST', { ...pf, price: Number(pf.price || 0) }),
            'সেবাদাতা হিসেবে যোগ হয়েছেন ✅', load);
          if (r) setPf({ name: '', category: 'plumber', area: '', phone: '', price: '', description: '' });
        }}>যোগ দিন</button>
      </>}
    </div>
  </div>;
}

/* ---- 💼 ফ্রিল্যান্সিং ---- */
const GIG_STATUS: Record<string, string> = {
  open: '🟢 খোলা', in_progress: '🔄 চলমান', submitted: '📤 জমা দেওয়া',
  completed: '🎉 সম্পন্ন', cancelled: '❌ বাতিল', closed: '🔒 বন্ধ',
  pending: '⏳ অপেক্ষায়', accepted: '✅ গৃহীত', rejected: '❌ ফিরিয়ে দেওয়া',
};
function FreelanceTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/freelance', []);
  const [f, setF] = useState<any>({ title: '', category: '', budget: '', deadline: '', description: '' });
  const [sel, setSel] = useState<number | null>(null);
  const [prop, setProp] = useState<any>({ message: '', price: '', days: '' });
  const [submitNote, setSubmitNote] = useState<Record<number, string>>({});
  const gigs = arr(data, 'gigs');
  const myProps = arr(data, 'my_proposals', 'proposals');
  const myGigIds = new Set(myProps.filter((p: any) => p.status === 'accepted')
    .map((p: any) => Number(pick(p, 'gig_id'))));
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  return <div>
    <div className="p9-note">💳 টাকা পরিশোধের ব্যবস্থা (পেমেন্ট) এখনো চালু হয়নি — মার্চেন্ট অ্যাকাউন্ট/KYC সেটআপ লাগবে (config-required)।
      এখন কাজ পোস্ট ও প্রস্তাব দেওয়া যাবে; টাকা লেনদেন নিজেদের মধ্যে বুঝে করুন, অগ্রিম টাকা পাঠাতে সতর্ক থাকুন।</div>
    <div className="card"><h3>💼 কাজের তালিকা ({bn(gigs.length)})</h3>
      {gigs.length === 0 && <p className="muted">এখনো কোনো কাজ পোস্ট হয়নি।</p>}
      {gigs.map((g: any) => {
        const mine = me && Number(pick(g, 'user_id', 'owner_id', 'created_by')) === me.id;
        const proposals = arr(g, 'proposals');
        return <div key={g.id} className="p9-item">
          <b>{g.title}</b> <span className="pill">{GIG_STATUS[g.status] || g.status || 'খোলা'}</span>
          {g.category && <span className="pill">{g.category}</span>}
          <div className="muted">বাজেট: <b>{taka(pick(g, 'budget', 'price'))}</b>
            {pick(g, 'owner_name', 'poster_name', 'name') ? ' · ' + pick(g, 'owner_name', 'poster_name', 'name') : ''}
            {g.deadline ? ' · শেষ তারিখ ' + dOnly(g.deadline) : ''} · {dt(g.created_at)}</div>
          {g.description && <div style={{ whiteSpace: 'pre-wrap' }}>{g.description}</div>}
          <div className="row" style={{ marginTop: 6 }}>
            {!mine && <button className="btn small green" onClick={() => me ? setSel(sel === g.id ? null : g.id) : go('auth')}>✋ প্রস্তাব দিন</button>}
            {(myGigIds.has(g.id) || mine) && g.status !== 'completed' && <>
              <input style={{ flex: '1 1 160px' }} placeholder="জমা দেওয়ার নোট/লিংক"
                value={submitNote[g.id] || ''} onChange={(e) => setSubmitNote({ ...submitNote, [g.id]: e.target.value })} />
              <button className="btn small" onClick={() =>
                act(() => api(`/freelance/gigs/${g.id}/submit`, 'POST', { note: submitNote[g.id] || '', link: submitNote[g.id] || '' }),
                  'কাজ জমা দেওয়া হয়েছে 📤', load)}>📤 কাজ জমা দিন</button></>}
            {mine && g.status !== 'completed' &&
              <button className="btn small grey" onClick={() => {
                if (confirm('কাজটি সম্পন্ন হিসেবে দেবেন?'))
                  act(() => api(`/freelance/gigs/${g.id}/complete`, 'POST', {}), 'কাজ সম্পন্ন 🎉', load);
              }}>🎉 সম্পন্ন করুন</button>}
          </div>
          {sel === g.id && <div style={{ marginTop: 8 }}>
            <textarea placeholder="কেন আপনাকেই কাজটি দেওয়া উচিত, লিখুন" value={prop.message}
              onChange={(e) => setProp({ ...prop, message: e.target.value })} />
            <div className="p9-formgrid">
              <input type="number" min="0" placeholder="আপনার দাম (৳)" value={prop.price}
                onChange={(e) => setProp({ ...prop, price: e.target.value })} />
              <input type="number" min="1" placeholder="কত দিন লাগবে" value={prop.days}
                onChange={(e) => setProp({ ...prop, days: e.target.value })} />
            </div>
            <button className="btn" onClick={async () => {
              const r = await act(() => api(`/freelance/gigs/${g.id}/proposals`, 'POST', {
                message: prop.message, price: Number(prop.price || 0), budget: Number(prop.price || 0),
                days: Number(prop.days || 0), duration_days: Number(prop.days || 0),
              }), 'প্রস্তাব পাঠানো হয়েছে ✅', load);
              if (r) { setSel(null); setProp({ message: '', price: '', days: '' }); }
            }}>প্রস্তাব পাঠান</button>
          </div>}
          {mine && proposals.length > 0 && <div style={{ marginTop: 8 }}>
            <b>প্রাপ্ত প্রস্তাব ({bn(proposals.length)})</b>
            {proposals.map((p: any) => <div key={p.id} className="p9-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{pick(p, 'name', 'freelancer_name', 'user_name') || 'ফ্রিল্যান্সার'}</b>{' '}
                <span className="pill">{GIG_STATUS[p.status] || p.status || ''}</span>
                <div className="muted">{taka(pick(p, 'price', 'budget'))}
                  {pick(p, 'days', 'duration_days') ? ' · ' + bn(pick(p, 'days', 'duration_days')) + ' দিন' : ''}</div>
                {p.message && <div>{p.message}</div>}
              </div>
              {(!p.status || p.status === 'pending') && <div className="row">
                <button className="btn small green" onClick={() =>
                  act(() => api(`/freelance/proposals/${p.id}/status`, 'POST', { status: 'accepted' }), 'প্রস্তাব গৃহীত ✅', load)}>✅ নিন</button>
                <button className="btn small grey" onClick={() =>
                  act(() => api(`/freelance/proposals/${p.id}/status`, 'POST', { status: 'rejected' }), 'প্রস্তাব ফিরিয়ে দেওয়া হয়েছে', load)}>❌ না</button>
              </div>}
            </div>)}
          </div>}
        </div>;
      })}
    </div>
    {me && myProps.length > 0 && <div className="card"><h3>✋ আমার প্রস্তাব ({bn(myProps.length)})</h3>
      {myProps.map((p: any) => <div key={p.id} className="p9-row">
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{pick(p, 'gig_title', 'title') || 'কাজ #' + bn(pick(p, 'gig_id'))}</b>{' '}
          <span className="pill">{GIG_STATUS[p.status] || p.status || ''}</span>
          <div className="muted">{taka(pick(p, 'price', 'budget'))} · {dt(p.created_at)}</div>
          {p.message && <div>{p.message}</div>}
        </div></div>)}
    </div>}
    <div className="card"><h3>➕ কাজ পোস্ট করুন</h3>
      {!me ? <p className="muted">কাজ পোস্ট করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        <input placeholder="কাজের শিরোনাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="p9-formgrid">
          <input placeholder="বিভাগ (ডিজাইন/লেখা/ভিডিও…)" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
          <input type="number" min="0" placeholder="বাজেট (৳)" value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} />
          <label>শেষ তারিখ<input type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></label>
        </div>
        <textarea placeholder="কাজের বিস্তারিত বিবরণ" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <button className="btn green" onClick={async () => {
          if (!f.title.trim()) return toast('কাজের শিরোনাম লিখুন');
          const r = await act(() => api('/freelance/gigs', 'POST', { ...f, title: f.title.trim(), budget: Number(f.budget || 0) }),
            'কাজ পোস্ট হয়েছে ✅', load);
          if (r) setF({ title: '', category: '', budget: '', deadline: '', description: '' });
        }}>কাজ পোস্ট করুন</button>
      </>}
    </div>
  </div>;
}

/* ================= 🏫 স্কুল ও পরীক্ষা ================= */
export function SchoolExamView({ me, go }: any) {
  const [tab, setTab] = useState('school');
  return <div>
    <div className="card"><h2>🏫 স্কুল ও পরীক্ষা</h2>
      <p className="muted">স্কুল-মাদ্রাসার ক্লাস, ছাত্র, হাজিরা, ফলাফল ও ফি — আর সময় ধরে অনলাইন MCQ পরীক্ষা।</p>
      <Tabs tab={tab} set={setTab} tabs={[['school', '🏫 স্কুল-মাদ্রাসা'], ['mcq', '📝 অনলাইন পরীক্ষা MCQ']]} />
    </div>
    {tab === 'school' && <SchoolTab me={me} go={go} />}
    {tab === 'mcq' && <McqTab me={me} go={go} />}
  </div>;
}

function SchoolTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/school', []);
  const [f, setF] = useState<any>({ name: '', type: 'school', area: '', address: '', phone: '' });
  const [selId, setSelId] = useState<number | null>(null);
  const institutions = arr(data, 'institutions');
  const mine = arr(data, 'mine', 'my_institutions');
  const mineIds = new Set(mine.map((x: any) => Number(x.id)));
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  return <div>
    <div className="card"><h3>🏫 প্রতিষ্ঠান ({bn(institutions.length)})</h3>
      {institutions.length === 0 && <p className="muted">এখনো কোনো স্কুল/মাদ্রাসা যোগ হয়নি।</p>}
      {institutions.map((x: any) => (
        <div key={x.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{x.name}</b>{' '}
            <span className="pill">{x.type === 'madrasa' ? '🕌 মাদ্রাসা' : x.type === 'college' ? '🎓 কলেজ' : '🏫 স্কুল'}</span>
            {mineIds.has(Number(x.id)) && <span className="pill">আমার প্রতিষ্ঠান</span>}
            <div className="muted">📍 {pick(x, 'area', 'address') || '—'}
              {pick(x, 'student_count', 'students') !== undefined && typeof pick(x, 'student_count', 'students') === 'number'
                ? ' · ছাত্র ' + bn(pick(x, 'student_count', 'students')) + ' জন' : ''}</div>
          </div>
          <button className="btn small" onClick={() => setSelId(selId === x.id ? null : x.id)}>
            {selId === x.id ? 'বন্ধ করুন' : 'খুলুন'}</button>
        </div>
      ))}
    </div>
    {selId !== null && <SchoolDetail key={selId} id={selId} me={me} go={go}
      canManage={mineIds.has(Number(selId))} />}
    <div className="card"><h3>➕ প্রতিষ্ঠান যোগ করুন</h3>
      {!me ? <p className="muted">যোগ করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        <input placeholder="প্রতিষ্ঠানের নাম *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="p9-formgrid">
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option value="school">🏫 স্কুল</option><option value="madrasa">🕌 মাদ্রাসা</option>
            <option value="college">🎓 কলেজ</option><option value="other">অন্যান্য</option>
          </select>
          <input placeholder="এলাকা" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
          <input placeholder="মোবাইল" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </div>
        <input placeholder="ঠিকানা" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <button className="btn green" onClick={async () => {
          if (!f.name.trim()) return toast('প্রতিষ্ঠানের নাম লিখুন');
          const r = await act(() => api('/school/institutions', 'POST', { ...f, name: f.name.trim() }),
            'প্রতিষ্ঠান যোগ হয়েছে ✅', load);
          if (r) { setF({ name: '', type: 'school', area: '', address: '', phone: '' });
            const nid = pick(r?.institution || r, 'id'); if (nid) setSelId(Number(nid)); }
        }}>যোগ করুন</button>
      </>}
    </div>
  </div>;
}

function SchoolDetail({ id, me, go, canManage }: any) {
  const { data, err, loading, load } = useLoad('/school/institutions/' + id, [id]);
  const [section, setSection] = useState('students');
  const [cf, setCf] = useState<any>({ name: '', section: '' });
  const [sf, setSf] = useState<any>({ name: '', class_id: '', roll: '', guardian_phone: '' });
  const [attDate, setAttDate] = useState(today());
  const [present, setPresent] = useState<Record<number, boolean>>({});
  const [rf, setRf] = useState<any>({ student_id: '', subject: '', exam: '', marks: '', total_marks: 100 });
  const [ff, setFf] = useState<any>({ student_id: '', amount: '', month: '', note: '' });
  if (loading && !data) return <Empty text="প্রতিষ্ঠান লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const inst = data?.institution || data || {};
  const classes = arr(data, 'classes') .length ? arr(data, 'classes') : arr(inst, 'classes');
  const students = arr(data, 'students').length ? arr(data, 'students') : arr(inst, 'students');
  const attendance = arr(data, 'attendance');
  const results = arr(data, 'results');
  const fees = arr(data, 'fees');
  const summary = data?.summary || inst?.summary || {};
  const className = (cid: any) => classes.find((c: any) => Number(c.id) === Number(cid))?.name || '';
  const studentName = (sid: any) => students.find((s: any) => Number(s.id) === Number(sid))?.name || '';
  const base = '/school/institutions/' + id;
  const studentOptions = students.map((s: any) => (
    <option key={s.id} value={s.id}>{s.name}{s.roll ? ' (রোল ' + s.roll + ')' : ''}{className(s.class_id) ? ' · ' + className(s.class_id) : ''}</option>));

  return <div className="card">
    <h3>{inst.name || 'প্রতিষ্ঠান'}</h3>
    <div className="muted">📍 {pick(inst, 'area', 'address') || '—'}{inst.phone ? ' · 📞 ' + inst.phone : ''}</div>
    <div className="p9-statgrid" style={{ marginTop: 10 }}>
      {[['🏫 ক্লাস', pick(summary, 'classes', 'class_count') ?? classes.length],
        ['🧑‍🎓 ছাত্র', pick(summary, 'students', 'student_count') ?? students.length],
        ['📝 ফলাফল', pick(summary, 'results', 'result_count') ?? results.length],
        ['💰 ফি সংগ্রহ', taka(pick(summary, 'fees_collected', 'total_fees', 'fees') ??
          fees.reduce((s: number, x: any) => s + Number(x.amount || 0), 0))],
      ].map(([label, v]: any) => (
        <div key={label} className="card p9-stat"><div className="muted">{label}</div>
          <b>{typeof v === 'number' ? bn(v) : v}</b></div>))}
    </div>
    <Tabs tab={section} set={setSection} tabs={[
      ['classes', '🏫 ক্লাস'], ['students', '🧑‍🎓 ছাত্র'], ['attendance', '✅ হাজিরা'],
      ['results', '📝 ফলাফল'], ['fees', '💰 ফি'],
    ]} />
    {!me && <p className="muted">তথ্য যোগ করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p>}
    {me && !canManage && <p className="muted">ℹ️ এটি অন্যের প্রতিষ্ঠান — তথ্য যোগ করা যাবে কিনা সার্ভার ঠিক করবে; নিজের প্রতিষ্ঠান হলে সব সুবিধা পাবেন।</p>}

    {section === 'classes' && <div>
      {classes.length === 0 && <p className="muted">এখনো কোনো ক্লাস নেই।</p>}
      {classes.map((c: any) => <div key={c.id} className="p9-row">
        <span style={{ flex: 1 }}><b>{c.name}</b>{c.section ? <span className="muted"> · শাখা {c.section}</span> : null}</span>
        <span className="muted">{bn(students.filter((s: any) => Number(s.class_id) === Number(c.id)).length)} জন ছাত্র</span></div>)}
      {me && <><div className="p9-formgrid">
        <input placeholder="ক্লাসের নাম (ষষ্ঠ/দাখিল…)" value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} />
        <input placeholder="শাখা (ক/খ)" value={cf.section} onChange={(e) => setCf({ ...cf, section: e.target.value })} />
      </div>
      <button className="btn" onClick={async () => {
        if (!cf.name.trim()) return toast('ক্লাসের নাম লিখুন');
        const r = await act(() => api(base + '/classes', 'POST', cf), 'ক্লাস যোগ হয়েছে ✅', load);
        if (r) setCf({ name: '', section: '' });
      }}>➕ ক্লাস যোগ করুন</button></>}
    </div>}

    {section === 'students' && <div>
      {students.length === 0 && <p className="muted">এখনো কোনো ছাত্র নেই।</p>}
      <div className="tablewrap"><table>
        <thead><tr><th>নাম</th><th>ক্লাস</th><th>রোল</th><th>অভিভাবকের মোবাইল</th></tr></thead>
        <tbody>{students.map((s: any) => <tr key={s.id}><td><b>{s.name}</b></td>
          <td>{className(s.class_id) || pick(s, 'class_name') || '—'}</td><td>{s.roll ?? '—'}</td>
          <td>{pick(s, 'guardian_phone', 'phone') || '—'}</td></tr>)}</tbody></table></div>
      {me && <><input placeholder="ছাত্রের নাম *" value={sf.name} onChange={(e) => setSf({ ...sf, name: e.target.value })} />
        <div className="p9-formgrid">
          <select value={sf.class_id} onChange={(e) => setSf({ ...sf, class_id: e.target.value })}>
            <option value="">ক্লাস বাছুন…</option>
            {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}{c.section ? ' (' + c.section + ')' : ''}</option>)}
          </select>
          <input placeholder="রোল" value={sf.roll} onChange={(e) => setSf({ ...sf, roll: e.target.value })} />
          <input placeholder="অভিভাবকের মোবাইল" inputMode="tel" value={sf.guardian_phone}
            onChange={(e) => setSf({ ...sf, guardian_phone: e.target.value })} />
        </div>
        <button className="btn" onClick={async () => {
          if (!sf.name.trim()) return toast('ছাত্রের নাম লিখুন');
          const r = await act(() => api(base + '/students', 'POST', {
            name: sf.name.trim(), class_id: sf.class_id ? Number(sf.class_id) : null,
            roll: sf.roll, guardian_phone: sf.guardian_phone, phone: sf.guardian_phone,
          }), 'ছাত্র যোগ হয়েছে ✅', load);
          if (r) setSf({ name: '', class_id: '', roll: '', guardian_phone: '' });
        }}>➕ ছাত্র যোগ করুন</button></>}
    </div>}

    {section === 'attendance' && <div>
      <label>তারিখ<input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} /></label>
      {students.length === 0 && <p className="muted">হাজিরা নিতে আগে ছাত্র যোগ করুন।</p>}
      {students.map((s: any) => (
        <label key={s.id} className="p9-checkrow">
          <input type="checkbox" checked={!!present[s.id]}
            onChange={(e) => setPresent({ ...present, [s.id]: e.target.checked })} />
          <span style={{ flex: 1 }}><b>{s.name}</b>
            <span className="muted">{className(s.class_id) ? ' · ' + className(s.class_id) : ''}{s.roll ? ' · রোল ' + s.roll : ''}</span></span>
          <span>{present[s.id] ? '✅ উপস্থিত' : 'অনুপস্থিত'}</span>
        </label>))}
      {me && students.length > 0 && <div className="row" style={{ marginTop: 8 }}>
        <button className="btn small grey" onClick={() =>
          setPresent(Object.fromEntries(students.map((s: any) => [s.id, true])))}>সবাই উপস্থিত</button>
        <button className="btn green" onClick={() => act(() => api(base + '/attendance', 'POST', {
          date: attDate,
          present_ids: students.filter((s: any) => present[s.id]).map((s: any) => s.id),
          records: students.map((s: any) => ({ student_id: s.id, present: !!present[s.id] })),
        }), 'হাজিরা সেভ হয়েছে ✅ (' + bn(students.filter((s: any) => present[s.id]).length) + '/' + bn(students.length) + ')', load)}>
          হাজিরা সেভ করুন</button>
      </div>}
      {attendance.length > 0 && <><h3 style={{ marginTop: 14 }}>আগের হাজিরা</h3>
        {attendance.slice(0, 30).map((a: any, i: number) => (
          <div key={a.id ?? i} className="p9-row"><span style={{ flex: 1 }}>
            {dOnly(a.date)}{pick(a, 'student_name') || studentName(a.student_id)
              ? ' · ' + (pick(a, 'student_name') || studentName(a.student_id)) : ''}</span>
            <span>{pick(a, 'present_count') !== undefined
              ? 'উপস্থিত ' + bn(a.present_count) + (pick(a, 'total') !== undefined ? '/' + bn(a.total) : '')
              : a.present ? '✅ উপস্থিত' : '❌ অনুপস্থিত'}</span></div>))}</>}
    </div>}

    {section === 'results' && <div>
      {results.length === 0 && <p className="muted">এখনো কোনো ফলাফল নেই।</p>}
      <div className="tablewrap"><table>
        <thead><tr><th>ছাত্র</th><th>বিষয়</th><th>পরীক্ষা</th><th>নম্বর</th></tr></thead>
        <tbody>{results.map((r: any, i: number) => <tr key={r.id ?? i}>
          <td><b>{pick(r, 'student_name') || studentName(r.student_id) || '—'}</b></td>
          <td>{r.subject || '—'}</td><td>{pick(r, 'exam', 'exam_name') || '—'}</td>
          <td>{bn(r.marks)}/{bn(pick(r, 'total_marks', 'full_marks') ?? 100)}</td></tr>)}</tbody></table></div>
      {me && <><select value={rf.student_id} onChange={(e) => setRf({ ...rf, student_id: e.target.value })}>
          <option value="">ছাত্র বাছুন…</option>{studentOptions}</select>
        <div className="p9-formgrid">
          <input placeholder="বিষয়" value={rf.subject} onChange={(e) => setRf({ ...rf, subject: e.target.value })} />
          <input placeholder="পরীক্ষা (বার্ষিক…)" value={rf.exam} onChange={(e) => setRf({ ...rf, exam: e.target.value })} />
          <input type="number" min="0" placeholder="প্রাপ্ত নম্বর" value={rf.marks} onChange={(e) => setRf({ ...rf, marks: e.target.value })} />
          <input type="number" min="1" placeholder="পূর্ণমান" value={rf.total_marks} onChange={(e) => setRf({ ...rf, total_marks: e.target.value })} />
        </div>
        <button className="btn" onClick={async () => {
          if (!rf.student_id) return toast('ছাত্র বাছুন');
          const r = await act(() => api(base + '/results', 'POST', {
            student_id: Number(rf.student_id), subject: rf.subject, exam: rf.exam,
            marks: Number(rf.marks || 0), total_marks: Number(rf.total_marks || 100),
          }), 'ফলাফল যোগ হয়েছে ✅', load);
          if (r) setRf({ student_id: '', subject: '', exam: '', marks: '', total_marks: 100 });
        }}>➕ ফলাফল যোগ করুন</button></>}
    </div>}

    {section === 'fees' && <div>
      {fees.length === 0 && <p className="muted">এখনো কোনো ফি জমা হয়নি।</p>}
      <div className="tablewrap"><table>
        <thead><tr><th>ছাত্র</th><th>মাস/খাত</th><th>টাকা</th><th>তারিখ</th></tr></thead>
        <tbody>{fees.map((x: any, i: number) => <tr key={x.id ?? i}>
          <td><b>{pick(x, 'student_name') || studentName(x.student_id) || '—'}</b></td>
          <td>{pick(x, 'month', 'note', 'type') || '—'}</td><td>{taka(x.amount)}</td>
          <td>{dOnly(pick(x, 'date', 'created_at'))}</td></tr>)}</tbody></table></div>
      {me && <><select value={ff.student_id} onChange={(e) => setFf({ ...ff, student_id: e.target.value })}>
          <option value="">ছাত্র বাছুন…</option>{studentOptions}</select>
        <div className="p9-formgrid">
          <input type="number" min="0" placeholder="টাকার পরিমাণ (৳)" value={ff.amount} onChange={(e) => setFf({ ...ff, amount: e.target.value })} />
          <input placeholder="মাস/খাত (জানুয়ারি…)" value={ff.month} onChange={(e) => setFf({ ...ff, month: e.target.value })} />
        </div>
        <button className="btn" onClick={async () => {
          if (!ff.student_id || !(Number(ff.amount) > 0)) return toast('ছাত্র ও টাকার পরিমাণ দিন');
          const r = await act(() => api(base + '/fees', 'POST', {
            student_id: Number(ff.student_id), amount: Number(ff.amount), month: ff.month, note: ff.month,
          }), 'ফি জমা হয়েছে ✅', load);
          if (r) setFf({ student_id: '', amount: '', month: '', note: '' });
        }}>💰 ফি জমা নিন</button></>}
    </div>}
  </div>;
}

/* ---- 📝 MCQ ---- */
type McqQ = { q: string; options: string[]; answer_index: number };
function McqTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/mcq', []);
  const [f, setF] = useState<any>({ title: '', subject: '', duration_min: 10, one_attempt: false });
  const [qs, setQs] = useState<McqQ[]>([{ q: '', options: ['', '', '', ''], answer_index: 0 }]);
  const [attempt, setAttempt] = useState<any>(null); // {attempt_id, questions, deadline, examTitle}
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [left, setLeft] = useState(0);
  const [result, setResult] = useState<any>(null);
  const [board, setBoard] = useState<Record<number, any[]>>({});
  const submittedRef = useRef(false);
  const exams = arr(data, 'exams');
  const myAttempts = arr(data, 'my_attempts', 'attempts');

  const submit = async (auto = false) => {
    if (!attempt || submittedRef.current) return;
    submittedRef.current = true;
    try {
      const r = await api(`/mcq/attempts/${attempt.attempt_id}/submit`, 'POST', { answers });
      setResult(r?.result || r); setAttempt(null);
      toast(auto ? '⏰ সময় শেষ — উত্তর জমা হয়েছে' : 'উত্তর জমা হয়েছে ✅'); load();
    } catch (e) { submittedRef.current = false; errMsg(e); }
  };
  useEffect(() => {
    if (!attempt) return;
    const tick = () => {
      const ms = attempt.deadline - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms <= 0) submit(true);
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [attempt, answers]);

  const start = async (exam: any) => {
    if (!me) return go('auth');
    try {
      const r = await api(`/mcq/exams/${exam.id}/start`, 'POST', {});
      const questions = arr(r, 'questions').map((x: any) => ({
        q: pick(x, 'q', 'question', 'text') || '',
        options: arr(parseMaybe(pick(x, 'options', 'options_json'), []), 'options')
          .map((o: any) => typeof o === 'string' ? o : pick(o, 'text', 'label') || String(o)),
      }));
      const durMin = Number(pick(r, 'duration_min') ?? exam.duration_min ?? 10);
      const deadlineRaw = pick(r, 'deadline', 'ends_at');
      const deadline = deadlineRaw
        ? new Date(String(deadlineRaw).endsWith('Z') || String(deadlineRaw).includes('+')
            ? String(deadlineRaw) : String(deadlineRaw) + 'Z').getTime()
        : Date.now() + durMin * 60000;
      submittedRef.current = false; setResult(null);
      setAnswers(questions.map(() => null));
      setAttempt({ attempt_id: pick(r, 'attempt_id', 'id'), questions, deadline, examTitle: exam.title });
      window.scrollTo(0, 0);
    } catch (e) { errMsg(e); }
  };
  const showBoard = async (exam: any) => {
    if (board[exam.id]) { const b = { ...board }; delete b[exam.id]; setBoard(b); return; }
    try {
      const r = await api(`/mcq/exams/${exam.id}/leaderboard`);
      setBoard({ ...board, [exam.id]: arr(r, 'leaderboard', 'rows', 'results') });
    } catch (e) { errMsg(e); }
  };
  const mmss = (s: number) => bn(Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0')
    .replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

  if (attempt) return <div className="card">
    <div className="p9-examhead">
      <b>📝 {attempt.examTitle}</b>
      <span className={'p9-timer' + (left <= 30 ? ' p9-timer-low' : '')}>⏰ {mmss(left)}</span>
    </div>
    <p className="muted">উত্তর দিয়েছেন {bn(answers.filter((a) => a !== null).length)}/{bn(attempt.questions.length)}টি।
      সময় শেষ হলে নিজে নিজেই জমা হয়ে যাবে।</p>
    {attempt.questions.map((x: any, i: number) => (
      <div key={i} className="p9-item">
        <b>{bn(i + 1)}. {x.q}</b>
        <div style={{ marginTop: 6 }}>
          {x.options.map((o: string, j: number) => (
            <label key={j} className={'p9-option' + (answers[i] === j ? ' active' : '')}>
              <input type="radio" name={'q' + i} checked={answers[i] === j}
                onChange={() => { const a = [...answers]; a[i] = j; setAnswers(a); }} />
              <span>{'কখগঘঙচ'[j] || bn(j + 1)}. {o}</span>
            </label>))}
        </div>
      </div>))}
    <button className="btn green" onClick={() => { if (confirm('উত্তর জমা দেবেন?')) submit(); }}>✅ উত্তর জমা দিন</button>
  </div>;

  return <div>
    {result && <div className="card" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 40 }}>🎉</div><h3>পরীক্ষার ফলাফল</h3>
      <div className="p9-bigscore">
        {pick(result, 'score', 'correct') !== undefined
          ? bn(pick(result, 'score', 'correct')) + (pick(result, 'total', 'total_questions') !== undefined
              ? ' / ' + bn(pick(result, 'total', 'total_questions')) : '')
          : 'জমা হয়েছে ✅'}
      </div>
      <Entries obj={result} labels={{ score: 'নম্বর', correct: 'সঠিক', wrong: 'ভুল',
        total: 'মোট প্রশ্ন', percent: 'শতকরা (%)', percentage: 'শতকরা (%)' }} />
      <button className="btn small grey" onClick={() => setResult(null)}>বন্ধ করুন</button>
    </div>}
    {loading && !data && <Empty text="লোড হচ্ছে…" />}
    {err && !data && <LoadErr err={err} retry={load} />}
    <div className="card"><h3>📝 পরীক্ষার তালিকা ({bn(exams.length)})</h3>
      {data && exams.length === 0 && <p className="muted">এখনো কোনো পরীক্ষা তৈরি হয়নি।</p>}
      {exams.map((x: any) => (
        <div key={x.id} className="p9-item">
          <b>{x.title}</b>{x.subject && <span className="pill">{x.subject}</span>}
          <div className="muted">⏰ {bn(pick(x, 'duration_min') ?? 10)} মিনিট
            {pick(x, 'question_count', 'questions_count') !== undefined
              ? ' · ' + bn(pick(x, 'question_count', 'questions_count')) + 'টি প্রশ্ন' : ''}
            {x.one_attempt ? ' · একবারই দেওয়া যাবে' : ''}
            {pick(x, 'creator_name', 'name') ? ' · তৈরি: ' + pick(x, 'creator_name', 'name') : ''}</div>
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn small green" onClick={() => start(x)}>▶️ পরীক্ষা শুরু করুন</button>
            <button className="btn small grey" onClick={() => showBoard(x)}>🏆 মেধা তালিকা</button>
          </div>
          {board[x.id] && <div style={{ marginTop: 8 }}>
            {board[x.id].length === 0 && <p className="muted">এখনো কেউ পরীক্ষা দেয়নি।</p>}
            {board[x.id].map((r: any, i: number) => (
              <div key={r.id ?? i} className="p9-row">
                <span className="p9-rank">{['🥇', '🥈', '🥉'][i] || bn(i + 1)}</span>
                <span style={{ flex: 1 }}><b>{pick(r, 'name', 'user_name') || 'পরীক্ষার্থী'}</b></span>
                <b>{bn(pick(r, 'score', 'correct') ?? 0)}{pick(r, 'total') !== undefined ? '/' + bn(r.total) : ''}</b>
              </div>))}
          </div>}
        </div>))}
      {myAttempts.length > 0 && <><h3 style={{ marginTop: 14 }}>আমার পরীক্ষা</h3>
        {myAttempts.map((a: any, i: number) => (
          <div key={a.id ?? i} className="p9-row">
            <span style={{ flex: 1 }}><b>{pick(a, 'exam_title', 'title') || 'পরীক্ষা'}</b>
              <span className="muted"> · {dt(pick(a, 'submitted_at', 'created_at'))}</span></span>
            <b>{pick(a, 'score', 'correct') !== undefined
              ? bn(pick(a, 'score', 'correct')) + (pick(a, 'total') !== undefined ? '/' + bn(a.total) : '')
              : (a.status || '')}</b>
          </div>))}</>}
    </div>
    <div className="card"><h3>➕ নতুন পরীক্ষা তৈরি করুন</h3>
      {!me ? <p className="muted">পরীক্ষা তৈরি করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        <input placeholder="পরীক্ষার নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="p9-formgrid">
          <input placeholder="বিষয়" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
          <label>সময় (মিনিট)<input type="number" min="1" value={f.duration_min}
            onChange={(e) => setF({ ...f, duration_min: e.target.value })} /></label>
        </div>
        <label className="p9-checkrow">
          <input type="checkbox" checked={!!f.one_attempt}
            onChange={(e) => setF({ ...f, one_attempt: e.target.checked })} />
          <span>একজন একবারই পরীক্ষা দিতে পারবেন</span>
        </label>
        {qs.map((x, i) => (
          <div key={i} className="p9-item">
            <div className="row"><b style={{ flex: 1 }}>প্রশ্ন {bn(i + 1)}</b>
              {qs.length > 1 && <button className="btn small grey"
                onClick={() => setQs(qs.filter((_, j) => j !== i))}>🗑 মুছুন</button>}</div>
            <input placeholder="প্রশ্ন লিখুন" value={x.q}
              onChange={(e) => { const n = [...qs]; n[i] = { ...n[i], q: e.target.value }; setQs(n); }} />
            {x.options.map((o, j) => (
              <div key={j} className="row">
                <input style={{ flex: 1 }} placeholder={'বিকল্প ' + ('কখগঘ'[j] || bn(j + 1))}
                  value={o} onChange={(e) => {
                    const n = [...qs]; const opts = [...n[i].options]; opts[j] = e.target.value;
                    n[i] = { ...n[i], options: opts }; setQs(n);
                  }} />
                <label className="p9-correct">
                  <input type="radio" name={'ans' + i} checked={x.answer_index === j}
                    onChange={() => { const n = [...qs]; n[i] = { ...n[i], answer_index: j }; setQs(n); }} />
                  সঠিক</label>
              </div>))}
          </div>))}
        <div className="row">
          <button className="btn small grey" onClick={() =>
            setQs([...qs, { q: '', options: ['', '', '', ''], answer_index: 0 }])}>➕ আরেকটি প্রশ্ন</button>
          <button className="btn green" onClick={async () => {
            const clean = qs.filter((x) => x.q.trim() && x.options.filter((o) => o.trim()).length >= 2);
            if (!f.title.trim()) return toast('পরীক্ষার নাম লিখুন');
            if (!clean.length) return toast('অন্তত একটি পূর্ণ প্রশ্ন দিন (প্রশ্ন + ২টি বিকল্প)');
            const r = await act(() => api('/mcq/exams', 'POST', {
              title: f.title.trim(), subject: f.subject, duration_min: Number(f.duration_min || 10),
              one_attempt: !!f.one_attempt,
              questions: clean.map((x) => ({ q: x.q.trim(), options: x.options.map((o) => o.trim()),
                answer_index: x.answer_index })),
            }), 'পরীক্ষা তৈরি হয়েছে ✅', load);
            if (r) { setF({ title: '', subject: '', duration_min: 10, one_attempt: false });
              setQs([{ q: '', options: ['', '', '', ''], answer_index: 0 }]); }
          }}>পরীক্ষা প্রকাশ করুন</button>
        </div>
      </>}
    </div>
  </div>;
}

/* ================= 🏆 টুর্নামেন্ট ও খেলা ================= */
export function TournamentGamesView({ me, go }: any) {
  const [tab, setTab] = useState('tournament');
  return <div>
    <div className="card"><h2>🏆 টুর্নামেন্ট ও খেলা</h2>
      <p className="muted">এলাকার টুর্নামেন্টের দল, ম্যাচ ও পয়েন্ট টেবিল — আর বন্ধু বা কম্পিউটারের সঙ্গে দাবা-লুডু।</p>
      <Tabs tab={tab} set={setTab} tabs={[['tournament', '🏆 টুর্নামেন্ট'], ['board', '♟ দাবা-লুডু']]} />
    </div>
    {tab === 'tournament' && <TournamentTab me={me} go={go} />}
    {tab === 'board' && <BoardGamesTab me={me} go={go} />}
  </div>;
}

function TournamentTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/tournaments', []);
  const [f, setF] = useState<any>({ name: '', sport: 'ক্রিকেট', area: '', start_date: '', description: '' });
  const [selId, setSelId] = useState<number | null>(null);
  const list = arr(data, 'tournaments');
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  return <div>
    <div className="card"><h3>🏆 টুর্নামেন্ট ({bn(list.length)})</h3>
      {list.length === 0 && <p className="muted">এখনো কোনো টুর্নামেন্ট হয়নি।</p>}
      {list.map((t: any) => (
        <div key={t.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{pick(t, 'name', 'title')}</b>
            {t.sport && <span className="pill">{t.sport}</span>}
            {t.status && <span className="pill">{t.status}</span>}
            <div className="muted">📍 {t.area || '—'}{t.start_date ? ' · শুরু ' + dOnly(t.start_date) : ''}
              {pick(t, 'team_count') !== undefined ? ' · ' + bn(t.team_count) + 'টি দল' : ''}</div>
          </div>
          <button className="btn small" onClick={() => setSelId(selId === t.id ? null : t.id)}>
            {selId === t.id ? 'বন্ধ করুন' : 'খুলুন'}</button>
        </div>))}
    </div>
    {selId !== null && <TournamentDetail key={selId} id={selId} me={me} go={go} />}
    <div className="card"><h3>➕ টুর্নামেন্ট তৈরি করুন</h3>
      {!me ? <p className="muted">তৈরি করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        <input placeholder="টুর্নামেন্টের নাম *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="p9-formgrid">
          <select value={f.sport} onChange={(e) => setF({ ...f, sport: e.target.value })}>
            {['ক্রিকেট', 'ফুটবল', 'ভলিবল', 'ব্যাডমিন্টন', 'কাবাডি', 'অন্যান্য'].map((s) =>
              <option key={s} value={s}>{s}</option>)}
          </select>
          <input placeholder="এলাকা/মাঠ" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
          <label>শুরুর তারিখ<input type="date" value={f.start_date}
            onChange={(e) => setF({ ...f, start_date: e.target.value })} /></label>
        </div>
        <textarea placeholder="বিবরণ (নিয়ম, পুরস্কার…)" value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })} />
        <button className="btn green" onClick={async () => {
          if (!f.name.trim()) return toast('টুর্নামেন্টের নাম লিখুন');
          const r = await act(() => api('/tournaments', 'POST',
            { ...f, name: f.name.trim(), title: f.name.trim() }), 'টুর্নামেন্ট তৈরি হয়েছে 🏆', load);
          if (r) { const nid = pick(r?.tournament || r, 'id'); if (nid) setSelId(Number(nid));
            setF({ name: '', sport: 'ক্রিকেট', area: '', start_date: '', description: '' }); }
        }}>তৈরি করুন</button>
      </>}
    </div>
  </div>;
}

function TournamentDetail({ id, me, go }: any) {
  const { data, err, loading, load } = useLoad('/tournaments/' + id, [id]);
  const [team, setTeam] = useState<any>({ name: '', area: '', captain: '', phone: '' });
  const [fx, setFx] = useState<any>({ home_team_id: '', away_team_id: '', date: '', venue: '' });
  const [scores, setScores] = useState<Record<number, any>>({});
  if (loading && !data) return <Empty text="টুর্নামেন্ট লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const t = data?.tournament || data || {};
  const teams = arr(data, 'teams');
  const fixtures = arr(data, 'fixtures', 'matches');
  let table = arr(data, 'table', 'points_table', 'standings');
  const teamName = (tid: any, fallback?: any) =>
    fallback || teams.find((x: any) => Number(x.id) === Number(tid))?.name || 'দল';
  // সার্ভার টেবিল না দিলে ফলাফল থেকে সৎভাবে হিসাব (জয় ৩, ড্র ১)
  if (!table.length && teams.length) {
    const calc: Record<number, any> = {};
    teams.forEach((x: any) => { calc[x.id] = { team_id: x.id, name: x.name, played: 0, won: 0, drawn: 0, lost: 0, points: 0 }; });
    fixtures.forEach((m: any) => {
      const hs = pick(m, 'home_score'), as = pick(m, 'away_score');
      if (hs === undefined || as === undefined || m.status === 'pending') return;
      const h = calc[pick(m, 'home_team_id')], a = calc[pick(m, 'away_team_id')];
      if (!h || !a) return;
      h.played++; a.played++;
      if (Number(hs) > Number(as)) { h.won++; h.points += 3; a.lost++; }
      else if (Number(hs) < Number(as)) { a.won++; a.points += 3; h.lost++; }
      else { h.drawn++; a.drawn++; h.points++; a.points++; }
    });
    table = Object.values(calc).sort((x: any, y: any) => y.points - x.points || y.won - x.won);
  }
  const base = '/tournaments/' + id;
  return <div className="card">
    <h3>🏆 {pick(t, 'name', 'title') || 'টুর্নামেন্ট'}</h3>
    <div className="muted">{t.sport || ''}{t.area ? ' · 📍 ' + t.area : ''}
      {t.start_date ? ' · শুরু ' + dOnly(t.start_date) : ''}</div>
    {t.description && <p style={{ whiteSpace: 'pre-wrap' }}>{t.description}</p>}

    <h3 style={{ marginTop: 14 }}>📊 পয়েন্ট টেবিল</h3>
    {table.length === 0 ? <p className="muted">দল যোগ হলে পয়েন্ট টেবিল দেখা যাবে।</p> :
      <div className="tablewrap"><table>
        <thead><tr><th>#</th><th>দল</th><th>ম্যাচ</th><th>জয়</th><th>ড্র</th><th>হার</th><th>পয়েন্ট</th></tr></thead>
        <tbody>{table.map((r: any, i: number) => (
          <tr key={r.team_id ?? r.id ?? i} className={i === 0 ? 'p9-table-top' : ''}>
            <td>{i === 0 ? '🥇' : bn(i + 1)}</td>
            <td><b>{pick(r, 'name', 'team_name') || teamName(r.team_id)}</b></td>
            <td>{bn(pick(r, 'played', 'matches') ?? 0)}</td><td>{bn(pick(r, 'won', 'wins') ?? 0)}</td>
            <td>{bn(pick(r, 'drawn', 'draws') ?? 0)}</td><td>{bn(pick(r, 'lost', 'losses') ?? 0)}</td>
            <td><b>{bn(pick(r, 'points', 'pts') ?? 0)}</b></td></tr>))}</tbody></table></div>}

    <h3 style={{ marginTop: 14 }}>👥 দল ({bn(teams.length)})</h3>
    {teams.length === 0 && <p className="muted">এখনো কোনো দল নেই।</p>}
    {teams.map((x: any) => <div key={x.id} className="p9-row">
      <span style={{ flex: 1 }}><b>{x.name}</b>
        <span className="muted">{x.area ? ' · ' + x.area : ''}
          {pick(x, 'captain', 'captain_name') ? ' · অধিনায়ক: ' + pick(x, 'captain', 'captain_name') : ''}</span></span>
      {x.phone && <a className="btn small grey" href={'tel:' + x.phone}>📞</a>}</div>)}
    {me ? <><div className="p9-formgrid">
        <input placeholder="দলের নাম *" value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} />
        <input placeholder="এলাকা" value={team.area} onChange={(e) => setTeam({ ...team, area: e.target.value })} />
        <input placeholder="অধিনায়কের নাম" value={team.captain} onChange={(e) => setTeam({ ...team, captain: e.target.value })} />
        <input placeholder="মোবাইল" inputMode="tel" value={team.phone} onChange={(e) => setTeam({ ...team, phone: e.target.value })} />
      </div>
      <button className="btn" onClick={async () => {
        if (!team.name.trim()) return toast('দলের নাম লিখুন');
        const r = await act(() => api(base + '/teams', 'POST',
          { ...team, name: team.name.trim(), captain_name: team.captain }), 'দল যোগ হয়েছে ✅', load);
        if (r) setTeam({ name: '', area: '', captain: '', phone: '' });
      }}>➕ দল যোগ করুন</button></>
      : <p className="muted">দল যোগ করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p>}

    <h3 style={{ marginTop: 14 }}>⚔️ ম্যাচ ({bn(fixtures.length)})</h3>
    {fixtures.length === 0 && <p className="muted">এখনো কোনো ম্যাচ ঠিক হয়নি।</p>}
    {fixtures.map((m: any) => {
      const sc = scores[m.id] || { home_score: '', away_score: '' };
      const done = pick(m, 'home_score') !== undefined && pick(m, 'away_score') !== undefined
        && m.status !== 'pending';
      return <div key={m.id} className="p9-item">
        <div className="p9-match">
          <b>{teamName(pick(m, 'home_team_id'), pick(m, 'home_team_name', 'home_name'))}</b>
          <span className="p9-vs">{done ? bn(m.home_score) + ' — ' + bn(m.away_score) : 'বনাম'}</span>
          <b>{teamName(pick(m, 'away_team_id'), pick(m, 'away_team_name', 'away_name'))}</b>
        </div>
        <div className="muted" style={{ textAlign: 'center' }}>
          {pick(m, 'date', 'match_date') ? '📅 ' + dt(pick(m, 'date', 'match_date')) : ''}
          {m.venue ? ' · 📍 ' + m.venue : ''}{done ? ' · ফলাফল হয়ে গেছে ✅' : ''}</div>
        {me && !done && <div className="row" style={{ marginTop: 6, justifyContent: 'center' }}>
          <input type="number" min="0" style={{ width: 76 }} placeholder="গোল/রান"
            value={sc.home_score} onChange={(e) => setScores({ ...scores, [m.id]: { ...sc, home_score: e.target.value } })} />
          <span>—</span>
          <input type="number" min="0" style={{ width: 76 }} placeholder="গোল/রান"
            value={sc.away_score} onChange={(e) => setScores({ ...scores, [m.id]: { ...sc, away_score: e.target.value } })} />
          <button className="btn small green" onClick={() => {
            if (sc.home_score === '' || sc.away_score === '') return toast('দুই দলের স্কোর লিখুন');
            act(() => api(`/tournaments/fixtures/${m.id}/result`, 'POST',
              { home_score: Number(sc.home_score), away_score: Number(sc.away_score) }),
              'ফলাফল দেওয়া হয়েছে ✅', load);
          }}>ফলাফল দিন</button>
        </div>}
      </div>;
    })}
    {me && teams.length >= 2 && <><h3 style={{ marginTop: 12 }}>➕ নতুন ম্যাচ</h3>
      <div className="p9-formgrid">
        <select value={fx.home_team_id} onChange={(e) => setFx({ ...fx, home_team_id: e.target.value })}>
          <option value="">প্রথম দল…</option>
          {teams.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <select value={fx.away_team_id} onChange={(e) => setFx({ ...fx, away_team_id: e.target.value })}>
          <option value="">দ্বিতীয় দল…</option>
          {teams.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <label>তারিখ<input type="date" value={fx.date} onChange={(e) => setFx({ ...fx, date: e.target.value })} /></label>
        <input placeholder="মাঠ/ভেন্যু" value={fx.venue} onChange={(e) => setFx({ ...fx, venue: e.target.value })} />
      </div>
      <button className="btn" onClick={async () => {
        if (!fx.home_team_id || !fx.away_team_id) return toast('দুটি দল বাছুন');
        if (fx.home_team_id === fx.away_team_id) return toast('একই দল দুবার দেওয়া যাবে না');
        const r = await act(() => api(base + '/fixtures', 'POST', {
          home_team_id: Number(fx.home_team_id), away_team_id: Number(fx.away_team_id),
          date: fx.date, venue: fx.venue }), 'ম্যাচ ঠিক হয়েছে ✅', load);
        if (r) setFx({ home_team_id: '', away_team_id: '', date: '', venue: '' });
      }}>ম্যাচ ঠিক করুন</button></>}
  </div>;
}

/* ---- ♟ দাবা-লুডু ---- */
const CHESS_GLYPH: Record<string, string> = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};
function chessCells(game: any): string[] {
  const board = parseMaybe(pick(game, 'board', 'board_json', 'position', 'state'), null);
  const cells = Array(64).fill('');
  const put = (r: number, c: number, v: any) => {
    if (r < 0 || r > 7 || c < 0 || c > 7 || !v) return;
    const s = String(v);
    cells[r * 8 + c] = s.length === 1 ? s : (s[0] === 'w' ? s[1]?.toUpperCase() : s[1]?.toLowerCase()) || '';
  };
  if (typeof board === 'string' && board.includes('/')) { // FEN
    board.split(' ')[0].split('/').slice(0, 8).forEach((row, r) => {
      let c = 0;
      for (const ch of row) { if (/\d/.test(ch)) c += Number(ch); else put(r, c++, ch); }
    });
  } else if (Array.isArray(board)) {
    board.forEach((row: any, r: number) => {
      if (Array.isArray(row)) row.forEach((v: any, c: number) => put(r, c, v));
      else if (typeof row === 'string') [...row].forEach((v, c) => put(r, c, v === '.' ? '' : v));
      else if (row && typeof row === 'object') put(Number(pick(row, 'row', 'r') ?? -1),
        Number(pick(row, 'col', 'c') ?? -1), pick(row, 'piece', 'type'));
    });
  } else if (board && typeof board === 'object') {
    Object.entries(board).forEach(([sq, v]) => {
      const m = /^([a-h])([1-8])$/.exec(sq);
      if (m) put(8 - Number(m[2]), m[1].charCodeAt(0) - 97, v);
    });
  }
  if (!cells.some(Boolean)) { // সার্ভার বোর্ড না পাঠালে শুরুর অবস্থান দেখানো (চাল সার্ভারেই যাচাই হবে)
    const back = 'rnbqkbnr';
    for (let c = 0; c < 8; c++) {
      cells[c] = back[c]; cells[8 + c] = 'p'; cells[48 + c] = 'P'; cells[56 + c] = back[c].toUpperCase();
    }
  }
  return cells;
}
const sqName = (i: number) => 'abcdefgh'[i % 8] + String(8 - Math.floor(i / 8));

function BoardGamesTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad(me ? '/board-games' : null, [me?.id]);
  const [kind, setKind] = useState('chess');
  const [opponent, setOpponent] = useState('');
  const [selId, setSelId] = useState<number | null>(null);
  if (!me) return <LoginNote go={go} text="দাবা-লুডু খেলতে আগে লগইন করুন।" />;
  const games = arr(data, 'games');
  return <div>
    <div className="card"><h3>♟ নতুন খেলা শুরু করুন</h3>
      <Chips items={[['chess', '♟ দাবা'], ['ludo', '🎲 লুডু']]} value={kind} set={setKind} />
      <input placeholder="বন্ধুর ইউজার আইডি (খালি রাখলে কম্পিউটারের সঙ্গে)" inputMode="numeric"
        value={opponent} onChange={(e) => setOpponent(e.target.value)} />
      <p className="muted">বন্ধুর আইডি তার প্রোফাইলে পাবেন। খালি রাখলে সহজ কম্পিউটারের সঙ্গে খেলা হবে।</p>
      <button className="btn green" onClick={async () => {
        const r = await act(() => api('/board-games', 'POST', {
          kind, ...(opponent.trim() ? { opponent_id: Number(opponent) } : {}),
        }), 'খেলা শুরু হয়েছে 🎮', load);
        const gid = pick(r?.game || r, 'id');
        if (gid) setSelId(Number(gid));
      }}>▶️ খেলা শুরু করুন</button>
    </div>
    {loading && !data && <Empty text="লোড হচ্ছে…" />}
    {err && !data && <LoadErr err={err} retry={load} />}
    <div className="card"><h3>🎮 আমার খেলা ({bn(games.length)})</h3>
      {games.length === 0 && <p className="muted">এখনো কোনো খেলা শুরু করেননি।</p>}
      {games.map((g: any) => (
        <div key={g.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{g.kind === 'ludo' ? '🎲 লুডু' : '♟ দাবা'}</b>{' '}
            <span className="pill">{pick(g, 'opponent_name')
              || (pick(g, 'opponent_id') ? 'বন্ধুর সঙ্গে' : '🤖 কম্পিউটার')}</span>
            {g.status && <span className="pill">{g.status === 'finished' || g.status === 'done' ? 'শেষ' : 'চলমান'}</span>}
            <div className="muted">{dt(g.created_at)}
              {pick(g, 'winner_name') ? ' · জিতেছেন: ' + g.winner_name : ''}</div>
          </div>
          <button className="btn small" onClick={() => setSelId(selId === g.id ? null : g.id)}>
            {selId === g.id ? 'বন্ধ করুন' : 'খেলুন'}</button>
        </div>))}
    </div>
    {selId !== null && <BoardGameDetail key={selId} id={selId} me={me} reloadList={load} />}
  </div>;
}

function BoardGameDetail({ id, me, reloadList }: any) {
  const { data, err, loading, load, setData } = useLoad('/board-games/' + id, [id]);
  const [sel, setSel] = useState<number | null>(null);
  const [hint, setHint] = useState('');
  const game = data?.game || data || null;
  const isFriend = !!(game && pick(game, 'opponent_id'));
  const finished = game && ['finished', 'done', 'completed'].includes(String(game.status || ''));
  // বন্ধুর খেলায় প্রতি ৫ সেকেন্ডে অবস্থা টানা
  useEffect(() => {
    if (!isFriend || finished) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [isFriend, finished, id]);
  if (loading && !data) return <Empty text="খেলা লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  if (!game) return <Empty text="খেলাটি পাওয়া যায়নি।" />;
  const kind = game.kind || 'chess';
  const turnText = pick(game, 'turn_name', 'status_text', 'message')
    || (finished ? 'খেলা শেষ' : pick(game, 'turn', 'next_turn')
      ? 'চাল: ' + game.turn : 'চলমান');
  const applyResult = (r: any) => {
    const g = r?.game || r;
    if (g && (g.board !== undefined || g.state !== undefined || g.tokens !== undefined || g.id)) setData({ game: g });
    else load();
    reloadList?.();
  };

  if (kind === 'ludo') {
    const state = parseMaybe(pick(game, 'state', 'state_json'), {}) || {};
    const tokensOf = (...keys: string[]) => {
      for (const src of [game, state]) {
        for (const k of keys) {
          const v = parseMaybe(src?.[k], null);
          if (Array.isArray(v)) return v.map((x: any) => Number(pick(x, 'position', 'pos') ?? x) || 0);
        }
      }
      const all = parseMaybe(pick(game, 'tokens') ?? state.tokens, null);
      if (all && !Array.isArray(all)) {
        for (const k of keys) if (Array.isArray(all[k])) return all[k].map((x: any) => Number(x) || 0);
      }
      return [0, 0, 0, 0];
    };
    const mine = tokensOf('my_tokens', 'mine', 'player_tokens', 'tokens_mine');
    const theirs = tokensOf('opponent_tokens', 'theirs', 'computer_tokens', 'tokens_opponent');
    const dice = pick(game, 'dice', 'last_roll', 'roll') ?? pick(state, 'dice', 'last_roll');
    const moveToken = async (token: number) => {
      try {
        const r = await api(`/board-games/${id}/move`, 'POST', { token });
        setHint(''); applyResult(r);
        const d = pick(r?.game || r, 'dice', 'last_roll', 'roll');
        if (d !== undefined) toast('🎲 ছক্কায় উঠেছে ' + bn(d));
      } catch (e) { errMsg(e); }
    };
    const rollDice = async () => {
      try {
        const r = await api(`/board-games/${id}/move`, 'POST', {});
        applyResult(r);
        const d = pick(r?.game || r, 'dice', 'last_roll', 'roll');
        setHint(d !== undefined ? '🎲 উঠেছে ' + bn(d) + ' — এখন একটি গুটি বাছুন' : 'এখন একটি গুটি বাছুন');
      } catch {
        // সার্ভার গুটি বাছলেই ছক্কা ফেলে — সেটাই জানানো
        setHint('👇 একটি গুটিতে ট্যাপ করুন — সার্ভার ছক্কা ফেলে গুটি এগিয়ে দেবে।');
      }
    };
    const tokenRow = (label: string, tokens: number[], tappable: boolean, icon: string) => (
      <div style={{ margin: '10px 0' }}><b>{label}</b>
        {tokens.slice(0, 4).map((pos, i) => (
          <div key={i} className="p9-bar-row">
            <button className="p9-token" disabled={!tappable || finished}
              onClick={() => tappable && moveToken(i)} aria-label={'গুটি ' + (i + 1)}>
              {icon}</button>
            <div className="p9-bar-track"><div className="p9-bar-fill"
              style={{ width: Math.min(100, (pos / 57) * 100) + '%' }} /></div>
            <span className="muted">{pos <= 0 ? 'ঘরে' : pos >= 57 ? '🏁 শেষ' : 'ঘর ' + bn(pos)}</span>
          </div>))}
      </div>);
    return <div className="card">
      <h3>🎲 লুডু {isFriend ? '(বন্ধুর সঙ্গে)' : '(কম্পিউটারের সঙ্গে)'}</h3>
      <p className="muted">সহজ/সরলীকৃত লুডু — প্রত্যেকের ৪টি গুটি, ছক্কা ফেলে গুটি এগিয়ে নিন; আগে সব গুটি শেষে পৌঁছালে জয়।
        {!isFriend && ' কম্পিউটার সহজভাবে খেলে।'}</p>
      <div className="row">
        <span className="pill">{turnText}</span>
        {dice !== undefined && <span className="p9-dice">🎲 {bn(dice)}</span>}
        {pick(game, 'winner_name') && <span className="pill">🏆 জিতেছেন: {game.winner_name}</span>}
      </div>
      {tokenRow('🔴 আমার গুটি (ট্যাপ করে চালুন)', mine, true, '🔴')}
      {tokenRow(isFriend ? '🔵 বন্ধুর গুটি' : '🔵 কম্পিউটারের গুটি', theirs, false, '🔵')}
      {hint && <div className="p9-note">{hint}</div>}
      {!finished && <button className="btn green" onClick={rollDice}>🎲 ছক্কা ফেলুন</button>}
    </div>;
  }

  // দাবা
  const cells = chessCells(game);
  const myColor = String(pick(game, 'my_color', 'color') || 'white').toLowerCase();
  const tap = async (i: number) => {
    if (finished) return;
    if (sel === null) {
      if (!cells[i]) return;
      setSel(i); return;
    }
    if (sel === i) { setSel(null); return; }
    const from = sqName(sel), to = sqName(i);
    setSel(null);
    try {
      const r = await api(`/board-games/${id}/move`, 'POST',
        { from, to, from_index: sel, to_index: i });
      applyResult(r);
    } catch (e) { errMsg(e); load(); }
  };
  return <div className="card">
    <h3>♟ দাবা {isFriend ? '(বন্ধুর সঙ্গে)' : '(কম্পিউটারের সঙ্গে)'}</h3>
    <p className="muted">আগে নিজের গুটিতে ট্যাপ করুন, তারপর যেখানে যাবেন সেখানে ট্যাপ করুন।
      আপনি {myColor === 'black' ? 'কালো ♟' : 'সাদা ♙'}।
      {!isFriend && ' কম্পিউটার সহজ/সরলভাবে চাল দেয় — বড় দাবা-ইঞ্জিন নয়।'}</p>
    <div className="row">
      <span className="pill">{turnText}</span>
      {pick(game, 'winner_name') && <span className="pill">🏆 জিতেছেন: {game.winner_name}</span>}
      {sel !== null && <span className="pill">বাছা ঘর: {sqName(sel)}</span>}
      <button className="btn small grey" onClick={load}>🔄 হালনাগাদ</button>
    </div>
    <div className="p9-chess" role="grid" aria-label="দাবার বোর্ড">
      {cells.map((piece, i) => {
        const dark = (Math.floor(i / 8) + (i % 8)) % 2 === 1;
        return <button key={i} role="gridcell" aria-label={sqName(i) + (piece ? ' ' + piece : '')}
          className={'p9-sq' + (dark ? ' dark' : '') + (sel === i ? ' sel' : '')}
          onClick={() => tap(i)}>
          <span className={piece && piece === piece.toUpperCase() ? 'p9-piece-w' : 'p9-piece-b'}>
            {CHESS_GLYPH[piece] || ''}</span>
          {(i % 8 === 0 || i >= 56) && <span className="p9-coord">{sqName(i)}</span>}
        </button>;
      })}
    </div>
    {arr(game, 'moves', 'move_history').length > 0 &&
      <p className="muted">চাল: {arr(game, 'moves', 'move_history')
        .map((m: any) => typeof m === 'string' ? m : `${m.from || ''}→${m.to || ''}`).join(' · ')}</p>}
  </div>;
}

/* ================= 🎬 ওয়াচ পার্টি ================= */
export function WatchPartyView({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/watch-party', []);
  const [f, setF] = useState<any>({ title: '', video_url: '' });
  const [roomId, setRoomId] = useState<number | null>(null);
  const rooms = arr(data, 'rooms');
  const videos = arr(data, 'videos');
  const join = async (room: any) => {
    if (!me) return go('auth');
    const r = await act(() => api(`/watch-party/rooms/${room.id}/join`, 'POST', {}), 'রুমে যোগ দিয়েছেন 🎬', load);
    if (r) setRoomId(Number(room.id));
  };
  return <div>
    <div className="card"><h2>🎬 ওয়াচ পার্টি</h2>
      <p className="muted">বন্ধুদের সঙ্গে একই ভিডিও একসাথে দেখুন — হোস্ট চালালে/থামালে সবার ভিডিও একই জায়গায় থাকবে, পাশে চ্যাটও আছে।</p>
    </div>
    {roomId !== null && <WatchRoom key={roomId} id={roomId} me={me} go={go}
      onLeave={() => { setRoomId(null); load(); }} />}
    {loading && !data && <Empty text="লোড হচ্ছে…" />}
    {err && !data && <LoadErr err={err} retry={load} />}
    <div className="card"><h3>🎬 রুম ({bn(rooms.length)})</h3>
      {data && rooms.length === 0 && <p className="muted">এখনো কোনো রুম নেই — নিচে প্রথম রুম তৈরি করুন।</p>}
      {rooms.map((r: any) => (
        <div key={r.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{r.title || 'ওয়াচ পার্টি'}</b>
            {pick(r, 'member_count', 'members') !== undefined && typeof pick(r, 'member_count', 'members') === 'number'
              && <span className="pill">👥 {bn(pick(r, 'member_count', 'members'))}</span>}
            <div className="muted">{pick(r, 'host_name') ? 'হোস্ট: ' + r.host_name + ' · ' : ''}{dt(r.created_at)}</div>
          </div>
          <button className="btn small green" onClick={() => join(r)}>▶️ যোগ দিন</button>
        </div>))}
    </div>
    <div className="card"><h3>➕ নতুন রুম তৈরি করুন</h3>
      {!me ? <p className="muted">রুম তৈরি করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        <input placeholder="রুমের নাম *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input placeholder="ভিডিওর লিংক (URL) *" value={f.video_url}
          onChange={(e) => setF({ ...f, video_url: e.target.value })} />
        {videos.length > 0 && <><p className="muted">অথবা আপলোড করা ভিডিও থেকে বাছুন:</p>
          <div className="chips">{videos.slice(0, 20).map((v: any) => {
            const url = pick(v, 'media_url', 'video_url', 'url') || '';
            return <button key={v.id ?? url} className={'chip' + (f.video_url === url ? ' active' : '')}
              onClick={() => setF({ ...f, video_url: url, title: f.title || pick(v, 'title', 'headline') || '' })}>
              🎬 {pick(v, 'title', 'headline', 'body') || 'ভিডিও'}</button>;
          })}</div></>}
        <button className="btn green" onClick={async () => {
          if (!f.title.trim() || !f.video_url.trim()) return toast('রুমের নাম ও ভিডিওর লিংক দিন');
          const r = await act(() => api('/watch-party/rooms', 'POST',
            { title: f.title.trim(), video_url: f.video_url.trim() }), 'রুম তৈরি হয়েছে 🎬', load);
          const rid = pick(r?.room || r, 'id');
          if (rid) { setRoomId(Number(rid)); setF({ title: '', video_url: '' }); }
        }}>রুম তৈরি করুন</button>
      </>}
    </div>
  </div>;
}

function WatchRoom({ id, me, go, onLeave }: any) {
  const { data, err, loading, load } = useLoad('/watch-party/rooms/' + id, [id]);
  const [text, setText] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSentRef = useRef(0);
  const room = data?.room || data || null;
  // প্রতি ৩ সেকেন্ডে রুমের অবস্থা টানা (সিঙ্ক + চ্যাট)
  useEffect(() => {
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [id]);
  const state = room ? (parseMaybe(room.state, room.state) || {}) : {};
  const isHost = !!(me && room && Number(pick(room, 'host_id', 'owner_id', 'created_by')) === me.id);
  // হোস্টের অবস্থার সঙ্গে ভিডিও মেলানো: ২ সেকেন্ডের বেশি ফারাক হলে seek
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !room || isHost) return;
    const pos = Number(pick(state, 'position', 'time') ?? 0);
    const playing = !!(state.playing ?? state.is_playing);
    const updated = pick(state, 'updated_at');
    let expected = pos;
    if (playing && updated) {
      const t = new Date(String(updated).endsWith('Z') || String(updated).includes('+')
        ? String(updated) : String(updated) + 'Z').getTime();
      if (!isNaN(t)) expected = pos + Math.max(0, (Date.now() - t) / 1000);
    }
    if (Math.abs(v.currentTime - expected) > 2) { try { v.currentTime = expected; } catch { /* */ } }
    if (playing && v.paused) v.play().catch(() => { /* ব্রাউজার আটকালে নিজে ▶ চাপতে হবে */ });
    if (!playing && !v.paused) v.pause();
  }, [data]);
  if (loading && !data) return <Empty text="রুম লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  if (!room) return <Empty text="রুমটি পাওয়া যায়নি।" />;
  const members = arr(room, 'members');
  const chat = arr(room, 'chat', 'messages');
  const control = async (action: string, position?: number) => {
    const now = Date.now();
    if (now - lastSentRef.current < 400) return; // একই ঘটনা বারবার পাঠানো আটকানো
    lastSentRef.current = now;
    try {
      await api(`/watch-party/rooms/${id}/control`, 'POST',
        { action, position: position ?? videoRef.current?.currentTime ?? 0 });
      load();
    } catch (e) { errMsg(e); }
  };
  const sendChat = async () => {
    if (!text.trim()) return;
    const r = await act(() => api(`/watch-party/rooms/${id}/chat`, 'POST', { text: text.trim() }), '', load);
    if (r) setText('');
  };
  return <div className="card">
    <div className="row">
      <h3 style={{ flex: 1, margin: 0 }}>🎬 {room.title || 'ওয়াচ পার্টি'}</h3>
      {isHost && <span className="pill">👑 আপনি হোস্ট</span>}
      <button className="btn small grey" onClick={onLeave}>রুম ছাড়ুন</button>
    </div>
    {members.length > 0 && <p className="muted">👥 {members.map((m: any) =>
      pick(m, 'name', 'user_name') || 'সদস্য').join(', ')}</p>}
    <video ref={videoRef} className="p9-video" src={pick(room, 'video_url', 'media_url', 'url')}
      controls playsInline preload="metadata"
      onPlay={() => { if (isHost) control('play'); }}
      onPause={() => { if (isHost) control('pause'); }}
      onSeeked={() => { if (isHost) control('seek'); }} />
    {isHost
      ? <div className="row" style={{ marginTop: 8 }}>
          <button className="btn small green" onClick={() => { videoRef.current?.play().catch(() => {}); control('play'); }}>▶️ সবার জন্য চালান</button>
          <button className="btn small" onClick={() => { videoRef.current?.pause(); control('pause'); }}>⏸ সবার জন্য থামান</button>
          <button className="btn small grey" onClick={() => control('seek')}>⏩ এই জায়গায় সবাইকে আনুন</button>
        </div>
      : <p className="muted">হোস্ট চালালে/থামালে আপনার ভিডিও নিজে নিজে মিলে যাবে। ভিডিও না চললে একবার ▶ চাপুন (ব্রাউজারের নিয়ম)।</p>}
    <h3 style={{ marginTop: 14 }}>💬 চ্যাট</h3>
    <div className="p9-chat">
      {chat.length === 0 && <p className="muted">এখনো কোনো বার্তা নেই — প্রথম বার্তা লিখুন।</p>}
      {chat.map((m: any, i: number) => (
        <div key={m.id ?? i} className={'p9-chatmsg' + (me && Number(pick(m, 'user_id', 'sender_id')) === me.id ? ' mine' : '')}>
          <b>{pick(m, 'name', 'user_name', 'sender_name') || 'সদস্য'}</b>{' '}
          <span>{pick(m, 'text', 'body', 'message')}</span>
          <div className="muted">{dt(m.created_at)}</div>
        </div>))}
    </div>
    {me ? <div className="row" style={{ marginTop: 8 }}>
        <input style={{ flex: 1 }} placeholder="বার্তা লিখুন…" value={text}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendChat()} />
        <button className="btn" onClick={sendChat}>পাঠান</button>
      </div>
      : <p className="muted">চ্যাট করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p>}
  </div>;
}

/* ================= 💌 কার্ড ও সার্টিফিকেট ================= */
export function Creative9View({ me, go }: any) {
  const inviteCode = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('invite') || '' : '';
  const [tab, setTab] = useState(inviteCode ? 'invite' : 'meme');
  return <div>
    <div className="card"><h2>💌 কার্ড ও সার্টিফিকেট</h2>
      <p className="muted">মিম, স্টিকার, কোলাজ বানান; দাওয়াত কার্ড পাঠিয়ে RSVP নিন; সার্টিফিকেট তৈরি ও যাচাই করুন।</p>
      <Tabs tab={tab} set={setTab} tabs={[
        ['meme', '🖼 মিম-স্টিকার-কোলাজ'], ['invite', '💌 দাওয়াত কার্ড'], ['cert', '🏅 সার্টিফিকেট'],
      ]} />
    </div>
    {tab === 'meme' && <MemeStickerCollage me={me} go={go} />}
    {tab === 'invite' && <InvitationsTab me={me} go={go} initialCode={inviteCode} />}
    {tab === 'cert' && <CertificatesTab me={me} go={go} />}
  </div>;
}

/* ---- canvas হেল্পার ---- */
function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const canvasBlob = (cv: HTMLCanvasElement, type = 'image/png', q?: number) =>
  new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('ছবি তৈরি করা যায়নি'))), type, q));
async function downloadCanvas(cv: HTMLCanvasElement | null, name: string) {
  if (!cv) return;
  try { downloadBlob(await canvasBlob(cv), name); toast('ডাউনলোড হচ্ছে ⬇️'); } catch (e) { errMsg(e); }
}
async function postCanvasToFeed(cv: HTMLCanvasElement | null, body: string, go: any) {
  if (!cv) return;
  try {
    const blob = await canvasBlob(cv, 'image/jpeg', 0.9);
    const up = await uploadFile(new File([blob], 'jago-simanto.jpg', { type: 'image/jpeg' }));
    await api('/posts', 'POST', { type: 'photo', body, media_url: up.url, media_kind: 'image', audience: 'public' });
    toast('ফিডে পোস্ট হয়েছে ✅'); go('home');
  } catch (e) { errMsg(e); }
}
function loadImgFile(file: File): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = () => rej(new Error('ছবি পড়া যায়নি'));
    img.src = URL.createObjectURL(file);
  });
}
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale, dh = img.height * scale;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); ctx.restore();
}
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of String(text || '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
  }
  return out;
}
const FONT9 = "'Noto Sans Bengali', system-ui, sans-serif";
const PhotoPick9 = ({ label, multiple, onFiles }: { label: string; multiple?: boolean; onFiles: (f: File[]) => void }) => (
  <label className="btn grey" style={{ display: 'inline-block', margin: '4px 6px 4px 0' }}>{label}
    <input type="file" accept="image/*" multiple={multiple} style={{ display: 'none' }}
      onChange={(e) => { const fs = [...(e.target.files || [])]; if (fs.length) onFiles(fs); e.target.value = ''; }} /></label>
);
function CanvasActions({ cvRef, me, go, fileName, postBody }: any) {
  return <div className="row" style={{ marginTop: 8 }}>
    <button className="btn small" onClick={() => downloadCanvas(cvRef.current, fileName)}>⬇️ ডাউনলোড</button>
    {me
      ? <button className="btn small green" onClick={() => postCanvasToFeed(cvRef.current, postBody, go)}>📤 ফিডে পোস্ট করুন</button>
      : <button className="btn small grey" onClick={() => go('auth')}>📤 পোস্ট করতে লগইন করুন</button>}
  </div>;
}

function MemeStickerCollage({ me, go }: any) {
  const [mode, setMode] = useState('meme');
  return <div className="card">
    <Chips items={[['meme', '😂 মিম'], ['sticker', '🏷 স্টিকার'], ['collage', '🖼 কোলাজ']]}
      value={mode} set={setMode} />
    {mode === 'meme' && <MemeTool me={me} go={go} />}
    {mode === 'sticker' && <StickerTool me={me} go={go} />}
    {mode === 'collage' && <CollageTool me={me} go={go} />}
  </div>;
}
function MemeTool({ me, go }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [top, setTop] = useState('');
  const [bottom, setBottom] = useState('');
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const W = 1080, H = 1080; cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#222'; ctx.fillRect(0, 0, W, H);
    if (img) drawCover(ctx, img, 0, 0, W, H);
    else {
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = `700 52px ${FONT9}`;
      ctx.fillText('🖼 এখানে আপনার ছবি বসবে', W / 2, H / 2);
    }
    const drawText = (text: string, atTop: boolean) => {
      const t = text.trim(); if (!t) return;
      let size = 92; let lines: string[] = [];
      while (size > 34) {
        ctx.font = `900 ${size}px ${FONT9}`;
        lines = wrapLines(ctx, t, W * 0.92);
        if (lines.length <= 3) break;
        size -= 8;
      }
      ctx.textAlign = 'center';
      lines.forEach((line, i) => {
        const y = atTop ? 40 + size + i * (size * 1.15) : H - 40 - (lines.length - 1 - i) * (size * 1.15);
        ctx.lineWidth = Math.max(6, size / 8); ctx.strokeStyle = '#000';
        ctx.strokeText(line, W / 2, y);
        ctx.fillStyle = '#fff'; ctx.fillText(line, W / 2, y);
      });
    };
    drawText(top, true); drawText(bottom, false);
  }, [img, top, bottom]);
  return <div>
    <PhotoPick9 label="🖼 ছবি বাছুন" onFiles={async ([f]) => { try { setImg(await loadImgFile(f)); } catch (e) { errMsg(e); } }} />
    <input placeholder="উপরের লেখা" value={top} onChange={(e) => setTop(e.target.value)} />
    <input placeholder="নিচের লেখা" value={bottom} onChange={(e) => setBottom(e.target.value)} />
    <canvas ref={cvRef} className="p9-canvas" />
    <CanvasActions cvRef={cvRef} me={me} go={go} fileName="meme.png" postBody={top || bottom || 'মিম 😂'} />
  </div>;
}
function StickerTool({ me, go }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [emoji, setEmoji] = useState('😂');
  const [border, setBorder] = useState('#0a7d3b');
  const [text, setText] = useState('');
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const S = 720; cv.width = S; cv.height = S;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = border;
    ctx.beginPath(); ctx.roundRect(0, 0, S, S, 90); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.roundRect(26, 26, S - 52, S - 52, 70); ctx.clip();
    if (img) drawCover(ctx, img, 26, 26, S - 52, S - 52);
    else { ctx.fillStyle = '#f0f2f5'; ctx.fillRect(26, 26, S - 52, S - 52); }
    ctx.restore();
    if (!img) {
      ctx.fillStyle = '#333'; ctx.textAlign = 'center'; ctx.font = `700 44px ${FONT9}`;
      ctx.fillText('🖼 ছবি বাছুন', S / 2, S / 2);
    }
    if (emoji.trim()) {
      ctx.font = '150px serif'; ctx.textAlign = 'center';
      ctx.fillText(emoji.trim(), S - 120, S - 60);
    }
    if (text.trim()) {
      ctx.font = `900 64px ${FONT9}`; ctx.textAlign = 'center';
      ctx.lineWidth = 10; ctx.strokeStyle = '#000';
      ctx.strokeText(text.trim(), S / 2, S - 56);
      ctx.fillStyle = '#fff'; ctx.fillText(text.trim(), S / 2, S - 56);
    }
  }, [img, emoji, border, text]);
  return <div>
    <PhotoPick9 label="🖼 ছবি বাছুন" onFiles={async ([f]) => { try { setImg(await loadImgFile(f)); } catch (e) { errMsg(e); } }} />
    <div className="p9-formgrid">
      <input placeholder="ইমোজি (😂❤️🔥)" value={emoji} onChange={(e) => setEmoji(e.target.value)} />
      <label>বর্ডারের রং<input type="color" className="p9-color" value={border}
        onChange={(e) => setBorder(e.target.value)} /></label>
      <input placeholder="নিচের লেখা (ঐচ্ছিক)" value={text} onChange={(e) => setText(e.target.value)} />
    </div>
    <canvas ref={cvRef} className="p9-canvas" />
    <CanvasActions cvRef={cvRef} me={me} go={go} fileName="sticker.png" postBody={text || 'স্টিকার 🏷'} />
  </div>;
}
function CollageTool({ me, go }: any) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [imgs, setImgs] = useState<HTMLImageElement[]>([]);
  const [title, setTitle] = useState('');
  useEffect(() => {
    const cv = cvRef.current; if (!cv) return;
    const W = 1080, H = 1080; cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, H);
    const n = imgs.length;
    const gap = 10;
    const cells: [number, number, number, number][] =
      n <= 1 ? [[0, 0, W, H]]
      : n === 2 ? [[0, 0, W / 2 - gap / 2, H], [W / 2 + gap / 2, 0, W / 2 - gap / 2, H]]
      : n === 3 ? [[0, 0, W / 2 - gap / 2, H],
          [W / 2 + gap / 2, 0, W / 2 - gap / 2, H / 2 - gap / 2],
          [W / 2 + gap / 2, H / 2 + gap / 2, W / 2 - gap / 2, H / 2 - gap / 2]]
      : [[0, 0, W / 2 - gap / 2, H / 2 - gap / 2], [W / 2 + gap / 2, 0, W / 2 - gap / 2, H / 2 - gap / 2],
          [0, H / 2 + gap / 2, W / 2 - gap / 2, H / 2 - gap / 2],
          [W / 2 + gap / 2, H / 2 + gap / 2, W / 2 - gap / 2, H / 2 - gap / 2]];
    if (!n) {
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `700 50px ${FONT9}`;
      ctx.fillText('🖼 ২–৪টি ছবি বাছুন', W / 2, H / 2);
    }
    imgs.slice(0, 4).forEach((im, i) => drawCover(ctx, im, ...cells[i]));
    if (title.trim()) {
      ctx.font = `900 72px ${FONT9}`; ctx.textAlign = 'center';
      ctx.lineWidth = 12; ctx.strokeStyle = '#000';
      ctx.strokeText(title.trim(), W / 2, H - 50);
      ctx.fillStyle = '#fff'; ctx.fillText(title.trim(), W / 2, H - 50);
    }
  }, [imgs, title]);
  return <div>
    <PhotoPick9 label="🖼 ছবি বাছুন (২–৪টি)" multiple onFiles={async (fs) => {
      try { setImgs(await Promise.all(fs.slice(0, 4).map(loadImgFile))); } catch (e) { errMsg(e); }
    }} />
    <span className="muted">{bn(imgs.length)}টি ছবি বাছা হয়েছে</span>
    <input placeholder="শিরোনাম (ঐচ্ছিক)" value={title} onChange={(e) => setTitle(e.target.value)} />
    <canvas ref={cvRef} className="p9-canvas" />
    <CanvasActions cvRef={cvRef} me={me} go={go} fileName="collage.png" postBody={title || 'কোলাজ 🖼'} />
  </div>;
}

/* ---- 💌 দাওয়াত ---- */
function InvitationsTab({ me, go, initialCode }: any) {
  const { data, err, loading, load } = useLoad(me ? '/invitations' : null, [me?.id]);
  const [f, setF] = useState<any>({ title: '', host_name: '', event_date: '', venue: '', message: '' });
  const [code, setCode] = useState(initialCode || '');
  const [inv, setInv] = useState<any>(null);
  const [rsvp, setRsvp] = useState<any>({ name: '', phone: '', status: 'coming', guests: 1, message: '' });
  const [rsvpDone, setRsvpDone] = useState(false);
  const mine = arr(data, 'invitations', 'mine');
  const openCode = async (c?: string) => {
    const v = (c ?? code).trim(); if (!v) return toast('দাওয়াতের কোড লিখুন');
    try { const r = await api('/invitations/code/' + encodeURIComponent(v)); setInv(r?.invitation || r); setRsvpDone(false); }
    catch (e) { setInv(null); errMsg(e); }
  };
  useEffect(() => { if (initialCode) openCode(initialCode); }, []);
  const linkFor = (c: string) => window.location.origin + window.location.pathname + '?invite=' + encodeURIComponent(c);
  return <div>
    <div className="card"><h3>💌 দাওয়াত খুলুন (কোড দিয়ে)</h3>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="দাওয়াতের কোড" value={code}
          onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && openCode()} />
        <button className="btn" onClick={() => openCode()}>খুলুন</button>
      </div>
      {inv && <div className="p9-invitation" style={{ marginTop: 12 }}>
        <div style={{ fontSize: 40 }}>💌</div>
        <h2>{inv.title || 'দাওয়াত'}</h2>
        {pick(inv, 'host_name', 'host') && <div>আয়োজক: <b>{pick(inv, 'host_name', 'host')}</b></div>}
        {pick(inv, 'event_date', 'date') && <div>📅 {dt(pick(inv, 'event_date', 'date'))}</div>}
        {inv.venue && <div>📍 {inv.venue}</div>}
        {inv.message && <p style={{ whiteSpace: 'pre-wrap' }}>{inv.message}</p>}
        <div className="muted">কোড: {pick(inv, 'code', 'invite_code') || code}</div>
        {rsvpDone ? <div className="p9-note" style={{ marginTop: 10 }}>✅ আপনার উত্তর পৌঁছেছে — ধন্যবাদ!</div> : <>
          <h3 style={{ marginTop: 14 }}>আসবেন তো? (RSVP)</h3>
          <input placeholder="আপনার নাম *" value={rsvp.name} onChange={(e) => setRsvp({ ...rsvp, name: e.target.value })} />
          <div className="p9-formgrid">
            <input placeholder="মোবাইল" inputMode="tel" value={rsvp.phone} onChange={(e) => setRsvp({ ...rsvp, phone: e.target.value })} />
            <label>কতজন আসবেন<input type="number" min="1" value={rsvp.guests}
              onChange={(e) => setRsvp({ ...rsvp, guests: e.target.value })} /></label>
          </div>
          <Chips items={[['coming', '✅ আসব ইনশাআল্লাহ'], ['maybe', '🤔 হয়তো'], ['not_coming', '❌ আসতে পারব না']]}
            value={rsvp.status} set={(v) => setRsvp({ ...rsvp, status: v })} />
          <input placeholder="শুভেচ্ছা বার্তা (ঐচ্ছিক)" value={rsvp.message}
            onChange={(e) => setRsvp({ ...rsvp, message: e.target.value })} />
          <button className="btn green" onClick={async () => {
            if (!rsvp.name.trim()) return toast('আপনার নাম লিখুন');
            const c = String(pick(inv, 'code', 'invite_code') || code).trim();
            const r = await act(() => api('/invitations/code/' + encodeURIComponent(c) + '/rsvp', 'POST',
              { ...rsvp, name: rsvp.name.trim(), guests: Number(rsvp.guests || 1) }), 'উত্তর পাঠানো হয়েছে ✅');
            if (r) setRsvpDone(true);
          }}>উত্তর পাঠান</button>
        </>}
      </div>}
    </div>
    <div className="card"><h3>➕ দাওয়াত কার্ড তৈরি করুন</h3>
      {!me ? <p className="muted">কার্ড তৈরি করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button>
        {' '}(দাওয়াত খোলা ও RSVP সবার জন্য)</p> : <>
        <input placeholder="অনুষ্ঠানের নাম * (বিয়ে/মিলাদ/জন্মদিন…)" value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="p9-formgrid">
          <input placeholder="আয়োজকের নাম" value={f.host_name} onChange={(e) => setF({ ...f, host_name: e.target.value })} />
          <label>তারিখ ও সময়<input type="datetime-local" value={f.event_date}
            onChange={(e) => setF({ ...f, event_date: e.target.value })} /></label>
          <input placeholder="স্থান/ঠিকানা" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} />
        </div>
        <textarea placeholder="দাওয়াতের বার্তা" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
        <button className="btn green" onClick={async () => {
          if (!f.title.trim()) return toast('অনুষ্ঠানের নাম লিখুন');
          const r = await act(() => api('/invitations', 'POST', { ...f, title: f.title.trim() }),
            'দাওয়াত কার্ড তৈরি হয়েছে 💌', load);
          const c = pick(r?.invitation || r, 'code', 'invite_code');
          if (c) { setCode(String(c)); openCode(String(c)); }
          if (r) setF({ title: '', host_name: '', event_date: '', venue: '', message: '' });
        }}>কার্ড তৈরি করুন</button>
      </>}
    </div>
    {me && <div className="card"><h3>💌 আমার দাওয়াত ({bn(mine.length)})</h3>
      {loading && !data && <p className="muted">লোড হচ্ছে…</p>}
      {err && !data && <LoadErr err={err} retry={load} />}
      {data && mine.length === 0 && <p className="muted">এখনো কোনো দাওয়াত কার্ড তৈরি করেননি।</p>}
      {mine.map((x: any) => {
        const c = String(pick(x, 'code', 'invite_code') || '');
        const rsvps = arr(x, 'rsvps');
        return <div key={x.id ?? c} className="p9-item">
          <b>{x.title}</b>
          <div className="muted">{pick(x, 'event_date', 'date') ? '📅 ' + dt(pick(x, 'event_date', 'date')) : ''}
            {x.venue ? ' · 📍 ' + x.venue : ''}
            {pick(x, 'rsvp_count') !== undefined ? ' · উত্তর ' + bn(x.rsvp_count) + 'টি' : ''}</div>
          {c && <div className="row" style={{ marginTop: 6 }}>
            <span className="pill">কোড: {c}</span>
            <button className="btn small grey" onClick={() =>
              navigator.clipboard?.writeText(linkFor(c)).then(() => toast('লিংক কপি হয়েছে ✅'))}>🔗 লিংক কপি</button>
            <button className="btn small" onClick={() => { setCode(c); openCode(c); window.scrollTo(0, 0); }}>খুলুন</button>
          </div>}
          {rsvps.length > 0 && <div style={{ marginTop: 8 }}><b>উত্তর ({bn(rsvps.length)})</b>
            {rsvps.map((r: any, i: number) => <div key={r.id ?? i} className="p9-row">
              <span style={{ flex: 1 }}><b>{r.name}</b>
                <span className="muted">{r.phone ? ' · ' + r.phone : ''}{r.message ? ' · ' + r.message : ''}</span></span>
              <span>{r.status === 'coming' ? '✅ আসবেন' : r.status === 'maybe' ? '🤔 হয়তো' : '❌ আসবেন না'}
                {r.guests ? ' (' + bn(r.guests) + ' জন)' : ''}</span></div>)}
          </div>}
        </div>;
      })}
    </div>}
  </div>;
}

/* ---- 🏅 সার্টিফিকেট ---- */
function CertificatesTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad(me ? '/certificates' : null, [me?.id]);
  const [f, setF] = useState<any>({ recipient_name: '', title: '', issuer: '', date: today(), description: '' });
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState<any>(null);
  const [sel, setSel] = useState<any>(null);
  const mine = arr(data, 'certificates', 'mine');
  const certCard = (c: any) => (
    <div className="p9-cert p9-print-target">
      <div style={{ fontSize: 44 }}>🏅</div>
      <div className="muted">জাগো সীমান্ত — সত্যের সন্ধানে, মানুষের পাশে।</div>
      <h2>{pick(c, 'title') || 'সার্টিফিকেট'}</h2>
      <div>এই সার্টিফিকেট প্রদান করা হলো</div>
      <div className="p9-cert-name">{pick(c, 'recipient_name', 'name')}</div>
      {c.description && <p style={{ whiteSpace: 'pre-wrap' }}>{c.description}</p>}
      <div className="p9-kv" style={{ textAlign: 'left', marginTop: 14 }}>
        <div><span className="muted">প্রদানকারী: </span><b>{pick(c, 'issuer', 'issuer_name') || '—'}</b></div>
        <div><span className="muted">তারিখ: </span><b>{dOnly(pick(c, 'date', 'issued_at', 'created_at'))}</b></div>
        <div><span className="muted">যাচাই কোড: </span><b>{pick(c, 'code', 'verify_code', 'verification_code') || '—'}</b></div>
      </div>
      <div className="muted">উপরের কোড দিয়ে এই পেজের যাচাই বাক্সে সার্টিফিকেটটি যাচাই করা যাবে।</div>
    </div>);
  return <div>
    <div className="card"><h3>🔎 সার্টিফিকেট যাচাই করুন</h3>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="যাচাই কোড লিখুন" value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (document.getElementById('p9-verify-btn') as HTMLButtonElement)?.click()} />
        <button id="p9-verify-btn" className="btn" onClick={async () => {
          if (!code.trim()) return toast('যাচাই কোড লিখুন');
          try {
            const r = await api('/certificates/verify/' + encodeURIComponent(code.trim()));
            setVerified(r?.certificate || r);
          } catch (e) { setVerified(null); errMsg(e); }
        }}>যাচাই করুন</button>
      </div>
      {verified && <div style={{ marginTop: 12 }}>
        <div className="p9-note">✅ সার্টিফিকেটটি সঠিক বলে পাওয়া গেছে।</div>
        {certCard(verified)}
      </div>}
    </div>
    <div className="card"><h3>➕ সার্টিফিকেট তৈরি করুন</h3>
      {!me ? <p className="muted">তৈরি করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button>
        {' '}(যাচাই সবার জন্য খোলা)</p> : <>
        <input placeholder="যাকে দেবেন তার নাম *" value={f.recipient_name}
          onChange={(e) => setF({ ...f, recipient_name: e.target.value })} />
        <div className="p9-formgrid">
          <input placeholder="সার্টিফিকেটের নাম (কোর্স/অর্জন)" value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })} />
          <input placeholder="প্রদানকারী প্রতিষ্ঠান/নাম" value={f.issuer}
            onChange={(e) => setF({ ...f, issuer: e.target.value })} />
          <label>তারিখ<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        </div>
        <textarea placeholder="বিবরণ (কীসের জন্য দেওয়া হলো)" value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })} />
        <button className="btn green" onClick={async () => {
          if (!f.recipient_name.trim()) return toast('গ্রহীতার নাম লিখুন');
          const r = await act(() => api('/certificates', 'POST', { ...f, recipient_name: f.recipient_name.trim() }),
            'সার্টিফিকেট তৈরি হয়েছে 🏅', load);
          const c = r?.certificate || r;
          if (c && (c.recipient_name || c.title)) setSel(c);
          if (r) setF({ recipient_name: '', title: '', issuer: '', date: today(), description: '' });
        }}>তৈরি করুন</button>
      </>}
    </div>
    {sel && <div className="card">{certCard(sel)}
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn small" onClick={printOnly}>🖨 প্রিন্ট করুন</button>
        <button className="btn small grey" onClick={() => setSel(null)}>বন্ধ করুন</button>
      </div></div>}
    {me && <div className="card"><h3>🏅 আমার সার্টিফিকেট ({bn(mine.length)})</h3>
      {loading && !data && <p className="muted">লোড হচ্ছে…</p>}
      {err && !data && <LoadErr err={err} retry={load} />}
      {data && mine.length === 0 && <p className="muted">এখনো কোনো সার্টিফিকেট তৈরি করেননি।</p>}
      {mine.map((c: any, i: number) => (
        <div key={c.id ?? i} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{pick(c, 'recipient_name', 'name')}</b> — {c.title || 'সার্টিফিকেট'}
            <div className="muted">{dOnly(pick(c, 'date', 'created_at'))}
              {pick(c, 'code', 'verify_code') ? ' · কোড: ' + pick(c, 'code', 'verify_code') : ''}</div>
          </div>
          <button className="btn small" onClick={() => setSel(c)}>দেখুন</button>
        </div>))}
    </div>}
  </div>;
}

/* ================= 💊 স্বাস্থ্য ও ভল্ট ================= */
export function HealthVaultView({ me, go }: any) {
  const [tab, setTab] = useState('health');
  return <div>
    <div className="card"><h2>💊 স্বাস্থ্য ও ভল্ট</h2>
      <p className="muted">ওষুধ ও টিকার হিসাব, নিজের কাগজপত্রের নিরাপদ ভল্ট, কৃষি পরামর্শ, বাজার-সোনা-রেমিট্যান্স আর ড্রাইভিং অনুশীলন।</p>
      <Tabs tab={tab} set={setTab} tabs={[
        ['health', '💊 ওষুধ-টিকা'], ['vault', '📂 কাগজপত্র ভল্ট'], ['agri', '🌾 কৃষি পরামর্শ'],
        ['market', '📈 বাজার-সোনা-রেমিট্যান্স'], ['driving', '🚗 ড্রাইভিং'],
      ]} />
    </div>
    {tab === 'health' && <Health9Tab me={me} go={go} />}
    {tab === 'vault' && <VaultTab me={me} go={go} />}
    {tab === 'agri' && <AgriTab me={me} go={go} />}
    {tab === 'market' && <Market9Tab me={me} go={go} />}
    {tab === 'driving' && <DrivingTab me={me} go={go} />}
  </div>;
}

/* ---- 💊 ওষুধ-টিকা ---- */
function Health9Tab({ me, go }: any) {
  const { data, err, loading, load } = useLoad(me ? '/health9' : null, [me?.id]);
  const [mf, setMf] = useState<any>({ name: '', dose: '', time: '', schedule: '', note: '' });
  const [cf, setCf] = useState<any>({ name: '', birthdate: '' });
  if (!me) return <LoginNote go={go} text="ওষুধ ও টিকার হিসাব আপনার নিজের — দেখতে/রাখতে লগইন করুন।" />;
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const medicines = arr(data, 'medicines');
  const vaccinations = arr(data, 'vaccinations');
  const epi = arr(data, 'epi_schedule', 'schedule');
  const children = arr(data, 'children');
  return <div>
    <div className="card"><h3>💊 আমার ওষুধ ({bn(medicines.length)})</h3>
      {medicines.length === 0 && <p className="muted">এখনো কোনো ওষুধ যোগ করেননি।</p>}
      {medicines.map((m: any) => (
        <div key={m.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{m.name}</b>{m.dose && <span className="pill">{m.dose}</span>}
            <div className="muted">{pick(m, 'time', 'schedule') ? '🕐 ' + pick(m, 'time', 'schedule') : ''}
              {m.note ? ' · ' + m.note : ''}
              {pick(m, 'last_taken_at', 'taken_at') ? ' · শেষ খেয়েছেন ' + dt(pick(m, 'last_taken_at', 'taken_at')) : ''}</div>
          </div>
          <button className="btn small green" onClick={() =>
            act(() => api(`/health9/medicines/${m.id}/taken`, 'POST', {}), 'ওষুধ খাওয়া হয়েছে বলে দেওয়া হলো ✅', load)}>
            ✅ খেয়েছি</button>
        </div>))}
      <input placeholder="ওষুধের নাম *" value={mf.name} onChange={(e) => setMf({ ...mf, name: e.target.value })} />
      <div className="p9-formgrid">
        <input placeholder="মাত্রা (১টি/৫ মি.লি.)" value={mf.dose} onChange={(e) => setMf({ ...mf, dose: e.target.value })} />
        <input placeholder="সময় (সকাল ৮টা, রাত ১০টা)" value={mf.time} onChange={(e) => setMf({ ...mf, time: e.target.value })} />
        <input placeholder="নিয়ম (প্রতিদিন/সপ্তাহে)" value={mf.schedule} onChange={(e) => setMf({ ...mf, schedule: e.target.value })} />
      </div>
      <input placeholder="নোট (খাবারের আগে/পরে…)" value={mf.note} onChange={(e) => setMf({ ...mf, note: e.target.value })} />
      <button className="btn" onClick={async () => {
        if (!mf.name.trim()) return toast('ওষুধের নাম লিখুন');
        const r = await act(() => api('/health9/medicines', 'POST', { ...mf, name: mf.name.trim() }),
          'ওষুধ যোগ হয়েছে ✅', load);
        if (r) setMf({ name: '', dose: '', time: '', schedule: '', note: '' });
      }}>➕ ওষুধ যোগ করুন</button>
      <p className="muted">⚠️ ওষুধ সবসময় চিকিৎসকের পরামর্শ অনুযায়ী খাবেন — এই হিসাব শুধু মনে রাখার জন্য।</p>
    </div>

    <div className="card"><h3>👶 শিশু ও টিকা</h3>
      {children.length === 0 && <p className="muted">এখনো কোনো শিশু যোগ করেননি।</p>}
      {children.map((c: any) => <div key={c.id} className="p9-row">
        <span style={{ flex: 1 }}>👶 <b>{c.name}</b>
          <span className="muted">{pick(c, 'birthdate', 'dob') ? ' · জন্ম ' + dOnly(pick(c, 'birthdate', 'dob')) : ''}</span></span>
      </div>)}
      <div className="p9-formgrid">
        <input placeholder="শিশুর নাম *" value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} />
        <label>জন্মতারিখ<input type="date" value={cf.birthdate}
          onChange={(e) => setCf({ ...cf, birthdate: e.target.value })} /></label>
      </div>
      <button className="btn" onClick={async () => {
        if (!cf.name.trim() || !cf.birthdate) return toast('শিশুর নাম ও জন্মতারিখ দিন');
        const r = await act(() => api('/health9/children', 'POST', { name: cf.name.trim(), birthdate: cf.birthdate }),
          'শিশু যোগ হয়েছে 👶 টিকার তারিখ তৈরি হবে', load);
        if (r) setCf({ name: '', birthdate: '' });
      }}>➕ শিশু যোগ করুন</button>

      {vaccinations.length > 0 && <><h3 style={{ marginTop: 14 }}>💉 টিকার তালিকা ({bn(vaccinations.length)})</h3>
        {vaccinations.map((v: any, i: number) => {
          const done = !!(v.done || v.done_at || v.status === 'done' || v.status === 'completed');
          return <div key={v.id ?? i} className="p9-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{pick(v, 'vaccine', 'vaccine_name', 'name') || 'টিকা'}</b>
              {pick(v, 'child_name') && <span className="pill">{v.child_name}</span>}
              <div className="muted">{pick(v, 'due_date', 'date') ? '📅 ' + dOnly(pick(v, 'due_date', 'date')) : ''}
                {pick(v, 'age_label', 'age') ? ' · ' + pick(v, 'age_label', 'age') : ''}
                {done ? ' · দেওয়া হয়েছে ✅' : ''}</div>
            </div>
            {!done && v.id && <button className="btn small green" onClick={() =>
              act(() => api(`/health9/vaccinations/${v.id}/done`, 'POST', {}), 'টিকা দেওয়া হয়েছে ✅', load)}>
              ✅ দেওয়া হয়েছে</button>}
          </div>;
        })}</>}
      {epi.length > 0 && <><h3 style={{ marginTop: 14 }}>📋 ইপিআই টিকার সময়সূচি</h3>
        <div className="tablewrap"><table>
          <thead><tr><th>বয়স</th><th>টিকা</th><th>বিবরণ</th></tr></thead>
          <tbody>{epi.map((x: any, i: number) => (
            <tr key={x.id ?? i}>
              <td>{typeof x === 'string' ? x : pick(x, 'age', 'age_label', 'when') || '—'}</td>
              <td><b>{typeof x === 'string' ? '' : pick(x, 'vaccine', 'name', 'vaccines') || '—'}</b></td>
              <td>{typeof x === 'string' ? '' : pick(x, 'note', 'description', 'details') || ''}</td>
            </tr>))}</tbody></table></div>
        <p className="muted">সরকারি ইপিআই কেন্দ্রে টিকা ফ্রি — নিকটস্থ কেন্দ্রে কার্ড নিয়ে যাবেন।</p></>}
    </div>
  </div>;
}

/* ---- 📂 ভল্ট ---- */
const VAULT_CATS: [string, string][] = [
  ['nid', '🪪 জাতীয় পরিচয়পত্র'], ['passport', '🛂 পাসপোর্ট'], ['birth', '👶 জন্ম নিবন্ধন'],
  ['certificate', '🏅 সার্টিফিকেট'], ['land', '🏞 জমির কাগজ'], ['license', '🚗 লাইসেন্স'],
  ['other', '📄 অন্যান্য'],
];
function VaultTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad(me ? '/vault' : null, [me?.id]);
  const [f, setF] = useState<any>({ title: '', category: 'nid', expiry_date: '' });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me) return <LoginNote go={go} text="কাগজপত্র ভল্ট একান্তই আপনার নিজের — লগইন ছাড়া খোলা যাবে না।" />;
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const docs = arr(data, 'docs', 'documents');
  const expiring = arr(data, 'expiring_soon');
  const openDoc = async (d: any) => {
    try {
      const r = await api(`/vault/${d.id}/file`);
      const url = pick(r, 'data_url', 'url', 'file_url') || pick(r?.doc || {}, 'data_url', 'url');
      if (!url) return toast('ফাইলটি পাওয়া যায়নি');
      if (String(url).startsWith('data:')) {
        const a = document.createElement('a');
        a.href = url; a.download = pick(d, 'file_name', 'title') || 'document';
        document.body.appendChild(a); a.click(); a.remove();
        toast('ডাউনলোড হচ্ছে ⬇️');
      } else window.open(url, '_blank', 'noreferrer');
    } catch (e) { errMsg(e); }
  };
  return <div>
    <div className="p9-note">🔒 ভল্টের কাগজপত্র শুধু আপনিই দেখতে পারবেন — অন্য কেউ নয়।
      তবু খুব গোপন কাগজ (পাসওয়ার্ড ইত্যাদি) এখানে রাখবেন না, আর নিজের অ্যাকাউন্টের পাসওয়ার্ড কারো সঙ্গে ভাগ করবেন না।</div>
    {expiring.length > 0 && <div className="p9-note">⏰ মেয়াদ শেষ হতে চলেছে: {expiring.map((d: any) =>
      `${d.title || 'কাগজ'} (${dOnly(d.expiry_date)})`).join(', ')} — নবায়নের ব্যবস্থা করুন।</div>}
    <div className="card"><h3>📂 আমার কাগজপত্র ({bn(docs.length)})</h3>
      {docs.length === 0 && <p className="muted">এখনো কোনো কাগজ রাখেননি।</p>}
      {docs.map((d: any) => (
        <div key={d.id} className="p9-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{d.title}</b>{' '}
            <span className="pill">{VAULT_CATS.find(([k]) => k === d.category)?.[1] || d.category || 'কাগজ'}</span>
            <div className="muted">{pick(d, 'file_name') || ''}
              {d.expiry_date ? ' · মেয়াদ শেষ ' + dOnly(d.expiry_date) : ''} · {dt(d.created_at)}</div>
          </div>
          <button className="btn small" onClick={() => openDoc(d)}>📂 খুলুন/ডাউনলোড</button>
          <button className="btn small grey" onClick={() => {
            if (confirm('এই কাগজটি ভল্ট থেকে মুছে ফেলবেন?'))
              act(() => api(`/vault/${d.id}/delete`, 'POST', {}), 'মুছে ফেলা হয়েছে', load);
          }}>🗑</button>
        </div>))}
    </div>
    <div className="card"><h3>➕ কাগজ রাখুন</h3>
      <input placeholder="কাগজের নাম * (আমার এনআইডি…)" value={f.title}
        onChange={(e) => setF({ ...f, title: e.target.value })} />
      <div className="p9-formgrid">
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {VAULT_CATS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <label>মেয়াদ শেষের তারিখ (থাকলে)<input type="date" value={f.expiry_date}
          onChange={(e) => setF({ ...f, expiry_date: e.target.value })} /></label>
      </div>
      <label className="btn grey" style={{ display: 'inline-block', margin: '4px 6px 4px 0' }}>
        📎 ফাইল/ছবি বাছুন
        <input type="file" style={{ display: 'none' }}
          onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }} />
      </label>
      <span className="muted">{file ? file.name + ' (' + bn(Math.round(file.size / 1024)) + ' KB)' : 'কোনো ফাইল বাছা হয়নি'}</span>
      <div style={{ marginTop: 8 }}>
        <button className="btn green" disabled={busy} onClick={async () => {
          if (!f.title.trim()) return toast('কাগজের নাম লিখুন');
          if (!file) return toast('ফাইল/ছবি বাছুন');
          if (file.size > 8 * 1024 * 1024) return toast('ফাইলটি অনেক বড় (৮ MB-এর বেশি) — ছোট ফাইল দিন');
          setBusy(true);
          try {
            const dataUrl = await fileToDataUrl(file);
            await api('/vault', 'POST', { title: f.title.trim(), category: f.category,
              expiry_date: f.expiry_date || null, file_name: file.name, data_url: dataUrl });
            toast('ভল্টে রাখা হয়েছে 🔒');
            setF({ title: '', category: 'nid', expiry_date: '' }); setFile(null); load();
          } catch (e) { errMsg(e); }
          setBusy(false);
        }}>🔒 ভল্টে রাখুন</button>
      </div>
    </div>
  </div>;
}

/* ---- 🌾 কৃষি পরামর্শ ---- */
function AgriTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/agri-advice', []);
  const [q, setQ] = useState<any>({ title: '', body: '', crop: '' });
  const [ans, setAns] = useState<Record<number, string>>({});
  const [openGuide, setOpenGuide] = useState<number | null>(null);
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const guides = arr(data, 'guides');
  const questions = arr(data, 'questions');
  return <div>
    {data?.disclaimer && <div className="p9-note">🌾 {data.disclaimer}</div>}
    <div className="card"><h3>📖 কৃষি নির্দেশিকা ({bn(guides.length)})</h3>
      {guides.length === 0 && <p className="muted">এখনো কোনো নির্দেশিকা নেই।</p>}
      {guides.map((g: any, i: number) => (
        <div key={g.id ?? i} className="p9-item">
          <div className="row">
            <b style={{ flex: 1 }}>{pick(g, 'title', 'name')}</b>
            {pick(g, 'crop', 'category') && <span className="pill">{pick(g, 'crop', 'category')}</span>}
            <button className="btn small grey" onClick={() => setOpenGuide(openGuide === i ? null : i)}>
              {openGuide === i ? 'বন্ধ করুন' : 'পড়ুন'}</button>
          </div>
          {openGuide === i && <div style={{ whiteSpace: 'pre-wrap', marginTop: 8, lineHeight: 1.8 }}>
            {pick(g, 'body', 'content', 'description', 'text') || ''}</div>}
        </div>))}
    </div>
    <div className="card"><h3>❓ কৃষকের প্রশ্ন ({bn(questions.length)})</h3>
      {questions.length === 0 && <p className="muted">এখনো কোনো প্রশ্ন হয়নি — প্রথম প্রশ্নটি করুন।</p>}
      {questions.map((x: any) => {
        const answers = arr(x, 'answers');
        return <div key={x.id} className="p9-item">
          <b>{x.title}</b>{pick(x, 'crop') && <span className="pill">{x.crop}</span>}
          <div className="muted">{pick(x, 'name', 'user_name') || ''} · {dt(x.created_at)}</div>
          {pick(x, 'body', 'question') && <div style={{ whiteSpace: 'pre-wrap' }}>{pick(x, 'body', 'question')}</div>}
          {answers.map((a: any, i: number) => (
            <div key={a.id ?? i} className="p9-answer">
              <b>{pick(a, 'name', 'user_name') || 'উত্তরদাতা'}</b>{' '}
              <span>{pick(a, 'body', 'text', 'answer')}</span>
              <div className="muted">{dt(a.created_at)}</div>
            </div>))}
          {me ? <div className="row" style={{ marginTop: 6 }}>
              <input style={{ flex: 1 }} placeholder="উত্তর লিখুন…" value={ans[x.id] || ''}
                onChange={(e) => setAns({ ...ans, [x.id]: e.target.value })} />
              <button className="btn small" onClick={async () => {
                if (!(ans[x.id] || '').trim()) return toast('উত্তর লিখুন');
                const r = await act(() => api(`/agri-advice/questions/${x.id}/answers`, 'POST',
                  { body: ans[x.id].trim(), text: ans[x.id].trim() }), 'উত্তর দেওয়া হয়েছে ✅', load);
                if (r) setAns({ ...ans, [x.id]: '' });
              }}>উত্তর দিন</button>
            </div>
            : <p className="muted">উত্তর দিতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p>}
        </div>;
      })}
    </div>
    <div className="card"><h3>➕ প্রশ্ন করুন</h3>
      {!me ? <p className="muted">প্রশ্ন করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        <input placeholder="প্রশ্নের শিরোনাম *" value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} />
        <input placeholder="ফসল (ধান/সবজি/মাছ…)" value={q.crop} onChange={(e) => setQ({ ...q, crop: e.target.value })} />
        <textarea placeholder="সমস্যাটি বিস্তারিত লিখুন" value={q.body} onChange={(e) => setQ({ ...q, body: e.target.value })} />
        <button className="btn green" onClick={async () => {
          if (!q.title.trim()) return toast('প্রশ্নের শিরোনাম লিখুন');
          const r = await act(() => api('/agri-advice/questions', 'POST',
            { title: q.title.trim(), body: q.body, question: q.body, crop: q.crop }),
            'প্রশ্ন পাঠানো হয়েছে ✅', load);
          if (r) setQ({ title: '', body: '', crop: '' });
        }}>প্রশ্ন পাঠান</button>
      </>}
    </div>
  </div>;
}

/* ---- 📈 বাজার-সোনা-রেমিট্যান্স ---- */
function LineChart({ points }: { points: { label: string; value: number }[] }) {
  if (points.length < 2) return null;
  const W = 320, H = 110, pad = 8;
  const vals = points.map((p) => p.value);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || 1;
  const xy = points.map((p, i) => [
    pad + (i / (points.length - 1)) * (W - pad * 2),
    H - pad - ((p.value - min) / span) * (H - pad * 2),
  ]);
  const up = vals[vals.length - 1] >= vals[0];
  return <svg className="p9-chart" viewBox={`0 0 ${W} ${H}`} role="img"
    aria-label={'দামের গ্রাফ: ' + points.map((p) => p.label + ' ' + p.value).join(', ')}>
    <polyline fill="none" stroke={up ? '#c8102e' : '#0a7d3b'} strokeWidth="2.5"
      points={xy.map(([x, y]) => x + ',' + y).join(' ')} />
    {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill={up ? '#c8102e' : '#0a7d3b'} />)}
  </svg>;
}
function Market9Tab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/market9', []);
  const [rem, setRem] = useState<any>({ amount: '', currency: 'USD', rate: '' });
  const [remResult, setRemResult] = useState<any>(null);
  const [goldF, setGoldF] = useState<any>({ price: '', unit: 'ভরি', date: today(), note: '' });
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  // series: {item:[{date,price}]} অথবা [{item,date,price}] — দুটোই সামলানো
  const groups: Record<string, { label: string; value: number }[]> = {};
  const rawSeries = data?.series;
  if (Array.isArray(rawSeries)) {
    rawSeries.forEach((r: any) => {
      const item = pick(r, 'item', 'name', 'product') || 'পণ্য';
      (groups[item] = groups[item] || []).push({
        label: dOnly(pick(r, 'date', 'created_at')), value: Number(pick(r, 'price', 'value') || 0) });
    });
  } else if (rawSeries && typeof rawSeries === 'object') {
    Object.entries(rawSeries).forEach(([item, rows]: any) => {
      groups[item] = arr(rows, 'points', 'data').map((r: any) => ({
        label: dOnly(pick(r, 'date', 'created_at')), value: Number(pick(r, 'price', 'value') || 0) }));
    });
  }
  const gold = data?.gold;
  const goldLinks = arr(data, 'gold_links', 'links');
  return <div>
    <div className="card"><h3>📈 বাজারদর</h3>
      {Object.keys(groups).length === 0 &&
        <p className="muted">এখনো বাজারদরের তথ্য নেই — তথ্য এলে এখানে দাম ও গ্রাফ দেখা যাবে।</p>}
      {Object.entries(groups).map(([item, points]) => {
        const last = points[points.length - 1];
        const prev = points[points.length - 2];
        const diff = prev ? last.value - prev.value : 0;
        return <div key={item} className="p9-item">
          <div className="row"><b style={{ flex: 1 }}>{item}</b>
            <b>{taka(last?.value)}</b>
            {prev && <span className={diff > 0 ? 'p9-up' : diff < 0 ? 'p9-down' : 'muted'}>
              {diff > 0 ? '▲ ' + taka(diff) : diff < 0 ? '▼ ' + taka(-diff) : '— একই'}</span>}
          </div>
          <div className="muted">{points[0]?.label} — {last?.label}</div>
          <LineChart points={points} />
        </div>;
      })}
    </div>
    <div className="card"><h3>🥇 সোনার দাম</h3>
      {gold ? (Array.isArray(gold)
        ? gold.map((g: any, i: number) => <div key={g.id ?? i} className="p9-row">
            <span style={{ flex: 1 }}><b>{pick(g, 'label', 'type', 'name') || 'সোনা'}</b>
              <span className="muted"> {dOnly(pick(g, 'date', 'created_at'))}{g.note ? ' · ' + g.note : ''}</span></span>
            <b>{taka(pick(g, 'price', 'value'))}{g.unit ? '/' + g.unit : ''}</b></div>)
        : <div>
            <div className="p9-bigscore">{taka(pick(gold, 'price', 'value'))}
              {gold.unit ? <span style={{ fontSize: 16 }}>/{gold.unit}</span> : null}</div>
            <Entries obj={gold} labels={{ date: 'তারিখ', note: 'নোট', source: 'সূত্র' }} />
          </div>)
        : <p className="muted">সোনার হালনাগাদ দাম এখনো দেওয়া হয়নি। নিচের অফিসিয়াল লিংকে দেখে নিন।</p>}
      {goldLinks.map((l: any, i: number) => {
        const url = typeof l === 'string' ? l : pick(l, 'url', 'href');
        const label = typeof l === 'string' ? l : pick(l, 'label', 'name', 'title') || url;
        return url ? <a key={i} className="btn small grey" style={{ display: 'inline-block', margin: '4px 6px 4px 0' }}
          href={url} target="_blank" rel="noreferrer">{label} (বাইরের লিংক) ↗</a> : null;
      })}
      {isStaff(me) && <div style={{ marginTop: 12 }}>
        <b>✍️ সোনার দাম হাতে দিন (শুধু স্টাফ)</b>
        <div className="p9-formgrid">
          <input type="number" min="0" placeholder="দাম (৳)" value={goldF.price}
            onChange={(e) => setGoldF({ ...goldF, price: e.target.value })} />
          <input placeholder="একক (ভরি/গ্রাম)" value={goldF.unit}
            onChange={(e) => setGoldF({ ...goldF, unit: e.target.value })} />
          <label>তারিখ<input type="date" value={goldF.date}
            onChange={(e) => setGoldF({ ...goldF, date: e.target.value })} /></label>
        </div>
        <input placeholder="নোট/সূত্র" value={goldF.note} onChange={(e) => setGoldF({ ...goldF, note: e.target.value })} />
        <button className="btn small" onClick={async () => {
          if (!(Number(goldF.price) > 0)) return toast('সোনার দাম লিখুন');
          await act(() => api('/market9/gold', 'POST', { ...goldF, price: Number(goldF.price) }),
            'সোনার দাম দেওয়া হয়েছে ✅', load);
        }}>দাম প্রকাশ করুন</button>
      </div>}
    </div>
    <div className="card"><h3>💸 রেমিট্যান্স হিসাব</h3>
      <p className="muted">বিদেশ থেকে টাকা পাঠালে কত টাকা পাবেন, হিসাব করুন।</p>
      <div className="p9-formgrid">
        <input type="number" min="0" placeholder="পরিমাণ" value={rem.amount}
          onChange={(e) => setRem({ ...rem, amount: e.target.value })} />
        <select value={rem.currency} onChange={(e) => setRem({ ...rem, currency: e.target.value })}>
          {['USD', 'SAR', 'AED', 'QAR', 'KWD', 'OMR', 'MYR', 'GBP', 'EUR', 'SGD'].map((c) =>
            <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="number" min="0" placeholder="রেট (১ একক = কত ৳, জানা থাকলে)" value={rem.rate}
          onChange={(e) => setRem({ ...rem, rate: e.target.value })} />
      </div>
      <button className="btn green" onClick={async () => {
        if (!(Number(rem.amount) > 0)) return toast('পরিমাণ লিখুন');
        try {
          const r = await api('/market9/remittance', 'POST', {
            amount: Number(rem.amount), currency: rem.currency, from_currency: rem.currency,
            ...(rem.rate ? { rate: Number(rem.rate) } : {}),
          });
          setRemResult(r?.result || r);
        } catch (e) {
          // সার্ভার হিসাব না দিলে নিজের দেওয়া রেটে সৎ হিসাব
          if (Number(rem.rate) > 0) {
            setRemResult({ amount: Number(rem.amount), currency: rem.currency,
              rate: Number(rem.rate), total_bdt: Number(rem.amount) * Number(rem.rate),
              note: 'আপনার দেওয়া রেটে হিসাব' });
          } else errMsg(e);
        }
      }}>হিসাব করুন</button>
      {remResult && <div style={{ marginTop: 10 }}>
        <div className="p9-bigscore">
          {pick(remResult, 'total_bdt', 'bdt', 'converted', 'result_bdt') !== undefined
            ? taka(pick(remResult, 'total_bdt', 'bdt', 'converted', 'result_bdt')) : 'হিসাব হয়েছে'}
        </div>
        <Entries obj={remResult} labels={{ amount: 'পরিমাণ', currency: 'মুদ্রা', rate: 'রেট (৳)',
          total_bdt: 'মোট (৳)', fee: 'ফি', note: 'নোট' }} />
        <p className="muted">আসল রেট ব্যাংক/এক্সচেঞ্জ হাউস অনুযায়ী বদলায় — পাঠানোর আগে যাচাই করে নিন।</p>
      </div>}
    </div>
  </div>;
}

/* ---- 🚗 ড্রাইভিং ---- */
function DrivingTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad('/driving', []);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<any>(null);
  const [vf, setVf] = useState<any>({ vehicle_no: '', type: 'রেজিস্ট্রেশন', expiry_date: '', note: '' });
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const questions = arr(data, 'questions');
  const docs = arr(data, 'my_vehicle_docs', 'vehicle_docs', 'docs');
  const optionsOf = (x: any) => arr(parseMaybe(pick(x, 'options', 'options_json'), []), 'options')
    .map((o: any) => typeof o === 'string' ? o : pick(o, 'text', 'label') || String(o));
  return <div>
    <div className="card"><h3>🚗 ড্রাইভিং লাইসেন্স অনুশীলন পরীক্ষা ({bn(questions.length)}টি প্রশ্ন)</h3>
      {questions.length === 0 && <p className="muted">এখনো কোনো প্রশ্ন নেই।</p>}
      {questions.map((x: any, i: number) => (
        <div key={x.id ?? i} className="p9-item">
          <b>{bn(i + 1)}. {pick(x, 'q', 'question', 'text')}</b>
          <div style={{ marginTop: 6 }}>
            {optionsOf(x).map((o: string, j: number) => (
              <label key={j} className={'p9-option' + (answers[i] === j ? ' active' : '')}>
                <input type="radio" name={'dq' + i} checked={answers[i] === j}
                  onChange={() => setAnswers({ ...answers, [i]: j })} />
                <span>{'কখগঘঙচ'[j] || bn(j + 1)}. {o}</span>
              </label>))}
          </div>
          {result && arr(result, 'details', 'answers')[i] && (() => {
            const d = arr(result, 'details', 'answers')[i];
            const ok = d.correct === true || d.is_correct === true;
            return <div className={ok ? 'p9-down' : 'p9-up'}>
              {ok ? '✅ সঠিক' : '❌ ভুল'}{pick(d, 'explanation', 'note') ? ' — ' + pick(d, 'explanation', 'note') : ''}</div>;
          })()}
        </div>))}
      {questions.length > 0 && <>
        <p className="muted">উত্তর দিয়েছেন {bn(Object.keys(answers).length)}/{bn(questions.length)}টি</p>
        <button className="btn green" onClick={async () => {
          const list = questions.map((_: any, i: number) => answers[i] ?? null);
          try {
            const r = await api('/driving/quiz/submit', 'POST', { answers: list });
            setResult(r?.result || r);
            toast('ফলাফল এসেছে 🚗'); window.scrollTo(0, 0);
          } catch (e) { errMsg(e); }
        }}>✅ উত্তর জমা দিন</button>
      </>}
      {result && <div style={{ textAlign: 'center', marginTop: 12 }}>
        <div className="p9-bigscore">
          {pick(result, 'score', 'correct') !== undefined
            ? bn(pick(result, 'score', 'correct')) + ' / ' + bn(pick(result, 'total') ?? questions.length)
            : 'জমা হয়েছে ✅'}
        </div>
        <Entries obj={result} labels={{ score: 'নম্বর', correct: 'সঠিক', wrong: 'ভুল', total: 'মোট' }} />
      </div>}
    </div>
    <div className="card"><h3>🚙 আমার গাড়ির কাগজপত্র</h3>
      {!me ? <p className="muted">গাড়ির কাগজ রাখতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button></p> : <>
        {docs.length === 0 && <p className="muted">এখনো কোনো কাগজ যোগ করেননি।</p>}
        {docs.map((d: any) => (
          <div key={d.id} className="p9-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{pick(d, 'vehicle_no', 'number', 'title') || 'গাড়ি'}</b>{' '}
              <span className="pill">{pick(d, 'type', 'doc_type') || 'কাগজ'}</span>
              <div className="muted">{d.expiry_date ? 'মেয়াদ শেষ ' + dOnly(d.expiry_date) : ''}
                {d.note ? ' · ' + d.note : ''}</div>
            </div>
            <button className="btn small grey" onClick={async () => {
              if (!confirm('এই কাগজটি মুছে ফেলবেন?')) return;
              const r = await act(() => api(`/driving/vehicle-docs/${d.id}/delete`, 'POST', {}), 'মুছে ফেলা হয়েছে', load);
              if (!r) await act(() => api(`/driving/vehicle-docs/${d.id}`, 'DELETE'), 'মুছে ফেলা হয়েছে', load);
            }}>🗑</button>
          </div>))}
        <div className="p9-formgrid">
          <input placeholder="গাড়ির নম্বর" value={vf.vehicle_no}
            onChange={(e) => setVf({ ...vf, vehicle_no: e.target.value })} />
          <select value={vf.type} onChange={(e) => setVf({ ...vf, type: e.target.value })}>
            {['রেজিস্ট্রেশন', 'ট্যাক্স টোকেন', 'ফিটনেস', 'ড্রাইভিং লাইসেন্স', 'ইন্স্যুরেন্স', 'অন্যান্য'].map((t) =>
              <option key={t} value={t}>{t}</option>)}
          </select>
          <label>মেয়াদ শেষ<input type="date" value={vf.expiry_date}
            onChange={(e) => setVf({ ...vf, expiry_date: e.target.value })} /></label>
        </div>
        <input placeholder="নোট (ঐচ্ছিক)" value={vf.note} onChange={(e) => setVf({ ...vf, note: e.target.value })} />
        <button className="btn" onClick={async () => {
          if (!vf.vehicle_no.trim()) return toast('গাড়ির নম্বর লিখুন');
          const r = await act(() => api('/driving/vehicle-docs', 'POST',
            { ...vf, vehicle_no: vf.vehicle_no.trim() }), 'কাগজ যোগ হয়েছে ✅', load);
          if (r) setVf({ vehicle_no: '', type: 'রেজিস্ট্রেশন', expiry_date: '', note: '' });
        }}>➕ কাগজ যোগ করুন</button>
      </>}
    </div>
  </div>;
}

/* ================= 👨‍👩‍👧 পরিবার ও গ্রাম ================= */
export function FamilyVillageView({ me, go }: any) {
  const [tab, setTab] = useState('family');
  return <div>
    <div className="card"><h2>👨‍👩‍👧 পরিবার ও গ্রাম</h2>
      <p className="muted">নিজের বংশতালিকা গাছের মতো সাজিয়ে রাখুন, আর গ্রামের ডিরেক্টরিতে নিজের গ্রাম খুঁজুন/যোগ করুন।</p>
      <Tabs tab={tab} set={setTab} tabs={[['family', '👨‍👩‍👧 বংশতালিকা'], ['village', '🏘 গ্রামের ডিরেক্টরি']]} />
    </div>
    {tab === 'family' && <FamilyTab me={me} go={go} />}
    {tab === 'village' && <VillagesTab me={me} go={go} />}
  </div>;
}

/* ---- 👨‍👩‍👧 বংশতালিকা ---- */
function FamilyTab({ me, go }: any) {
  const { data, err, loading, load } = useLoad(me ? '/family' : null, [me?.id]);
  const [f, setF] = useState<any>({ name: '', relation: '', parent_id: '', birthdate: '', phone: '', note: '' });
  if (!me) return <LoginNote go={go} text="বংশতালিকা একান্তই আপনার পরিবারের — লগইন ছাড়া দেখা যাবে না।" />;
  if (loading && !data) return <Empty text="লোড হচ্ছে…" />;
  if (err && !data) return <LoadErr err={err} retry={load} />;
  const members = arr(data, 'members');
  const ids = new Set(members.map((m: any) => Number(m.id)));
  const childrenOf = (pid: any) => members.filter((m: any) =>
    Number(pick(m, 'parent_id') || 0) === Number(pid || 0));
  const roots = members.filter((m: any) => {
    const pid = Number(pick(m, 'parent_id') || 0);
    return !pid || !ids.has(pid);
  });
  const remove = async (m: any) => {
    if (!confirm(m.name + ' — এই সদস্যকে বংশতালিকা থেকে মুছে ফেলবেন?')) return;
    const r = await act(() => api(`/family/members/${m.id}/delete`, 'POST', {}), 'মুছে ফেলা হয়েছে', load);
    if (!r) await act(() => api(`/family/members/${m.id}`, 'DELETE'), 'মুছে ফেলা হয়েছে', load);
  };
  const renderNode = (m: any, depth: number, seen: Set<number>): React.ReactNode => {
    if (seen.has(Number(m.id))) return null; // চক্র আটকানো
    const next = new Set(seen); next.add(Number(m.id));
    const kids = childrenOf(m.id);
    return (
      <div key={m.id} className="p9-tree-node" style={{ marginLeft: depth ? 18 : 0 }}>
        <div className="p9-row">
          <span aria-hidden="true">{depth ? '└─' : '🌳'}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{m.name}</b>
            {pick(m, 'relation', 'relationship') && <span className="pill">{pick(m, 'relation', 'relationship')}</span>}
            <div className="muted">
              {pick(m, 'birthdate', 'dob') ? '🎂 ' + dOnly(pick(m, 'birthdate', 'dob')) : ''}
              {m.phone ? ' · 📞 ' + m.phone : ''}{m.note ? ' · ' + m.note : ''}
            </div>
          </div>
          {m.phone && <a className="btn small grey" href={'tel:' + m.phone}>📞</a>}
          <button className="btn small grey" onClick={() => remove(m)}>🗑</button>
        </div>
        {kids.map((k: any) => renderNode(k, depth + 1, next))}
      </div>);
  };
  return <div>
    <div className="p9-note">🔒 বংশতালিকা শুধু আপনিই দেখতে পারবেন — এটি প্রকাশ্য নয়।</div>
    <div className="card"><h3>🌳 আমার বংশতালিকা ({bn(members.length)} জন)</h3>
      {members.length === 0 &&
        <p className="muted">এখনো কেউ নেই। প্রথমে সবচেয়ে বড়জনকে (দাদা/নানা) যোগ করুন, তারপর তাঁর সন্তানদের “কার সন্তান” বেছে যোগ করুন — গাছ নিজে নিজে সাজবে।</p>}
      <div className="p9-tree">{roots.map((m: any) => renderNode(m, 0, new Set()))}</div>
    </div>
    <div className="card"><h3>➕ সদস্য যোগ করুন</h3>
      <input placeholder="নাম *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <div className="p9-formgrid">
        <input placeholder="সম্পর্ক (বাবা/মা/ভাই/বোন…)" value={f.relation}
          onChange={(e) => setF({ ...f, relation: e.target.value })} />
        <select value={f.parent_id} onChange={(e) => setF({ ...f, parent_id: e.target.value })}>
          <option value="">কার সন্তান? (মূল ব্যক্তি হলে খালি)</option>
          {members.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <label>জন্মতারিখ<input type="date" value={f.birthdate}
          onChange={(e) => setF({ ...f, birthdate: e.target.value })} /></label>
        <input placeholder="মোবাইল (ঐচ্ছিক)" inputMode="tel" value={f.phone}
          onChange={(e) => setF({ ...f, phone: e.target.value })} />
      </div>
      <input placeholder="নোট (ঐচ্ছিক)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      <button className="btn green" onClick={async () => {
        if (!f.name.trim()) return toast('নাম লিখুন');
        const r = await act(() => api('/family/members', 'POST', {
          name: f.name.trim(), relation: f.relation,
          parent_id: f.parent_id ? Number(f.parent_id) : null,
          birthdate: f.birthdate || null, phone: f.phone, note: f.note,
        }), 'সদস্য যোগ হয়েছে ✅', load);
        if (r) setF({ name: '', relation: '', parent_id: '', birthdate: '', phone: '', note: '' });
      }}>➕ যোগ করুন</button>
    </div>
  </div>;
}

/* ---- 🏘 গ্রাম ---- */
function VillagesTab({ me, go }: any) {
  const [q, setQ] = useState('');
  const { data, err, loading, load } = useLoad('/villages?q=' + encodeURIComponent(q), []);
  const [f, setF] = useState<any>({ name: '', union: '', upazila: '', district: '', population: '', description: '' });
  const villages = arr(data, 'villages');
  return <div>
    <div className="card"><h3>🏘 গ্রাম খুঁজুন</h3>
      <div className="row">
        <input style={{ flex: 1 }} placeholder="গ্রাম/ইউনিয়ন/উপজেলা/জেলা দিয়ে খুঁজুন" value={q}
          onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
        <button className="btn" onClick={load}>খুঁজুন</button>
      </div>
      {loading && !data && <p className="muted">লোড হচ্ছে…</p>}
      {err && !data && <LoadErr err={err} retry={load} />}
      {data && villages.length === 0 &&
        <p className="muted">এই খোঁজে কোনো গ্রাম পাওয়া যায়নি — নিচে আপনার গ্রামটি যোগ করুন।</p>}
      {villages.map((v: any, i: number) => (
        <div key={v.id ?? i} className="p9-item">
          <b>🏘 {v.name}</b>
          <div className="muted">
            {[pick(v, 'union', 'union_name') && 'ইউনিয়ন: ' + pick(v, 'union', 'union_name'),
              pick(v, 'upazila') && 'উপজেলা: ' + v.upazila,
              pick(v, 'district') && 'জেলা: ' + v.district,
              pick(v, 'population') !== undefined && 'জনসংখ্যা: ' + bn(v.population),
            ].filter(Boolean).join(' · ') || '—'}
          </div>
          {pick(v, 'description', 'about') &&
            <div style={{ whiteSpace: 'pre-wrap' }}>{pick(v, 'description', 'about')}</div>}
          {pick(v, 'added_by_name', 'name_added_by') &&
            <div className="muted">যোগ করেছেন: {pick(v, 'added_by_name', 'name_added_by')}</div>}
        </div>))}
    </div>
    <div className="card"><h3>➕ আপনার গ্রাম যোগ করুন</h3>
      {!me ? <p className="muted">গ্রাম যোগ করতে <button className="btn small" onClick={() => go('auth')}>লগইন করুন</button>
        {' '}(খোঁজা সবার জন্য খোলা)</p> : <>
        <input placeholder="গ্রামের নাম *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="p9-formgrid">
          <input placeholder="ইউনিয়ন" value={f.union} onChange={(e) => setF({ ...f, union: e.target.value })} />
          <input placeholder="উপজেলা" value={f.upazila} onChange={(e) => setF({ ...f, upazila: e.target.value })} />
          <input placeholder="জেলা" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} />
          <input type="number" min="0" placeholder="জনসংখ্যা (জানা থাকলে)" value={f.population}
            onChange={(e) => setF({ ...f, population: e.target.value })} />
        </div>
        <textarea placeholder="গ্রাম সম্পর্কে লিখুন (মসজিদ, স্কুল, বাজার, বিখ্যাত জায়গা…)"
          value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <button className="btn green" onClick={async () => {
          if (!f.name.trim()) return toast('গ্রামের নাম লিখুন');
          const r = await act(() => api('/villages', 'POST', {
            ...f, name: f.name.trim(), union_name: f.union,
            population: f.population ? Number(f.population) : null,
          }), 'গ্রাম যোগ হয়েছে 🏘', load);
          if (r) setF({ name: '', union: '', upazila: '', district: '', population: '', description: '' });
        }}>গ্রাম যোগ করুন</button>
      </>}
    </div>
  </div>;
}
