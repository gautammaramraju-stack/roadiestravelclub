// Admin: online bookings (orders/{ref}.json). Header x-admin-key required.
// GET ?ref=...            one booking (full admin view)
// GET ?tour=&city=&status=&q=  list with filters
// POST { ref, status, note }  manual status update. "Payment Successful" and "Refunded" can never be set manually:
// only verified Razorpay payments (verify endpoint / webhook) set "Payment Successful".
import { isAdmin } from './_lib.js';
import { DATA, STATUSES, MANUAL_STATUSES, clean, readBody, getOrder, listOrders, updateOrder } from './_booking.js';

const strip = o => { const { idemHash, webhookEvents, ...rest } = o; return rest; };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Wrong admin key' });
  try {
    if (req.method === 'GET') {
      const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
      if (q.ref) { const o = await getOrder(String(q.ref)); return o ? res.status(200).json({ order: strip(o) }) : res.status(404).json({ error: 'Not found' }); }
      const s = String(q.q || '').toLowerCase().trim();
      const all = (await listOrders()).filter(o =>
        (!q.tour || o.tourId === q.tour) && (!q.city || o.startCity === q.city) && (!q.status || o.status === q.status) &&
        (!s || [o.ref, o.customer?.name, o.customer?.mobile, o.customer?.email, o.vehicle?.reg, o.vehicle?.regNorm, o.razorpay?.paymentId, o.razorpay?.orderId].some(x => String(x || '').toLowerCase().includes(s))));
      return res.status(200).json({ statuses: STATUSES, manualStatuses: MANUAL_STATUSES,
        tours: DATA.tours.filter(t => t.bookable).map(t => ({ id: t.id, name: t.name, cities: t.cities })), orders: all.map(strip) });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }
    const b = await readBody(req);
    const status = clean(b.status, 40);
    if (!MANUAL_STATUSES.includes(status)) return res.status(400).json({ error: `"${status}" cannot be set manually. Payment Successful is set only by a verified Razorpay payment.` });
    const note = clean(b.note, 300);
    const now = new Date().toISOString();
    const o = await updateOrder(String(b.ref || ''), x => {
      if (x.status === status && !note) return null;
      x.history = [...(x.history || []), { status, at: now, by: 'admin', ...(note ? { note } : {}) }].slice(-50);
      x.status = status; x.updatedAt = now; return x;
    });
    if (!o) return res.status(404).json({ error: 'Not found' });
    return res.status(200).json({ ok: true, order: strip(o) });
  } catch (err) {
    console.error('admin-orders', err && err.message);
    return res.status(500).json({ error: 'Something went wrong.' });
  }
}
