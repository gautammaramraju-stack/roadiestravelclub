// POST /api/booking-create — validates an online tour booking, prices it from data/booking-tours.json
// and stores it privately as orders/{ref}.json with status "Awaiting Payment". Idempotent.
import { sendAlert } from './_alert.js';
import { normMobile, updateBooking } from './_lib.js';
import {
  DATA, PAID, PAYABLE, clean, sha, tourById, readBody, classifyVehicle, normReg, regOk, priceFor,
  getOrder, updateOrder, getIndex, setIndex, createUniqueOrder, publicOrder, limited,
} from './_booking.js';

const FUELS = ['Petrol', 'Diesel'];

export function validate(b) {
  const tour = tourById(clean(b.tourId, 60));
  const errors = {};
  if (!tour || !tour.bookable) return { errors: { tourId: 'This tour is not open for online booking.' } };
  const v = {
    tour,
    name: clean(b.name, 80),
    mobile: normMobile(b.mobile),
    whatsapp: clean(b.whatsapp, 20) ? normMobile(b.whatsapp) : '',
    email: clean(b.email, 120).toLowerCase(),
    city: clean(b.city, 40),
    make: clean(b.make, 40),
    model: clean(b.model, 50),
    reg: clean(b.reg, 20).toUpperCase(),
    fuel: clean(b.fuel, 10),
    travellers: Number(b.travellers),
    requirements: String(b.requirements ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 600),
    premiumEquivalent: b.premiumEquivalent === true || b.premiumEquivalent === 'true',
  };
  const maxT = tour.maxTravellersPerVehicle || 8;
  if (v.name.length < 2) errors.name = 'Please enter your full name.';
  if (!v.mobile) errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  if (v.whatsapp === null) errors.whatsapp = 'Enter a valid WhatsApp number or leave it blank.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) errors.email = 'Enter a valid email address.';
  if (!tour.cities.includes(v.city)) errors.city = 'Please choose your starting city.';
  if (!FUELS.includes(v.fuel)) errors.fuel = 'Choose Petrol or Diesel.';
  if (v.make.length < 2) errors.make = 'Enter the vehicle manufacturer.';
  if (v.model.length < 1) errors.model = 'Enter the vehicle model.';
  if (!regOk(v.reg)) errors.reg = 'Enter a valid registration number, e.g. TS 09 AB 1234.';
  if (!Number.isInteger(v.travellers) || v.travellers < 1 || v.travellers > maxT) errors.travellers = `Enter between 1 and ${maxT} travellers for this vehicle.`;
  const elig = classifyVehicle(v.make, v.model, DATA.vehicleRules);
  if (['ev', 'auto', 'hatchback'].includes(elig.status)) errors.model = elig.reason;
  else if (elig.status === 'unknown' && !v.premiumEquivalent) errors.premiumEquivalent = elig.reason;
  v.eligibility = elig.status === 'ok' ? 'Known SUV' : 'Premium SUV equivalent (declared, verify)';
  v.pricing = priceFor(tour, v.city, v.fuel);
  if (!v.pricing && !errors.city && !errors.fuel) errors.city = 'No price is set for this city and fuel type.';
  return { v, errors };
}

