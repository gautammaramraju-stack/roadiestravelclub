// Offline tests for online booking + Razorpay. Run: node scripts/test-booking.mjs
// @vercel/blob is replaced by an in-memory mock (module hook) and global fetch is mocked for Razorpay.
import { register } from 'node:module';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- in-memory @vercel/blob ----------
const MOCK = `
const S = globalThis.__BLOB || (globalThis.__BLOB = new Map()); let n = 0;
export class BlobError extends Error {}
export async function put(p, body, o = {}) {
  const ex = S.get(p);
  if (ex && o.allowOverwrite !== true) throw new BlobError('This blob already exists');
  if (o.ifMatch && (!ex || ex.etag !== o.ifMatch)) { const e = new BlobError('Precondition failed: ETag mismatch.'); e.name = 'BlobPreconditionFailedError'; throw e; }
  const etag = '"e' + (++n) + '"'; S.set(p, { body: String(body), etag }); return { pathname: p, etag };
}
export async function get(p) { const v = S.get(p); if (!v) return null; return { statusCode: 200, stream: new Response(v.body).body, blob: { pathname: p, etag: v.etag } }; }
export async function head(p) { if (!S.has(p)) throw new BlobError('The requested blob does not exist'); return { pathname: p }; }
export async function del(p) { S.delete(p); }
export async function list({ prefix = '' } = {}) { return { blobs: [...S.keys()].filter(k => k.startsWith(prefix)).map(pathname => ({ pathname })), hasMore: false }; }
`;
const HOOKS = `export async function resolve(s, c, next) { if (s === '@vercel/blob') return { url: ${JSON.stringify('data:text/javascript,' + encodeURIComponent(MOCK))}, shortCircuit: true }; return next(s, c); }`;
register('data:text/javascript,' + encodeURIComponent(HOOKS));
const BLOB = globalThis.__BLOB || (globalThis.__BLOB = new Map());

// ---------- mocked Razorpay REST ----------
const RZ = { orders: new Map(), payments: new Map(), calls: [] };
let on = 0;
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url); RZ.calls.push({ url: String(url), method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body });
  if (u.host !== 'api.razorpay.com') throw new Error('unexpected network call ' + url);
  const auth = (opts.headers || {}).Authorization || '';
  if (auth !== 'Basic ' + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')) return new Response(JSON.stringify({ error: { description: 'auth' } }), { status: 401 });
  if (opts.method === 'POST' && u.pathname === '/v1/orders') {
    const b = JSON.parse(opts.body); const o = { id: 'order_T' + (++on), entity: 'order', amount: b.amount, currency: b.currency, receipt: b.receipt, notes: b.notes, status: 'created' };
    RZ.orders.set(o.id, o); return new Response(JSON.stringify(o), { status: 200 });
  }
  const m = /^\/v1\/payments\/(.+)$/.exec(u.pathname);
  if (m) { const p = RZ.payments.get(decodeURIComponent(m[1])); return p ? new Response(JSON.stringify(p), { status: 200 }) : new Response(JSON.stringify({ error: { description: 'not found' } }), { status: 400 }); }
  return new Response('{}', { status: 404 });
};

// ---------- env ----------
const SECRET = 'fake_key_secret_for_tests', WHSEC = 'fake_webhook_secret';
const payOn = () => Object.assign(process.env, { PAYMENTS_ENABLED: 'true', RAZORPAY_KEY_ID: 'rzp_test_FAKEKEY123', RAZORPAY_KEY_SECRET: SECRET, RAZORPAY_WEBHOOK_SECRET: WHSEC });
const payOff = () => { delete process.env.PAYMENTS_ENABLED; };
process.env.ADMIN_KEY = 'test-admin-key';

const L = await import('../api/_booking.js');
const create = (await import('../api/booking-create.js')).default;
const rzOrder = (await import('../api/_h-razorpay-order.js')).default;
const verify = (await import('../api/_h-razorpay-verify.js')).default;
const webhook = (await import('../api/razorpay-webhook.js')).default;
const status = (await import('../api/_h-booking-status.js')).default;
const admin = (await import('../api/admin-orders.js')).default;

