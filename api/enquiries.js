// GET /api/enquiries — admin only (header x-admin-key must equal the ADMIN_KEY environment variable).
import { list, get } from '@vercel/blob';
import crypto from 'node:crypto';

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const key = process.env.ADMIN_KEY;
  if (!key || !same(req.headers['x-admin-key'] || '', key)) return res.status(401).json({ error: 'Wrong admin key' });
  try {
    const blobs = [];
    let cursor;
    do {
      const r = await list({ prefix: 'enquiries/e/', cursor, limit: 1000 });
      blobs.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    blobs.sort((a, b) => (a.pathname < b.pathname ? 1 : -1));
    const out = [];
    for (const b of blobs.slice(0, 500)) {
      const g = await get(b.pathname, { access: 'private' });
      if (g && g.statusCode === 200) out.push(JSON.parse(await new Response(g.stream).text()));
    }
    return res.status(200).json({ count: blobs.length, enquiries: out });
  } catch (err) {
    console.error('list failed', err && err.message);
    return res.status(500).json({ error: 'Could not load enquiries' });
  }
}
