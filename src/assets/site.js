(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // header: solid after scrolling (rAF-throttled, class flips only when the state changes)
  const header = $('.site-header');
  let solid = null, ticking = false;
  const onScroll = () => { ticking = false; const s = window.scrollY > 40; if (header && s !== solid) { solid = s; header.classList.toggle('solid', s); } };
  onScroll(); window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  // mobile menu (drawer): Esc / backdrop / link / swipe-right / browser Back close it; focus trapped while open
  const burger = $('.burger'), menu = $('#menu') || $('.menu');
  if (burger && menu) {
    const body = document.body, root = document.documentElement;
    const isOpen = () => body.classList.contains('nav-open');
    const drawerMode = () => getComputedStyle(burger).display !== 'none';
    const focusables = () => [burger, ...$$('a[href],button:not([disabled])', menu)];
    let pushed = false, pendingHref = null;
    try { if (history.state && history.state.uxNav) history.replaceState(null, ''); } catch {}
    const setOpen = open => {
      if (open === isOpen()) return;
      if (open) { const sbw = window.innerWidth - root.clientWidth; root.style.setProperty('--ux-sbw', sbw > 0 ? sbw + 'px' : '0px'); }
      body.classList.toggle('nav-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (!open) root.style.removeProperty('--ux-sbw');
    };
    const open = () => {
      setOpen(true);
      try { history.pushState({ uxNav: 1 }, ''); pushed = true; } catch { pushed = false; }
      const first = $('a[href]', menu); first && setTimeout(() => first.focus({ preventScroll: true }), 30);
    };
    // every UI close goes through history.back() so the pushed entry is consumed; popstate does the actual close
    const close = (opts = {}) => {
      if (!isOpen()) return;
      pendingHref = opts.href || null;
      if (pushed) { pushed = false; history.back(); }
      else finish();
      if (opts.focus !== false && !pendingHref) burger.focus({ preventScroll: true });
    };
    const finish = () => {
      setOpen(false);
      if (pendingHref) { const h = pendingHref; pendingHref = null; location.href = h; }
    };
    window.addEventListener('popstate', () => { if (isOpen()) { pushed = false; finish(); } });
    window.addEventListener('pageshow', e => { if (e.persisted && isOpen()) { pushed = false; setOpen(false); } });
    burger.addEventListener('click', () => isOpen() ? close() : open());
    menu.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || !isOpen()) return;
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) { close({ focus: false }); return; }
      e.preventDefault(); close({ href: a.href });
    });
    // backdrop tap: anything outside the drawer + burger closes it (and never activates what's underneath)
    document.addEventListener('click', e => {
      if (!isOpen() || menu.contains(e.target) || burger.contains(e.target)) return;
      e.preventDefault(); e.stopPropagation(); close();
    }, true);
    document.addEventListener('keydown', e => {
      if (!isOpen()) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = focusables(), i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    });
    // swipe right on the drawer closes it
    let sx = 0, sy = 0, tracking = false;
    menu.addEventListener('touchstart', e => { if (!isOpen() || e.touches.length !== 1) return; tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    menu.addEventListener('touchend', e => {
      if (!tracking) return; tracking = false;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (dx > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) close({ focus: false });
    }, { passive: true });
    menu.addEventListener('touchcancel', () => { tracking = false; }, { passive: true });
    // resized to desktop while open: drop the drawer state
    window.addEventListener('resize', () => { if (isOpen() && !drawerMode()) close({ focus: false }); }, { passive: true });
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
    // gentle timing: after the visitor scrolls past the hero or spends 8s on the page (never during first paint or while typing)
    if (!seen && !done && !skip) {
      let fired = false;
      const go = () => {
        if (fired) return;
        const a = document.activeElement;
        if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { setTimeout(go, 4000); return; }
        fired = true; removeEventListener('scroll', onScroll); open();
      };
      const onScroll = () => { if (scrollY > innerHeight * 0.9) go(); };
      addEventListener('scroll', onScroll, { passive: true });
      // the timed opening waits for the visitor's first interaction, so the popup never competes with the page's first load
      let armed = false;
      const arm = () => { if (armed) return; armed = true; setTimeout(go, 6000); ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(t => removeEventListener(t, arm)); };
      ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(t => addEventListener(t, arm, { passive: true, once: true }));
    }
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

  // reveal on scroll: subtle, once. Hidden state only exists under html.ux-rv (set here), so content
  // stays visible if JS fails; items already on screen at load are shown without animating.
  const rv = $$('.reveal');
  if (rv.length && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const vh = window.innerHeight;
    rv.forEach(el => { const r = el.getBoundingClientRect(); if (r.top < vh && r.bottom > 0) el.classList.add('in'); });
    document.documentElement.classList.add('ux-rv');
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    rv.forEach(el => { if (!el.classList.contains('in')) io.observe(el); });
  } else rv.forEach(el => el.classList.add('in'));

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
    const UXB = () => (window.RTCUX && window.RTCUX.btn) || null;
    // validate one control; returns true/false and paints field state (error msg / valid tick)
    const vField = el => {
      const fn = rules[el.name]; const f = el.closest('.field'); if (!fn || !f) return true;
      const r = fn(el.value); const m = f.querySelector('.msg');
      if (r !== true) { f.classList.add('err'); f.classList.remove('ok'); if (m) m.textContent = r; el.setAttribute('aria-invalid', 'true'); return false; }
      f.classList.remove('err'); if (m) m.textContent = ''; el.removeAttribute('aria-invalid');
      f.classList.toggle('ok', !!String(el.value).trim()); return true;
    };
    const check = (focus = true) => {
      let first = null, n = 0;
      Object.keys(rules).forEach(k => { const el = form.elements[k]; if (!el || el.closest('[hidden]')) return; if (!vField(el)) { n++; first = first || el; } });
      if (first && focus) {
        status.className = 'form-status bad'; status.textContent = n === 1 ? 'Please fix the highlighted field.' : `Please fix the ${n} highlighted fields.`;
        first.focus();
      }
      return !first;
    };
    // inline validation: on blur once touched, live on input after the first error
    form.addEventListener('focusout', e => { const el = e.target; if (rules[el.name] && (el.value !== '' || el.dataset.touched)) vField(el); });
    form.addEventListener('input', e => { const el = e.target; if (!rules[el.name]) return; el.dataset.touched = '1'; const f = el.closest('.field'); if (f && (f.classList.contains('err') || f.classList.contains('ok'))) vField(el); if (status.classList.contains('bad') && !form.querySelector('.field.err')) { status.className = 'form-status'; status.textContent = ''; } });
    form.addEventListener('change', e => { if (e.target.tagName === 'SELECT' && rules[e.target.name]) vField(e.target); });
    let busy = false;
    const setBusy = on => {
      busy = on; const b = UXB();
      if (b && b.loading) { try { b.loading(btn, on); } catch {} }
      btn.disabled = on; btn.setAttribute('aria-busy', on ? 'true' : 'false');
      if (!b || !b.loading) { if (on) { btn.dataset.label = btn.textContent; btn.textContent = 'Sending…'; } else if (btn.dataset.label) btn.textContent = btn.dataset.label; }
      form.classList.toggle('is-sending', on);
    };
    const fail = msg => {
      status.className = 'form-status bad'; status.textContent = msg + ' ';
      const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'ux-retry'; retry.textContent = 'Try again';
      retry.addEventListener('click', () => form.requestSubmit ? form.requestSubmit(btn) : btn.click());
      status.appendChild(retry);
      const b = UXB(); if (b && b.error) { try { b.error(btn, 'Not sent'); } catch {} }
      form.dispatchEvent(new CustomEvent('rtc:enquiry-failed', { bubbles: true }));
    };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      status.className = 'form-status'; status.textContent = '';
      if (!check()) return;
      setBusy(true);
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        const r = await fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const j = await r.json().catch(() => ({}));
        setBusy(false);
        if (r.ok) {
          status.className = 'form-status ok';
          status.textContent = j.duplicate ? 'We already have your enquiry — our team will contact you shortly.' : 'Thanks — our team will contact you shortly.';
          form.reset(); t.value = Date.now();
          form.querySelectorAll('.field.ok,.field.err').forEach(f => f.classList.remove('ok', 'err'));
          form.querySelectorAll('[data-touched]').forEach(el => delete el.dataset.touched);
          const b = UXB(); if (b && b.success) { try { b.success(btn, 'Sent'); } catch {} }
          form.dispatchEvent(new CustomEvent('rtc:enquiry-sent', { bubbles: true }));
          if (!form.classList.contains('reg-form')) status.focus && (status.tabIndex = -1, status.focus({ preventScroll: true }), status.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
          if (form.classList.contains('reg-form')) { try { localStorage.setItem('rtc_reg', 'done'); } catch {} setTimeout(() => window.rtcCloseReg && window.rtcCloseReg(), 2600); }
        } else fail(j.error || 'Sorry, something went wrong. Please try again or chat with us on WhatsApp.');
      } catch { setBusy(false); fail('Network error — please check your connection, or chat with us on WhatsApp.'); }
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
    // inline validation: digits only, clear per-field messages, numeric keyboards on mobile
    lf.noValidate = true;
    lf.mobile.setAttribute('inputmode', 'tel'); lf.pin.setAttribute('inputmode', 'numeric'); lf.pin.setAttribute('pattern', '[0-9]*');
    const lst = lf.querySelector('.form-status');
    if (lst) { lst.setAttribute('role', 'alert'); lst.setAttribute('aria-live', 'assertive'); }
    const lmob = v => { let d = String(v).replace(/\D/g, ''); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d[0] === '0') d = d.slice(1); return d; };
    const lerr = (el, msg) => {
      const id = el.id + '-err'; let m = document.getElementById(id);
      if (!msg) { if (m) m.remove(); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); return; }
      if (!m) { m = document.createElement('small'); m.id = id; m.className = 'field-err'; m.style.cssText = 'display:block;color:#d93025;font-weight:600;margin-top:.3rem;font-size:.82rem'; el.insertAdjacentElement('afterend', m); }
      m.textContent = msg; el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', id);
    };
    const lcheck = (el, final) => {
      if (el === lf.mobile) { const d = lmob(el.value); lerr(el, !d && final ? 'Enter your mobile number.' : d && (final || d.length >= 10) && !/^[6-9]\d{9}$/.test(d) ? 'Enter a valid 10-digit Indian mobile number.' : ''); return /^[6-9]\d{9}$/.test(d); }
      const v = el.value.trim(); lerr(el, !v && final ? 'Enter your trip PIN.' : v && (final || v.length >= 6) && !/^\d{6}$/.test(v) ? 'The trip PIN is 6 digits.' : ''); return /^\d{6}$/.test(v);
    };
    lf.pin.addEventListener('input', () => { const c = lf.pin.value.replace(/\D/g, '').slice(0, 6); if (c !== lf.pin.value) lf.pin.value = c; });
    [lf.mobile, lf.pin].forEach(el => { el.addEventListener('blur', () => el.value && lcheck(el, true)); el.addEventListener('input', () => { if (el.getAttribute('aria-invalid')) lcheck(el, false); if (lst && lst.classList.contains('bad')) { lst.textContent = ''; lst.className = 'form-status'; } }); });
    lf.addEventListener('submit', async e => {
      e.preventDefault();
      const st = lf.querySelector('.form-status'), btn = lf.querySelector('button');
      if (btn.disabled) return;
      const okM = lcheck(lf.mobile, true), okP = lcheck(lf.pin, true);
      if (!okM || !okP) { (okM ? lf.pin : lf.mobile).focus(); return; }
      st.className = 'form-status'; st.textContent = '';
      btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Checking…';
      try {
        const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
          body: JSON.stringify({ mobile: lf.mobile.value, pin: lf.pin.value }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) { btn.textContent = 'Opening your trip…'; location.replace('/my-trip'); return; }
        st.className = 'form-status bad';
        st.textContent = j.error || (r.status === 401 ? 'That mobile number and PIN do not match. Check the PIN from your trip team and try again.' : r.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : 'Login failed. Please try again.');
        if (r.status === 401 || r.status === 400) { lf.pin.value = ''; lf.pin.setAttribute('aria-invalid', 'true'); lf.pin.focus(); }
      } catch { st.className = 'form-status bad'; st.textContent = 'Could not reach the server. Check your internet connection and try again.'; }
      btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = 'Log in';
    });
  }
  // ---- my trip ----
  if ($('#status-card')) {
    const FLOW = ['Booking confirmed', 'Payment received', 'Trip starting soon', 'On the trip', 'Trip completed'];
    // skeleton while /api/me loads; retry card if it fails
    if (!document.getElementById('mt-ux-css')) document.head.insertAdjacentHTML('beforeend', '<style id="mt-ux-css">.mt-sk{display:block;height:.9em;border-radius:6px;margin:.55rem 0;background:linear-gradient(90deg,rgba(127,127,127,.12) 25%,rgba(127,127,127,.24) 37%,rgba(127,127,127,.12) 63%);background-size:400% 100%;animation:mtsk 1.3s ease infinite}@keyframes mtsk{0%{background-position:100% 50%}100%{background-position:0 50%}}@media (prefers-reduced-motion:reduce){.mt-sk{animation:none}}#po-btn[aria-busy=true]{cursor:progress;opacity:.8}</style>');
    const sc = $('#status-card');
    const skelBox = document.createElement('div'); skelBox.className = 'status-card'; skelBox.id = 'mt-skel'; skelBox.setAttribute('aria-busy', 'true'); skelBox.setAttribute('aria-label', 'Loading your trip');
    sc.insertAdjacentElement('beforebegin', skelBox);
    const skelOn = () => { skelBox.innerHTML = '<div style="width:100%"><span class="mt-sk" style="width:30%"></span><span class="mt-sk" style="width:55%;height:1.4em"></span><span class="mt-sk" style="width:85%"></span><span class="mt-sk" style="width:70%"></span></div>'; skelBox.hidden = false;
      if ($('#pay-sum')) $('#pay-sum').innerHTML = '<div><span class="mt-sk" style="width:60%"></span><span class="mt-sk" style="width:80%"></span></div><div><span class="mt-sk" style="width:60%"></span><span class="mt-sk" style="width:80%"></span></div><div><span class="mt-sk" style="width:60%"></span><span class="mt-sk" style="width:80%"></span></div>';
      if ($('#pay-list')) $('#pay-list').innerHTML = '<span class="mt-sk" style="width:100%"></span><span class="mt-sk" style="width:90%"></span>'; };
    const loadMe = () => { skelOn(); return fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' }).then(async r => {
      if (r.status === 401) { location.replace('/login'); return; }
      if (!r.ok) throw new Error('bad');
      const { booking: b } = await r.json();
      skelBox.hidden = true;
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
    }).catch(() => {
      skelBox.removeAttribute('aria-busy');
      skelBox.innerHTML = '<div role="alert" style="width:100%"><b>We could not load your trip.</b><p class="muted" style="margin:.4rem 0 .8rem">Check your internet connection and try again.</p><button type="button" class="btn btn-primary" id="mt-retry">Try again</button></div>';
      if ($('#pay-sum')) $('#pay-sum').innerHTML = ''; if ($('#pay-list')) $('#pay-list').innerHTML = '';
      $('#mt-retry').addEventListener('click', e => { e.currentTarget.disabled = true; e.currentTarget.textContent = 'Loading…'; skelBox.setAttribute('aria-busy', 'true'); loadMe(); });
    }); };
    loadMe();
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
      const label = btn.textContent;
      new MutationObserver(() => { const on = btn.disabled; btn.setAttribute('aria-busy', String(on)); const want = on ? 'Please wait…' : label; if (btn.textContent !== want) btn.textContent = want; }).observe(btn, { attributes: true, attributeFilter: ['disabled'] });
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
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
