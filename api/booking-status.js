// GET /api/booking-status?ref=RTC-KER-XXXXXX&m=1234 — booking summary for the customer.
// The last 4 digits of the booking mobile number must match (same answer for "not found" and "wrong digits").
import { sameStr } from './_lib.js';
import { getOrder, publicOrder, limited } from './_booking.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  if (limited(req, 40)) return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const ref = String(q.ref || '').trim().toUpperCase(), m = String(q.m || '').replace(/\D/g, '');
  const nf = () => res.status(404).json({ error: 'We could not find a booking with that reference and mobile number.' });
  if (!/^\d{4}$/.test(m)) return res.status(400).json({ error: 'Enter the last 4 digits of the mobile number used for booking.' });
  try {
    const o = await getOrder(ref);
    if (!o || !sameStr(String(o.customer?.mobile || '').slice(-4), m)) return nf();
    return res.status(200).json({ ok: true, booking: publicOrder(o) });
  } catch (err) {
    console.error('booking-status failed', err && err.message);
    return res.status(500).json({ error: 'Could not load the booking. Please try again.' });
  }
}