let ipn = 0;
async function call(fn, { method = 'POST', body, query, headers = {}, raw } = {}) {
  const req = raw !== undefined ? Readable.from([Buffer.from(raw)]) : {};
  Object.assign(req, { method, headers: { 'x-forwarded-for': '10.0.' + Math.floor(++ipn / 250) + '.' + (ipn % 250), ...headers }, query: query || {} });
  if (raw === undefined && body !== undefined) req.body = body;
  const res = { statusCode: 200, body: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { this.body = o; return this; } };
  await fn(req, res);
  return res;
}
const order = ref => JSON.parse(BLOB.get(`orders/${ref}.json`).body);
const base = (o = {}) => ({ tourId: 'kerala-strangers-trip-2026', name: 'Ravi Kumar', mobile: '9876543210', email: 'ravi@example.com', city: 'Hyderabad', make: 'Mahindra', model: 'Thar', reg: 'TS 09 AB 1234', fuel: 'Petrol', travellers: 2, ...o });
const hmac = (s, k) => crypto.createHmac('sha256', k).update(s).digest('hex');

// ---------- tiny runner ----------
const results = [];
async function test(name, fn) {
  try { await fn(); results.push([name, 'PASS', '']); }
  catch (e) { results.push([name, 'FAIL', e && e.message]); }
}
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };

// ===== pricing =====
await test('Price per city/fuel matches the spec exactly', () => {
  const t = L.tourById('kerala-strangers-trip-2026');
  const want = { Bangalore: [25000, 20000], Visakhapatnam: [35000, 30000], Hyderabad: [30000, 25000], Vijayawada: [30000, 25000] };
  for (const [c, [pe, di]] of Object.entries(want)) { eq(L.priceFor(t, c, 'Petrol').total, pe, c + ' petrol'); eq(L.priceFor(t, c, 'Diesel').total, di, c + ' diesel'); }
  eq(L.priceFor(t, 'Chennai', 'Petrol'), null, 'unknown city'); eq(L.priceFor(t, 'Hyderabad', 'CNG'), null, 'unknown fuel');
  eq(L.priceFor(t, 'Hyderabad', 'Petrol').additional, [], 'no additional charges by default');
  eq(L.priceFor(L.tourById('bullet-ride-convoy'), 'Hyderabad', 'Petrol'), null, 'upcoming tour not bookable');
});
await test('Server computes amount from data file (ignores client amount)', async () => {
  const r = await call(create, { body: base({ mobile: '9000000001', reg: 'AP 39 CD 4321', city: 'Visakhapatnam', fuel: 'Diesel', amount: 1, price: 1 }) });
  eq(r.statusCode, 200); eq(r.body.amount, 30000);
});

// ===== eligibility =====
await test('EV models rejected (keywords + "EV"/"electric")', async () => {
  const evs = [['Tata', 'Nexon EV'], ['MG', 'ZS EV'], ['Maruti', 'e-Vitara'], ['BYD', 'Atto 3'], ['Mahindra', 'BE 6'], ['Mahindra', 'XEV 9e'], ['Hyundai', 'Ioniq 5'], ['Kia', 'EV6'], ['Tata', 'Curvv EV'], ['Tata', 'Punch EV'], ['Hyundai', 'Creta Electric'], ['Mahindra', 'XUV400'], ['Some', 'Electric SUV']];
  for (const [mk, md] of evs) eq(L.classifyVehicle(mk, md, L.DATA.vehicleRules).status, 'ev', md);
  const r = await call(create, { body: base({ mobile: '9000000002', make: 'Tata', model: 'Nexon EV', reg: 'TS08EV0001' }) });
  eq(r.statusCode, 400); ok(/Electric/i.test(r.body.errors.model), 'error message');
});
await test('Hatchbacks & auto-rickshaws rejected', async () => {
  for (const md of ['Alto', 'Kwid', 'Swift', 'Baleno', 'i10', 'Grand i10 Nios', 'i20', 'Tiago', 'Polo', 'Celerio', 'WagonR', 'Wagon R', 'Glanza', 'Altroz', 'S-Presso', 'Ignis'])
    eq(L.classifyVehicle('Brand', md, L.DATA.vehicleRules).status, 'hatchback', md);
  eq(L.classifyVehicle('Bajaj', 'RE Auto Rickshaw', L.DATA.vehicleRules).status, 'auto');
  eq(L.classifyVehicle('Piaggio', 'Ape City', L.DATA.vehicleRules).status, 'auto');
  const r = await call(create, { body: base({ mobile: '9000000003', make: 'Maruti Suzuki', model: 'Swift', reg: 'TS08AA0002' }) });
  eq(r.statusCode, 400);
});
await test('Known SUVs accepted; unknown model needs premium checkbox', async () => {
  for (const [mk, md] of [['Mahindra', 'Thar'], ['Kia', 'Seltos'], ['Hyundai', 'Creta'], ['Mahindra', 'Scorpio-N'], ['Mahindra', 'XUV700'], ['Toyota', 'Fortuner'], ['Tata', 'Nexon']])
    eq(L.classifyVehicle(mk, md, L.DATA.vehicleRules).status, 'ok', md);
  eq(L.classifyVehicle('Lexus', 'RX 350', L.DATA.vehicleRules).status, 'unknown');
  const a = await call(create, { body: base({ mobile: '9000000004', make: 'Lexus', model: 'RX 350', reg: 'KA01MX0004' }) });
  eq(a.statusCode, 400, 'without checkbox'); ok(a.body.errors.premiumEquivalent);
  const b = await call(create, { body: base({ mobile: '9000000004', make: 'Lexus', model: 'RX 350', reg: 'KA01MX0004', premiumEquivalent: true }) });
  eq(b.statusCode, 200, 'with checkbox'); ok(/verify/.test(order(b.body.ref).vehicle.eligibility));
});
await test('Validation: registration, email, city, fuel, travellers', async () => {
  for (const [o, f] of [[{ reg: 'HELLO' }, 'reg'], [{ email: 'x' }, 'email'], [{ city: 'Chennai' }, 'city'], [{ fuel: 'CNG' }, 'fuel'], [{ travellers: 0 }, 'travellers'], [{ mobile: '12345' }, 'mobile'], [{ name: '' }, 'name']]) {
    const r = await call(create, { body: base({ mobile: '9000000005', reg: 'TS01AB0005', ...o }) }); eq(r.statusCode, 400, f); ok(r.body.errors[f], 'error on ' + f);
  }
  ok(L.regOk('ts-09 ab 1234') && L.regOk('22 BH 1234 AA') && L.regOk('DL 3C AB 1234'), 'loose formats');
  const r = await call(create, { body: base({ tourId: 'bullet-ride-convoy', mobile: '9000000005', reg: 'TS01AB0005' }) }); eq(r.statusCode, 400, 'non-bookable tour');
});

