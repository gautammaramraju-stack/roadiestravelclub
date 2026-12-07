// Upcoming Tours: /upcoming-tours hub + one page per tour.
// All tour text lives in data/tours.json (and data/rajasthan-itinerary.json); styles in src/assets/tours.css.
// Photos are optional: any file missing from media/img/tours/ falls back to a themed colour background,
// and galleries only list photos that exist at build time.
import fs from 'node:fs';

const D = JSON.parse(fs.readFileSync('data/tours.json', 'utf8'));
const RJ = JSON.parse(fs.readFileSync('data/rajasthan-itinerary.json', 'utf8'));
export const TOUR_OPTIONS = D.enquiryOptions;   // used by enquiryBlock() in build.mjs

const s = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const IC = {
  forest: s('<path d="M12 3l5 7h-3l4 6H6l4-6H7z"/><path d="M12 16v5"/>'),
  dam: s('<path d="M3 5h18M5 5v14h14V5"/><path d="M8 10c1.3 1 2.7 1 4 0s2.7-1 4 0M8 14c1.3 1 2.7 1 4 0s2.7-1 4 0"/>'),
  ghat: s('<path d="M4 21h7l-5-5h11l-5-5h6l-4-5"/>'),
  water: s('<path d="M2 10c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M2 16c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/>'),
  fort: s('<path d="M3 21V9h3V6h2v3h2V6h4v3h2V6h2v3h3v12z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/>'),
  camel: s('<path d="M3 13c1-3 3-4 5-4 1-3 3-4 5-2 1-1 3-1 4 1l1-3h3l-1 4-2 5v6M7 21v-6M10 21v-5M16 21v-5M3 13l1 3"/>'),
  dune: s('<circle cx="17" cy="7" r="2.5"/><path d="M2 18c3-4 6-5 10-2 3-3 6-3 10 1M2 21h20"/>'),
  music: s('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  bag: s('<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  food: s('<path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4"/>'),
  bike: s('<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16l4-6h5l4 6M7 10h3M14.5 10l-1.5-3h3"/>'),
  cal: s('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  clock: s('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  pin: s('<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  bell: s('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>'),
  tag: s('<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  moon: s('<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>'),
  road: s('<path d="M4 21 9 3M20 21 15 3M12 4v3M12 11v3M12 18v2"/>'),
  peak: s('<path d="M2 20l7-12 4 6 3-4 6 10z"/><path d="M7.5 10.5 9 8l1.5 2.5"/>'),
};
// camel silhouette, reused in the Rajasthan caravan strip
const CAMEL = '<path d="M6 22C8 14 14 10 20 12C24 6 30 6 32 12C34 16 38 16 40 14L46 6C47 4 50 3 52 4L56 6L55 8L51 8L48 12L44 22C43 25 41 26 39 26L40 44L37 44L35 28L33 28L33 44L30 44L29 27L18 27L17 44L14 44L13 28L11 28L11 44L8 44L7 26C5 25 5 23 6 22Z"/>';
const ALT = {
  'bullet-hero': 'Motorcycle convoy riding out on an open highway', 'bullet-ride-1': 'Riders on premium motorcycles on a scenic road', 'bullet-ride-2': 'Motorcycles taking a ghat road curve',
  'bullet-srisailam': 'Srisailam in the Nallamala hills', 'bullet-srisailam-dam': 'Srisailam Dam across the Krishna river', 'bullet-forest-road': 'Forest road through the Nallamala hills',
  'bullet-krishna': 'The Krishna river winding between hills', 'bullet-nagarjunasagar': 'Nagarjunasagar Dam and reservoir',
  'ana-hero': 'Green hills and mist at Ananthagiri Hills, Vikarabad', 'bullet-ana-clouds': 'Aerial view of the green Ananthagiri Hills', 'bullet-ana-road': 'Rider on a misty road with a motorcycle dashboard in view',
  'bullet-ana-group': 'Motorcycle group riding out on a highway from Hyderabad', 'bullet-ana-forest': 'Adventure motorcycle parked on a red-earth forest trail', 'bullet-ana-bonfire': 'Bonfire burning at night',
  'bullet-ana-camp': 'Tent pitched on grass for the night stay', 'bullet-ana-meals': 'Barbecue food on the grill',
  'rj-hero': 'Rajasthan fort at golden hour', 'rj-amer': 'Amer Fort, Jaipur', 'rj-hawa-mahal': 'Hawa Mahal facade, Jaipur', 'rj-city-palace': 'City Palace, Jaipur',
  'rj-mehrangarh': 'Mehrangarh Fort above Jodhpur', 'rj-blue-city': 'Blue houses of Jodhpur', 'rj-jaisalmer-fort': 'Jaisalmer Fort (Sonar Quila)', 'rj-patwon': 'Patwon Ki Haveli, Jaisalmer',
  'rj-dunes': 'Sam sand dunes at sunset', 'rj-camel': 'Camel safari in the Thar desert', 'rj-folk': 'Rajasthani folk musicians and dancers', 'rj-market': 'Colourful Rajasthani market stalls',
  'rj-food-dal-baati': 'Dal Baati Churma', 'rj-food-laal-maas': 'Laal Maas', 'rj-food-gatte': 'Gatte Ki Sabzi', 'rj-food-ker-sangri': 'Ker Sangri', 'rj-food-ghewar': 'Ghewar', 'rj-food-thali': 'Rajasthani thali',
  'him-hero': 'Snow peaks in Himachal Pradesh', 'him-2': 'Himachal mountain valley', 'ne-hero': 'Misty green hills of Northeast India', 'ne-2': 'Northeast India landscape',
  'nepal-hero': 'Himalayan horizon in Nepal', 'nepal-2': 'Prayer flags in Nepal', 'tours-hero': 'Roadies on the road',
};

export function addTourPages({ P, page, esc, img, wa, enquiryBlock, I, C }) {
  const URL0 = C.siteUrl.replace(/\/$/, '');
  const has = n => !!n && fs.existsSync(`media/img/tours/${n}.webp`);
  const hasV = n => !!n && fs.existsSync(`media/video/tours/${n}.mp4`);
  const src = n => img('tours/' + n);
  const alt = n => ALT[n] || n.replace(/^(rj|bullet|him|ne|nepal)-/, '').replace(/-/g, ' ');
  const pic = (n, cls = '', lazy = true) => has(n) ? `<img class="${cls}" src="${src(n)}" alt="${esc(alt(n))}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async">` : '';
  // hero background: video (if present) > photo > themed gradient from CSS
  const heroMedia = (video, image) => hasV(video)
    ? `<video class="tx-bg" autoplay muted loop playsinline preload="metadata"${has(image) ? ` poster="${src(image)}"` : ''} aria-hidden="true"><source src="/media/video/tours/${video}.mp4" type="video/mp4"></video>`
    : has(image) ? `<img class="tx-bg" src="${src(image)}" alt="" fetchpriority="high" decoding="async">` : '';
  const waBtn = (msg, label = 'Chat on WhatsApp', cls = 'btn btn-wa') => C.whatsappNumber ? `<a class="${cls}" href="${wa(msg)}" target="_blank" rel="noopener">${I.wa.replace('<svg', '<svg width="20" height="20" fill="currentColor"')}${esc(label)}</a>` : '';
  const waBand = (h, p, msg, cls = '') => C.whatsappNumber ? `<section class="tx-wa ${cls}"><div class="container tx-wa-in reveal"><span class="tx-wa-ic">${I.wa.replace('<svg', '<svg fill="#fff"')}</span>
<div><h2>${h}</h2><p>${esc(p)}</p></div>${waBtn(msg, 'Chat on WhatsApp', 'btn btn-wa tx-wa-btn')}</div></section>` : '';
  const gallery = (list, h, cls) => {
    const ok = list.filter(has);
    return ok.length ? `<section class="tx-sec ${cls}" id="gallery"><div class="container"><div class="tx-h reveal"><span class="kick">Gallery</span><h2>${h}</h2></div>
<div class="tx-gal">${ok.map(n => `<figure class="reveal">${pic(n)}<figcaption>${esc(alt(n))}</figcaption></figure>`).join('')}</div></div></section>` : '';
  };
  const schema = (t, desc, stops, region) => ({ '@context': 'https://schema.org', '@type': 'TouristTrip', name: t.name, description: desc, url: URL0 + t.path,
    touristType: ['Group travellers', t.type], provider: { '@type': 'TravelAgency', name: C.brand, url: URL0 + '/' },
    itinerary: { '@type': 'ItemList', itemListElement: stops.map((r, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Place', name: r } })) },
    subjectOf: { '@type': 'Event', name: t.name, startDate: t.startDate, endDate: t.endDate, eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', name: region, address: { '@type': 'PostalAddress', addressRegion: region, addressCountry: 'IN' } }, organizer: { '@type': 'Organization', name: C.brand, url: URL0 + '/' } } });
  const crumbs = name => `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/upcoming-tours">Upcoming Tours</a> / <span aria-current="page">${esc(name)}</span></nav>`;
  // header "Enquire Now" should stay on these pages (they all have their own #enquire form)
  const localEnquire = html => html.replace('href="/#enquire">Enquire Now</a>', 'href="#enquire">Enquire Now</a>');

  const B = D.bullet, R = D.rajasthan;

  // ---------------- /upcoming-tours ----------------
  const feature = (t, th, anchor, dateBadge, attr) => `<article class="tcard tc-${th} reveal" id="${anchor}" aria-labelledby="tc-${th}-h">
<div class="tc-media">${pic(t.image, 'tc-img') || `<span class="tc-ph" aria-hidden="true">${th === 'bl' ? IC.bike : IC.fort}</span>`}<span class="tc-date">${esc(dateBadge)}</span>${th === 'rj' ? '<span class="tc-motif" aria-hidden="true"></span>' : '<span class="tc-stripe" aria-hidden="true"></span>'}</div>
<div class="tc-body"><span class="tc-type">${esc(t.type)}</span>
<h3 id="tc-${th}-h">${esc(t.name)}</h3><p class="tc-head">${esc(t.headline)}</p>
<div class="tc-meta"><span>${IC.cal}${esc(t.datesDisplay)}</span><span>${IC.clock}${esc(t.duration)}</span><span>${IC.tag}${esc(t.price)}</span></div>
<p class="tc-desc">${esc(t.card)}</p>
<ul class="tc-attr" aria-label="Key attractions">${attr.map(([ic, l]) => `<li>${IC[ic] || IC.road}<span>${esc(l)}</span></li>`).join('')}</ul>
<div class="tc-ctas"><a class="btn tc-b1" href="#enquire" data-tour="${t.id}">Enquire Now</a><a class="btn tc-b2" href="${t.path}">View Itinerary <span aria-hidden="true">→</span></a></div></div></article>`;

  const soon = c => `<article class="soon sn-${c.theme} reveal" aria-labelledby="sn-${c.id}">
<div class="sn-media">${pic(c.image, 'sn-img')}<svg class="sn-mtn" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120L60 52L95 80L160 14L215 84L262 46L330 98L400 58V120Z"/></svg>
${c.theme === 'np' ? '<span class="sn-flags" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' : ''}<span class="sn-badge">Coming soon</span></div>
<div class="sn-body"><small>${esc(c.name)}</small><h3 id="sn-${c.id}">${esc(c.title)}</h3>${c.subtitle ? `<p class="sn-sub">${esc(c.subtitle)}</p>` : ''}<p>${esc(c.text)}</p>
${c.states ? `<ul class="sn-states" aria-label="The seven states">${c.states.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<ul class="sn-tags">${(c.tags || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`}
<a class="btn sn-btn" href="#enquire" data-tour="${c.id}">${IC.bell}Notify me</a></div></article>`;

  P['/upcoming-tours'] = localEnquire(page({ title: `Upcoming Tours 2027: Ananthagiri Bike Ride, Rajasthan & More | ${C.brand}`, pathName: '/upcoming-tours',
    image: has('tours-hero') ? '/media/img/tours/tours-hero.webp' : undefined,
    desc: `Upcoming group tours from ${C.brand}: a Hyderabad to Ananthagiri Hills bike ride (9–10 Jan 2027), a 6-day Rajasthan Royal Explorer (from 24 Feb 2027), plus Himachal, Seven Sisters and Nepal tours coming soon.`,
    schema: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'Upcoming tours', itemListElement: [B, R].map((t, i) => ({ '@type': 'ListItem', position: i + 1, url: URL0 + t.path, name: t.name })) }] }, '/upcoming-tours', `
<div class="tp tp-hub">
<section class="tx-hero tx-hub">${heroMedia(D.hub.video, D.hub.image)}<span class="tx-hub-glow" aria-hidden="true"></span>
<div class="container tx-hero-in"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Upcoming Tours</span></nav>
<span class="kick light">${esc(D.hub.kick)}</span>
<h1>Upcoming Tours <span class="amp">&amp;</span> <span class="tx-grad">Adventures</span></h1>
<p class="tx-sub">${esc(D.hub.intro)}</p>
<div class="tx-jump"><a href="#bullet"><b>${IC.bike}${esc(B.shortName)}</b><small>${esc(B.datesDisplay)}</small></a><a href="#rajasthan"><b>${IC.fort}Rajasthan Royal Explorer</b><small>${esc(R.datesDisplay)}</small></a><a href="#coming-soon"><b>${IC.peak}Himachal · Northeast · Nepal</b><small>Coming soon</small></a></div>
</div></section>
<div class="tx-now"><div class="container"><span class="tx-live"><i></i>Now boarding</span><span>Kerala Strangers Trip – Car Convoy · 25 Dec 2026 – 1 Jan 2027</span><a href="/kerala-christmas-new-year-special">See the Kerala trip <span aria-hidden="true">→</span></a></div></div>

<section class="tx-sec tx-feat"><div class="container">
<div class="tx-h center reveal"><span class="kick">February 2027</span><h2>Two new journeys. <span class="mark">Pick your ride.</span></h2><p>A weekend motorcycle convoy and a six-day royal road through the desert. Both start soon after the New Year.</p></div>
${feature(B, 'bl', 'bullet', B.badge || B.datesDisplay, B.attractions)}
${feature(R, 'rj', 'rajasthan', 'FROM 24 FEB 2027', R.attractions)}
</div></section>

<section class="tx-sec tx-soon" id="coming-soon"><div class="container">
<div class="tx-h center reveal"><span class="kick light">On the horizon</span><h2>More adventures are on the way!</h2><p>Dates and prices are not out yet. Tap <b>Notify me</b> and we'll tell you first when these open.</p></div>
<div class="soon-grid">${D.comingSoon.map(soon).join('')}</div></div></section>

${enquiryBlock('enquire', '', { h: 'Where do you want to <span class="hl">go next?</span>', p: 'Pick a tour, share your details and our team will get back to you with dates, plans and prices. For coming-soon tours, we\'ll notify you as soon as they open.', chips: ['Ananthagiri Ride · 9–10 Jan 2027', 'Rajasthan · from 24 Feb 2027', 'Himachal · Seven Sisters · Nepal'] })}
${waBand('Questions about a tour?', 'Talk to the Roadies trip team on WhatsApp about dates, plans and prices.', 'Hello Roadies Travel Club! I would like to know about your upcoming tours.')}
</div>`));

  // ---------------- bike ride tour page (B.path) ----------------
  const blStops = B.route.map((r, i) => `<li class="rt-stop${i === 0 || i === B.route.length - 1 ? ' rt-home' : ''}"><span class="rt-dot">${i === 0 || i === B.route.length - 1 ? IC.pin : i}</span><b>${esc(r)}</b><small>${esc((B.routeLabels || [])[i] || '')}</small></li>`).join('');
  P[B.path] = localEnquire(page({ title: `${B.seo.title} | ${C.brand}`, desc: B.seo.desc, pathName: B.path,
    image: has(B.image) ? `/media/img/tours/${B.image}.webp` : undefined,
    schema: [schema(B, `${B.support} ${B.duration}, ${B.datesDisplay}. Royal Enfield, BMW and other premium touring motorcycles.`, B.route, B.region || 'Telangana')] }, B.path, `
<div class="tp tp-bl">
<section class="tx-hero bl-hero">${heroMedia(B.video, B.image)}
<div class="container tx-hero-in">${crumbs(B.shortName)}
<span class="bl-tag">${IC.bike}${esc(B.type)}</span>
<h1><span class="bl-h1a">${esc(B.h1a)}</span><span class="bl-h1b">${esc(B.h1b)}</span></h1>
<p class="bl-head">${esc(B.headline)}</p>
<p class="tx-sub">${esc(B.support)}</p>
<div class="tx-facts"><span>${IC.cal}${esc(B.datesDisplay)}</span><span>${IC.clock}${esc(B.duration)}</span><span>${IC.pin}From Hyderabad</span></div>
<div class="tx-ctas"><a class="btn bl-btn" href="#enquire" data-tour="${B.id}">${esc(B.cta)}</a><a class="btn btn-glass" href="#itinerary">${esc(B.cta2)}</a></div>
</div><span class="bl-road" aria-hidden="true"></span></section>

<section class="tx-sec bl-intro"><div class="container bl-grid">
<div class="reveal"><span class="kick">The ride</span><h2>${B.introH}</h2>
${B.intro.map(p => `<p class="tx-p">${esc(p)}</p>`).join('')}
<div class="bl-price"><small>Price</small><b>${esc(B.price)}</b>${B.priceNote ? `<small class="bl-pnote">${esc(B.priceNote)}</small>` : ''}${waBtn(B.whatsapp, 'Ask on WhatsApp', 'btn bl-wa')}</div></div>
<aside class="bl-elig reveal" aria-labelledby="elig-h"><span class="bl-elig-ic">${IC.bike}</span><h3 id="elig-h">${esc(B.eligible.title)}</h3>
<ul>${B.eligible.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p>${esc(B.eligible.note)}</p></aside>
</div></section>

<section class="tx-sec bl-route" id="itinerary"><div class="container">
<div class="tx-h reveal"><span class="kick">Itinerary</span><h2>${esc(B.itinH || 'Two days on the road')}</h2><p>${esc(B.route.join(' → '))}</p></div>
<ol class="rt reveal" aria-label="Route">${blStops}</ol>
<div class="bl-days">${B.days.map((d, i) => `<article class="bl-day reveal"><header><span class="bl-dno">${esc(d.day)}</span><span class="bl-ddate">${esc(d.date)}</span></header>
<h3>${esc(d.title)}</h3><ol>${d.items.map(x => `<li>${esc(x)}</li>`).join('')}</ol><span class="bl-stay">${i === 0 ? IC.moon : IC.pin}${esc((B.stays || [])[i] || '')}</span></article>`).join('')}</div>
<p class="tx-note">Timings, stops and sightseeing are subject to the final schedule, road and weather conditions. Ride safely: helmets and valid documents are a must.</p>
</div></section>

<section class="tx-sec bl-high"><div class="container">
<div class="tx-h reveal"><span class="kick">Highlights</span><h2>What you'll ride past</h2></div>
<div class="hl-grid">${B.highlights.map(([im, h, p], i) => `<article class="hl-card${i === 0 ? ' big' : ''} reveal">${pic(im) || `<span class="hl-ph" aria-hidden="true">${[IC.fort, IC.dam, IC.water, IC.forest, IC.ghat, IC.dam, IC.water][i] || IC.road}</span>`}<div><h3>${esc(h)}</h3><p>${esc(p)}</p></div></article>`).join('')}</div>
</div></section>

${B.reel ? `<section class="tx-sec bl-reel" id="watch"><div class="container bl-reel-in"><div class="reveal"><span class="kick">Watch</span><h2>See the ride</h2><p class="tx-p">${esc(B.card)}</p><ul class="bl-inc">${(B.includes || []).map(x => `<li>${IC.tag}${esc(x)}</li>`).join('')}</ul></div><div class="bl-reel-v reveal"><video controls playsinline preload="none" poster="/media/img/thumb-${B.reel}.webp"><source src="/media/video/${B.reel}.mp4" type="video/mp4"></video></div></div></section>` : ''}
${gallery(B.gallery, 'On two wheels', 'bl-galsec')}
${enquiryBlock('enquire', B.enquiry, { h: 'Ride with the <span class="hl">convoy</span>', p: 'Tell us about you and your motorcycle. Our team will call you with the plan, the convoy rules and how to confirm your seat.', chips: [B.datesDisplay, B.duration, 'From Hyderabad'] })}
${waBand('Got a question about your bike?', 'Not sure your motorcycle qualifies, or want to ride with friends? Message us.', B.whatsapp, 'bl-waband')}
</div>`));

  // ---------------- /tours/rajasthan-royal-explorer ----------------
  const days = RJ.days.map((d, i) => `<details class="rj-day reveal" style="--dc:${['#1F3A93', '#C8102E', '#E08A00', '#8E1B3A', '#D64F2A', '#C2185B'][i % 6]}"${i === 0 ? ' open' : ''}>
<summary><span class="rj-dno"><small>Day</small>${d.day}</span><span class="rj-dt"><small>${esc(d.date)} · ${esc(d.destination)}</small><b>${esc(d.title)}</b></span><span class="rj-chev" aria-hidden="true"></span></summary>
<div class="rj-dbody">${pic(R.dayImages[i], 'rj-dimg')}<div class="rj-dcols">
<div><h4>${IC.fort}Places</h4><ul>${d.places.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
<div><h4>${I.spark}Experiences</h4><ul>${d.experiences.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
<div class="rj-dfoot"><span>${IC.road}<b>Travel</b>${esc(d.travel)}</span><span>${IC.moon}<b>Overnight</b>${esc(d.overnight)}</span></div></div></details>`).join('');
  P[R.path] = localEnquire(page({ title: `${R.seo.title} | ${C.brand}`, desc: R.seo.desc, pathName: R.path,
    image: has(R.image) ? `/media/img/tours/${R.image}.webp` : undefined,
    schema: [schema(R, `${R.support} Jaipur, Jodhpur, Jaisalmer and the Sam Sand Dunes.`, RJ.route, 'Rajasthan')] }, R.path, `
<div class="tp tp-rj">
<section class="tx-hero rj-hero">${heroMedia(R.video, R.image)}<span class="rj-dots" aria-hidden="true"></span>
<svg class="rj-arch" viewBox="0 0 200 240" preserveAspectRatio="none" aria-hidden="true"><path d="M10 240V110C10 60 50 30 100 8C150 30 190 60 190 110V240" fill="none" stroke="currentColor" stroke-width="3"/><path d="M26 240V114C26 72 60 46 100 26C140 46 174 72 174 114V240" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 5"/></svg>
<div class="container tx-hero-in">${crumbs(R.shortName)}
<span class="kick">Padharo mhare des</span>
<h1><span class="rj-h1a">Rajasthan Royal Explorer</span><span class="rj-h1b">${esc(R.headline)}</span></h1>
<p class="tx-sub">${esc(R.support)}</p>
<div class="tx-facts rj-facts"><span>${IC.cal}${esc(R.dateBadge)}</span><span>${IC.clock}${esc(R.duration.toUpperCase())}</span><span>${IC.pin}${esc(RJ.route.slice(0, 3).join(' · '))}</span></div>
<div class="tx-ctas"><a class="btn rj-btn" href="#itinerary">${esc(R.cta)}</a><a class="btn btn-glass" href="#enquire" data-tour="${R.id}">${esc(R.cta2)}</a></div>
</div></section>
<div class="rj-border" aria-hidden="true"></div>

<section class="tx-sec rj-intro"><div class="container rj-grid">
<div class="reveal"><span class="kick">The journey</span><h2>Forts, colour and <span class="rj-pink">desert stars</span></h2>
${R.intro.map(p => `<p class="tx-p">${esc(p)}</p>`).join('')}
<p class="tx-p">Joining from Hyderabad? ${esc(RJ.startEnd)}</p>
<ol class="rj-route" aria-label="Route">${RJ.route.map(r => `<li>${esc(r)}</li>`).join('')}</ol></div>
<aside class="rj-why reveal" aria-labelledby="why-h"><span class="rj-why-ic">${I.map}</span><h3 id="why-h">Why this route</h3><p>${esc(RJ.routeWhy)}</p>
<div class="rj-price"><small>Price</small><b>${esc(R.price)}</b></div></aside>
</div></section>

<section class="tx-sec rj-itin" id="itinerary"><div class="container">
<div class="tx-h center reveal"><span class="kick light">Day by day</span><h2>Six royal days</h2><p>Tap a day to see the places, experiences and travel time.</p></div>
<div class="rj-days">${days}</div>
<p class="tx-note light">This itinerary is a guide. Final timings, stays and inclusions are confirmed by our team when you enquire.</p>
</div></section>

<section class="tx-sec rj-notes"><div class="container">
<div class="tx-h reveal"><span class="kick">Good to know</span><h2>Before you pack</h2></div>
<ul class="rj-nlist">${RJ.notes.map(n => `<li class="reveal">${esc(n)}</li>`).join('')}</ul>
</div></section>

<section class="tx-sec rj-exp"><div class="container">
<div class="tx-h center reveal"><span class="kick">Experiences</span><h2>The colours of Rajasthan</h2></div>
<div class="rj-xgrid">${R.experiences.map(([ic, h, p, im], i) => `<article class="rj-x reveal" style="--xc:${['#1F3A93', '#E08A00', '#C2185B', '#8E1B3A', '#D64F2A', '#2E7D6B'][i % 6]}"><div class="rj-xm">${pic(im) || `<span class="rj-xph" aria-hidden="true">${IC[ic]}</span>`}</div>
<span class="rj-xi">${IC[ic]}</span><h3>${esc(h)}</h3><p>${esc(p)}</p></article>`).join('')}</div>
<div class="rj-caravan" aria-hidden="true"><svg viewBox="0 0 64 48"><defs><g id="camel">${CAMEL}</g></defs><use href="#camel"/></svg><svg viewBox="0 0 64 48"><use href="#camel"/></svg><svg viewBox="0 0 64 48"><use href="#camel"/></svg></div>
</div></section>

<section class="tx-sec rj-food"><div class="container">
<div class="tx-h center reveal"><span class="kick light">Rajasthani cuisine</span><h2>${esc(R.foodTitle)}</h2><p>Food is a big part of the journey. Here are the dishes worth saving room for.</p></div>
<div class="rj-fgrid">${R.food.map(([im, h, p], i) => `<article class="rj-f reveal"><div class="rj-plate">${pic(im) || `<span aria-hidden="true">${IC.food}</span>`}</div><h3>${esc(h)}</h3><p>${esc(p)}</p></article>`).join('')}</div>
</div></section>

${gallery(R.gallery, 'Rajasthan in frames', 'rj-galsec')}
<div class="rj-border" aria-hidden="true"></div>
${enquiryBlock('enquire', R.enquiry, { h: 'Your royal road <span class="hl">starts here</span>', p: 'Send us your details and our team will share the full plan, stays and price for the Rajasthan Royal Explorer.', chips: [R.datesDisplay, R.duration, 'Jaipur · Jodhpur · Jaisalmer'] })}
${waBand('Questions about Rajasthan?', 'Ask us about dates, travel from Hyderabad, or the desert camp night.', R.whatsapp, 'rj-waband')}
</div>`));
}
