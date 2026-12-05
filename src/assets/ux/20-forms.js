/* 20-forms: mobile keyboard hints + per-form sessionStorage drafts for website enquiry forms (not booking/dashboard) */
(() => {
  const forms = [...document.querySelectorAll('form.enquiry-form')];
  if (!forms.length) return;
  const hints = {
    name: { autocomplete: 'name', autocapitalize: 'words', enterkeyhint: 'next' },
    mobile: { type: 'tel', inputmode: 'numeric', autocomplete: 'tel-national', enterkeyhint: 'next', maxlength: '14' },
    whatsapp: { type: 'tel', inputmode: 'numeric', autocomplete: 'tel-national', enterkeyhint: 'next', maxlength: '14' },
    email: { type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'next' },
    travellers: { inputmode: 'numeric', enterkeyhint: 'next' },
    message: { enterkeyhint: 'send' },
  };
  const skip = new Set(['t', 'website', 'hp', 'company_url']);
  const params = new URLSearchParams(location.search);
  forms.forEach((form, i) => {
    Object.entries(hints).forEach(([n, attrs]) => {
      const el = form.elements[n]; if (!el || !el.tagName || el.tagName === 'SELECT') return;
      Object.entries(attrs).forEach(([a, v]) => { if (a === 'inputmode' || !el.hasAttribute(a)) el.setAttribute(a, v); });
    });
    // drafts: keep typed values if the visitor navigates away and back
    const key = `rtc_draft:${location.pathname}:${form.classList.contains('reg-form') ? 'reg' : i}`;
    const fields = () => [...form.elements].filter(el => el.name && !skip.has(el.name) && !el.closest('.hp') && !el.closest('[hidden]') && el.type !== 'hidden' && el.type !== 'submit' && el.type !== 'button');
    try {
      const d = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (d) fields().forEach(el => {
        if (!(el.name in d) || d[el.name] === '') return;
        if (el.name === 'tour' && params.has('tour')) return; // URL preselection wins
        if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === d[el.name])) return;
        el.value = d[el.name];
      });
    } catch {}
    let tm;
    const save = () => { clearTimeout(tm); tm = setTimeout(() => {
      const d = {}; let any = false;
      fields().forEach(el => { d[el.name] = el.value; if (el.value && el.name !== 'travellers' && el.name !== 'tour' && el.name !== 'city') any = true; });
      try { any ? sessionStorage.setItem(key, JSON.stringify(d)) : sessionStorage.removeItem(key); } catch {}
    }, 250); };
    form.addEventListener('input', save);
    form.addEventListener('change', save);
    form.addEventListener('rtc:enquiry-sent', () => { clearTimeout(tm); try { sessionStorage.removeItem(key); } catch {} });
    addEventListener('pagehide', () => { if (tm) { clearTimeout(tm); tm = 0; save(); } });
  });
})();
