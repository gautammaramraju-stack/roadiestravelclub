// Offline functional test of the dashboard APIs. Run: node scripts/test-dashboard-api.mjs
// '@vercel/blob' is replaced by an in-memory mock through a Node module-resolve hook, so the API files run unchanged.
import { register } from 'node:module';

const MOCK = `
const S = globalThis.__blob = globalThis.__blob || { files: new Map(), n: 0, getEtagStyle: 'same', calls: [] };
class BlobError extends Error { constructor(m) { super('Vercel Blob: ' + m); } }
export class BlobNotFoundError extends BlobError { constructor() { super('The requested blob does not exist'); } }
export class BlobPreconditionFailedError extends BlobError { constructor() { super('Precondition failed: ETag mismatch.'); } }
const tag = () => '"e' + (++S.n) + '"';
export async function put(path, body, o = {}) {
  S.calls.push(['put', path, o]);
  if (o.access !== 'private') throw new BlobError('access must be private');
  const f = S.files.get(path);
  if (o.ifMatch) { if (!f || f.etag !== o.ifMatch) throw new BlobPreconditionFailedError(); }
  else if (f && !o.allowOverwrite) throw new BlobError('This blob already exists');
  const etag = tag(); S.files.set(path, { body: String(body), etag, at: new Date() });
  return { pathname: path, etag, url: 'mock://' + path };
}
export async function get(path, o = {}) {
  S.calls.push(['get', path, o]);
  if (o.access !== 'private') throw new BlobError('access must be private');
  const f = S.files.get(path);
  if (!f) { if (S.missingAsError) throw new BlobError('Failed to fetch blob: 403 Forbidden'); return null; }
  const etag = S.getEtagStyle === 'weak' ? 'W/' + f.etag : f.etag;     // simulate a CDN etag in another format
  return { statusCode: 200, stream: new Response(f.body).body, headers: new Headers(), blob: { pathname: path, etag } };
}
export async function head(path) { const f = S.files.get(path); if (!f) throw new BlobNotFoundError(); return { pathname: path, etag: f.etag, size: f.body.length }; }
export async function list(o = {}) { const blobs = [...S.files.keys()].filter(k => k.startsWith(o.prefix || '')).sort().map(pathname => ({ pathname })); return { blobs, hasMore: false }; }
export async function del(path) { (Array.isArray(path) ? path : [path]).forEach(p => S.files.delete(p)); }
`;
const HOOK = `export async function resolve(spec, ctx, next) {
  if (spec === '@vercel/blob') return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(MOCK)}), shortCircuit: true };
  return next(spec, ctx);
}`;
register('data:text/javascript,' + encodeURIComponent(HOOK));

process.env.ADMIN_KEY = 'test-admin-key';
process.env.SESSION_SECRET = 'test-session-secret';
const load = async n => (await import(`../api/${n}.js`)).default;
const [adminBookings, adminPayments, adminImport, enquiry, enquiries, enqUpdate, login, me] = await Promise.all(
  ['admin-bookings', 'admin-payments', 'admin-import', 'enquiry', 'enquiries', 'admin-enquiry-update', 'login', 'me'].map(load));
const S = globalThis.__blob;

function call(handler, { method = 'GET', body, headers = {}, admin = true } = {}) {
  const req = { method, body, headers: { ...(admin ? { 'x-admin-key': process.env.ADMIN_KEY } : {}), 'x-forwarded-for': '10.0.0.' + Math.floor(Math.random() * 250), ...headers } };
  return new Promise((resolve, reject) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; return this; },
      status(c) { this.statusCode = c; return this; }, json(j) { resolve({ status: this.statusCode, j, headers: this.headers }); return this; } };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

