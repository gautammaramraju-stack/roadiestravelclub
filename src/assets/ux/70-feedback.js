/* U9: global toast API + offline/online awareness */
(function () {
  'use strict';
  var U = window.RTCUX = window.RTCUX || {};
  if (U.toast) return;
  var box;
  function host() {
    if (box && document.body.contains(box)) return box;
    box = document.createElement('div');
    box.className = 'rtc-toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-atomic', 'false');
    document.body.appendChild(box);
    return box;
  }
  function dismiss(t) {
    if (!t || t._gone) return;
    t._gone = true; clearTimeout(t._tm);
    t.classList.remove('in'); t.classList.add('out');
    var rm = function () { if (t.parentNode) t.parentNode.removeChild(t); };
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    reduce ? rm() : setTimeout(rm, 240);
  }
  U.toast = function (msg, opts) {
    opts = opts || {};
    var type = /^(success|error|info)$/.test(opts.type) ? opts.type : 'info';
    var b = host();
    // collapse identical message already showing
    var kids = [].slice.call(b.children).filter(function (k) { return !k._gone; });
    for (var i = 0; i < kids.length; i++) if (kids[i]._msg === msg) dismiss(kids[i]);
    kids = [].slice.call(b.children).filter(function (k) { return !k._gone; });
    while (kids.length >= 2) dismiss(kids.shift());
    var t = document.createElement('div');
    t.className = 'rtc-toast'; t.dataset.type = type; t._msg = msg;
    if (type === 'error') t.setAttribute('role', 'alert');
    var m = document.createElement('span'); m.className = 'rtc-t-msg'; m.textContent = msg; t.appendChild(m);
    if (type === 'error' || opts.close) {
      var x = document.createElement('button');
      x.type = 'button'; x.className = 'rtc-t-x'; x.setAttribute('aria-label', 'Dismiss'); x.innerHTML = '&times;';
      x.addEventListener('click', function () { dismiss(t); });
      t.appendChild(x);
    }
    b.appendChild(t);
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('in'); }); });
    var ms = opts.timeout != null ? opts.timeout : (type === 'error' ? 6000 : 3500);
    var arm = function () { if (ms > 0) t._tm = setTimeout(function () { dismiss(t); }, ms); };
    t.addEventListener('mouseenter', function () { clearTimeout(t._tm); });
    t.addEventListener('mouseleave', arm);
    arm();
    return { dismiss: function () { dismiss(t); } };
  };
  // connection awareness
  var wasOff = false;
  window.addEventListener('offline', function () { wasOff = true; U.toast("You're offline — we'll keep what you typed", { type: 'info', timeout: 6000 }); });
  window.addEventListener('online', function () { if (!wasOff) return; wasOff = false; U.toast("You're back online", { type: 'success' }); });
})();