// ===== travellers + idempotency =====
let REF;
await test('Travellers do not multiply the price', async () => {
  const one = await call(create, { body: base({ mobile: '9111111111', reg: 'TS10ZZ1111', travellers: 1, idempotencyKey: 'trav-test-1' }) });
  const five = await call(create, { body: base({ mobile: '9111111112', reg: 'TS10ZZ1112', travellers: 5, idempotencyKey: 'trav-test-5' }) });
  eq(one.body.amount, 30000); eq(five.body.amount, 30000);
});
await test('Booking idempotency (same key, and same mobile+reg+tour)', async () => {
  const before = [...BLOB.keys()].filter(k => k.startsWith('orders/')).length;
  const a = await call(create, { body: base({ idempotencyKey: 'idem-abc-123' }) });
  const b = await call(create, { body: base({ idempotencyKey: 'idem-abc-123' }) });
  const c = await call(create, { body: base({ idempotencyKey: 'other-key-999', reg: 'ts-09-ab-1234' }) });
  const d = await call(create, { body: base({}) });
  eq(a.statusCode, 200); REF = a.body.ref;
  ok(/^RTC-KER-[A-Z0-9]{6}$/.test(REF), 'ref format ' + REF);
  eq([b.body.ref, c.body.ref, d.body.ref], [REF, REF, REF]); eq(b.body.reused, true);
  eq([...BLOB.keys()].filter(k => k.startsWith('orders/')).length, before + 1, 'only one order file');
  eq(order(REF).status, 'Awaiting Payment');
});
await test('Edit via same key updates the booking (no new booking)', async () => {
  const r = await call(create, { body: base({ idempotencyKey: 'idem-abc-123', travellers: 4 }) });
  eq(r.body.ref, REF); eq(order(REF).travellers, 4); eq(order(REF).amount, 30000);
});
await test('Customer record linked by merge (existing fields kept, orderRefs appended)', async () => {
  BLOB.set('bookings/9222222222.json', { body: JSON.stringify({ mobile: '9222222222', name: 'Existing Name', status: 'Booking confirmed', pinHash: 'h', pinSalt: 's', packageAmount: 50000, payments: [{ id: 'p1', amount: 1000 }] }), etag: '"x1"' });
  const r = await call(create, { body: base({ mobile: '9222222222', name: 'New Name', reg: 'TS11XY2222', email: 'n@example.com' }) });
  await call(create, { body: base({ mobile: '9222222222', name: 'New Name', reg: 'TS11XY2222', email: 'n@example.com' }) });
  const rec = JSON.parse(BLOB.get('bookings/9222222222.json').body);
  eq([rec.name, rec.status, rec.pinHash, rec.packageAmount, rec.payments.length], ['Existing Name', 'Booking confirmed', 'h', 50000, 1]);
  eq(rec.orderRefs, [r.body.ref]); eq(rec.email, 'n@example.com', 'missing field filled');
  const fresh = JSON.parse(BLOB.get('bookings/9876543210.json').body);
  ok(fresh.orderRefs.includes(REF) && fresh.status === 'Payment pending', 'new customer record');
});

