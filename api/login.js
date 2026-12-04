// POST /api/login {mobile, pin} -> sets session cookie.  DELETE /api/login -> logs out.
import { normMobile, checkPin, getBooking, makeSession, cookie } from './_lib.js';

const tries = new Map();   // per-instance brute-force guard: 8 attempts / 15 min per mobile and per IP
const blocked = k => {
  const now = Date.now(), arr = (tries.get(k) || []).filter(t => now - t < 15 * 60e3);
  tries.set(k, arr); return arr.length >= 8;
};
const note = k => tries.set(k, [...(tries.get(k) || []), Date.now()]);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'DELETE') { res.setHeader('Set-Cookie', cookie('', 0)); return res.status(200).json({ ok: true }); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env.SESSION_SECRET) return res.status(500).json({ error: 'Login is not configured yet.' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } } b = b || {};
  const mobile = normMobile(b.mobile);
  const pin = String(b.pin || '').replace(/\D/g, '');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ip';
  if (!mobile || pin.length !== 6) return res.status(400).json({ error: 'Enter your 10-digit mobile number and 6-digit trip PIN.' });
  if (blocked('m' + mobile) || blocked('i' + ip)) return res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes or contact us on WhatsApp.' });
  const rec = await getBooking(mobile).catch(() => null);
  if (!rec || !checkPin(pin, rec) || rec.disabled) {
    note('m' + mobile); note('i' + ip);
    return res.status(401).json({ error: 'Mobile number or PIN is not correct. Check the PIN we sent you on WhatsApp.' });
  }
  res.setHeader('Set-Cookie', cookie(makeSession(mobile, rec.pinSalt), 30 * 86400));
  return res.status(200).json({ ok: true });
}
