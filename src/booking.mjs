// Online booking pages: /book-your-tour, /cart, /checkout, /booking-confirmed
// Called from build.mjs: bookingPages({ P, page, pageHero, esc, img, wa, C, BUILD })
import fs from 'node:fs';
import { classifyVehicle } from '../api/_booking.js';

const D = JSON.parse(fs.readFileSync(new URL('../data/booking-tours.json', import.meta.url), 'utf8'));
const rupee = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

export function bookingPages({ P, page, pageHero, esc, img, wa, C, BUILD }) {
  const bookable = D.tours.filter(t => t.bookable);
  const upcoming = D.tours.filter(t => !t.bookable);
  const pol = D.policies || {};
  const boot = {
    wa: C.whatsappNumber || '', brand: C.brand,
    tours: bookable.map(({ id, name, dates, duration, cities, pricing, additionalCharges, maxTravellersPerVehicle, detailsUrl }) => ({ id, name, dates, duration, cities, pricing, additionalCharges: additionalCharges || [], maxTravellersPerVehicle: maxTravellersPerVehicle || 8, detailsUrl })),
    rules: D.vehicleRules,
    policies: { terms: pol.terms || '', cancellation: pol.cancellation || '', refund: pol.refund || '' },
  };
  const json = JSON.stringify(boot).replace(/</g, '\\u003c');
  const wrap = (html, noindex) => {
    html = html.replace('<link rel="stylesheet" href="/assets/mobile.css', `<link rel="stylesheet" href="/assets/booking.css?v=${BUILD}">${noindex ? '<meta name="robots" content="noindex">' : ''}<link rel="stylesheet" href="/assets/mobile.css`);
    return html.replace('</body>', `<script>try{sessionStorage.setItem('rtc_reg_seen','1')}catch(e){}window.RTC_BOOK=${json};window.RTC_BOOK.classifyVehicle=${classifyVehicle.toString()};</script><script src="/assets/booking.js?v=${BUILD}" defer></script></body>`);
  };
  const ruleBox = t => `<div class="bk-rules"><div class="ok"><b>Allowed vehicles</b>${(t.allowedVehicles || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>
<div class="no"><b>Not allowed</b>${(t.notAllowedVehicles || []).map(x => `<span>${esc(x)}</span>`).join('')}</div></div>`;
  const priceTable = t => `<table class="bk-price"><caption>Vehicle participation charge <small>(per vehicle, not per person)</small></caption>
<thead><tr><th scope="col">Starting city</th><th scope="col">Petrol</th><th scope="col">Diesel</th></tr></thead>
<tbody>${t.cities.map(c => `<tr><th scope="row">${esc(c)}</th><td>${rupee(t.pricing[c].Petrol)}</td><td>${rupee(t.pricing[c].Diesel)}</td></tr>`).join('')}</tbody></table>
${(t.additionalCharges || []).filter(a => a.amount > 0).length ? `<p class="bk-fine">Plus per vehicle: ${(t.additionalCharges || []).filter(a => a.amount > 0).map(a => `${esc(a.label)} ${rupee(a.amount)}`).join(', ')}.</p>` : ''}`;

  const tourCard = t => `<article class="bk-tour" id="tour-${esc(t.id)}">
<div class="bk-tour-img" style="background-image:url('${img(t.image || 'convoy')}')"><span class="bk-badge">Booking open</span></div>
<div class="bk-tour-body"><h2>${esc(t.name)}</h2>
<div class="bk-meta"><span><b>Dates</b>${esc(t.dates)}</span><span><b>Duration</b>${esc(t.duration)}</span></div>
<p class="bk-route">${t.route.map(esc).join(' <i>→</i> ')}</p>
<ul class="bk-hl">${t.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>
<h3>Vehicle eligibility</h3>${ruleBox(t)}
${priceTable(t)}
<div class="bk-ctas"><a class="btn btn-ghost-d" href="${esc(t.detailsUrl)}">View Details</a><a class="btn btn-sun" href="#book" data-book="${esc(t.id)}">Book Now</a></div></div></article>`;

  const upCard = t => `<article class="bk-up"><div class="bk-up-img" style="background-image:url('${img(t.image || 'convoy')}')"><span class="bk-badge soon">Booking opens soon</span></div>
<div class="bk-up-body"><h3>${esc(t.name)}</h3><p>${esc(t.dates)}</p><div class="bk-ctas">
<a class="btn btn-sun" href="${wa(`Hello ${C.brand}! I'd like to enquire about the ${t.name} (${t.dates}).`) || esc(t.detailsUrl + '#enquire')}"${C.whatsappNumber ? ' target="_blank" rel="noopener"' : ''}>Enquire</a>
<a class="btn btn-ghost-d" href="${esc(t.detailsUrl)}">View Details</a></div></div></article>`;

  const steps = cur => `<ol class="bk-steps" aria-label="Booking progress">${['Details', 'Cart', 'Checkout', 'Confirmed'].map((l, i) => `<li class="${i + 1 < cur ? 'done' : i + 1 === cur ? 'cur' : ''}"${i + 1 === cur ? ' aria-current="step"' : ''}><span class="n" aria-hidden="true">${i + 1 < cur ? '✓' : i + 1}</span><span class="l">${l}</span>${i + 1 < cur ? '<span class="sr">(completed)</span>' : ''}</li>`).join('')}</ol>`;
  const K = bookable[0];
  const f = (id, label, input, req = true, cls = '') => `<div class="field ${cls}"><label for="bf-${id}">${label}${req ? ' <span class="req">*</span>' : ''}</label>${input}<div class="msg"></div></div>`;
  const form = `<section class="sx bk-form-sec" id="book"><div class="container bk-form-wrap">
<div class="sx-h"><span class="kick">Reserve your spot</span><h2>Book the <span class="mark">convoy</span></h2><p>One booking per vehicle. The price is a vehicle participation charge and does not change with the number of travellers.</p></div>
${steps(1)}<form id="bk-form" class="bk-form" novalidate>
<div class="field"><label for="bf-tour">Tour <span class="req">*</span></label><select id="bf-tour" name="tourId" required>${bookable.map(t => `<option value="${esc(t.id)}">${esc(t.name)} · ${esc(t.dates)}</option>`).join('')}</select><div class="msg"></div></div>
<fieldset><legend>Your details</legend><div class="bk-grid">
${f('name', 'Full name', '<input id="bf-name" name="name" autocomplete="name" maxlength="80" required>', true, 'full')}
${f('mobile', 'Mobile number', '<input id="bf-mobile" name="mobile" type="tel" inputmode="tel" autocomplete="tel" placeholder="10-digit mobile" required>')}
${f('whatsapp', 'WhatsApp number', '<input id="bf-whatsapp" name="whatsapp" type="tel" inputmode="tel" placeholder="If different">', false)}
${f('email', 'Email address', '<input id="bf-email" name="email" type="email" autocomplete="email" maxlength="120" required>', true, 'full')}
${f('city', 'Starting city', `<select id="bf-city" name="city" required><option value="">Select city</option>${K.cities.map(c => `<option>${esc(c)}</option>`).join('')}</select>`)}
${f('travellers', 'Travellers in this vehicle', `<input id="bf-travellers" name="travellers" type="number" inputmode="numeric" min="1" max="${K.maxTravellersPerVehicle || 8}" value="1" required>`)}
</div></fieldset>
<fieldset><legend>Your vehicle</legend>
<div class="bk-elig"><b>Before you book:</b> only SUVs can join this convoy. ${ruleBox(K)}</div>
<div class="bk-grid">
${f('make', 'Manufacturer', '<input id="bf-make" name="make" maxlength="40" placeholder="e.g. Mahindra" required list="bf-makes"><datalist id="bf-makes"><option>Mahindra</option><option>Kia</option><option>Hyundai</option><option>Tata</option><option>Toyota</option><option>Maruti Suzuki</option><option>MG</option><option>Skoda</option><option>Volkswagen</option><option>Jeep</option><option>Honda</option><option>Renault</option><option>Nissan</option><option>Ford</option></datalist>')}
${f('model', 'Model', '<input id="bf-model" name="model" maxlength="50" placeholder="e.g. Thar" required>')}
${f('reg', 'Registration number', '<input id="bf-reg" name="reg" maxlength="20" placeholder="e.g. TS 09 AB 1234" autocapitalize="characters" required>')}
<div class="field"><span class="lbl">Fuel type <span class="req">*</span></span><div class="bk-seg" role="radiogroup" aria-label="Fuel type"><label><input type="radio" name="fuel" value="Petrol" required> Petrol</label><label><input type="radio" name="fuel" value="Diesel"> Diesel</label></div><div class="msg" id="bf-fuel-msg"></div></div>
</div>
<div class="bk-vstat" id="bk-vstat" role="status" aria-live="polite" hidden></div>
<label class="bk-chk" id="bk-premium" hidden><input type="checkbox" name="premiumEquivalent" value="true"> My vehicle is a premium SUV equivalent (subject to organiser verification)</label>
</fieldset>
${f('requirements', 'Special requirements', '<textarea id="bf-requirements" name="requirements" maxlength="600" placeholder="Dietary needs, room sharing, anything we should know"></textarea>', false)}
<div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
<div class="bk-preview" id="bk-preview" aria-live="polite"><div><small>Vehicle participation charge</small><b id="pv-base">Choose city &amp; fuel</b></div><div id="pv-add" hidden></div><div class="tot"><small>Total payable</small><b id="pv-total">—</b></div><p>Per vehicle · not multiplied by travellers</p></div>
<div class="bk-actions"><button class="btn btn-sun" type="submit" id="bk-submit">Add to cart</button><a class="btn btn-ghost-d" href="/cart">View cart</a></div>
<div class="form-status" role="status" aria-live="polite"></div>
</form></div></section>`;

  P['/book-your-tour'] = wrap(page({ title: `Book Your Tour Online | ${C.brand}`, pathName: '/book-your-tour',
    desc: `Book the ${K.name} (${K.dates}) online. Vehicle participation charges from ${rupee(Math.min(...K.cities.flatMap(c => Object.values(K.pricing[c]))))} per vehicle.` }, '/book-your-tour', `
${pageHero('Book your <span class="hl">tour</span>', 'Pick a tour, add your vehicle and pay securely online.', 'convoy', 'Book Your Tour')}
<section class="sx bk-list"><div class="container">
<div class="sx-h"><span class="kick">Open for booking</span><h2>Choose your <span class="mark">road trip</span></h2></div>
${bookable.map(tourCard).join('')}
<div class="sx-h" style="margin-top:clamp(40px,6vw,70px)"><span class="kick">Coming up</span><h2>Upcoming — <span class="mark">booking opens soon</span></h2></div>
<div class="bk-ups">${upcoming.map(upCard).join('')}</div>
</div></section>
${form}`));

  const shell = (h, kick, id, inner = '', step = 0) => `<section class="sx bk-page"><div class="container">${step ? steps(step) : ''}<div class="sx-h"><span class="kick">${kick}</span><h1 class="bk-h1">${h}</h1></div><div id="${id}" class="bk-app">${inner || '<p class="bk-loading">Loading…</p>'}</div></div></section>`;
  P['/cart'] = wrap(page({ title: `Your Cart | ${C.brand}`, pathName: '/cart', desc: 'Your tour booking cart.' }, '/book-your-tour',
    shell('Your <span class="mark">cart</span>', 'Almost there', 'bk-cart', '', 2), true), true);
  const polHtml = ['terms', 'cancellation', 'refund'].filter(k => pol[k]).map(k => `<h3>${{ terms: 'Booking terms', cancellation: 'Cancellation policy', refund: 'Refund policy' }[k]}</h3><p>${esc(pol[k]).replace(/\n/g, '<br>')}</p>`).join('');
  P['/checkout'] = wrap(page({ title: `Checkout | ${C.brand}`, pathName: '/checkout', desc: 'Review and pay for your tour booking.' }, '/book-your-tour',
    shell('Secure <span class="mark">checkout</span>', 'Review &amp; pay', 'bk-checkout', '', 3) + (polHtml ? `<template id="bk-policies">${polHtml}</template>` : ''), true), true);
  P['/booking-confirmed'] = wrap(page({ title: `Booking Status | ${C.brand}`, pathName: '/booking-confirmed', desc: 'Your tour booking status.' }, '/book-your-tour',
    shell('Your <span class="mark">booking</span>', 'Thank you', 'bk-confirmed', '', 4), true), true);
}
