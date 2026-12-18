/* The G7 Delegation · Theory lab
   Theory explorer, "Which lens?" quiz, and flip cards for Ruggie's traits.
   All text shown comes from the delegation's reflection (Sections 2.1.1 and 2.1.2). */
(function () {
  'use strict';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Theory explorer ---------- */
  var ex = document.querySelector('[data-explorer]');
  if (ex) {
    var cells = Array.prototype.slice.call(ex.querySelectorAll('.ex-cell'));
    var panel = ex.querySelector('.ex-panel');

    var select = function (cell, opts) {
      cells.forEach(function (c) {
        var on = c === cell;
        c.setAttribute('aria-pressed', String(on));
        c.classList.toggle('is-active', on);
        var d = document.getElementById(c.getAttribute('aria-controls'));
        if (d) d.classList.toggle('is-active', on);
      });
      ex.querySelectorAll('.ex-rowhead, .ex-colhead').forEach(function (h) {
        h.classList.toggle('is-current', h.getAttribute('data-row') === cell.getAttribute('data-row') ||
          h.getAttribute('data-col') === cell.getAttribute('data-col'));
      });
      if (opts && opts.scroll && window.innerWidth < 720) {
        panel.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
      }
    };

    var highlight = function (cell, on) {
      ex.querySelectorAll('.ex-rowhead, .ex-colhead').forEach(function (h) {
        var match = h.getAttribute('data-row') === cell.getAttribute('data-row') ||
          h.getAttribute('data-col') === cell.getAttribute('data-col');
        h.classList.toggle('is-hover', on && match);
      });
    };

    cells.forEach(function (cell) {
      cell.addEventListener('click', function () { select(cell, { scroll: true }); });
      cell.addEventListener('mouseenter', function () { highlight(cell, true); });
      cell.addEventListener('mouseleave', function () { highlight(cell, false); });
      cell.addEventListener('keydown', function (e) {
        var r = +cell.getAttribute('data-r'), c = +cell.getAttribute('data-c');
        if (e.key === 'ArrowRight') c++;
        else if (e.key === 'ArrowLeft') c--;
        else if (e.key === 'ArrowDown') r++;
        else if (e.key === 'ArrowUp') r--;
        else return;
        var next = ex.querySelector('.ex-cell[data-r="' + r + '"][data-c="' + c + '"]');
        if (next) { e.preventDefault(); next.focus(); select(next); }
      });
    });
    if (cells.length) select(cells[0]);
  }

  /* Open the full-text panel when a footnote back-link points inside it */
  function revealTarget(hash) {
    if (!hash || hash.length < 2) return;
    var target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!target) return;
    var det = target.closest('details');
    if (det && !det.open) det.open = true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a) revealTarget(a.getAttribute('href'));
  });
  window.addEventListener('hashchange', function () { revealTarget(location.hash); });
  revealTarget(location.hash);

  /* ---------- "Which lens?" quiz ---------- */
  var quiz = document.querySelector('[data-quiz]');
  if (quiz) {
    var LENSES = { r: 'Realism', l: 'Liberal Institutionalism', c: 'Constructivism' };
    var QUESTIONS = [
      {
        q: 'At the Space Summit, the G7 rejected a sweeping new international debris-sharing body that could expose sensitive defense telemetry, and proposed strengthening existing space situational awareness services instead.',
        a: 'r',
        why: 'From a realist perspective, states closely guard dual-use space capabilities because data transparency can create military vulnerabilities.'
      },
      {
        q: 'Developing blocs invoked Paris Agreement Article 9.1 ("provide"), while the G7 leaned on Article 9.3 ("mobilizing").',
        a: 'c',
        why: 'Constructivist contestation centered sharply on treaty wording: developing blocs framed climate finance as a moral and legal duty of historic emitters, whereas our delegation leaned on Article 9.3 to redefine responsibility around systemic efficiency and transparency.'
      },
      {
        q: 'Cooperation on orbital debris remained viable because states relied on established legal regimes, from the 1967 Outer Space Treaty to UN General Assembly Resolution 77/41.',
        a: 'l',
        why: 'Those established legal regimes prevented an unregulated "tragedy of the commons" in low Earth orbit.'
      },
      {
        q: "The United States briefly aligned with India and South Africa against the European Union's Carbon Border Adjustment Mechanism.",
        a: 'r',
        why: 'National economic competitiveness shaped bargaining lines; Washington viewed CBAM as a unilateral border tax threatening trade sovereignty. Whenever binding obligations impose asymmetric costs or constrain strategic autonomy, realist incentives push states toward deadlock or exit.'
      },
      {
        q: 'The G7 pointed to roughly USD 103 billion in climate finance from multilateral development banks in 2025, against less than USD 4 billion through UNFCCC funds.',
        a: 'l',
        why: 'The delegation used this institutionalist logic to argue that overlapping institutions efficiently mobilize private capital and manage shared climate risks.'
      },
      {
        q: 'The OECD remains difficult to join even for high-income Asian economies such as Singapore.',
        a: 'c',
        why: 'OECD membership extends beyond economic wealth to embody a Western-style governance identity rooted in the Washington Consensus and rigorous regulatory standards.'
      }
    ];

    var body = quiz.querySelector('.quiz-body');
    var idx = 0, score = 0, results = [];

    var el = function (tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };

    var progress = function () {
      var wrap = el('ol', 'quiz-dots');
      wrap.setAttribute('aria-hidden', 'true');
      QUESTIONS.forEach(function (_, i) {
        var d = el('li', 'quiz-dot');
        if (i < results.length) d.classList.add(results[i] ? 'is-right' : 'is-wrong');
        if (i === idx && results.length === idx) d.classList.add('is-now');
        wrap.appendChild(d);
      });
      return wrap;
    };

    var render = function () {
      body.innerHTML = '';
      if (idx >= QUESTIONS.length) return renderEnd();
      var item = QUESTIONS[idx];
      body.appendChild(progress());
      body.appendChild(el('p', 'quiz-count', 'Question ' + (idx + 1) + ' of ' + QUESTIONS.length));
      var q = el('p', 'quiz-q', item.q);
      q.id = 'quiz-q-' + idx;
      body.appendChild(q);
      var choices = el('div', 'quiz-choices');
      choices.setAttribute('role', 'group');
      choices.setAttribute('aria-labelledby', q.id);
      Object.keys(LENSES).forEach(function (k) {
        var b = el('button', 'quiz-choice', LENSES[k]);
        b.type = 'button';
        b.setAttribute('data-k', k);
        b.addEventListener('click', function () { answer(k, choices); });
        choices.appendChild(b);
      });
      body.appendChild(choices);
      var fb = el('div', 'quiz-feedback');
      fb.setAttribute('aria-live', 'polite');
      body.appendChild(fb);
    };

    var answer = function (k, choices) {
      var item = QUESTIONS[idx];
      var right = k === item.a;
      if (right) score++;
      results.push(right);
      choices.querySelectorAll('button').forEach(function (b) {
        b.disabled = true;
        var bk = b.getAttribute('data-k');
        if (bk === item.a) { b.classList.add('is-right'); b.insertAdjacentText('afterbegin', '\u2713 '); }
        else if (bk === k) { b.classList.add('is-wrong'); b.insertAdjacentText('afterbegin', '\u2717 '); }
      });
      var fb = body.querySelector('.quiz-feedback');
      fb.appendChild(el('p', 'quiz-verdict ' + (right ? 'is-right' : 'is-wrong'),
        right ? 'Correct: the reflection reads this through ' + LENSES[item.a] + '.'
              : 'Not quite: the reflection reads this through ' + LENSES[item.a] + '.'));
      fb.appendChild(el('p', 'quiz-why', item.why));
      fb.appendChild(el('p', 'quiz-src', 'Source: Section 2.1.1, From theory to practice'));
      var next = el('button', 'btn quiz-next', idx + 1 < QUESTIONS.length ? 'Next question' : 'See my result');
      next.type = 'button';
      next.addEventListener('click', function () { idx++; render(); focusQuestion(); });
      fb.appendChild(next);
      var dots = body.querySelector('.quiz-dots');
      if (dots) body.replaceChild(progress(), dots);
      next.focus();
    };

    var focusQuestion = function () {
      var first = body.querySelector('.quiz-choice, .quiz-restart');
      if (first) first.focus({ preventScroll: true });
    };

    var renderEnd = function () {
      body.appendChild(progress());
      body.appendChild(el('p', 'quiz-count', 'Result'));
      body.appendChild(el('p', 'quiz-score', score + ' / ' + QUESTIONS.length));
      body.appendChild(el('p', 'quiz-q',
        'You matched the reflection\'s lens on ' + score + ' of ' + QUESTIONS.length + ' cases.'));
      body.appendChild(el('p', 'quiz-why',
        'Understanding how all three forces operate simultaneously allowed our G7 delegation to move beyond textbook theory and negotiate as practitioners.'));
      var again = el('button', 'btn quiz-restart', 'Try again');
      again.type = 'button';
      again.addEventListener('click', function () { idx = 0; score = 0; results = []; render(); focusQuestion(); });
      body.appendChild(again);
    };

    render();
  }

  /* ---------- Flip cards ---------- */
  var flips = Array.prototype.slice.call(document.querySelectorAll('.flip'));
  if (flips.length) {
    var setFlip = function (card, back) {
      card.classList.toggle('is-flipped', back);
      var front = card.querySelector('.flip-front'), rear = card.querySelector('.flip-back');
      front.setAttribute('aria-hidden', String(back));
      rear.setAttribute('aria-hidden', String(!back));
      if ('inert' in front) { front.inert = back; rear.inert = !back; }
      card.querySelector('.flip-front .flip-btn').setAttribute('aria-expanded', String(back));
    };
    var allBtns = Array.prototype.slice.call(document.querySelectorAll('[data-flip-all]'));
    var syncAll = function () {
      var backs = flips.filter(function (f) { return f.classList.contains('is-flipped'); }).length;
      allBtns.forEach(function (b) {
        var mode = b.getAttribute('data-flip-all');
        b.setAttribute('aria-pressed', String(mode === 'back' ? backs === flips.length : backs === 0));
      });
    };
    flips.forEach(function (card) {
      setFlip(card, false);
      card.querySelector('.flip-front .flip-btn').addEventListener('click', function () {
        setFlip(card, true); syncAll();
        card.querySelector('.flip-back .flip-btn').focus({ preventScroll: true });
      });
      card.querySelector('.flip-back .flip-btn').addEventListener('click', function () {
        setFlip(card, false); syncAll();
        card.querySelector('.flip-front .flip-btn').focus({ preventScroll: true });
      });
    });
    allBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var back = b.getAttribute('data-flip-all') === 'back';
        flips.forEach(function (f) { setFlip(f, back); });
        syncAll();
      });
    });
  }
})();
