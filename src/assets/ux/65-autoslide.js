// Day-by-day carousel slides itself: one day every 15s with an eased glide, loops back to Day 1.
// Pauses on touch/hover/focus/drag, resumes 8s after the visitor stops; runs only while on screen and the tab is visible.
(() => {
  const days = document.getElementById('days');
  if (!days || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cards = () => [...days.querySelectorAll('.daycard')];
  if (cards().length < 2) return;
  const next = document.querySelector('.dn-next');
  const INTERVAL = window.RTC_AUTOSLIDE_MS || 15000, RESUME = window.RTC_AUTOSLIDE_MS ? 1200 : 8000, GLIDE = 950;
  let timer = 0, resumeT = 0, anim = 0, visible = false, paused = false, startPos = null;
  const home = () => (startPos == null ? target(cards()[0]) : startPos);
  const padL = () => parseFloat(getComputedStyle(days).paddingLeft) || 0;
  const target = c => days.scrollLeft + (c.getBoundingClientRect().left - days.getBoundingClientRect().left) - padL();
  const current = () => { const cs = cards(); let best = 0, d = 1e9; cs.forEach((c, i) => { const x = Math.abs(target(c) - days.scrollLeft); if (x < d) { d = x; best = i; } }); return best; };
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function glideTo(x) {
    cancelAnimationFrame(anim);
    const from = days.scrollLeft, max = days.scrollWidth - days.clientWidth, to = Math.max(0, Math.min(max, x)), t0 = performance.now();
    const dur = Math.min(1400, GLIDE + Math.abs(to - from) * 0.08);
    days.classList.add('rtc-gliding');
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      days.scrollLeft = from + (to - from) * ease(k);
      if (k < 1) anim = requestAnimationFrame(step); else { days.classList.remove('rtc-gliding'); anim = 0; }
    };
    anim = requestAnimationFrame(step);
  }
  let idx = 0;
  const posOf = k => { const cs = cards(); return home() + (target(cs[k]) - target(cs[0])); }; // anchored to Day 1's natural resting spot
  function advance() {
    const cs = cards(), max = days.scrollWidth - days.clientWidth - 2;
    idx = (idx + 1 >= cs.length || days.scrollLeft >= max) ? 0 : idx + 1;
    glideTo(idx === 0 ? home() : posOf(idx));
    schedule();
  }
  function ring(on) {
    if (!next) return;
    next.classList.remove('rtc-run'); void next.offsetWidth;
    if (on) { next.style.setProperty('--rtc-dur', INTERVAL + 'ms'); next.classList.add('rtc-run'); }
  }
  function schedule() {
    if (startPos == null && visible) startPos = days.scrollLeft; // Day 1's natural resting position
    clearTimeout(timer);
    if (!visible || paused || document.hidden) { ring(false); return; }
    ring(true); timer = setTimeout(advance, INTERVAL);
  }
  function hold() { // visitor is interacting: stop now, resume a little after they stop
    paused = true; clearTimeout(timer); clearTimeout(resumeT); ring(false);
    if (anim) { cancelAnimationFrame(anim); anim = 0; days.classList.remove('rtc-gliding'); }
    resumeT = setTimeout(() => { paused = false; idx = current(); schedule(); }, RESUME);
  }
  ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(t => days.addEventListener(t, hold, { passive: true }));
  days.addEventListener('mouseenter', () => { paused = true; clearTimeout(timer); clearTimeout(resumeT); ring(false); if (anim) { cancelAnimationFrame(anim); anim = 0; days.classList.remove('rtc-gliding'); } });
  days.addEventListener('mouseleave', () => { clearTimeout(resumeT); resumeT = setTimeout(() => { paused = false; schedule(); }, 1500); });
  days.addEventListener('focusin', hold);
  document.querySelectorAll('.dn-prev, .dn-next').forEach(b => b.addEventListener('click', hold));
  document.addEventListener('visibilitychange', schedule);
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; schedule(); }, { threshold: 0.45 }).observe(days);
  else { visible = true; schedule(); }
})();
