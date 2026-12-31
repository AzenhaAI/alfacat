// Shared client-side state for AlfaCat, persisted per-browser in localStorage.
// WL = personal watchlist (symbols the user pinned).
// RU = whether Russian / MOEX listings are revealed (hidden by default).
(function () {
  window.WL = {
    key: 'ac-watchlist',
    get() { try { const v = JSON.parse(localStorage.getItem(this.key)); return Array.isArray(v) ? v : []; } catch { return []; } },
    has(s) { return this.get().includes(s); },
    toggle(s) {
      const l = this.get(); const i = l.indexOf(s);
      if (i >= 0) l.splice(i, 1); else l.push(s);
      try { localStorage.setItem(this.key, JSON.stringify(l)); } catch (e) {}
      document.dispatchEvent(new CustomEvent('wl-change', { detail: l }));
      return this.has(s);
    },
  };
  window.RU = {
    key: 'ac-show-ru',
    on() { try { return localStorage.getItem(this.key) === '1'; } catch { return false; } },
    set(v) {
      try { localStorage.setItem(this.key, v ? '1' : '0'); } catch (e) {}
      document.dispatchEvent(new CustomEvent('ru-change', { detail: !!v }));
    },
  };
  // Which currency portfolio totals are reported in. Instruments keep their own
  // quote currency — only the aggregates convert, using the FX rows we already
  // ship, so nothing here needs a new data source.
  window.CCY = {
    key: 'ac-display-ccy',
    list: ['USD', 'EUR', 'GBP', 'RUB', 'CHF', 'JPY', 'CAD', 'AUD', 'CNY'],
    symbol: { USD: '$', EUR: '€', GBP: '£', RUB: '₽', CHF: 'CHF ', JPY: '¥', CAD: 'C$', AUD: 'A$', CNY: '¥' },
    get() { try { const v = localStorage.getItem(this.key); return this.list.includes(v) ? v : 'USD'; } catch { return 'USD'; } },
    set(v) {
      if (!this.list.includes(v)) return;
      try { localStorage.setItem(this.key, v); } catch (e) {}
      document.dispatchEvent(new CustomEvent('ccy-change', { detail: v }));
    },
  };
  // Portfolio: { SYMBOL: { qty, cost } } in localStorage. cost = average price paid.
  window.PF = {
    key: 'ac-portfolio',
    get() { try { return JSON.parse(localStorage.getItem(this.key)) || {}; } catch (e) { return {}; } },
    save(m) { try { localStorage.setItem(this.key, JSON.stringify(m)); } catch (e) {} document.dispatchEvent(new CustomEvent('pf-change', { detail: m })); },
    set(sym, qty, cost, frozen) { const m = this.get(); m[sym] = { qty: +qty, cost: +cost, ...(frozen ? { frozen: true } : {}) }; this.save(m); },
    toggleFrozen(sym) { const m = this.get(); if (m[sym]) { m[sym].frozen = !m[sym].frozen; if (!m[sym].frozen) delete m[sym].frozen; this.save(m); } },
    remove(sym) { const m = this.get(); delete m[sym]; this.save(m); },
  };
  // A star button as an HTML string; call WL.star(symbol) in row templates.
  window.WL.star = function (s) {
    const on = this.has(s);
    return `<button class="star${on ? ' on' : ''}" data-wl="${s}" aria-label="${on ? 'Remove from' : 'Add to'} watchlist" title="Watchlist">${on ? '★' : '☆'}</button>`;
  };
  // Delegate star clicks globally so dynamically-rendered rows work too.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wl]');
    if (!b) return;
    e.preventDefault();
    const s = b.dataset.wl;
    const on = window.WL.toggle(s);
    // Every star of the symbol on the page, not just the one clicked: unpinning
    // from the watchlist table left the movers' star filled.
    document.querySelectorAll('[data-wl]').forEach((x) => {
      if (x.dataset.wl !== s) return;
      x.classList.toggle('on', on);
      x.textContent = on ? '★' : '☆';
      x.setAttribute('aria-label', (on ? 'Remove ' + s + ' from' : 'Add ' + s + ' to') + ' watchlist');
    });
  });

})();
