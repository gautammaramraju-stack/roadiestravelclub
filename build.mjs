// Static site generator for roadiestravelclub.com
// Reads config.json (all business details), writes the finished site to ./public.
// Run: node build.mjs   (Vercel runs this automatically on every push)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { addTourPages, TOUR_OPTIONS } from './src/tours.mjs';
import { bookingPages } from './src/booking.mjs';

const C = JSON.parse(fs.readFileSync('config.json', 'utf8'));
const G = JSON.parse(fs.readFileSync('trip-guide.json', 'utf8'));
const OUT = 'public';
const URL0 = C.siteUrl.replace(/\/$/, '');
const T = C.tour;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wa = (msg = C.whatsappMessage) => C.whatsappNumber ? `https://wa.me/${C.whatsappNumber}?text=${encodeURIComponent(msg)}` : '';
const tel = n => n ? `tel:${n}` : '';
const img = n => `/media/img/${n}.webp`;
const cities = T.departureCities;

// ---------- icons ----------
const I = {
  wa: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3C9 3 3.3 8.7 3.3 15.7c0 2.5.7 4.9 2 7L3 29l6.5-2.1c2 1.1 4.2 1.7 6.5 1.7 7 0 12.7-5.7 12.7-12.7S23 3 16 3zm0 23.2c-2.1 0-4.1-.6-5.9-1.7l-.4-.2-3.9 1.2 1.3-3.7-.3-.4c-1.2-1.8-1.8-3.9-1.8-6 0-5.8 4.7-10.6 10.6-10.6s10.6 4.7 10.6 10.6S21.8 26.2 16 26.2zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.3-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.2-1.2 2.9s1.2 3.3 1.4 3.6c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4zM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM21.9 7.1c-.1-1.6-.4-3-1.6-4.2S17.6 1.3 16 1.2C14.4 1.1 9.6 1.1 8 1.2c-1.6.1-3 .4-4.2 1.6S2.2 5.5 2.1 7.1C2 8.7 2 13.3 2.1 14.9c.1 1.6.4 3 1.6 4.2s2.6 1.5 4.2 1.6c1.6.1 6.4.1 8 0 1.6-.1 3-.4 4.2-1.6s1.5-2.6 1.6-4.2c.1-1.6.1-6.2 0-7.8z"/></svg>',
  fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8V6c0-.9.6-1.1 1-1.1h2.6V1H14c-4 0-4.9 3-4.9 4.9V8H6.8v4h2.3v11h4.9V12h3.3l.4-4z"/></svg>',
  yt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z"/></svg>',
  road: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 21 9 3M20 21 15 3M12 4v3M12 11v3M12 18v2"/></svg>',
  group: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.2A5 5 0 0 1 21.5 19"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
  compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
};

// ---------- data ----------
const NAV = [
  ['/', 'Home'], ['/upcoming-tours', 'Upcoming Tours'], ['/kerala-christmas-new-year-special', 'Kerala Special'], ['/destinations', 'Destinations'],
  ['/travel-experiences', 'Experiences'], ['/gallery', 'Gallery'],
  ['/about-us', 'About'], ['/contact-us', 'Contact'],
];
const VIDEOS = [
  { id: 'car-convoy-getting-ready', cat: 'Car Convoy', title: 'Getting Ready for the Car Convoy: Starts 25 Dec', tags: ['Car Convoy', 'Group Travel'] },
  { id: 'alleppey-best-places', cat: 'Alleppey', title: 'Best Places in Alleppey', tags: ['Alleppey Houseboats', 'Kerala Road Trip', 'Kerala Food Special'] },
  { id: 'kerala-road-trip', cat: 'Kerala Road Trip', title: 'Kerala Christmas & New Year Road Trip', tags: ['Kerala Road Trip', 'Car Convoy', 'Alleppey Houseboats'] },
  { id: 'strangers-trip-announcement', cat: 'Group Travel', title: 'The Strangers Trip: Join the Journey', tags: ['Group Travel'] },
  { id: 'kerala-food-special', cat: 'Kerala Food Special', title: 'Kerala Food Special', tags: ['Kerala Food Special'] },
  { id: 'car-convoy', cat: 'Car Convoy', title: 'The Kerala Car Convoy', tags: ['Car Convoy', 'Kerala Road Trip'] },
  { id: 'ananthagiri-ride', cat: 'Bike Ride', title: 'Hyderabad to Ananthagiri Hills Bike Ride', tags: ['Bike Ride'] },
];
const DEST = [
  { id: 'munnar', name: 'Munnar', img: 'k4-sunset', short: 'Misty tea hills, winding ghat roads and viewpoints above the clouds.',
    long: 'High in the Western Ghats, Munnar is rolling tea estates, cool mountain air and some of the most beautiful driving roads in South India. Expect sweeping viewpoints, waterfalls and mornings wrapped in mist.',
    spots: ['Tea plantations', 'Kallippara', 'Uchilakuth viewpoint', 'Aanachadikuthu waterfall', 'Kuthumkal waterfall', 'Where Roads Touch the Clouds'], inTour: true },
  { id: 'alleppey', name: 'Alleppey (Alappuzha)', img: 'k4-houseboat', short: 'Houseboats, palm-lined canals and slow evenings on the backwaters.',
    long: 'Alleppey is Kerala\'s backwater country: traditional kettuvallam houseboats, coconut-lined canals, village life along the water and wide aerial views of lagoons and paddy fields.',
    spots: ['Houseboats', 'Backwater cruises', 'Coconut-lined canals', 'Local Kerala food'] },
  { id: 'kochi', name: 'Kochi', img: 'kochi', short: 'Harbour life, fresh catch and the old-world charm of Fort Kochi.',
    long: 'Kochi blends a busy fishing harbour with heritage streets. Fort Kochi\'s waterfront, fishing boats and fresh seafood make it a favourite stop for food lovers.',
    spots: ['Fort Kochi harbour', 'Fresh seafood', 'Heritage streets'] },
  { id: 'wayanad', name: 'Wayanad', img: 'wayanad', short: 'Green hills, hairpin ghat roads and forest country.',
    long: 'Wayanad is lush, hilly and wild, with serpentine ghat roads, misty forest views and plenty of open road for those who love the drive as much as the destination.',
    spots: ['Ghat roads', 'Forest views', 'Hill country'] },
  { id: 'varkala', name: 'Varkala', img: 'k4-varkala', short: 'Red cliffs above a blue Arabian Sea.',
    long: 'Varkala\'s dramatic red laterite cliffs drop straight to the beach, with sunsets over the Arabian Sea that are worth the trip on their own.',
    spots: ['Cliff-top views', 'Beach sunsets'] },
  { id: 'mysuru', name: 'Mysuru', img: 'mysuru-palace', short: 'Night 1 of the trip: palace city, introductions and a welcome party.',
    long: 'Day 1 of the Kerala Strangers Trip ends in Mysore: check in by evening, then introductions, party, dance and music as the group gets to know each other.',
    spots: ['Night 1 stay', 'Introductions & party', 'Dance & music'], inTour: true },
];
const DISHES = [
  ['Karimeen Pollichathu', 'Pearl-spot fish, spiced and roasted in banana leaf, a backwater classic.'],
  ['Kerala fish curry', 'Tangy, fiery and slow-cooked, often in a traditional clay pot.'],
  ['Fresh seafood', 'Straight off the boats on Kerala\'s coast and harbours.'],
  ['Grilled prawns & barbecue', 'Charcoal smoke, spice rubs and sizzling seafood.'],
  ['Kerala Sadya', 'A feast of many dishes served on a banana leaf.'],
  ['Malabar biryani', 'Fragrant short-grain rice from northern Kerala.'],
  ['Appam & stew', 'Lacy rice hoppers with a mild coconut stew.'],
  ['Puttu & kadala curry', 'Steamed rice cylinders with black chickpea curry.'],
  ['Traditional desserts', 'Payasam and other sweet Kerala treats.'],
];
const WHY = [
  ['group', 'Memorable Group Journeys', 'Travel with like-minded people and come home with stories you\'ll keep telling.'],
  ['road', 'Beautiful Road Trip Experiences', 'The drive is part of the holiday: scenic highways, ghat roads and convoy days.'],
  ['check', 'Carefully Planned Travel', 'A clear route, planned stops and a team that keeps the journey moving.'],
  ['map', 'Explore New Destinations', 'From misty hill country to the backwaters, discover a different side of South India.'],
  ['compass', 'Meet Fellow Travellers', 'Start as strangers, end as friends. That\'s the idea behind the Strangers Trip.'],
  ['spark', 'Beyond Ordinary Holidays', 'Road trips, nightlife, food and views, all in one journey.'],
];

