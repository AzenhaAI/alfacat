// Chart, indicator toggles, period buttons and crosshair for a ticker page.
//
// This used to live inline in every generated ticker page. Identical bytes,
// 1315 times: about 20 MB of duplicated JavaScript in the build output, pushed
// nightly into both deploy repos, and re-parsed by the browser on every ticker
// you open. As one file it is parsed once and cached.
//
// The price series is fetched rather than inlined for the same reason — the
// page carried its own copy of data that already ships at /data/ohlc/.
(async () => {
  const cfg = window.AC_TICKER;
  if (!cfg) return;
  const { symbol, ccy, base, CCY_SYM } = cfg;

  // Data files are named by the raw symbol; only the page directory is slugged.
  let ohlc = [];
  try {
    const r = await fetch(`${base}/data/ohlc/${encodeURIComponent(symbol)}.json`);
    if (r.ok) ohlc = (await r.json()).ohlc ?? [];
  } catch (e) { /* chart stays empty; the page's numbers are server-rendered */ }
    // --- Watchlist button ---
    const btn = document.getElementById('wl-btn');
    const sync = () => {
      const on = window.WL.has(symbol);
      btn.classList.toggle('on', on);
      btn.textContent = on ? '★ In watchlist' : '☆ Add to watchlist';
    };
    btn.addEventListener('click', () => { window.WL.toggle(symbol); sync(); });
    document.addEventListener('wl-change', sync);
    sync();

    // --- Interactive chart ---
    // No history (offline, or a file that failed to load): say so instead of
    // throwing on the empty series and leaving a skeleton spinning for ever.
    if (!ohlc.length) {
      document.querySelectorAll('.chart-skel').forEach((el) => el.remove());
      const cw = document.getElementById('cw');
      if (cw) cw.innerHTML = '<p class="dim" style="padding:24px 12px;text-align:center">Price history could not be loaded — check the connection and reload.</p>';
      return;
    }
    const OHLC = ohlc;                 // [[t,o,h,l,c,v], ...]
    const N = OHLC.length;
    const closes = OHLC.map((r) => r[4]);
    const MA = closes.map((_, i) => i < 49 ? null : closes.slice(i - 49, i + 1).reduce((s, v) => s + v, 0) / 50);
    // Indicator series (over full history; sliced to the visible window at render)
    const emaArr = (a, p) => { const k = 2 / (p + 1); let prev = null; return a.map((v) => { if (v == null) return null; prev = prev == null ? v : v * k + prev * (1 - k); return prev; }); };
    const SMA20 = closes.map((_, i) => i < 19 ? null : closes.slice(i - 19, i + 1).reduce((s, v) => s + v, 0) / 20);
    const bStd = (i) => { const m = SMA20[i]; return Math.sqrt(closes.slice(i - 19, i + 1).reduce((s, v) => s + (v - m) ** 2, 0) / 20); };
    const BBU = closes.map((_, i) => i < 19 ? null : SMA20[i] + 2 * bStd(i));
    const BBL = closes.map((_, i) => i < 19 ? null : SMA20[i] - 2 * bStd(i));
    const RSI = (() => { const o = new Array(N).fill(null); let g = 0, l = 0; for (let i = 1; i < N; i++) { const ch = closes[i] - closes[i - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0); if (i <= 14) { g += up; l += dn; if (i === 14) { g /= 14; l /= 14; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } else { g = (g * 13 + up) / 14; l = (l * 13 + dn) / 14; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; })();
    const E12 = emaArr(closes, 12), E26 = emaArr(closes, 26);
    const MACD = closes.map((_, i) => i >= 25 ? E12[i] - E26[i] : null);
    const SIGNAL = emaArr(MACD, 9);
    const ind = { bb: false, rsi: false, macd: false };
    const W = 1000, Hp = 300, Hv = 46, PADX = 6;
    const symC = CCY_SYM[ccy] ?? (ccy ? `${ccy} ` : '');
    const money = (v) => symC + (+v).toLocaleString('en-US', { maximumFractionDigits: v < 5 ? 4 : 2 });
    const fmtDate = (t) => new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    let period = '1Y', logScale = false, cur = null;
    const $ = (id) => document.getElementById(id);

    const startIndex = (p) => {
      const lastT = OHLC[N - 1][0];
      let from;
      if (p === '1M') from = lastT - 30 * 864e5;
      else if (p === '3M') from = lastT - 91 * 864e5;
      else if (p === '6M') from = lastT - 182 * 864e5;
      else if (p === 'YTD') from = Date.UTC(new Date(lastT).getUTCFullYear(), 0, 1);
      else from = -Infinity;
      for (let i = 0; i < N; i++) if (OHLC[i][0] >= from) return i;
      return N - 1;
    };
    const ymap = (v, min, max) => logScale
      ? Hp - 6 - ((Math.log(v) - Math.log(min)) / ((Math.log(max) - Math.log(min)) || 1)) * (Hp - 12)
      : Hp - 6 - ((v - min) / ((max - min) || 1)) * (Hp - 12);

    function render() {
      const start = startIndex(period);
      const seg = OHLC.slice(start);
      const n = seg.length;
      let min = Math.min(...seg.map((r) => r[3])), max = Math.max(...seg.map((r) => r[2]));
      if (ind.bb) { const u2 = BBU.slice(start).filter((v) => v != null), l2 = BBL.slice(start).filter((v) => v != null); if (u2.length) { max = Math.max(max, ...u2); min = Math.min(min, ...l2); } }
      if (logScale && min <= 0) min = Math.min(...seg.map((r) => r[4]).filter((v) => v > 0)) || 1;
      const xAt = (i) => PADX + (n < 2 ? 0 : i / (n - 1)) * (W - PADX * 2);
      const pts = seg.map((r, i) => [xAt(i), ymap(r[4], min, max)]);
      const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      $('line').setAttribute('d', line);
      $('area').setAttribute('d', `${line} L${pts[n - 1][0].toFixed(1)},${Hp} L${pts[0][0].toFixed(1)},${Hp} Z`);
      // MA overlay for the visible window
      let md = '', begun = false;
      MA.slice(start).forEach((v, i) => { if (v == null) return; md += `${begun ? 'L' : 'M'}${xAt(i).toFixed(1)},${ymap(v, min, max).toFixed(1)} `; begun = true; });
      $('ma').setAttribute('d', md);
      // Bollinger bands (20, 2σ)
      if (ind.bb) {
        const pFrom = (arr) => { let d = '', b = false; arr.slice(start).forEach((v, i) => { if (v == null) return; d += `${b ? 'L' : 'M'}${xAt(i).toFixed(1)},${ymap(v, min, max).toFixed(1)} `; b = true; }); return d; };
        $('bbU').setAttribute('d', pFrom(BBU)); $('bbL').setAttribute('d', pFrom(BBL)); $('bbM').setAttribute('d', pFrom(SMA20));
        const up2 = [], lo2 = [];
        BBU.slice(start).forEach((v, i) => { if (v != null) up2.push([xAt(i), ymap(v, min, max)]); });
        BBL.slice(start).forEach((v, i) => { if (v != null) lo2.push([xAt(i), ymap(v, min, max)]); });
        let fd = '';
        if (up2.length) { fd = 'M' + up2.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L'); for (let i = lo2.length - 1; i >= 0; i--) fd += ` L${lo2[i][0].toFixed(1)},${lo2[i][1].toFixed(1)}`; fd += ' Z'; }
        $('bbFill').setAttribute('d', fd);
      } else { ['bbU', 'bbL', 'bbM', 'bbFill'].forEach((id) => $(id).setAttribute('d', '')); }
      // colour by window performance
      const up = seg[n - 1][4] >= seg[0][4];
      const col = up ? 'var(--up)' : 'var(--down)';
      $('line').setAttribute('stroke', col);
      $('fillTop').setAttribute('stop-color', col); $('fillTop').setAttribute('stop-opacity', '0.22');
      $('fillBot').setAttribute('stop-color', col); $('fillBot').setAttribute('stop-opacity', '0');
      // volume bars
      const vmax = Math.max(...seg.map((r) => r[5]), 1);
      const vw = Math.max((W - PADX * 2) / n * 0.7, 0.5);
      $('svgV').innerHTML = seg.map((r, i) => {
        const h = (r[5] / vmax) * (Hv - 2), x = xAt(i), rising = i > 0 ? r[4] >= seg[i - 1][4] : true;
        return `<rect x="${(x - vw / 2).toFixed(1)}" y="${(Hv - h).toFixed(1)}" width="${vw.toFixed(1)}" height="${h.toFixed(1)}" fill="var(--${rising ? 'up' : 'down'})" opacity="0.3"/>`;
      }).join('');
      $('yhi').textContent = money(max); $('ylo').textContent = money(min);
      cur = { seg, n, min, max, xAt };
      renderRSI(start, xAt); renderMACD(start, xAt);
    }

    function renderRSI(start, xAt) {
      if (!ind.rsi) return;
      const seg = RSI.slice(start), H = 70, pad = 6, w = 1000;
      const yv = (r) => H - pad - (r / 100) * (H - pad * 2);
      let d = '', b = false;
      seg.forEach((v, i) => { if (v == null) return; d += `${b ? 'L' : 'M'}${xAt(i).toFixed(1)},${yv(v).toFixed(1)} `; b = true; });
      $('svgR').innerHTML =
        `<line x1="0" y1="${yv(70)}" x2="${w}" y2="${yv(70)}" stroke="var(--down)" stroke-width="0.8" stroke-dasharray="3 3" opacity="0.5"/>` +
        `<line x1="0" y1="${yv(30)}" x2="${w}" y2="${yv(30)}" stroke="var(--up)" stroke-width="0.8" stroke-dasharray="3 3" opacity="0.5"/>` +
        `<path d="${d}" fill="none" stroke="var(--accent)" stroke-width="1.5"/>`;
    }

    function renderMACD(start, xAt) {
      if (!ind.macd) return;
      const m = MACD.slice(start), s = SIGNAL.slice(start), H = 70, mid = H / 2, w = 1000;
      const vals = m.filter((v) => v != null).concat(s.filter((v) => v != null)).map(Math.abs);
      const maxAbs = Math.max(1e-6, ...vals);
      const yv = (v) => mid - (v / maxAbs) * (mid - 4);
      const bw = Math.max(w / m.length * 0.6, 0.5);
      let bars = '';
      m.forEach((v, i) => { if (v == null || s[i] == null) return; const hist = v - s[i], yy = yv(hist), x = xAt(i); bars += `<rect x="${(x - bw / 2).toFixed(1)}" y="${Math.min(mid, yy).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(yy - mid).toFixed(1)}" fill="var(--${hist >= 0 ? 'up' : 'down'})" opacity="0.4"/>`; });
      const pLine = (arr, col) => { let d = '', b = false; arr.forEach((v, i) => { if (v == null) return; d += `${b ? 'L' : 'M'}${xAt(i).toFixed(1)},${yv(v).toFixed(1)} `; b = true; }); return `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.4"/>`; };
      $('svgM').innerHTML = `<line x1="0" y1="${mid}" x2="${w}" y2="${mid}" stroke="var(--border)" stroke-width="1"/>` + bars + pLine(m, 'var(--accent)') + pLine(s, 'var(--accent-2)');
    }

    // Hover crosshair + tooltip (HTML overlay for crisp text)
    const cw = $('cw');
    function onMove(e) {
      if (!cur) return;
      const rect = cw.getBoundingClientRect();
      const cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
      let i = Math.round((cx / rect.width) * (cur.n - 1));
      i = Math.max(0, Math.min(cur.n - 1, i));
      const r = cur.seg[i];
      const xpx = (cur.xAt(i) / W) * rect.width;
      const ypx = ymap(r[4], cur.min, cur.max);
      $('cross').style.display = 'block'; $('cross').style.left = xpx + 'px';
      $('dot').style.display = 'block'; $('dot').style.left = xpx + 'px'; $('dot').style.top = ypx + 'px';
      const chg = ((r[4] - cur.seg[0][4]) / cur.seg[0][4]) * 100;
      const tip = $('tip');
      tip.innerHTML = `<div class="d">${fmtDate(r[0])}</div><div class="p">${money(r[4])} <span class="${chg >= 0 ? 'up' : 'down'}">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span></div>`;
      tip.style.display = 'block';
      tip.style.left = Math.max(2, Math.min(xpx - tip.offsetWidth / 2, rect.width - tip.offsetWidth - 2)) + 'px';
    }
    function onLeave() { $('cross').style.display = $('dot').style.display = $('tip').style.display = 'none'; }
    cw.addEventListener('pointermove', onMove);
    cw.addEventListener('pointerleave', onLeave);
    cw.addEventListener('touchmove', onMove, { passive: true });

    $('periods').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      period = b.dataset.p;
      $('periods').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      render();
    }));
    $('logtog').addEventListener('change', (e) => { logScale = e.target.checked; render(); });
    $('inds').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.ind; ind[k] = !ind[k]; b.classList.toggle('on', ind[k]);
      $('rsiPanel').hidden = !ind.rsi; $('macdPanel').hidden = !ind.macd;
      render();
    }));
    render();
    window.addEventListener('resize', onLeave);
})();
