// Roadies Travel Club — online booking: form, cart, checkout (Razorpay), confirmation
(() => {
  const B = window.RTC_BOOK || {};
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const R = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const tourOf = id => (B.tours || []).find(t => t.id === id);
  const normMobile = v => { let d = String(v || '').replace(/\D/g, ''); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d.startsWith('0')) d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : null; };
  const normReg = v => String(v || '').toUpperCase().replace(/[\s.\-_/]+/g, '');
  const regOk = v => { const r = normReg(v); return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(r) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(r); };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9-]/g, '');
  const waLink = msg => B.wa ? `https://wa.me/${B.wa}?text=${encodeURIComponent(msg)}` : '/contact-us';
  const UXB = window.RTCUX && window.RTCUX.btn;
  const btnLoad = (b, txt) => { b.disabled = true; b.setAttribute('aria-busy', 'true'); b.dataset.old = b.dataset.old || b.textContent; if (UXB && UXB.loading) { try { UXB.loading(b, txt); return; } catch {} } b.textContent = txt; };
  const btnReset = b => { b.disabled = false; b.removeAttribute('aria-busy'); if (UXB && UXB.error) { try { UXB.error(b); } catch {} } if (b.dataset.old) b.textContent = b.dataset.old; delete b.dataset.old; };
  const PAID = ['Payment Successful', 'Booking Confirmed', 'Refund Pending', 'Refunded'];
  const PAYABLE = ['Awaiting Payment', 'Payment Failed'];
  const tagCls = s => PAID.includes(s) ? 'ok' : s === 'Payment Failed' || s === 'Booking Cancelled' ? 'bad' : 'wait';

  // ---------- cart storage ----------
  const cart = {
    all() { try { return JSON.parse(localStorage.getItem('rtc_cart') || '[]'); } catch { return []; } },
    save(list) { try { localStorage.setItem('rtc_cart', JSON.stringify(list)); } catch {} },
    get(id) { return this.all().find(x => x.id === id); },
    upsert(item) { const l = this.all(); const i = l.findIndex(x => x.id === item.id); i >= 0 ? (l[i] = item) : l.push(item); this.save(l); },
    remove(id) { this.save(this.all().filter(x => x.id !== id)); },
  };
  const api = async (url, body) => {
    const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, j };
  };
  async function sync(item) {
    if (!item.ref || !item.mobile) return item;
    const r = await api(`/api/booking-status?ref=${encodeURIComponent(item.ref)}&m=${item.mobile.slice(-4)}`).catch(() => null);
    if (r && r.ok && r.j.booking) { const b = r.j.booking; Object.assign(item, { status: b.status, amount: b.amount, pricing: b.pricing, paymentId: b.paymentId }); cart.upsert(item); }
    return item;
  }

  // ---------- booking form ----------
  const form = $('#bk-form');
  const DRAFT = 'rtc_book_draft';
  if (form) {
    const F = n => form.elements[n];
    const tourSel = F('tourId');
    const params = new URLSearchParams(location.search);
    let editing = params.get('edit') ? cart.get(params.get('edit')) : null;
    if (editing && PAID.includes(editing.status)) editing = null;
    const fill = (it, withVehicle) => {
      ['name', 'mobile', 'whatsapp', 'email', 'city', 'travellers', ...(withVehicle ? ['make', 'model', 'reg', 'requirements'] : [])].forEach(k => { if (it[k] != null && F(k)) F(k).value = it[k]; });
      if (withVehicle) { $$('input[name=fuel]', form).forEach(r => r.checked = r.value === it.fuel); F('premiumEquivalent').checked = !!it.premiumEquivalent; if (it.tourId) tourSel.value = it.tourId; }
    };
    if (editing) {
      fill(editing, true);
      $('#bk-submit').textContent = 'Update cart';
      setTimeout(() => $('#book').scrollIntoView({ behavior: 'smooth' }), 200);
    } else {
      const last = cart.all().slice(-1)[0]; if (last) fill(last, false);
      let dr = null; try { dr = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch {}
      if (dr && dr.t > Date.now() - 7 * 864e5) {
        fill(dr, true);
        const n = document.createElement('p'); n.className = 'bk-draft'; n.innerHTML = 'We restored the details you entered earlier. <button type="button">Clear form</button>';
        $('.bk-actions', form).after(n);
        n.querySelector('button').addEventListener('click', () => { try { localStorage.removeItem(DRAFT); } catch {} form.reset(); $$('.field.err', form).forEach(f => f.classList.remove('err')); $$('.msg', form).forEach(m => m.textContent = ''); n.remove(); vehicleCheck(); preview(); });
      }
    }
    const saveDraft = () => { if (editing) return; const d = Object.fromEntries(new FormData(form)); delete d.company; d.premiumEquivalent = F('premiumEquivalent').checked; d.t = Date.now(); try { localStorage.setItem(DRAFT, JSON.stringify(d)); } catch {} };
    $$('[data-book]').forEach(a => a.addEventListener('click', () => { tourSel.value = a.dataset.book; preview(); }));

    const setMsg = (name, msg) => {
      const el = name === 'fuel' ? $('#bf-fuel-msg') : F(name)?.closest?.('.field')?.querySelector('.msg');
      const fld = name === 'fuel' ? $('#bf-fuel-msg').closest('.field') : F(name)?.closest?.('.field');
      if (el) el.textContent = msg || ''; if (fld) fld.classList.toggle('err', !!msg);
    };
    let elig = { status: 'missing' }, busy = false;
    function vehicleCheck() {
      elig = B.classifyVehicle(F('make').value, F('model').value, B.rules || {});
      const box = $('#bk-vstat'), prem = $('#bk-premium');
      const hasModel = F('model').value.trim().length > 0;
      prem.hidden = !(hasModel && elig.status === 'unknown');
      if (!hasModel || elig.status === 'missing') { box.hidden = true; return; }
      box.hidden = false;
      box.className = 'bk-vstat ' + (elig.status === 'ok' ? 'ok' : elig.status === 'unknown' ? 'warn' : 'bad');
      box.textContent = elig.status === 'ok' ? '✓ Eligible SUV for this convoy.' : elig.reason;
    }
    function preview() {
      const t = tourOf(tourSel.value); const city = F('city').value; const fuel = (form.querySelector('input[name=fuel]:checked') || {}).value;
      const base = t && city && fuel ? t.pricing[city]?.[fuel] : null;
      const add = (t?.additionalCharges || []).filter(a => a.amount > 0);
      $('#pv-base').textContent = base ? R(base) : 'Choose city & fuel';
      $('#pv-add').hidden = !add.length;
      $('#pv-add').innerHTML = add.map(a => `<small>${E(a.label)}</small><b>${R(a.amount)}</b>`).join('');
      $('#pv-total').textContent = base ? R(base + add.reduce((s, a) => s + a.amount, 0)) : '—';
    }
    const check = (k, d) => {
      const t = tourOf(d.tourId);
      switch (k) {
        case 'name': return (d.name || '').trim().length < 2 ? 'Please enter your full name.' : '';
        case 'mobile': return !normMobile(d.mobile) ? 'Enter a valid 10-digit Indian mobile number.' : '';
        case 'whatsapp': return d.whatsapp && !normMobile(d.whatsapp) ? 'Enter a valid WhatsApp number or leave it blank.' : '';
        case 'email': return !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((d.email || '').trim()) ? 'Enter a valid email address.' : '';
        case 'city': return !t || !t.cities.includes(d.city) ? 'Please choose your starting city.' : '';
        case 'travellers': { const tv = Number(d.travellers); const mx = t?.maxTravellersPerVehicle || 8; return !Number.isInteger(tv) || tv < 1 || tv > mx ? `Enter between 1 and ${mx} travellers.` : ''; }
        case 'make': return (d.make || '').trim().length < 2 ? 'Enter the vehicle manufacturer.' : '';
        case 'model': return !(d.model || '').trim() ? 'Enter the vehicle model.' : ['ev', 'auto', 'hatchback'].includes(elig.status) ? elig.reason : '';
        case 'reg': return !regOk(d.reg) ? 'Enter a valid registration number, e.g. TS 09 AB 1234.' : '';
        case 'fuel': return !d.fuel ? 'Choose Petrol or Diesel.' : '';
      }
      return '';
    };
    const FIELDS = ['name', 'mobile', 'whatsapp', 'email', 'city', 'travellers', 'make', 'model', 'reg', 'fuel'];
    const formData = () => { const d = Object.fromEntries(new FormData(form)); d.premiumEquivalent = F('premiumEquivalent').checked; d.fuel = (form.querySelector('input[name=fuel]:checked') || {}).value || ''; return d; };
    form.addEventListener('input', e => { if (['make', 'model'].includes(e.target.name)) vehicleCheck(); preview(); if (e.target.name) setMsg(e.target.name, ''); saveDraft(); });
    form.addEventListener('change', e => { preview(); saveDraft(); if (e.target.name === 'fuel') setMsg('fuel', ''); });
    // validate on blur only once the customer has typed something (no nagging on simple tab-through)
    form.addEventListener('focusout', e => { const k = e.target.name; if (!FIELDS.includes(k) || k === 'fuel') return; if (!e.target.value && !e.target.closest('.field.err') && k !== 'city') return; if (k === 'city' && !e.target.value) return; setMsg(k, check(k, formData())); });
    vehicleCheck(); preview();

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const st = $('.form-status', form); st.className = 'form-status'; st.textContent = '';
      if (busy) return;
      const d = formData();
      const t = tourOf(d.tourId);
      const tv = Number(d.travellers);
      const errs = {};
      FIELDS.forEach(k => { const m = check(k, d); if (m) errs[k] = m; });
      FIELDS.forEach(k => setMsg(k, errs[k]));
      if (!errs.model && elig.status === 'unknown' && !d.premiumEquivalent) { errs.premium = 1; st.className = 'form-status bad'; st.textContent = 'Please tick the box to confirm your vehicle is a premium SUV equivalent.'; }
      const dup = cart.all().find(x => x.tourId === d.tourId && normReg(x.reg) === normReg(d.reg) && (!editing || x.id !== editing.id));
      if (dup && !errs.reg) { errs.reg = 'This vehicle is already in your cart for this tour.'; setMsg('reg', errs.reg); }
      if (Object.keys(errs).length) { if (!errs.premium || Object.keys(errs).length > 1) { st.className = 'form-status bad'; st.textContent = st.textContent || 'Please fix the highlighted fields.'; } const first = form.querySelector('.field.err input,.field.err select') || F('premiumEquivalent'); first.focus({ preventScroll: true }); first.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }

      const id = editing ? editing.id : uid();
      const btn = $('#bk-submit'); busy = true; btnLoad(btn, editing ? 'Updating…' : 'Adding to cart…');
      let okNav = false;
      try {
        const r = await api('/api/booking-create', { ...d, idempotencyKey: id });
        if (!r.ok) {
          if (r.j.errors) Object.entries(r.j.errors).forEach(([k, m]) => setMsg(k, m));
          st.className = 'form-status bad'; st.textContent = r.j.error || 'Could not add to cart. Please try again.'; return;
        }
        const mobile = normMobile(d.mobile);
        cart.upsert({ id, ref: r.j.ref, tourId: d.tourId, tourName: t.name, dates: t.dates, name: d.name.trim(), mobile, whatsapp: d.whatsapp, email: d.email.trim(),
          city: d.city, travellers: tv, make: d.make.trim(), model: d.model.trim(), reg: d.reg.trim().toUpperCase(), fuel: d.fuel, requirements: d.requirements || '',
          premiumEquivalent: d.premiumEquivalent, amount: r.j.amount, pricing: r.j.pricing, status: r.j.status, addedAt: editing?.addedAt || new Date().toISOString() });
        try { localStorage.removeItem(DRAFT); } catch {}
        okNav = true; if (UXB && UXB.success) { try { UXB.success(btn, 'Added ✓'); } catch {} } else btn.textContent = 'Added ✓';
        location.href = '/cart';
      } catch { st.className = 'form-status bad'; st.textContent = 'Network error. Please check your connection and try again.'; }
      finally { if (!okNav) { busy = false; btnReset(btn); } }
    });
  }

  // ---------- shared summary ----------
  const lines = it => {
    const add = (it.pricing?.additional || []);
    return `<dl class="bk-dl">
<div><dt>Tour</dt><dd>${E(it.tourName)}</dd></div><div><dt>Dates</dt><dd>${E(it.dates || it.tourDates)}</dd></div>
<div><dt>Starting city</dt><dd>${E(it.city || it.startCity)}</dd></div><div><dt>Travellers</dt><dd>${E(it.travellers)}</dd></div>
<div><dt>Vehicle</dt><dd>${E((it.make || it.vehicle?.make) + ' ' + (it.model || it.vehicle?.model))} · ${E(it.reg || it.vehicle?.reg)}</dd></div><div><dt>Fuel</dt><dd>${E(it.fuel || it.vehicle?.fuel)}</dd></div>
<div><dt>Vehicle participation charge</dt><dd>${R(it.pricing?.vehicleCharge ?? it.amount)}</dd></div>
${add.map(a => `<div><dt>${E(a.label)}</dt><dd>${R(a.amount)}</dd></div>`).join('')}
<div class="tot"><dt>Final payable</dt><dd>${R(it.amount)}</dd></div></dl>`;
  };

  // ---------- cart page ----------
  const cartEl = $('#bk-cart');
  async function renderCart() {
    const items = cart.all();
    if (!items.length) { cartEl.innerHTML = `<div class="bk-empty"><p>Your cart is empty.</p><a class="btn btn-sun" href="/book-your-tour">Browse tours</a></div>`; return; }
    const payable = items.filter(x => !PAID.includes(x.status) && x.status !== 'Booking Cancelled');
    cartEl.innerHTML = `<div class="bk-items">${items.map(it => `<article class="bk-item" data-id="${E(it.id)}">
<header><div><h2>${E(it.tourName)}</h2><small>Booking ref ${E(it.ref)}</small></div><span class="bk-tag ${tagCls(it.status)}">${E(it.status || 'Awaiting Payment')}</span></header>
${lines(it)}
<div class="bk-row">${PAID.includes(it.status) ? `<a class="btn btn-ghost-d" href="/booking-confirmed?ref=${encodeURIComponent(it.ref)}&m=${it.mobile.slice(-4)}">View booking</a><button class="bk-link" data-rm type="button">Remove from list</button>`
  : `<a class="btn btn-ghost-d" href="/book-your-tour?edit=${encodeURIComponent(it.id)}#book">Edit</a><button class="bk-link" data-rm type="button">Remove</button>`}</div></article>`).join('')}</div>
<aside class="bk-sum"><h2>Summary</h2><p>${payable.length} vehicle booking${payable.length === 1 ? '' : 's'} to pay</p>
<div class="bk-total"><small>Total payable</small><b>${R(payable.reduce((s, x) => s + (Number(x.amount) || 0), 0))}</b></div>
<p class="bk-fine">Charges are per vehicle and do not change with the number of travellers.</p>
${payable.length ? '<a class="btn btn-sun bk-wide" href="/checkout">Proceed to checkout</a>' : ''}<a class="btn btn-ghost-d bk-wide" href="/book-your-tour">${payable.length ? 'Add another vehicle' : 'Back to tours'}</a><a class="bk-link" href="/book-your-tour">← Back to tours</a></aside>`;
    $$('[data-rm]', cartEl).forEach(b => b.addEventListener('click', () => {
      const art = b.closest('.bk-item'), row = b.closest('.bk-row'), id = art.dataset.id;
      if ($('.bk-confirm', art)) return;
      const c = document.createElement('div'); c.className = 'bk-confirm'; c.setAttribute('role', 'alert');
      c.innerHTML = '<span>Remove this vehicle from your cart?</span><button type="button" data-yes>Yes, remove</button><button type="button" data-no>Keep it</button>';
      row.after(c); row.hidden = true; c.querySelector('[data-no]').focus();
      c.querySelector('[data-no]').addEventListener('click', () => { c.remove(); row.hidden = false; b.focus(); });
      c.querySelector('[data-yes]').addEventListener('click', () => { cart.remove(id); renderCart(); const h = $('#bk-cart h2, #bk-cart a'); h && h.focus && h.focus(); });
    }));
  }
  if (cartEl) { renderCart(); Promise.all(cart.all().map(sync)).then(renderCart); }

  // ---------- checkout ----------
  const co = $('#bk-checkout');
  let rzpLoad = null;
  const loadRzp = () => rzpLoad || (rzpLoad = new Promise((ok, no) => {
    if (window.Razorpay) return ok();
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => { rzpLoad = null; no(new Error('load')); }; document.head.appendChild(s);
  }));
  async function renderCheckout() {
    await Promise.all(cart.all().map(sync)).catch(() => {});
    const items = cart.all().filter(x => PAYABLE.includes(x.status || 'Awaiting Payment'));
    if (!items.length) { co.innerHTML = `<div class="bk-empty"><p>Nothing to pay right now.</p><a class="btn btn-sun" href="/cart">Go to cart</a></div>`; return; }
    const cfg = (await api('/api/razorpay-order').catch(() => null))?.j || { enabled: false };
    const pol = $('#bk-policies');
    co.innerHTML = `${cfg.enabled && cfg.mode === 'test' ? '<div class="bk-test" role="alert"><b>TEST MODE — no real money</b> Payments on this page are Razorpay test transactions.</div>' : ''}
${cfg.enabled ? '' : `<div class="bk-note">Online payment will be available soon. You can still confirm your booking now: it is saved as <b>Awaiting Payment</b> and our team will contact you to complete payment.${B.wa ? ` <a href="${waLink('Hello Roadies Travel Club! I would like to complete payment for my booking ' + items.map(i => i.ref).join(', '))}" target="_blank" rel="noopener">Chat on WhatsApp</a>` : ''}</div>`}
<div class="bk-co">${items.map(it => `<article class="bk-item" data-id="${E(it.id)}"><header><div><h2>${E(it.tourName)}</h2><small>Booking ref ${E(it.ref)}</small></div><span class="bk-tag ${tagCls(it.status)}">${E(it.status || 'Awaiting Payment')}</span></header>
<dl class="bk-dl bk-cust"><div><dt>Name</dt><dd>${E(it.name)}</dd></div><div><dt>Mobile</dt><dd>${E(it.mobile)}</dd></div>${it.whatsapp ? `<div><dt>WhatsApp</dt><dd>${E(it.whatsapp)}</dd></div>` : ''}<div><dt>Email</dt><dd>${E(it.email)}</dd></div>${it.requirements ? `<div class="wide"><dt>Special requirements</dt><dd>${E(it.requirements)}</dd></div>` : ''}</dl>
${lines(it)}<a class="bk-link" href="/book-your-tour?edit=${encodeURIComponent(it.id)}#book">Edit details</a></article>`).join('')}</div>
<form class="bk-terms" id="bk-terms" novalidate>
${pol ? `<div class="bk-pol">${pol.innerHTML}</div>` : ''}
<label class="bk-chk"><input type="checkbox" name="terms" required> I have read and accept the <a href="/terms-and-conditions" target="_blank" rel="noopener">Terms &amp; Conditions</a> and acknowledge the cancellation and refund policy that applies to this booking.</label>
<label class="bk-chk"><input type="checkbox" name="confirm" required> I confirm that the customer and vehicle details above are correct.</label>
<p class="bk-fine">Vehicle eligibility is subject to organiser verification. Payments are processed securely by Razorpay; we never see your card or UPI details.</p>
<div class="bk-pay">${items.map(it => `<button class="btn btn-sun" type="submit" data-pay="${E(it.id)}">${cfg.enabled ? `Pay ${R(it.amount)}${items.length > 1 ? ' · ' + E(it.reg) : ''}` : `Confirm booking${items.length > 1 ? ' · ' + E(it.reg) : ''}`}</button>`).join('')}</div>
<div class="form-status" role="status" aria-live="polite"></div></form>`;
    const tf = $('#bk-terms'), st = $('.form-status', tf);
    const say = (cls, html) => { st.className = 'form-status ' + cls; st.innerHTML = html; };
    let payingId = '';
    $$('[data-pay]', tf).forEach(b => b.addEventListener('click', () => { payingId = b.dataset.pay; }));
    tf.addEventListener('submit', async e => {
      e.preventDefault();
      const id = (e.submitter && e.submitter.dataset.pay) || payingId || items[0].id;
      const it = cart.get(id);
      if (!tf.elements.terms.checked || !tf.elements.confirm.checked) { say('bad', 'Please accept the Terms &amp; Conditions and confirm your details to continue.'); (!tf.elements.terms.checked ? tf.elements.terms : tf.elements.confirm).focus(); return; }
      const btns = $$('[data-pay]', tf); if (btns.some(b => b.disabled)) return;
      const payBtn = btns.find(b => b.dataset.pay === id) || btns[0];
      btns.forEach(b => b.disabled = true); btnLoad(payBtn, cfg.enabled ? 'Opening secure payment…' : 'Saving…');
      const done = () => { btnReset(payBtn); btns.forEach(b => b.disabled = false); };
      say('', 'Starting secure payment…');
      try {
        const r = await api('/api/razorpay-order', { ref: it.ref, mobile: it.mobile, acceptTerms: true, confirmDetails: true });
        if (r.j.paid) { location.href = `/booking-confirmed?ref=${encodeURIComponent(it.ref)}&m=${it.mobile.slice(-4)}`; return; }
        if (!r.ok) { done(); return say('bad', E(r.j.error || 'Could not start the payment. Please try again.')); }
        if (r.j.disabled) {
          done();
          return say('ok', `Your booking <b>${E(it.ref)}</b> is saved as <b>Awaiting Payment</b>. Online payment will be available soon; our team will contact you to complete payment.${B.wa ? ` <a href="${waLink(`Hello Roadies Travel Club! My booking reference is ${it.ref}. I would like to complete payment.`)}" target="_blank" rel="noopener">Message us on WhatsApp</a>` : ''}`);
        }
        await loadRzp();
        const rz = new window.Razorpay({
          key: r.j.keyId, amount: r.j.amount, currency: r.j.currency, order_id: r.j.orderId,
          name: B.brand || 'Roadies Travel Club', description: r.j.description, prefill: r.j.prefill, notes: { bookingRef: it.ref }, theme: { color: '#FF9F1C' },
          handler: async resp => {
            say('', 'Verifying your payment…');
            const v = await api('/api/razorpay-verify', { ref: it.ref, ...resp }).catch(() => ({ ok: false, j: {} }));
            if (v.ok) { it.status = v.j.status; it.paymentId = resp.razorpay_payment_id; cart.upsert(it); location.href = `/booking-confirmed?ref=${encodeURIComponent(it.ref)}&m=${it.mobile.slice(-4)}`; }
            else { done(); say('bad', `${E(v.j.error || 'We could not verify the payment yet.')} Your booking reference is <b>${E(it.ref)}</b>. If money was debited, it will be updated automatically. <a href="/booking-confirmed?ref=${encodeURIComponent(it.ref)}&m=${it.mobile.slice(-4)}">Check status</a>`); }
          },
          modal: { ondismiss: () => { done(); say('bad', `Payment was not completed. Your booking <b>${E(it.ref)}</b> is saved — tap the Pay button to try again.${B.wa ? ` Need help? <a href="${waLink(`Hello Roadies Travel Club! I need help paying for booking ${it.ref}.`)}" target="_blank" rel="noopener">WhatsApp us</a>` : ''}`); payBtn.focus(); } },
        });
        rz.on('payment.failed', resp => { done(); say('bad', `Payment failed${resp?.error?.description ? ': ' + E(resp.error.description) : ''}. No booking was lost — tap Pay to try again.`); });
        rz.open();
      } catch { done(); say('bad', 'Could not load the payment window. Check your connection and try again.'); }
    });
  }
  if (co) renderCheckout();

  // ---------- confirmation ----------
  const cf = $('#bk-confirmed');
  async function renderConfirmed() {
    const q = new URLSearchParams(location.search);
    const ref = (q.get('ref') || '').toUpperCase(), m = q.get('m') || '';
    const ask = (err = '') => {
      cf.innerHTML = `<form class="bk-lookup" id="bk-lookup"><p>Enter your booking reference and the last 4 digits of the mobile number used for booking.</p>
<div class="field"><label for="lk-ref">Booking reference</label><input id="lk-ref" name="ref" value="${E(ref)}" placeholder="RTC-KER-XXXXXX" required></div>
<div class="field"><label for="lk-m">Last 4 digits of mobile</label><input id="lk-m" name="m" inputmode="numeric" maxlength="4" required></div>
<button class="btn btn-sun" type="submit">Check booking</button><div class="form-status ${err ? 'bad' : ''}">${E(err)}</div></form>`;
      $('#bk-lookup').addEventListener('submit', e => { e.preventDefault(); const f = e.target.elements; location.search = `?ref=${encodeURIComponent(f.ref.value.trim())}&m=${encodeURIComponent(f.m.value.trim())}`; });
    };
    if (!ref || !/^\d{4}$/.test(m)) return ask();
    const r = await api(`/api/booking-status?ref=${encodeURIComponent(ref)}&m=${m}`).catch(() => null);
    if (!r || !r.ok) return ask(r?.j?.error || 'Could not load the booking.');
    const b = r.j.booking;
    const paid = PAID.includes(b.status);
    const it = cart.all().find(x => x.ref === b.ref);
    if (it) { it.status = b.status; it.paymentId = b.paymentId; cart.upsert(it); }
    const more = cart.all().filter(x => PAYABLE.includes(x.status || 'Awaiting Payment') && x.ref !== b.ref);
    cf.innerHTML = `<div class="bk-done ${paid ? 'ok' : ''}"><span class="bk-big">${paid ? '✓' : '…'}</span><div><h2>${paid ? 'Payment successful' : b.status === 'Payment Failed' ? 'Payment not completed' : 'Booking saved'}</h2>
<p>${paid ? 'Thank you! Your payment is received. Our team will contact you on WhatsApp to confirm your vehicle and share trip details.' : 'Your booking is saved and awaiting payment. You can pay from your cart, or our team will contact you.'}</p></div></div>
<div class="bk-item"><header><div><h2>${E(b.tourName)}</h2><small>Booking ref ${E(b.ref)}</small></div><span class="bk-tag ${tagCls(b.status)}">${E(b.status)}</span></header>
<dl class="bk-dl"><div><dt>Tour</dt><dd>${E(b.tourName)}</dd></div><div><dt>Dates</dt><dd>${E(b.tourDates)}</dd></div><div><dt>Starting city</dt><dd>${E(b.startCity)}</dd></div>
<div><dt>Vehicle</dt><dd>${E(b.vehicle.make + ' ' + b.vehicle.model)} · ${E(b.vehicle.reg)} · ${E(b.vehicle.fuel)}</dd></div>
<div class="tot"><dt>${paid ? 'Amount paid' : 'Amount payable'}</dt><dd>${R(b.amount)}</dd></div>
${b.paymentId ? `<div><dt>Payment reference</dt><dd><code>${E(b.paymentId)}</code></dd></div>` : ''}</dl></div>
<div class="bk-next"><h3>What happens next</h3><ol>${paid ? '<li>You will receive a confirmation from our team on WhatsApp.</li><li>We verify your vehicle and share the convoy briefing, meeting point and trip details.</li><li>Keep your booking reference <b>' + E(b.ref) + '</b> handy for any questions.</li>' : '<li>Your booking is held as <b>' + E(b.status) + '</b>.</li><li>Complete payment from checkout, or our team will contact you to help.</li><li>Keep your booking reference <b>' + E(b.ref) + '</b> handy for any questions.</li>'}</ol></div>
<div class="bk-row">${B.wa ? `<a class="btn btn-wa" href="${waLink(`Hello Roadies Travel Club! I need help with my booking ${b.ref}.`)}" target="_blank" rel="noopener">WhatsApp help</a>` : ''}
${!paid && PAYABLE.includes(b.status) ? '<a class="btn btn-sun" href="/checkout">Pay now</a>' : ''}${more.length ? `<a class="btn btn-sun" href="/checkout">Pay for ${more.length} more vehicle${more.length > 1 ? 's' : ''}</a>` : ''}<a class="btn btn-ghost-d" href="/book-your-tour">Back to tours</a></div>`;
  }
  if (cf) renderConfirmed();
})();