// ---------- layout ----------
function head({ title, desc, pathName, image = '/media/img/og-image.jpg', schema = [] }) {
  const canonical = URL0 + (pathName === '/' ? '/' : pathName);
  const ga = C.googleAnalyticsId ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(C.googleAnalyticsId)}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(C.googleAnalyticsId)}');</script>` : '';
  const gsv = C.googleSiteVerification ? `<meta name="google-site-verification" content="${esc(C.googleSiteVerification)}">` : '';
  const org = { '@context': 'https://schema.org', '@type': 'TravelAgency', name: C.brand, url: URL0 + '/', logo: URL0 + '/media/img/logo.png', image: URL0 + '/media/img/og-image.jpg',
    telephone: [C.phoneDisplay, C.phoneDisplay2, C.phoneDisplay3].filter(Boolean), ...(C.email ? { email: C.email } : {}),
    sameAs: Object.values(C.social).filter(Boolean), areaServed: ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Kerala'] };
  return `<!doctype html><html lang="en-IN" class="no-js"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}"><meta name="theme-color" content="#101D2D">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(C.brand)}"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${URL0 + image}">
<meta property="og:locale" content="en_IN"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${URL0 + image}">${gsv}
<link rel="icon" type="image/png" href="/media/img/favicon.png"><link rel="apple-touch-icon" href="/media/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Kaushan+Script&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css?v=${BUILD}"><link rel="stylesheet" href="/assets/tours.css?v=${BUILD}"><link rel="stylesheet" href="/assets/mobile.css?v=${BUILD}" media="(max-width: 820px)"><link rel="stylesheet" href="/assets/ux.css?v=${BUILD}">
<script>document.documentElement.classList.remove('no-js')</script>
<script type="application/ld+json">${JSON.stringify([org, ...schema])}</script>${ga}
</head><body>`;
}
function header(active, solid = false) {
  return `<a class="skip" href="#main">Skip to content</a>
<header class="site-header${solid ? ' always' : ''}" id="top"><div class="container nav">
<a class="brand" href="/" aria-label="${esc(C.brand)} home"><img src="/media/img/logo-128.webp" alt="${esc(C.brand)} logo" width="52" height="52"><span><b>Roadies</b><small>Travel Club</small></span></a>
<button class="burger" aria-label="Open menu" aria-expanded="false" aria-controls="menu"><span></span><span></span><span></span></button>
<ul class="menu" id="menu">${NAV.map(([h, l]) => `<li><a href="${h}"${h === active ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}
<li><a href="/login" class="login-link"${active === '/login' || active === '/my-trip' ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>My Trip</a></li>
<li><a class="btn btn-primary" href="/book-your-tour"${active === '/book-your-tour' ? ' aria-current="page"' : ''}>Book Now</a></li></ul>
</div></header>`;
}
function phones(cls = '') {
  const out = [];
  if (C.phoneNumber) out.push(`<a href="${tel(C.phoneNumber)}" class="${cls}">${I.phone}<span>${esc(C.phoneDisplay)}</span></a>`);
  if (C.phoneNumber2) out.push(`<a href="${tel(C.phoneNumber2)}" class="${cls}">${I.phone}<span>${esc(C.phoneDisplay2)}</span></a>`);
  if (C.phoneNumber3) out.push(`<a href="${tel(C.phoneNumber3)}" class="${cls}">${I.phone}<span>${esc(C.phoneDisplay3)}</span></a>`);
  return out.join('');
}
function footer() {
  const soc = [['instagram', I.ig, 'Instagram'], ['facebook', I.fb, 'Facebook'], ['youtube', I.yt, 'YouTube']].filter(([k]) => C.social[k]);
  return `<footer class="site-footer"><div class="container"><div class="fgrid">
<div><a class="brand" href="/"><img src="/media/img/logo-128.webp" alt="" width="52" height="52" loading="lazy"><span><b>Roadies</b><small>Travel Club</small></span></a>
<p style="margin-top:1rem;max-width:34ch">Group road trips and memorable journeys. This season: the ${esc(T.name)}, ${esc(T.datesDisplay)}.</p>
${soc.length ? `<div class="social">${soc.map(([k, ic, n]) => `<a href="${esc(C.social[k])}" target="_blank" rel="noopener" aria-label="${n}">${ic}</a>`).join('')}</div>` : ''}</div>
<div><h4>Explore</h4><ul>${[...NAV.slice(1, 6), ['/food-and-experiences', 'Food'], ['/book-your-tour', 'Book Your Tour']].map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ul></div>
<div><h4>Company</h4><ul><li><a href="/about-us">About Us</a></li><li><a href="/contact-us">Contact Us</a></li><li><a href="/privacy-policy">Privacy Policy</a></li><li><a href="/terms-and-conditions">Terms &amp; Conditions</a></li></ul></div>
<div><h4>Talk to us</h4><ul class="contact-lines">${C.whatsappNumber ? `<li><a href="${wa()}" target="_blank" rel="noopener">${I.wa.replace('<svg', '<svg fill="#25D366"')}<span>WhatsApp ${esc(C.whatsappDisplay)}</span></a></li>` : ''}
${phones() ? phones().split('</a>').filter(Boolean).map(a => `<li>${a}</a></li>`).join('') : ''}
${C.email ? `<li><a href="mailto:${esc(C.email)}">${I.mail}<span>${esc(C.email)}</span></a></li>` : ''}</ul></div>
</div><div class="legal"><span>© ${new Date().getFullYear()} ${esc(C.brand)}. All rights reserved.</span><span><a href="/privacy-policy">Privacy</a> · <a href="/terms-and-conditions">Terms</a></span></div></div></footer>
${C.whatsappNumber ? `<a class="wa-float" href="${wa()}" target="_blank" rel="noopener" aria-label="Chat with ${esc(C.brand)} on WhatsApp">${I.wa}<span class="tip">Chat on WhatsApp</span></a>` : ''}
<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Video player"><div class="lb-title" id="lb-title"></div><button class="x" type="button" aria-label="Close video">×</button><video id="lb-video" controls playsinline preload="none"></video></div>
<div class="reg-pop" id="reg-pop" role="dialog" aria-modal="true" aria-labelledby="reg-h" hidden><div class="reg-box">
<button class="reg-x" type="button" aria-label="Close">×</button>
<div class="reg-art" style="background-image:url('${img('k4-palms')}')"><span class="eyebrow">Group road trip</span><b>${esc(T.name)}</b><span class="reg-d">${esc(T.datesDisplay)}</span><span class="reg-c">From ${cities.map(esc).join(' · ')}</span></div>
<form class="enquiry-form reg-form" novalidate><span class="eyebrow dark">Registrations open</span><h2 id="reg-h">Register for the <span class="hl-d">Kerala trip</span></h2>
<p class="reg-sub">Leave your details and our trip team will call you with the full plan and price.</p>
<div class="field"><label for="rp-name">Full name <span class="req">*</span></label><input id="rp-name" name="name" autocomplete="name" required maxlength="80"><div class="msg"></div></div>
<div class="field"><label for="rp-mobile">Mobile number <span class="req">*</span></label><input id="rp-mobile" name="mobile" type="tel" inputmode="tel" autocomplete="tel" required placeholder="10-digit mobile"><div class="msg"></div></div>
<div class="reg-row"><div class="field"><label for="rp-city">From <span class="req">*</span></label><select id="rp-city" name="city" required><option value="">Select city</option><option>Hyderabad</option><option>Vijayawada</option><option>Visakhapatnam</option><option>Bangalore</option><option>Other</option></select><div class="msg"></div></div>
<div class="field"><label for="rp-trav">Travellers <span class="req">*</span></label><input id="rp-trav" name="travellers" type="number" inputmode="numeric" min="1" max="50" required value="1"><div class="msg"></div></div></div>
<div class="field" hidden><select name="tour"><option selected>${esc(`${T.name} (${T.datesDisplay})`)}</option></select><div class="msg"></div></div>
<input type="hidden" name="message" value="Registered via website popup">
<div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="t" value="">
<button class="btn btn-primary reg-go" type="submit">Register now</button>
<div class="form-status" role="status" aria-live="polite"></div>
<button class="reg-later" type="button">Maybe later</button></form></div></div>
<script>window.RTC=${JSON.stringify({ wa: C.whatsappNumber, tour: T.name, dates: T.datesDisplay })}</script>
<script src="/assets/site.js?v=${BUILD}" defer></script><script src="/assets/ux.js?v=${BUILD}" defer></script></body></html>`;
}
const page = (meta, active, body, solid = false) => head(meta) + header(active, solid) + `<main id="main">${body}</main>` + footer();
const pageHero = (h1, p, image, crumb) => `<section class="page-hero" style="background-image:url('${img(image)}')"><div class="container">
<div class="crumbs"><a href="/">Home</a> / ${esc(crumb)}</div><h1>${h1}</h1>${p ? `<p>${p}</p>` : ''}</div></section>`;

// ---------- shared blocks ----------
// tour: preselected option label ('' = none); copy: optional { h, p, chips } for non-Kerala pages
function enquiryBlock(id = 'enquire', tour = TOUR_OPTIONS[0].label, copy = {}) {
  const ec = { h: 'Your Kerala adventure <span class="hl">starts here!</span>', p: `Interested in joining our ${esc(T.name)}? Send us your details and our team will get in touch.`, chips: [T.datesDisplay, ...cities.map(c => `From ${c}`)], ...copy };
  return `<section class="sec dark" id="${id}"><div class="container enquiry">
<div class="on-dark reveal"><span class="eyebrow">Enquire now</span><h2 style="margin:.5rem 0 1rem">${ec.h}</h2>
<p class="lead">${ec.p}</p>
<div class="chips" style="margin-top:1.4rem">${ec.chips.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div>
<div class="contact-lines">${C.whatsappNumber ? `<a href="${wa()}" target="_blank" rel="noopener" class="btn btn-wa" style="justify-content:flex-start;width:max-content">${I.wa.replace('<svg', '<svg fill="#073b1d" width="22" height="22"')} Chat on WhatsApp</a>` : ''}${phones()}</div></div>
<div class="form-card reveal"><form class="enquiry-form" novalidate>
<div class="form-grid">
<div class="field full"><label for="${id}-name">Full Name <span class="req">*</span></label><input id="${id}-name" name="name" autocomplete="name" required maxlength="80"><div class="msg"></div></div>
<div class="field"><label for="${id}-mobile">Mobile Number <span class="req">*</span></label><input id="${id}-mobile" name="mobile" type="tel" inputmode="tel" autocomplete="tel" required placeholder="10-digit mobile"><div class="msg"></div></div>
<div class="field"><label for="${id}-wa">WhatsApp Number</label><input id="${id}-wa" name="whatsapp" type="tel" inputmode="tel" placeholder="If different"><div class="msg"></div></div>
<div class="field full"><label for="${id}-email">Email Address</label><input id="${id}-email" name="email" type="email" autocomplete="email"><div class="msg"></div></div>
<div class="field"><label for="${id}-city">Departure City <span class="req">*</span></label><select id="${id}-city" name="city" required><option value="">Select city</option><option>Hyderabad</option><option>Vijayawada</option><option>Visakhapatnam</option><option>Bangalore</option><option>Other</option></select><div class="msg"></div></div>
<div class="field"><label for="${id}-travellers">Number of Travellers <span class="req">*</span></label><input id="${id}-travellers" name="travellers" type="number" inputmode="numeric" min="1" max="50" required value="1"><div class="msg"></div></div>
<div class="field full"><label for="${id}-tour">Preferred Tour <span class="req">*</span></label><select id="${id}-tour" name="tour" required><option value="">Select a tour</option>${TOUR_OPTIONS.map(o => `<option value="${esc(o.label)}" data-slug="${o.id}"${o.label === tour ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select><div class="msg"></div></div>
<div class="field full"><label for="${id}-message">Additional Message</label><textarea id="${id}-message" name="message" maxlength="1000"></textarea><div class="msg"></div></div>
</div>
<div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="t" value="">
<div class="form-actions"><button class="btn btn-primary" type="submit">Send Enquiry</button>${C.whatsappNumber ? `<button class="btn btn-wa wa-send" type="button">Send via WhatsApp</button>` : ''}</div>
<div class="form-status" role="status" aria-live="polite"></div>
<p style="font-size:.8rem;color:#6b7280;margin-top:.8rem">By sending this enquiry you agree to be contacted about this tour. See our <a href="/privacy-policy" style="text-decoration:underline">Privacy Policy</a>.</p>
</form></div></div></section>`;
}
function videoCards(list = VIDEOS) {
  return `<div class="vgrid">${list.map(v => `<button class="vcard reveal" type="button" data-video="/media/video/${v.id}.mp4" data-title="${esc(v.title)}" data-tags="${esc(v.tags.join('|'))}" aria-label="Play video: ${esc(v.title)}">
<img src="${img('thumb-' + v.id)}" alt="${esc(v.title)} video thumbnail" loading="lazy" width="540" height="960"><span class="play">${I.play}</span>
<span class="meta"><small>${esc(v.cat)}</small><b>${esc(v.title)}</b></span></button>`).join('')}</div>`;
}
function ctaBand(h, p, image = 'convoy') {
  return `<section class="cta-band" style="background-image:url('${img(image)}')"><div class="container reveal"><span class="eyebrow">${esc(T.datesDisplay)}</span>
<h2>${h}</h2><p style="max-width:56ch;margin:0 auto;color:rgba(255,255,255,.85)">${p}</p>
<div class="hero-ctas"><a class="btn btn-primary" href="/#enquire">Enquire Now</a>${C.whatsappNumber ? `<a class="btn btn-wa" href="${wa()}" target="_blank" rel="noopener">Chat on WhatsApp</a>` : ''}</div></div></section>`;
}
function timeline(detail = false) {
  return `<div class="timeline">${G.itinerary.map((d, i) => `<div class="stop reveal"><div class="dot">${i + 1}</div><div class="stop-card"><div class="txt"><h3>${esc(d.date ? d.date + ' · ' : '')}${esc(d.title)}</h3><p>${esc(d.route || '')}${d.stay && d.stay !== '—' ? ` · Stay: ${esc(d.stay)}` : ''}</p>
<ul>${d.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><img src="${img(d.img || 'munnar')}" alt="${esc(d.title)}" loading="lazy"></div></div>`).join('')}</div>
<p class="note">Route: ${esc(T.route.join(' → '))}. ${esc(G.itineraryNote || '')}</p>`;
}
const tourSchema = { '@context': 'https://schema.org', '@type': 'TouristTrip', name: T.name, description: `8-day group car convoy from ${cities.join(', ')} through ${T.route.join(', ')}.`,
  provider: { '@type': 'TravelAgency', name: C.brand, url: URL0 + '/' }, touristType: 'Group travellers',
  itinerary: { '@type': 'ItemList', itemListElement: T.route.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r })) },
  subjectOf: { '@type': 'Event', name: T.name, startDate: T.startDate, endDate: T.endDate, eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: 'Kerala, India', address: { '@type': 'PostalAddress', addressRegion: 'Kerala', addressCountry: 'IN' } }, organizer: { '@type': 'Organization', name: C.brand, url: URL0 + '/' } } };

// ---------- pages ----------
const BUILD = Date.now().toString(36);
const P = {};

const ICX = {
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16v-4l2-1 2.5-4h9l3 4 1.5 1v4z"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/></svg>',
  boat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14h18l-2 4H5zM6 14V9h12v5M9 9V6h6v3M2 21c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1"/></svg>',
  hill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 20l7-11 4 6 3-4 6 9z"/><circle cx="17" cy="5" r="2"/></svg>',
  wave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M2 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M12 3v5"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  party: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l5-14 9 9z"/><path d="M14 4l1 2M19 5l-2 1M20 10l-2-.5M11 3l.5 2"/></svg>',
};
const DAYCOL = ['#FF7A45', '#00A6A6', '#2BB673', '#7B61FF', '#0A84C6', '#FF4F8B', '#F5A300', '#3F8CFF'];
const EXPS = [
  ['houseboat-palms', 'Houseboat night on the backwaters', 'Alleppey', ICX.boat, 'big'],
  ['convoy', 'Car convoy across 3 states', 'On the road', ICX.car, ''],
  ['green-hills', 'Tea hills & ghat roads', 'Munnar', ICX.hill, ''],
  ['varkala', 'Cliff-top beach party', 'Varkala', ICX.wave, ''],
  ['waterfall', 'Inner-child healing & ice bath', 'Munnar', ICX.heart, ''],
  ['backwaters', 'New Year\'s Eve celebration', 'Varkala', ICX.party, 'wide'],
];
const rupee = n => '₹' + Number(n).toLocaleString('en-IN');
const MOODS = ['munnar-road', 'houseboat-palms', 'varkala', 'convoy', 'green-hills', 'alleppey', 'tea-car', 'wayanad', 'canal', 'mysuru-palace', 'waterfall', 'backwaters'];

P['/'] = page({ title: `${C.brand} | Kerala Strangers Trip – Car Convoy, 25 Dec 2026 – 1 Jan 2027`, pathName: '/', schema: [tourSchema],
  desc: `Join the ${T.tripName}: an 8-day group car convoy from Hyderabad, Vijayawada, Vizag and Bangalore through Mysore, Wayanad, Munnar, Alleppey and Varkala, ${T.datesDisplay}.` }, '/', `
<section class="hx">
<picture class="hx-poster" aria-hidden="true"><source media="(max-width: 768px), (orientation: portrait)" srcset="${img('hero-poster-mobile')}"><img src="${img('hero-poster-desktop')}" alt="" fetchpriority="high" decoding="async"></picture>
<video class="hero-video" autoplay muted loop playsinline preload="metadata" poster="${img('hero-poster-desktop')}" aria-hidden="true"
 data-desktop="/media/video/hero-desktop.mp4" data-desktop4k="${esc(C.hero4k || '')}" data-mobile="/media/video/hero-mobile.mp4" data-poster-mobile="${img('hero-poster-mobile')}"></video>
<audio id="hero-audio" src="/media/audio/hero-music.m4a" loop preload="none"></audio>
<button class="sound-btn" id="sound-btn" type="button" aria-pressed="false" aria-label="Play music"><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><svg class="ic-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M17 9l4 6M21 9l-4 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="lbl">Tap for sound</span></button>
<div class="hx-in">
<span class="hx-pill"><i></i><span class="d-only">Registrations open · ${esc(T.datesDisplay)}</span><span class="m-only hx-pill-t"><b>Registrations open</b><small>${esc(T.datesDisplay)}</small></span></span>
<h1><span class="script">The Kerala</span><span class="big">Strangers Trip</span><span class="sub2"><span class="d-only">Car Convoy · 8 Days · 6 Destinations</span><span class="m-only">Car Convoy | 8 Days | 6 Destinations</span></span></h1>
<p class="hx-p d-only">Hit the road from ${esc(cities.slice(0, -1).join(', '))} or ${esc(cities.slice(-1)[0])}. Drive through Mysore, Wayanad and Munnar, sleep on an Alleppey houseboat, and ring in the New Year on Varkala's cliffs.</p>
<p class="hx-p hx-p-m m-only">Eight days by convoy through Mysore, Wayanad, Munnar and Alleppey, ending with New Year on the Varkala cliffs.</p>
<div class="hx-ctas"><a class="btn btn-sun" href="#enquire">Book your seat</a><button class="btn btn-glass" type="button" data-video="/media/video/kerala-road-trip.mp4" data-title="Kerala Christmas & New Year Road Trip" data-tags="Kerala Road Trip">${I.play.replace('<svg', '<svg width="18" height="18" fill="currentColor"')}Watch the trip</button></div>
</div>
<div class="hx-stats"><div><b>8</b><span>Days of road trip</span></div><div><b>6</b><span>Kerala & Karnataka stops</span></div><div><b>4</b><span>Starting cities</span></div><div><b>1</b><span>Epic New Year's Eve</span></div></div>
</section>

<div class="mq" aria-hidden="true"><div class="mq-t">${Array(3).fill(T.route.map(r => `<span>${esc(r)}</span><i>✦</i>`).join('')).join('')}</div></div>

<section class="sx sx-route" id="journey"><div class="container">
<div class="sx-h reveal"><span class="kick">Day by day</span><h2>Your road to <span class="mark">Kerala</span></h2><p>Eight days, one convoy and a different view every morning. Swipe through the journey.</p></div>
</div>
<div class="days-wrap"><div class="days" id="days">${G.itinerary.map((d, i) => `<article class="daycard" style="--c:${DAYCOL[i % DAYCOL.length]}"><div class="dimg" style="background-image:url('${img(d.img || 'munnar')}')"><span class="dno">${esc(d.day)}</span><span class="ddate">${esc(d.date || '')}</span></div>
<div class="dtx"><h3>${esc(d.title)}</h3><ul>${d.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${d.stay && d.stay !== '—' ? `<span class="dstay">Stay: ${esc(d.stay)}</span>` : ''}</div></article>`).join('')}</div>
<div class="days-nav"><button type="button" class="dn-prev" aria-label="Previous day">‹</button><button type="button" class="dn-next" aria-label="Next day">›</button></div></div>
</section>

<section class="sx sx-reels"><div class="container">
<div class="sx-h center reveal"><span class="kick light">Watch the vibe</span><h2>See it before you <span class="mark2">live it</span></h2><p>Tap any reel to watch with sound.</p></div>
<div class="phones">${VIDEOS.map((v, i) => `<button class="phone reveal" type="button" data-video="/media/video/${v.id}.mp4" data-title="${esc(v.title)}" data-tags="${esc(v.tags.join('|'))}" aria-label="Play video: ${esc(v.title)}" style="--r:${[-4, 2, -2, 4][i % 4]}deg">
<span class="scr"><video class="pv" muted loop playsinline preload="none" poster="${img('thumb-' + v.id)}" data-src="/media/video/preview-${v.id}.mp4"></video><span class="pplay">${I.play}</span><span class="pcap"><small>${esc(v.cat)}</small>${esc(v.title)}</span></span></button>`).join('')}</div>
</div></section>

<section class="sx sx-exp"><div class="container">
<div class="sx-h reveal"><span class="kick">What you'll live</span><h2>Not a tour. <span class="mark">A story.</span></h2></div>
<div class="bento">${EXPS.map(([im, t, place, ic, cls]) => `<div class="bx ${cls} reveal" style="background-image:url('${img(im)}')"><span class="bic">${ic}</span><div class="btx"><small>${esc(place)}</small><b>${esc(t)}</b></div></div>`).join('')}</div>
</div></section>

<section class="sx sx-car" id="charges"><div class="container">
<div class="sx-h reveal"><span class="kick">Bring your car</span><h2>Join the <span class="mark">convoy</span></h2><p>Drive your own SUV in the Roadies convoy. Participation charges per vehicle, by starting city and fuel type.</p></div>
<div class="fares">${(T.charges || []).map(([c, pe, di], i) => `<div class="fare reveal" style="--g:${['linear-gradient(135deg,#FF9A3C,#FF5F6D)', 'linear-gradient(135deg,#00C6A7,#1E88E5)', 'linear-gradient(135deg,#FFC93C,#FF8A00)', 'linear-gradient(135deg,#7B61FF,#B66DFF)'][i % 4]}"><div class="fh">${esc(c)}</div>
<div class="fb"><div><small>Petrol</small><b>${rupee(pe)}</b></div><div><small>Diesel</small><b>${rupee(di)}</b></div></div></div>`).join('')}</div>
<div class="rules reveal"><div class="ok"><b>${ICX.car} Allowed</b>${(T.allowed || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>
<div class="no"><b>Not allowed</b>${(T.notAllowed || []).map(x => `<span>${esc(x)}</span>`).join('')}</div></div>
<p class="fine2">No car? No problem. Ask us about joining as a traveller in the convoy.</p>
</div></section>

<section class="sx sx-why"><div class="container">
<div class="sx-h center reveal"><span class="kick">Why Roadies</span><h2>Strangers on day one. <span class="mark">Friends for life.</span></h2></div>
<div class="whys">${WHY.map(([ic, h, p], i) => `<div class="wcard reveal" style="--w:${['#FFF1E6', '#E6FAF7', '#EEF0FF', '#FFF7D6', '#FFE9F1', '#E8F4FF'][i % 6]};--wi:${['#FF7A45', '#00A6A6', '#5B5BF0', '#E3A100', '#E8457B', '#1E88E5'][i % 6]}"><span class="wi">${I[ic]}</span><h3>${esc(h)}</h3><p>${esc(p)}</p></div>`).join('')}</div>
</div></section>

<section class="gstrip" aria-label="Photo gallery"><div class="gtrack">${[...MOODS, ...MOODS].map(m => `<img src="${img(m)}" alt="" loading="lazy" width="320" height="420">`).join('')}</div></section>

${enquiryBlock()}`);

P['/kerala-christmas-new-year-special'] = page({ title: `Kerala Christmas & New Year Special 2026 | ${C.brand}`, pathName: '/kerala-christmas-new-year-special', schema: [tourSchema],
  desc: `8-day Kerala Strangers Trip car convoy from Hyderabad, Vijayawada, Vizag and Bangalore through Mysore, Wayanad, Munnar, Alleppey and Varkala. ${T.datesDisplay}. Enquire now.` }, '/kerala-christmas-new-year-special', `
${pageHero('Kerala Christmas &amp; <span class="hl">New Year Special</span>', `${esc(T.datesDisplay)} · Departures from ${esc(cities.join(', '))}`, 'k4-palms', 'Kerala Christmas & New Year Special')}
<div class="strip"><div class="container"><b>Three cities. One journey. Countless Kerala experiences.</b><span>${esc(cities.join(' | ').toUpperCase())}</span></div></div>
<section class="sec dark"><div class="container">
<div class="tour-top"><div class="reveal"><span class="eyebrow">The journey</span><h2 style="margin:.5rem 0 1rem">From city roads to <span class="hl">Kerala</span></h2>
<p class="lead">Celebrate Christmas on the road and ring in 2027 in Kerala. This is a group car road trip, built for people who want the holidays to be an adventure, not just a break.</p>
<div class="facts"><div class="fact"><small>Tour</small><strong>${esc(T.name)}</strong></div><div class="fact"><small>Dates</small><strong>${esc(T.datesDisplay)}</strong></div>
<div class="fact"><small>Departure</small><strong>25 December 2026</strong></div><div class="fact"><small>Return</small><strong>1 January 2027</strong></div>
<div class="fact" style="grid-column:1/-1"><small>Departure locations</small><strong>Visakhapatnam (Vizag) · Vijayawada · Hyderabad</strong></div></div>
<div class="hero-ctas"><a class="btn btn-primary" href="#enquire">Enquire Now</a>${C.whatsappNumber ? `<a class="btn btn-wa" href="${wa()}" target="_blank" rel="noopener">Chat on WhatsApp</a>` : ''}</div></div>
<div class="tour-visual reveal"><img src="${img('friends')}" alt="Friends enjoying a misty hilltop view" loading="lazy"><span class="tag">GROUP ROAD TRIP</span></div></div>
<h2 style="margin-top:clamp(56px,8vw,96px)" class="reveal">The route</h2>
${timeline(true)}</div></section>

<section class="sec"><div class="container split">
<div class="media reveal"><img src="${img('mysuru-palace')}" alt="Mysuru Palace from above" loading="lazy"></div>
<div class="reveal"><span class="eyebrow dark">Night 1 · Mysore</span><h2 style="margin:.5rem 0 1rem">Strangers tonight, friends by morning</h2>
<p class="lead">Day 1 ends in Mysore: check in by 6 PM, then introductions, party, dance and music. By the time the convoy rolls out at 7 AM, the group already feels like a crew.</p>
<div class="chips"><span class="chip">Reach Mysore by 6 PM</span><span class="chip">Introductions</span><span class="chip">Party, dance &amp; music</span><span class="chip">Overnight in Mysore</span></div></div></div></section>

<section class="sec grey"><div class="container">
<div class="sec-head"><div class="reveal"><span class="eyebrow dark">Munnar experience</span><h2>Munnar, above the clouds</h2>
<p class="lead">Mountain landscapes, tea plantations and scenic roads. A few of the Munnar spots we love:</p></div></div>
<div class="mosaic">
<div class="tile t-big reveal"><img src="${img('munnar-sunset')}" alt="Sunset over Munnar tea hills" loading="lazy"><div class="cap">Tea plantations</div></div>
<div class="tile t-tall reveal"><img src="${img('tea-car')}" alt="Car on a tea plantation road" loading="lazy"><div class="cap">Scenic roads</div></div>
<div class="tile reveal"><img src="${img('waterfall')}" alt="Waterfall near Munnar" loading="lazy"><div class="cap">Waterfalls</div></div>
<div class="tile reveal"><img src="${img('green-hills')}" alt="Kerala green hills" loading="lazy"><div class="cap">Viewpoints</div></div></div>
<div class="chips reveal" style="margin-top:1.4rem">${DEST[0].spots.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div></div></section>

<section class="sec"><div class="container">
<div class="sec-head"><div class="reveal"><span class="eyebrow dark">Alleppey &amp; more Kerala</span><h2>The backwaters and beyond</h2>
<p class="lead">Houseboats, backwater cruises, coconut-lined canals and local food. After Munnar, the journey continues through more of Kerala.</p></div></div>
<div class="mosaic">
<div class="tile t-wide reveal"><img src="${img('alleppey')}" alt="Houseboats in Alleppey" loading="lazy"><div class="cap">Houseboats</div></div>
<div class="tile reveal"><img src="${img('canal')}" alt="Coconut-lined canal from above" loading="lazy"><div class="cap">Canals</div></div>
<div class="tile reveal"><img src="${img('houseboat-palms')}" alt="Houseboat among coconut palms" loading="lazy"><div class="cap">Backwater cruises</div></div>
<div class="tile t-wide reveal"><img src="${img('backwaters')}" alt="Aerial view of Kerala backwaters at sunset" loading="lazy"><div class="cap">Aerial views</div></div>
<div class="tile t-wide reveal"><img src="${img('food-fishmarket')}" alt="Fresh catch at Fort Kochi harbour" loading="lazy"><div class="cap">Local food &amp; fresh catch</div></div></div>
<p class="note dark">Destinations shown here are highlights of Kerala. Which places are included in this tour is confirmed by our team when you enquire.</p></div></section>

<section class="sec grey"><div class="container"><div class="sec-head"><div class="reveal"><span class="eyebrow dark">Watch</span><h2>See the trip</h2></div></div>${videoCards([VIDEOS[0], VIDEOS[1]])}</div></section>
${enquiryBlock()}`);

P['/destinations'] = page({ title: `Kerala Destinations: Munnar, Alleppey, Kochi & more | ${C.brand}`, pathName: '/destinations',
  desc: 'Discover Munnar, Alleppey, Wayanad, Varkala, Kochi and Mysore: Kerala destinations for group road trips with Roadies Travel Club.' }, '/destinations', `
${pageHero('Discover <span class="hl">Kerala</span>', 'Tea hills, backwaters, harbours and cliffs. The places that make the road trip worth it.', 'k4-coast', 'Destinations')}
<section class="sec"><div class="container"><div class="cards">${DEST.map(d => `<a class="dcard reveal" href="#${d.id}"><img src="${img(d.img)}" alt="${esc(d.name)}" loading="lazy"><div class="in">
${d.inTour ? '<span class="eyebrow">On the Kerala Special route</span>' : '<span class="eyebrow">Kerala highlight</span>'}<h3>${esc(d.name)}</h3><p>${esc(d.short)}</p><span class="link-btn">View destination</span></div></a>`).join('')}</div>
<p class="note dark" style="margin-top:1.6rem">Not every destination is part of the current Kerala Christmas &amp; New Year Special. Ask us which stops are included.</p></div></section>
${DEST.map((d, i) => `<section class="sec ${i % 2 ? 'grey' : ''}" id="${d.id}"><div class="container split ${i % 2 ? 'rev' : ''}">
<div class="media reveal"><img src="${img(d.img)}" alt="${esc(d.name)}" loading="lazy"></div>
<div class="reveal"><span class="eyebrow dark">${d.inTour ? 'On the Kerala Special route' : 'Kerala highlight'}</span><h2 style="margin:.5rem 0 1rem">${esc(d.name)}</h2><p class="lead">${esc(d.long)}</p>
<div class="chips">${d.spots.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div><a class="btn btn-dark" href="/#enquire">Enquire Now</a></div></div></section>`).join('')}
${ctaBand('Join the journey this Christmas', 'Start from Vizag, Vijayawada or Hyderabad and see Kerala with a group of fellow travellers.', 'munnar')}`);

P['/travel-experiences'] = page({ title: `Travel Experiences: Road Trips, Convoys & Group Travel | ${C.brand}`, pathName: '/travel-experiences',
  desc: 'Car convoy road trips, scenic ghat roads, group travel and nightlife stopovers. The Roadies Travel Club way to travel.' }, '/travel-experiences', `
${pageHero('Experiences <span class="hl">beyond ordinary</span>', 'Road trips, convoys, viewpoints, nights out and new friends.', 'convoy', 'Travel Experiences')}
<section class="sec"><div class="container split"><div class="media reveal"><img src="${img('convoy-top')}" alt="Car convoy from above" loading="lazy"></div>
<div class="reveal"><span class="eyebrow dark">Car convoy</span><h2 style="margin:.5rem 0 1rem">The drive is the holiday</h2><p class="lead">We travel by car, as a convoy, so the highways and ghat roads become part of the story: stops at viewpoints, chai breaks and the thrill of arriving together.</p></div></div></section>
<section class="sec grey"><div class="container split rev"><div class="media reveal"><img src="${img('friends')}" alt="Group of friends at a misty viewpoint" loading="lazy"></div>
<div class="reveal"><span class="eyebrow dark">Group travel</span><h2 style="margin:.5rem 0 1rem">Start as strangers</h2><p class="lead">The Strangers Trip brings together people who love to travel. Share the road, the meals and the views, and leave with a new circle of friends.</p></div></div></section>
<section class="sec"><div class="container split"><div class="media reveal"><img src="${img('waterfall')}" alt="Waterfall in the hills" loading="lazy"></div>
<div class="reveal"><span class="eyebrow dark">Adventure &amp; views</span><h2 style="margin:.5rem 0 1rem">Viewpoints &amp; waterfalls</h2><p class="lead">Early-morning viewpoints, waterfalls and roads that climb above the clouds. Kerala rewards those who go looking.</p></div></div></section>
<section class="sec grey"><div class="container split rev"><div class="media reveal"><img src="${img('mysuru-palace')}" alt="Mysuru Palace from above" loading="lazy"></div>
<div class="reveal"><span class="eyebrow dark">Night 1 · Mysore</span><h2 style="margin:.5rem 0 1rem">A night to remember</h2><p class="lead">The Kerala Strangers Trip opens in Mysore with introductions, a party, dance and music, before the convoy heads to Wayanad next morning.</p></div></div></section>
<section class="sec"><div class="container"><div class="sec-head"><div class="reveal"><span class="eyebrow dark">Watch</span><h2>Travel films</h2></div><a class="btn btn-dark" href="/gallery">Gallery</a></div>${videoCards()}</div></section>
${ctaBand('Ready for the road less ordinary?', 'Send an enquiry and our team will share the full plan for the Kerala Christmas & New Year Special.')}`);

P['/food-and-experiences'] = page({ title: `Kerala Food & Local Experiences | ${C.brand}`, pathName: '/food-and-experiences',
  desc: 'Kerala food to look forward to: Karimeen Pollichathu, fish curry, fresh seafood, sadya, Malabar biryani, appam and payasam.' }, '/food-and-experiences', `
${pageHero('Come for the journey. <span class="hl">Stay for the flavours.</span>', 'Kerala is a feast. Here is what to look forward to.', 'food-prawns', 'Food & Experiences')}
<section class="sec"><div class="container"><div class="food-grid">
${[['food-fishmarket', 'Fresh from the coast', 'Fort Kochi\'s catch, straight off the boats.'], ['food-claypot', 'Slow-cooked in clay', 'Kerala fish curry, simmered in a clay pot.'], ['food-prawns', 'The seafood experience', 'Prawns, fried crisp and golden.'],
  ['food-grill', 'Straight from the grill', 'Fish over open flames and charcoal.'], ['food-biryani', 'Biryani on banana leaf', 'Fragrant rice, served the southern way.'], ['food-chips', 'The Kerala crunch', 'Banana chips, fresh out of the oil.']]
  .map(([im, h, p]) => `<article class="food-card reveal"><img src="${img(im)}" alt="${esc(h)}" loading="lazy"><div><h3>${esc(h)}</h3><p>${esc(p)}</p></div></article>`).join('')}
</div></div></section>
<section class="sec dark"><div class="container split"><div class="on-dark reveal"><span class="eyebrow">Kerala's culinary culture</span><h2 style="margin:.5rem 0 1rem">Dishes worth travelling for</h2>
<ul class="dish-list">${DISHES.map(([d, s]) => `<li><b>${esc(d)}</b><span>${esc(s)}</span></li>`).join('')}</ul>
<p class="note">Food is part of the Kerala experience. Which meals are included in the tour is confirmed by our team.</p></div>
<div class="reveal">${videoCards([VIDEOS[2]]).replace('class="vgrid"', 'class="vgrid" style="grid-template-columns:1fr;max-width:380px;margin-inline:auto"')}</div></div></section>
${ctaBand('Taste Kerala this New Year', 'Join the Kerala Christmas & New Year Special and eat your way through the journey.', 'food-fishmarket')}`);

P['/gallery'] = page({ title: `Gallery: Videos & Photos | ${C.brand}`, pathName: '/gallery',
  desc: 'Watch Roadies Travel Club travel films and browse photos from Kerala: Munnar, Alleppey backwaters, road trips and Kerala food.' }, '/gallery', `
${pageHero('Our travel <span class="hl">experiences</span>', 'Films and photos from the road.', 'k4-houseboat', 'Gallery')}
<section class="sec"><div class="container"><div class="sec-head"><div><span class="eyebrow dark">Videos</span><h2>Travel films</h2></div></div>
<div class="filters" role="group" aria-label="Filter videos"><button type="button" aria-pressed="true" data-f="all">All</button>${[...new Set(VIDEOS.flatMap(v => v.tags))].map(t => `<button type="button" aria-pressed="false" data-f="${esc(t)}">${esc(t)}</button>`).join('')}</div>
${videoCards()}</div></section>
<section class="sec grey"><div class="container"><div class="sec-head"><div><span class="eyebrow dark">Photos</span><h2>Kerala in frames</h2></div></div>
<div class="mosaic">${[['munnar', 't-big'], ['tea-car', 't-tall'], ['alleppey', ''], ['canal', ''], ['backwaters', 't-wide'], ['convoy', 't-wide'], ['waterfall', 't-tall'], ['varkala', ''], ['wayanad', ''], ['friends', 't-wide'], ['food-prawns', ''], ['food-biryani', ''], ['kochi', 't-wide']]
  .map(([n, c]) => `<div class="tile ${c} reveal"><img src="${img(n)}" alt="${esc(n.replace(/-/g, ' '))}" loading="lazy"></div>`).join('')}</div></div></section>
${ctaBand('Be in the next video', 'Join the Kerala Christmas & New Year Special.')}`);

P['/about-us'] = page({ title: `About Us | ${C.brand}`, pathName: '/about-us',
  desc: 'Roadies Travel Club plans group road trips and memorable journeys, starting with the Kerala Christmas & New Year Special.' }, '/about-us', `
${pageHero('About <span class="hl">Roadies Travel Club</span>', 'We believe the best holidays start the moment you hit the road.', 'friends', 'About Us')}
<section class="sec"><div class="container split"><div class="reveal prose"><span class="eyebrow dark">Who we are</span><h2>Group road trips, done right</h2>
<p>Roadies Travel Club brings travellers together for road trips that feel like an adventure: car convoys, scenic routes, great food and nights to remember.</p>
<p>Our current journey is the <b>${esc(T.name)}</b> (${esc(T.datesDisplay)}), with departures from ${esc(cities.join(', '))} and a route through ${esc(T.route.join(', '))}.</p>
<p>Whether you're travelling solo or with friends, you'll share the road with like-minded people who'd rather explore than sit still.</p>
<div class="hero-ctas" style="margin-top:1.4rem"><a class="btn btn-dark" href="/kerala-christmas-new-year-special">See the Kerala Special</a></div></div>
<div class="media reveal"><img src="${img('convoy')}" alt="Car convoy on a lakeside road" loading="lazy"></div></div></section>
<section class="sec grey"><div class="container"><div class="why">${WHY.map(([ic, h, p]) => `<div class="item reveal"><div class="ic">${I[ic]}</div><h3>${esc(h)}</h3><p>${esc(p)}</p></div>`).join('')}</div></div></section>
${ctaBand('Travel with us', 'Questions about the Kerala Special? Talk to us on WhatsApp or send an enquiry.')}`);

P['/contact-us'] = page({ title: `Contact Us | ${C.brand}`, pathName: '/contact-us',
  desc: `Contact Roadies Travel Club on WhatsApp or phone (${C.phoneDisplay}) about the Kerala Christmas & New Year Special.` }, '/contact-us', `
${pageHero('Contact <span class="hl">us</span>', 'WhatsApp is the fastest way to reach us.', 'k4-varkala', 'Contact Us')}
<section class="sec"><div class="container"><div class="why">
${C.whatsappNumber ? `<a class="item reveal" href="${wa()}" target="_blank" rel="noopener"><div class="ic" style="background:#25D366">${I.wa.replace('<svg', '<svg fill="#fff"')}</div><h3>WhatsApp</h3><p>${esc(C.whatsappDisplay)}<br>Tap to chat about the Kerala Special.</p></a>` : ''}
${C.phoneNumber ? `<a class="item reveal" href="${tel(C.phoneNumber)}"><div class="ic">${I.phone}</div><h3>Call us</h3><p>${esc(C.phoneDisplay)}${C.phoneNumber2 ? `<br>${esc(C.phoneDisplay2)}` : ''}${C.phoneNumber3 ? `<br>${esc(C.phoneDisplay3)}` : ''}</p></a>` : ''}
${C.email ? `<a class="item reveal" href="mailto:${esc(C.email)}"><div class="ic">${I.mail}</div><h3>Email</h3><p>${esc(C.email)}</p></a>` : ''}
${Object.values(C.social).some(Boolean) ? `<div class="item reveal"><div class="ic">${I.ig}</div><h3>Follow us</h3><p>${[['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube']].filter(([k]) => C.social[k]).map(([k, n]) => `<a href="${esc(C.social[k])}" target="_blank" rel="noopener" style="text-decoration:underline">${n}</a>`).join(' · ')}</p></div>` : ''}
</div></div></section>
${enquiryBlock('contact-form')}`);


P['/login'] = page({ title: `Traveller Login | ${C.brand}`, desc: 'Booked travellers: log in to see your trip status, itinerary, packing list and trip guidelines.', pathName: '/login' }, '/login', `
<section class="auth-wrap"><div class="auth-card reveal">
<a class="brand dark-brand" href="/"><img src="/media/img/logo-128.webp" alt="" width="42" height="42"><span><b>Roadies</b><small>Travel Club</small></span></a>
<h1>Traveller login</h1><p class="muted">Booked on a Roadies trip? Log in with your mobile number and the 6-digit trip PIN we sent you on WhatsApp.</p>
<form id="login-form" novalidate>
<div class="field"><label for="l-mobile">Mobile number</label><input id="l-mobile" name="mobile" type="tel" inputmode="tel" autocomplete="tel" required placeholder="10-digit mobile"></div>
<div class="field"><label for="l-pin">Trip PIN</label><input id="l-pin" name="pin" type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required placeholder="6 digits"></div>
<button class="btn btn-primary" type="submit" style="width:100%;margin-top:.6rem">Log in</button>
<div class="form-status" role="status" aria-live="polite"></div></form>
<p class="muted small">Don't have a PIN yet? Your PIN is shared once your booking is confirmed.${C.whatsappNumber ? ` <a href="${wa('Hello Roadies Travel Club! I have booked the Kerala trip and need my trip login PIN.')}" target="_blank" rel="noopener" style="text-decoration:underline">Ask us on WhatsApp</a>.` : ''}</p>
</div></section>`, true).replace('<head>', '<head><meta name="robots" content="noindex">');

const itin = G.itinerary.length ? `<p class="itin-note">${esc(G.itineraryNote)}</p><div class="itin">${G.itinerary.map(d => `<div class="itin-day"><div class="itin-h"><span class="pill">${esc(d.day || '')}</span>${d.date ? `<small>${esc(d.date)}</small>` : ''}</div>
<h3>${esc(d.title || '')}</h3>${d.route ? `<p class="route">${esc(d.route)}</p>` : ''}${(d.items || []).length ? `<ul>${d.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${d.stay ? `<p class="stay">Stay: ${esc(d.stay)}</p>` : ''}</div>`).join('')}</div>`
  : `<div class="itin-empty"><div class="route-line">${T.route.map(r => `<span>${esc(r)}</span>`).join('<i>→</i>')}</div><p>${esc(G.itineraryNote)}</p></div>`;
P['/my-trip'] = page({ title: `My Trip | ${C.brand}`, desc: 'Your Roadies Travel Club trip: status, itinerary, packing list and guidelines.', pathName: '/my-trip' }, '/my-trip', `
<section class="trip-top"><div class="container"><div class="trip-hello"><div><span class="eyebrow">My trip</span><h1 id="t-hello">Welcome</h1><p id="t-tour" class="muted-l"></p></div>
<button class="btn btn-ghost" id="logout" type="button">Log out</button></div>
<div class="status-card" id="status-card" hidden><div class="st-main"><small>Trip status</small><b id="t-status"></b></div>
<div class="st-grid"><div><small>Departure city</small><span id="t-city"></span></div><div><small>Travellers</small><span id="t-trav"></span></div><div><small>Dates</small><span>${esc(T.datesDisplay)}</span></div><div id="t-pay-w"><small>Payment</small><span id="t-pay"></span></div></div>
<ol class="steps" id="t-steps"></ol><div class="team-msg" id="t-msg" hidden></div></div></div></section>
<nav class="trip-tabs container" aria-label="Trip sections"><a href="#payments">Payments</a><a href="#itinerary">Itinerary</a><a href="#bring">What to bring</a><a href="#dos">Dos &amp; Don'ts</a><a href="#help">Help</a></nav>
<section class="sec grey" id="payments"><div class="container"><div class="sec-head"><div><span class="eyebrow dark">Your account</span><h2>Payments</h2></div></div>
<div class="pay-sum" id="pay-sum"></div><div class="pay-list" id="pay-list"><p class="muted">Loading…</p></div>
<div class="pay-online" id="pay-online" hidden></div>
<p class="pay-note" id="pay-note">We don't take online payments on this website. Pay by cash, PhonePe / Google Pay or bank transfer only to the details our trip team shares with you${C.phoneDisplay ? ` from ${esc(C.phoneDisplay)}` : ''}. Every payment appears here once our team records it.</p></div></section>
<section class="sec" id="itinerary"><div class="container"><div class="sec-head"><div><span class="eyebrow dark">Day by day</span><h2>Your itinerary</h2></div></div>${itin}</div></section>
<section class="sec grey" id="bring"><div class="container"><div class="sec-head"><div><span class="eyebrow dark">Packing</span><h2>Mandatory things to bring</h2></div></div>
<div class="bring">${G.mandatory.map(([h, p]) => `<div class="bring-item"><span class="tick">✓</span><div><b>${esc(h)}</b><p>${esc(p)}</p></div></div>`).join('')}</div>
<h3 style="margin:1.6rem 0 .6rem">Good to carry</h3><div class="chips">${G.recommended.map(r => `<span class="chip">${esc(r)}</span>`).join('')}</div></div></section>
<section class="sec" id="dos"><div class="container"><div class="sec-head"><div><span class="eyebrow dark">Travel smart</span><h2>Dos &amp; Don'ts</h2></div></div>
<div class="dd"><div class="dd-col do"><h3>Do</h3><ul>${G.dos.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="dd-col dont"><h3>Don't</h3><ul>${G.donts.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div></div></section>
<section class="sec dark" id="help"><div class="container split"><div class="on-dark"><span class="eyebrow">Need help?</span><h2 style="margin:.4rem 0 .8rem">We're a message away</h2>
<p class="lead">Questions about your booking, pickup or the plan? Talk to the trip team.</p><div class="contact-lines">${C.whatsappNumber ? `<a href="${wa('Hello Roadies Travel Club! I have a question about my Kerala trip booking.')}" target="_blank" rel="noopener" class="btn btn-wa" style="width:max-content">Chat on WhatsApp</a>` : ''}${phones()}</div></div></div></section>`).replace('<head>', '<head><meta name="robots" content="noindex">');

const legal = (title, h1, body, pathName) => page({ title: `${title} | ${C.brand}`, pathName, desc: `${title} for ${C.brand} (roadiestravelclub.com).` }, pathName,
  `${pageHero(h1, '', 'k4-sunset', title)}<section class="sec"><div class="container prose">${body}</div></section>`);
const contactLine = [C.whatsappNumber ? `WhatsApp ${esc(C.whatsappDisplay)}` : '', C.phoneNumber ? `phone ${esc(C.phoneDisplay)}${C.phoneNumber2 ? ' / ' + esc(C.phoneDisplay2) : ''}${C.phoneNumber3 ? ' / ' + esc(C.phoneDisplay3) : ''}` : '', C.email ? `email ${esc(C.email)}` : ''].filter(Boolean).join(', ');
P['/privacy-policy'] = legal('Privacy Policy', 'Privacy <span class="hl">Policy</span>', `
<p><i>Last updated: 4 December 2026</i></p>
<p>This policy explains how ${esc(C.brand)} ("we", "us") collects and uses personal information through roadiestravelclub.com.</p>
<h2>Information we collect</h2><ul><li>Details you submit in our enquiry form: name, mobile number, WhatsApp number, email address, departure city, number of travellers, preferred tour and your message.</li>
<li>Basic technical data needed to run and protect the website, such as your IP address (used only for spam protection) and the time of your enquiry.</li></ul>
<h2>How we use it</h2><ul><li>To respond to your enquiry and share tour details by phone, WhatsApp or email.</li><li>To plan and manage trips you choose to book.</li><li>To keep the website secure and prevent spam.</li></ul>
<p>We do not sell your personal information.</p>
<h2>Storage and security</h2><p>Enquiries are stored securely with our hosting provider and are only accessible to authorised members of our team.</p>
<h2>WhatsApp</h2><p>If you contact us through WhatsApp, your conversation is also subject to WhatsApp's own privacy policy.</p>
<h2>Your choices</h2><p>You can ask us to access, correct or delete your information at any time by contacting us${contactLine ? ` (${contactLine})` : ''}.</p>
<h2>Changes</h2><p>We may update this policy from time to time. The latest version will always be on this page.</p>`, '/privacy-policy');
P['/terms-and-conditions'] = legal('Terms & Conditions', 'Terms &amp; <span class="hl">Conditions</span>', `
<p><i>Last updated: 4 December 2026</i></p>
<p>By using roadiestravelclub.com you agree to these terms.</p>
<h2>Tour information</h2><p>Tour descriptions, routes, photos and videos on this website are for general information. The final itinerary, inclusions, exclusions, pricing and availability for any tour are confirmed by ${esc(C.brand)} in writing (for example on WhatsApp or email) before booking.</p>
<h2>Enquiries are not bookings</h2><p>Submitting an enquiry does not reserve a place. A booking is confirmed only when we confirm it to you along with the applicable payment and cancellation terms.</p>
<h2>Travel conduct</h2><p>Travellers are expected to follow local laws, the instructions of the trip team and the rules of venues and accommodation. Access to pubs, lounges and alcohol is subject to legal age limits and local regulations.</p>
<h2>Photos and videos</h2><p>Images and videos on this site are for illustration. Actual places, vehicles and experiences may vary.</p>
<h2>Liability</h2><p>Travel involves factors outside our control, such as weather, traffic, road conditions and third-party services. We are not liable for delays or changes caused by such factors, to the extent permitted by law.</p>
<h2>Contact</h2><p>Questions about these terms? Contact us${contactLine ? ` (${contactLine})` : ''}.</p>`, '/terms-and-conditions');

addTourPages({ P, page, esc, img, wa, enquiryBlock, I, C });
bookingPages({ P, page, pageHero, esc, img, wa, C, BUILD });

P['/dashboard'] = fs.readFileSync('src/dashboard.html','utf8').replaceAll('__SITE__', URL0).replaceAll('__V__', Date.now().toString(36));

// ---------- write ----------
// Media is cached for a year (immutable), so every /media/ URL carries a content hash: a replaced file gets a new URL.
// Media performance: intrinsic width/height on every <img> (read from the webp header, cached) so there is no layout shift,
// lazy/async below the fold, high priority (never lazy) for the hero, and a preload for each page's hero image/poster.
const _dim = new Map();
function webpSize(u) {
  if (_dim.has(u)) return _dim.get(u);
  let d = null;
  try {
    const b = fs.readFileSync('.' + u), t = b.toString('ascii', 12, 16);
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      if (t === 'VP8X') d = [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
      else if (t === 'VP8 ') d = [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
      else if (t === 'VP8L') { const n = b.readUInt32LE(21); d = [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
    }
  } catch {}
  _dim.set(u, d); return d;
}
// phone-sized copies (name-m.webp, 1080px wide) exist for every image wider than 1200px
const phoneCopy = u => { const m = u.replace(/\.webp$/, '-m.webp'); return m !== u && fs.existsSync('.' + m) ? m : null; };
function optimizeMedia(html) {
  html = html.replace(/<img\b([^>]*)>/g, (tag, a) => {
    const m = a.match(/\ssrc="(\/media\/img\/[^"?]+\.webp)"/);
    if (m && !/\swidth=/.test(a)) { const d = webpSize(m[1]); if (d) a += ` width="${d[0]}" height="${d[1]}"`; }
    const pc = m && !/\ssrcset=/.test(a) && phoneCopy(m[1]);
    if (pc) { const d = webpSize(m[1]); a += ` srcset="${pc} 1080w, ${m[1]} ${d ? d[0] : 1920}w"` + (/\ssizes=/.test(a) ? '' : ' sizes="(max-width: 820px) 360px, 100vw"'); }
    if (/fetchpriority="high"/.test(a)) a = a.replace(/\sloading="lazy"/, '');
    if (!/\sdecoding=/.test(a)) a += ' decoding="async"';
    return `<img${a}>`;
  });
  html = html.replace(/background-image:url\('(\/media\/img\/[^'?]+\.webp)'\)/g, (all, u) => { const pc = phoneCopy(u); return pc ? `${all};--bgm:url('${pc}')` : all; });
  const pre = [];
  const hv = html.match(/<video class="hero-video"[^>]*\sposter="([^"]+)"[^>]*\sdata-poster-mobile="([^"]+)"/);
  if (hv) pre.push(`<link rel="preload" as="image" href="${hv[2]}" media="(max-width: 768px), (orientation: portrait)" fetchpriority="high">`, `<link rel="preload" as="image" href="${hv[1]}" media="(min-width: 769px) and (orientation: landscape)" fetchpriority="high">`);
  else {
    const ph = html.match(/<section class="page-hero" style="background-image:url\('([^']+)'\)/) || html.match(/<video class="tx-bg"[^>]*\sposter="([^"]+)"/) || html.match(/<img class="tx-bg" src="([^"]+)"/);
    if (ph) { const pc = phoneCopy(ph[1]); pre.push(pc ? `<link rel="preload" as="image" href="${pc}" media="(max-width: 820px)" fetchpriority="high"><link rel="preload" as="image" href="${ph[1]}" media="(min-width: 821px)" fetchpriority="high">` : `<link rel="preload" as="image" href="${ph[1]}" fetchpriority="high">`); }
  }
  return pre.length ? html.replace(/<link rel="preconnect" href="https:\/\/fonts.googleapis.com">/, m => pre.join('') + m) : html;
}
const _mh = new Map();
function versionMedia(html) {
  return html.replace(/\/media\/(?:img|video)\/[A-Za-z0-9_\-./]+\.(?:webp|jpg|jpeg|png|mp4|svg|gif)(?![?\w])/g, u => {
    if (!_mh.has(u)) { let h = ''; try { h = crypto.createHash('md5').update(fs.readFileSync('.' + u)).digest('hex').slice(0, 8); } catch {} _mh.set(u, h); }
    const h = _mh.get(u); return h ? `${u}?v=${h}` : u;
  });
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const [p, html] of Object.entries(P)) {
  const file = p === '/' ? 'index.html' : p.slice(1) + '.html';
  fs.mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
  fs.writeFileSync(path.join(OUT, file), versionMedia(optimizeMedia(html)));
}
fs.writeFileSync(path.join(OUT, '404.html'), versionMedia(optimizeMedia(page({ title: `Page not found | ${C.brand}`, desc: 'Page not found', pathName: '/404' }, '',
  `${pageHero('Lost on the road?', 'This page does not exist. Let\'s get you back on track.', 'wayanad', '404')}<section class="sec"><div class="container"><a class="btn btn-dark" href="/">Back to home</a></div></section>`, true))));
const cp = (a, b) => fs.cpSync(a, b, { recursive: true });
cp('src/assets', path.join(OUT, 'assets'));
// UX refinement layer: src/assets/ux/*.css -> ux.css, *.js -> ux.js (sorted, all screen sizes)
for (const ext of ['css', 'js']) fs.writeFileSync(path.join(OUT, 'assets', 'ux.' + ext), fs.readdirSync('src/assets/ux').filter(f => f.endsWith('.' + ext)).sort().map(f => `/* ${f} */\n` + fs.readFileSync(path.join('src/assets/ux', f), 'utf8')).join('\n'));
// mobile green theme: every partial in src/assets/mobile/ (sorted) -> one file, loaded only on small screens
fs.writeFileSync(path.join(OUT, 'assets', 'mobile.css'), fs.readdirSync('src/assets/mobile').filter(f => f.endsWith('.css')).sort().map(f => `/* ${f} */\n` + fs.readFileSync(path.join('src/assets/mobile', f), 'utf8')).join('\n'));
if (process.env.MEDIA_LINK) { try { fs.symlinkSync(path.resolve('media'), path.join(OUT, 'media')); } catch {} } else cp('media', path.join(OUT, 'media'));
const today = new Date().toISOString().slice(0, 10);
const pub = Object.keys(P).filter(p => !['/dashboard', '/my-trip', '/login', '/cart', '/checkout', '/booking-confirmed'].includes(p));
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pub.map(p => `<url><loc>${URL0}${p === '/' ? '/' : p}</loc><lastmod>${today}</lastmod><priority>${p === '/' ? '1.0' : p.includes('kerala') ? '0.9' : '0.7'}</priority></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /my-trip\nDisallow: /login\nDisallow: /api/\nSitemap: ${URL0}/sitemap.xml\n`);
console.log('built', Object.keys(P).length + 1, 'pages into', OUT);
