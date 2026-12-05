// GET /api/enquiries — admin only (header x-admin-key must equal the ADMIN_KEY environment variable).
// Newest first, up to 500. Each enquiry carries its follow-up status ('new' when never updated).
import { list, get } from '@vercel/blob';
import { isAdmin } from './_lib.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!isAdmin(req)) return res.status(401).json({ error: 'Wrong admin key' });
  try {
    const blobs = [];
    let cursor;
    do {
      const r = await list({ prefix: 'enquiries/e/', cursor, limit: 1000 });
      blobs.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    blobs.sort((a, b) => (a.pathname < b.pathname ? 1 : -1));
    const pick = blobs.slice(0, 500), out = new Array(pick.length);
    // read in parallel batches (one-by-one reads timed out with many enquiries); a bad file is skipped, not fatal.
    // useCache:false so a status change made a moment ago is shown at once.
    for (let i = 0; i < pick.length; i += 20) {
      await Promise.all(pick.slice(i, i + 20).map(async (b, j) => {
        try {
          const g = await get(b.pathname, { access: 'private', useCache: false });
          if (g && g.statusCode === 200 && g.stream) { const e = JSON.parse(await new Response(g.stream).text()); out[i + j] = { ...e, status: e.status || 'new' }; }
        } catch (e) { console.error('skip enquiry', b.pathname, e && e.message); }
      }));
    }
    return res.status(200).json({ count: blobs.length, enquiries: out.filter(Boolean) });
  } catch (err) {
    console.error('list failed', err && err.message);
    return res.status(500).json({ error: 'Could not load enquiries' });
  }
}
