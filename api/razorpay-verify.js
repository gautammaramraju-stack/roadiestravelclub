// POST /api/razorpay-verify { ref, razorpay_order_id, razorpay_payment_id, razorpay_signature }
// 1) HMAC-SHA256(order_id|payment_id, KEY_SECRET) with timingSafeEqual  2) fetch the payment from Razorpay and check
// status/amount/order  3) only then mark the booking "Payment Successful". Never marks paid without both checks.
import { PAID, readBody, getOrder, updateOrder, payConfig, rzp, checkPaymentSignature, applyPaid, publicOrder, limited } from './_booking.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (limited(req, 60)) return res.status(429).json({ error: 'Too many attempts.' });
  const cfg = payConfig();
  if (!cfg.enabled) return res.status(503).json({ error: 'Online payments are not enabled.' });

  const b = await readBody(req);
  const orderId = String(b.razorpay_order_id || ''), paymentId = String(b.razorpay_payment_id || ''), sig = String(b.razorpay_signature || '');
  try {
    const o = await getOrder(String(b.ref || ''));
    if (!o) return res.status(404).json({ error: 'Booking not found.' });
    const known = ((o.razorpay && o.razorpay.orders) || []).find(x => x.id === orderId);
    if (!known) return res.status(400).json({ error: 'Payment does not belong to this booking.' });
    if (!checkPaymentSignature(orderId, paymentId, sig, cfg.secret)) return res.status(400).json({ error: 'Payment verification failed (signature mismatch).' });

    const p = await rzp('GET', `/payments/${encodeURIComponent(paymentId)}`);
    const expect = Math.round(o.amount * 100);
    if (p.id !== paymentId || p.order_id !== orderId) return res.status(400).json({ error: 'Payment does not match this booking.' });
    if (!['captured', 'authorized'].includes(p.status)) return res.status(400).json({ error: `Payment not completed (status: ${p.status}).` });
    if (p.amount !== known.amount || p.amount !== expect || (p.currency && p.currency !== 'INR')) {
      console.error('amount mismatch', o.ref, p.amount, known.amount, expect);
      return res.status(400).json({ error: 'Payment amount does not match the booking amount. Our team will contact you.' });
    }
    const done = await updateOrder(o.ref, x => {
      const already = PAID.includes(x.status) && (x.payments || []).some(q => q.paymentId === p.id);
      if (already) return null;
      x = applyPaid(x, p, 'verify');
      x.razorpay.signatureVerifiedAt = new Date().toISOString();
      return x;
    });
    return res.status(200).json({ ok: true, ref: done.ref, status: done.status, booking: publicOrder(done) });
  } catch (err) {
    console.error('razorpay-verify failed', err && err.message);
    return res.status(502).json({ error: 'We could not confirm the payment yet. If money was debited, it will be updated automatically; contact us on WhatsApp with your booking reference.' });
  }
}
