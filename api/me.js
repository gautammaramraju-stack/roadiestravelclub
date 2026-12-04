// GET /api/me -> the logged-in traveller's booking (never includes the PIN hash).
import { readSession, getBooking, publicView, cookie } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const mobile = readSession(req);
  if (!mobile) return res.status(401).json({ error: 'Please log in.' });
  const rec = await getBooking(mobile).catch(() => null);
  if (!rec || rec.disabled) { res.setHeader('Set-Cookie', cookie('', 0)); return res.status(401).json({ error: 'Please log in.' }); }
  return res.status(200).json({ booking: publicView(rec) });
}
