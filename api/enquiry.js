// POST /api/enquiry — validates and stores an enquiry privately in Vercel Blob.
import { put, head } from '@vercel/blob';
import crypto from 'node:crypto';
import { sendAlert } from './_alert.js';

const CITIES = ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Bangalore', 'Other'];
// keep in sync with enquiryOptions in data/tours.json (the first entry is the Kerala registration popup's label)
const TOURS = ['Kerala Christmas & New Year Special (25 December 2026 – 1 January 2027)',
  'Kerala Strangers Trip – Car Convoy (25 Dec 2026 – 1 Jan 2027)', 'Ananthagiri Hills Ride – 9–10 January 2027', 'Bullet Ride Convoy – 13–14 February 2027', 'Rajasthan Royal Explorer – 24 February 2027',
  'Coming Soon – Himachal Pradesh', 'Coming Soon – Seven Sisters', 'Coming Soon – Nepal'];
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const mobileOk = v => {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
};
const hash = s => crypto.createHash('sha256').update(s).digest('hex');

// soft per-instance rate limit (spam protection layer on top of honeypot + timing)
const hits = new Map();
function limited(ip) {
  const now = Date.now(), win = 10 * 60 * 1000;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 6;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};

  // spam traps: hidden field must stay empty, and a human takes > 3 s to fill the form
  const started = Number(b.t);
  if (b.company || !started || Date.now() - started < 3000) return res.status(200).json({ ok: true });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ error: 'Too many enquiries from this connection. Please try again later or chat with us on WhatsApp.' });

  const name = clean(b.name, 80);
  const mobile = mobileOk(b.mobile);
  const whatsapp = clean(b.whatsapp, 20) ? mobileOk(b.whatsapp) : '';
  const email = clean(b.email, 120);
  const city = clean(b.city, 40);
  const travellers = Number(b.travellers);
  const tour = clean(b.tour, 120);
  const message = String(b.message ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 1000);

  const errors = {};
  if (name.length < 2) errors.name = 'Please enter your full name.';
  if (!mobile) errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  if (whatsapp === null) errors.whatsapp = 'Enter a valid WhatsApp number or leave it blank.';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address.';
  if (!CITIES.includes(city)) errors.city = 'Please choose your departure city.';
  if (!Number.isInteger(travellers) || travellers < 1 || travellers > 50) errors.travellers = 'Enter between 1 and 50 travellers.';
  if (!TOURS.includes(tour)) errors.tour = 'Please choose a tour.';
  if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], errors });

  try {
    // duplicate protection: same mobile + tour within 30 minutes is treated as one enquiry
    const bucket = Math.floor(Date.now() / (30 * 60 * 1000));
    const dkey = `enquiries/dedupe/${hash(mobile + '|' + tour + '|' + bucket)}.json`;
    const seen = await head(dkey).catch(() => null);
    if (seen) return res.status(200).json({ ok: true, duplicate: true });

    const receivedAt = new Date().toISOString();
    const id = receivedAt.replace(/[:.]/g, '-') + '-' + crypto.randomBytes(6).toString('hex');
    const record = { id, receivedAt, name, mobile, whatsapp: whatsapp || '', email, city, travellers, tour, message, ipHash: hash(ip).slice(0, 16) };
    await put(`enquiries/e/${id}.json`, JSON.stringify(record), { access: 'private', contentType: 'application/json', addRandomSuffix: false });
    await put(dkey, '{}', { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
    await sendAlert(`New enquiry: ${name} (${tour.split(' – ')[0]})`, [['Name', name], ['Mobile', mobile], ['WhatsApp', whatsapp], ['Email', email], ['City', city], ['Travellers', travellers], ['Tour', tour], ['Message', message], ['Received', new Date(receivedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })]]);
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('enquiry store failed', err && err.message);
    return res.status(500).json({ error: 'Sorry, we could not save your enquiry. Please chat with us on WhatsApp.' });
  }
}
