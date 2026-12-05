# roadiestravelclub.com

Website for **Roadies Travel Club**, featuring the Kerala Christmas & New Year Special (25 Dec 2026 – 1 Jan 2027).

- `config.json` holds **all business details**: WhatsApp and phone numbers, email, social links, tour dates and analytics IDs. Edit it and push; Vercel rebuilds automatically. An empty value hides that item on the site.
- `build.mjs` is the Node.js build. It generates every page into `public/` with SEO metadata, sitemap.xml and robots.txt.
- `src/assets/` holds the styles and scripts. `media/` holds optimised images (WebP) and videos (H.264, faststart).
- `api/enquiry.js` validates and stores enquiries privately in Vercel Blob, with a honeypot, timing check, rate limit and duplicate guard.
- `api/enquiries.js` and `/admin` let you view and download enquiries. This needs the `ADMIN_KEY` environment variable.

Local build: `node build.mjs`, then serve `public/`.

## Online booking + Razorpay
Pages: `/book-your-tour`, `/cart`, `/checkout`, `/booking-confirmed` (built by `src/booking.mjs`). Tours, prices (per vehicle), extra charges and policy texts live in `data/booking-tours.json`; the server prices bookings only from that file. Bookings are stored privately as `orders/{ref}.json` (indexes under `order-idx/`) and linked to `bookings/{mobile}.json` via `orderRefs`. Team view: dashboard → **Online Bookings**.

Vercel env vars: `PAYMENTS_ENABLED=true`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Use `rzp_test_…` keys first (a TEST MODE banner is shown). Without them, checkout saves the booking as *Awaiting Payment* and tells the customer the team will contact them.
Razorpay webhook: `https://roadiestravelclub.com/api/razorpay-webhook`, events `payment.captured`, `payment.failed`, `order.paid`.
Confirmation emails are not sent (no email provider configured); customers see `/booking-confirmed` and get WhatsApp help links.
Tests (offline, mocked storage + Razorpay): `node scripts/test-booking.mjs`.
