// Admin: record or remove a manual payment (cash / UPI / bank transfer) against a traveller.
// POST {mobile, amount, kind, mode, date, ref, note}  → adds a payment
// DELETE {mobile, id}                                  → removes a payment
import crypto from 'node:crypto';
import { isAdmin, normMobile, getBooking, saveBooking, adminView, PAY_MODES, PAY_KINDS } from './_lib.js';

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Wrong admin key' });
  if (!['POST', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } } b = b || {};
  const mobile = normMobile(b.mobile);
  if (!mobile) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
  try {
    const rec = await getBooking(mobile);
    if (!rec) return res.status(404).json({ error: 'No booking for this mobile number. Add the traveller first.' });
    rec.payments = rec.payments || [];
    const now = new Date().toISOString();
    if (req.method === 'DELETE') {
      const before = rec.payments.length;
      rec.payments = rec.payments.filter(p => p.id !== String(b.id));
      if (rec.payments.length === before) return res.status(404).json({ error: 'Payment not found.' });
    } else {
      const amount = Math.round(Number(String(b.amount).replace(/[,₹\s]/g, '')));
      if (!(amount > 0 && amount <= 10000000)) return res.status(400).json({ error: 'Enter a valid amount in rupees.' });
      if (!PAY_MODES.includes(b.mode)) return res.status(400).json({ error: 'Choose how it was paid.' });
      const kind = PAY_KINDS.includes(b.kind) ? b.kind : 'Part payment';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : now.slice(0, 10);
      rec.payments.push({ id: crypto.randomBytes(6).toString('hex'), amount, kind, mode: b.mode, date, ref: clean(b.ref, 60), note: clean(b.note, 200), addedAt: now });
    }
    rec.updatedAt = now;
    await saveBooking(rec);
    return res.status(200).json({ ok: true, booking: adminView(rec) });
  } catch (err) {
    console.error('admin payments', err && err.message);
    return res.status(500).json({ error: 'Something went wrong saving the payment.' });
  }
}
