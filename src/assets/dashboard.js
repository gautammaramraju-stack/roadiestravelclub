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
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v || ((v === 'detail' || v === 'import') && b.dataset.v === 'customers')));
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
    $('#delcust').hidden = !cur;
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
    F.elements.mobile.readOnly = true; F.elements.newPin.checked = false; $('#delcust').hidden = false; $('#bk-h').textContent = b.name;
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

  $('#delcust').onclick = async () => {
    if (!cur) return;
    if (!confirm(`Delete ${cur.name} (${cur.mobile}) and all ${(cur.payments || []).length} payment(s)? This cannot be undone. Tip: to keep records, tick "Disable this login" instead.`)) return;
    const r = await api('/api/admin-bookings', { method: 'DELETE', body: JSON.stringify({ mobile: cur.mobile }) });
    if (!r.ok) return toast(r.j.error || 'Could not delete');
    toast(`${cur.name} deleted`); cur = null; await reload(); show('customers');
  };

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

  // ---------- bulk import (Excel) ----------
  const CUST_COLS = [['mobile', 'Mobile Number *'], ['name', 'Name *'], ['city', 'Departure City'], ['travellers', 'Travellers'], ['packageAmount', 'Package Amount (₹)'], ['status', 'Trip Status'], ['payment', 'Payment Note (shown to customer)'], ['teamMessage', 'Message to Customer']];
  const PAY_COLS = [['mobile', 'Mobile Number *'], ['amount', 'Amount (₹) *'], ['kind', 'Type'], ['mode', 'Paid By *'], ['date', 'Date (DD-MM-YYYY)'], ['ref', 'UTR / Reference'], ['note', 'Internal Note']];
  const ALIASES = {
    mobile: ['mobile', 'mobileno', 'mobilenumber', 'phone', 'phonenumber', 'contact', 'contactnumber', 'whatsapp', 'number', 'cell'],
    name: ['name', 'customername', 'fullname', 'travellername', 'customer'], city: ['city', 'departurecity', 'from', 'pickupcity', 'boardingcity'],
    travellers: ['travellers', 'travelers', 'pax', 'persons', 'people', 'noofpersons', 'noofpeople', 'nooftravellers', 'members', 'seats'],
    packageAmount: ['packageamount', 'package', 'packageprice', 'totalamount', 'total', 'price', 'tourcost', 'cost', 'packagecost'],
    status: ['status', 'tripstatus', 'bookingstatus'], payment: ['paymentnote', 'paymentnoteshowntocustomer', 'paymentstatus', 'paymentremarks'],
    teamMessage: ['message', 'messagetocustomer', 'teammessage', 'remarks', 'notes'],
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
  const cleanMobile = v => { let d = String(v ?? '').replace(/\.0+$/, '').replace(/\D/g, ''); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); if (d.length === 11 && d.startsWith('0')) d = d.slice(1); return d; };
  function mapSheet(rows, want) {
    if (!rows.length) return { rows: [], missing: [] };
    // find header row (first row containing a mobile-like header)
    let hi = rows.findIndex(r => r.some(c => ALIASES.mobile.includes(nk(c))));
    if (hi < 0) return { rows: [], missing: ['Mobile Number'] };
    const head = rows[hi].map(nk), idx = {};
    want.forEach(([k]) => { const i = head.findIndex(h => ALIASES[k].includes(h)); if (i >= 0) idx[k] = i; });
    const out = [];
    rows.slice(hi + 1).forEach((r, i) => {
      if (!r.some(c => String(c ?? '').trim())) return;
      const o = { row: hi + i + 2 }; want.forEach(([k]) => { o[k] = idx[k] != null ? r[idx[k]] : ''; });
      o.mobile = cleanMobile(o.mobile); if ('date' in o) o.date = toISO(o.date);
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
    if (!r.ok) { btn.disabled = false; btn.textContent = 'Try again'; return toast(r.j.error || 'Import failed'); }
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
    const c = XLSX.utils.aoa_to_sheet([CUST_COLS.map(([, l]) => l), ['9876543210', 'Ravi Kumar', 'Hyderabad', 2, 45000, 'Booking confirmed', 'Balance due by 20 Dec', 'Pickup at Ameerpet metro, 5:30 AM on 25 Dec']]);
    const p = XLSX.utils.aoa_to_sheet([PAY_COLS.map(([, l]) => l), ['9876543210', 20000, 'Advance', 'PhonePe', '04-12-2026', 'T2612041234', 'Paid by brother']]);
    c['!cols'] = [14, 20, 14, 11, 18, 20, 32, 44].map(w => ({ wch: w })); p['!cols'] = [14, 13, 16, 14, 18, 18, 24].map(w => ({ wch: w }));
    const h = XLSX.utils.aoa_to_sheet([['How to fill this file'], [''],
      ['Customers sheet: one row per booking. Mobile Number and Name are required. Existing customers (same mobile) are updated; blank cells keep their current value.'],
      ['Payments sheet: one row per payment received. Mobile Number must match a customer. Amount in rupees, no commas needed.'],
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