const matches = (o, v) => o && o.tourId === v.tour.id && o.customer?.mobile === v.mobile && o.vehicle?.regNorm === normReg(v.reg);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const b = await readBody(req);
  if (b.company) return res.status(400).json({ error: 'Invalid request.' }); // honeypot
  if (limited(req, 40)) return res.status(429).json({ error: 'Too many attempts. Please try again later or chat with us on WhatsApp.' });

  const { v, errors } = validate(b);
  if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], errors });

  const idem = /^[A-Za-z0-9_-]{8,64}$/.test(String(b.idempotencyKey || '')) ? String(b.idempotencyKey) : '';
  const regNorm = normReg(v.reg);
  const vehKey = sha(`${v.mobile}|${regNorm}|${v.tour.id}`);
  const idemKey = idem ? sha('idem|' + idem) : '';

  try {
    // 1) same mobile + vehicle + tour, 2) same client idempotency key
    let existing = null;
    const idemRef = idemKey ? await getIndex('idem', idemKey) : null;
    const byVeh = await getIndex('veh', vehKey);
    if (byVeh) { const o = await getOrder(byVeh); if (matches(o, v)) existing = o; }
    if (!existing && idemRef) { const o = await getOrder(idemRef); if (o && o.tourId === v.tour.id) existing = o; }

    if (existing && PAID.includes(existing.status)) {
      // a retried request with the same key gets the same (paid) booking back; anyone else is told it is taken
      if (idemRef === existing.ref && matches(existing, v)) return res.status(200).json({ ok: true, paid: true, reused: true, ref: existing.ref, booking: publicOrder(existing) });
      return res.status(409).json({ error: `This vehicle is already booked for this tour (booking ${existing.ref}).`, ref: existing.ref, status: existing.status });
    }

    const now = new Date().toISOString();
    const fill = o => {
      o.tourId = v.tour.id; o.tourName = v.tour.name; o.tourDates = v.tour.dates;
      o.customer = { name: v.name, mobile: v.mobile, whatsapp: v.whatsapp || '', email: v.email };
      o.startCity = v.city; o.travellers = v.travellers; o.requirements = v.requirements;
      o.vehicle = { make: v.make, model: v.model, reg: v.reg, regNorm, fuel: v.fuel, eligibility: v.eligibility, premiumDeclared: v.premiumEquivalent };
      o.pricing = v.pricing; o.amount = v.pricing.total; o.currency = v.pricing.currency;
      o.updatedAt = now;
      return o;
    };

    let order, reused = false;
    if (existing && PAYABLE.includes(existing.status)) {
      order = await updateOrder(existing.ref, o => {
        if (!PAYABLE.includes(o.status)) return null;
        const before = JSON.stringify([o.customer, o.vehicle, o.startCity, o.travellers, o.requirements, o.amount]);
        fill(o);
        if (JSON.stringify([o.customer, o.vehicle, o.startCity, o.travellers, o.requirements, o.amount]) === before) return null;
        o.history = [...(o.history || []), { status: o.status, at: now, by: 'customer', note: 'Details updated before payment' }].slice(-50);
        return o;
      });
      reused = true;
    } else {
      order = await createUniqueOrder(fill({
        ref: '', status: 'Awaiting Payment', createdAt: now, source: 'website',
        idemHash: idemKey ? idemKey.slice(0, 16) : '', razorpay: {}, payments: [],
        history: [{ status: 'Awaiting Payment', at: now, by: 'customer' }],
      }), v.tour.code || 'TRP');
    }
    await setIndex('veh', vehKey, order.ref);
    if (idemKey) await setIndex('idem', idemKey, order.ref);

    // link to the customer record bookings/{mobile}.json — merge, never overwrite existing fields
    try {
      await updateBooking(v.mobile, old => {
        if (old && (old.orderRefs || []).includes(order.ref)) return null;
        if (old) {
          const r = { ...old, orderRefs: [...(old.orderRefs || []), order.ref] };
          for (const [k, val] of Object.entries({ name: v.name, email: v.email, whatsapp: v.whatsapp || '', city: v.city, travellers: v.travellers })) if (r[k] === undefined || r[k] === '' || r[k] === null) r[k] = val;
          return r;
        }
        return { mobile: v.mobile, name: v.name, email: v.email, whatsapp: v.whatsapp || '', city: v.city, travellers: v.travellers,
          tour: `${v.tour.name} (${v.tour.dates})`, status: 'Payment pending', packageAmount: order.amount, payments: [],
          source: 'online-booking', orderRefs: [order.ref], createdAt: now, updatedAt: now, history: [{ status: 'Payment pending', at: now }] };
      });
    } catch (e) { console.error('customer link failed', order.ref, e && e.message); }

    if (!reused) await sendAlert(`New online booking: ${v.name} (${order.ref})`, [['Booking ref', order.ref], ['Tour', order.tourName], ['Name', v.name], ['Mobile', v.mobile], ['Email', v.email], ['Starting city', v.city], ['Travellers', v.travellers], ['Vehicle', [order.vehicle?.make, order.vehicle?.model, order.vehicle?.reg].filter(Boolean).join(' · ')], ['Amount', '₹' + Number(order.amount).toLocaleString('en-IN')], ['Status', order.status]]);
    return res.status(200).json({ ok: true, reused, ref: order.ref, amount: order.amount, pricing: order.pricing, status: order.status, booking: publicOrder(order) });
  } catch (err) {
    console.error('booking-create failed', err && err.message);
    return res.status(500).json({ error: 'Sorry, we could not save your booking. Please try again or chat with us on WhatsApp.' });
  }
}