const results = [];
async function test(name, fn) {
  try { const note = await fn(); results.push([name, 'PASS', note || '']); }
  catch (e) { results.push([name, 'FAIL', e.message]); }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const post = (h, body) => call(h, { method: 'POST', body });

await test('Admin auth: wrong key → 401', async () => {
  const r = await call(adminBookings, { headers: { 'x-admin-key': 'nope' } });
  const r2 = await call(adminBookings, { admin: false });
  const r3 = await call(enquiries, { headers: { 'x-admin-key': 'nope' } });
  const r4 = await call(enqUpdate, { method: 'POST', body: {}, admin: false });
  expect(r.status === 401 && r2.status === 401 && r3.status === 401 && r4.status === 401, `got ${r.status}/${r2.status}/${r3.status}/${r4.status}`);
});
await test('Admin auth: right key → 200 + lists', async () => {
  const r = await call(adminBookings);
  expect(r.status === 200 && Array.isArray(r.j.bookings) && r.j.statuses.length && r.j.tours.length === 3 && r.j.cities.includes('Bangalore'), JSON.stringify(r.j).slice(0, 200));
});
let pin1;
await test('Register new customer (+91 format, all fields)', async () => {
  const r = await post(adminBookings, { mode: 'create', name: '  Ravi Kumar ', mobile: '+91 98765-43210', whatsapp: '09876500000', email: 'Ravi@Example.com', city: 'Bangalore',
    tour: 'Bullet Ride Convoy – Srisailam & Nagarjunasagar (13–14 Feb 2027)', travellers: '2', vehicleMake: 'Mahindra', vehicleModel: 'Thar', vehicleReg: 'ts 09 ab 1234', vehicleFuel: 'Diesel',
    packageAmount: '45,000', status: 'Booking confirmed', notes: 'Vegetarian', teamMessage: 'Pickup 5:30 AM' });
  expect(r.status === 200, r.status + ' ' + JSON.stringify(r.j));
  const b = r.j.booking; pin1 = r.j.pin;
  expect(b.mobile === '9876543210' && b.whatsapp === '9876500000' && b.email === 'ravi@example.com' && b.vehicleReg === 'TS09AB1234' && b.packageAmount === 45000 && b.travellers === 2 && b.city === 'Bangalore', JSON.stringify(b));
  expect(/^\d{6}$/.test(pin1) && !('pinHash' in b) && b.hasPin && b.history.length === 1 && b.balance === 45000, 'pin/history');
  return 'PIN issued, history 1';
});
await test('List shows the new customer', async () => {
  const r = await call(adminBookings);
  const b = r.j.bookings.find(x => x.mobile === '9876543210');
  expect(b && b.name === 'Ravi Kumar' && b.tour.startsWith('Bullet') && !('pinHash' in b), 'not in list');
});
await test('Edit persists and keeps unknown fields', async () => {
  // simulate an old record field the form does not know about
  const p = 'bookings/9876543210.json', rec = JSON.parse(S.files.get(p).body); rec.legacyField = 'keep me'; S.files.get(p).body = JSON.stringify(rec);
  const r = await post(adminBookings, { mode: 'edit', mobile: '9876543210', name: 'Ravi K', status: 'Payment pending', packageAmount: '50000' });
  expect(r.status === 200 && r.j.pin === null, r.status + ' ' + JSON.stringify(r.j));
  const g = JSON.parse(S.files.get(p).body);
  expect(g.name === 'Ravi K' && g.status === 'Payment pending' && g.packageAmount === 50000 && g.email === 'ravi@example.com' && g.vehicleReg === 'TS09AB1234' && g.legacyField === 'keep me' && g.history.length === 2, JSON.stringify(g));
});
await test('Edit with CDN etag in another format (retry via head)', async () => {
  S.getEtagStyle = 'weak';
  const r = await post(adminBookings, { mode: 'edit', mobile: '9876543210', travellers: 3 });
  S.getEtagStyle = 'same';
  expect(r.status === 200 && r.j.booking.travellers === 3, r.status + ' ' + JSON.stringify(r.j));
});
await test('Concurrent edit conflict is retried (ifMatch)', async () => {
  const { updateBooking } = await import('../api/_lib.js');
  let n = 0;
  const rec = await updateBooking('9876543210', async old => {
    if (n++ === 0) { const f = S.files.get('bookings/9876543210.json'); f.etag = '"someone-else"'; }   // another save lands in between
    return { ...old, notes: 'after conflict' };
  });
  expect(n === 2 && rec.notes === 'after conflict', 'tries ' + n);
  return `${n} attempts`;
});
await test('Duplicate mobile on create → 409', async () => {
  const r = await post(adminBookings, { mode: 'create', name: 'Someone Else', mobile: '098765 43210' });
  expect(r.status === 409 && /already exists/.test(r.j.error) && r.j.existing.mobile === '9876543210', r.status + ' ' + r.j.error);
  const g = JSON.parse(S.files.get('bookings/9876543210.json').body);
  expect(g.name === 'Ravi K', 'existing record was overwritten');
  return r.j.error;
});
await test('Invalid mobile → 400 with message', async () => {
  const r = await post(adminBookings, { mode: 'create', name: 'Test', mobile: '12345' });
  expect(r.status === 400 && /10-digit/.test(r.j.error) && r.j.errors.mobile, r.status + ' ' + r.j.error);
  return r.j.error;
});
await test('Missing name → 400', async () => {
  const r = await post(adminBookings, { mode: 'create', name: ' ', mobile: '9123456789' });
  expect(r.status === 400 && r.j.errors && r.j.errors.name && !S.files.has('bookings/9123456789.json'), r.status + ' ' + JSON.stringify(r.j));
  return r.j.error;
});
await test('Bad email / amount / travellers → 400 per field', async () => {
  const r = await post(adminBookings, { mode: 'create', name: 'Asha', mobile: '9123456789', email: 'asha@', packageAmount: 'abc', travellers: '0' });
  expect(r.status === 400 && r.j.errors.email && r.j.errors.packageAmount && r.j.errors.travellers, JSON.stringify(r.j));
});
await test('Edit of a deleted customer → 404', async () => {
  const r = await post(adminBookings, { mode: 'edit', name: 'Ghost', mobile: '9000000001' });
  expect(r.status === 404, String(r.status));
});
await test('Storage read error → 500 with clear message', async () => {
  S.files.set('bookings/9000000002.json', { body: '{not json', etag: '"x"' });
  const r = await post(adminBookings, { mode: 'edit', name: 'Broken', mobile: '9000000002' });
  S.files.delete('bookings/9000000002.json');
  expect(r.status === 500 && /nothing was saved/.test(r.j.error), r.status + ' ' + r.j.error);
});
await test('Missing file reported as error by store → treated as new', async () => {
  S.missingAsError = true;
  const r = await post(adminBookings, { mode: 'create', name: 'Priya', mobile: '9000000003' });
  S.missingAsError = false;
  expect(r.status === 200 && r.j.pin, r.status + ' ' + JSON.stringify(r.j));
});
let payId;
await test('Add payment', async () => {
  const r = await post(adminPayments, { mobile: '9876543210', amount: '20,000', kind: 'Advance', mode: 'PhonePe', date: '2026-12-04', ref: 'T1' });
  expect(r.status === 200 && r.j.booking.paid === 20000 && r.j.booking.balance === 30000, r.status + ' ' + JSON.stringify(r.j));
  payId = r.j.booking.payments[0].id;
});
await test('Delete payment', async () => {
  const r = await call(adminPayments, { method: 'DELETE', body: { mobile: '9876543210', id: payId } });
  expect(r.status === 200 && r.j.booking.paid === 0 && r.j.booking.payments.length === 0, r.status + ' ' + JSON.stringify(r.j));
});
await test('Bulk import adds new fields, keeps existing ones', async () => {
  const r = await post(adminImport, { customers: [{ row: 2, mobile: '9876543210', name: '', email: '', vehicleReg: 'KA01AB0001' }, { row: 3, mobile: '91 9988776655', name: 'Neha', tour: 'Rajasthan', city: 'Vizag', fuel: '' }], payments: [] });
  const a = JSON.parse(S.files.get('bookings/9876543210.json').body), b = JSON.parse(S.files.get('bookings/9988776655.json').body);
  expect(r.status === 200 && a.vehicleReg === 'KA01AB0001' && a.email === 'ravi@example.com' && a.name === 'Ravi K' && b.tour.startsWith('Rajasthan') && b.city === 'Visakhapatnam' && b.pinHash, JSON.stringify(r.j.summary));
  return JSON.stringify(r.j.summary);
});
let enqId;
await test('Enquiry via /api/enquiry → appears in list as new', async () => {
  const r = await call(enquiry, { method: 'POST', admin: false, body: { name: 'Kiran Rao', mobile: '+91 91234 56780', whatsapp: '', email: 'kiran@example.com', city: 'Hyderabad', travellers: 2,
    tour: 'Kerala Christmas & New Year Special (25 December 2026 – 1 January 2027)', message: 'Two of us, own Creta', t: Date.now() - 10000 } });
  expect(r.status === 200 && r.j.ok && !r.j.duplicate, r.status + ' ' + JSON.stringify(r.j));
  const l = await call(enquiries);
  const e = l.j.enquiries.find(x => x.mobile === '9123456780');
  expect(l.status === 200 && e && e.status === 'new', JSON.stringify(l.j).slice(0, 300));
  enqId = e.id;
});
await test('Mark enquiry contacted', async () => {
  const r = await post(enqUpdate, { id: enqId, status: 'contacted' });
  expect(r.status === 200 && r.j.enquiry.status === 'contacted' && r.j.enquiry.message === 'Two of us, own Creta', JSON.stringify(r.j));
});
await test('Convert enquiry → customer created + enquiry converted', async () => {
  const c = await post(adminBookings, { mode: 'create', name: 'Kiran Rao', mobile: '9123456780', email: 'kiran@example.com', city: 'Hyderabad', travellers: 2,
    tour: 'Kerala Strangers Trip – Car Convoy (25 Dec 2026 – 1 Jan 2027)', notes: 'Enquiry message: Two of us, own Creta', enquiryId: enqId });
  expect(c.status === 200 && c.j.pin && c.j.booking.enquiryId === enqId, c.status + ' ' + JSON.stringify(c.j));
  const u = await post(enqUpdate, { id: enqId, status: 'converted', customerMobile: '9123456780' });
  expect(u.status === 200, JSON.stringify(u.j));
  const l = await call(enquiries);
  const e = l.j.enquiries.find(x => x.id === enqId);
  expect(e.status === 'converted' && e.customerMobile === '9123456780' && e.email === 'kiran@example.com' && e.ipHash && e.statusHistory.length === 2, JSON.stringify(e));
});
await test('Enquiry update validation (bad id/status → 400, unknown → 404)', async () => {
  const a = await post(enqUpdate, { id: '../x', status: 'new' }), b = await post(enqUpdate, { id: enqId, status: 'won' }), c = await post(enqUpdate, { id: 'nonexistent-id-123', status: 'new' });
  expect(a.status === 400 && b.status === 400 && c.status === 404, `${a.status}/${b.status}/${c.status}`);
});
await test('Customer login with PIN → /api/me without pinHash', async () => {
  const bad = await post(login, { mobile: '9876543210', pin: '000000' === pin1 ? '111111' : '000000' });
  expect(bad.status === 401, 'wrong PIN accepted');
  const r = await post(login, { mobile: '+91 98765 43210', pin: pin1 });
  expect(r.status === 200 && r.headers['set-cookie'], r.status + ' ' + JSON.stringify(r.j));
  const cookie = r.headers['set-cookie'].split(';')[0];
  const m = await call(me, { headers: { cookie }, admin: false });
  const s = JSON.stringify(m.j);
  expect(m.status === 200 && m.j.booking.mobile === '9876543210' && !/pinHash|pinSalt|pinEnc/.test(s), s);
  return 'cookie session ok';
});
const noPinLeak = (o, pin) => { const t = JSON.stringify(o); return !/pinEnc|pinHash|pinSalt/.test(t) && !(pin && t.includes('"' + pin + '"')) && !(pin && new RegExp('\\b' + pin + '\\b').test(t)); };
await test('PIN: new customer stores pinEnc; responses never contain it', async () => {
  const r = await post(adminBookings, { mode: 'create', name: 'Pin Tester', mobile: '9811111111' });
  const pin = r.j.pin, rec = JSON.parse(S.files.get('bookings/9811111111.json').body);
  expect(r.status === 200 && /^\d{6}$/.test(pin) && typeof rec.pinEnc === 'string' && rec.pinEnc.length > 20 && !rec.pinEnc.includes(pin), 'pinEnc missing ' + JSON.stringify(Object.keys(rec)));
  expect(r.j.booking.pinViewable === true && noPinLeak(r.j.booking, pin), 'create response leaks');
  const l = await call(adminBookings), b = l.j.bookings.find(x => x.mobile === '9811111111');
  expect(b && b.pinViewable === true && l.j.bookings.every(x => noPinLeak(x)) && !JSON.stringify(l.j).includes('pinEnc') && noPinLeak(b, pin), 'list leaks');
  const { publicView, adminView } = await import('../api/_lib.js');
  expect(noPinLeak(publicView(rec), pin) && noPinLeak(adminView(rec), pin), 'views leak');
  S.pinTester = pin;
});
await test('PIN: reveal returns the PIN issued at creation (no-store)', async () => {
  const r = await post(adminBookings, { mode: 'reveal-pin', mobile: '+91 98111 11111' });
  expect(r.status === 200 && r.j.pin === S.pinTester && r.headers['cache-control'] === 'no-store', r.status + ' ' + JSON.stringify(r.j));
  const first = await post(adminBookings, { mode: 'reveal-pin', mobile: '9876543210' });
  expect(first.status === 200 && first.j.pin === pin1, 'first customer reveal ' + first.status);
});
await test('PIN: reveal / reset without admin key → 401', async () => {
  const a = await call(adminBookings, { method: 'POST', admin: false, body: { mode: 'reveal-pin', mobile: '9811111111' } });
  const b = await call(adminBookings, { method: 'POST', headers: { 'x-admin-key': 'nope' }, body: { mode: 'reveal-pin', mobile: '9811111111' } });
  const c = await call(adminBookings, { method: 'POST', admin: false, body: { mode: 'reset-pin', mobile: '9811111111' } });
  expect(a.status === 401 && b.status === 401 && c.status === 401 && !a.j.pin && !b.j.pin && !c.j.pin, `${a.status}/${b.status}/${c.status}`);
});
await test('PIN: old record without pinEnc → clear 409 message, record untouched', async () => {
  S.files.set('bookings/9822222222.json', { etag: '"old"', body: JSON.stringify({ mobile: '9822222222', name: 'Old Timer', status: 'Booking confirmed', pinHash: 'h', pinSalt: 's', payments: [] }) });
  const before = S.files.get('bookings/9822222222.json').body;
  const r = await post(adminBookings, { mode: 'reveal-pin', mobile: '9822222222' });
  const l = await call(adminBookings), b = l.j.bookings.find(x => x.mobile === '9822222222');
  expect(r.status === 409 && r.j.error === 'This PIN was set before PIN viewing existed. Reset the PIN to see a new one.' && !r.j.pin, r.status + ' ' + JSON.stringify(r.j));
  expect(b.hasPin === true && b.pinViewable === false && S.files.get('bookings/9822222222.json').body === before, 'flags/record');
  const m = await post(adminBookings, { mode: 'reveal-pin', mobile: '9000000099' });
  expect(m.status === 404, 'missing customer ' + m.status);
  return r.j.error;
});
await test('PIN: reset-pin → new PIN works, old one does not, reveal shows new', async () => {
  const { checkPin } = await import('../api/_lib.js');
  const old = S.pinTester, oldRec = JSON.parse(S.files.get('bookings/9811111111.json').body);
  const r = await post(adminBookings, { mode: 'reset-pin', mobile: '9811111111' });
  const rec = JSON.parse(S.files.get('bookings/9811111111.json').body);
  expect(r.status === 200 && /^\d{6}$/.test(r.j.pin) && r.j.booking.pinViewable && noPinLeak(r.j.booking, r.j.pin), r.status + ' ' + JSON.stringify(r.j));
  expect(rec.pinSalt !== oldRec.pinSalt && rec.pinEnc !== oldRec.pinEnc && rec.name === 'Pin Tester' && rec.createdAt === oldRec.createdAt, 'record');
  expect(checkPin(r.j.pin, rec) && (r.j.pin === old || !checkPin(old, rec)), 'checkPin');
  const v = await post(adminBookings, { mode: 'reveal-pin', mobile: '9811111111' });
  expect(v.status === 200 && v.j.pin === r.j.pin, 'reveal after reset');
  const lo = await post(login, { mobile: '9811111111', pin: r.j.pin });
  expect(lo.status === 200, 'login with new PIN ' + lo.status);
  // legacy record: reset makes it viewable, other fields kept
  const r2 = await post(adminBookings, { mode: 'reset-pin', mobile: '9822222222' });
  const v2 = await post(adminBookings, { mode: 'reveal-pin', mobile: '9822222222' });
  const rec2 = JSON.parse(S.files.get('bookings/9822222222.json').body);
  expect(r2.status === 200 && v2.j.pin === r2.j.pin && rec2.name === 'Old Timer' && rec2.payments.length === 0 && !checkPin('000000', { pinSalt: 's', pinHash: 'h' }), 'legacy reset');
  const r3 = await post(adminBookings, { mode: 'reset-pin', mobile: '9000000099' });
  expect(r3.status === 404 && !S.files.has('bookings/9000000099.json'), 'reset of missing customer ' + r3.status);
});
await test('PIN: edit-form "new PIN" and bulk import also store pinEnc', async () => {
  const e = await post(adminBookings, { mode: 'edit', mobile: '9811111111', newPin: true });
  const v = await post(adminBookings, { mode: 'reveal-pin', mobile: '9811111111' });
  const imp = await post(adminImport, { customers: [{ row: 2, mobile: '9833333333', name: 'Imported Pin' }], payments: [] });
  const ipin = imp.j.results.find(x => x.mobile === '9833333333').pin;
  const v2 = await post(adminBookings, { mode: 'reveal-pin', mobile: '9833333333' });
  expect(e.status === 200 && /^\d{6}$/.test(e.j.pin) && v.j.pin === e.j.pin && /^\d{6}$/.test(ipin) && v2.j.pin === ipin, `${e.j.pin}/${v.j.pin} ${ipin}/${v2.j.pin}`);
});
await test('PIN: without PIN_ENC_KEY/SESSION_SECRET no pinEnc is stored and reveal says unavailable', async () => {
  const ss = process.env.SESSION_SECRET; delete process.env.SESSION_SECRET; delete process.env.PIN_ENC_KEY;
  try {
    const r = await post(adminBookings, { mode: 'create', name: 'No Key', mobile: '9844444444' });
    const rec = JSON.parse(S.files.get('bookings/9844444444.json').body);
    const v = await post(adminBookings, { mode: 'reveal-pin', mobile: '9844444444' });
    expect(r.status === 200 && r.j.pin && !('pinEnc' in rec) && r.j.booking.pinViewable === false && v.status === 409 && /not set up/.test(v.j.error), JSON.stringify(v.j));
  } finally { process.env.SESSION_SECRET = ss; }
  process.env.PIN_ENC_KEY = 'separate-key';   // a different key cannot read PINs encrypted with the old one
  try { const v = await post(adminBookings, { mode: 'reveal-pin', mobile: '9811111111' }); expect(v.status === 409 && !v.j.pin, 'wrong key ' + v.status); }
  finally { delete process.env.PIN_ENC_KEY; }
});
await test('Delete customer', async () => {
  const r = await call(adminBookings, { method: 'DELETE', body: { mobile: '9000000003' } });
  const l = await call(adminBookings);
  expect(r.status === 200 && !l.j.bookings.some(b => b.mobile === '9000000003'), String(r.status));
});
await test('Every booking write is private with ifMatch on edits', async () => {
  const puts = S.calls.filter(c => c[0] === 'put' && c[1].startsWith('bookings/'));
  expect(puts.every(c => c[2].access === 'private'), 'non-private put');
  expect(puts.some(c => c[2].ifMatch), 'no conditional writes');
});

const w = Math.max(...results.map(r => r[0].length));
console.log('\n' + 'Test'.padEnd(w) + ' | Result | Note\n' + '-'.repeat(w) + '-|--------|-----');
for (const [n, s, note] of results) console.log(n.padEnd(w) + ' | ' + s.padEnd(6) + ' | ' + String(note).slice(0, 110));
const failed = results.filter(r => r[1] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
