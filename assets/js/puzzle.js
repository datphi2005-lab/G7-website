/* The G7 Delegation · jigsaw puzzle
   Canvas jigsaw with interlocking pieces, drag and drop (mouse, pen, touch),
   neighbor joining and board snapping. No external libraries. */
(function () {
  'use strict';

  var root = document.querySelector('[data-puzzle]');
  if (!root || !window.Path2D) return;

  var stage = root.querySelector('.puzzle-stage');
  var canvas = stage.querySelector('canvas');
  var ctx = canvas.getContext('2d');
  var hit = document.createElement('canvas').getContext('2d');
  var loadingEl = stage.querySelector('.puzzle-loading');
  var doneEl = stage.querySelector('.puzzle-complete');
  var doneStats = doneEl.querySelector('[data-complete-stats]');
  var elPlaced = root.querySelector('[data-stat="placed"]');
  var elTotal = root.querySelector('[data-stat="total"]');
  var elTime = root.querySelector('[data-stat="time"]');
  var elMoves = root.querySelector('[data-stat="moves"]');
  var elLive = root.querySelector('[data-live]');
  var btnGuide = root.querySelector('[data-action="guide"]');
  var levelBtns = Array.prototype.slice.call(root.querySelectorAll('[data-level]'));

  var LEVELS = { easy: [4, 3], medium: [6, 4], hard: [8, 6] };
  var DR = [-1, 0, 1, 0];
  var DC = [0, 1, 0, -1];
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var img = new Image();
  var IW = 0, IH = 0;
  var level = 'easy', cols = 4, rows = 3, cw = 0, ch = 0, PAD = 0;
  var pieces = [], grid = [], groups = {}, order = [], nextGid = 0;
  var layout = null, scale = 1, dpr = 1, renderedScale = 0;
  var drag = null, moves = 0, placed = 0, startTime = 0, timerId = 0;
  var finished = false, finishedAt = 0, revealed = false;
  var showGuide = false, flashes = [], anim = null, frameQueued = false, ready = false;

  /* ---------- geometry ---------- */

  function edgePoints(x0, y0, x1, y1, E) {
    // Classic tab profile: three cubic segments along the edge.
    var ux = x1 - x0, uy = y1 - y0, nx = -uy, ny = ux, s = E.s, t = 0.1;
    function P(l, w) { return [x0 + ux * l + nx * w * s, y0 + uy * l + ny * w * s]; }
    return [
      P(0, 0),
      P(0.2, E.a), P(0.5 + E.b + E.d, -t + E.c), P(0.5 - t + E.b, t + E.c),
      P(0.5 - 2 * t + E.b - E.d, 3 * t + E.c), P(0.5 + 2 * t + E.b - E.d, 3 * t + E.c), P(0.5 + t + E.b, t + E.c),
      P(0.5 + E.b + E.d, -t + E.c), P(0.8, E.e), P(1, 0)
    ];
  }

  function addEdge(path, pts, ex, ey, reverse) {
    if (!pts) { path.lineTo(ex, ey); return; }
    var q = reverse ? pts.slice().reverse() : pts;
    for (var i = 1; i < q.length; i += 3) {
      path.bezierCurveTo(q[i][0], q[i][1], q[i + 1][0], q[i + 1][1], q[i + 2][0], q[i + 2][1]);
    }
  }

  function randomEdge() {
    var J = 0.035;
    function j() { return (Math.random() * 2 - 1) * J; }
    return { s: Math.random() < 0.5 ? 1 : -1, a: j(), b: j(), c: j(), d: j(), e: j() };
  }

  function build() {
    var g = LEVELS[level];
    cols = g[0]; rows = g[1];
    cw = IW / cols; ch = IH / rows;
    PAD = Math.ceil(Math.max(cw, ch) * 0.32);

    var H = [], V = [], r, c;
    for (r = 0; r <= rows; r++) {
      H[r] = [];
      for (c = 0; c < cols; c++) {
        H[r][c] = (r === 0 || r === rows) ? null : edgePoints(c * cw, r * ch, (c + 1) * cw, r * ch, randomEdge());
      }
    }
    for (r = 0; r < rows; r++) {
      V[r] = [];
      for (c = 0; c <= cols; c++) {
        V[r][c] = (c === 0 || c === cols) ? null : edgePoints(c * cw, r * ch, c * cw, (r + 1) * ch, randomEdge());
      }
    }

    pieces = []; grid = []; groups = {}; order = []; nextGid = 0;
    for (r = 0; r < rows; r++) {
      grid[r] = [];
      for (c = 0; c < cols; c++) {
        var x0 = c * cw, y0 = r * ch, x1 = x0 + cw, y1 = y0 + ch;
        var path = new Path2D();
        path.moveTo(x0, y0);
        addEdge(path, H[r][c], x1, y0, false);
        addEdge(path, V[r][c + 1], x1, y1, false);
        addEdge(path, H[r + 1][c], x0, y1, true);
        addEdge(path, V[r][c], x0, y0, true);
        path.closePath();
        var gid = nextGid++;
        var p = { r: r, c: c, path: path, x: 0, y: 0, gid: gid, cv: null };
        groups[gid] = { id: gid, pieces: [p], locked: false };
        order.push(gid);
        pieces.push(p);
        grid[r][c] = p;
      }
    }
    renderedScale = 0;
  }

  /* ---------- layout ---------- */

  function computeLayout() {
    var w = stage.clientWidth || 800;
    if (w >= 720) {
      var M = Math.round(IW * 0.36), T = Math.round(IH * 0.08);
      var Hs = IH + 2 * T;
      return {
        mobile: false, W: IW + 2 * M, H: Hs, bx: M, by: T,
        zones: [{ x: 0, y: 0, w: M, h: Hs }, { x: M + IW, y: 0, w: M, h: Hs }]
      };
    }
    var S = Math.round(IW * 0.04);
    var top = IH + 2 * S;
    var trayH = Math.round(IH * 1.15);
    return {
      mobile: true, W: IW + 2 * S, H: top + trayH, bx: S, by: S,
      zones: [{ x: 0, y: top - S * 0.5, w: IW + 2 * S, h: trayH + S * 0.5 }]
    };
  }

  function applyScale() {
    var w = stage.clientWidth || 800;
    scale = w / layout.W;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var hCss = layout.H * scale;
    canvas.style.height = hCss + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hCss * dpr);
    if (Math.abs(renderedScale - scale * dpr) > 1e-6) {
      pieces.forEach(renderPiece);
      renderedScale = scale * dpr;
    }
  }

  function renderPiece(p) {
    var s = scale * dpr;
    var cv = p.cv || (p.cv = document.createElement('canvas'));
    cv.width = Math.ceil((cw + 2 * PAD) * s);
    cv.height = Math.ceil((ch + 2 * PAD) * s);
    var g = cv.getContext('2d');
    g.setTransform(s, 0, 0, s, (PAD - p.c * cw) * s, (PAD - p.r * ch) * s);
    g.save();
    g.clip(p.path);
    var sx = Math.max(0, p.c * cw - PAD), sy = Math.max(0, p.r * ch - PAD);
    var sw = Math.min(IW, (p.c + 1) * cw + PAD) - sx, sh = Math.min(IH, (p.r + 1) * ch + PAD) - sy;
    g.drawImage(img, sx, sy, sw, sh, sx, sy, sw, sh);
    var px = 1 / scale;
    g.lineWidth = 2.6 * px;
    g.translate(px, px);
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.stroke(p.path);
    g.translate(-2 * px, -2 * px);
    g.strokeStyle = 'rgba(4,12,34,0.5)';
    g.stroke(p.path);
    g.restore();
    g.lineWidth = 0.9 * px;
    g.strokeStyle = 'rgba(4,12,34,0.65)';
    g.stroke(p.path);
  }

  /* ---------- groups ---------- */

  function moveGroup(g, dx, dy) {
    for (var i = 0; i < g.pieces.length; i++) { g.pieces[i].x += dx; g.pieces[i].y += dy; }
  }

  function bbox(g) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    g.pieces.forEach(function (p) {
      b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y);
      b.x1 = Math.max(b.x1, p.x + cw); b.y1 = Math.max(b.y1, p.y + ch);
    });
    return b;
  }

  function clampGroup(g) {
    var b = bbox(g), mx = cw * 0.25, my = ch * 0.25, dx = 0, dy = 0;
    if (b.x0 < -mx) dx = -mx - b.x0;
    else if (b.x1 > layout.W + mx) dx = layout.W + mx - b.x1;
    if (b.y0 < -my) dy = -my - b.y0;
    else if (b.y1 > layout.H + my) dy = layout.H + my - b.y1;
    if (dx || dy) moveGroup(g, dx, dy);
  }

  function toFront(gid) {
    var i = order.indexOf(gid);
    if (i > -1) order.splice(i, 1);
    order.push(gid);
  }

  function toBack(gid) {
    var i = order.indexOf(gid);
    if (i > -1) order.splice(i, 1);
    order.unshift(gid);
  }

  function merge(into, from) {
    from.pieces.forEach(function (p) { p.gid = into.id; into.pieces.push(p); });
    delete groups[from.id];
    var i = order.indexOf(from.id);
    if (i > -1) order.splice(i, 1);
  }

  function lock(g) {
    g.locked = true;
    toBack(g.id);
    placed += g.pieces.length;
    flash(g.pieces, 1);
    announce(placed === pieces.length ? '' : placed + ' of ' + pieces.length + ' pieces placed.');
    if (placed === pieces.length) complete();
  }

  function settle(g) {
    var th = Math.min(cw, ch) * 0.2;
    for (var guard = 0; guard < 128; guard++) {
      for (var i = 0; i < g.pieces.length; i++) {
        var p = g.pieces[i], tx = layout.bx + p.c * cw, ty = layout.by + p.r * ch;
        if (Math.abs(p.x - tx) < th && Math.abs(p.y - ty) < th) {
          moveGroup(g, tx - p.x, ty - p.y);
          lock(g);
          return;
        }
      }
      var joined = null;
      for (var a = 0; a < g.pieces.length && !joined; a++) {
        var q = g.pieces[a];
        for (var d = 0; d < 4; d++) {
          var nr = q.r + DR[d], nc = q.c + DC[d];
          if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
          var n = grid[nr][nc];
          if (n.gid === g.id) continue;
          var ng = groups[n.gid];
          if (ng.locked) continue;
          var ex = n.x - (q.x + DC[d] * cw), ey = n.y - (q.y + DR[d] * ch);
          if (Math.abs(ex) < th && Math.abs(ey) < th) {
            moveGroup(g, ex, ey);
            joined = ng;
            break;
          }
        }
      }
      if (!joined) return;
      flash(joined.pieces.concat(g.pieces), 0.6);
      merge(g, joined);
    }
  }

  /* ---------- scatter ---------- */

  function rangeRand(a, b) { return b <= a ? (a + b) / 2 : a + Math.random() * (b - a); }

  function scatter(list) {
    var zones = layout.zones;
    var total = zones.reduce(function (s, z) { return s + z.w * z.h; }, 0);
    var spots = [];
    pieces.forEach(function (p) {
      if (groups[p.gid].locked) return;
      if (list.indexOf(groups[p.gid]) === -1) spots.push({ x: p.x, y: p.y });
    });
    list.forEach(function (g) {
      var b = bbox(g), gw = b.x1 - b.x0, gh = b.y1 - b.y0;
      var best = null, bestD = -1;
      for (var k = 0; k < 28; k++) {
        var pick = Math.random() * total, z = zones[0];
        for (var zi = 0; zi < zones.length; zi++) { pick -= zones[zi].w * zones[zi].h; if (pick <= 0) { z = zones[zi]; break; } }
        var x = rangeRand(z.x + PAD * 0.35, z.x + z.w - gw - PAD * 0.35);
        var y = rangeRand(z.y + PAD * 0.35, z.y + z.h - gh - PAD * 0.35);
        // keep tabs inside the stage edges
        var E = PAD * 0.95;
        x = Math.min(Math.max(x, E), layout.W - gw - E);
        y = Math.min(Math.max(y, E), layout.H - gh - E);
        var dmin = Infinity;
        for (var s = 0; s < spots.length; s++) dmin = Math.min(dmin, Math.hypot(spots[s].x - x, spots[s].y - y));
        if (dmin > bestD) { bestD = dmin; best = { x: x, y: y }; }
      }
      spots.push(best);
      moveGroup(g, best.x - b.x0, best.y - b.y0);
    });
  }

  function placeSolved(g) {
    g.pieces.forEach(function (p) { p.x = layout.bx + p.c * cw; p.y = layout.by + p.r * ch; });
  }

  /* ---------- drawing ---------- */

  function invalidate() {
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(draw);
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function draw(now) {
    frameQueued = false;
    if (!ready) return;
    now = now || performance.now();
    var keepGoing = false;

    if (anim) {
      var t = Math.min(1, (now - anim.t0) / anim.dur);
      var e = 1 - Math.pow(1 - t, 3);
      anim.items.forEach(function (it) {
        it.p.x = it.fx + (it.tx - it.fx) * e;
        it.p.y = it.fy + (it.ty - it.fy) * e;
      });
      if (t >= 1) { var done = anim.done; anim = null; done(); }
      else keepGoing = true;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    var k = scale * dpr, u = 1 / scale;
    var bx = layout.bx, by = layout.by;
    ctx.setTransform(k, 0, 0, k, 0, 0);

    // Board
    roundRectPath(ctx, bx - 8 * u, by - 8 * u, IW + 16 * u, IH + 16 * u, 12 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.setLineDash([6 * u, 5 * u]);
    ctx.lineWidth = 1.2 * u;
    ctx.strokeStyle = 'rgba(203,218,243,0.4)';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (var c = 1; c < cols; c++) { ctx.moveTo(bx + c * cw, by); ctx.lineTo(bx + c * cw, by + IH); }
    for (var r = 1; r < rows; r++) { ctx.moveTo(bx, by + r * ch); ctx.lineTo(bx + IW, by + r * ch); }
    ctx.lineWidth = 1 * u;
    ctx.strokeStyle = 'rgba(203,218,243,0.1)';
    ctx.stroke();

    if (showGuide) {
      ctx.globalAlpha = 0.22;
      ctx.drawImage(img, bx, by, IW, IH);
      ctx.globalAlpha = 1;
    }

    // Pieces (locked groups first; each unlocked group casts one shadow, then draws clean)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (var i = 0; i < order.length; i++) {
      var g = groups[order[i]];
      if (!g) continue;
      var dragging = drag && drag.gid === g.id;
      if (!g.locked) {
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = (dragging ? 22 : 7) * dpr;
        ctx.shadowOffsetY = (dragging ? 10 : 3) * dpr;
        drawPieces(g);
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }
      drawPieces(g);
    }

    // Snap and join flashes
    if (flashes.length) {
      flashes = flashes.filter(function (f) { return now - f.t0 < 650; });
      flashes.forEach(function (f) {
        var a = (1 - (now - f.t0) / 650) * f.strength;
        f.pieces.forEach(function (p) {
          ctx.setTransform(k, 0, 0, k, (p.x - p.c * cw) * k, (p.y - p.r * ch) * k);
          ctx.lineWidth = 3.5 * u;
          ctx.strokeStyle = 'rgba(203,218,243,' + a.toFixed(3) + ')';
          ctx.stroke(p.path);
        });
      });
      if (flashes.length) keepGoing = true;
    }

    // Final clean photo fades in over the board
    if (finished) {
      var fa = reduceMotion ? 1 : Math.min(1, (now - finishedAt) / 700);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.globalAlpha = fa;
      ctx.drawImage(img, bx, by, IW, IH);
      ctx.globalAlpha = 1;
      if (fa < 1) keepGoing = true;
    }

    if (keepGoing) invalidate();
  }

  function drawPieces(g) {
    for (var j = 0; j < g.pieces.length; j++) {
      var p = g.pieces[j];
      ctx.drawImage(p.cv, (p.x - PAD) * scale, (p.y - PAD) * scale, p.cv.width / dpr, p.cv.height / dpr);
    }
  }

  function flash(list, strength) {
    if (reduceMotion) return;
    flashes.push({ pieces: list.slice(), t0: performance.now(), strength: strength });
    invalidate();
  }

  /* ---------- hit testing and input ---------- */

  function toUnits(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
  }

  function pieceAt(x, y) {
    for (var i = order.length - 1; i >= 0; i--) {
      var g = groups[order[i]];
      if (!g || g.locked) continue;
      for (var j = g.pieces.length - 1; j >= 0; j--) {
        var p = g.pieces[j], lx = x - p.x, ly = y - p.y;
        if (lx < -PAD || ly < -PAD || lx > cw + PAD || ly > ch + PAD) continue;
        if (hit.isPointInPath(p.path, lx + p.c * cw, ly + p.r * ch)) return p;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!ready || finished || anim) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var pt = toUnits(e);
    var p = pieceAt(pt.x, pt.y);
    if (!p) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    drag = { gid: p.gid, id: e.pointerId, anchor: p, ox: pt.x - p.x, oy: pt.y - p.y, moved: false };
    toFront(p.gid);
    canvas.classList.add('is-dragging');
    startTimer();
    invalidate();
  });

  canvas.addEventListener('pointermove', function (e) {
    var pt = toUnits(e);
    if (!drag) {
      if (e.pointerType === 'mouse' && ready && !finished) canvas.style.cursor = pieceAt(pt.x, pt.y) ? 'grab' : 'default';
      return;
    }
    if (e.pointerId !== drag.id) return;
    var g = groups[drag.gid];
    var dx = pt.x - drag.ox - drag.anchor.x, dy = pt.y - drag.oy - drag.anchor.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.5) drag.moved = true;
    moveGroup(g, dx, dy);
    clampGroup(g);
    invalidate();
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var g = groups[drag.gid], moved = drag.moved;
    drag = null;
    canvas.classList.remove('is-dragging');
    if (moved && g) { moves++; settle(g); updateStats(); }
    invalidate();
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  // Touch: block page scrolling only when the finger lands on a piece.
  canvas.addEventListener('touchstart', function (e) {
    if (!ready || finished || anim || e.touches.length !== 1) return;
    var t = e.touches[0];
    if (pieceAt(toUnits(t).x, toUnits(t).y)) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) { if (drag) e.preventDefault(); }, { passive: false });

  /* ---------- game state ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(ms) { var s = Math.floor(ms / 1000); return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); }

  function startTimer() {
    if (startTime || finished) return;
    startTime = Date.now();
    timerId = setInterval(function () { elTime.textContent = fmt(Date.now() - startTime); }, 500);
  }

  function stopTimer() {
    clearInterval(timerId);
    timerId = 0;
  }

  function updateStats() {
    elPlaced.textContent = placed;
    elTotal.textContent = pieces.length;
    elMoves.textContent = moves;
    if (!startTime) elTime.textContent = '00:00';
  }

  function announce(text) { if (elLive) elLive.textContent = text; }

  function complete() {
    finished = true;
    finishedAt = performance.now();
    stopTimer();
    var time = startTime ? fmt(Date.now() - startTime) : '00:00';
    elTime.textContent = time;
    canvas.style.cursor = 'default';
    doneStats.textContent = revealed
      ? 'Photo revealed after ' + moves + ' moves.'
      : 'Completed in ' + time + ' with ' + moves + ' moves.';
    announce(revealed ? 'Photo revealed.' : 'Puzzle complete in ' + time + ' with ' + moves + ' moves.');
    setTimeout(function () {
      if (!finished) return;
      doneEl.classList.remove('is-peek');
      doneEl.hidden = false;
    }, reduceMotion ? 0 : 750);
    invalidate();
  }

  function newGame() {
    stopTimer();
    drag = null; anim = null; flashes = [];
    moves = 0; placed = 0; startTime = 0;
    finished = false; revealed = false;
    doneEl.hidden = true;
    doneEl.classList.remove('is-peek');
    build();
    layout = computeLayout();
    applyScale();
    pieces.forEach(function (p) { placeSolved(groups[p.gid]); });
    scatter(order.map(function (id) { return groups[id]; }));
    updateStats();
    announce('New puzzle with ' + pieces.length + ' pieces.');
    invalidate();
  }

  function solve() {
    if (!ready || finished || anim) return;
    revealed = true;
    var items = [];
    pieces.forEach(function (p) {
      if (groups[p.gid].locked) return;
      items.push({ p: p, fx: p.x, fy: p.y, tx: layout.bx + p.c * cw, ty: layout.by + p.r * ch });
    });
    function finish() {
      order.slice().forEach(function (id) {
        var g = groups[id];
        if (g && !g.locked) { g.locked = true; placed += g.pieces.length; }
      });
      updateStats();
      complete();
    }
    if (!items.length) { finish(); return; }
    if (reduceMotion) {
      items.forEach(function (it) { it.p.x = it.tx; it.p.y = it.ty; });
      finish();
      invalidate();
      return;
    }
    anim = { t0: performance.now(), dur: 900, items: items, done: finish };
    invalidate();
  }

  function onResize() {
    if (!ready) return;
    var next = computeLayout();
    var modeChanged = layout && next.mobile !== layout.mobile;
    layout = next;
    applyScale();
    if (modeChanged) {
      var loose = [];
      order.forEach(function (id) {
        var g = groups[id];
        if (g.locked) placeSolved(g); else loose.push(g);
      });
      loose.forEach(placeSolved);
      scatter(loose);
    }
    invalidate();
  }

  /* ---------- controls ---------- */

  levelBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      level = b.getAttribute('data-level');
      levelBtns.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      if (ready) newGame();
    });
  });

  btnGuide.addEventListener('click', function () {
    showGuide = !showGuide;
    btnGuide.setAttribute('aria-pressed', String(showGuide));
    btnGuide.textContent = showGuide ? 'Hide guide' : 'Show guide';
    invalidate();
  });

  root.querySelector('[data-action="shuffle"]').addEventListener('click', function () { if (ready) newGame(); });
  root.querySelector('[data-action="solve"]').addEventListener('click', solve);
  doneEl.querySelector('[data-action="again"]').addEventListener('click', newGame);
  doneEl.querySelector('[data-action="view"]').addEventListener('click', function () { doneEl.classList.add('is-peek'); });

  var resizeTimer = 0;
  if ('ResizeObserver' in window) {
    new ResizeObserver(function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(onResize, 120); }).observe(stage);
  } else {
    window.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(onResize, 120); });
  }

  // Read-only snapshot used by automated checks.
  root.puzzleState = function () {
    return {
      ready: ready, finished: finished, placed: placed, total: pieces.length, scale: scale, cw: cw, ch: ch,
      bx: layout && layout.bx, by: layout && layout.by,
      pieces: pieces.map(function (p) { return { r: p.r, c: p.c, x: p.x, y: p.y, locked: groups[p.gid].locked }; }),
      topAt: function (x, y) { var p = pieceAt(x, y); return p ? [p.r, p.c] : null; }
    };
  };

  /* ---------- start ---------- */

  img.decoding = 'async';
  img.onload = function () {
    IW = img.naturalWidth;
    IH = img.naturalHeight;
    ready = true;
    loadingEl.hidden = true;
    newGame();
  };
  img.onerror = function () { loadingEl.textContent = 'The photo could not be loaded.'; };
  img.src = root.getAttribute('data-src');
})();
