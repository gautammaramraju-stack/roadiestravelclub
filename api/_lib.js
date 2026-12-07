// Shared helpers for the API (files starting with "_" are not routes on Vercel).
import crypto from 'node:crypto';
import { put, get, list, head, del } from '@vercel/blob';

// Accepts 98765 43210, +91 98765 43210, 0091-98765-43210, 098765 43210 → '9876543210' (else null)
export const normMobile = v => {
  let d = String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '');
  if (d.length === 14 && d.startsWith('0091')) d = d.slice(2);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
};
export const sameStr = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
export const isAdmin = req => !!process.env.ADMIN_KEY && sameStr(req.headers['x-admin-key'] || '', process.env.ADMIN_KEY);

// PINs are checked against salted scrypt hashes
export function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(pin), salt, 32).toString('hex') };
}
export const checkPin = (pin, rec) => !!rec && !!rec.pinSalt && sameStr(crypto.scryptSync(String(pin), rec.pinSalt, 32).toString('hex'), rec.pinHash);
export const newPin = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
// Encrypted copy of the PIN so the admin dashboard can show it again (AES-256-GCM, never sent to customers or in lists).
// Key: PIN_ENC_KEY, else SESSION_SECRET. With neither set no copy is stored and the PIN cannot be viewed later.
const pinKey = () => { const s = process.env.PIN_ENC_KEY || process.env.SESSION_SECRET; return s ? crypto.createHash('sha256').update('rtc-pin-v1:' + s).digest() : null; };
export const pinViewingEnabled = () => !!pinKey();
export function encryptPin(pin) {
  const key = pinKey(); if (!key) return null;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(String(pin), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
export function decryptPin(enc) {
  const key = pinKey(); if (!key || !enc) return null;
  try {
    const buf = Buffer.from(String(enc), 'base64'); if (buf.length < 29) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }   // wrong key (secret changed) or damaged value
}
// sets pinHash/pinSalt (+ pinEnc when a key is configured) on a record; a new salt ends older sessions
export function setPin(rec, pin) {
  const h = hashPin(pin); rec.pinHash = h.hash; rec.pinSalt = h.salt;
  const enc = encryptPin(pin); if (enc) rec.pinEnc = enc; else delete rec.pinEnc;
  return rec;
}

// signed session cookie: base64url(mobile.exp).hmac
const SECRET = () => process.env.SESSION_SECRET || '';
const sign = s => crypto.createHmac('sha256', SECRET()).update(s).digest('base64url');
export function makeSession(mobile, pinSalt = '', days = 30) {
  const body = Buffer.from(`${mobile}.${Date.now() + days * 864e5}.${String(pinSalt).slice(0, 8)}`).toString('base64url');
  return `${body}.${sign(body)}`;
}
export function readSession(req) {
  if (!SECRET()) return null;
  const m = /(?:^|;\s*)rtc_s=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [body, sig] = m[1].split('.');
  if (!body || !sig || !sameStr(sig, sign(body))) return null;
  const [mobile, exp, pv = ''] = Buffer.from(body, 'base64url').toString().split('.');
  return Number(exp) > Date.now() ? { mobile, pv } : null;
}
export const cookie = (val, maxAge) => `rtc_s=${val}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

// bookings are stored privately, one JSON file per traveller mobile number
const bkey = m => `bookings/${m}.json`;
const errText = e => String((e && e.constructor && e.constructor.name) || '') + ' ' + String((e && e.name) || '') + ' ' + String((e && e.message) || '');
export const isPreconditionError = e => /Precondition/i.test(errText(e));
export const isNotFoundError = e => /BlobNotFound|does not exist|not.?found|\b404\b/i.test(errText(e));
// head() answers from the Blob API: null when the file does not exist, its metadata (incl. API etag) otherwise
const headOrNull = path => head(path).catch(e => { if (isNotFoundError(e)) return null; throw e; });
// getBooking throws on storage errors (so a failed read is never mistaken for "new customer").
// The record carries a hidden _etag so saveBooking only overwrites the version that was read.
export async function getBooking(mobile) {
  let g;
  try { g = await get(bkey(mobile), { access: 'private', useCache: false }); }
  catch (e) {
    // a missing private file can come back as an error rather than a 404: confirm with the API before failing
    if (!(await headOrNull(bkey(mobile)))) return null;
    throw e;
  }
  if (!g || g.statusCode !== 200 || !g.stream) return null;
  const rec = JSON.parse(await new Response(g.stream).text());
  Object.defineProperty(rec, '_etag', { value: (g.blob && g.blob.etag) || '', enumerable: false, writable: true });
  return rec;
}
export async function saveBooking(rec, etag) {
  const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 };
  if (etag) opts.ifMatch = etag;
  await put(bkey(rec.mobile), JSON.stringify(rec), opts);
}
// read-modify-write with retry if someone else saved in between (BlobPreconditionFailedError).
// After a conflict the etag is taken from head() (the Blob API's own format) *before* re-reading, so a
// CDN etag in a different format can never make every save of an existing customer fail.
export async function updateBooking(mobile, fn, tries = 4) {
  for (let i = 0; ; i++) {
    const h = i > 0 ? await headOrNull(bkey(mobile)) : null;
    const old = await getBooking(mobile);
    if (old && h && h.etag) old._etag = h.etag;
    const etag = old ? old._etag : undefined;
    const rec = await fn(old);
    if (!rec || rec.error) return rec;
    try { await saveBooking(rec, etag); return rec; }
    catch (e) { if (i >= tries - 1 || !isPreconditionError(e)) throw e; }
  }
}
export async function listBookings() {
  const out = []; let cursor;
  do {
    const r = await list({ prefix: 'bookings/', cursor, limit: 1000 });
    out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const recs = [];
  for (let i = 0; i < out.length; i += 20) {
    await Promise.all(out.slice(i, i + 20).map(async b => {
      try {
        const g = await get(b.pathname, { access: 'private', useCache: false });
        if (g && g.statusCode === 200) recs.push(JSON.parse(await new Response(g.stream).text()));
      } catch (e) { console.error('skip booking', b.pathname, e && e.message); }
    }));
  }
  return recs;
}
// money: whole rupees. Refunds reduce the amount paid.
export const PAY_MODES = ['Cash', 'PhonePe', 'Google Pay', 'Paytm', 'Other UPI', 'Bank transfer', 'Cheque'];
export const PAY_KINDS = ['Advance', 'Part payment', 'Balance payment', 'Full payment', 'Refund'];
// registration choices (the dashboard reads these from GET /api/admin-bookings)
export const TOURS = ['Kerala Strangers Trip – Car Convoy (25 Dec 2026 – 1 Jan 2027)', 'Bullet Ride Convoy – Srisailam & Nagarjunasagar (13–14 Feb 2027)', 'Rajasthan Royal Explorer (from 24 Feb 2027)', 'Ananthagiri Hills Ride – Ride Into The Clouds (9–10 Jan 2027)'];
export const CITIES = ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Bangalore', 'Other'];
export const FUELS = ['Petrol', 'Diesel', 'CNG', 'Hybrid', 'Other'];
// map free text (old tour names, enquiry text, Excel cells) to one of the tours above
export const matchTour = v => { const t = String(v ?? '').toLowerCase(); return !t.trim() ? null : TOURS.find(x => x.toLowerCase() === t) || (/kerala|strangers/.test(t) ? TOURS[0] : /bullet|srisailam|nagarjuna/.test(t) ? TOURS[1] : /rajasthan/.test(t) ? TOURS[2] : /ananthagiri|vikarabad/.test(t) ? TOURS[3] : null); };
export const matchCity = v => { const t = String(v ?? '').toLowerCase().replace(/[^a-z]/g, ''); if (!t) return null; return CITIES.find(c => c.toLowerCase() === t) || ({ vizag: 'Visakhapatnam', vishakapatnam: 'Visakhapatnam', visakhapatnamvizag: 'Visakhapatnam', bengaluru: 'Bangalore', hyd: 'Hyderabad', secunderabad: 'Hyderabad', vja: 'Vijayawada', bezawada: 'Vijayawada' })[t] || null; };
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const cleanText = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n);
export const cleanLine = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const parseAmount = v => { const s = String(v ?? '').replace(/[,₹\s]|rs\.?|inr|\/-/gi, ''); if (!s) return ''; const n = Number(s); return Number.isFinite(n) ? Math.round(n) : NaN; };
export const cleanReg = v => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
export const readBody = req => { let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } } return b && typeof b === 'object' ? b : {}; };
export function money(r) {
  const pays = r.payments || [];
  const paid = pays.reduce((t, p) => t + (p.kind === 'Refund' ? -p.amount : p.amount), 0);
  const total = Number(r.packageAmount) || 0;
  return { packageAmount: total, paid, balance: total ? total - paid : null };
}
// admin view: everything except the PIN hash / encrypted PIN (the PIN itself only via the reveal action)
export const adminView = r => { const { pinHash, pinSalt, pinEnc, ...rest } = r; return { ...rest, ...money(r), hasPin: !!pinHash, pinViewable: !!pinHash && !!pinEnc }; };
// traveller view: also hides internal payment notes and status history
export const publicView = r => {
  const { pinHash, pinSalt, pinEnc, history, payments, ...rest } = r;
  return { ...rest, ...money(r), payments: (payments || []).map(({ id, amount, kind, mode, date, ref }) => ({ id, amount, kind, mode, date, ref })).sort((a, b) => (a.date < b.date ? -1 : 1)) };
};
export { head };
export const deleteBooking = mobile => del(bkey(mobile));
