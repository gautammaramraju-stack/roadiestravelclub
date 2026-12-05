// Admin customers API. Header x-admin-key required.
//   GET                → { statuses, tours, cities, fuels, bookings }
//   POST {mode, ...}   → create (mode:'create', 409 if the mobile already exists) or edit (mode:'edit', 404 if missing).
//                        Without mode it upserts (older clients). Only fields that are sent are changed, so fields
//                        this form does not know about are always kept.
//   POST {mode:'reveal-pin', mobile} → { pin } — the customer's current login PIN (409 if it was set before PIN viewing existed)
//   POST {mode:'reset-pin', mobile}  → { pin, booking } — new 6-digit PIN; old PIN and existing customer sessions stop working
//   DELETE {mobile}    → deletes the customer and their payments
import { isAdmin, normMobile, getBooking, updateBooking, deleteBooking, listBookings, adminView, setPin, decryptPin, pinViewingEnabled, newPin, readBody,
  TOURS, CITIES, FUELS, EMAIL_RE, cleanText, cleanLine, parseAmount, cleanReg, matchTour, matchCity } from './_lib.js';
import guide from '../trip-guide.json' with { type: 'json' };

const STATUSES = guide.statuses;
const DEFAULT_STATUS = STATUSES.includes('Booking confirmed') ? 'Booking confirmed' : STATUSES[0];
const has = (b, k) => Object.prototype.hasOwnProperty.call(b, k) && b[k] !== undefined && b[k] !== null;

