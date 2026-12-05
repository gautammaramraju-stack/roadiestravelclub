(() => {
  const SITE = 'https://roadiestravelclub.com';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const R = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const D = d => { if (!d) return ''; const t = new Date(String(d).length === 10 ? d + 'T00:00:00' : d); return isNaN(t) ? '' : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const DT = d => { if (!d) return ''; const t = new Date(d); return isNaN(t) ? '' : t.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  const today = () => { const t = new Date(); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const digits = v => String(v ?? '').replace(/\D/g, '');
  // same rules as the server: +91 / 0091 / leading 0 / spaces / dashes are all fine
  const normMobile = v => {
    let d = String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '');
    if (d.length === 14 && d.startsWith('0091')) d = d.slice(2);
    if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return /^[6-9]\d{9}$/.test(d) ? d : null;
  };
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const REG_RE = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$|^\d{2}BH\d{4}[A-Z]{1,2}$/;
  const cleanReg = v => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const parseAmount = v => { const s = String(v ?? '').replace(/[,₹\s]|rs\.?|inr|\/-/gi, ''); if (!s) return ''; const n = Number(s); return Number.isFinite(n) ? Math.round(n) : NaN; };
  const shortTour = t => String(t || '').split(' (')[0];

  let K = '', bks = [], enq = [], cur = null, editing = false, fromEnq = null;
  let statuses = [], tours = ['Kerala Strangers Trip – Car Convoy (25 Dec 2026 – 1 Jan 2027)', 'Bullet Ride Convoy – Srisailam & Nagarjunasagar (13–14 Feb 2027)', 'Rajasthan Royal Explorer (from 24 Feb 2027)'];
  let cities = ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Bangalore', 'Other'], fuels = ['Petrol', 'Diesel', 'CNG', 'Hybrid', 'Other'];
  const mapTour = v => { const t = String(v || '').toLowerCase(); return tours.find(x => x.toLowerCase() === t) || (/kerala|strangers/.test(t) ? tours[0] : /bullet|srisailam|nagarjuna/.test(t) ? tours[1] : /rajasthan/.test(t) ? tours[2] : ''); };
  const mapCity = v => { const t = String(v || '').toLowerCase().replace(/[^a-z]/g, ''); if (!t) return ''; return cities.find(c => c.toLowerCase() === t) || ({ vizag: 'Visakhapatnam', bengaluru: 'Bangalore', secunderabad: 'Hyderabad' })[t] || 'Other'; };

  const store = { get: () => { try { return localStorage.getItem('rtc_k') || sessionStorage.getItem('rtc_k') || ''; } catch { return ''; } },
    set: (k, keep) => { try { (keep ? localStorage : sessionStorage).setItem('rtc_k', k); } catch {} },
    clear: () => { try { localStorage.removeItem('rtc_k'); sessionStorage.removeItem('rtc_k'); } catch {} } };
  // never throws: network failures come back as { ok:false, status:0, j:{error} }
  async function api(u, o = {}, unlocking = false) {
    let r;
    try { r = await fetch(u, { ...o, headers: { 'x-admin-key': K, 'Content-Type': 'application/json', ...(o.headers || {}) } }); }
    catch { return { ok: false, status: 0, j: { error: 'Could not reach the server. Check the internet connection and try again.' } }; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok && !j.error) j.error = r.status >= 500 ? 'The server had a problem. Please try again in a minute.' : `Request failed (${r.status}).`;
    if (r.status === 401 && K && !unlocking) lockOut();
    return { ok: r.ok, status: r.status, j };
  }
  // stacked toasts: success/info auto-dismiss after 3.5 s; errors stay until dismissed
  function toast(t, kind = '') {
    const host = $('#toast'); host.hidden = false; host.classList.add('toasts');
    [...host.children].filter(c => c.dataset.t === t).forEach(c => c.remove());
    while (host.children.length >= 4) host.firstElementChild.remove();
    const el = document.createElement('div'); el.className = 'toast-i ' + kind; el.dataset.t = t;
    el.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
    el.innerHTML = `<span>${E(t)}</span><button type="button" class="toast-x" aria-label="Dismiss">×</button>`;
    const close = () => { el.remove(); if (!host.children.length) host.hidden = true; };
    el.querySelector('button').onclick = close;
    host.appendChild(el);
    if (kind !== 'bad') setTimeout(close, 3500);
  }
  // skeleton rows for tables while data loads
  const skel = (n = 5, c = 5) => `<tr class="skel-row" aria-hidden="true">${'<td><span class="skel"></span></td>'.repeat(c)}</tr>`.repeat(n);
  function lockOut() { K = ''; store.clear(); $('#tabs').hidden = $('#lock').hidden = true; $('#ust').textContent = 'The admin key is no longer accepted. Please unlock again.'; show('unlock'); }

  // generic views: any #tabs [data-v] button opens section#v-<name>.view
  const PARENT = { detail: 'customers', import: 'customers' };
  function show(v) {
    if (!document.getElementById('v-' + v)) v = 'customers';
    $$('#v-unlock, .view').forEach(s => s.hidden = s.id !== 'v-' + v);
    $$('#tabs [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === (PARENT[v] || v)));
    scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('dashboard:show', { detail: { view: v } }));
  }

  async function unlock(k, keep) {
    const btn = $('#ubtn'); if (btn.disabled) return; btn.disabled = true; btn.textContent = 'Checking…';
    K = k;
    if (keep === undefined && !bks.length) { $('#ctbl').innerHTML = skel(6, 6); show('customers'); }   // remembered key: skeleton while checking
    const r = await api('/api/admin-bookings', {}, true);
    btn.disabled = false; btn.textContent = 'Unlock';
    if (!r.ok) {
      K = '';
      if (r.status === 401) { store.clear(); $('#ust').textContent = 'Wrong admin key.'; }
      else { $('#key').value = k; $('#ust').textContent = r.j.error + ' Then click Unlock again.'; }
      show('unlock'); return;
    }
    if (keep !== undefined) store.set(k, keep);
    $('#ust').textContent = ''; $('#key').value = '';
    $('#tabs').hidden = $('#lock').hidden = false;
    take(r.j); show('customers'); loadEnq();
    document.dispatchEvent(new CustomEvent('dashboard:unlocked'));
  }
  // <select> helpers: keep the chosen value when options are rebuilt; keep unknown (older) values as an extra option
  function setSel(sel, v) {
    v = String(v ?? '');
    if (v && ![...sel.options].some(o => o.value === v)) sel.insertAdjacentHTML('beforeend', `<option>${E(v)}</option>`);
    sel.value = v;
  }
  function fillSelect(sel, list, blank) {
    const v = sel.value;
    sel.innerHTML = (blank != null ? `<option value="">${E(blank)}</option>` : '') + list.map(s => `<option>${E(s)}</option>`).join('');
    if (v) setSel(sel, v);
  }
  function take(j) {
    bks = Array.isArray(j.bookings) ? j.bookings : [];
    if (j.statuses && j.statuses.length) statuses = j.statuses;
    if (j.tours && j.tours.length) tours = j.tours;
    if (j.cities && j.cities.length) cities = j.cities;
    if (j.fuels && j.fuels.length) fuels = j.fuels;
    const F = $('#bkf');
    fillSelect(F.elements.status, statuses); fillSelect(F.elements.tour, tours); fillSelect(F.elements.city, cities, 'Choose…'); fillSelect(F.elements.vehicleFuel, fuels, '—');
    fillSelect($('#fst'), statuses, 'All statuses');
    fillSelect($('#ftour'), [...new Set([...tours, ...bks.map(b => b.tour).filter(Boolean)])], 'All tours');
    if (cur) { const fresh = bks.find(b => b.mobile === cur.mobile); if (fresh) cur = fresh; if (!$('#v-detail').hidden && !editing) renderDetail(); }
    renderCustomers(); renderPayments(); if (enqLoaded) renderEnq();
  }
  const reload = async () => { const r = await api('/api/admin-bookings'); if (r.ok) take(r.j); else if (r.status !== 401) toast('Could not refresh the list: ' + r.j.error, 'bad'); };
  const upsertLocal = b => { const i = bks.findIndex(x => x.mobile === b.mobile); if (i >= 0) bks[i] = b; else bks.unshift(b); };

  // ---------- customers ----------
  const tagFor = s => /Cancelled/.test(s) ? 'r' : /completed|received|On the trip|starting/.test(s) ? 'g' : /pending|Enquiry/.test(s) ? 'y' : '';
  let shown = [];
  function renderCustomers() {
    const live = bks.filter(b => b.status !== 'Cancelled' && !b.disabled);
    const pv = live.reduce((t, b) => t + (Number(b.packageAmount) || 0), 0), paid = bks.reduce((t, b) => t + (Number(b.paid) || 0), 0);
    const due = live.reduce((t, b) => t + Math.max(0, Number(b.balance) || 0), 0);
    $('#stats').innerHTML = [['Active bookings', live.length], ['Travellers', live.reduce((t, b) => t + (+b.travellers || 0), 0)],
      ['Package value', R(pv)], ['Collected', R(paid), 'y'], ['Balance due', R(due)]]
      .map(([l, v, c]) => `<div class="stat ${c || ''}"><small>${l}</small><b>${v}</b></div>`).join('');
    const q = $('#q').value.trim().toLowerCase(), ft = $('#ftour').value, fs = $('#fst').value, fb = $('#fbal').value;
    let qd = digits(q); if (qd.length > 10) qd = normMobile(qd) || qd;
    const qr = cleanReg(q);
    const hit = b => !q || [b.name, b.email].some(x => String(x || '').toLowerCase().includes(q)) ||
      (qr.length >= 2 && cleanReg(b.vehicleReg).includes(qr)) || (qd.length >= 3 && [b.mobile, b.whatsapp].some(x => String(x || '').includes(qd)));
    shown = bks.filter(b => hit(b) && (!ft || b.tour === ft) && (!fs || b.status === fs) &&
      (!fb || (fb === 'due' && b.balance > 0) || (fb === 'clear' && b.packageAmount && b.balance <= 0) || (fb === 'noprice' && !b.packageAmount)));
    $('#ccount').textContent = bks.length ? `Showing ${shown.length} of ${bks.length} customer${bks.length === 1 ? '' : 's'}` : '';
    $('#ctbl').innerHTML = bks.length ? `<tr><th>Customer</th><th>Mobile</th><th class="sm-hide">City</th><th class="sm-hide">Tour</th><th class="n sm-hide">Trav.</th><th>Status</th><th class="n sm-hide">Package</th><th class="n sm-hide">Paid</th><th class="n">Balance</th><th class="sm-hide">Updated</th></tr>` +
      shown.map(b => `<tr class="click${b.disabled ? ' off' : ''}" data-m="${E(b.mobile)}" tabindex="0"><td><b>${E(b.name) || '<span class="mut">(no name)</span>'}</b>${b.email ? `<div class="mut sub">${E(b.email)}</div>` : ''}${b.vehicleReg ? `<div class="mut sub">${E(b.vehicleReg)}</div>` : ''}</td><td>${E(b.mobile)}</td><td class="sm-hide">${E(b.city)}</td><td class="sm-hide">${E(shortTour(b.tour))}</td><td class="n sm-hide">${E(b.travellers)}</td>
      <td><span class="tag ${tagFor(b.status)}">${E(b.status)}</span></td><td class="n sm-hide">${b.packageAmount ? R(b.packageAmount) : '<span class="mut">—</span>'}</td><td class="n sm-hide">${R(b.paid)}</td>
      <td class="n">${b.packageAmount ? (b.balance > 0 ? `<span class="tag r">${R(b.balance)}</span>` : '<span class="tag g">Paid</span>') : '<span class="mut">—</span>'}</td><td class="mut sm-hide">${D(b.updatedAt)}</td></tr>`).join('') +
      (shown.length ? '' : '<tr><td colspan="10" class="empty">No customers match these filters.</td></tr>')
      : '<tr><td class="empty">No customers yet. Click “+ New customer” to register the first booking.</td></tr>';
  }
  ['#q', '#ftour', '#fst', '#fbal'].forEach(s => $(s).addEventListener('input', renderCustomers));
  $('#ctbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-m]'); if (tr) openCustomer(tr.dataset.m); });
  $('#ctbl').addEventListener('keydown', e => { const tr = e.target.closest('tr[data-m]'); if (tr && e.key === 'Enter') openCustomer(tr.dataset.m); });
  $('#add').onclick = () => openNew();
  $('#back').onclick = () => { if (formDirty() && !confirm('Discard the unsaved changes to this customer?')) return; markClean(); show('customers'); renderCustomers(); };
  // ---------- unsaved-edit tracking for the registration form ----------
  let dirty = false;
  const formDirty = () => dirty && editing && !$('#bkf').closest('[hidden]');
  const markClean = () => { dirty = false; };
  $('#bkf').addEventListener('input', () => { dirty = true; });
  addEventListener('beforeunload', e => { if (dirty && editing) { e.preventDefault(); e.returnValue = ''; } });
  // Esc: cancel an armed inline confirm, otherwise leave the customer detail view
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const armed = $$('#ptbl button[data-armed="1"]'); if (armed.length) { armed.forEach(disarm); return; }
    if (pinSt.confirm) { const c = $('#pinrow [data-pin="cancel"]'); if (c) { c.click(); return; } }
    if (!$('#v-detail').hidden && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) $('#back').click();
  });
  $('#ccsv').onclick = () => csv(shown, ['name', 'mobile', 'whatsapp', 'email', 'city', 'tour', 'travellers', 'vehicleMake', 'vehicleModel', 'vehicleReg', 'vehicleFuel', 'status', 'packageAmount', 'paid', 'balance', 'payment', 'teamMessage', 'notes', 'disabled', 'createdAt', 'updatedAt'], 'roadies-customers.csv');

  // ---------- customer detail: profile / registration form ----------
  const FORM_FIELDS = ['name', 'mobile', 'whatsapp', 'email', 'city', 'travellers', 'tour', 'vehicleMake', 'vehicleModel', 'vehicleReg', 'vehicleFuel', 'packageAmount', 'status', 'payment', 'teamMessage', 'notes'];
  function resetForm() {
    const F = $('#bkf'); F.reset(); clearErrs(F); dirty = false; $('#bkst').textContent = ''; $('#bkst').className = 'msg';
  }
  function fillForm(rec) {
    const F = $('#bkf'); resetForm();
    FORM_FIELDS.forEach(k => { const el = F.elements[k]; const v = k === 'packageAmount' ? (rec.packageAmount || '') : (rec[k] ?? ''); if (el.tagName === 'SELECT') setSel(el, v); else el.value = v; });
    F.elements.disabled.checked = !!rec.disabled; F.elements.newPin.checked = false;
  }
  const okToDiscard = () => !(dirty && editing) || confirm('Discard the unsaved changes to this customer?');
  function openNew(prefill = {}, enquiryId = null) {
    if (!okToDiscard()) return;
    cur = null; editing = true; fromEnq = enquiryId;
    resetForm(); $('#notice').hidden = true;
    const F = $('#bkf');
    setSel(F.elements.status, statuses.includes('Booking confirmed') ? 'Booking confirmed' : statuses[0] || '');
    setSel(F.elements.tour, tours[0] || '');
    Object.entries(prefill).forEach(([k, v]) => { const el = F.elements[k]; if (el && v != null && v !== '') { if (el.tagName === 'SELECT') setSel(el, v); else el.value = v; } });
    renderDetail(); show('detail');
    setTimeout(() => F.elements.name.focus(), 50);
  }
  function openCustomer(m, edit = false) {
    const b = bks.find(x => x.mobile === m); if (!b) return toast('That customer was not found. Refreshing the list…', 'bad'), reload();
    if ((!cur || cur.mobile !== m || !edit) && !okToDiscard()) return;
    if (!cur || cur.mobile !== m) hidePin();
    cur = b; editing = edit; fromEnq = null; $('#notice').hidden = true; $('#payst').textContent = '';
    if (edit) fillForm(cur);
    renderDetail(); show('detail');
  }
  function renderDetail() {
    const F = $('#bkf'), isNew = !cur;
    $('#profile').hidden = isNew || editing; F.hidden = !isNew && !editing;
    F.elements.mobile.readOnly = !isNew;
    $('#bk-h').textContent = isNew ? (fromEnq ? 'New customer from enquiry' : 'New customer') : 'Edit ' + (cur.name || cur.mobile);
    $('#bksave').textContent = isNew ? 'Register customer' : 'Save changes';
    $$('#bkf .edit-only').forEach(el => el.hidden = isNew);
    $('#delcust').hidden = isNew; $('#bkcancel').hidden = isNew;
    $('#paycard').hidden = $('#histcard').hidden = isNew;
    if (!isNew) { renderProfile(); renderPayCard(); renderHistory(); }
  }
  const row = (l, v) => `<div><dt>${l}</dt><dd>${v || '<span class="mut">—</span>'}</dd></div>`;
  function renderProfile() {
    const b = cur, wa = b.whatsapp || b.mobile;
    const veh = [b.vehicleMake, b.vehicleModel].filter(Boolean).join(' ');
    $('#profile').innerHTML = `<div class="ph"><div><h2>${E(b.name) || '(no name)'}</h2><div class="tags"><span class="tag ${tagFor(b.status)}">${E(b.status)}</span>${b.disabled ? '<span class="tag r">Login disabled</span>' : ''}${b.hasPin ? '' : '<span class="tag y">No login PIN</span>'}</div></div>
      <div class="ph-act"><button class="btn" type="button" id="pedit">Edit details</button><a class="wa sm" target="_blank" rel="noopener" href="https://wa.me/91${E(wa)}">WhatsApp</a></div></div>
      <dl class="kv">${row('Mobile', `<a href="tel:+91${E(b.mobile)}">${E(b.mobile)}</a>`)}${row('WhatsApp', E(b.whatsapp))}${row('Email', b.email ? `<a href="mailto:${E(b.email)}">${E(b.email)}</a>` : '')}
      ${row('Departure city', E(b.city))}${row('Tour', E(b.tour))}${row('Travellers', E(b.travellers))}
      ${row('Vehicle', E(veh))}${row('Registration no.', E(b.vehicleReg))}${row('Fuel', E(b.vehicleFuel))}
      ${row('Package', b.packageAmount ? R(b.packageAmount) : '')}${row('Paid', R(b.paid))}${row('Balance', b.balance == null ? '' : b.balance > 0 ? `<b class="due-t">${R(b.balance)}</b>` : b.balance < 0 ? 'Excess ' + R(-b.balance) : 'Fully paid')}
      <div class="wide">${row('Payment note (customer sees)', E(b.payment))}</div><div class="wide">${row('Message to customer', E(b.teamMessage))}</div><div class="wide">${row('Internal notes', E(b.notes))}</div>
      <div class="wide">${row('Login PIN', '<span id="pinrow"></span>')}</div>
      ${row('Registered', DT(b.createdAt))}${row('Last updated', DT(b.updatedAt))}${b.enquiryId ? row('Source', 'Website enquiry') : ''}</dl>`;
    $('#pedit').onclick = () => { hidePin(); editing = true; fillForm(cur); renderDetail(); $('#bkf').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    renderPin();
  }

  // ---------- login PIN: masked, View (auto-hides after 30 s), Reset PIN with in-page confirm ----------
  let pinSt = { mobile: null, pin: '', confirm: false, busy: false, msg: '' };
  const PIN_SHOW_MS = 30000;
  function hidePin() { clearTimeout(hidePin.t); pinSt = { mobile: null, pin: '', confirm: false, busy: false, msg: '' }; }
  function showPin(mobile, pin, autoHide = true) {
    clearTimeout(hidePin.t); pinSt = { mobile, pin, confirm: false, busy: false, msg: '' };
    if (autoHide) hidePin.t = setTimeout(() => { if (pinSt.mobile === mobile) { hidePin(); renderPin(); } }, PIN_SHOW_MS);
  }
  function renderPin() {
    const el = $('#pinrow'); if (!el || !cur) return;
    if (pinSt.mobile && pinSt.mobile !== cur.mobile) hidePin();
    const b = cur, s = pinSt, dis = s.busy ? ' disabled' : '';
    const mask = '<span class="pinmask" aria-label="hidden PIN">●●●●●●</span>';
    let h;
    if (s.confirm) {
      h = `<span class="pinconfirm">${b.hasPin ? 'Reset the login PIN? The old PIN stops working and the customer is logged out on all devices.' : 'Create a login PIN for this customer?'}
        <button class="btn sm" type="button" data-pin="doreset"${dis}>${s.busy ? 'Resetting…' : b.hasPin ? 'Yes, reset PIN' : 'Create PIN'}</button><button class="btn sm ghost-d" type="button" data-pin="cancel"${dis}>Cancel</button></span>`;
    } else if (s.pin) {
      h = `<code class="pinv" title="Login PIN">${E(s.pin)}</code><button class="btn sm ghost-d" type="button" data-pin="copy">Copy</button><button class="btn sm ghost-d" type="button" data-pin="hide">Hide</button><button class="btn sm ghost-d" type="button" data-pin="reset">Reset PIN</button>`;
    } else if (!b.hasPin) {
      h = `<span class="mut">No login PIN yet</span><button class="btn sm" type="button" data-pin="reset">Create PIN</button>`;
    } else if (b.pinViewable) {
      h = `${mask}<button class="btn sm" type="button" data-pin="view"${dis}>${s.busy ? 'Loading…' : 'View'}</button><button class="btn sm ghost-d" type="button" data-pin="reset"${dis}>Reset PIN</button>`;
    } else {
      h = `${mask} <span class="mut">· not viewable (set before this feature)</span><button class="btn sm ghost-d" type="button" data-pin="reset">Reset PIN</button>`;
    }
    el.innerHTML = h + (s.msg ? `<small class="ferr pinmsg">${E(s.msg)}</small>` : '');
  }
  document.addEventListener('click', async e => {
    const btn = e.target.closest('#pinrow button[data-pin]'); if (!btn || !cur) return;
    const act = btn.dataset.pin, m = cur.mobile;
    if (act === 'hide') { hidePin(); return renderPin(); }
    if (act === 'cancel') { pinSt.confirm = false; pinSt.msg = ''; return renderPin(); }
    if (act === 'reset') { hidePin(); pinSt = { ...pinSt, mobile: m, confirm: true }; return renderPin(); }
    if (act === 'copy') {
      try { await navigator.clipboard.writeText(pinSt.pin); toast('PIN copied', 'ok'); }
      catch { const c = $('#pinrow .pinv'); if (c) getSelection().selectAllChildren(c); toast('Press Ctrl+C to copy'); }
      return;
    }
    if (act === 'view' || act === 'doreset') {
      if (pinSt.busy) return;
      pinSt = { ...pinSt, mobile: m, busy: true, msg: '' }; renderPin();
      const r = await api('/api/admin-bookings', { method: 'POST', body: JSON.stringify({ mode: act === 'view' ? 'reveal-pin' : 'reset-pin', mobile: m }) });
      if (!cur || cur.mobile !== m) return hidePin();
      if (!r.ok) {
        pinSt = { mobile: m, pin: '', confirm: false, busy: false, msg: r.status === 401 ? '' : r.j.error };
        if (r.status === 409 && r.j.code === 'legacy' && cur.pinViewable) { cur = { ...cur, pinViewable: false }; upsertLocal(cur); }
        return renderPin();
      }
      if (act === 'view') { showPin(m, r.j.pin); return renderPin(); }
      // reset: keep the new PIN visible (auto-hide only if it can be viewed again) and offer the WhatsApp message
      const nb = r.j.booking; showPin(m, r.j.pin, !!nb.pinViewable);
      cur = nb; upsertLocal(nb); renderProfile(); renderCustomers();
      showNotice(nb, r.j.pin, false, 'New login PIN created.');
      toast('New login PIN created', 'ok');
    }
  });
  document.addEventListener('dashboard:show', e => { if (e.detail.view !== 'detail') { hidePin(); } });
  function renderHistory() {
    const h = [...(cur.history || [])].reverse();
    $('#hist').innerHTML = h.length ? h.map(x => `<li><span class="tag ${tagFor(x.status)}">${E(x.status)}</span> <span class="mut">${DT(x.at)}</span></li>`).join('') : '<li class="mut">No status changes recorded yet.</li>';
  }
  $('#bkcancel').onclick = () => { if (!okToDiscard()) return; editing = false; resetForm(); renderDetail(); };

  // inline field errors
  function clearErrs(F) { F.querySelectorAll('.ferr').forEach(x => x.remove()); F.querySelectorAll('.invalid').forEach(x => { x.classList.remove('invalid'); x.removeAttribute('aria-invalid'); }); }
  function setErr(F, k, msg) {
    const el = F.elements[k]; if (!el) return null;
    el.classList.add('invalid'); el.setAttribute('aria-invalid', 'true');
    const lab = el.closest('label') || el.parentNode; let s = lab.querySelector('.ferr');
    if (!s) { s = document.createElement('small'); s.className = 'ferr'; lab.appendChild(s); }
    s.textContent = msg; return s;
  }
  function showErrs(F, errs) { let first = null; Object.entries(errs).forEach(([k, m]) => { if (setErr(F, k, m) && !first) first = F.elements[k]; }); if (first) first.focus(); }
  ['#bkf', '#payf'].forEach(s => $(s).addEventListener('input', e => { const el = e.target; if (el.classList.contains('invalid')) { el.classList.remove('invalid'); el.removeAttribute('aria-invalid'); const x = (el.closest('label') || el.parentNode).querySelector('.ferr'); if (x) x.remove(); } }));
  function validateForm(d) {
    const e = {};
    if (String(d.name).trim().length < 2) e.name = 'Enter the customer’s full name.';
    if (!String(d.mobile).trim()) e.mobile = 'Mobile number is required.'; else if (!normMobile(d.mobile)) e.mobile = 'Enter a valid 10-digit Indian mobile number (starts with 6–9). +91 or a leading 0 is fine.';
    if (String(d.whatsapp).trim() && !normMobile(d.whatsapp)) e.whatsapp = 'Enter a valid 10-digit WhatsApp number, or leave it blank.';
    if (String(d.email).trim() && !EMAIL_RE.test(String(d.email).trim())) e.email = 'Enter a valid email address, e.g. name@gmail.com.';
    if (String(d.travellers).trim() !== '') { const t = Number(d.travellers); if (!Number.isInteger(t) || t < 1 || t > 50) e.travellers = 'Travellers must be a whole number from 1 to 50.'; }
    const a = parseAmount(d.packageAmount); if (a !== '' && !(a >= 0 && a <= 10000000)) e.packageAmount = 'Numbers only, e.g. 45000.';
    const reg = cleanReg(d.vehicleReg); if (reg && !REG_RE.test(reg)) e.vehicleReg = 'Enter a valid registration number, e.g. TS09AB1234.';
    if (!d.status) e.status = 'Choose a trip status.';
    return e;
  }
  function busy(btn, on, label) { btn.disabled = on; if (on) { btn.dataset.l = btn.textContent; btn.textContent = label; } else if (btn.dataset.l) btn.textContent = btn.dataset.l; }

  $('#bkf').addEventListener('submit', async e => {
    e.preventDefault();
    const F = $('#bkf'), btn = $('#bksave'), st = $('#bkst');
    if (btn.disabled) return;
    clearErrs(F);
    const d = {}; FORM_FIELDS.forEach(k => d[k] = F.elements[k].value);
    if (cur) d.mobile = cur.mobile;
    const errs = validateForm(d);
    if (Object.keys(errs).length) { showErrs(F, errs); st.className = 'msg bad'; st.textContent = 'Please fix the highlighted field' + (Object.keys(errs).length > 1 ? 's.' : '.'); return; }
    d.name = d.name.trim(); d.mobile = normMobile(d.mobile); d.whatsapp = d.whatsapp.trim() ? normMobile(d.whatsapp) : '';
    d.email = d.email.trim(); d.vehicleReg = cleanReg(d.vehicleReg); const a = parseAmount(d.packageAmount); d.packageAmount = a === '' ? '' : a;
    d.newPin = F.elements.newPin.checked; d.disabled = F.elements.disabled.checked;
    d.mode = cur ? 'edit' : 'create'; if (!cur && fromEnq) d.enquiryId = fromEnq;
    busy(btn, true, 'Saving…'); st.className = 'msg'; st.textContent = 'Saving…';
    const r = await api('/api/admin-bookings', { method: 'POST', body: JSON.stringify(d) });
    busy(btn, false);
    if (!r.ok) {
      st.className = 'msg bad'; st.textContent = r.j.error;
      if (r.status === 409 && r.j.existing) {
        const ex = r.j.existing, s = setErr(F, 'mobile', 'Already registered to ' + (ex.name || 'another customer') + '. ');
        const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'linkbtn'; b2.textContent = 'Open that customer';
        b2.onclick = () => { const enqId = fromEnq; upsertLocal(ex); openCustomer(ex.mobile); if (enqId) markEnq(enqId, 'converted', ex.mobile, true); };
        s.appendChild(b2); F.elements.mobile.focus();
      } else if (r.j.errors) showErrs(F, r.j.errors);
      if (r.status !== 401) toast(r.j.error, 'bad');
      return;
    }
    const b = r.j.booking, pin = r.j.pin, wasNew = !cur, enqId = fromEnq;
    fromEnq = null; cur = b; editing = false; upsertLocal(b); resetForm();
    renderDetail(); renderCustomers(); renderPayments();
    showNotice(b, pin, wasNew);
    toast(wasNew ? `${b.name} registered` : 'Changes saved', 'ok');
    if (enqId) markEnq(enqId, 'converted', b.mobile, true);
    reload();
  });
  function showNotice(b, pin, wasNew, title) {
    const msg = `Hi ${(b.name || '').split(' ')[0]}, your Roadies Travel Club trip login is ready. Go to ${SITE}/login with your mobile ${b.mobile}${pin ? ` and trip PIN ${pin}` : ''} to see your trip status, payments, itinerary and packing list.`;
    const n = $('#notice');
    n.innerHTML = `<button type="button" class="x" aria-label="Close">×</button><b>${E(title || (wasNew ? 'Customer registered.' : 'Changes saved.'))}</b>` +
      (pin ? ` Login PIN: <b class="pin">${E(pin)}</b> <span class="mut">${b.pinViewable ? '(you can view it again under Login PIN)' : '(shown only once — send it now)'}</span> <a class="wa sm" target="_blank" rel="noopener" href="https://wa.me/91${E(b.whatsapp || b.mobile)}?text=${encodeURIComponent(msg)}">Send login on WhatsApp</a>` : '');
    n.hidden = false; n.querySelector('.x').onclick = () => n.hidden = true;
  }

  function renderPayCard() {
    if (!cur) return;
    $('#payf').reset(); $('#payf').elements.date.value = today(); clearErrs($('#payf'));
    const bal = cur.balance;
    $('#sum').innerHTML = `<div><small>Package</small><b>${cur.packageAmount ? R(cur.packageAmount) : '—'}</b></div><div><small>Paid</small><b>${R(cur.paid)}</b></div>` +
      `<div class="${bal > 0 ? 'due' : bal != null ? 'clear' : ''}"><small>Balance</small><b>${bal == null ? 'Set package' : bal > 0 ? R(bal) : bal < 0 ? 'Excess ' + R(-bal) : 'Fully paid'}</b></div>`;
    const ps = [...(cur.payments || [])].sort((a, b) => (String(a.date) < String(b.date) ? 1 : -1));
    $('#ptbl').innerHTML = ps.length ? `<tr><th>Date</th><th>Type</th><th>Mode</th><th class="n">Amount</th><th>Ref / note</th><th></th></tr>` + ps.map(p =>
      `<tr><td>${D(p.date)}</td><td>${E(p.kind)}</td><td>${E(p.mode)}</td><td class="n"><b>${p.kind === 'Refund' ? '−' : ''}${R(p.amount)}</b></td><td>${E(p.ref)}${p.note ? `<div class="mut">${E(p.note)}</div>` : ''}</td>
      <td class="acts"><a class="rc" target="_blank" rel="noopener" href="${E(receipt(p))}">WhatsApp receipt</a><button class="del" type="button" data-id="${E(p.id)}">Delete</button></td></tr>`).join('')
      : '<tr><td class="empty">No payments recorded yet.</td></tr>';
  }
  function receipt(p) {
    const b = cur, first = (b.name || '').split(' ')[0];
    const msg = `Hi ${first}, ${p.kind === 'Refund' ? 'we have refunded' : 'we have received'} ${R(p.amount)}${p.kind !== 'Refund' ? ` (${p.kind})` : ''} by ${p.mode} on ${D(p.date)}${p.ref ? `. Ref: ${p.ref}` : ''}.` +
      (b.packageAmount ? ` Total paid: ${R(b.paid)} of ${R(b.packageAmount)}${b.balance > 0 ? `. Balance: ${R(b.balance)}` : '. Fully paid'}.` : ` Total paid: ${R(b.paid)}.`) +
      ` You can see your payments and trip details anytime at ${SITE}/login\n– Roadies Travel Club`;
    return 'https://wa.me/91' + (b.whatsapp || b.mobile) + '?text=' + encodeURIComponent(msg);
  }
  function afterBookingChange(b) { cur = b; upsertLocal(b); renderProfile(); renderPayCard(); renderHistory(); renderCustomers(); renderPayments(); reload(); }

  $('#payf').addEventListener('submit', async e => {
    e.preventDefault();
    const P = $('#payf'), btn = $('#paysave'), st = $('#payst');
    if (!cur || btn.disabled) return;
    clearErrs(P);
    const d = Object.fromEntries(new FormData(P).entries()); d.mobile = cur.mobile;
    const a = parseAmount(d.amount), errs = {};
    if (!(a > 0 && a <= 10000000)) errs.amount = 'Enter the amount in rupees, e.g. 20000.';
    if (!d.mode) errs.mode = 'Choose how it was paid.';
    if (Object.keys(errs).length) { showErrs(P, errs); st.className = 'msg full bad'; st.textContent = 'Please fix the highlighted fields.'; return; }
    d.amount = a;
    busy(btn, true, 'Saving…'); st.className = 'msg full'; st.textContent = '';
    const r = await api('/api/admin-payments', { method: 'POST', body: JSON.stringify(d) });
    busy(btn, false);
    if (!r.ok) { st.className = 'msg full bad'; st.textContent = r.j.error; if (r.status !== 401) toast(r.j.error, 'bad'); return; }
    afterBookingChange(r.j.booking); toast(`${R(a)} recorded for ${cur.name}`, 'ok');
  });
  $('#ptbl').addEventListener('click', async e => {
    const btn = e.target.closest('button[data-id]'); if (!btn || !cur) return;
    const id = btn.dataset.id, p = (cur.payments || []).find(x => x.id === id); if (!p || btn.disabled) return;
    // inline confirm: first click arms the button, second click (within 6 s) deletes; Esc cancels
    if (btn.dataset.armed !== '1') {
      $$('#ptbl button[data-armed="1"]').forEach(disarm);
      btn.dataset.armed = '1'; btn.dataset.l0 = btn.textContent; btn.textContent = 'Confirm delete?'; btn.classList.add('armed');
      btn.title = `Delete the ${R(p.amount)} ${p.mode} payment of ${D(p.date)}? The customer will no longer see it.`;
      btn.setAttribute('aria-label', btn.title + ' Click again to confirm.');
      clearTimeout(btn._t); btn._t = setTimeout(() => disarm(btn), 6000); return;
    }
    clearTimeout(btn._t); btn.dataset.armed = ''; busy(btn, true, 'Deleting…');
    const r = await api('/api/admin-payments', { method: 'DELETE', body: JSON.stringify({ mobile: cur.mobile, id }) });
    if (!r.ok) { busy(btn, false); btn.textContent = btn.dataset.l0 || btn.textContent; btn.classList.remove('armed'); return r.status !== 401 && toast(r.j.error, 'bad'); }
    afterBookingChange(r.j.booking); toast('Payment deleted', 'ok');
  });

  function disarm(b) { clearTimeout(b._t); if (b.dataset.armed !== '1') return; b.dataset.armed = ''; b.classList.remove('armed'); if (b.dataset.l0) b.textContent = b.dataset.l0; b.removeAttribute('title'); b.removeAttribute('aria-label'); }
  $('#delcust').onclick = async () => {
    if (!cur) return;
    if (!confirm(`Delete ${cur.name} (${cur.mobile}) and all ${(cur.payments || []).length} payment(s)? This cannot be undone. Tip: to keep records, tick "Disable this login" instead.`)) return;
    const btn = $('#delcust'); if (btn.disabled) return; busy(btn, true, 'Deleting…');
    const r = await api('/api/admin-bookings', { method: 'DELETE', body: JSON.stringify({ mobile: cur.mobile }) });
    busy(btn, false);
    if (!r.ok) return r.status !== 401 && toast(r.j.error, 'bad');
    toast(`${cur.name} deleted`, 'ok'); bks = bks.filter(b => b.mobile !== cur.mobile); cur = null; editing = false;
    show('customers'); renderCustomers(); renderPayments(); reload();
  };

  // ---------- all payments ----------
  let allPays = [];
  function renderPayments() {
    allPays = bks.flatMap(b => (b.payments || []).map(p => ({ ...p, name: b.name, mobile: b.mobile }))).sort((a, b) => (String(a.date) < String(b.date) ? 1 : -1));
    const modes = [...new Set(allPays.map(p => p.mode))], sel = $('#pmode'), v = sel.value;
    sel.innerHTML = '<option value="">All modes</option>' + modes.map(m => `<option${m === v ? ' selected' : ''}>${E(m)}</option>`).join('');
    const rows = allPays.filter(p => !sel.value || p.mode === sel.value);
    const sum = f => R(rows.filter(f).reduce((t, p) => t + (p.kind === 'Refund' ? -p.amount : p.amount), 0));
    const t = today(), m = t.slice(0, 7);
    $('#pstats').innerHTML = [['Total collected', sum(() => true), 'y'], ['Today', sum(p => p.date === t)], ['This month', sum(p => String(p.date || '').startsWith(m))], ['Entries', rows.length]]
      .map(([l, v, c]) => `<div class="stat ${c || ''}"><small>${l}</small><b>${v}</b></div>`).join('');
    $('#atbl').innerHTML = rows.length ? `<tr><th>Date</th><th>Customer</th><th>Mobile</th><th>Type</th><th>Mode</th><th class="n">Amount</th><th>Ref</th><th>Note</th></tr>` + rows.map(p =>
      `<tr class="click" data-m="${E(p.mobile)}"><td>${D(p.date)}</td><td><b>${E(p.name)}</b></td><td>${E(p.mobile)}</td><td>${E(p.kind)}</td><td>${E(p.mode)}</td><td class="n"><b>${p.kind === 'Refund' ? '−' : ''}${R(p.amount)}</b></td><td>${E(p.ref)}</td><td class="mut">${E(p.note)}</td></tr>`).join('')
      : '<tr><td class="empty">No payments recorded yet.</td></tr>';
  }
  $('#pmode').addEventListener('input', renderPayments);
  $('#atbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-m]'); if (tr) openCustomer(tr.dataset.m); });
  function csv(rows, cols, name) {
    const q = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [cols.join(',')].concat(rows.map(x => cols.map(k => q(x[k])).join(','))).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  $('#pcsv').onclick = () => csv(allPays, ['date', 'name', 'mobile', 'kind', 'mode', 'amount', 'ref', 'note', 'addedAt'], 'roadies-payments.csv');

  // ---------- bulk import (Excel) ----------
  const CUST_COLS = [['mobile', 'Mobile Number *'], ['name', 'Name *'], ['whatsapp', 'WhatsApp Number'], ['email', 'Email'], ['city', 'Departure City'], ['tour', 'Tour'], ['travellers', 'Travellers'],
    ['vehicleMake', 'Vehicle Make'], ['vehicleModel', 'Vehicle Model'], ['vehicleReg', 'Vehicle Reg No'], ['vehicleFuel', 'Fuel'],
    ['packageAmount', 'Package Amount (₹)'], ['status', 'Trip Status'], ['payment', 'Payment Note (shown to customer)'], ['teamMessage', 'Message to Customer'], ['notes', 'Internal Notes']];
  const PAY_COLS = [['mobile', 'Mobile Number *'], ['amount', 'Amount (₹) *'], ['kind', 'Type'], ['mode', 'Paid By *'], ['date', 'Date (DD-MM-YYYY)'], ['ref', 'UTR / Reference'], ['note', 'Internal Note']];
  const ALIASES = {
    mobile: ['mobilenumber', 'mobile', 'mobileno', 'phone', 'phonenumber', 'contact', 'contactnumber', 'number', 'cell', 'whatsapp'],
    whatsapp: ['whatsappnumber', 'whatsapp', 'whatsappno', 'wanumber'], email: ['email', 'emailid', 'emailaddress', 'mail'],
    tour: ['tour', 'tourname', 'trip', 'tripname', 'selectedtour'], vehicleMake: ['vehiclemake', 'make', 'carmake', 'brand'],
    vehicleModel: ['vehiclemodel', 'model', 'carmodel', 'car', 'vehicle'], vehicleReg: ['vehicleregno', 'vehiclereg', 'regno', 'registration', 'registrationno', 'registrationnumber', 'vehiclenumber', 'vehicleno', 'carnumber'],
    vehicleFuel: ['fuel', 'fueltype', 'vehiclefuel'], notes: ['internalnotes', 'teamnotes', 'customernotes'],
    name: ['name', 'customername', 'fullname', 'travellername', 'customer'], city: ['city', 'departurecity', 'from', 'pickupcity', 'boardingcity'],
    travellers: ['travellers', 'travelers', 'pax', 'persons', 'people', 'noofpersons', 'noofpeople', 'nooftravellers', 'members', 'seats'],
    packageAmount: ['packageamount', 'package', 'packageprice', 'totalamount', 'total', 'price', 'tourcost', 'cost', 'packagecost'],
    status: ['status', 'tripstatus', 'bookingstatus'], payment: ['paymentnote', 'paymentnoteshowntocustomer', 'paymentstatus', 'paymentremarks'],
    teamMessage: ['messagetocustomer', 'message', 'teammessage', 'remarks'],
    amount: ['amount', 'amountpaid', 'paid', 'paidamount', 'paymentamount', 'amt'], kind: ['type', 'paymenttype', 'kind', 'paymentfor'],
    mode: ['paidby', 'mode', 'paymentmode', 'paymentmethod', 'method', 'via'], date: ['date', 'paymentdate', 'paidon', 'dateofpayment', 'ddmmyyyy'],
    ref: ['utr', 'utrreference', 'reference', 'ref', 'refno', 'referenceno', 'transactionid', 'txnid', 'utrno', 'utrnumber'], note: ['note', 'internalnote', 'notes', 'remark', 'remarks']
  };
  const nk = s => String(s ?? '').toLowerCase().replace(/\(.*?\)|\*/g, '').replace(/[^a-z0-9]/g, '');
  const toISO = v => {
    if (v instanceof Date && !isNaN(v)) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const s = String(v ?? '').trim(); if (!s) return '';
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    const d = new Date(s); return isNaN(d) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  };
  const cleanMobile = v => normMobile(v) || String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, '');
  function mapSheet(rows, want) {
    if (!rows.length) return { rows: [], missing: [] };
    // find header row (first row containing a mobile-like header)
    let hi = rows.findIndex(r => r.some(c => ALIASES.mobile.includes(nk(c))));
    if (hi < 0) return { rows: [], missing: ['Mobile Number'] };
    const head = rows[hi].map(nk), idx = {};
    want.forEach(([k]) => { for (const a of ALIASES[k]) { const i = head.indexOf(a); if (i >= 0) { idx[k] = i; break; } } });
    const out = [];
    rows.slice(hi + 1).forEach((r, i) => {
      if (!r.some(c => String(c ?? '').trim())) return;
      const o = { row: hi + i + 2 }; want.forEach(([k]) => { o[k] = idx[k] != null ? r[idx[k]] : ''; });
      o.mobile = cleanMobile(o.mobile); if (o.whatsapp) o.whatsapp = cleanMobile(o.whatsapp); if ('date' in o) o.date = toISO(o.date);
      Object.keys(o).forEach(k => { if (o[k] instanceof Date) o[k] = toISO(o[k]); else if (k !== 'row' && o[k] != null) o[k] = String(o[k]).trim(); });
      out.push(o);
    });
    return { rows: out, missing: want.filter(([k, l]) => l.includes('*') && idx[k] == null).map(([, l]) => l.replace(' *', '')) };
  }
  const okMob = m => /^[6-9]\d{9}$/.test(m);
  const amt = v => Number(String(v ?? '').replace(/[,₹\s]|rs\.?|inr/gi, ''));
  let pending = null, lastResults = [];
  function readFile(f) {
    if (!window.XLSX) return toast('Excel reader did not load. Refresh the page.');
    if (f.size > 5e6) return toast('File is too large (max 5 MB).');
    const fr = new FileReader();
    fr.onload = () => {
      let wb; try { wb = XLSX.read(new Uint8Array(fr.result), { type: 'array', cellDates: true }); } catch { return toast('Could not read this file. Save it as .xlsx and try again.'); }
      const sheets = wb.SheetNames.map(n => ({ n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }) }));
      const isPay = sh => /pay/i.test(sh.n) || (sh.rows.slice(0, 5).some(r => r.some(c => ALIASES.mode.includes(nk(c)))) && !/cust|book|travel/i.test(sh.n));
      const cs = sheets.filter(sh => !isPay(sh) && !/instruction|help|readme/i.test(sh.n)), psh = sheets.filter(isPay);
      const C = cs.length ? mapSheet(cs[0].rows, CUST_COLS) : { rows: [], missing: [] }, P = psh.length ? mapSheet(psh[0].rows, PAY_COLS) : { rows: [], missing: [] };
      C.rows.forEach(r => { r._err = !okMob(r.mobile) ? 'Invalid mobile' : ''; });
      P.rows.forEach(r => { r._err = !okMob(r.mobile) ? 'Invalid mobile' : !(amt(r.amount) > 0) ? 'Invalid amount' : !String(r.mode).trim() ? '“Paid by” is blank' : ''; });
      pending = { name: f.name, C, P }; renderPreview();
    };
    fr.readAsArrayBuffer(f);
  }
  function renderPreview() {
    const { name, C, P } = pending, tbl = (rows, cols) => rows.length ? `<div class="table"><table><tr><th>Row</th>${cols.map(([, l]) => `<th>${E(l.replace(' *', ''))}</th>`).join('')}</tr>` +
      rows.slice(0, 200).map(r => `<tr class="${r._err ? 'bad' : ''}"><td class="mut">${r.row}${r._err ? `<div class="why">${E(r._err)}</div>` : ''}</td>${cols.map(([k]) => `<td>${E(k === 'date' && r[k] ? D(r[k]) : r[k])}</td>`).join('')}</tr>`).join('') +
      (rows.length > 200 ? `<tr><td colspan="${cols.length + 1}" class="mut">…and ${rows.length - 200} more rows</td></tr>` : '') + '</table></div>' : '<p class="mut">No rows.</p>';
    const bad = [...C.rows, ...P.rows].filter(r => r._err).length, good = C.rows.length + P.rows.length - bad;
    const miss = [...C.missing.map(m => 'Customers: ' + m), ...P.missing.map(m => 'Payments: ' + m)];
    $('#prev').innerHTML = `<div class="pv-h"><h3>${E(name)}</h3><span class="tag">${C.rows.length} customers</span><span class="tag">${P.rows.length} payments</span>${bad ? `<span class="tag r">${bad} with problems (will be skipped)</span>` : '<span class="tag g">All rows look good</span>'}</div>` +
      (miss.length ? `<p class="err">Missing column(s): ${E(miss.join(', '))}. Use the template headings.</p>` : '') +
      (C.rows.length ? `<h3 style="margin:.8rem 0 .4rem">Customers</h3>${tbl(C.rows, CUST_COLS)}` : '') + (P.rows.length ? `<h3 style="margin:1rem 0 .4rem">Payments</h3>${tbl(P.rows, PAY_COLS)}` : '') +
      `<div class="bar" style="margin-top:1rem"><button class="btn" id="doimp" type="button"${good && !miss.length ? '' : ' disabled'}>Import ${good} row${good === 1 ? '' : 's'}</button><button class="btn ghost-d" id="cancelimp" type="button">Cancel</button><span class="mut">New customers get a login PIN automatically. Payments already recorded are skipped, so uploading the same file twice is safe.</span></div>`;
    $('#cancelimp').onclick = () => { pending = null; $('#prev').innerHTML = ''; $('#file').value = ''; };
    $('#doimp').onclick = doImport;
  }
  async function doImport() {
    const btn = $('#doimp'); btn.disabled = true; btn.textContent = 'Importing…';
    const strip = rs => rs.filter(r => !r._err).map(({ _err, ...r }) => r);
    const r = await api('/api/admin-import', { method: 'POST', body: JSON.stringify({ customers: strip(pending.C.rows), payments: strip(pending.P.rows) }) });
    if (!r.ok) { btn.disabled = false; btn.textContent = 'Try again'; return toast(r.j.error || 'Import failed', 'bad'); }
    const skippedLocal = [...pending.C.rows.map(x => ['Customers', x]), ...pending.P.rows.map(x => ['Payments', x])].filter(([, x]) => x._err)
      .map(([sheet, x]) => ({ sheet, row: x.row, mobile: x.mobile, name: x.name || '', ok: false, msg: x._err }));
    lastResults = [...r.j.results, ...skippedLocal];
    const s = r.j.summary;
    $('#rsum').innerHTML = [['New customers', s.created, 'y'], ['Updated', s.updated], ['Payments added', s.payments], ['Duplicates skipped', s.skipped], ['Errors', s.errors + skippedLocal.length]]
      .map(([l, v, c]) => `<div class="stat ${c || ''}"><small>${l}</small><b>${v}</b></div>`).join('');
    $('#rtbl').innerHTML = `<tr><th>Sheet</th><th>Row</th><th>Mobile</th><th>Name</th><th>Result</th><th>Login PIN</th><th></th></tr>` + lastResults.map(x =>
      `<tr class="${x.ok ? '' : 'bad'}"><td>${E(x.sheet)}</td><td>${E(x.row)}</td><td>${E(x.mobile)}</td><td>${E(x.name)}</td><td>${x.ok ? '' : '✕ '}${E(x.msg)}</td><td>${x.pin ? `<b class="pin" style="font-size:1rem">${x.pin}</b>` : ''}</td>
      <td>${x.pin ? `<a class="rc" target="_blank" rel="noopener" href="https://wa.me/91${E(x.mobile)}?text=${encodeURIComponent(`Hi ${(x.name || '').split(' ')[0]}, your Roadies Travel Club trip login is ready. Go to ${SITE}/login with your mobile ${x.mobile} and trip PIN ${x.pin} to see your trip status, payments, itinerary and packing list.`)}">Send PIN on WhatsApp</a>` : ''}</td></tr>`).join('');
    $('#resbox').hidden = false; $('#resbox').scrollIntoView({ behavior: 'smooth' });
    pending = null; $('#prev').innerHTML = ''; $('#file').value = '';
    reload(); toast('Import finished');
  }
  $('#bulk').onclick = () => { show('import'); $('#resbox').hidden = true; };
  $('#back2').onclick = () => { show('customers'); renderCustomers(); };
  $('#file').addEventListener('change', e => e.target.files[0] && readFile(e.target.files[0]));
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => e.dataTransfer.files[0] && readFile(e.dataTransfer.files[0]));
  $('#tpl').onclick = () => {
    if (!window.XLSX) return toast('Excel tool did not load. Refresh the page.');
    const wb = XLSX.utils.book_new();
    const c = XLSX.utils.aoa_to_sheet([CUST_COLS.map(([, l]) => l), ['9876543210', 'Ravi Kumar', '', 'ravi@example.com', 'Hyderabad', tours[0] || '', 2, 'Mahindra', 'Thar', 'TS09AB1234', 'Diesel', 45000, 'Booking confirmed', 'Balance due by 20 Dec', 'Pickup at Ameerpet metro, 5:30 AM on 25 Dec', 'Vegetarian']]);
    const p = XLSX.utils.aoa_to_sheet([PAY_COLS.map(([, l]) => l), ['9876543210', 20000, 'Advance', 'PhonePe', '04-12-2026', 'T2612041234', 'Paid by brother']]);
    c['!cols'] = [14, 20, 15, 22, 14, 40, 11, 12, 12, 14, 9, 18, 20, 32, 44, 30].map(w => ({ wch: w })); p['!cols'] = [14, 13, 16, 14, 18, 18, 24].map(w => ({ wch: w }));
    const h = XLSX.utils.aoa_to_sheet([['How to fill this file'], [''],
      ['Customers sheet: one row per booking. Mobile Number and Name are required. Existing customers (same mobile) are updated; blank cells keep their current value.'],
      ['Payments sheet: one row per payment received. Mobile Number must match a customer. Amount in rupees, no commas needed.'],
      ['Optional customer columns: WhatsApp Number, Email, Tour, Vehicle Make / Model / Reg No, Fuel, Internal Notes.'],
      ['Tour: ' + tours.join(' / ')], ['Departure City: ' + cities.join(' / ')], ['Fuel: ' + fuels.join(' / ')],
      ['Trip Status: ' + statuses.join(' / ')], ['Type: Advance / Part payment / Balance payment / Full payment / Refund'],
      ['Paid By: Cash / PhonePe / Google Pay / Paytm / Other UPI / Bank transfer / Cheque'], ['Date: DD-MM-YYYY, e.g. 04-12-2026. Blank = upload date.'],
      ['Replace the example rows with your real data before uploading. Uploading the same payments again will not duplicate them.']]);
    h['!cols'] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(wb, c, 'Customers'); XLSX.utils.book_append_sheet(wb, p, 'Payments'); XLSX.utils.book_append_sheet(wb, h, 'Instructions');
    XLSX.writeFile(wb, 'Roadies-bulk-upload-template.xlsx');
  };
  $('#rdl').onclick = () => {
    const ws = XLSX.utils.json_to_sheet(lastResults.map(x => ({ Sheet: x.sheet, Row: x.row, Mobile: x.mobile, Name: x.name, Result: (x.ok ? '' : 'ERROR: ') + x.msg, 'Login PIN': x.pin || '' })));
    ws['!cols'] = [12, 6, 14, 22, 50, 12].map(w => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Results'); XLSX.writeFile(wb, 'Roadies-import-results.xlsx');
  };
  // ---------- enquiries ----------
  const ESTAT = { new: ['New', 'y'], contacted: ['Contacted', 'b'], converted: ['Converted', 'g'] };
  const ef = ['receivedAt', 'name', 'mobile', 'whatsapp', 'email', 'city', 'travellers', 'tour', 'message', 'status', 'statusAt', 'customerMobile'];
  let enqLoaded = false;
  async function loadEnq() {
    const btn = $('#erefresh'); if (btn.disabled) return;
    if (!enqLoaded) { $('#etbl').innerHTML = skel(5, 6); $('#etbl').setAttribute('aria-busy', 'true'); }
    btn.disabled = true;
    const r = await api('/api/enquiries');
    btn.disabled = false; $('#etbl').removeAttribute('aria-busy');
    if (!r.ok) { if (!enqLoaded) $('#etbl').innerHTML = `<tr><td class="empty">${E(r.j.error)} <button class="btn ghost-d sm" type="button" data-act="retry">Try again</button></td></tr>`; else toast('Could not refresh enquiries: ' + r.j.error, 'bad'); return; }
    enq = (r.j.enquiries || []).map(x => ({ ...x, status: ESTAT[x.status] ? x.status : 'new' })); enqLoaded = true;
    renderEnq();
  }
  function renderEnq() {
    const nNew = enq.filter(x => x.status === 'new').length, badge = $('#enew');
    badge.textContent = nNew; badge.hidden = !nNew;
    const q = $('#eq').value.trim().toLowerCase(), fs = $('#efst').value;
    let qd = digits(q); if (qd.length > 10) qd = normMobile(qd) || qd;
    const rows = enq.filter(x => (!fs || x.status === fs) && (!q || [x.name, x.email].some(v => String(v || '').toLowerCase().includes(q)) || (qd.length >= 3 && [x.mobile, x.whatsapp].some(v => String(v || '').includes(qd)))));
    $('#ecount').textContent = `${rows.length} of ${enq.length} enquir${enq.length === 1 ? 'y' : 'ies'} · ${nNew} new`;
    $('#etbl').innerHTML = enq.length ? `<tr><th>Received</th><th>Name</th><th>Mobile</th><th class="sm-hide">City</th><th class="sm-hide">Tour</th><th class="n sm-hide">Trav.</th><th class="sm-hide">Message</th><th>Follow-up</th><th></th></tr>` + rows.map(x => {
      const m = normMobile(x.mobile), cust = m && bks.find(b => b.mobile === m), [lbl, cls] = ESTAT[x.status];
      return `<tr><td class="mut">${DT(x.receivedAt)}</td><td><b>${E(x.name)}</b>${x.email ? `<div class="mut sub">${E(x.email)}</div>` : ''}</td><td>${E(x.mobile)}${x.whatsapp && x.whatsapp !== x.mobile ? `<div class="mut sub">WA ${E(x.whatsapp)}</div>` : ''}</td>
      <td class="sm-hide">${E(x.city)}</td><td class="sm-hide">${E(shortTour(x.tour))}</td><td class="n sm-hide">${E(x.travellers)}</td><td class="sm-hide msgc">${E(x.message)}</td>
      <td><span class="tag ${cls}">${lbl}</span>${x.statusAt ? `<div class="mut sub">${D(x.statusAt)}</div>` : ''}</td>
      <td class="acts"><a class="rc" target="_blank" rel="noopener" href="https://wa.me/91${E(normMobile(x.whatsapp) || m || '')}">Chat</a>${x.status === 'new' ? `<button class="linkbtn" type="button" data-act="contacted" data-id="${E(x.id)}">Mark contacted</button>` : ''}${cust ? `<button class="linkbtn" type="button" data-act="open" data-id="${E(x.id)}">Open customer</button>` : `<button class="btn sm" type="button" data-act="convert" data-id="${E(x.id)}">Convert to customer</button>`}</td></tr>`;
    }).join('') + (rows.length ? '' : '<tr><td colspan="9" class="empty">No enquiries match.</td></tr>')
      : '<tr><td class="empty">No enquiries yet.</td></tr>';
  }
  async function markEnq(id, status, customerMobile, quiet) {
    const r = await api('/api/admin-enquiry-update', { method: 'POST', body: JSON.stringify({ id, status, ...(customerMobile ? { customerMobile } : {}) }) });
    if (!r.ok) { if (r.status !== 401) toast('Could not update the enquiry: ' + r.j.error, 'bad'); return false; }
    const i = enq.findIndex(x => x.id === id); if (i >= 0) enq[i] = { ...enq[i], ...r.j.enquiry }; renderEnq();
    if (!quiet) toast(`Enquiry marked ${ESTAT[status][0].toLowerCase()}`, 'ok');
    return true;
  }
  function convertEnq(x) {
    const m = normMobile(x.mobile), ex = m && bks.find(b => b.mobile === m);
    if (ex) {   // never duplicate: open the existing customer instead
      if (x.status !== 'converted') markEnq(x.id, 'converted', m, true);
      openCustomer(m); toast(`${ex.name || m} is already a customer — opened their profile`, 'ok'); return;
    }
    const w = normMobile(x.whatsapp);
    openNew({ name: x.name, mobile: m || x.mobile, whatsapp: w && w !== m ? w : '', email: x.email, city: mapCity(x.city), travellers: x.travellers, tour: mapTour(x.tour) || '',
      notes: x.message ? `Enquiry message (${D(x.receivedAt)}): ${x.message}` : '' }, x.id);
  }
  $('#etbl').addEventListener('click', async e => {
    const btn = e.target.closest('button[data-act]'); if (!btn) return;
    if (btn.dataset.act === 'retry') return loadEnq();
    const x = enq.find(y => y.id === btn.dataset.id); if (!x) return;
    if (btn.dataset.act === 'contacted') { if (btn.disabled) return; busy(btn, true, 'Saving…'); if (!(await markEnq(x.id, 'contacted'))) busy(btn, false); }
    else if (btn.dataset.act === 'convert') convertEnq(x);
    else if (btn.dataset.act === 'open') openCustomer(normMobile(x.mobile));
  });
  ['#eq', '#efst'].forEach(s => $(s).addEventListener('input', renderEnq));
  $('#erefresh').onclick = () => loadEnq();
  $('#ecsv').onclick = () => csv(enq, ef, 'roadies-enquiries.csv');

  // ---------- shell ----------
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const v = b.dataset.v;
    // unsaved registration edits are kept in the form (views are only hidden); remind when leaving
    if (formDirty() && !$('#v-detail').hidden && v !== 'customers') toast('Unsaved customer edits are kept — open Customers › the customer to finish saving.');
    show(v);
    if (v === 'enquiries') loadEnq(); else if (v === 'customers') renderCustomers();
  });
  $('#unlock').onsubmit = e => { e.preventDefault(); $('#ust').textContent = ''; const k = $('#key').value.trim(); if (!k) { $('#ust').textContent = 'Enter the admin key.'; return; } unlock(k, $('#remember').checked); };
  $('#lock').onclick = () => { store.clear(); K = ''; location.reload(); };
  // shared helpers for add-on tabs (e.g. dashboard-orders.js): listen for 'dashboard:unlocked' / 'dashboard:show'
  window.RTCDash = { api: (u, o) => api(u, o), toast, show, esc: E, money: R, date: D, dateTime: DT, normMobile, reload, openCustomer, get unlocked() { return !!K; } };
  const saved = store.get(); if (saved) unlock(saved); else show('unlock');
})();
