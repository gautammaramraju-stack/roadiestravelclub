(() => {
  const SITE = 'https://roadiestravelclub.com';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const E = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const R = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const D = d => d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const today = () => { const t = new Date(); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  let K = '', bks = [], statuses = [], enq = [], cur = null;

  const store = { get: () => { try { return localStorage.getItem('rtc_k') || sessionStorage.getItem('rtc_k') || ''; } catch { return ''; } },
    set: (k, keep) => { try { (keep ? localStorage : sessionStorage).setItem('rtc_k', k); } catch {} },
    clear: () => { try { localStorage.removeItem('rtc_k'); sessionStorage.removeItem('rtc_k'); } catch {} } };
  const api = (u, o = {}) => fetch(u, { ...o, headers: { 'x-admin-key': K, 'Content-Type': 'application/json' } })
    .then(async r => ({ ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }));
  const toast = t => { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => el.hidden = true, 2600); };

  function show(v) {
    $$('.view,#v-unlock').forEach(s => s.hidden = s.id !== 'v-' + v);
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v || (v === 'detail' && b.dataset.v === 'customers')));
    scrollTo(0, 0);
  }

  async function unlock(k, keep) {
    K = k;
    const r = await api('/api/admin-bookings');
    if (!r.ok) { K = ''; store.clear(); $('#ust').textContent = r.status === 401 ? 'Wrong admin key.' : 'Could not connect. Try again.'; show('unlock'); return; }
    if (keep !== undefined) store.set(k, keep);
    $('#tabs').hidden = $('#lock').hidden = false;
    take(r.j); show('customers'); loadEnq();
  }
  function take(j) {
    bks = j.bookings || []; statuses = j.statuses || statuses;
    $('#statuses').innerHTML = statuses.map(s => `<option>${E(s)}</option>`).join('');
    if ($('#fst').options.length === 1) $('#fst').insertAdjacentHTML('beforeend', statuses.map(s => `<option>${E(s)}</option>`).join(''));
    renderCustomers(); renderPayments();
  }
  const reload = async () => { const r = await api('/api/admin-bookings'); if (r.ok) take(r.j); };

  // ---------- customers ----------
  const tagFor = s => /Cancelled/.test(s) ? 'r' : /completed|received|On the trip|starting/.test(s) ? 'g' : /pending|Enquiry/.test(s) ? 'y' : '';
  function renderCustomers() {
    const live = bks.filter(b => b.status !== 'Cancelled' && !b.disabled);
    const pv = live.reduce((t, b) => t + (b.packageAmount || 0), 0), paid = bks.reduce((t, b) => t + (b.paid || 0), 0);
    const due = live.reduce((t, b) => t + Math.max(0, b.balance || 0), 0);
    $('#stats').innerHTML = [['Active bookings', live.length], ['Travellers', live.reduce((t, b) => t + (+b.travellers || 0), 0)],
      ['Package value', R(pv)], ['Collected', R(paid), 'y'], ['Balance due', R(due)]]
      .map(([l, v, c]) => `<div class="stat ${c || ''}"><small>${l}</small><b>${v}</b></div>`).join('');
    const q = $('#q').value.trim().toLowerCase(), fs = $('#fst').value, fb = $('#fbal').value;
    const rows = bks.filter(b => (!q || (b.name || '').toLowerCase().includes(q) || (b.mobile || '').includes(q)) && (!fs || b.status === fs) &&
      (!fb || (fb === 'due' && b.balance > 0) || (fb === 'clear' && b.packageAmount && b.balance <= 0) || (fb === 'noprice' && !b.packageAmount)));
    $('#ctbl').innerHTML = bks.length ? `<tr><th>Customer</th><th>Mobile</th><th>City</th><th class="n">Trav.</th><th>Status</th><th class="n">Package</th><th class="n">Paid</th><th class="n">Balance</th><th>Updated</th></tr>` +
      rows.map(b => `<tr class="click" data-m="${E(b.mobile)}"${b.disabled ? ' style="opacity:.5"' : ''}><td><b>${E(b.name)}</b></td><td>${E(b.mobile)}</td><td>${E(b.city)}</td><td class="n">${E(b.travellers)}</td>
      <td><span class="tag ${tagFor(b.status)}">${E(b.status)}</span></td><td class="n">${b.packageAmount ? R(b.packageAmount) : '<span class="mut">—</span>'}</td><td class="n">${R(b.paid)}</td>
      <td class="n">${b.packageAmount ? (b.balance > 0 ? `<span class="tag r">${R(b.balance)}</span>` : '<span class="tag g">Paid</span>') : '<span class="mut">—</span>'}</td><td class="mut">${D(b.updatedAt)}</td></tr>`).join('') +
      (rows.length ? '' : '<tr><td colspan="9" class="empty">No customers match.</td></tr>')
      : '<tr><td class="empty">No customers yet. Click “+ New customer” to add the first booking.</td></tr>';
  }
  ['#q', '#fst', '#fbal'].forEach(s => $(s).addEventListener('input', renderCustomers));
  $('#ctbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-m]'); if (tr) openCustomer(tr.dataset.m); });
  $('#add').onclick = () => openCustomer(null);
  $('#back').onclick = () => { show('customers'); renderCustomers(); };

  function openCustomer(m) {
    cur = m ? bks.find(b => b.mobile === m) : null;
    const F = $('#bkf'); F.reset(); $('#bkst').textContent = ''; $('#payst').textContent = '';
    $('#bk-h').textContent = cur ? cur.name : 'New customer';
    F.elements.mobile.readOnly = !!cur;
    if (cur) {
      ['mobile', 'name', 'city', 'travellers', 'status', 'payment', 'teamMessage'].forEach(k => F.elements[k].value = cur[k] ?? '');
      F.elements.packageAmount.value = cur.packageAmount || ''; F.elements.disabled.checked = !!cur.disabled;
    } else F.elements.status.value = 'Booking confirmed';
    renderPayCard(); show('detail');
  }
  function renderPayCard() {
    $('#paycard').hidden = !cur; if (!cur) return;
    $('#payf').reset(); $('#payf').elements.date.value = today();
    const bal = cur.balance;
    $('#sum').innerHTML = `<div><small>Package</small><b>${cur.packageAmount ? R(cur.packageAmount) : '—'}</b></div><div><small>Paid</small><b>${R(cur.paid)}</b></div>` +
      `<div class="${bal > 0 ? 'due' : bal != null ? 'clear' : ''}"><small>Balance</small><b>${bal == null ? 'Set package' : bal > 0 ? R(bal) : bal < 0 ? 'Excess ' + R(-bal) : 'Fully paid'}</b></div>`;
    const ps = [...(cur.payments || [])].sort((a, b) => (a.date < b.date ? 1 : -1));
    $('#ptbl').innerHTML = ps.length ? `<tr><th>Date</th><th>Type</th><th>Mode</th><th class="n">Amount</th><th>Ref / note</th><th></th></tr>` + ps.map(p =>
      `<tr><td>${D(p.date)}</td><td>${E(p.kind)}</td><td>${E(p.mode)}</td><td class="n"><b>${p.kind === 'Refund' ? '−' : ''}${R(p.amount)}</b></td><td>${E(p.ref)}${p.note ? `<div class="mut">${E(p.note)}</div>` : ''}</td>
      <td style="white-space:nowrap"><a class="rc" target="_blank" rel="noopener" href="${receipt(p)}">WhatsApp receipt</a> &nbsp; <button class="del" data-id="${E(p.id)}">Delete</button></td></tr>`).join('')
      : '<tr><td class="empty">No payments recorded yet.</td></tr>';
  }
  function receipt(p) {
    const b = cur, first = (b.name || '').split(' ')[0];
    const msg = `Hi ${first}, ${p.kind === 'Refund' ? 'we have refunded' : 'we have received'} ${R(p.amount)}${p.kind !== 'Refund' ? ` (${p.kind})` : ''} by ${p.mode} on ${D(p.date)}${p.ref ? `. Ref: ${p.ref}` : ''}.` +
      (b.packageAmount ? ` Total paid: ${R(b.paid)} of ${R(b.packageAmount)}${b.balance > 0 ? `. Balance: ${R(b.balance)}` : '. Fully paid'}.` : ` Total paid: ${R(b.paid)}.`) +
      ` You can see your payments and trip details anytime at ${SITE}/login\n– Roadies Travel Club`;
    return 'https://wa.me/91' + b.mobile + '?text=' + encodeURIComponent(msg);
  }

  $('#bkf').onsubmit = async e => {
    e.preventDefault();
    const F = e.target, d = Object.fromEntries(new FormData(F).entries());
    d.newPin = F.elements.newPin.checked; d.disabled = F.elements.disabled.checked; d.packageAmount = String(d.packageAmount || '').replace(/[,₹\s]/g, '');
    const st = $('#bkst'); st.className = 'msg'; st.textContent = 'Saving…';
    const r = await api('/api/admin-bookings', { method: 'POST', body: JSON.stringify(d) });
    if (!r.ok) { st.className = 'msg bad'; st.textContent = r.j.error || 'Could not save.'; return; }
    const b = r.j.booking, pin = r.j.pin; cur = b; await reload(); cur = bks.find(x => x.mobile === b.mobile) || b;
    F.elements.mobile.readOnly = true; F.elements.newPin.checked = false; $('#bk-h').textContent = b.name;
    st.className = 'msg ok';
    const msg = `Hi ${(b.name || '').split(' ')[0]}, your Roadies Travel Club trip login is ready. Go to ${SITE}/login with your mobile ${b.mobile}${pin ? ` and trip PIN ${pin}` : ''} to see your trip status, payments, itinerary and packing list.`;
    st.innerHTML = 'Saved.' + (pin ? `<br>Login PIN: <b class="pin">${pin}</b> <span class="mut">(shown only once)</span><br><a class="wa" target="_blank" rel="noopener" href="https://wa.me/91${b.mobile}?text=${encodeURIComponent(msg)}">Send login to customer on WhatsApp</a>` : '');
    renderPayCard(); toast('Customer saved');
  };
  $('#payf').onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target).entries()); d.mobile = cur.mobile;
    const st = $('#payst'); st.className = 'msg full'; st.textContent = 'Saving…';
    const r = await api('/api/admin-payments', { method: 'POST', body: JSON.stringify(d) });
    if (!r.ok) { st.className = 'msg full bad'; st.textContent = r.j.error || 'Could not save.'; return; }
    cur = r.j.booking; st.textContent = ''; renderPayCard(); reload(); toast(`${R(d.amount)} recorded for ${cur.name}`);
  };
  $('#ptbl').addEventListener('click', async e => {
    const id = e.target.dataset.id; if (!id) return;
    const p = cur.payments.find(x => x.id === id);
    if (!confirm(`Delete the ${R(p.amount)} ${p.mode} payment of ${D(p.date)}? The customer will no longer see it.`)) return;
    const r = await api('/api/admin-payments', { method: 'DELETE', body: JSON.stringify({ mobile: cur.mobile, id }) });
    if (!r.ok) return toast(r.j.error || 'Could not delete');
    cur = r.j.booking; renderPayCard(); reload(); toast('Payment deleted');
  });

  // ---------- all payments ----------
  let allPays = [];
  function renderPayments() {
    allPays = bks.flatMap(b => (b.payments || []).map(p => ({ ...p, name: b.name, mobile: b.mobile }))).sort((a, b) => (a.date < b.date ? 1 : -1));
    const modes = [...new Set(allPays.map(p => p.mode))], sel = $('#pmode'), v = sel.value;
    sel.innerHTML = '<option value="">All modes</option>' + modes.map(m => `<option${m === v ? ' selected' : ''}>${E(m)}</option>`).join('');
    const rows = allPays.filter(p => !sel.value || p.mode === sel.value);
    const sum = f => R(rows.filter(f).reduce((t, p) => t + (p.kind === 'Refund' ? -p.amount : p.amount), 0));
    const t = today(), m = t.slice(0, 7);
    $('#pstats').innerHTML = [['Total collected', sum(() => true), 'y'], ['Today', sum(p => p.date === t)], ['This month', sum(p => p.date.startsWith(m))], ['Entries', rows.length]]
      .map(([l, v, c]) => `<div class="stat ${c || ''}"><small>${l}</small><b>${v}</b></div>`).join('');
    $('#atbl').innerHTML = rows.length ? `<tr><th>Date</th><th>Customer</th><th>Mobile</th><th>Type</th><th>Mode</th><th class="n">Amount</th><th>Ref</th><th>Note</th></tr>` + rows.map(p =>
      `<tr class="click" data-m="${E(p.mobile)}"><td>${D(p.date)}</td><td><b>${E(p.name)}</b></td><td>${E(p.mobile)}</td><td>${E(p.kind)}</td><td>${E(p.mode)}</td><td class="n"><b>${p.kind === 'Refund' ? '−' : ''}${R(p.amount)}</b></td><td>${E(p.ref)}</td><td class="mut">${E(p.note)}</td></tr>`).join('')
      : '<tr><td class="empty">No payments recorded yet.</td></tr>';
  }
  $('#pmode').addEventListener('input', renderPayments);
  $('#atbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-m]'); if (tr) openCustomer(tr.dataset.m); });
  const csv = (rows, cols, name) => {
    const q = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [cols.join(',')].concat(rows.map(x => cols.map(k => q(x[k])).join(','))).join('\n')], { type: 'text/csv' }));
    a.download = name; a.click();
  };
  $('#pcsv').onclick = () => csv(allPays, ['date', 'name', 'mobile', 'kind', 'mode', 'amount', 'ref', 'note', 'addedAt'], 'roadies-payments.csv');

  // ---------- enquiries ----------
  const ef = ['receivedAt', 'name', 'mobile', 'whatsapp', 'email', 'city', 'travellers', 'tour', 'message'];
  async function loadEnq() {
    const r = await api('/api/enquiries'); if (!r.ok) return;
    enq = r.j.enquiries || [];
    $('#ecount').textContent = enq.length + ' enquiries';
    $('#etbl').innerHTML = enq.length ? `<tr><th>Received</th><th>Name</th><th>Mobile</th><th>WhatsApp</th><th>City</th><th class="n">Trav.</th><th>Message</th><th></th></tr>` + enq.map(x =>
      `<tr><td class="mut">${D(x.receivedAt)}</td><td><b>${E(x.name)}</b></td><td>${E(x.mobile)}</td><td>${E(x.whatsapp)}</td><td>${E(x.city)}</td><td class="n">${E(x.travellers)}</td><td>${E(x.message)}</td>
      <td><a class="rc" target="_blank" rel="noopener" href="https://wa.me/91${E(String(x.whatsapp || x.mobile || '').replace(/\D/g, '').slice(-10))}">Chat</a></td></tr>`).join('')
      : '<tr><td class="empty">No enquiries yet.</td></tr>';
  }
  $('#ecsv').onclick = () => csv(enq, ef, 'roadies-enquiries.csv');

  // ---------- shell ----------
  $$('#tabs button').forEach(b => b.onclick = () => { show(b.dataset.v); if (b.dataset.v === 'enquiries') loadEnq(); });
  $('#unlock').onsubmit = e => { e.preventDefault(); $('#ust').textContent = ''; unlock($('#key').value.trim(), $('#remember').checked); };
  $('#lock').onclick = () => { store.clear(); K = ''; location.reload(); };
  const saved = store.get(); if (saved) unlock(saved); else show('unlock');
})();
