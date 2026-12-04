# roadiestravelclub.com

Website for **Roadies Travel Club**, featuring the Kerala Christmas & New Year Special (25 Dec 2026 – 1 Jan 2027).

- `config.json` holds **all business details**: WhatsApp and phone numbers, email, social links, tour dates and analytics IDs. Edit it and push; Vercel rebuilds automatically. An empty value hides that item on the site.
- `build.mjs` is the Node.js build. It generates every page into `public/` with SEO metadata, sitemap.xml and robots.txt.
- `src/assets/` holds the styles and scripts. `media/` holds optimised images (WebP) and videos (H.264, faststart).
- `api/enquiry.js` validates and stores enquiries privately in Vercel Blob, with a honeypot, timing check, rate limit and duplicate guard.
- `api/enquiries.js` and `/admin` let you view and download enquiries. This needs the `ADMIN_KEY` environment variable.

Local build: `node build.mjs`, then serve `public/`.
