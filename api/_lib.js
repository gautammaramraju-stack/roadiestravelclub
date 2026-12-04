// Shared helpers for the API (files starting with "_" are not routes on Vercel).
import crypto from 'node:crypto';
import { put, get, list, head } from '@vercel/blob';

export const normMobile = v => {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
};
export const sameStr = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
export const isAdmin = req => !!process.env.ADMIN_KEY && sameStr(req.headers['x-admin-key'] || '', process.env.ADMIN_KEY);

// PINs are stored only as salted scrypt hashes
export function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(pin), salt, 32).toString('hex') };
}
export const checkPin = (pin, rec) => !!rec && !!rec.pinSalt && sameStr(crypto.scryptSync(String(pin), rec.pinSalt, 32).toString('hex'), rec.pinHash);
export const newPin = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

// signed session cookie: base64url(mobile.exp).hmac
const SECRET = () => process.env.SESSION_SECRET || '';
const sign = s => crypto.createHmac('sha256', SECRET()).update(s).digest('base64url');
export function makeSession(mobile, days = 30) {
  const body = Buffer.from(`${mobile}.${Date.now() + days * 864e5}`).toString('base64url');
  return `${body}.${sign(body)}`;
}
export function readSession(req) {
  if (!SECRET()) return null;
  const m = /(?:^|;\s*)rtc_s=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [body, sig] = m[1].split('.');
  if (!body || !sig || !sameStr(sig, sign(body))) return null;
  const [mobile, exp] = Buffer.from(body, 'base64url').toString().split('.');
  return Number(exp) > Date.now() ? mobile : null;
}
export const cookie = (val, maxAge) => `rtc_s=${val}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

// bookings are stored privately, one JSON file per traveller mobile number
const bkey = m => `bookings/${m}.json`;
export async function getBooking(mobile) {
  const g = await get(bkey(mobile), { access: 'private', useCache: false }).catch(() => null);
  if (!g || g.statusCode !== 200) return null;
  return JSON.parse(await new Response(g.stream).text());
}
export async function saveBooking(rec) {
  await put(bkey(rec.mobile), JSON.stringify(rec), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
}
export async function listBookings() {
  const out = []; let cursor;
  do {
    const r = await list({ prefix: 'bookings/', cursor, limit: 1000 });
    out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const recs = [];
  for (const b of out) {
    const g = await get(b.pathname, { access: 'private', useCache: false }).catch(() => null);
    if (g && g.statusCode === 200) recs.push(JSON.parse(await new Response(g.stream).text()));
  }
  return recs;
}
// money: whole rupees. Refunds reduce the amount paid.
export const PAY_MODES = ['Cash', 'PhonePe', 'Google Pay', 'Paytm', 'Other UPI', 'Bank transfer', 'Cheque'];
export const PAY_KINDS = ['Advance', 'Part payment', 'Balance payment', 'Full payment', 'Refund'];
export function money(r) {
  const pays = r.payments || [];
  const paid = pays.reduce((t, p) => t + (p.kind === 'Refund' ? -p.amount : p.amount), 0);
  const total = Number(r.packageAmount) || 0;
  return { packageAmount: total, paid, balance: total ? total - paid : null };
}
// admin view: everything except the PIN hash
export const adminView = r => { const { pinHash, pinSalt, ...rest } = r; return { ...rest, ...money(r), hasPin: !!pinHash }; };
// traveller view: also hides internal payment notes and status history
export const publicView = r => {
  const { pinHash, pinSalt, history, payments, ...rest } = r;
  return { ...rest, ...money(r), payments: (payments || []).map(({ id, amount, kind, mode, date, ref }) => ({ id, amount, kind, mode, date, ref })).sort((a, b) => (a.date < b.date ? -1 : 1)) };
};
export { head };