// ===== payments disabled =====
await test('Payments disabled: booking saved as Awaiting Payment, no Razorpay call', async () => {
  payOff(); const n = RZ.calls.length;
  const g = await call(rzOrder, { method: 'GET' }); eq(g.body.enabled, false);
  const r = await call(rzOrder, { body: { ref: REF, mobile: '9876543210', acceptTerms: true, confirmDetails: true } });
  eq(r.statusCode, 200); eq(r.body.disabled, true); eq(order(REF).status, 'Awaiting Payment'); ok(order(REF).termsAcceptedAt, 'terms recorded');
  eq(RZ.calls.length, n, 'no network');
  process.env.PAYMENTS_ENABLED = 'true'; delete process.env.RAZORPAY_KEY_SECRET; process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
  eq((await call(rzOrder, { method: 'GET' })).body.enabled, false, 'enabled flag without keys');
  const v = await call(verify, { body: { ref: REF } }); eq(v.statusCode, 503, 'verify refuses when disabled');
});

// ===== Razorpay order =====
let OID;
await test('Razorpay order: terms required, mobile must match', async () => {
  payOn();
  eq((await call(rzOrder, { body: { ref: REF, mobile: '9876543210' } })).statusCode, 400);
  eq((await call(rzOrder, { body: { ref: REF, mobile: '9000000000', acceptTerms: true, confirmDetails: true } })).statusCode, 404);
});
await test('Razorpay order created (paise, receipt, Basic auth, test mode, no secret leaked)', async () => {
  const g = await call(rzOrder, { method: 'GET' }); eq(g.body, { enabled: true, mode: 'test' });
  const r = await call(rzOrder, { body: { ref: REF, mobile: '9876543210', acceptTerms: true, confirmDetails: true } });
  eq(r.statusCode, 200); OID = r.body.orderId;
  eq([r.body.amount, r.body.currency, r.body.mode, r.body.keyId], [3000000, 'INR', 'test', 'rzp_test_FAKEKEY123']);
  const sent = JSON.parse(RZ.calls.at(-1).body); eq([sent.amount, sent.receipt, sent.notes.bookingRef], [3000000, REF, REF]);
  ok(!JSON.stringify(r.body).includes(SECRET) && !JSON.stringify(order(REF)).includes(SECRET), 'secret never exposed');
});
await test('Existing unpaid Razorpay order is reused', async () => {
  const n = RZ.orders.size;
  const r = await call(rzOrder, { body: { ref: REF, mobile: '9876543210', acceptTerms: true, confirmDetails: true } });
  eq(r.body.orderId, OID); eq(RZ.orders.size, n, 'no new Razorpay order');
});

// ===== verify =====
const payment = (id, o = {}) => RZ.payments.set(id, { id, entity: 'payment', order_id: OID, amount: 3000000, currency: 'INR', status: 'captured', method: 'upi', ...o });
await test('Verify: bad signature rejected, booking not paid', async () => {
  payment('pay_BAD1');
  const r = await call(verify, { body: { ref: REF, razorpay_order_id: OID, razorpay_payment_id: 'pay_BAD1', razorpay_signature: hmac(`${OID}|pay_BAD1`, 'wrong-secret') } });
  eq(r.statusCode, 400); eq(order(REF).status, 'Awaiting Payment');
  const r2 = await call(verify, { body: { ref: REF, razorpay_order_id: OID, razorpay_payment_id: 'pay_BAD1', razorpay_signature: 'abc' } });
  eq(r2.statusCode, 400);
});
await test('Verify: amount mismatch rejected', async () => {
  payment('pay_LOW', { amount: 100 });
  const r = await call(verify, { body: { ref: REF, razorpay_order_id: OID, razorpay_payment_id: 'pay_LOW', razorpay_signature: hmac(`${OID}|pay_LOW`, SECRET) } });
  eq(r.statusCode, 400); ok(/amount/i.test(r.body.error)); eq(order(REF).status, 'Awaiting Payment');
});
await test('Verify: payment not captured/authorized rejected', async () => {
  payment('pay_FAILED', { status: 'failed' });
  const r = await call(verify, { body: { ref: REF, razorpay_order_id: OID, razorpay_payment_id: 'pay_FAILED', razorpay_signature: hmac(`${OID}|pay_FAILED`, SECRET) } });
  eq(r.statusCode, 400); eq(order(REF).status, 'Awaiting Payment');
});
await test('Verify: order id from another booking rejected', async () => {
  const r = await call(verify, { body: { ref: REF, razorpay_order_id: 'order_OTHER', razorpay_payment_id: 'pay_X', razorpay_signature: hmac('order_OTHER|pay_X', SECRET) } });
  eq(r.statusCode, 400);
});
await test('Verify: valid signature + captured payment -> Payment Successful (idempotent)', async () => {
  payment('pay_GOOD1');
  const body = { ref: REF, razorpay_order_id: OID, razorpay_payment_id: 'pay_GOOD1', razorpay_signature: hmac(`${OID}|pay_GOOD1`, SECRET) };
  const r = await call(verify, { body }); eq(r.statusCode, 200); eq(r.body.status, 'Payment Successful');
  await call(verify, { body });
  const o = order(REF); eq([o.status, o.razorpay.paymentId, o.payments.length], ['Payment Successful', 'pay_GOOD1', 1]); ok(o.razorpay.signatureVerifiedAt);
});
await test('Paid booking: no new order, re-booking same vehicle blocked', async () => {
  eq((await call(rzOrder, { body: { ref: REF, mobile: '9876543210', acceptTerms: true, confirmDetails: true } })).statusCode, 409);
  eq((await call(create, { body: base({ idempotencyKey: 'brand-new-key-1' }) })).statusCode, 409);
  const same = await call(create, { body: base({ idempotencyKey: 'idem-abc-123', travellers: 4 }) }); eq([same.statusCode, same.body.paid], [200, true]);
});

