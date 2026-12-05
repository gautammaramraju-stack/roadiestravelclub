(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // header: solid after scrolling
  const header = $('.site-header');
  const onScroll = () => header && header.classList.toggle('solid', window.scrollY > 40);
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });

  // mobile menu
  const burger = $('.burger');
  if (burger) {
    burger.addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      burger.setAttribute('aria-expanded', open);
    });
    $$('.menu a').forEach(a => a.addEventListener('click', () => { document.body.classList.remove('nav-open'); burger.setAttribute('aria-expanded', 'false'); }));
  }

  // hero video: portrait on phones, landscape on desktop; respect data-saver / reduced motion
  const hv = $('.hero-video');
  if (hv) {
    const mobile = window.matchMedia('(max-width: 768px), (orientation: portrait)').matches;
    const saveData = navigator.connection && navigator.connection.saveData;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (mobile && hv.dataset.posterMobile) hv.poster = hv.dataset.posterMobile;
    if (!saveData && !reduce) {
      const big = !mobile && hv.dataset.desktop4k && (window.innerWidth * (window.devicePixelRatio || 1) >= 2400) && !(navigator.connection && /2g|3g/.test(navigator.connection.effectiveType || ''));
      hv.src = mobile ? hv.dataset.mobile : (big ? hv.dataset.desktop4k : hv.dataset.desktop);
      hv.play().catch(() => {});
    }
  }

  // hero music: browsers block sound until the visitor interacts, so it starts on the first tap/click/key
  // anywhere (unless they switched it off before) and can be toggled with the sound button.
  const ha = $('#hero-audio'), sb = $('#sound-btn');
  let musicOn = false, userMuted = false;
  try { userMuted = localStorage.getItem('rtc_music') === 'off'; } catch {}
  const setMusic = on => {
    if (!ha) return;
    musicOn = on;
    if (on) { ha.volume = 0.6; ha.play().catch(() => { musicOn = false; paint(); }); } else ha.pause();
    paint();
  };
  const paint = () => { if (!sb) return; sb.classList.toggle('on', musicOn); sb.setAttribute('aria-pressed', musicOn); sb.setAttribute('aria-label', musicOn ? 'Mute music' : 'Play music'); $('.lbl', sb).textContent = musicOn ? 'Sound on' : 'Tap for sound'; };
  if (ha && sb) {
    sb.addEventListener('click', e => { e.stopPropagation(); setMusic(!musicOn); try { localStorage.setItem('rtc_music', musicOn ? 'on' : 'off'); } catch {} });
    const first = e => {
      ['pointerdown', 'keydown'].forEach(t => document.removeEventListener(t, first, true));
      if (userMuted || (e.target && e.target.closest && e.target.closest('#sound-btn, .vcard, .phone, .btn[data-video], video, #lightbox'))) return;
      setMusic(true);
    };
    ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, first, true));
    ha.play().then(() => { musicOn = true; paint(); }).catch(() => {});   // works only where the browser allows autoplay with sound
    // pause when the hero is far off screen or the tab is hidden; resume when back
    const hero = $('.hero');
    let heroVisible = true;
    if (hero && 'IntersectionObserver' in window) new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; if (musicOn) heroVisible ? ha.play().catch(() => {}) : ha.pause(); }, { threshold: 0.05 }).observe(hero);
    document.addEventListener('visibilitychange', () => { if (!musicOn) return; document.hidden || !heroVisible ? ha.pause() : ha.play().catch(() => {}); });
  }

  // Kerala trip registration popup: shows shortly after the site opens, once per visit,
  // never again after the visitor registers; not on traveller pages.
  const rp = $('#reg-pop');
  if (rp) {
    document.body.appendChild(rp);   // escape any parent stacking context
    let seen = false, done = false;
    try { seen = sessionStorage.getItem('rtc_reg_seen') === '1'; done = localStorage.getItem('rtc_reg') === 'done'; } catch {}
    const skip = /^\/(login|my-trip|privacy-policy|terms|upcoming-tours|tours\/)/.test(location.pathname) || document.title.startsWith('Page not found');
    let prev = null;
    const close = () => { rp.classList.remove('open'); setTimeout(() => { rp.hidden = true; }, 250); document.body.style.overflow = ''; prev && prev.focus && prev.focus(); };
    window.rtcCloseReg = close;
    const open = () => {
      if (document.querySelector('#lightbox.open')) return;
      prev = document.activeElement; rp.hidden = false; requestAnimationFrame(() => rp.classList.add('open'));
      document.body.style.overflow = 'hidden';
      try { sessionStorage.setItem('rtc_reg_seen', '1'); } catch {}
      setTimeout(() => { const n = $('#rp-name'); if (n && window.matchMedia('(min-width: 769px)').matches) n.focus(); }, 300);
    };
    $('.reg-x', rp).addEventListener('click', close);
    $('.reg-later', rp).addEventListener('click', close);
    rp.addEventListener('click', e => { if (e.target === rp) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && rp.classList.contains('open')) close(); });
    if (!seen && !done && !skip) setTimeout(open, 1500);
  }

  // day-by-day carousel arrows
  const days = $('#days');
  if (days) {
    const step = () => (days.querySelector('.daycard')?.getBoundingClientRect().width || 280) + 18;
    $('.dn-prev')?.addEventListener('click', () => days.scrollBy({ left: -step(), behavior: 'smooth' }));
    $('.dn-next')?.addEventListener('click', () => days.scrollBy({ left: step(), behavior: 'smooth' }));
  }
  // reel previews: silent loops that play only while on screen
  const pvs = $$('video.pv');
  if (pvs.length && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator.connection && navigator.connection.saveData)) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target;
      if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause();
    }), { threshold: 0.35 });
    pvs.forEach(v => io.observe(v));
  }

  // reveal on scroll
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    $$('.reveal').forEach(el => io.observe(el));
  } else $$('.reveal').forEach(el => el.classList.add('in'));

  // video lightbox (videos load only when asked)
  const lb = $('#lightbox'), lv = $('#lb-video'), lt = $('#lb-title');
  let lastFocus = null;
  const closeLb = () => { lv.pause(); lv.removeAttribute('src'); lv.load(); lb.classList.remove('open'); document.body.style.overflow = ''; lastFocus && lastFocus.focus(); if (ha && ha.dataset.resume) { delete ha.dataset.resume; ha.play().catch(() => {}); } };
  $$('.vcard, .phone, .btn[data-video]').forEach(c => c.addEventListener('click', () => {
    lastFocus = c; lt.textContent = c.dataset.title || '';
    if (ha && !ha.paused) { ha.pause(); ha.dataset.resume = '1'; }
    lv.src = c.dataset.video; lb.classList.add('open'); document.body.style.overflow = 'hidden';
    lv.play().catch(() => {}); $('.x', lb).focus();
  }));
  if (lb) {
    $('.x', lb).addEventListener('click', closeLb);
    lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && lb.classList.contains('open')) closeLb(); });
  }

  // gallery filters
  $$('.filters button').forEach(b => b.addEventListener('click', () => {
    $$('.filters button').forEach(x => x.setAttribute('aria-pressed', x === b));
    const f = b.dataset.f;
    $$('.vcard').forEach(c => { c.style.display = f === 'all' || (c.dataset.tags || '').split('|').includes(f) ? '' : 'none'; });
  }));

  // enquiry forms
  const RTC = window.RTC || {};
  const digits = v => (v || '').replace(/\D/g, '');
  const validMobile = v => { const d = digits(v); return /^[6-9]\d{9}$/.test(d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d); };
  const rules = {
    name: v => v.trim().length >= 2 || 'Please enter your full name.',
    mobile: v => validMobile(v) || 'Enter a valid 10-digit Indian mobile number.',
    whatsapp: v => !v.trim() || validMobile(v) || 'Enter a valid 10-digit number, or leave blank.',
    email: v => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Enter a valid email address, or leave blank.',
    city: v => !!v || 'Please choose your departure city.',
    travellers: v => (Number.isInteger(+v) && +v >= 1 && +v <= 50) || 'Enter between 1 and 50 travellers.',
    tour: v => !!v || 'Please choose a tour.',
  };
  $$('.enquiry-form').forEach(form => {
    const t = form.querySelector('[name=t]'); t.value = Date.now();
    const status = form.querySelector('.form-status');
    const btn = form.querySelector('[type=submit]');
    const check = () => {
      let ok = true, first = null;
      Object.entries(rules).forEach(([k, fn]) => {
        const el = form.elements[k]; if (!el) return;
        const r = fn(el.value); const f = el.closest('.field'); const m = f.querySelector('.msg');
        if (r !== true) { ok = false; f.classList.add('err'); m.textContent = r; el.setAttribute('aria-invalid', 'true'); first = first || el; }
        else { f.classList.remove('err'); m.textContent = ''; el.removeAttribute('aria-invalid'); }
      });
      if (first) first.focus();
      return ok;
    };
    form.addEventListener('input', e => { const f = e.target.closest('.field'); if (f && f.classList.contains('err')) { const r = rules[e.target.name] && rules[e.target.name](e.target.value); if (r === true) { f.classList.remove('err'); f.querySelector('.msg').textContent = ''; } } });
    let busy = false;
    form.addEventListener('submit', async e => {
      e.preventDefault(); status.className = 'form-status'; status.textContent = '';
      if (busy || !check()) return;
      busy = true; btn.disabled = true; const label = btn.textContent; btn.textContent = 'Sending…';
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        const r = await fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) {
          status.className = 'form-status ok';
          status.textContent = j.duplicate ? 'We already have your enquiry. Our team will contact you soon.' : 'Thank you! Your enquiry has been received. Our team will contact you soon.';
          form.reset(); t.value = Date.now();
          if (form.classList.contains('reg-form')) { try { localStorage.setItem('rtc_reg', 'done'); } catch {} setTimeout(() => window.rtcCloseReg && window.rtcCloseReg(), 2600); }
        } else { status.className = 'form-status bad'; status.textContent = j.error || 'Sorry, something went wrong. Please try again or chat with us on WhatsApp.'; }
      } catch { status.className = 'form-status bad'; status.textContent = 'Network error. Please try again or chat with us on WhatsApp.'; }
      busy = false; btn.disabled = false; btn.textContent = label;
    });
    const waBtn = form.querySelector('.wa-send');
    if (waBtn && RTC.wa) waBtn.addEventListener('click', () => {
      if (!check()) return;
      const v = k => (form.elements[k] && form.elements[k].value.trim()) || '';
      const msg = `Hello Roadies Travel Club! I am interested in your ${v('tour') || RTC.tour}.\n\nName: ${v('name')}\nMobile: ${v('mobile')}` +
        (v('whatsapp') ? `\nWhatsApp: ${v('whatsapp')}` : '') + (v('email') ? `\nEmail: ${v('email')}` : '') +
        `\nDeparture city: ${v('city')}\nTravellers: ${v('travellers')}` + (v('message') ? `\nMessage: ${v('message')}` : '') + '\n\nPlease share the tour details.';
      window.open(`https://wa.me/${RTC.wa}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    });
  });

  // tour-aware enquiry: [data-tour] buttons and ?tour=<slug> preselect the tour in the page's enquiry form
  const tourSelects = () => $$('.enquiry-form:not(.reg-form) select[name=tour]');
  const pickTour = slug => {
    let hit = false;
    tourSelects().forEach(sel => { const o = [...sel.options].find(x => x.dataset.slug === slug || x.value === slug); if (o) { sel.value = o.value; hit = true; const f = sel.closest('.field'); f && f.classList.remove('err'); } });
    return hit;
  };
  try { const q = new URLSearchParams(location.search).get('tour'); if (q) pickTour(q); } catch {}
  $$('[data-tour]').forEach(b => b.addEventListener('click', e => {
    const form = $('.enquiry-form:not(.reg-form)');
    if (!form || !pickTour(b.dataset.tour)) return;   // no form here: follow the link as normal
    e.preventDefault();
    const sec = form.closest('section') || form;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sec.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    try { history.replaceState(null, '', '?tour=' + encodeURIComponent(b.dataset.tour) + '#' + sec.id); } catch {}
    const n = form.querySelector('[name=name]'); if (n) setTimeout(() => n.focus({ preventScroll: true }), reduce ? 0 : 650);
  }));
  // tour hero videos: no autoplay for reduced-motion / data-saver visitors (the poster stays)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData))
    $$('video.tx-bg').forEach(v => { v.removeAttribute('autoplay'); v.pause(); });

  // ---- traveller login ----
  const lf = $('#login-form');
  if (lf) {
    fetch('/api/me', { credentials: 'same-origin' }).then(r => { if (r.ok) location.replace('/my-trip'); }).catch(() => {});
    lf.addEventListener('submit', async e => {
      e.preventDefault();
      const st = lf.querySelector('.form-status'), btn = lf.querySelector('button');
      st.className = 'form-status'; st.textContent = '';
      btn.disabled = true; btn.textContent = 'Checking…';
      try {
        const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
          body: JSON.stringify({ mobile: lf.mobile.value, pin: lf.pin.value }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) { location.replace('/my-trip'); return; }
        st.className = 'form-status bad'; st.textContent = j.error || 'Login failed. Please try again.';
      } catch { st.className = 'form-status bad'; st.textContent = 'Network error. Please try again.'; }
      btn.disabled = false; btn.textContent = 'Log in';
    });
  }
  // ---- my trip ----
  if ($('#status-card')) {
    const FLOW = ['Booking confirmed', 'Payment received', 'Trip starting soon', 'On the trip', 'Trip completed'];
    fetch('/api/me', { credentials: 'same-origin' }).then(async r => {
      if (r.status === 401) { location.replace('/login'); return; }
      const { booking: b } = await r.json();
      $('#t-hello').textContent = 'Hi ' + (b.name || 'traveller').split(' ')[0] + '!';
      $('#t-tour').textContent = b.tour || '';
      $('#t-status').textContent = b.status;
      $('#t-city').textContent = b.city || '—';
      $('#t-trav').textContent = b.travellers || 1;
      if (b.payment) $('#t-pay').textContent = b.payment; else $('#t-pay-w').hidden = true;
      if (b.teamMessage) { const m = $('#t-msg'); m.hidden = false; m.innerHTML = '<small>Message from your trip team</small>'; m.appendChild(document.createTextNode(b.teamMessage)); }
      let cur = FLOW.indexOf(b.status); if (b.status === 'Payment pending') cur = 0;
      $('#t-steps').innerHTML = b.status === 'Cancelled' ? '<li class="cancel">This booking is cancelled. Contact us for help.</li>' :
        FLOW.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"><span></span>${s}</li>`).join('');
      const R = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
      const D = d => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      const E = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      if (b.packageAmount) { $('#t-pay').textContent = b.balance > 0 ? R(b.paid) + ' paid · ' + R(b.balance) + ' due' : 'Fully paid'; $('#t-pay-w').hidden = false; }
      const bal = b.balance;
      $('#pay-sum').innerHTML = `<div><small>Package amount</small><b>${b.packageAmount ? R(b.packageAmount) : 'To be confirmed'}</b></div><div><small>Paid so far</small><b>${R(b.paid)}</b></div>` +
        `<div class="${bal > 0 ? 'due' : bal != null ? 'clear' : ''}"><small>Balance</small><b>${bal == null ? '—' : bal > 0 ? R(bal) : 'Fully paid ✓'}</b></div>`;
      const ps = b.payments || [];
      $('#pay-list').innerHTML = ps.length ? '<table><tr><th>Date</th><th>Payment</th><th>Paid by</th><th>Reference</th><th class="n">Amount</th></tr>' +
        ps.map(p => `<tr><td>${D(p.date)}</td><td>${E(p.kind)}</td><td>${E(p.mode)}</td><td>${E(p.ref) || '—'}</td><td class="n"><b>${p.kind === 'Refund' ? '−' : ''}${R(p.amount)}</b></td></tr>`).join('') + '</table>'
        : '<p class="muted">No payments recorded yet.</p>';
      $('#status-card').hidden = false;
      payOnline(b, R, E);
    }).catch(() => {});
    // ---- pay the balance online (Razorpay). Amount is decided by the server; shown only when payments are switched on.
    function loadRzp() {
      return window.Razorpay ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    }
    async function payOnline(b, R, E) {
      const box = $('#pay-online'); if (!box) return;
      let cfg = null;
      try { const r = await fetch('/api/pay-balance', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) cfg = await r.json(); } catch {}
      if (!cfg || !cfg.enabled) { box.hidden = true; return; }
      const note = $('#pay-note');
      if (note) note.textContent = 'Pay your balance securely online with Razorpay (UPI, cards, net banking or wallets), or pay our team by cash, PhonePe / Google Pay or bank transfer. Every payment appears here once it is confirmed.';
      if (!(cfg.balance > 0)) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = `<div class="po-text"><small>Balance due</small><b>${R(cfg.balance)}</b><span>Secure payment by Razorpay · UPI · Cards · Net banking</span></div><button type="button" class="btn btn-primary" id="po-btn">Pay ${R(cfg.balance)} online</button><p class="po-msg" id="po-msg" role="status"></p>`;
      const btn = $('#po-btn'), msg = $('#po-msg');
      const say = (t, cls) => { msg.textContent = t; msg.className = 'po-msg ' + (cls || ''); };
      btn.addEventListener('click', async () => {
        btn.disabled = true; say('Starting secure payment…');
        try {
          await loadRzp();
          const r = await fetch('/api/pay-balance', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
          const o = await r.json().catch(() => ({}));
          if (!r.ok) { say(o.error || 'Could not start the payment.', 'err'); btn.disabled = false; return; }
          const rz = new window.Razorpay({
            key: o.keyId, order_id: o.orderId, amount: o.amount, currency: o.currency, name: 'Roadies Travel Club',
            description: ('Balance payment · ' + (o.tour || 'Trip')).slice(0, 255), image: location.origin + '/media/img/logo.webp',
            prefill: { name: o.name, email: o.email, contact: '+91' + o.mobile }, notes: { kind: 'balance', mobile: o.mobile },
            theme: { color: '#FF8A00' },
            modal: { ondismiss: () => { say('Payment cancelled. You can try again any time.'); btn.disabled = false; } },
            handler: async resp => {
              say('Confirming your payment…');
              const v = await fetch('/api/pay-balance-verify', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(resp) }).catch(() => null);
              const j = v ? await v.json().catch(() => ({})) : {};
              if (v && v.ok) { say('Payment received. Thank you! Updating your account…', 'ok'); setTimeout(() => location.reload(), 1500); }
              else { say(j.error || 'We could not confirm the payment yet. If money was debited, it will appear here automatically within a few minutes.', 'err'); btn.disabled = false; }
            },
          });
          rz.on('payment.failed', e => { say('Payment failed: ' + ((e && e.error && e.error.description) || 'please try again') + '. No money was taken for this attempt.', 'err'); btn.disabled = false; });
          rz.open();
        } catch { say('Could not load the payment window. Check your internet and try again.', 'err'); btn.disabled = false; }
      });
    }
    $('#logout').addEventListener('click', async () => { await fetch('/api/login', { method: 'DELETE', credentials: 'same-origin' }); location.replace('/login'); });
  }
})();
