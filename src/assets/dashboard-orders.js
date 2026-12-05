// Dashboard: "Online Bookings" tab (website bookings + Razorpay payments). Self-contained; uses /api/admin-orders.
(() => {
  const root = document.getElementById('v-orders');
  if (!root) return;
  const $ = (s, r = root) => r.querySelector(s);
  const E = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const R = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const DT = d => d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const key = () => { try { return localStorage.getItem('rtc_k') || sessionStorage.getItem('rtc_k') || ''; } catch { return ''; } };
  const api = (u, o = {}) => fetch(u, { ...o, headers: { 'x-admin-key': key(), 'Content-Type': 'application/json' } }).then(async r => ({ ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }), () => ({ ok: false, status: 0, j: { error: 'Could not reach the server. Check the internet connection and try again.' } }));
  const tag = s => /Successful|Confirmed/.test(s) ? 'g' : /Failed|Cancelled/.test(s) ? 'r' : /Awaiting|Pending/.test(s) ? 'y' : '';
  let meta = { statuses: [], manualStatuses: [], tours: [] }, rows = [], timer;

  root.innerHTML = `<div id="ov-list"><div class="stats" id="ov-stats"></div>
<div class="bar"><input id="ov-q" type="search" placeholder="Search ref, name, mobile, vehicle, payment id"><select id="ov-tour"><option value="">All tours</option></select>
<select id="ov-city"><option value="">All cities</option></select><select id="ov-st"><option value="">All statuses</option></select>
<button class="btn ghost-d" id="ov-ref" type="button">Refresh</button><button class="btn ghost-d" id="ov-csv" type="button">Download CSV</button></div>
<div class="table"><table id="ov-tbl"></table></div></div><div id="ov-detail" hidden></div>`;

  load.n = 0;
  async function load() {
    const p = new URLSearchParams({ q: $('#ov-q').value.trim(), tour: $('#ov-tour').value, city: $('#ov-city').value, status: $('#ov-st').value });
    const seq = ++load.n;
    $('#ov-tbl').innerHTML = `<tbody aria-hidden="true">${'<tr class="skel-row">' + '<td><span class="skel"></span></td>'.repeat(6) + '</tr>'}</tbody>`.replace(/<tr[\s\S]*<\/tr>/, m => m.repeat(5));
    $('#ov-tbl').setAttribute('aria-busy', 'true'); $('#ov-ref').disabled = true;
    const r = await api('/api/admin-orders?' + p).catch(() => ({ ok: false, status: 0, j: {} }));
    if (seq !== load.n) return;   // a newer search superseded this one
    $('#ov-tbl').removeAttribute('aria-busy'); $('#ov-ref').disabled = false;
    if (!r.ok) { $('#ov-tbl').innerHTML = `<tr><td class="empty">${r.status === 401 ? 'Unlock the dashboard first.' : E(r.j.error || 'Could not load bookings.')} ${r.status === 401 ? '' : '<button class="btn ghost-d sm" type="button" id="ov-retry">Try again</button>'}</td></tr>`; const rb = $('#ov-retry'); if (rb) rb.onclick = load; return; }
    const first = !meta.statuses.length;
    meta = { statuses: r.j.statuses || [], manualStatuses: r.j.manualStatuses || [], tours: r.j.tours || [] };
    if (first) {
      $('#ov-tour').insertAdjacentHTML('beforeend', meta.tours.map(t => `<option value="${E(t.id)}">${E(t.name)}</option>`).join(''));
      $('#ov-city').insertAdjacentHTML('beforeend', [...new Set(meta.tours.flatMap(t => t.cities))].map(c => `<option>${E(c)}</option>`).join(''));
      $('#ov-st').insertAdjacentHTML('beforeend', meta.statuses.map(s => `<option>${E(s)}</option>`).join(''));
    }
    rows = r.j.orders || [];
    render();
  }
  function render() {
    const paid = rows.filter(o => ['Payment Successful', 'Booking Confirmed'].includes(o.status));
    $('#ov-stats').innerHTML = `<div class="stat y"><small>Bookings shown</small><b>${rows.length}</b></div><div class="stat"><small>Paid / confirmed</small><b>${paid.length}</b></div>
<div class="stat"><small>Awaiting payment</small><b>${rows.filter(o => o.status === 'Awaiting Payment').length}</b></div><div class="stat"><small>Collected online</small><b>${R(paid.reduce((s, o) => s + (o.razorpay?.paymentId ? o.amount : 0), 0))}</b></div>`;
    $('#ov-tbl').innerHTML = rows.length ? `<thead><tr><th>Ref</th><th>Booked</th><th>Customer</th><th>Mobile</th><th>City</th><th>Vehicle</th><th>Fuel</th><th class="n">Amount</th><th>Status</th></tr></thead><tbody>${rows.map((o, i) => `<tr class="click" data-i="${i}">
<td><b>${E(o.ref)}</b></td><td>${E(DT(o.createdAt))}</td><td>${E(o.customer?.name)}</td><td>${E(o.customer?.mobile)}</td><td>${E(o.startCity)}</td>
<td>${E(o.vehicle?.make)} ${E(o.vehicle?.model)}<br><small class="mut">${E(o.vehicle?.reg)}</small></td><td>${E(o.vehicle?.fuel)}</td><td class="n">${R(o.amount)}</td><td><span class="tag ${tag(o.status)}">${E(o.status)}</span></td></tr>`).join('')}</tbody>`
      : '<tr><td class="empty">No online bookings yet.</td></tr>';
    root.querySelectorAll('#ov-tbl tr.click').forEach(tr => tr.onclick = () => detail(rows[+tr.dataset.i].ref));
  }
  async function detail(ref) {
    const r = await api('/api/admin-orders?ref=' + encodeURIComponent(ref));
    if (!r.ok) return alert('Could not load booking.');
    const o = r.j.order, c = o.customer || {}, v = o.vehicle || {}, z = o.razorpay || {};
    const kv = pairs => `<table>${pairs.filter(p => p[1] !== '' && p[1] != null).map(([k, val]) => `<tr><th>${E(k)}</th><td>${val}</td></tr>`).join('')}</table>`;
    $('#ov-list').hidden = true; const d = $('#ov-detail'); d.hidden = false;
    d.innerHTML = `<button class="back" id="ov-back" type="button">← All online bookings</button>
<div class="detail"><div class="col" style="display:grid;gap:16px">
<div class="card"><h2>${E(o.ref)} <span class="tag ${tag(o.status)}">${E(o.status)}</span></h2>${kv([['Tour', E(o.tourName)], ['Dates', E(o.tourDates)], ['Starting city', E(o.startCity)], ['Travellers', E(o.travellers)], ['Booked', E(DT(o.createdAt))], ['Terms accepted', E(DT(o.termsAcceptedAt) || 'Not yet')]])}</div>
<div class="card"><h2>Customer</h2>${kv([['Name', E(c.name)], ['Mobile', E(c.mobile)], ['WhatsApp', E(c.whatsapp)], ['Email', E(c.email)], ['Special requirements', E(o.requirements)]])}
${c.mobile ? `<a class="wa" href="https://wa.me/91${E(c.whatsapp || c.mobile)}?text=${encodeURIComponent(`Hello ${c.name}, this is Roadies Travel Club about your booking ${o.ref}.`)}" target="_blank" rel="noopener">WhatsApp customer</a>` : ''}</div>
<div class="card"><h2>Vehicle</h2>${kv([['Vehicle', E(v.make + ' ' + v.model)], ['Registration', E(v.reg)], ['Fuel', E(v.fuel)], ['Eligibility', E(v.eligibility)]])}</div></div>
<div class="col" style="display:grid;gap:16px">
<div class="card"><h2>Payment</h2>${kv([['Vehicle participation charge', R(o.pricing?.vehicleCharge)], ...(o.pricing?.additional || []).map(a => [a.label, R(a.amount)]), ['Total payable', `<b>${R(o.amount)}</b>`],
  ['Razorpay order', z.orderId ? `<code>${E(z.orderId)}</code>` : ''], ['Razorpay payment', z.paymentId ? `<code>${E(z.paymentId)}</code>` : ''], ['Mode', E(z.mode || '')], ['Paid at', E(DT(z.paidAt))], ['Signature verified', E(DT(z.signatureVerifiedAt))]])}
${(o.payments || []).length ? `<h3 style="margin:.8rem 0 .4rem">Payment attempts</h3><div class="table"><table><thead><tr><th>When</th><th>Payment id</th><th class="n">Amount</th><th>Status</th><th>Source</th></tr></thead><tbody>${o.payments.map(p => `<tr><td>${E(DT(p.at))}</td><td><code>${E(p.paymentId)}</code></td><td class="n">${R(p.amount / 100)}</td><td>${E(p.status)}${p.reason ? `<br><small class="mut">${E(p.reason)}</small>` : ''}</td><td>${E(p.source)}</td></tr>`).join('')}</tbody></table></div>` : ''}
${(o.alerts || []).length ? `<p class="err" style="margin-top:.6rem">${o.alerts.map(a => E(a.msg)).join('<br>')}</p>` : ''}</div>
<form class="card" id="ov-stf"><h2>Update status</h2><div class="grid"><label>Status<select name="status">${meta.manualStatuses.map(s => `<option${s === o.status ? ' selected' : ''}>${E(s)}</option>`).join('')}</select></label>
<label>Note (internal)<input name="note" maxlength="300"></label></div><p class="mut" style="margin-top:.5rem;font-size:.8rem">"Payment Successful" is set only by a verified Razorpay payment and cannot be chosen here.</p>
<button class="btn" type="submit" style="margin-top:.7rem">Save status</button><div class="msg" id="ov-stmsg"></div></form>
<div class="card"><h2>History</h2><div class="table"><table><tbody>${(o.history || []).slice().reverse().map(h => `<tr><td>${E(DT(h.at))}</td><td><span class="tag ${tag(h.status)}">${E(h.status)}</span></td><td>${E(h.by || '')}</td><td>${E(h.note || '')}</td></tr>`).join('')}</tbody></table></div></div>
</div></div>`;
    $('#ov-back').onclick = () => { d.hidden = true; $('#ov-list').hidden = false; load(); };
    $('#ov-stf').onsubmit = async e => {
      e.preventDefault(); const f = e.target.elements, sb = e.target.querySelector('button[type=submit]');
      if (sb.disabled) return; sb.disabled = true; sb.textContent = 'Saving…';
      const x = await api('/api/admin-orders', { method: 'POST', body: JSON.stringify({ ref: o.ref, status: f.status.value, note: f.note.value }) });
      sb.disabled = false; sb.textContent = 'Save status';
      if (window.RTCDash) RTCDash.toast(x.ok ? 'Status saved' : (x.j.error || 'Could not save.'), x.ok ? 'ok' : 'bad');
      const m = $('#ov-stmsg'); m.className = 'msg ' + (x.ok ? 'ok' : 'bad'); m.textContent = x.ok ? 'Saved.' : (x.j.error || 'Could not save.');
      if (x.ok) setTimeout(() => detail(o.ref), 500);
    };
  }
  function csv() {
    if (!rows.length) { if (window.RTCDash) RTCDash.toast('Nothing to download yet.'); return; }
    const head = ['Ref', 'Booked at', 'Status', 'Tour', 'Dates', 'Name', 'Mobile', 'WhatsApp', 'Email', 'Starting city', 'Travellers', 'Make', 'Model', 'Registration', 'Fuel', 'Eligibility', 'Vehicle charge', 'Total', 'Razorpay order', 'Razorpay payment', 'Paid at', 'Special requirements'];
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const out = [head, ...rows.map(o => [o.ref, o.createdAt, o.status, o.tourName, o.tourDates, o.customer?.name, o.customer?.mobile, o.customer?.whatsapp, o.customer?.email, o.startCity, o.travellers,
      o.vehicle?.make, o.vehicle?.model, o.vehicle?.reg, o.vehicle?.fuel, o.vehicle?.eligibility, o.pricing?.vehicleCharge, o.amount, o.razorpay?.orderId, o.razorpay?.paymentId, o.razorpay?.paidAt, o.requirements])].map(r => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + out], { type: 'text/csv' }));
    a.download = `online-bookings-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    if (window.RTCDash) RTCDash.toast(`Downloaded ${rows.length} booking${rows.length === 1 ? '' : 's'}`, 'ok');
  }
  $('#ov-q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 350); });
  ['#ov-tour', '#ov-city', '#ov-st'].forEach(s => $(s).addEventListener('change', load));
  $('#ov-ref').addEventListener('click', load);
  $('#ov-csv').addEventListener('click', csv);
  const tab = document.querySelector('#tabs button[data-v="orders"]');
  if (tab) tab.addEventListener('click', () => { $('#ov-detail').hidden = true; $('#ov-list').hidden = false; load(); });
})();
