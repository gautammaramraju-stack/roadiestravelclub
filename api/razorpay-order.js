// GET  /api/razorpay-order  -> { enabled, mode } (never exposes the secret)
// POST /api/razorpay-order  { ref, mobile, acceptTerms, confirmDetails } -> creates (or reuses) a Razorpay order for a booking
import { normMobile } from './_lib.js';
import { PAID, PAYABLE, readBody, getOrder, updateOrder, setIndex, payConfig, rzp, limited } from './_booking.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = payConfig();
  if (req.method === 'GET') return res.status(200).json({ enabled: cfg.enabled, mode: cfg.enabled ? cfg.mode : null });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (limited(req, 60)) return res.status(429).json({ error: 'Too many attempts. Please try again in a few minutes.' });

  const b = await readBody(req);
  const mobile = normMobile(b.mobile);
  try {
    const o0 = await getOrder(String(b.ref || ''));
    if (!o0 || !mobile || o0.customer?.mobile !== mobile) return res.status(404).json({ error: 'Booking not found. Please add the tour to your cart again.' });
    if (b.acceptTerms !== true || b.confirmDetails !== true) return res.status(400).json({ error: 'Please accept the Terms & Conditions and confirm your details.' });
    if (PAID.includes(o0.status)) return res.status(409).json({ error: 'This booking is already paid.', paid: true, ref: o0.ref });
    if (!PAYABLE.includes(o0.status)) return res.status(409).json({ error: `This booking cannot be paid online (status: ${o0.status}). Please contact us on WhatsApp.` });

    const now = new Date().toISOString();
    let o = await updateOrder(o0.ref, x => { if (x.termsAcceptedAt) return null; x.termsAcceptedAt = now; x.updatedAt = now; return x; });

    if (!cfg.enabled) return res.status(200).json({ ok: true, disabled: true, ref: o.ref, status: o.status, amount: o.amount });

    const paise = Math.round(o.amount * 100);
    const cur = o.razorpay || {};
    let orderId = cur.orderId && cur.amount === paise && cur.mode === cfg.mode ? cur.orderId : '';
    if (!orderId) {
      const r = await rzp('POST', '/orders', {
        amount: paise, currency: 'INR', receipt: o.ref,
        notes: { bookingRef: o.ref, tour: String(o.tourName).slice(0, 200), mobile: o.customer.mobile, vehicle: o.vehicle.reg, startCity: o.startCity, fuel: o.vehicle.fuel },
      });
      if (!r.id || r.amount !== paise) throw new Error('unexpected Razorpay order response');
      orderId = r.id;
      await setIndex('rzp', orderId, o.ref);
      o = await updateOrder(o.ref, x => {
        x.razorpay = { ...(x.razorpay || {}), orderId, amount: paise, currency: 'INR', mode: cfg.mode, orderCreatedAt: now,
          orders: [...((x.razorpay && x.razorpay.orders) || []), { id: orderId, amount: paise, mode: cfg.mode, at: now }].slice(-20) };
        x.updatedAt = now; return x;
      });
    }
    return res.status(200).json({
      ok: true, keyId: cfg.keyId, orderId, amount: paise, currency: 'INR', mode: cfg.mode, ref: o.ref,
      description: `${o.tourName} · ${o.vehicle.reg}`,
      prefill: { name: o.customer.name, email: o.customer.email, contact: '+91' + o.customer.mobile },
    });
  } catch (err) {
    console.error('razorpay-order failed', err && err.message);
    return res.status(502).json({ error: 'Could not start the payment. Please try again in a moment.' });
  }
}
