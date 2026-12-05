// Online payment of the outstanding balance for a logged-in traveller (My Trip).
//   GET  /api/pay-balance          -> { enabled, balance }            (never exposes the secret)
//   POST /api/pay-balance          -> creates a Razorpay order for the CURRENT balance (computed here, never from the browser)
//   POST /api/pay-balance-verify   { razorpay_order_id, razorpay_payment_id, razorpay_signature }
// A payment is added to the traveller's record only after (1) the HMAC signature matches and
// (2) Razorpay itself reports the payment as captured/authorized for exactly the ordered amount.
// The webhook (razorpay-webhook.js) records it too, in case the browser closes before verification.
import { readSession, getBooking, updateBooking, publicView, money, readBody } from './_lib.js';
import { payConfig, rzp, checkPaymentSignature, limited, setIndex } from './_booking.js';

const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

async function sessionBooking(req) {
  const s = readSession(req);
  if (!s) return { code: 401, error: 'Please log in.' };
  const rec = await getBooking(s.mobile);
  if (!rec || rec.disabled || String(rec.pinSalt || '').slice(0, 8) !== s.pv) return { code: 401, error: 'Please log in.' };
  return { rec, mobile: s.mobile };
}

// add a verified Razorpay payment to a traveller record (idempotent on payment id)
export function applyBalancePaid(rec, p, known, source) {
  rec.payments = rec.payments || [];
  if (rec.payments.some(x => x.ref === p.id || x.paymentId === p.id)) return null; // already recorded
  const rupees = Math.round(p.amount / 100);
  const before = money(rec).balance;
  const now = new Date().toISOString();
  rec.payments.push({
    id: 'rzp' + String(p.id).slice(-9), amount: rupees,
    kind: before != null && rupees >= before ? 'Balance payment' : 'Part payment',
    mode: 'Razorpay (online)', date: todayIST(), ref: p.id, paymentId: p.id, orderId: p.order_id,
    method: String(p.method || ''), verified: true, source, note: 'Paid online on My Trip, verified with Razorpay', addedAt: now,
  });
  if (before != null && rupees > before) rec.alerts = [...(rec.alerts || []), { at: now, msg: `Online payment ₹${rupees} is more than the balance ₹${before} at the time`, paymentId: p.id }].slice(-20);
  known.paidAt = now;
  rec.updatedAt = now;
  return rec;
}

export async function orderHandler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = payConfig();
  let sb;
  try { sb = await sessionBooking(req); } catch { return res.status(503).json({ error: 'Could not load your trip right now. Please try again in a minute.' }); }
  if (sb.error) return res.status(sb.code).json({ error: sb.error });
  const { balance } = money(sb.rec);
  if (req.method === 'GET') return res.status(200).json({ enabled: cfg.enabled, balance });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (limited(req, 20)) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
  if (!cfg.enabled) return res.status(503).json({ error: 'Online payments are not enabled yet. Please pay our team directly.' });
  if (!(balance > 0)) return res.status(400).json({ error: 'There is no balance to pay.' });
  if (balance > 500000) return res.status(400).json({ error: 'Please contact our team to pay this amount.' });

  const amount = Math.round(balance * 100);
  try {
    // reuse a recent unpaid order for the same amount (avoids piling up orders on double clicks)
    const recent = (sb.rec.rzpBalance || []).find(o => !o.paidAt && o.amount === amount && Date.now() - Date.parse(o.at) < 20 * 60e3);
    let orderId = recent && recent.id;
    if (!orderId) {
      const o = await rzp('POST', '/orders', {
        amount, currency: 'INR', receipt: `BAL-${sb.mobile}-${Date.now().toString(36)}`.slice(0, 40),
        notes: { kind: 'balance', mobile: sb.mobile, tour: String(sb.rec.tour || '').slice(0, 200) },
      });
      orderId = o.id;
      await setIndex('rzpbal', orderId, sb.mobile);
      await updateBooking(sb.mobile, rec => {
        if (!rec) return null;
        rec.rzpBalance = [...(rec.rzpBalance || []), { id: orderId, amount, at: new Date().toISOString() }].slice(-20);
        return rec;
      });
    }
    const r = sb.rec;
    return res.status(200).json({ ok: true, keyId: cfg.keyId, orderId, amount, currency: 'INR', name: r.name || '', email: r.email || '', mobile: sb.mobile, tour: r.tour || '' });
  } catch (err) {
    console.error('pay-balance order failed', err && err.message);
    return res.status(502).json({ error: 'Could not start the payment. Please try again, or pay our team directly.' });
  }
}

export async function verifyHandler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (limited(req, 60)) return res.status(429).json({ error: 'Too many attempts.' });
  const cfg = payConfig();
  if (!cfg.enabled) return res.status(503).json({ error: 'Online payments are not enabled.' });
  const b = readBody(req);
  const orderId = String(b.razorpay_order_id || ''), paymentId = String(b.razorpay_payment_id || ''), sig = String(b.razorpay_signature || '');
  try {
    const sb = await sessionBooking(req);
    if (sb.error) return res.status(sb.code).json({ error: sb.error });
    const known = (sb.rec.rzpBalance || []).find(o => o.id === orderId);
    if (!known) return res.status(400).json({ error: 'This payment does not belong to your trip.' });
    if (!checkPaymentSignature(orderId, paymentId, sig, cfg.secret)) return res.status(400).json({ error: 'Payment verification failed (signature mismatch).' });
    const p = await rzp('GET', `/payments/${encodeURIComponent(paymentId)}`);
    if (p.id !== paymentId || p.order_id !== orderId) return res.status(400).json({ error: 'Payment does not match this order.' });
    if (!['captured', 'authorized'].includes(p.status)) return res.status(400).json({ error: `Payment not completed (status: ${p.status}).` });
    if (p.amount !== known.amount || (p.currency && p.currency !== 'INR')) return res.status(400).json({ error: 'Payment amount does not match. Our team will contact you.' });
    let rec = await updateBooking(sb.mobile, r => {
      if (!r) return null;
      const k = (r.rzpBalance || []).find(o => o.id === orderId);
      return k ? applyBalancePaid(r, p, k, 'verify') : null;
    });
    if (!rec) rec = await getBooking(sb.mobile); // already recorded (e.g. by the webhook)
    return res.status(200).json({ ok: true, booking: publicView(rec) });
  } catch (err) {
    console.error('pay-balance verify failed', err && err.message);
    return res.status(502).json({ error: 'We could not confirm the payment yet. If money was debited, it will show here automatically within a few minutes.' });
  }
}
