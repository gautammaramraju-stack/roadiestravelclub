/* U9: WhatsApp float visibility rules + sound button ARIA/tap polish (behaviour stays in site.js) */
(function () {
  'use strict';
  var wa = document.querySelector('.wa-float');
  if (wa) {
    var mq = window.matchMedia('(max-width: 767px)');
    var started = false, blockers = new Set(), focused = false;
    wa.classList.add('rtc-wa');
    function update() {
      var navOpen = document.body.classList.contains('nav-open');
      var modal = document.querySelector('[aria-modal="true"].open, [aria-modal="true"][open], #lightbox.open');
      var hide = !started || navOpen || !!modal || (focused && mq.matches) || blockers.size > 0;
      wa.classList.toggle('rtc-wa-on', !hide);
      if (hide) wa.setAttribute('tabindex', '-1'); else wa.removeAttribute('tabindex');
      wa.setAttribute('aria-hidden', hide ? 'true' : 'false');
    }
    function start() { if (started) return; started = true; window.removeEventListener('scroll', start); update(); }
    window.addEventListener('scroll', start, { passive: true });
    setTimeout(start, 1500);
    var mo = new MutationObserver(update);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    document.querySelectorAll('[role=dialog], #lightbox').forEach(function (d) { mo.observe(d, { attributes: true, attributeFilter: ['class', 'open'] }); });
    var isField = function (el) { return el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=""], [contenteditable=true]'); };
    document.addEventListener('focusin', function (e) { if (isField(e.target)) { focused = true; update(); } });
    document.addEventListener('focusout', function () { setTimeout(function () { focused = isField(document.activeElement); update(); }, 60); });
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (ents) {
        ents.forEach(function (en) {
          var mobileOnly = en.target.matches('.hx-ctas');
          if (en.isIntersecting && (!mobileOnly || mq.matches)) blockers.add(en.target); else blockers.delete(en.target);
        });
        update();
      }, { threshold: 0.01 });
      var watch = function () {
        document.querySelectorAll('.site-footer, #bk-checkout button[type=submit], .hx-ctas').forEach(function (el) { if (!el._rtcWa) { el._rtcWa = 1; io.observe(el); } });
      };
      watch();
      window.addEventListener('load', watch);
      if (mq.addEventListener) mq.addEventListener('change', function () { blockers.forEach(function (el) { if (el.matches('.hx-ctas') && !mq.matches) blockers.delete(el); }); io.disconnect(); document.querySelectorAll('.site-footer, #bk-checkout button[type=submit], .hx-ctas').forEach(function (el) { io.observe(el); }); });
    }
    update();
  }
  var sb = document.querySelector('.sound-btn');
  if (sb) {
    if (!sb.hasAttribute('aria-pressed')) sb.setAttribute('aria-pressed', sb.classList.contains('on') ? 'true' : 'false');
    var tm;
    sb.addEventListener('pointerdown', function () { sb.classList.add('rtc-tap'); clearTimeout(tm); tm = setTimeout(function () { sb.classList.remove('rtc-tap'); }, 220); }, { passive: true });
  }
})();
