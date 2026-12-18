/* The G7 Delegation · page interactions */
(function () {
  'use strict';

  /* Mobile navigation */
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav.classList.toggle('is-open', !open);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        toggle.setAttribute('aria-expanded', 'false');
        nav.classList.remove('is-open');
      }
    });
  }

  /* Reading progress */
  var bar = document.querySelector('.read-progress span');
  var ticking = false;
  function updateProgress() {
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    var p = max > 0 ? h.scrollTop / max : 0;
    if (bar) bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { requestAnimationFrame(updateProgress); ticking = true; }
  }, { passive: true });
  updateProgress();

  /* Scrollspy */
  var links = nav ? Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]')) : [];
  var sections = links.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var current = null;
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) current = entry.target.id;
      });
      links.forEach(function (a) {
        a.classList.toggle('is-active', a.getAttribute('href') === '#' + current);
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { spy.observe(s); });
  }

  /* Reveal on scroll */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* Tabs (WAI-ARIA pattern) */
  document.querySelectorAll('[data-tabs]').forEach(function (wrap) {
    var tabs = Array.prototype.slice.call(wrap.querySelectorAll('[role="tab"]'));
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); select(next, true); }
      });
    });
  });

  /* Bar chart tooltip */
  document.querySelectorAll('.bars').forEach(function (fig) {
    var tip = fig.querySelector('.bar-tip');
    if (!tip) return;
    function show(row) {
      var fr = fig.getBoundingClientRect();
      var tr = row.querySelector('.bar-track').getBoundingClientRect();
      var fill = row.querySelector('.bar-fill').getBoundingClientRect();
      tip.textContent = row.getAttribute('data-tip');
      var x = Math.min(Math.max(fill.right - fr.left, 90), fr.width - 90);
      tip.style.left = x + 'px';
      tip.style.top = (tr.top - fr.top - 8) + 'px';
      tip.classList.add('is-on');
    }
    function hide() { tip.classList.remove('is-on'); }
    fig.querySelectorAll('.bar-row').forEach(function (row) {
      row.addEventListener('mouseenter', function () { show(row); });
      row.addEventListener('mouseleave', hide);
      row.addEventListener('focus', function () { show(row); });
      row.addEventListener('blur', hide);
    });
  });
})();

/* Gallery lightbox */
(function () {
  'use strict';
  var dlg = document.querySelector('.lightbox');
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.g-open'));
  if (!dlg || !buttons.length || typeof dlg.showModal !== 'function') return;
  var img = dlg.querySelector('.lb-img');
  var cap = dlg.querySelector('.lb-cap');
  var credit = dlg.querySelector('.lb-credit');
  var index = 0;

  function show(i) {
    index = (i + buttons.length) % buttons.length;
    var btn = buttons[index];
    var fig = btn.closest('figure');
    var thumb = btn.querySelector('img');
    img.src = btn.getAttribute('data-full');
    img.alt = thumb ? thumb.alt : '';
    cap.textContent = fig.querySelector('.g-cap').textContent;
    credit.innerHTML = fig.querySelector('.g-credit').innerHTML;
  }

  buttons.forEach(function (btn, i) {
    btn.addEventListener('click', function () {
      show(i);
      dlg.showModal();
    });
  });
  dlg.querySelector('.lb-prev').addEventListener('click', function () { show(index - 1); });
  dlg.querySelector('.lb-next').addEventListener('click', function () { show(index + 1); });
  dlg.querySelector('.lb-close').addEventListener('click', function () { dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
  });
  dlg.addEventListener('close', function () {
    var b = buttons[index];
    if (b) b.focus();
  });
})();
