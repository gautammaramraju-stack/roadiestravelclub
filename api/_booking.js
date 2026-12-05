// Helpers for online tour booking + Razorpay (files starting with "_" are not routes on Vercel).
import crypto from 'node:crypto';
import { put, get, list } from '@vercel/blob';
import DATA from '../data/booking-tours.json' with { type: 'json' };

export { DATA };
export const STATUSES = ['Awaiting Payment', 'Payment Successful', 'Payment Failed', 'Booking Confirmed', 'Booking Cancelled', 'Refund Pending', 'Refunded'];
export const MANUAL_STATUSES = STATUSES.filter(s => s !== 'Payment Successful' && s !== 'Refunded');
export const PAID = ['Payment Successful', 'Booking Confirmed', 'Refund Pending', 'Refunded'];
export const PAYABLE = ['Awaiting Payment', 'Payment Failed'];

export const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
export const tourById = id => DATA.tours.find(t => t.id === id) || null;

export async function readBody(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  return b && typeof b === 'object' ? b : {};
}

// ---------- vehicle eligibility (pure: also inlined into the browser script by src/booking.mjs) ----------
export function classifyVehicle(make, model, rules) {
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const toks = norm(make + ' ' + model).split(' ').filter(Boolean);
  const grams = new Set();
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= toks.length; i++) {
    const g = toks.slice(i, i + n); grams.add(g.join(' ')); grams.add(g.join(''));
  }
  const hit = list => (list || []).find(k => { const kk = norm(k); return kk && (grams.has(kk) || grams.has(kk.replace(/ /g, ''))); });
  if (!toks.length) return { status: 'missing' };
  let k;
  if ((k = hit(rules.ev))) return { status: 'ev', match: k, reason: 'Electric vehicles (EV) are not allowed on this convoy.' };
  if ((k = hit(rules.auto))) return { status: 'auto', match: k, reason: 'Auto-rickshaws are not allowed on this convoy.' };
  if ((k = hit(rules.hatchback))) return { status: 'hatchback', match: k, reason: 'Small cars and hatchbacks are not allowed on this convoy.' };
  if ((k = hit(rules.suv))) return { status: 'ok', match: k };
  return { status: 'unknown', reason: 'We could not recognise this model. Tick the box to confirm it is a premium SUV equivalent (subject to organiser verification).' };
}

export const normReg = v => String(v || '').toUpperCase().replace(/[\s.\-_/]+/g, '');
export const regOk = v => { const r = normReg(v); return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(r) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(r); };

// price comes ONLY from the data file; per vehicle, never per traveller
export function priceFor(tour, city, fuel) {
  const base = tour && tour.bookable && tour.pricing && tour.pricing[city] && tour.pricing[city][fuel];
  if (!Number.isInteger(base) || base <= 0) return null;
  const additional = (tour.additionalCharges || []).filter(c => c && Number(c.amount) > 0).map(c => ({ label: clean(c.label, 80), amount: Math.round(Number(c.amount)) }));
  return { vehicleCharge: base, additional, total: base + additional.reduce((t, c) => t + c.amount, 0), currency: DATA.currency || 'INR' };
}

// ---------- storage (private Vercel Blob) ----------
const okey = ref => `orders/${ref}.json`;
const ikey = (kind, h) => `order-idx/${kind}/${h}.json`;
const OPTS = { access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60 };

async function readJSON(path) {
  const g = await get(path, { access: 'private', useCache: false });
  if (!g || g.statusCode !== 200) return null;
  const v = JSON.parse(await new Response(g.stream).text());
  if (v && typeof v === 'object') Object.defineProperty(v, '_etag', { value: g.blob && g.blob.etag, enumerable: false, writable: true });
  return v;
}
export const getOrder = ref => /^RTC-[A-Z]{3}-[A-Z0-9]{6}$/.test(String(ref || '')) ? readJSON(okey(ref)) : Promise.resolve(null);
export async function saveOrder(o, etag) {
  const opts = { ...OPTS, allowOverwrite: true };
  if (etag) opts.ifMatch = etag;
  await put(okey(o.ref), JSON.stringify(o), opts);
}
// create-only write: returns false if the order already exists
async function createOrder(o) {
  try { await put(okey(o.ref), JSON.stringify(o), { ...OPTS, allowOverwrite: false }); return true; }
  catch (e) { if (await readJSON(okey(o.ref)).catch(() => null)) return false; throw e; }
}
// read-modify-write with optimistic concurrency (etag) and retries; fn returns the new order or a falsy value for "no change"
export async function updateOrder(ref, fn, tries = 4) {
  for (let i = 0; ; i++) {
    const old = await getOrder(ref);
    if (!old) return null;
    const o = await fn(structuredClone(old));
    if (!o) return old; // nothing to change
    try { await saveOrder(o, old._etag); return o; }
    catch (e) { if (i >= tries - 1 || !/Precondition/i.test((e && (e.name + e.message)) || '')) throw e; }
  }
}
export const getIndex = async (kind, h) => { const v = await readJSON(ikey(kind, h)); return v && v.ref ? v.ref : null; };
export const setIndex = (kind, h, ref) => put(ikey(kind, h), JSON.stringify({ ref }), { ...OPTS, allowOverwrite: true });