// Validates the request body; returns { set: {field: value}, errors: {field: message} }
export function validateCustomer(b, old) {
  const set = {}, errors = {};
  if (has(b, 'name') || !old) {
    const name = cleanLine(b.name, 80);
    if (name.length < 2) errors.name = 'Enter the customer’s full name.'; else set.name = name;
  }
  if (has(b, 'whatsapp')) {
    const w = String(b.whatsapp).trim();
    if (!w) set.whatsapp = '';
    else { const n = normMobile(w); if (n) set.whatsapp = n; else errors.whatsapp = 'Enter a valid 10-digit WhatsApp number or leave it blank.'; }
  }
  if (has(b, 'email')) {
    const e = cleanLine(b.email, 120).toLowerCase();
    if (e && !EMAIL_RE.test(e)) errors.email = 'Enter a valid email address (e.g. name@gmail.com) or leave it blank.'; else set.email = e;
  }
  if (has(b, 'city') && String(b.city).trim()) {
    const c = matchCity(b.city);
    if (c) set.city = c; else if (old && cleanLine(b.city, 40) === old.city) { /* keep legacy value */ } else errors.city = 'Choose a departure city from the list.';
  }
  if (has(b, 'tour') && String(b.tour).trim()) {
    const raw = cleanLine(b.tour, 160);
    if (TOURS.includes(raw)) set.tour = raw;
    else if (old && raw === old.tour) { /* keep legacy tour name */ }
    else { const t = matchTour(raw); if (t) set.tour = t; else errors.tour = 'Choose a tour from the list.'; }
  } else if (!old) set.tour = TOURS[0];
  if (has(b, 'travellers') && String(b.travellers).trim() !== '') {
    const t = Number(b.travellers);
    if (!Number.isInteger(t) || t < 1 || t > 50) errors.travellers = 'Travellers must be a whole number from 1 to 50.'; else set.travellers = t;
  } else if (!old) set.travellers = 1;
  if (has(b, 'packageAmount')) {
    const a = parseAmount(b.packageAmount);
    if (a === '') set.packageAmount = 0;
    else if (!(a >= 0 && a <= 10000000)) errors.packageAmount = 'Enter the package amount in rupees, numbers only (e.g. 45000).';
    else set.packageAmount = a;
  } else if (!old) set.packageAmount = 0;
  if (has(b, 'status') && String(b.status).trim()) {
    if (STATUSES.includes(b.status)) set.status = b.status; else errors.status = 'Choose a trip status from the list.';
  }
  if (has(b, 'vehicleMake')) set.vehicleMake = cleanLine(b.vehicleMake, 40);
  if (has(b, 'vehicleModel')) set.vehicleModel = cleanLine(b.vehicleModel, 40);
  if (has(b, 'vehicleReg')) {
    const r = cleanReg(b.vehicleReg);
    if (r && !/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$|^\d{2}BH\d{4}[A-Z]{1,2}$/.test(r)) errors.vehicleReg = 'Enter a valid registration number, e.g. TS09AB1234, or leave it blank.';
    else set.vehicleReg = r;
  }
  if (has(b, 'vehicleFuel')) {
    const f = String(b.vehicleFuel).trim();
    if (!f) set.vehicleFuel = ''; else if (FUELS.includes(f)) set.vehicleFuel = f; else errors.vehicleFuel = 'Choose a fuel type from the list.';
  }
  if (has(b, 'payment')) set.payment = cleanLine(b.payment, 120);
  if (has(b, 'teamMessage')) set.teamMessage = cleanText(b.teamMessage, 600);
  if (has(b, 'notes')) set.notes = cleanText(b.notes, 1000);
  if (has(b, 'disabled')) set.disabled = b.disabled === true || b.disabled === 'true' || b.disabled === 'on';
  return { set, errors };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Wrong admin key' });
  try {
    if (req.method === 'GET') {
      const all = (await listBookings()).map(adminView).sort((a, b) => (String(a.updatedAt || '') < String(b.updatedAt || '') ? 1 : -1));
      return res.status(200).json({ statuses: STATUSES, tours: TOURS, cities: CITIES, fuels: FUELS, bookings: all });
    }
    if (!['POST', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
    const b = readBody(req);
    const mobile = normMobile(b.mobile);
    if (!mobile) return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8 or 9).', errors: { mobile: 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8 or 9).' } });
    if (req.method === 'DELETE') { await deleteBooking(mobile); return res.status(200).json({ ok: true, deleted: mobile }); }
    if (b.mode === 'reveal-pin') {
      const rec = await getBooking(mobile);
      if (!rec) return res.status(404).json({ error: 'This customer no longer exists — they may have been deleted. Go back to the list and refresh.' });
      if (!rec.pinHash) return res.status(409).json({ error: 'This customer has no login PIN yet. Use “Reset PIN” to create one.', code: 'no-pin' });
      if (!pinViewingEnabled()) return res.status(409).json({ error: 'PIN viewing is not set up on the server (PIN_ENC_KEY / SESSION_SECRET missing).', code: 'not-configured' });
      if (!rec.pinEnc) return res.status(409).json({ error: 'This PIN was set before PIN viewing existed. Reset the PIN to see a new one.', code: 'legacy' });
      const pin = decryptPin(rec.pinEnc);
      if (!pin) return res.status(409).json({ error: 'This PIN can no longer be read (the server key changed). Reset the PIN to see a new one.', code: 'unreadable' });
      console.log('admin: login PIN viewed for', mobile.slice(0, 2) + '******' + mobile.slice(-2), new Date().toISOString());
      return res.status(200).json({ ok: true, pin });
    }
    if (b.mode === 'reset-pin') {
      let pin = null;
      const rec = await updateBooking(mobile, old => {
        if (!old) return { error: 'This customer no longer exists — they may have been deleted. Go back to the list and refresh.', code: 404 };
        pin = newPin();
        return setPin({ ...old, updatedAt: new Date().toISOString() }, pin);
      });
      if (rec && rec.error) return res.status(rec.code || 400).json({ error: rec.error });
      return res.status(200).json({ ok: true, booking: adminView(rec), pin });
    }
    const mode = b.mode === 'create' || b.mode === 'edit' ? b.mode : 'upsert';
    let pin = null;
    const rec = await updateBooking(mobile, old => {
      if (old && mode === 'create') return { error: `A customer with mobile ${mobile} already exists (${old.name || 'no name'}). Open their profile to edit it instead.`, code: 409, existing: adminView(old) };
      if (!old && mode === 'edit') return { error: 'This customer no longer exists — they may have been deleted. Go back to the list and refresh.', code: 404 };
      const { set, errors } = validateCustomer(b, old);
      if (Object.keys(errors).length) return { error: Object.values(errors)[0], errors, code: 400 };
      const now = new Date().toISOString();
      const status = set.status || old?.status || DEFAULT_STATUS;
      const r = { ...(old || {}), ...set, mobile, status, createdAt: old?.createdAt || now, updatedAt: now };
      if (!old) {
        r.payments = [];
        if (b.enquiryId) r.enquiryId = cleanLine(b.enquiryId, 100);
      }
      if (old?.status !== status) r.history = [...(old?.history || []), { status, at: now }].slice(-30);
      pin = null;
      if (!old || !old.pinHash || b.newPin === true || b.newPin === 'true' || b.newPin === 'on') { pin = newPin(); setPin(r, pin); }
      return r;
    });
    if (rec && rec.error) return res.status(rec.code || 400).json({ error: rec.error, errors: rec.errors, existing: rec.existing });
    return res.status(200).json({ ok: true, created: !!rec && rec.createdAt === rec.updatedAt, booking: adminView(rec), pin });
  } catch (err) {
    console.error('admin bookings', err && err.message);
    return res.status(500).json({ error: 'Could not reach the bookings storage, so nothing was saved. Please try again in a minute.' });
  }
}
