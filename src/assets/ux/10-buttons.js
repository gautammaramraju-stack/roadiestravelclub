/* 10-buttons: touch :active enabler + RTCUX.btn state helper (U1) */
(function(){
  // iOS Safari only applies :active when a touch listener exists
  document.addEventListener('touchstart', function(){}, {passive:true});

  var timers = new WeakMap();
  function clear(el){
    var t = timers.get(el); if (t) { clearTimeout(t); timers.delete(el); }
    el.classList.remove('is-success','is-error');
  }
  function saveLabel(el){ if (el.dataset.uxLabel == null) el.dataset.uxLabel = el.innerHTML; }
  function restore(el){
    if (el.dataset.uxLabel != null) { el.innerHTML = el.dataset.uxLabel; delete el.dataset.uxLabel; }
    el.style.minWidth = '';
  }
  function lockWidth(el){ el.style.minWidth = el.getBoundingClientRect().width + 'px'; }

  function loading(el, on){
    if (!el) return;
    clear(el);
    if (on === false) {
      el.classList.remove('is-loading');
      el.removeAttribute('aria-busy');
      if (el.dataset.uxWasDisabled !== '1' && 'disabled' in el) el.disabled = false;
      delete el.dataset.uxWasDisabled;
      restore(el);
      return;
    }
    if (el.classList.contains('is-loading')) return;
    lockWidth(el);
    el.dataset.uxWasDisabled = el.disabled ? '1' : '0';
    el.classList.add('is-loading');
    el.setAttribute('aria-busy', 'true');
  }
  function flash(el, cls, msg, ms){
    if (!el) return;
    if (el.classList.contains('is-loading')) loading(el, false);
    clear(el);
    if (msg) { lockWidth(el); saveLabel(el); el.textContent = msg; }
    void el.offsetWidth; // restart animation
    el.classList.add(cls);
    timers.set(el, setTimeout(function(){ el.classList.remove(cls); restore(el); timers.delete(el); }, ms));
  }

  window.RTCUX = window.RTCUX || {};
  window.RTCUX.btn = {
    loading: loading,
    success: function(el, msg){ flash(el, 'is-success', msg, 1800); },
    error: function(el, msg){ flash(el, 'is-error', msg, msg ? 2200 : 400); }
  };
})();