export async function listOrders() {
  const out = []; let cursor;
  do { const r = await list({ prefix: 'orders/', cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  const recs = [];
  for (let i = 0; i < out.length; i += 20) {
    await Promise.all(out.slice(i, i + 20).map(async b => {
      try { const o = await readJSON(b.pathname); if (o) recs.push(o); } catch (e) { console.error('skip order', b.pathname, e && e.message); }
    }));
  }
  return recs.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newRef = code => `RTC-${code}-` + Array.from(crypto.randomBytes(6), x => ALPHA[x % ALPHA.length]).join('');
export async function createUniqueOrder(o, code) {
  for (let i = 0; i < 6; i++) { o.ref = newRef(code); if (await createOrder(o)) return o; }
  throw new Error('could not allocate booking reference');
}

// ---------- Razorpay ----------
export function payConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID || '', secret = process.env.RAZORPAY_KEY_SECRET || '';
  const enabled = process.env.PAYMENTS_ENABLED === 'true' && !!keyId && !!secret;
  return { enabled, keyId, secret, mode: keyId.startsWith('rzp_live_') ? 'live' : 'test' };
}
export async function rzp(method, path, body) {
  const { keyId, secret } = payConfig();
  const r = await fetch('https://api.razorpay.com/v1' + path, {
    method, headers: { Authorization: 'Basic ' + Buffer.from(`${keyId}:${secret}`).toString('base64'), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('Razorpay ' + r.status + ': ' + ((j.error && j.error.description) || 'request failed')); e.status = r.status; throw e; }
  return j;
}
const hexEq = (a, b) => {
  const x = Buffer.from(String(a || ''), 'utf8'), y = Buffer.from(String(b || ''), 'utf8');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};
export const hmacHex = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('hex');
export const checkPaymentSignature = (orderId, paymentId, sig, secret) => !!secret && hexEq(hmacHex(`${orderId}|${paymentId}`, secret), sig);
export const checkWebhookSignature = (raw, sig, secret) => !!secret && hexEq(hmacHex(raw, secret), sig);

// mark an order paid (idempotent). Caller must have verified the payment with Razorpay first.
export function applyPaid(o, p, source) {
  const now = new Date().toISOString();
  o.payments = o.payments || [];
  const prev = o.payments.find(x => x.paymentId === p.id);
  if (prev) { if (prev.status !== p.status && p.status === 'captured') prev.status = 'captured'; }
  else o.payments.push({ paymentId: p.id, orderId: p.order_id, amount: p.amount, currency: p.currency || 'INR', status: p.status, method: p.method || '', at: now, source });
  o.razorpay = { ...(o.razorpay || {}), paymentId: o.razorpay?.paymentId || p.id, paidAt: o.razorpay?.paidAt || now };
  if (!PAID.includes(o.status) && o.status !== 'Booking Cancelled') {
    o.history = [...(o.history || []), { status: 'Payment Successful', at: now, by: source }];
    o.status = 'Payment Successful';
  }
  o.updatedAt = now;
  return o;
}
export function applyFailed(o, p, source) {
  const now = new Date().toISOString();
  o.payments = o.payments || [];
  if (!o.payments.find(x => x.paymentId === p.id && x.status === 'failed'))
    o.payments.push({ paymentId: p.id, orderId: p.order_id, amount: p.amount, currency: p.currency || 'INR', status: 'failed', reason: clean(p.error_description || p.error_reason || '', 200), at: now, source });
  if (o.status === 'Awaiting Payment') { o.status = 'Payment Failed'; o.history = [...(o.history || []), { status: 'Payment Failed', at: now, by: source }]; }
  o.updatedAt = now;
  return o;
}

// public, minimal view for the customer (no internal notes)
export const publicOrder = o => ({
  ref: o.ref, tourId: o.tourId, tourName: o.tourName, tourDates: o.tourDates, status: o.status,
  startCity: o.startCity, travellers: o.travellers, name: o.customer?.name || '',
  vehicle: { make: o.vehicle?.make, model: o.vehicle?.model, reg: o.vehicle?.reg, fuel: o.vehicle?.fuel },
  pricing: o.pricing, amount: o.amount, paymentId: o.razorpay?.paymentId || '', paidAt: o.razorpay?.paidAt || '', createdAt: o.createdAt,
});

// soft per-instance rate limit
const hits = new Map();
export function limited(req, max = 30, winMs = 10 * 60 * 1000) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const now = Date.now(); const arr = (hits.get(ip) || []).filter(t => now - t < winMs);
  arr.push(now); hits.set(ip, arr);
  return arr.length > max;
}
