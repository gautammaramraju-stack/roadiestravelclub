// GET /api/me -> the logged-in traveller's booking (never includes the PIN hash).
import { readSession, getBooking, publicView, cookie } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const s = readSession(req);
  if (!s) return res.status(401).json({ error: 'Please log in.' });
  let rec;
  try { rec = await getBooking(s.mobile); }
  catch { return res.status(503).json({ error: 'Could not load your trip right now. Please refresh in a minute.' }); }
  // a disabled login or a reset PIN ends older sessions
  if (!rec || rec.disabled || String(rec.pinSalt || '').slice(0, 8) !== s.pv) { res.setHeader('Set-Cookie', cookie('', 0)); return res.status(401).json({ error: 'Please log in.' }); }
  return res.status(200).json({ booking: publicView(rec) });
}