// ===== webhook =====
let W, WOID;
await test('Webhook: invalid signature rejected', async () => {
  const c = await call(create, { body: base({ mobile: '9333333333', reg: 'AP16WB3333', city: 'Vijayawada', fuel: 'Diesel' }) }); W = c.body.ref;
  WOID = (await call(rzOrder, { body: { ref: W, mobile: '9333333333', acceptTerms: true, confirmDetails: true } })).body.orderId;
  const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_W1', order_id: WOID, amount: 2500000, currency: 'INR', status: 'captured', notes: { bookingRef: W } } } } });
  const r = await call(webhook, { raw, headers: { 'x-razorpay-signature': hmac(raw, 'not-the-secret') } });
  eq(r.statusCode, 400); eq(order(W).status, 'Awaiting Payment');
  const r2 = await call(webhook, { raw, headers: {} }); eq(r2.statusCode, 400);
});
await test('Webhook: payment.failed -> Payment Failed; retry works without new booking', async () => {
  const raw = JSON.stringify({ event: 'payment.failed', payload: { payment: { entity: { id: 'pay_WF', order_id: WOID, amount: 2500000, currency: 'INR', status: 'failed', error_description: 'Bank declined', notes: { bookingRef: W } } } } });
  const r = await call(webhook, { raw, headers: { 'x-razorpay-signature': hmac(raw, WHSEC), 'x-razorpay-event-id': 'evt_f1' } });
  eq(r.statusCode, 200); eq(order(W).status, 'Payment Failed');
  const again = await call(create, { body: base({ mobile: '9333333333', reg: 'AP16WB3333', city: 'Vijayawada', fuel: 'Diesel' }) });
  eq(again.body.ref, W, 'same booking on retry');
  const ro = await call(rzOrder, { body: { ref: W, mobile: '9333333333', acceptTerms: true, confirmDetails: true } });
  eq([ro.statusCode, ro.body.orderId], [200, WOID], 'retry reuses order');
});
await test('Webhook: payment.captured (raw body HMAC) -> paid; duplicate event ignored', async () => {
  const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_W1', order_id: WOID, amount: 2500000, currency: 'INR', status: 'captured', notes: { bookingRef: W } } } } });
  const h = { 'x-razorpay-signature': hmac(raw, WHSEC), 'x-razorpay-event-id': 'evt_c1' };
  eq((await call(webhook, { raw, headers: h })).statusCode, 200);
  eq((await call(webhook, { raw, headers: h })).statusCode, 200);
  const o = order(W); eq(o.status, 'Payment Successful'); eq(o.payments.filter(p => p.paymentId === 'pay_W1').length, 1);
  const late = JSON.stringify({ event: 'payment.failed', payload: { payment: { entity: { id: 'pay_W2', order_id: WOID, amount: 2500000, status: 'failed', notes: { bookingRef: W } } } } });
  await call(webhook, { raw: late, headers: { 'x-razorpay-signature': hmac(late, WHSEC), 'x-razorpay-event-id': 'evt_f2' } });
  eq(order(W).status, 'Payment Successful', 'late failure does not undo payment');
});
await test('Webhook: order.paid with wrong amount does not mark paid', async () => {
  const c = await call(create, { body: base({ mobile: '9444444444', reg: 'KA05OP4444', city: 'Bangalore' }) });
  const oid = (await call(rzOrder, { body: { ref: c.body.ref, mobile: '9444444444', acceptTerms: true, confirmDetails: true } })).body.orderId;
  const bad = JSON.stringify({ event: 'order.paid', payload: { payment: { entity: { id: 'pay_O1', order_id: oid, amount: 100, status: 'captured' } }, order: { entity: { id: oid, receipt: c.body.ref } } } });
  await call(webhook, { raw: bad, headers: { 'x-razorpay-signature': hmac(bad, WHSEC) } });
  eq(order(c.body.ref).status, 'Awaiting Payment');
  const good = JSON.stringify({ event: 'order.paid', payload: { payment: { entity: { id: 'pay_O2', order_id: oid, amount: 2500000, status: 'captured' } }, order: { entity: { id: oid, receipt: c.body.ref } } } });
  await call(webhook, { raw: good, headers: { 'x-razorpay-signature': hmac(good, WHSEC) } });
  eq(order(c.body.ref).status, 'Payment Successful', 'order.paid via receipt lookup');
});
await test('Changed amount after edit creates a fresh Razorpay order', async () => {
  const c = await call(create, { body: base({ mobile: '9555555555', reg: 'TS07CH5555', idempotencyKey: 'edit-flow-1' }) });
  const o1 = (await call(rzOrder, { body: { ref: c.body.ref, mobile: '9555555555', acceptTerms: true, confirmDetails: true } })).body.orderId;
  await call(create, { body: base({ mobile: '9555555555', reg: 'TS07CH5555', idempotencyKey: 'edit-flow-1', city: 'Bangalore', fuel: 'Diesel' }) });
  const r = await call(rzOrder, { body: { ref: c.body.ref, mobile: '9555555555', acceptTerms: true, confirmDetails: true } });
  ok(r.body.orderId !== o1, 'new order'); eq(r.body.amount, 2000000);
  payment('pay_OLD', { order_id: o1, amount: 3000000 });
  const v = await call(verify, { body: { ref: c.body.ref, razorpay_order_id: o1, razorpay_payment_id: 'pay_OLD', razorpay_signature: hmac(`${o1}|pay_OLD`, SECRET) } });
  eq(v.statusCode, 400, 'payment on stale-amount order rejected');
});

