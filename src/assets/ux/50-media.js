/* 50-media: fade lazy images in once decoded; images already loaded/cached are left untouched (no blank flash). */
(function () {
  function prep(img) {
    if (img.dataset.mf || img.complete) return;
    img.dataset.mf = '1';
    img.classList.add('m-fade');
    var done = function () { img.classList.add('m-in'); };
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }
  function scan(root) { (root || document).querySelectorAll('img[loading="lazy"]').forEach(prep); }
  scan();
  if ('MutationObserver' in window) new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.tagName === 'IMG' && n.loading === 'lazy') prep(n); else if (n.querySelectorAll) scan(n); } }); });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
