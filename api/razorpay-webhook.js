// POST /api/razorpay-webhook — Razorpay server-to-server events (payment.captured, payment.failed, order.paid).
// The X-Razorpay-Signature header is verified with RAZORPAY_WEBHOOK_SECRET over the RAW request body.
import { PAID, getOrder, updateOrder, getIndex, checkWebhookSignature, applyPaid, applyFailed } from './_booking.js';
import { updateBooking, normMobile } from './_lib.js';
import { applyBalancePaid } from './_h-balance.js';

export const config = { api: { bodyParser: false } };

export async function rawBody(req) {
  // read the stream first: touching req.body on Vercel would JSON-parse (and re-serialising changes the bytes)
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  const chunks = [];
  if (typeof req[Symbol.asyncIterator] === 'function') for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  if (chunks.length) return Buffer.concat(chunks);
  const b = req.body;
  if (typeof b === 'string') return Buffer.from(b);
  if (Buffer.isBuffer(b)) return b;
  return Buffer.alloc(0); // a pre-parsed object cannot be verified byte-for-byte: signature check will fail
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret) return res.status(503).json({ error: 'Webhook not configured' });
  let raw;
  try { raw = await rawBody(req); } catch { return res.status(400).json({ error: 'Bad body' }); }
  if (!checkWebhookSignature(raw, String(req.headers['x-razorpay-signature'] || ''), secret)) return res.status(400).json({ error: 'Invalid signature' });

  let ev; try { ev = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).json({ error: 'Bad JSON' }); }
  const type = ev.event;
  const eventId = String(req.headers['x-razorpay-event-id'] || '');
  const pay = ev.payload?.payment?.entity || null;
  const ord = ev.payload?.order?.entity || null;
  if (!['payment.captured', 'payment.failed', 'order.paid'].includes(type) || !pay) return res.status(200).json({ ok: true, ignored: true });

  try {
    const orderId = pay.order_id || ord?.id || '';
    // balance payments from My Trip (traveller records, not online-booking orders)
    const balMobile = normMobile(pay.notes?.mobile || ord?.notes?.mobile || '') && (pay.notes?.kind === 'balance' || ord?.notes?.kind === 'balance' || String(ord?.receipt || '').startsWith('BAL-'))
      ? normMobile(pay.notes?.mobile || ord?.notes?.mobile) : (orderId && await getIndex('rzpbal', orderId));
    if (balMobile) {
      if (type === 'payment.failed') return res.status(200).json({ ok: true, balance: true, failed: true });
      if (pay.status !== 'captured' && pay.status !== 'authorized') return res.status(200).json({ ok: true, ignored: true });
      const out = await updateBooking(balMobile, r => {
        if (!r) return null;
        const k = (r.rzpBalance || []).find(o => o.id === orderId);
        if (!k) { console.error('webhook: balance order not on record', orderId); return null; }
        if (pay.amount !== k.amount || (pay.currency && pay.currency !== 'INR')) {
          r.alerts = [...(r.alerts || []), { at: new Date().toISOString(), msg: `Webhook ${type}: amount ${pay.amount} does not match ${k.amount}`, paymentId: pay.id }].slice(-20);
          return r;
        }
        return applyBalancePaid(r, pay, k, 'webhook');
      });
      return res.status(200).json({ ok: true, balance: true, recorded: !!out });
    }
    const ref = pay.notes?.bookingRef || ord?.receipt || (orderId && await getIndex('rzp', orderId)) || '';
    const o = await getOrder(ref);
    if (!o) { console.error('webhook: booking not found', type, orderId); return res.status(200).json({ ok: true, unknown: true }); }
    const known = ((o.razorpay && o.razorpay.orders) || []).find(x => x.id === orderId);
    if (!known) { console.error('webhook: order id not on booking', o.ref, orderId); return res.status(200).json({ ok: true, unknown: true }); }

    const out = await updateOrder(o.ref, x => {
      if (eventId && (x.webhookEvents || []).includes(eventId)) return null; // duplicate delivery
      if (type === 'payment.failed') {
        if (PAID.includes(x.status)) return null;
        x = applyFailed(x, pay, 'webhook');
      } else {
        if (pay.status !== 'captured' && pay.status !== 'authorized') return null;
        if (pay.amount !== known.amount || pay.amount !== Math.round(x.amount * 100) || (pay.currency && pay.currency !== 'INR')) {
          x.alerts = [...(x.alerts || []), { at: new Date().toISOString(), msg: `Webhook ${type}: amount ${pay.amount} does not match ${known.amount}`, paymentId: pay.id }].slice(-20);
          return x;
        }
        x = applyPaid(x, pay, 'webhook');
      }
      if (eventId) x.webhookEvents = [...(x.webhookEvents || []), eventId].slice(-50);
      return x;
    });
    return res.status(200).json({ ok: true, ref: out.ref, status: out.status });
  } catch (err) {
    console.error('webhook failed', err && err.message);
    return res.status(500).json({ error: 'temporary failure' }); // Razorpay retries
  }
}