// ===== admin + status =====
const AK = { 'x-admin-key': 'test-admin-key' };
await test('Admin: key required; cannot set Payment Successful or Refunded', async () => {
  eq((await call(admin, { method: 'GET' })).statusCode, 401);
  eq((await call(admin, { body: { ref: W, status: 'Payment Successful' }, headers: { 'x-admin-key': 'wrong' } })).statusCode, 401);
  const c = await call(create, { body: base({ mobile: '9666666666', reg: 'TS12AD6666' }) });
  eq((await call(admin, { body: { ref: c.body.ref, status: 'Payment Successful' }, headers: AK })).statusCode, 400);
  eq((await call(admin, { body: { ref: c.body.ref, status: 'Refunded' }, headers: AK })).statusCode, 400);
  eq(order(c.body.ref).status, 'Awaiting Payment');
  const ok2 = await call(admin, { body: { ref: c.body.ref, status: 'Booking Cancelled', note: 'test' }, headers: AK });
  eq([ok2.statusCode, order(c.body.ref).status, order(c.body.ref).history.at(-1).by], [200, 'Booking Cancelled', 'admin']);
});
await test('Admin: list filters + single fetch', async () => {
  const all = await call(admin, { method: 'GET', headers: AK }); ok(all.body.orders.length >= 8, 'list');
  ok(all.body.manualStatuses.includes('Booking Confirmed') && !all.body.manualStatuses.includes('Payment Successful'));
  const viz = await call(admin, { method: 'GET', headers: AK, query: { city: 'Vijayawada' } }); ok(viz.body.orders.every(o => o.startCity === 'Vijayawada') && viz.body.orders.length >= 1);
  const paid = await call(admin, { method: 'GET', headers: AK, query: { status: 'Payment Successful' } }); ok(paid.body.orders.every(o => o.status === 'Payment Successful'));
  const s = await call(admin, { method: 'GET', headers: AK, query: { q: 'ap16wb' } }); eq(s.body.orders.map(o => o.ref), [W]);
  const one = await call(admin, { method: 'GET', headers: AK, query: { ref: REF } }); eq(one.body.order.razorpay.paymentId, 'pay_GOOD1');
});
await test('Status endpoint requires matching last 4 mobile digits', async () => {
  eq((await call(status, { method: 'GET', query: { ref: REF, m: '0000' } })).statusCode, 404);
  eq((await call(status, { method: 'GET', query: { ref: REF } })).statusCode, 400);
  eq((await call(status, { method: 'GET', query: { ref: 'RTC-KER-NOPE00', m: '3210' } })).statusCode, 404);
  const r = await call(status, { method: 'GET', query: { ref: REF, m: '3210' } });
  eq([r.statusCode, r.body.booking.status, r.body.booking.paymentId, r.body.booking.amount], [200, 'Payment Successful', 'pay_GOOD1', 30000]);
  ok(!('customer' in r.body.booking) && !JSON.stringify(r.body).includes('ravi@example.com'), 'no contact details leaked');
});

