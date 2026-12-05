/* U6 — discovery cards, day carousel, Rajasthan accordion, lightbox polish */
(() => {
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // whole-card click: cards with exactly one link and no other controls get a stretched link
  $$('.soon, .daycard, .wcard, .fare, .bx, .hl-card, .tile, .tcard').forEach(card => {
    const links = $$('a[href]', card), ctrls = $$('button, input, select, textarea, summary, video[controls]', card);
    if (links.length === 1 && !ctrls.length) { card.classList.add('ux-stretch'); links[0].classList.add('ux-stretch-link'); }
  });

  // day carousel: arrow end-states + keyboard arrows
  const days = document.getElementById('days');
  if (days) {
    const prev = document.querySelector('.dn-prev'), next = document.querySelector('.dn-next');
    const step = () => (days.querySelector('.daycard')?.getBoundingClientRect().width || 280) + 18;
    const sync = () => {
      const max = days.scrollWidth - days.clientWidth - 2;
      const c = days.querySelector('.daycard');
      const min = c ? Math.min(max, c.getBoundingClientRect().left - days.getBoundingClientRect().left + days.scrollLeft) : 0;
      if (prev) prev.disabled = days.scrollLeft <= min + 2;
      if (next) next.disabled = days.scrollLeft >= max;
    };
    let raf = 0;
    days.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('load', sync);
    sync();
    // keep focus usable when a button disables under the pointer/keyboard
    [prev, next].forEach((b, i) => b && b.addEventListener('click', () => setTimeout(() => {
      if (b.disabled && document.activeElement === document.body) (i ? prev : next)?.focus();
    }, 450)));
    if (!days.hasAttribute('tabindex')) days.tabIndex = 0;
    if (!days.getAttribute('aria-label')) days.setAttribute('aria-label', 'Day-by-day itinerary, use arrow keys to scroll');
    days.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const behavior = reduce() ? 'auto' : 'smooth';
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') days.scrollBy({ left: e.key === 'ArrowRight' ? step() : -step(), behavior });
      else if (e.key === 'Home' || e.key === 'End') days.scrollTo({ left: e.key === 'Home' ? 0 : days.scrollWidth, behavior });
      else return;
      e.preventDefault();
    });
  }

  // Rajasthan accordion: smooth height on open/close, aria-expanded mirrored on summary
  $$('details.rj-day').forEach(d => {
    const s = d.querySelector('summary'); if (!s) return;
    const setAria = () => s.setAttribute('aria-expanded', d.open ? 'true' : 'false');
    setAria(); d.addEventListener('toggle', setAria);
    let anim = null, want = d.open;
    s.addEventListener('click', e => {
      if (reduce() || !d.animate) { want = !d.open; return; }
      e.preventDefault();
      const start = d.offsetHeight;
      if (anim) { anim.onfinish = null; anim.cancel(); }
      want = !want;
      d.classList.add('ux-anim');
      d.open = true;
      const end = want ? d.offsetHeight : s.offsetHeight;
      anim = d.animate({ height: [start + 'px', end + 'px'] }, { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
      anim.onfinish = () => { d.open = want; d.classList.remove('ux-anim'); anim = null; };
    });
  });

  // lightbox: keep Tab inside while open (Esc/backdrop/focus return live in site.js)
  const lb = document.getElementById('lightbox');
  if (lb) lb.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !lb.classList.contains('open')) return;
    const f = $$('button, video[controls], [href], [tabindex]:not([tabindex="-1"])', lb).filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
})();
