// The desktop overview: one screen with the benchmarks, the market movement
// chart, the market map, the watchlist and the headlines side by side.
// Phones and the apps keep the page they have; this only runs when the
// layout is on screen. Everything here is end-of-day data — nothing ticks,
// and nothing is animated to look as if it did.
(function () {
  var root = document.getElementById('dk');
  if (!root) return;
  var base = root.getAttribute('data-base') || '';
  var mq = matchMedia('(min-width: 1024px)');
  var isDesk = function () { return document.documentElement.classList.contains('desk') && mq.matches; };

  var $ = function (s) { return root.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var safeUrl = function (u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : '#'; };
  // A true minus sign, and no decimals once a figure runs to four digits.
  var pct = function (v, dp) {
    if (v == null || !isFinite(v)) return '—';
    var a = Math.abs(v), body = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(dp == null ? 2 : dp);
    var nil = !(parseFloat(body.replace(/,/g, '')) > 0);
    return (nil ? '' : v > 0 ? '+' : '−') + body + '%';
  };
  var cls = function (v) { return v == null || Math.abs(v) < 0.005 ? 'flat' : v > 0 ? 'up' : 'down'; };
  // A change is never told by colour alone: the arrow says the same thing.
  var arrow = function (v) { return v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? '▲' : '▼'; };
  var CCY = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', RUB: '₽', CHF: 'CHF ', CAD: 'C$', AUD: 'A$', NZD: 'NZ$', CNY: '¥', HKD: 'HK$', TWD: 'NT$', KRW: '₩', SGD: 'S$', INR: '₹', SEK: 'kr ', DKK: 'kr ', NOK: 'kr ', PLN: 'zł ', CZK: 'Kč ', ILS: '₪', TRY: '₺', BRL: 'R$', MXN: 'Mex$', ZAR: 'R ' };
  var price = function (v, ccy) {
    if (v == null || !isFinite(v)) return '—';
    var dp = v < 5 ? 4 : v < 1000 ? 2 : 0;
    return (ccy ? (CCY[ccy] != null ? CCY[ccy] : ccy + ' ') : '') + v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  };
  var cap = function (m) { return m >= 1e6 ? '$' + (m / 1e6).toFixed(2) + 'T' : m >= 1e3 ? '$' + (m / 1e3).toFixed(1) + 'B' : '$' + m + 'M'; };
  // A bare date is a market day, the same day wherever the reader sits.
  var day = function (s, opt) {
    var bare = /^\d{4}-\d{2}-\d{2}$/.test(s), t = new Date(bare ? s + 'T12:00:00Z' : s);
    if (isNaN(+t)) return '';
    var o = Object.assign({}, opt || { day: 'numeric', month: 'short' });
    if (bare) o.timeZone = 'UTC';
    return t.toLocaleDateString('en-GB', o).replace('Sept', 'Sep');
  };
  var store = {
    get: function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    // Whatever an older version or another tab left behind, a bad value
    // falls back to the default instead of stopping the page.
    index: function (k, d, n) { var v = store.get(k, d); return typeof v === 'number' && v % 1 === 0 && v >= 0 && v < n ? v : d; },
    list: function (k, d) { var v = store.get(k, d); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x; }) : d; },
  };
  var isLight = function () { return document.documentElement.getAttribute('data-theme') === 'light'; };
  var watched = function () { var w = null; try { w = window.WL ? window.WL.get() : []; } catch (e) {} return Array.isArray(w) ? w.filter(function (x) { return typeof x === 'string' && x; }) : []; };
  var starred = function (s) { return watched().indexOf(s) >= 0; };
  // Redrawing a group replaces its buttons; the one in use keeps the focus.
  var KEYS = ['data-k', 'data-p', 'data-h', 'data-n', 'data-wl'];
  function keepFocus(box, draw) {
    var a = document.activeElement, sel = null, at = -1;
    if (a && a !== document.body && box.contains(a)) {
      KEYS.forEach(function (k) { if (!sel && a.hasAttribute(k)) sel = '[' + k + '="' + String(a.getAttribute(k)).replace(/["\\]/g, '\\$&') + '"]'; });
      at = Array.prototype.indexOf.call(box.querySelectorAll('button, a, input'), a);
    }
    draw();
    if (at < 0) return;
    var to = (sel && box.querySelector(sel)) || box.querySelectorAll('button, a, input')[at];
    if (to) try { to.focus({ preventScroll: true }); } catch (e) {}
  }
  var getJSON = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };

  // One close series per symbol, fetched when a row or a hover asks for it.
  var ohlcCache = {};
  function series(sym) {
    if (!ohlcCache[sym]) {
      ohlcCache[sym] = getJSON(base + '/data/ohlc/' + encodeURIComponent(sym) + '.json').then(function (p) {
        var rows = (p.ohlc || []).filter(function (r) { return isFinite(r[4]) && r[4] > 0; });
        return { ccy: p.ccy || '', t: rows.map(function (r) { return r[0]; }), c: rows.map(function (r) { return r[4]; }) };
      });
      ohlcCache[sym].catch(function () { delete ohlcCache[sym]; });
    }
    return ohlcCache[sym];
  }
  // 1D from the last two closes — but only while the last one is recent. A
  // name the source has gone quiet on keeps its old move, and that is not today's.
  function lastMove(s) {
    var n = s.c.length, ref = Date.parse((DESK && DESK.asof) || (IDX && IDX.dates[IDX.dates.length - 1]) || '');
    if (n < 2 || (ref && ref - s.t[n - 1] > 5 * 864e5)) return null;
    return (s.c[n - 1] / s.c[n - 2] - 1) * 100;
  }
  function spark(vals, w, h, colour) {
    var v = vals.filter(function (x) { return x != null; });
    if (v.length < 2) return '<svg width="' + w + '" height="' + h + '"></svg>';
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), span = hi - lo || 1, n = vals.length, d = '', begun = false;
    vals.forEach(function (x, i) {
      if (x == null) return;
      d += (begun ? 'L' : 'M') + (1 + i / (n - 1) * (w - 2)).toFixed(1) + ',' + (h - 2 - (x - lo) / span * (h - 4)).toFixed(1) + ' ';
      begun = true;
    });
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '" fill="none" stroke="' + colour + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  var upDown = function (v) { return 'var(--' + (v == null ? 'flat' : v >= 0 ? 'up' : 'down') + ')'; };

  // ---- shared tooltip ----------------------------------------------------
  var tip = document.createElement('div');
  tip.className = 'dk-tip'; tip.hidden = true;
  document.body.appendChild(tip);
  function placeTip(x, y) {
    var w = tip.offsetWidth, h = tip.offsetHeight, px = x + 16, py = y + 16;
    if (px + w > innerWidth - 8) px = x - w - 16;
    if (py + h > innerHeight - 8) py = Math.max(8, innerHeight - h - 8);
    tip.style.left = Math.max(8, px) + 'px'; tip.style.top = py + 'px';
  }
  // Beside the thing it describes, so the card never covers its own tile.
  function placeTipBy(r) {
    var w = tip.offsetWidth, h = tip.offsetHeight, px = r.right + 8;
    if (px + w > innerWidth - 8) px = r.left - w - 8;
    if (px < 8) px = Math.max(8, Math.min(innerWidth - w - 8, r.left));
    tip.style.left = px + 'px'; tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top)) + 'px';
  }
  function hideTip() { tip.hidden = true; }

  // ---- state ---------------------------------------------------------------
  var IDX = null, DESK = null, FEED = [], NAMES = null;
  // One palette per theme: the dark one washes out on white. None of the
  // added-line colours is the green or red that means up or down.
  var LINE_DARK = { ALFA: '#2dd4bf', AIDX: '#f472b6', VOO: '#60a5fa', QQQ: '#c084fc', GLD: '#fde047', BTC: '#f97316', WTI: '#22d3ee', WHEAT: '#a3e635' };
  var LINE_LIGHT = { ALFA: '#0d9488', AIDX: '#db2777', VOO: '#2563eb', QQQ: '#7c3aed', GLD: '#b45309', BTC: '#ea580c', WTI: '#475569', WHEAT: '#4d7c0f' };
  var CUSTOM_DARK = ['#fda4af', '#a5b4fc', '#e879f9', '#5eead4', '#fcd34d', '#38bdf8'];
  var CUSTOM_LIGHT = ['#92400e', '#a21caf', '#4338ca', '#0f766e', '#9d174d', '#0369a1'];
  // The market first, the house indices after it.
  var ORDER = ['VOO', 'QQQ', 'ALFA', 'AIDX', 'GLD', 'BTC', 'WTI', 'WHEAT'];
  var SHORT = { ALFA: 'Composite', AIDX: 'AlfaCat AI', VOO: 'S&P 500', QQQ: 'Nasdaq 100', GLD: 'Gold', BTC: 'Bitcoin', WTI: 'Oil (WTI)', WHEAT: 'Wheat' };
  var PERIODS = [{ k: '1M', d: 22 }, { k: '3M', d: 66 }, { k: '6M', d: 132 }, { k: '1Y', d: 0 }, { k: '10Y', long: true }];
  var period = store.index('ac-desk-period', 1, PERIODS.length);
  // The lines drawn here, and the instruments added to the chart (those
  // are shared with the phone page).
  var on = new Set(store.list('ac-desk-lines', ['VOO', 'QQQ', 'ALFA']));
  var customSyms = store.list('ac-chart-symbols', []).map(function (s) { return s.toUpperCase(); }).filter(function (s, i, a) { return a.indexOf(s) === i; });
  var customLines = {};
  var colourOf = function (k) {
    var own = isLight() ? LINE_LIGHT : LINE_DARK, more = isLight() ? CUSTOM_LIGHT : CUSTOM_DARK;
    return own[k] || more[Math.max(0, customSyms.indexOf(k)) % more.length];
  };
  var rank = function (k) { var i = ORDER.indexOf(k); return i < 0 ? ORDER.length : i; };
  var allLines = function () {
    return IDX.lines.slice().sort(function (a, b) { return rank(a.key) - rank(b.key); }).concat(customSyms.map(function (s) { return customLines[s]; }).filter(Boolean));
  };
  var isLong = function () { return !!PERIODS[period].long && !!IDX.long; };
  function windowed(L) {
    if (isLong()) {
      var l = (IDX.long.lines || []).find(function (x) { return x.key === L.key; });
      return l ? l.values : null;
    }
    var d = PERIODS[period].d, from = d > 0 ? Math.max(0, IDX.dates.length - d) : 0;
    var vals = L.values.slice(from), first = vals.find(function (v) { return v != null; });
    return first == null ? vals : vals.map(function (v) { return v == null ? null : v / first * 100; });
  }
  var winDates = function () { return isLong() ? IDX.long.dates : IDX.dates.slice(PERIODS[period].d > 0 ? Math.max(0, IDX.dates.length - PERIODS[period].d) : 0); };
  var lastOf = function (vals) { for (var i = vals.length - 1; i >= 0; i--) if (vals[i] != null) return vals[i]; return null; };

  // ---- benchmark strip -----------------------------------------------------
  function renderStrip() {
    var pk = PERIODS[period].k, strip = $('#dk-strip');
    // Ten-year figures run long: the day's move steps aside for them.
    strip.classList.toggle('long', isLong());
    keepFocus(strip, function () { strip.innerHTML = allLines().map(function (L) {
      var w = windowed(L), last = w ? lastOf(w) : null, chg = last == null ? null : last - 100, c = colourOf(L.key), active = on.has(L.key);
      return '<button type="button" class="dk-tile' + (active ? ' on' : '') + (w ? '' : ' na') + '" data-k="' + esc(L.key) + '" style="--c:' + c + '" aria-pressed="' + active + '" title="' + esc(L.name) + (w ? ' · 1D ' + pct(L.chg, 2) + ' · ' + pk + ' ' + pct(chg, 1) : ' — no ' + pk + ' history') + (L.custom ? ' · Delete removes it' : '') + '">' +
        '<span class="t-n">' + esc(SHORT[L.key] || L.key) + '</span><span class="t-w ' + cls(chg) + '"><i>' + pk + '</i>' + pct(chg, chg != null && Math.abs(chg) >= 100 ? 0 : 1) + '</span>' +
        '<span class="t-s">' + (w ? spark(w, 120, 26, active ? c : 'var(--text-dim)') : '') + '</span>' +
        '<span class="t-d ' + cls(L.chg) + '"><i>1D</i>' + pct(L.chg, 2) + '</span>' +
        (L.custom ? '<span class="t-x" data-x="' + esc(L.key) + '" title="Remove from the chart">✕</span>' : '') + '</button>';
    }).join(''); });
  }
  root.addEventListener('click', function (e) {
    var x = e.target.closest('[data-x]');
    if (x) { e.stopPropagation(); removeCustom(x.getAttribute('data-x')); return; }
    var t = e.target.closest('.dk-tile');
    if (!t) return;
    var k = t.getAttribute('data-k');
    if (on.has(k)) { if (on.size > 1) on.delete(k); } else on.add(k);
    store.set('ac-desk-lines', Array.from(on));
    renderStrip(); drawChart();
  });
  // The ✕ is a mouse target inside a button; the keyboard gets Delete.
  root.addEventListener('keydown', function (e) {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    var t = e.target.closest && e.target.closest('.dk-tile'), x = t && t.querySelector('[data-x]');
    if (x) {
      e.preventDefault();
      var next = t.previousElementSibling, k = next && next.getAttribute('data-k');
      removeCustom(x.getAttribute('data-x'));
      var to = Array.prototype.find.call(root.querySelectorAll('.dk-tile'), function (b) { return b.getAttribute('data-k') === k; });
      (to || $('#dk-add')).focus();
    }
  });

  function addCustom(sym, persist) {
    sym = String(sym || '').trim().toUpperCase();
    if (!sym) return Promise.resolve(false);
    if (!IDX) return Promise.resolve('wait');
    // Already on the strip: asking for it again simply switches it on.
    if (customLines[sym] || IDX.lines.some(function (L) { return L.key === sym; })) {
      if (persist) { on.add(sym); store.set('ac-desk-lines', Array.from(on)); renderStrip(); drawChart(); }
      return Promise.resolve(true);
    }
    return series(sym).then(function (s) {
      if (s.c.length < 2) return false;
      var m = {};
      s.t.forEach(function (t, i) { m[new Date(t).toISOString().slice(0, 10)] = s.c[i]; });
      customLines[sym] = { key: sym, name: nameOf(sym), values: IDX.dates.map(function (d) { return m[d] == null ? null : m[d]; }), chg: lastMove(s), custom: true };
      if (customSyms.indexOf(sym) < 0) customSyms.push(sym);
      if (persist) { store.set('ac-chart-symbols', customSyms); on.add(sym); store.set('ac-desk-lines', Array.from(on)); }
      renderStrip(); drawChart();
      // A tile added past the edge of the strip is brought into view.
      if (persist) { var strip = $('#dk-strip'); strip.scrollLeft = strip.scrollWidth; }
      return true;
    }).catch(function (e) {
      // A stored line whose file is gone is forgotten; one that merely
      // failed to load sits this visit out. Either way the chart keeps a line.
      var gone = e && e.message === '404', i = customSyms.indexOf(sym);
      if (gone && i >= 0) { customSyms.splice(i, 1); store.set('ac-chart-symbols', customSyms); }
      if (on.delete(sym)) {
        if (!on.size) on.add('VOO');
        if (gone) store.set('ac-desk-lines', Array.from(on));
        renderStrip(); drawChart();
      }
      return false;
    });
  }
  function removeCustom(sym) {
    delete customLines[sym];
    var i = customSyms.indexOf(sym);
    if (i >= 0) customSyms.splice(i, 1);
    store.set('ac-chart-symbols', customSyms);
    on.delete(sym);
    if (!on.size) on.add('VOO');
    store.set('ac-desk-lines', Array.from(on));
    renderStrip(); drawChart();
  }
  var nameOf = function (sym) {
    var r = NAMES && NAMES[sym];
    if (r) return r;
    var h = DESK && DESK.heat.find(function (x) { return x[0] === sym; });
    return h ? h[1] : sym;
  };
  function loadNames() {
    if (NAMES) return Promise.resolve(NAMES);
    return getJSON(base + '/search.json').then(function (rows) {
      NAMES = {};
      rows.forEach(function (r) { NAMES[r[0]] = r[1]; });
      return NAMES;
    }).catch(function () { return {}; }); // NAMES stays null: the next call tries again
  }

  // ---- market movement chart -------------------------------------------------
  var chartGeo = null;
  function niceStep(span, n) {
    var raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }
  function drawChart() {
    if (!IDX) return;
    var box = $('#dk-chart'), W = box.clientWidth, H = box.clientHeight;
    if (W < 80 || H < 80) return;
    var padL = 10, padR = isLong() ? 66 : 52, padT = 26, padB = 24;
    var active = allLines().filter(function (L) { return on.has(L.key); }).map(function (L) { return { L: L, v: windowed(L) }; }).filter(function (x) { return x.v; });
    var dates = winDates(), n = dates.length, lo = Infinity, hi = -Infinity;
    active.forEach(function (a) { a.v.forEach(function (v) { if (v == null) return; if (v < lo) lo = v; if (v > hi) hi = v; }); });
    if (!isFinite(lo)) { lo = 95; hi = 105; }
    // Ten years of Bitcoin beside ten years of wheat: on a straight scale
    // one line is the whole chart. A log scale keeps every line readable.
    var log = isLong(), sc = function (v) { return log ? Math.log10(Math.max(v, 1e-6)) : v; };
    lo = sc(lo); hi = sc(hi);
    var padV = (hi - lo) * 0.06 || (log ? 0.05 : 1); lo -= padV; hi += padV;
    var x = function (i) { return padL + (n < 2 ? 0 : i / (n - 1)) * (W - padL - padR); };
    var y = function (v) { return H - padB - (sc(v) - lo) / (hi - lo || 1) * (H - padT - padB); };
    var step = log ? 1 : niceStep(hi - lo, 4), svg = '';
    var grid = function (gc, dp) {
      var yy = y(gc + 100).toFixed(1), zero = Math.abs(gc) < 1e-9;
      svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + yy + '" y2="' + yy + '" class="' + (zero ? 'g0' : 'g') + '"/>' +
        '<text x="' + (W - padR + 8) + '" y="' + (+yy + 4) + '" class="ax">' + (zero ? '0%' : pct(gc, dp)) + '</text>';
      return +yy;
    };
    if (log) {
      var prevY = Infinity;
      [-90, -75, -50, 0, 100, 300, 1000, 3000, 10000, 30000, 100000].forEach(function (gc) {
        var v = sc(gc + 100);
        if (v < lo || v > hi) return;
        var at = y(gc + 100);
        if (prevY - at < 20 && gc !== 0) return;
        prevY = grid(gc, 0);
      });
    }
    // Gridlines sit on round changes, not round index values, so 0% is
    // always one of them however wide the window's range.
    if (!log) for (var gc = Math.ceil((lo - 100) / step) * step; gc + 100 <= hi; gc += step) grid(gc, step < 1 ? 1 : 0);
    var ticks = Math.max(3, Math.min(8, Math.floor((W - padL - padR) / 130)));
    for (var k = 0; k < ticks; k++) {
      var i = Math.round(k / (ticks - 1) * (n - 1));
      svg += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 7) + '" class="ax" text-anchor="' + (k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle') + '">' + day(dates[i], isLong() ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }) + '</text>';
    }
    active.forEach(function (a) {
      var d = '', begun = false;
      a.v.forEach(function (v, i2) { if (v == null) return; d += (begun ? 'L' : 'M') + x(i2).toFixed(1) + ',' + y(v).toFixed(1) + ' '; begun = true; });
      svg += '<path d="' + d + '" fill="none" stroke="' + colourOf(a.L.key) + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"' + (a.L.custom ? ' stroke-dasharray="6 3"' : '') + '/>';
    });
    if (!active.length) svg += '<text x="' + ((W - padR + padL) / 2) + '" y="' + (H / 2) + '" class="ax none" text-anchor="middle">' + (isLong() ? 'The lines switched on have no ten-year history — pick another above.' : 'No line is switched on — pick one above.') + '</text>';
    svg += '<g id="dk-cross" visibility="hidden"><line class="cx" y1="' + padT + '" y2="' + (H - padB) + '"/>' + active.map(function (a) { return '<circle r="3.5" fill="' + colourOf(a.L.key) + '" stroke="var(--bg-card)" stroke-width="1.5"/>'; }).join('') + '</g>';
    box.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Market movement, each line as its change since the start of the window">' + svg + '</svg>' +
      // The lines are named on the chart itself, not only by the tiles above.
      '<div class="dk-lgd" aria-hidden="true">' + active.map(function (a) { return '<span><i style="background:' + colourOf(a.L.key) + '"></i>' + esc(SHORT[a.L.key] || a.L.key) + '</span>'; }).join('') + '</div>';
    chartGeo = { x: x, y: y, n: n, dates: dates, active: active, padL: padL, padR: padR, W: W, weekly: isLong() };
    $('#dk-mv-note').textContent = '% change since ' + day(dates[0], { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + (isLong() ? 'weekly closes · log scale' : 'daily closes');
    var short = isLong() ? allLines().filter(function (L) { return on.has(L.key) && !windowed(L); }).map(function (L) { return SHORT[L.key] || L.key; }) : [];
    $('#dk-mv-miss').textContent = short.length ? 'No ten-year history: ' + short.join(', ') : '';
  }
  (function chartHover() {
    var box = $('#dk-chart');
    box.addEventListener('mousemove', function (e) {
      var g = chartGeo; if (!g || g.n < 2 || !g.active.length) return;
      var r = box.getBoundingClientRect(), mx = e.clientX - r.left;
      var i = Math.max(0, Math.min(g.n - 1, Math.round((mx - g.padL) / (g.W - g.padL - g.padR) * (g.n - 1))));
      var cross = box.querySelector('#dk-cross'); if (!cross) return;
      cross.setAttribute('visibility', 'visible');
      var ln = cross.querySelector('line'); ln.setAttribute('x1', g.x(i)); ln.setAttribute('x2', g.x(i));
      var rows = [];
      cross.querySelectorAll('circle').forEach(function (c, j) {
        // Weekly series from two sources close a day apart, and a foreign
        // listing skips other holidays: the last close up to this date counts.
        var v = null;
        for (var b = i; b >= 0 && b > i - 6 && v == null; b--) v = g.active[j].v[b];
        if (v == null) { c.setAttribute('visibility', 'hidden'); return; }
        c.setAttribute('visibility', 'inherit'); c.setAttribute('cx', g.x(i)); c.setAttribute('cy', g.y(v));
        rows.push({ k: g.active[j].L.key, v: v - 100 });
      });
      rows.sort(function (a, b) { return b.v - a.v; });
      tip.innerHTML = '<div class="tp-h">' + (g.weekly ? 'Week of ' + day(g.dates[i], { day: 'numeric', month: 'short', year: 'numeric' }) : day(g.dates[i], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) + '</div>' +
        rows.map(function (o) { return '<div class="tp-r"><i style="background:' + colourOf(o.k) + '"></i><span>' + esc(SHORT[o.k] || o.k) + '</span><b class="' + cls(o.v) + '">' + pct(o.v, 1) + '</b></div>'; }).join('') +
        '<div class="tp-f">% change since ' + day(g.dates[0], { day: 'numeric', month: 'short', year: 'numeric' }) + '</div>';
      tip.hidden = false; placeTip(e.clientX, e.clientY);
    });
    box.addEventListener('mouseleave', function () { var c = box.querySelector('#dk-cross'); if (c) c.setAttribute('visibility', 'hidden'); hideTip(); });
  })();
  function renderPeriods() {
    // No ten-year button without ten years of data behind it.
    if (PERIODS[period].long && !(IDX && IDX.long)) period = 1;
    keepFocus($('#dk-periods'), function () { $('#dk-periods').innerHTML = PERIODS.map(function (p, i) { return p.long && !(IDX && IDX.long) ? '' : '<button type="button" data-p="' + i + '" aria-pressed="' + (i === period) + '"' + (i === period ? ' class="on"' : '') + '>' + p.k + '</button>'; }).join(''); });
  }
  $('#dk-periods').addEventListener('click', function (e) {
    var b = e.target.closest('[data-p]'); if (!b) return;
    period = +b.getAttribute('data-p'); store.set('ac-desk-period', period);
    renderPeriods(); renderStrip(); drawChart(); renderThemes();
  });
  (function addBox() {
    var input = $('#dk-add'), list = $('#dk-add-list'), filled = false, back = null;
    input.addEventListener('focus', function () {
      if (filled) return; filled = true;
      loadNames().then(function (m) { list.innerHTML = Object.keys(m).map(function (s) { return '<option value="' + esc(s) + '">' + esc(m[s]) + '</option>'; }).join(''); });
    });
    var HINT = input.placeholder, msg = $('#dk-add-msg');
    var say = function (t, bad) { msg.textContent = t; msg.className = 'dk-add-msg' + (bad ? ' bad' : ''); clearTimeout(back); if (t) back = setTimeout(function () { msg.textContent = ''; }, 4000); };
    // What people type for a ticker: a dot or a space for the dash, or the
    // company's name in full.
    var resolve = function (v) {
      var q = v.trim().toUpperCase().replace(/\s+/g, ' ');
      var own = Object.keys(SHORT).find(function (k) { return SHORT[k].toUpperCase() === q; });
      if (own) return own;
      if (!NAMES || NAMES[q]) return q;
      var alt = [q.replace(/[ .]/g, '-'), q.replace(/ /g, '')].find(function (x) { return NAMES[x]; });
      if (alt) return alt;
      var byName = Object.keys(NAMES).filter(function (k) { return String(NAMES[k]).toUpperCase() === q; });
      return byName.length === 1 ? byName[0] : q;
    };
    var busy = false;
    var go = function () {
      var v = input.value; if (!v.trim() || busy) return;
      busy = true;
      loadNames().then(function () { v = resolve(v); return addCustom(v, true); }).catch(function () { return false; }).then(function (ok) {
        busy = false;
        if (ok === 'wait') { say('Still loading — try again in a moment', true); return; }
        if (!ok) { say(!NAMES ? 'Could not load the list — try again' : NAMES[v] ? v + ': not enough history to draw' : 'No ticker “' + v.slice(0, 14) + '” in the book', true); input.select(); return; }
        input.value = ''; input.placeholder = HINT;
        say(isLong() && customLines[v] ? v + ' added — no ten-year history, pick a shorter window' : '');
      });
    };
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    input.addEventListener('change', function () { if (NAMES && NAMES[input.value.trim().toUpperCase()]) go(); });
    // Picking a suggestion with the mouse replaces the text in one step.
    input.addEventListener('input', function (e) { if (e.inputType === 'insertReplacementText' && NAMES && NAMES[input.value.trim().toUpperCase()]) go(); });
  })();

  // ---- market map ------------------------------------------------------------
  // Squarified treemap (Bruls, Huizing & van Wijk, 2000), as on the Markets page.
  function squarify(items, x, y, w, h) {
    var live = items.filter(function (i) { return i.v > 0; }).sort(function (a, b) { return b.v - a.v; }), out = [];
    if (!live.length || w <= 0 || h <= 0) return out;
    var total = live.reduce(function (a, i) { return a + i.v; }, 0), scale = w * h / total, idx = 0;
    while (idx < live.length) {
      var side = Math.min(w, h), row = [], rowArea = 0, best = Infinity;
      while (idx < live.length) {
        var areas = row.concat([live[idx]]).map(function (i) { return i.v * scale; }), cand = rowArea + live[idx].v * scale;
        var ratio = Math.max(side * side * Math.max.apply(null, areas) / (cand * cand), cand * cand / (side * side * Math.min.apply(null, areas)));
        if (row.length && ratio > best) break;
        row.push(live[idx]); rowArea = cand; best = ratio; idx++;
      }
      var thick = rowArea / side, px = x, py = y;
      if (w >= h) { row.forEach(function (i) { var len = i.v * scale / thick; out.push({ d: i, x: x, y: py, w: thick, h: len }); py += len; }); x += thick; w -= thick; }
      else { row.forEach(function (i) { var len = i.v * scale / thick; out.push({ d: i, x: px, y: y, w: len, h: thick }); px += len; }); y += thick; h -= thick; }
    }
    return out;
  }
  // Heat rows: [symbol, name, sector, mcap $M, slug, price, 1D, 1W, 1M, YTD, 1Y].
  var HP = [{ k: '1D', i: 6, clamp: 4, win: 22, label: 'last month' }, { k: '1W', i: 7, clamp: 8, win: 22, label: 'last month' }, { k: '1M', i: 8, clamp: 15, win: 66, label: 'last 3 months' }, { k: 'YTD', i: 9, clamp: 40, win: -1, label: 'year to date' }, { k: '1Y', i: 10, clamp: 60, win: 0, label: 'last 12 months' }];
  var hp = store.index('ac-desk-heat', 0, HP.length);
  function heatRGB(chg, clamp) {
    var dark = !isLight(), neutral = dark ? [38, 44, 50] : [226, 231, 234];
    if (chg == null) return neutral;
    var t = Math.max(-clamp, Math.min(clamp, chg)) / clamp, to = t >= 0 ? (dark ? [22, 115, 86] : [26, 150, 110]) : (dark ? [138, 46, 46] : [176, 48, 48]), k = Math.abs(t);
    return neutral.map(function (b, i) { return Math.round(b + (to[i] - b) * k); });
  }
  var heatColour = function (chg, clamp) { return 'rgb(' + heatRGB(chg, clamp).join(',') + ')'; };
  // White or ink, whichever reads better on this tile's own colour.
  function inkOn(c) {
    var f = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    var L = 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
    return (L + 0.05) / 0.0637 > 1.05 / (L + 0.05) ? '#16202a' : '#fff';
  }
  function drawHeat() {
    var mount = $('#dk-heat');
    if (!DESK) return;
    var W = mount.clientWidth, H = mount.clientHeight;
    if (W < 80 || H < 80) return;
    var P = HP[hp], sectors = {}, h = '';
    DESK.heat.forEach(function (r) { (sectors[r[2]] = sectors[r[2]] || []).push(r); });
    var groups = Object.keys(sectors).map(function (s) { return { v: sectors[s].reduce(function (a, r) { return a + r[3]; }, 0), s: s, rows: sectors[s] }; });
    squarify(groups, 0, 0, W, H).forEach(function (g) {
      var head = g.w > 84 && g.h > 44 ? 15 : 0;
      h += '<div class="heat-sec" style="left:' + g.x + 'px;top:' + g.y + 'px;width:' + g.w + 'px;height:' + g.h + 'px">' + (head ? '<span>' + esc(g.d.s) + '</span>' : '') + '</div>';
      squarify(g.d.rows.map(function (r) { return { v: r[3], r: r }; }), g.x + 1, g.y + 1 + head, g.w - 2, g.h - 2 - head).forEach(function (t) {
        var r = t.d.r, v = r[P.i], big = t.w > 58 && t.h > 34, mid = t.w > 34 && t.h > 17, rgb = heatRGB(v, P.clamp);
        // The label grows with the company, and never past its own tile.
        var fs = Math.max(11, Math.min(18, Math.sqrt(t.w * t.h) / 9, (t.w - 8) / (0.62 * String(r[0]).length)));
        var fig = v == null ? '—' : arrow(v) + ' ' + Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : hp === 0 ? 2 : 1) + '%';
        // Tiles too small for a figure still say which way: falls are hatched.
        h += '<a class="heat-tile' + (!big && v != null && v <= -0.005 ? ' dn' : '') + '" data-sym="' + esc(r[0]) + '" href="' + base + '/ticker/' + esc(r[4]) + '/"' + (mid ? '' : ' tabindex="-1"') +
          ' title="' + esc(r[0] + ' · ' + r[1]) + '" aria-label="' + esc(r[0] + ', ' + r[1] + ', ' + P.k + ' ' + (v == null ? 'no figure' : pct(v, hp === 0 ? 2 : 1))) + '"' +
          ' style="left:' + t.x + 'px;top:' + t.y + 'px;width:' + t.w + 'px;height:' + t.h + 'px;background-color:rgb(' + rgb.join(',') + ');color:' + inkOn(rgb) + '">' +
          (mid ? '<b style="font-size:' + fs.toFixed(1) + 'px">' + esc(r[0]) + '</b>' : '') + (big ? '<span style="font-size:' + Math.max(10.5, fs * 0.74).toFixed(1) + 'px">' + fig + '</span>' : '') + '</a>';
      });
    });
    mount.innerHTML = h;
    $('#dk-heat-note').textContent = '240 largest US-listed companies · size = market value · colour = ' + P.k + ' change';
    $('#dk-heat-scale').innerHTML = '<span>−' + P.clamp + '%</span><i style="background:linear-gradient(90deg,' + heatColour(-P.clamp, P.clamp) + ',' + heatColour(0, P.clamp) + ',' + heatColour(P.clamp, P.clamp) + ')"></i><span>+' + P.clamp + '%</span><i class="hs"></i><span>small, fell</span>';
  }
  function renderHeatPeriods() {
    keepFocus($('#dk-heat-periods'), function () { $('#dk-heat-periods').innerHTML = HP.map(function (p, i) { return '<button type="button" data-h="' + i + '" aria-pressed="' + (i === hp) + '"' + (i === hp ? ' class="on"' : '') + '>' + p.k + '</button>'; }).join(''); });
  }
  $('#dk-heat-periods').addEventListener('click', function (e) {
    var b = e.target.closest('[data-h]'); if (!b) return;
    hp = +b.getAttribute('data-h'); store.set('ac-desk-heat', hp);
    renderHeatPeriods(); drawHeat();
  });
  (function heatHover() {
    var mount = $('#dk-heat'), cur = null, timer = null, touch = false, armed = null;
    // A finger has no hover: the first tap shows the card, the second opens
    // the page. Most tiles are too small to carry a name.
    mount.addEventListener('pointerdown', function (e) { touch = e.pointerType === 'touch'; }, true);
    mount.addEventListener('click', function (e) {
      var a = e.target.closest('.heat-tile');
      if (!a || !touch || armed === a) return;
      e.preventDefault(); armed = a; show(a);
    });
    document.addEventListener('pointerdown', function (e) { if (armed && !mount.contains(e.target)) { armed = null; cur = null; hideTip(); } });
    addEventListener('scroll', function () { if (armed) { armed = null; cur = null; hideTip(); } }, { passive: true });
    mount.addEventListener('focusin', function (e) { var a = e.target.closest('.heat-tile'); if (a && !touch && a.matches(':focus-visible')) show(a); });
    mount.addEventListener('focusout', function () { if (!armed) { cur = null; hideTip(); } });
    mount.addEventListener('mousemove', function (e) {
      if (touch) return;
      show(e.target.closest('.heat-tile'));
    });
    function show(a) {
      if (!a) { cur = null; hideTip(); return; }
      var sym = a.getAttribute('data-sym');
      if (sym !== cur) {
        cur = sym;
        var r = DESK.heat.find(function (x) { return x[0] === sym; }), P = HP[hp];
        tip.innerHTML = '<div class="tp-h"><b>' + esc(r[0]) + '</b> ' + esc(r[1]) + '</div>' +
          '<div class="tp-s">' + esc(r[2]) + ' · mkt value ' + cap(r[3]) + ' · close ' + price(r[5], 'USD') + '</div>' +
          '<div class="tp-c" id="dk-tip-chart"></div>' +
          '<div class="tp-g">' + HP.map(function (p, i) { return '<span' + (i === hp ? ' class="on"' : '') + '><em>' + p.k + '</em><b class="' + cls(r[p.i]) + '">' + pct(r[p.i], i === 0 ? 2 : 1) + '</b></span>'; }).join('') + '</div>' +
          '<div class="tp-f">End-of-day close · ' + esc(day(DESK.asof)) + ' · ' + (touch ? 'tap again' : 'click') + ' for the full page</div>';
        tip.hidden = false;
        clearTimeout(timer);
        timer = setTimeout(function () {
          series(sym).then(function (s) {
            if (cur !== sym) return;
            var from = 0;
            if (P.win > 0) from = Math.max(0, s.c.length - P.win);
            else if (P.win < 0) { var yr = new Date(s.t[s.t.length - 1]).getUTCFullYear(); from = Math.max(0, s.t.findIndex(function (t) { return new Date(t).getUTCFullYear() === yr; }) - 1); }
            var c = s.c.slice(from), el = document.getElementById('dk-tip-chart');
            if (el) el.innerHTML = spark(c, 236, 54, upDown(c[c.length - 1] - c[0])) + '<small>' + P.label + '</small>';
          }).catch(function () {});
        }, 140);
        placeTipBy(a.getBoundingClientRect());
      }
    }
    mount.addEventListener('mouseleave', function () { if (touch) return; cur = null; clearTimeout(timer); hideTip(); });
  })();

  // ---- watchlist ---------------------------------------------------------------
  // The shared star, with the symbol escaped and the hint the panel no
  // longer spends a footer on.
  var star = function (s) {
    var w = starred(s);
    return '<button class="star' + (w ? ' on' : '') + '" data-wl="' + esc(s) + '" aria-label="' + (w ? 'Remove ' + esc(s) + ' from' : 'Add ' + esc(s) + ' to') + ' watchlist" title="' + (w ? 'Remove from your list' : 'Add to your list — saved in this browser only') + '">' + (w ? '★' : '☆') + '</button>';
  };
  function renderWatch() {
    var mine = watched(), own = mine.length > 0, body = $('#dk-wl');
    // As many rows as the panel has room for, so a tall screen is not half empty.
    var room = Math.max(9, Math.min(24, Math.floor(body.clientHeight / 32))) - 1;
    var big = DESK ? DESK.heat.slice(0, 30).map(function (r) { return r[0]; }) : [];
    // A short list of one's own keeps the largest companies under it, so
    // the first star does not empty the panel.
    var rest = mine.length < 6 ? big.filter(function (x) { return mine.indexOf(x) < 0; }).slice(0, Math.max(0, room - mine.length)) : [];
    var syms = mine.concat(rest);
    $('#dk-wl-title').textContent = own ? 'My watchlist' : 'Watchlist';
    $('#dk-wl-count').textContent = own ? String(mine.length) : '';
    var rowOf = function (s) {
      return '<div class="wl-r" data-sym="' + esc(s) + '">' + star(s) +
        '<a class="wl-s" href="' + base + '/ticker/' + esc(s.replace(/\./g, '_')) + '/"><b>' + esc(s) + '</b><span>' + esc(nameOf(s)) + '</span></a>' +
        '<span class="wl-k"></span><span class="wl-p">…</span><span class="wl-c"></span></div>';
    };
    keepFocus(body, function () {
      body.innerHTML = (own ? '' : '<p class="wl-hint" title="Saved in this browser only">Press ☆ to keep a company here</p><div class="wl-d">Largest companies</div>') +
        mine.map(rowOf).join('') + (own && rest.length ? '<div class="wl-d">Largest companies</div>' : '') + rest.map(rowOf).join('');
    });
    var rowFor = function (s) { var rows = body.querySelectorAll('.wl-r'); for (var i = 0; i < rows.length; i++) if (rows[i].getAttribute('data-sym') === s) return rows[i]; return null; };
    var fill = function (s, again) {
      series(s).then(function (d) {
        var row = rowFor(s);
        if (!row) return;
        if (d.c.length < 2) { row.querySelector('.wl-p').textContent = '—'; return; }
        var last = d.c[d.c.length - 1], chg = lastMove(d), tail = d.c.slice(-40);
        // The little line is the last forty closes; the figure beside it is
        // one day. It stays neutral so the two are not read as one.
        row.querySelector('.wl-k').innerHTML = spark(tail, 64, 22, 'var(--text-dim)');
        row.querySelector('.wl-p').textContent = price(last, d.ccy);
        var c = row.querySelector('.wl-c'); c.className = 'wl-c ' + cls(chg);
        c.textContent = chg == null ? '—' : arrow(chg) + ' ' + Math.abs(chg).toFixed(2) + '%';
        c.title = chg == null ? 'No recent close: the last one is from ' + day(d.t[d.t.length - 1]) : '';
      }).catch(function (e) {
        // One more try for a dropped request; a missing file stays a dash.
        if (!again && !(e && e.message === '404')) { setTimeout(function () { fill(s, true); }, 1500); return; }
        var row = rowFor(s); if (row) row.querySelector('.wl-p').textContent = '—';
      });
    };
    syms.forEach(function (s) { fill(s, false); });
    if (own && !NAMES) loadNames().then(function () { body.querySelectorAll('.wl-r').forEach(function (r) { r.querySelector('.wl-s span').textContent = nameOf(r.getAttribute('data-sym')); }); });
    renderNews(); renderEarn();
  }
  // A star set on a ticker page and a return with Back, or a star set in
  // another tab: the panel catches up without a reload.
  addEventListener('pageshow', function (e) { if (e.persisted && booted && DESK) renderWatch(); });
  addEventListener('storage', function (e) { if (e.key === 'ac-watchlist' && booted && DESK) renderWatch(); });
  $('#dk-wl-add').addEventListener('click', function () { var b = document.getElementById('search-btn'); if (b) b.click(); });
  document.addEventListener('wl-change', function () { if (booted) renderWatch(); });

  // ---- headlines -----------------------------------------------------------------
  var newsMine = store.get('ac-desk-news', false) === true;
  function renderNews() {
    var mine = new Set(watched()), has = FEED.some(function (h) { return mine.has(h.symbol); });
    if (!has) newsMine = false;
    $('#dk-news-filter').hidden = !has;
    keepFocus($('#dk-news-filter'), function () { $('#dk-news-filter').innerHTML = '<button type="button" data-n="0" aria-pressed="' + !newsMine + '"' + (newsMine ? '' : ' class="on"') + '>All</button><button type="button" data-n="1" aria-pressed="' + newsMine + '"' + (newsMine ? ' class="on"' : '') + '>Watchlist</button>'; });
    var rows = FEED.filter(function (h) { return !newsMine || mine.has(h.symbol); });
    $('#dk-news').innerHTML = rows.length ? rows.map(function (h) {
      var t = new Date(h.ts || h.d), when = isNaN(+t) ? '' : t.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      return '<div class="nw" data-sym="' + esc(h.symbol) + '"><a class="nw-s" href="' + base + '/ticker/' + esc(String(h.symbol).replace(/\./g, '_')) + '/" title="' + esc(h.name || h.symbol) + '">' + (mine.has(h.symbol) ? '★ ' : '') + esc(h.symbol) + '</a>' +
        '<a class="nw-t" href="' + esc(safeUrl(h.l)) + '" target="_blank" rel="noopener nofollow">' + esc(h.t) + '</a>' +
        '<span class="nw-m">' + esc(h.s || '') + (when ? ' · ' + when : '') + '</span></div>';
    }).join('') : '<p class="dk-empty">No headlines right now.</p>';
  }
  $('#dk-news-filter').addEventListener('click', function (e) { var b = e.target.closest('[data-n]'); if (!b) return; newsMine = b.getAttribute('data-n') === '1'; store.set('ac-desk-news', newsMine); renderNews(); });
  // A headline points at its company on the map and in the watchlist.
  (function link() {
    var mark = function (sym, onOff) {
      root.querySelectorAll('.heat-tile[data-sym], .wl-r[data-sym]').forEach(function (el) { if (el.getAttribute('data-sym') === sym) el.classList.toggle('hl', onOff); });
    };
    $('#dk-news').addEventListener('mouseover', function (e) { var r = e.target.closest('.nw'); if (r) mark(r.getAttribute('data-sym'), true); });
    $('#dk-news').addEventListener('mouseout', function (e) { var r = e.target.closest('.nw'); if (r) mark(r.getAttribute('data-sym'), false); });
  })();

  // ---- movers, baskets, earnings ----------------------------------------------------
  function renderExtra() {
    var row = function (m) { return '<a class="mv-r" href="' + base + '/ticker/' + esc(m[5]) + '/"><b>' + esc(m[0]) + '</b><span>' + esc(m[1]) + '</span><em class="' + cls(m[4]) + '">' + arrow(m[4]) + ' ' + Math.abs(m[4]).toFixed(2) + '%</em></a>'; };
    $('#dk-movers').innerHTML = '<div class="mv-g"><div class="mv-h">Biggest gains</div>' + DESK.movers.up.map(row).join('') + '</div><div class="mv-g"><div class="mv-h">Biggest losses</div>' + DESK.movers.down.map(row).join('') + '</div>';
    renderEarn();
  }
  // The reader's own companies first, then the next dates in the book; a
  // date that has passed since the last build is left out.
  function renderEarn() {
    if (!DESK) return;
    $('#dk-earn-note').textContent = DESK.earnAsof ? 'dates as of ' + day(DESK.earnAsof) : '';
    var today = new Date().toISOString().slice(0, 10), mine = watched(), all = DESK.earn || {};
    var row = function (e) { return '<a class="mv-r" href="' + base + '/ticker/' + esc(e[3]) + '/"><i>' + esc(day(e[2], { weekday: 'short', day: 'numeric', month: 'short' })) + '</i><b>' + esc(e[0]) + '</b><span>' + esc(e[1]) + '</span></a>'; };
    var own = mine.filter(function (s) { return all[s] && all[s] >= today; }).map(function (s) { return [s, nameOf(s), all[s], s.replace(/\./g, '_')]; }).sort(function (a, b) { return a[2] < b[2] ? -1 : 1; });
    var rest = (DESK.earnings || []).filter(function (e) { return e[2] >= today && mine.indexOf(e[0]) < 0; });
    $('#dk-earn').innerHTML = own.length || rest.length ? (own.length ? '<div class="wl-d">My watchlist</div>' + own.map(row).join('') + (rest.length ? '<div class="wl-d">Next in the book</div>' : '') : '') + rest.map(row).join('') : '<p class="dk-empty">No dates on file.</p>';
  }
  function renderThemes() {
    var ai = IDX.lines.find(function (L) { return L.theme; }), list = (ai ? [ai] : []).concat(IDX.themes || []);
    var d = PERIODS[isLong() ? 3 : period].d, pk = PERIODS[isLong() ? 3 : period].k;
    $('#dk-th-note').textContent = isLong() ? '1Y · no ten-year history' : 'as the chart · ' + pk;
    $('#dk-themes').innerHTML = '<div class="mv-r th hd"><b></b><span></span><em>1D</em><em>' + pk + '</em></div>' + list.map(function (t) {
      var vals = t.values.slice(d > 0 ? Math.max(0, t.values.length - d) : 0), first = vals.find(function (v) { return v != null; }), last = lastOf(vals), chg = first && last ? (last / first - 1) * 100 : null;
      return '<a class="mv-r th" href="' + base + '/themes/' + esc(t.theme) + '/"><b>' + esc(SHORT[t.key] || t.label || t.name) + '</b><span>' + spark(vals, 52, 20, 'var(--text-dim)') + '</span><em class="' + cls(t.chg) + '">' + arrow(t.chg) + ' ' + Math.abs(t.chg).toFixed(2) + '%</em><em class="' + cls(chg) + '">' + (chg == null ? '—' : arrow(chg) + ' ' + Math.abs(chg).toFixed(1) + '%') + '</em></a>';
    }).join('');
  }

  // ---- below the fold ------------------------------------------------------------------
  function renderLog(log) {
    $('#dk-log').innerHTML = log.slice(0, 3).map(function (u) {
      return '<div class="lg"><div class="lg-h"><b>' + esc(u.title) + '</b><span>' + esc(day(u.date, { day: 'numeric', month: 'short', year: 'numeric' })) + '</span></div><p>' + esc(u.note) + '</p></div>';
    }).join('');
  }
  function loadWeekly() {
    getJSON('https://alfacat.azenha.ai/api/weekly').then(function (n) {
      if (!n || !n.text) return;
      $('#dk-weekly').innerHTML = '<section class="weekly-card"><h3>✦ The week in the baskets · ' + esc(n.from) + ' → ' + esc(n.asof) + '</h3><p>' + esc(n.text) + '</p>' +
        '<p class="weekly-note">Written by an AI model from AlfaCat’s figures, each one checked before publishing. AI can be wrong — the figures are the source. Information, not investment advice.</p></section>';
    }).catch(function () {});
  }

  // The ten-year lines come from two sources whose weekly bars are dated a
  // day apart, so the same week arrives as two half-empty rows. One row a
  // week, each line's close taken from whichever half has it.
  function weekly(long) {
    var dates = [], rows = long.lines.map(function () { return []; });
    long.dates.forEach(function (d, i) {
      var n = dates.length, near = n && (Date.parse(d) - Date.parse(dates[n - 1])) <= 2 * 864e5;
      if (!near) { dates.push(d); long.lines.forEach(function (L, j) { rows[j].push(L.values[i]); }); return; }
      dates[n - 1] = d;
      long.lines.forEach(function (L, j) { if (L.values[i] != null) rows[j][n - 1] = L.values[i]; });
    });
    return { dates: dates, lines: long.lines.map(function (L, j) { return Object.assign({}, L, { values: rows[j] }); }) };
  }

  // ---- boot ------------------------------------------------------------------------------
  var booted = false;
  function redraw() { if (booted && IDX && isDesk()) { drawChart(); drawHeat(); } }
  function boot() {
    if (booted || !isDesk()) return;
    booted = true;
    Promise.all([getJSON(base + '/data/indices.json'), getJSON(base + '/desk.json'), getJSON(base + '/data/news-feed.json').catch(function () { return []; })]).then(function (r) {
      IDX = r[0]; DESK = r[1]; FEED = r[2] || [];
      if (IDX.long) IDX.long = weekly(IDX.long);
      // A stored line that no longer exists must not leave the chart empty.
      var known = new Set(IDX.lines.map(function (L) { return L.key; }).concat(customSyms));
      on.forEach(function (k) { if (!known.has(k)) on.delete(k); });
      if (!on.size) on.add('VOO');
      $('#dk-asof').textContent = day(DESK.asof, { weekday: 'short', day: 'numeric', month: 'short' });
      renderPeriods(); renderStrip(); drawChart();
      renderHeatPeriods(); drawHeat();
      renderWatch(); renderExtra(); renderThemes();
      if (customSyms.length) loadNames().then(function () {
        Object.keys(customLines).forEach(function (s) { customLines[s].name = nameOf(s); });
        renderStrip();
      });
      customSyms.slice().forEach(function (s) { addCustom(s, false); });
      root.classList.add('ready');
    }).catch(function () {
      IDX = null; DESK = null;
      var sorry = '<p class="dk-empty">Could not load the market data right now. Reload the page to try again.</p>';
      ['#dk-chart', '#dk-heat', '#dk-wl', '#dk-news', '#dk-movers', '#dk-themes', '#dk-earn'].forEach(function (q) { $(q).innerHTML = sorry; });
      $('#dk-strip').innerHTML = ''; $('#dk-asof').textContent = '—'; $('#dk-wl-title').textContent = 'Watchlist';
      $('#dk-add').disabled = true;
    });
    getJSON(base + '/data/changelog.json').then(renderLog).catch(function () {});
    loadWeekly();
    if (window.ResizeObserver) { var ro = new ResizeObserver(function () { clearTimeout(ro.t); ro.t = setTimeout(redraw, 80); }); ro.observe($('#dk-chart')); ro.observe($('#dk-heat')); }
    else addEventListener('resize', redraw);
    // The line colours and the map both follow the theme.
    new MutationObserver(function () { if (booted && IDX) { renderStrip(); drawChart(); drawHeat(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  boot();
  if (mq.addEventListener) mq.addEventListener('change', function () { boot(); redraw(); });
})();
