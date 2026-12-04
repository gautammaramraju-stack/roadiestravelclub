// Admin: GET list bookings, POST create/update a booking (optionally issuing a new PIN). Header x-admin-key required.
import { isAdmin, normMobile, updateBooking, deleteBooking, listBookings, adminView, hashPin, newPin } from './_lib.js';

import guide from '../trip-guide.json' with { type: 'json' };
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Wrong admin key' });
  try {
    if (req.method === 'GET') {
      const all = (await listBookings()).map(adminView).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      return res.status(200).json({ statuses: guide.statuses, bookings: all });
    }
    if (!['POST', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } } b = b || {};
    const mobile = normMobile(b.mobile);
    if (!mobile) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    if (req.method === 'DELETE') { await deleteBooking(mobile); return res.status(200).json({ ok: true, deleted: mobile }); }
    let pin = null;
    const rec = await updateBooking(mobile, old => {
    const status = guide.statuses.includes(b.status) ? b.status : (old?.status || guide.statuses[1]);
    const now = new Date().toISOString();
    const r = {
      ...(old || {}), mobile,
      name: clean(b.name, 80) || old?.name || '',
      tour: clean(b.tour, 120) || old?.tour || 'Kerala Christmas & New Year Special (25 December 2026 – 1 January 2027)',
      city: clean(b.city, 40) || old?.city || '',
      travellers: Math.max(1, Math.min(50, parseInt(b.travellers, 10) || old?.travellers || 1)),
      status,
      payment: clean(b.payment, 120),
      packageAmount: b.packageAmount == null ? (old?.packageAmount || 0) : Math.max(0, Math.min(10000000, Math.round(Number(b.packageAmount) || 0))),
      teamMessage: clean(b.teamMessage, 600),
      disabled: !!b.disabled,
      createdAt: old?.createdAt || now, updatedAt: now,
      history: [...(old?.history || []), ...(old?.status !== status ? [{ status, at: now }] : [])].slice(-30),
    };
    pin = null;
    if (!old || b.newPin) { pin = newPin(); const h = hashPin(pin); r.pinHash = h.hash; r.pinSalt = h.salt; }
    return r;
    });
    return res.status(200).json({ ok: true, booking: adminView(rec), pin });
  } catch (err) {
    console.error('admin bookings', err && err.message);
    return res.status(500).json({ error: 'Something went wrong saving the booking.' });
  }
}
