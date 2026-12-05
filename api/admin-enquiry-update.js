// Admin: POST {id, status:'new'|'contacted'|'converted', customerMobile?} → updates one enquiry's follow-up status.
// Read-modify-write of enquiries/e/{id}.json: every field the visitor sent is kept.
import { put, get } from '@vercel/blob';
import { isAdmin, normMobile, readBody, isPreconditionError } from './_lib.js';

const STATUSES = ['new', 'contacted', 'converted'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
  if (!isAdmin(req)) return res.status(401).json({ error: 'Wrong admin key' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const b = readBody(req);
  const id = String(b.id || '');
  if (!/^[A-Za-z0-9-]{8,100}$/.test(id)) return res.status(400).json({ error: 'Unknown enquiry.' });
  if (!STATUSES.includes(b.status)) return res.status(400).json({ error: 'Status must be new, contacted or converted.' });
  const cm = b.customerMobile ? normMobile(b.customerMobile) : null;
  if (b.customerMobile && !cm) return res.status(400).json({ error: 'Enter a valid 10-digit customer mobile number.' });
  const path = `enquiries/e/${id}.json`;
  try {
    for (let i = 0; ; i++) {
      const g = await get(path, { access: 'private', useCache: false });
      if (!g || g.statusCode !== 200 || !g.stream) return res.status(404).json({ error: 'This enquiry no longer exists.' });
      const rec = JSON.parse(await new Response(g.stream).text());
      const now = new Date().toISOString();
      const out = { ...rec, status: b.status, statusAt: now, ...(cm ? { customerMobile: cm } : {}),
        statusHistory: [...(Array.isArray(rec.statusHistory) ? rec.statusHistory : []), { status: b.status, at: now }].slice(-20) };
      try {
        await put(path, JSON.stringify(out), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60, ...(g.blob && g.blob.etag && i === 0 ? { ifMatch: g.blob.etag } : {}) });
        return res.status(200).json({ ok: true, enquiry: out });
      } catch (e) { if (i >= 2 || !isPreconditionError(e)) throw e; }
    }
  } catch (err) {
    console.error('enquiry update', err && err.message);
    return res.status(500).json({ error: 'Could not update the enquiry. Please try again.' });
  }
}