// ===== My Trip: pay balance online =====
{
  process.env.SESSION_SECRET = 'test-session-secret';
  const LIB = await import('../api/_lib.js');
  const { orderHandler: balOrder, verifyHandler: balVerify } = await import('../api/_h-balance.js');
  const MOB = '9111122222', SALT = 'abcdef0123456789';
  BLOB.set(`bookings/${MOB}.json`, { etag: '"seed"', body: JSON.stringify({ mobile: MOB, name: 'Balance Tester', email: 'b@example.com', tour: 'Kerala', pinSalt: SALT, pinHash: 'x', packageAmount: 50000, payments: [{ id: 'p1', amount: 45000, kind: 'Advance', mode: 'PhonePe', date: '2026-12-05' }] }) });
  const ck = { cookie: 'rtc_s=' + LIB.makeSession(MOB, SALT) };
  const rec = () => JSON.parse(BLOB.get(`bookings/${MOB}.json`).body);
  let OID;
  await test('Balance: login required; disabled payments say so', async () => {
    payOff();
    eq((await call(balOrder, { method: 'GET' })).statusCode, 401);
    const g = await call(balOrder, { method: 'GET', headers: ck }); eq([g.statusCode, g.body.enabled, g.body.balance], [200, false, 5000]);
    eq((await call(balOrder, { headers: ck, body: {} })).statusCode, 503);
  });
  await test('Balance: order amount = server balance (₹5,000), ignores client amount', async () => {
    payOn();
    const r = await call(balOrder, { headers: ck, body: { amount: 1 } });
    eq(r.statusCode, 200); eq(r.body.amount, 500000); OID = r.body.orderId;
    eq(RZ.orders.get(OID).amount, 500000); eq(RZ.orders.get(OID).notes.kind, 'balance');
    ok(!JSON.stringify(r.body).includes(SECRET), 'secret not exposed');
    const again = await call(balOrder, { headers: ck, body: {} }); eq(again.body.orderId, OID, 'reuses open order');
  });
  await test('Balance: bad signature / unknown order / wrong amount never recorded', async () => {
    RZ.payments.set('pay_B1', { id: 'pay_B1', order_id: OID, amount: 500000, currency: 'INR', status: 'captured', method: 'upi' });
    eq((await call(balVerify, { headers: ck, body: { razorpay_order_id: OID, razorpay_payment_id: 'pay_B1', razorpay_signature: 'bad' } })).statusCode, 400);
    eq((await call(balVerify, { headers: ck, body: { razorpay_order_id: 'order_X', razorpay_payment_id: 'pay_B1', razorpay_signature: hmac('order_X|pay_B1', SECRET) } })).statusCode, 400);
    RZ.payments.set('pay_B0', { id: 'pay_B0', order_id: OID, amount: 100, currency: 'INR', status: 'captured' });
    eq((await call(balVerify, { headers: ck, body: { razorpay_order_id: OID, razorpay_payment_id: 'pay_B0', razorpay_signature: hmac(OID + '|pay_B0', SECRET) } })).statusCode, 400);
    eq((await call(balVerify, { body: { razorpay_order_id: OID, razorpay_payment_id: 'pay_B1', razorpay_signature: hmac(OID + '|pay_B1', SECRET) } })).statusCode, 401, 'needs login');
    eq(rec().payments.length, 1);
  });
  await test('Balance: verified payment recorded once; balance becomes 0', async () => {
    const body = { razorpay_order_id: OID, razorpay_payment_id: 'pay_B1', razorpay_signature: hmac(OID + '|pay_B1', SECRET) };
    const r = await call(balVerify, { headers: ck, body }); eq(r.statusCode, 200); eq(r.body.booking.balance, 0);
    const p = rec().payments.find(x => x.ref === 'pay_B1'); eq([p.amount, p.mode, p.kind, p.verified], [5000, 'Razorpay (online)', 'Balance payment', true]);
    await call(balVerify, { headers: ck, body }); eq(rec().payments.length, 2, 'no duplicate');
    const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_B1', order_id: OID, amount: 500000, currency: 'INR', status: 'captured', notes: { kind: 'balance', mobile: MOB } } } } });
    eq((await call(webhook, { raw, headers: { 'x-razorpay-signature': hmac(raw, WHSEC) } })).statusCode, 200);
    eq(rec().payments.length, 2, 'webhook does not duplicate');
    eq((await call(balOrder, { headers: ck, body: {} })).statusCode, 400, 'nothing left to pay');
  });
  await test('Balance: webhook alone records payment (browser closed)', async () => {
    const M2 = '9111133333';
    BLOB.set(`bookings/${M2}.json`, { etag: '"s2"', body: JSON.stringify({ mobile: M2, name: 'W', pinSalt: SALT, pinHash: 'x', packageAmount: 30000, payments: [] }) });
    const c2 = { cookie: 'rtc_s=' + LIB.makeSession(M2, SALT) };
    const o = await call(balOrder, { headers: c2, body: {} }); eq(o.body.amount, 3000000);
    const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_W9', order_id: o.body.orderId, amount: 3000000, currency: 'INR', status: 'captured', notes: {} } } } });
    eq((await call(webhook, { raw, headers: { 'x-razorpay-signature': hmac(raw, 'wrong') } })).statusCode, 400);
    eq(JSON.parse(BLOB.get(`bookings/${M2}.json`).body).payments.length, 0, 'bad signature ignored');
    eq((await call(webhook, { raw, headers: { 'x-razorpay-signature': hmac(raw, WHSEC) } })).statusCode, 200);
    const r2 = JSON.parse(BLOB.get(`bookings/${M2}.json`).body); eq([r2.payments.length, r2.payments[0].amount, r2.payments[0].kind], [1, 30000, 'Balance payment']);
  });
  await test('Admin cannot record a "Razorpay (online)" payment by hand', async () => {
    ok(!LIB.PAY_MODES.some(m => /razorpay/i.test(m)), 'Razorpay not a manual payment mode');
  });
}

