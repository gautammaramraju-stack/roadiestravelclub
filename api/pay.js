// One function for three booking endpoints (keeps the project within Vercel's function limit).
// /api/booking-status, /api/razorpay-order and /api/razorpay-verify are rewritten here with ?op=… (see vercel.json).
import status from './_h-booking-status.js';
import order from './_h-razorpay-order.js';
import verify from './_h-razorpay-verify.js';
import { orderHandler as balance, verifyHandler as balanceVerify } from './_h-balance.js';

const OPS = { status, order, verify, balance, 'balance-verify': balanceVerify };

export default async function handler(req, res) {
  const op = (req.query && req.query.op) || new URL(req.url, 'http://x').searchParams.get('op');
  const h = OPS[op];
  if (!h) { res.status(404).json({ error: 'Not found' }); return; }
  return h(req, res);
}
