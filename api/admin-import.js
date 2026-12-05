// Admin bulk import from Excel (parsed in the browser, sent here as JSON).
// POST { customers: [{row, mobile, name, whatsapp, email, city, tour, travellers, vehicleMake, vehicleModel, vehicleReg,
//                     vehicleFuel, packageAmount, status, payment, teamMessage, notes}],
//        payments:  [{row, mobile, amount, kind, mode, date, ref, note}] }
// Customers are created or updated (blank cells never wipe existing data); payments are added,
// skipping exact duplicates (same amount, date, mode and reference) so re-uploading a sheet is safe.
import crypto from 'node:crypto';
import { isAdmin, normMobile, updateBooking, hashPin, newPin, PAY_MODES, PAY_KINDS, TOURS, FUELS, EMAIL_RE, matchTour, matchCity, cleanReg, readBody } from './_lib.js';
import guide from '../trip-guide.json' with { type: 'json' };

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const key = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pick = (list, v, alias = {}) => { const k = key(v); if (!k) return null; if (alias[k]) return alias[k]; return list.find(x => key(x) === k) || list.find(x => key(x).startsWith(k) || k.startsWith(key(x))) || null; };
const MODE_ALIAS = { gpay: 'Google Pay', googlepay: 'Google Pay', gp: 'Google Pay', phonepe: 'PhonePe', pp: 'PhonePe', upi: 'Other UPI', bhim: 'Other UPI', neft: 'Bank transfer', imps: 'Bank transfer', rtgs: 'Bank transfer', bank: 'Bank transfer', banktransfer: 'Bank transfer', accounttransfer: 'Bank transfer', transfer: 'Bank transfer', cash: 'Cash', cheque: 'Cheque', check: 'Cheque', paytm: 'Paytm' };
const KIND_ALIAS = { advance: 'Advance', adv: 'Advance', booking: 'Advance', part: 'Part payment', partial: 'Part payment', installment: 'Part payment', instalment: 'Part payment', balance: 'Balance payment', final: 'Balance payment', full: 'Full payment', fullpayment: 'Full payment', refund: 'Refund' };
const money = v => { const n = Math.round(Number(String(v ?? '').replace(/[,₹\s]|rs\.?|inr/gi, ''))); return Number.isFinite(n) ? n : NaN; };
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const MAX_ROWS = 1000;

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Wrong admin key' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const b = readBody(req);
  const customers = Array.isArray(b.customers) ? b.customers : [], payments = Array.isArray(b.payments) ? b.payments : [];
  if (!customers.length && !payments.length) return res.status(400).json({ error: 'The file has no rows to import.' });
  if (customers.length + payments.length > MAX_ROWS) return res.status(400).json({ error: `Please upload at most ${MAX_ROWS} rows at a time.` });

  const results = [];
  const groups = new Map();
  const add = (m, kind, r) => { if (!groups.has(m)) groups.set(m, { c: [], p: [] }); groups.get(m)[kind].push(r); };
  for (const r of customers) {
    const m = normMobile(r.mobile);
    if (!m) { results.push({ sheet: 'Customers', row: r.row, mobile: clean(r.mobile, 20), name: clean(r.name, 80), ok: false, msg: 'Invalid mobile number' }); continue; }
    add(m, 'c', r);
  }
  for (const r of payments) {
    const m = normMobile(r.mobile);
    if (!m) { results.push({ sheet: 'Payments', row: r.row, mobile: clean(r.mobile, 20), ok: false, msg: 'Invalid mobile number' }); continue; }
    add(m, 'p', r);
  }

  const now = new Date().toISOString();
  async function doGroup(mobile, g) {
    const out = [];
    try {
      await updateBooking(mobile, old => {
        out.length = 0;
        let rec = old ? { ...old } : null;
        for (const r of g.c) {
          const name = clean(r.name, 80);
          if (!rec && !name) { out.push({ sheet: 'Customers', row: r.row, mobile, ok: false, msg: 'Name is required for a new customer' }); continue; }
          const created = !rec;
          rec = rec || { mobile, tour: TOURS[0], createdAt: now, history: [], payments: [] };
          const msgs = [];
          if (name) rec.name = name;
          if (clean(r.city, 40)) rec.city = matchCity(r.city) || clean(r.city, 40);
          if (clean(r.whatsapp, 20)) { const w = normMobile(r.whatsapp); if (w) rec.whatsapp = w; else msgs.push('WhatsApp number ignored'); }
          if (clean(r.email, 120)) { const e = clean(r.email, 120).toLowerCase(); if (EMAIL_RE.test(e)) rec.email = e; else msgs.push('email ignored'); }
          if (clean(r.tour, 160)) { const t = matchTour(r.tour); if (t) rec.tour = t; else msgs.push(`unknown tour "${clean(r.tour, 30)}"`); }
          if (clean(r.vehicleMake, 40)) rec.vehicleMake = clean(r.vehicleMake, 40);
          if (clean(r.vehicleModel, 40)) rec.vehicleModel = clean(r.vehicleModel, 40);
          if (cleanReg(r.vehicleReg)) rec.vehicleReg = cleanReg(r.vehicleReg);
          if (clean(r.vehicleFuel, 20)) { const f = FUELS.find(x => key(x) === key(r.vehicleFuel)); if (f) rec.vehicleFuel = f; else msgs.push('fuel ignored'); }
          if (clean(r.notes, 1000)) rec.notes = clean(r.notes, 1000);
          if (String(r.travellers ?? '').trim()) { const t = parseInt(r.travellers, 10); if (t >= 1 && t <= 50) rec.travellers = t; else msgs.push('travellers ignored'); }
          rec.travellers = rec.travellers || 1;
          if (String(r.packageAmount ?? '').trim()) { const a = money(r.packageAmount); if (a >= 0 && a <= 10000000) rec.packageAmount = a; else msgs.push('package amount ignored'); }
          let st = rec.status || 'Booking confirmed';
          if (String(r.status ?? '').trim()) { const s = pick(guide.statuses, r.status); if (s) st = s; else msgs.push(`unknown status "${clean(r.status, 30)}"`); }
          if (st !== rec.status) { rec.history = [...(rec.history || []), { status: st, at: now }].slice(-30); rec.status = st; }
          if (clean(r.payment, 120)) rec.payment = clean(r.payment, 120);
          if (clean(r.teamMessage, 600)) rec.teamMessage = clean(r.teamMessage, 600);
          let pin = null;
          if (!rec.pinHash) { pin = newPin(); const h = hashPin(pin); rec.pinHash = h.hash; rec.pinSalt = h.salt; }
          rec.updatedAt = now;
          out.push({ sheet: 'Customers', row: r.row, mobile, name: rec.name, ok: true, msg: (created ? 'Created' : 'Updated') + (msgs.length ? ' (' + msgs.join(', ') + ')' : ''), pin });
        }
        for (const r of g.p) {
          if (!rec) { out.push({ sheet: 'Payments', row: r.row, mobile, ok: false, msg: 'No customer with this mobile — add them in the Customers sheet' }); continue; }
          const amount = money(r.amount);
          if (!(amount > 0 && amount <= 10000000)) { out.push({ sheet: 'Payments', row: r.row, mobile, name: rec.name, ok: false, msg: 'Invalid amount' }); continue; }
          const mode = pick(PAY_MODES, r.mode, MODE_ALIAS);
          if (!mode) { out.push({ sheet: 'Payments', row: r.row, mobile, name: rec.name, ok: false, msg: `Unknown "Paid by": ${clean(r.mode, 30) || '(blank)'}` }); continue; }
          const kind = pick(PAY_KINDS, r.kind, KIND_ALIAS) || 'Part payment';
          const date = okDate(r.date) ? r.date : now.slice(0, 10);
          const ref = clean(r.ref, 60);
          rec.payments = rec.payments || [];
          if (rec.payments.some(p => p.amount === amount && p.date === date && p.mode === mode && (p.ref || '') === ref && p.kind === kind)) {
            out.push({ sheet: 'Payments', row: r.row, mobile, name: rec.name, ok: true, skipped: true, msg: 'Already recorded — skipped' }); continue;
          }
          rec.payments.push({ id: crypto.randomBytes(6).toString('hex'), amount, kind, mode, date, ref, note: clean(r.note, 200), addedAt: now, via: 'import' });
          rec.updatedAt = now;
          out.push({ sheet: 'Payments', row: r.row, mobile, name: rec.name, ok: true, msg: `${kind} ₹${amount.toLocaleString('en-IN')} by ${mode}` + (okDate(r.date) ? '' : ' (date missing — used today)') });
        }
        return rec && out.some(o => o.ok && !o.skipped) ? rec : null;   // nothing to save → skip the write
      });
    } catch (e) {
      console.error('import', mobile, e && e.message);
      out.length = 0;
      [...g.c.map(r => ['Customers', r]), ...g.p.map(r => ['Payments', r])].forEach(([sheet, r]) => out.push({ sheet, row: r.row, mobile, ok: false, msg: 'Could not save — please upload again' }));
    }
    return out;
  }

  const entries = [...groups.entries()];
  for (let i = 0; i < entries.length; i += 8) {
    const chunk = await Promise.all(entries.slice(i, i + 8).map(([m, g]) => doGroup(m, g)));
    chunk.forEach(o => results.push(...o));
  }
  results.sort((a, b) => (a.sheet === b.sheet ? (a.row || 0) - (b.row || 0) : a.sheet === 'Customers' ? -1 : 1));
  return res.status(200).json({ ok: true, results,
    summary: { created: results.filter(r => /^Created/.test(r.msg)).length, updated: results.filter(r => /^Updated/.test(r.msg)).length,
      payments: results.filter(r => r.sheet === 'Payments' && r.ok && !r.skipped).length, skipped: results.filter(r => r.skipped).length, errors: results.filter(r => !r.ok).length } });
}