// ===== syntax + build =====
await test('node --check on all booking/API/client JS', () => {
  const files = [...fs.readdirSync(path.join(ROOT, 'api')).map(f => 'api/' + f), 'src/assets/booking.js', 'src/assets/dashboard-orders.js', 'src/booking.mjs', 'scripts/test-booking.mjs'];
  for (const f of files.filter(f => /\.m?js$/.test(f))) execFileSync(process.execPath, ['--check', path.join(ROOT, f)]);
});
await test('Static build succeeds and emits booking pages', () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: ROOT, env: { ...process.env, MEDIA_LINK: '1' }, stdio: 'pipe' });
  for (const p of ['book-your-tour', 'cart', 'checkout', 'booking-confirmed']) ok(fs.existsSync(path.join(ROOT, 'public', p + '.html')), p);
  const html = fs.readFileSync(path.join(ROOT, 'public/book-your-tour.html'), 'utf8');
  for (const s of ['₹25,000', '₹20,000', '₹35,000', '₹30,000', 'Kerala Strangers Trip – Car Convoy', 'Ananthagiri Hills Ride', 'Rajasthan Royal Explorer', 'booking opens soon']) ok(html.includes(s), 'page has ' + s);
  ok(!html.includes('checkout.razorpay.com/v1/checkout.js"'), 'Razorpay script not preloaded');
  const m = /window\.RTC_BOOK=(\{.*?\});window\.RTC_BOOK\.classifyVehicle=(function classifyVehicle[\s\S]*?);<\/script>/.exec(html);
  ok(m, 'boot script'); const fn = new Function('return ' + m[2])(); const rules = JSON.parse(m[1]).rules;
  eq([fn('Tata', 'Nexon EV', rules).status, fn('Maruti', 'Swift', rules).status, fn('Kia', 'Seltos', rules).status], ['ev', 'hatchback', 'ok'], 'client classifier');
});

// ---------- report ----------
const w = Math.max(...results.map(r => r[0].length));
console.log('\n' + 'Test'.padEnd(w) + '  Result\n' + '-'.repeat(w + 8));
for (const [n, s, e] of results) console.log(n.padEnd(w) + '  ' + s + (e ? '  — ' + e : ''));
const failed = results.filter(r => r[1] === 'FAIL').length;
console.log('-'.repeat(w + 8) + `\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
