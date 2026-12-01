// The Markets heatmap: the largest USD listings as tiles, area by market cap,
// colour by the day's move, grouped by sector — the app's treemap, in the
// browser. Squarified layout (Bruls, Huizing & van Wijk, 2000): rows chosen
// to keep every tile close to square, so the small ones stay readable.
(function () {
  function squarify(items, x, y, w, h) {
    var live = items.filter(function (i) { return i.v > 0; }).sort(function (a, b) { return b.v - a.v; });
    var out = [];
    if (!live.length || w <= 0 || h <= 0) return out;
    var total = live.reduce(function (a, i) { return a + i.v; }, 0), scale = w * h / total, idx = 0;
    while (idx < live.length) {
      var side = Math.min(w, h), row = [], rowArea = 0, best = Infinity;
      while (idx < live.length) {
        var a = live[idx].v * scale, cand = rowArea + a, minA = Math.min.apply(null, row.concat([live[idx]]).map(function (i) { return i.v * scale; })), maxA = Math.max.apply(null, row.concat([live[idx]]).map(function (i) { return i.v * scale; }));
        var ratio = Math.max(side * side * maxA / (cand * cand), cand * cand / (side * side * minA));
        if (row.length && ratio > best) break;
        row.push(live[idx]); rowArea = cand; best = ratio; idx++;
      }
      var thick = rowArea / side, px = x, py = y;
      if (w >= h) { row.forEach(function (i) { var len = i.v * scale / thick; out.push({ d: i, x: x, y: py, w: thick, h: len }); py += len; }); x += thick; w -= thick; }
      else { row.forEach(function (i) { var len = i.v * scale / thick; out.push({ d: i, x: px, y: y, w: len, h: thick }); px += len; }); y += thick; h -= thick; }
    }
    return out;
  }
  function colour(chg) {
    var t = Math.max(-4, Math.min(4, chg)) / 4;
    var dark = document.documentElement.getAttribute('data-theme') !== 'light';
    var base = dark ? [38, 44, 50] : [226, 231, 234];
    var up = dark ? [22, 115, 86] : [26, 150, 110], down = dark ? [138, 46, 46] : [200, 70, 70];
    var to = t >= 0 ? up : down, k = Math.abs(t);
    return 'rgb(' + base.map(function (b, i) { return Math.round(b + (to[i] - b) * k); }).join(',') + ')';
  }
  var mount = document.getElementById('heat-mount'), rows = null;
  function draw() {
    if (!rows || !mount) return;
    var W = mount.clientWidth || 600, H = Math.round(Math.min(560, Math.max(360, W * 0.62)));
    mount.style.height = H + 'px';
    var sectors = {};
    rows.forEach(function (r) { (sectors[r[2]] = sectors[r[2]] || []).push(r); });
    var groups = Object.keys(sectors).map(function (s) { return { v: sectors[s].reduce(function (a, r) { return a + r[3]; }, 0), s: s, rows: sectors[s] }; });
    var base = mount.getAttribute('data-base') || '', h = '';
    squarify(groups, 0, 0, W, H).forEach(function (g) {
      var pad = 1;
      h += '<div class="heat-sec" style="left:' + g.x + 'px;top:' + g.y + 'px;width:' + g.w + 'px;height:' + g.h + 'px"><span>' + g.d.s + '</span></div>';
      squarify(g.d.rows.map(function (r) { return { v: r[3], r: r }; }), g.x + pad, g.y + pad + (g.w > 90 && g.h > 40 ? 14 : 0), g.w - pad * 2, g.h - pad * 2 - (g.w > 90 && g.h > 40 ? 14 : 0)).forEach(function (t) {
        var r = t.d.r, big = t.w > 54 && t.h > 30, mid = t.w > 36 && t.h > 18;
        h += '<a class="heat-tile" href="' + base + '/ticker/' + r[5] + '/" title="' + r[0] + ' · ' + r[1].replace(/"/g, '') + ' · ' + (r[4] > 0 ? '+' : '') + r[4] + '%" style="left:' + t.x + 'px;top:' + t.y + 'px;width:' + t.w + 'px;height:' + t.h + 'px;background:' + colour(r[4]) + '">' + (mid ? '<b>' + r[0] + '</b>' : '') + (big ? '<span>' + (r[4] > 0 ? '+' : '') + r[4] + '%</span>' : '') + '</a>';
      });
    });
    mount.innerHTML = h;
  }
  window.HEAT = {
    show: function () {
      if (!mount) return;
      if (rows) { draw(); return; }
      mount.innerHTML = '<div class="skel" style="height:100%"></div>';
      fetch((mount.getAttribute('data-base') || '') + '/heat.json').then(function (r) { return r.json(); }).then(function (j) { rows = j; draw(); }).catch(function () { mount.innerHTML = '<p class="dim">Could not load the heatmap.</p>'; });
    },
  };
  var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(draw, 120); });
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();
