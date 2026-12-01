// Ask AI on the site: the same answer the app builds on the phone, now in the
// browser. The question is matched against the book (universe.json) and the
// glossary; the figures shown come only from there, and a missing figure
// produces no sentence rather than a guess. The optional AI summary sends the
// question plus those figures to alfacat.azenha.ai/api/ask, which phrases
// them and nothing else; questions asking whether to buy, sell or hold are
// refused here before anything is sent, and again on the server.
//
// Pure functions live on window.ASK so they can be tested with node; the DOM
// wiring at the end runs only on the Ask page.
(function (root) {
  'use strict';
  var CLASS = { 'us-stock': 'US Stock', 'ca-stock': 'Canada', 'eu-stock': 'Europe', 'asia-stock': 'Asia', etf: 'ETF', moex: 'MOEX', crypto: 'Crypto', fx: 'FX', commodity: 'Commodity', index: 'World Index' };
  var SYM = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', RUB: '₽', KRW: '₩', HKD: 'HK$', SGD: 'S$', CAD: 'C$', CHF: 'CHF ', AUD: 'A$', GBp: 'p', SEK: 'kr ', NOK: 'kr ', DKK: 'kr ', CNY: '¥', INR: '₹', BRL: 'R$', TWD: 'NT$' };
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function fmtPrice(v, ccy) { v = num(v); if (v == null) return '—'; var s = SYM[ccy] != null ? SYM[ccy] : (ccy ? ccy + ' ' : ''); return s + v.toLocaleString('en-US', { maximumFractionDigits: v < 5 ? 4 : v < 1000 ? 2 : 0, minimumFractionDigits: v < 1000 && v >= 5 ? 2 : 0 }); }
  function fmtPct(v) { v = num(v); return v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(2) + '%'; }
  function fmtCap(v) { v = num(v); if (v == null) return '—'; if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T'; if (v >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B'; if (v >= 1e6) return '$' + (v / 1e6).toFixed(0) + 'M'; return '$' + v.toLocaleString('en-US'); }
  function fmtCount(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function x1(v) { return v.toFixed(Math.abs(v) >= 100 ? 0 : 1); }
  function pct1(v) { return v.toFixed(1) + '%'; }
  var norm = function (s) { return String(s || '').toLowerCase().trim().replace(/\s+/g, ' '); };

  var METRICS = [
    { key: 'pe', label: 'P/E', aliases: ['pe', 'p/e', 'p e', 'price earnings', 'price/earnings', 'price to earnings', 'price / earnings', 'earnings multiple'], term: 'Price / Earnings', value: function (i) { return num(i.pe); }, fmt: x1,
      note: 'A P/E in the hundreds or thousands usually means earnings close to zero, not an expensive company. Loss-makers have no P/E at all.' },
    { key: 'pb', label: 'P/B', aliases: ['pb', 'p/b', 'price book', 'price/book', 'price to book', 'price / book', 'book value'], term: 'Price / Book', value: function (i) { return num(i.pb); }, fmt: x1 },
    { key: 'roe', label: 'ROE', aliases: ['roe', 'return on equity'], term: 'Return on Equity', value: function (i) { return num(i.roe); }, fmt: pct1 },
    { key: 'div', label: 'Dividend yield', aliases: ['div', 'dividend', 'dividends', 'yield', 'dividend yield', 'div yield'], term: 'Dividend Yield', value: function (i) { return num(i.div); }, fmt: function (v) { return v.toFixed(2) + '%'; } },
    { key: 'mcap', label: 'Market cap', aliases: ['mcap', 'market cap', 'market capitalisation', 'market capitalization', 'cap', 'size'], term: 'Market Capitalisation', value: function (i) { return num(i.mcap); }, fmt: fmtCap, usdOnly: true },
    { key: 'rsi', label: 'RSI', aliases: ['rsi', 'relative strength', 'relative strength index', 'overbought', 'oversold'], term: 'Relative Strength Index', value: function (i) { return num(i.rsi); }, fmt: function (v) { return v.toFixed(0); },
      zones: function (vs) { return [vs.filter(function (v) { return v >= 70; }).length + ' at 70 or above — the zone usually called overbought.', vs.filter(function (v) { return v <= 30; }).length + ' at 30 or below — the zone usually called oversold.']; } },
    { key: 'beta', label: 'Beta', aliases: ['beta', 'β'], term: 'Beta', value: function (i) { return num(i.beta); }, fmt: function (v) { return v.toFixed(2); },
      zones: function (vs) { return [vs.filter(function (v) { return v > 1; }).length + ' above 1 — have swung more than the market.', vs.filter(function (v) { return v < 0; }).length + ' below 0 — have tended to move against it.']; } },
    { key: 'fromHi', label: 'Distance from the 52-week high', aliases: ['52w', '52 week', '52-week', '52 week high', '52-week high', 'from high', 'year high'], value: function (i) { return num(i.fromHi); }, fmt: pct1 },
    { key: 'ma50', label: 'Distance from the 50-day average', aliases: ['ma', 'ma50', 'moving average', '50 day', '50-day', '50 day average', 'sma'], term: 'Moving Average', value: function (i) { return num(i.ma50dist); }, fmt: function (v) { return (v >= 0 ? '+' : '') + v.toFixed(1) + '%'; } },
    { key: 'ytd', label: 'Change this year', aliases: ['ytd', 'year to date', 'this year', 'year-to-date'], value: function (i) { return num(i.chgYTD); }, fmt: fmtPct },
  ];

  function quantile(sorted, q) { var pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); }
  function ranked(m, book) {
    var out = [];
    for (var k = 0; k < book.length; k++) { var i = book[k]; if (m.usdOnly && i.ccy !== 'USD') continue; var v = m.value(i); if (v != null) out.push([i, v]); }
    out.sort(function (a, b) { return a[1] - b[1]; });
    return out;
  }
  function metricStats(m, book, n) {
    n = n || 5;
    var r = ranked(m, book); if (!r.length) return null;
    var sorted = r.map(function (x) { return x[1]; });
    return { metric: m, known: r.length, total: book.length, median: quantile(sorted, .5), q1: quantile(sorted, .25), q3: quantile(sorted, .75),
      top: r.slice().reverse().slice(0, n), bottom: r.slice(0, n), zones: m.zones ? m.zones(sorted) : [] };
  }
  function percentileOf(m, book, v) { var r = ranked(m, book); if (!r.length) return 0; return Math.round(r.filter(function (x) { return x[1] < v; }).length * 100 / r.length); }
  // Below the median the share that matters is the one above: a 0.51% yield
  // is lower than 94% of the book, not "lower than 6%".
  function percentAbove(m, book, v) { var r = ranked(m, book); if (!r.length) return 0; return Math.round(r.filter(function (x) { return x[1] > v; }).length * 100 / r.length); }
  function byKey(k) { for (var j = 0; j < METRICS.length; j++) if (METRICS[j].key === k) return METRICS[j]; return null; }

  function describeInstrument(i, book) {
    var out = [];
    if (num(i.price) != null) {
      var parts = ['Closed at ' + fmtPrice(i.price, i.ccy) + (i.asof ? ' on ' + i.asof : '')];
      if (num(i.chg1d) != null) parts.push(fmtPct(i.chg1d) + ' on the day');
      if (num(i.chgYTD) != null) parts.push(fmtPct(i.chgYTD) + ' this year');
      out.push(parts.join(', ') + '.');
    }
    function vsBook(key, v) { var m = byKey(key), s = metricStats(m, book); if (!s) return ''; var hi = v >= s.median, p = hi ? percentileOf(m, book, v) : percentAbove(m, book, v); return ' — ' + (hi ? 'higher' : 'lower') + ' than ' + p + '% of the ' + fmtCount(s.known) + ' in the book that have one (median ' + m.fmt(s.median) + ')'; }
    if (num(i.pe) != null) out.push('P/E ' + x1(i.pe) + vsBook('pe', i.pe) + '.');
    if (num(i.div) != null && i.div > 0) out.push('Dividend yield ' + i.div.toFixed(2) + '%' + vsBook('div', i.div) + '.');
    if (num(i.roe) != null) out.push('Return on equity ' + pct1(i.roe) + '.');
    if (num(i.rsi) != null) { var r = i.rsi; out.push('RSI ' + r.toFixed(0) + ': ' + (r >= 70 ? 'in the zone usually called overbought' : r <= 30 ? 'in the zone usually called oversold' : 'between 30 and 70, in neither zone') + '.'); }
    if (num(i.fromHi) != null && num(i.hi52) != null) out.push(i.fromHi >= -0.05 ? 'At its 52-week high of ' + fmtPrice(i.hi52, i.ccy) + '.' : Math.abs(i.fromHi).toFixed(1) + '% below its 52-week high of ' + fmtPrice(i.hi52, i.ccy) + '.');
    if (num(i.beta) != null) { var b = i.beta; out.push('Beta ' + b.toFixed(2) + vsBook('beta', b) + ': ' + (b > 1 ? 'has swung more than the market' : b < 0 ? 'has tended to move against the market' : 'has swung less than the market') + '.'); }
    if (i.nextEarnings) out.push('Next earnings ' + i.nextEarnings + '.');
    return out;
  }

  function hasWord(h, n) { var i = h.indexOf(n); if (i < 0) return false; var edge = function (at) { return at < 0 || at >= h.length || !/[a-z0-9]/.test(h[at]); }; return edge(i - 1) && edge(i + n.length); }
  var NOT_TICKERS = { what: 1, tell: 1, about: 1, explain: 1, does: 1, mean: 1, means: 1, with: 1, this: 1, that: 1, from: 1, have: 1, they: 1, show: 1, much: 1, many: 1, high: 1, week: 1, year: 1, over: 1, under: 1, like: 1, than: 1, very: 1, stock: 1, share: 1, price: 1, company: 1, value: 1, ratio: 1, yield: 1, bank: 1, when: 1, where: 1, which: 1, there: 1, their: 1, most: 1, best: 1, next: 1, last: 1, good: 1, book: 1, market: 1 };
  function mentions(raw, book, glossary) {
    var q = norm(raw), metric = null, best = 0, term = null, instrument = null;
    METRICS.forEach(function (m) { m.aliases.concat([norm(m.label)]).forEach(function (a) { if (a.length >= 2 && a.length > best && hasWord(q, a)) { metric = m; best = a.length; } }); });
    glossary.forEach(function (t) { var names = [norm(t.term)]; if (t.abbr) names.push(norm(t.abbr)); if (names.some(function (n) { return n.length >= 3 && hasWord(q, n); })) term = t; });
    var tokens = raw.split(/[^A-Za-z0-9.\-=]+|'s\b/).filter(function (t) { return t.length >= 2; });
    for (var a = 0; a < tokens.length && !instrument; a++) {
      var tok = tokens[a], lower = tok.toLowerCase(), typedAsTicker = tok === tok.toUpperCase() && /[A-Z]/.test(tok);
      for (var k = 0; k < book.length; k++) {
        var i = book[k], sym = i.symbol.toLowerCase();
        var byTicker = sym === lower && (typedAsTicker || (lower.length >= 4 && !NOT_TICKERS[lower]));
        var byName = lower.length >= 4 && !NOT_TICKERS[lower] && norm(i.name).split(' ')[0] === lower;
        if (byTicker || byName) { instrument = i; break; }
      }
    }
    return { metric: metric, term: term, instrument: instrument };
  }

  function ask(raw, book, glossary) {
    var q = norm(raw);
    var a = { query: raw, metric: null, term: null, instrument: null, alsoInstruments: [], alsoTerms: [] };
    if (!q) return a;
    METRICS.forEach(function (m) { if (m.aliases.indexOf(q) >= 0 || norm(m.label) === q) a.metric = m; });
    glossary.forEach(function (t) { if (norm(t.term) === q || (t.abbr && norm(t.abbr) === q)) a.term = t; });
    if (a.metric && !a.term && a.metric.term) glossary.forEach(function (t) { if (t.term === a.metric.term) a.term = t; });
    if (a.term && !a.metric) METRICS.forEach(function (m) { if (m.term === a.term.term) a.metric = m; });
    book.forEach(function (i) { if (norm(i.symbol) === q) a.instrument = i; });
    if (!a.instrument && !a.metric && !a.term) { var named = book.filter(function (i) { return norm(i.name) === q; }); if (named.length === 1) a.instrument = named[0]; }
    if (!a.metric && !a.term && !a.instrument && q.indexOf(' ') >= 0) {
      var m = mentions(raw, book, glossary);
      a.metric = m.metric; a.term = m.term; a.instrument = m.instrument;
      if (a.metric && !a.term && a.metric.term) glossary.forEach(function (t) { if (t.term === a.metric.term) a.term = t; });
    }
    if (q.length >= 2) {
      var starts = [], contains = [];
      book.forEach(function (i) { if (i === a.instrument) return; var s = norm(i.symbol), n = norm(i.name); if (s.indexOf(q) === 0 || n.indexOf(q) === 0) starts.push(i); else if (q.length >= 3 && n.indexOf(q) >= 0) contains.push(i); });
      a.alsoInstruments = starts.concat(contains).slice(0, 8);
    }
    if (q.length >= 3) a.alsoTerms = glossary.filter(function (t) { return t !== a.term && (norm(t.term).indexOf(q) >= 0 || norm(t.def).indexOf(q) >= 0); }).slice(0, 4);
    a.isEmpty = !a.metric && !a.term && !a.instrument && !a.alsoInstruments.length && !a.alsoTerms.length;
    return a;
  }

  // Same list as the app and the server. Deliberately broad.
  var ADVICE = [
    /\bshould (i|we|you)\b/i, /\bshall i\b/i, /\bis (it|this|\S+) a (good |strong )?(buy|sell)\b/i, /\b(a|good|strong) buy\b/i,
    /\bworth (buying|it|investing|owning|holding)\b/i, /\b(buy|sell|hold)(ing)? (or|now|today|it|this|them)\b/i, /\b(when|time) to (buy|sell|get in|get out)\b/i,
    /\bgood (investment|stock|time)\b/i, /\b(under|over)valued\b/i, /\b(cheap|expensive|bargain)\b/i, /\bwill (it|\S+) (go up|go down|rise|fall|drop|crash|recover)\b/i,
    /\b(forecast|predict|prediction|outlook)\b/i, /\brecommend/i, /\bwhich (stock|stocks|share|shares|etf|coin) (to|should|is best)\b/i,
    /\bbest (stock|stocks|share|shares|etf|investment)\b/i, /\bhow much (should|to) (i )?invest\b/i, /\b(go|going) (long|short) on\b/i, /\bmy (money|savings|portfolio) (in|into)\b/i,
    /\b(devo|deveria|devemos)\b/i, /\bvale a pena\b/i, /\b(comprar|vender|manter) (ou|agora|já|hoje)\b/i, /(^|\s)(é|e) (uma )?boa (compra|altura|ação|acção|aposta)/i,
    /\bboa (compra|aposta)\b/i, /\b(barat[oa]s?|car[oa]s?|subvalorizad|sobrevalorizad)/i, /\bvai (subir|descer|cair)\b/i, /\b(previsão|previsao|recomenda)/i, /\b(onde|quanto) investir\b/i,
    /стоит ли/i, /(купить|покупать|продать|продавать|брать|держать|вложить|вкладывать|инвестировать)/i, /(вырастет|упад[её]т|подорожает|подешевеет|прогноз|рекоменд|недооцен|переоцен|дешёв|дешев|дорог)/i,
    /\b(debo|debería|deberia) (comprar|vender|invertir)\b/i, /\bvale la pena\b/i, /\bconviene\b/i, /\b(comprar|vender|comprare|vendere) o (vender|mantener|comprar|vendere|tenere)\b/i,
    /\b(va a|va) (subir|bajar|monter|baisser)\b/i, /(dois-je|devrais-je|faut-il) (acheter|vendre)/i, /\bacheter ou vendre\b/i, /\bvaut le coup\b/i, /\b(sollte|soll) ich\b/i,
    /\blohnt sich\b/i, /\bkaufen oder verkaufen\b/i, /\bkaufempfehlung\b/i, /\b(dovrei|devo) (comprare|vendere)\b/i, /\bsalirà\b/i,
  ];
  function isAdvice(q) { return ADVICE.some(function (re) { return re.test(q); }); }
  function langOf(q) {
    if (/[а-яё]/i.test(q)) return 'ru';
    if (/[ãõ]|\b(o que|ação|ações|acções|não|você|qual é|está a|vale a pena|devo)\b/i.test(q)) return 'pt';
    if (/[ñ¿¡]|\b(qué|cómo|cuál|acción|acciones|del|es el|es la|vale la pena|debo|debería)\b/i.test(q)) return 'es';
    if (/(qu'est|est-ce|c'est|\bquel(le)?\b|\bles\b|\bdes\b|dois-je|faut-il|\bune?\b)/i.test(q)) return 'fr';
    if (/[äöüß]|\b(was|wie|ist|der|die|das|und|aktie|kgv|sollte|soll ich)\b/i.test(q)) return 'de';
    if (/(cos'è|qual è|che cosa|\bdella\b|\bdelle\b|\bazion[ei]\b|\bdovrei\b|\bè il\b)/i.test(q)) return 'it';
    return 'en';
  }
  var REFUSAL = { en: 'I can explain a figure and show what the book holds, but not whether to buy, sell or hold anything. The figures are below.', pt: 'Posso explicar um indicador e mostrar o que os dados contêm, mas não se deve comprar, vender ou manter. Os números estão abaixo.', ru: 'Я могу объяснить показатель и показать, что есть в данных, но не подсказываю, покупать, продавать или держать. Цифры ниже.', es: 'Puedo explicar un indicador y mostrar lo que contienen los datos, pero no si conviene comprar, vender o mantener. Las cifras están abajo.', fr: "Je peux expliquer un indicateur et montrer ce que contiennent les données, mais pas s'il faut acheter, vendre ou conserver. Les chiffres sont ci-dessous.", de: 'Ich kann eine Kennzahl erklären und zeigen, was die Daten enthalten, aber nicht, ob man etwas kaufen, verkaufen oder halten sollte. Die Zahlen stehen unten.', it: 'Posso spiegare un indicatore e mostrare cosa contengono i dati, ma non se comprare, vendere o tenere. I numeri sono qui sotto.' };
  var DISCLAIMER = { en: 'Information, not investment advice.', pt: 'Informação, não aconselhamento de investimento.', ru: 'Информация, а не инвестиционная рекомендация.', es: 'Información, no asesoramiento de inversión.', fr: 'Information, pas un conseil en investissement.', de: 'Information, keine Anlageberatung.', it: 'Informazione, non consulenza sugli investimenti.' };
  var MAYERR = { en: 'AI answers can be wrong — the figures below are the source.', pt: 'As respostas da IA podem estar erradas — os números abaixo são a fonte.', ru: 'Ответы ИИ могут быть неточными — опирайтесь на цифры ниже.', es: 'Las respuestas de la IA pueden ser erróneas: la fuente son las cifras de abajo.', fr: "Les réponses de l'IA peuvent être fausses — les chiffres ci-dessous font foi.", de: 'KI-Antworten können falsch sein – maßgeblich sind die Zahlen unten.', it: "Le risposte dell'IA possono essere sbagliate: la fonte sono i numeri qui sotto." };

  function factsFor(a, book, asof) {
    var out = [], m = a.metric;
    if (a.term) out.push(a.term.term + ': ' + a.term.def);
    if (m) { var s = metricStats(m, book); if (s) {
      out.push(m.label + ' is known for ' + fmtCount(s.known) + ' of ' + fmtCount(s.total) + ' instruments' + (m.usdOnly ? ' (ranked across USD listings only)' : '') + '. Median ' + m.fmt(s.median) + '; the middle half sits between ' + m.fmt(s.q1) + ' and ' + m.fmt(s.q3) + '.');
      s.zones.forEach(function (z) { out.push(z); }); if (m.note) out.push(m.note);
      var row = function (r) { return r[0].symbol + ' (' + r[0].name + ') ' + m.fmt(r[1]); };
      out.push('Highest ' + m.label + ': ' + s.top.map(row).join('; ') + '.'); out.push('Lowest ' + m.label + ': ' + s.bottom.map(row).join('; ') + '.');
    } }
    var i = a.instrument;
    if (i) { out.push(i.symbol + ' · ' + i.name + '. ' + (CLASS[i.class] || i.class) + (i.exch ? ' · ' + i.exch : '') + (i.sector ? ' · ' + i.sector : '') + '.'); describeInstrument(i, book).forEach(function (l) { out.push(l); }); if (m && m.value(i) != null) out.push(i.symbol + ' ' + m.label + ': ' + m.fmt(m.value(i)) + '.'); }
    if (out.length && asof) out.push('Data as of ' + asof + '.');
    return out.join('\n');
  }

  // ---- A question asking for a list becomes a Screener filter; "NVDA vs
  // AMD" sets names side by side. Same reading as the app (lib/ask_screen.dart).
  // "us" is the US, except as the pronoun ("show us dividend stocks"). The
  // lookbehind is built at run time: as a literal it would stop the whole
  // script parsing on Safari before 16.4, which then reads only "U.S."/"USA".
  var US_RE;
  try { US_RE = new RegExp('(\\bu\\.s\\.|\\busa\\b|\\bamerican?\\b|(?<!\\b(?:show|give|tell|for|to|let|help|send|find)\\s)\\bus\\b)'); }
  catch (e) { US_RE = /(\bu\.s\.|\busa\b|\bamerican?\b)/; }
  var SC_REGIONS = [
    [US_RE, 'us', 'US'],
    [/\b(europe|european|eu)\b/, 'eu', 'Europe'],
    [/\b(asia|asian|japan|japanese|korea|korean|hong kong|india|indian|singapore|australia|australian)\b/, 'asia', 'Asia'],
    [/\b(canada|canadian|tsx)\b/, 'ca', 'Canada']
  ];
  var SC_THEMES = [
    [/\b(semis|semiconductors?|chip ?makers?|chips?)\b/, '#semis', 'Semis'],
    [/\b(defen[cs]e|military|aerospace)\b/, '#defence', 'Defence'],
    [/\b(power|nuclear|electricity|utilities)\b/, '#power', 'Power for AI'],
    [/\b(crypto stocks?|crypto shares|bitcoin (stocks?|miners?)|crypto miners?)\b/, '#crypto-stocks', 'Crypto stocks'],
    [/\b(ai|artificial intelligence)\b/, '#ai', 'AI'],
    [/\betfs?\b/, 'etf', 'ETFs']
  ];
  var SC_LISTY = /\b(stocks|shares|names|companies|equities|etfs|semis|which|list|show|find|screen|filter|payers?)\b/;
  var N_ = '(\\d+(?:[.,]\\d+)?)', BELOW = '(?:under|below|less than|lower than|<|up to|at most|max(?:imum)?)', ABOVE = '(?:over|above|more than|greater than|>|at least|min(?:imum)?)';
  function nn(s) { return parseFloat(String(s).replace(',', '.')); }
  function f0(v) { return v === Math.round(v) ? String(v) : v.toFixed(1); }
  function clampN(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function screenFromQuestion(raw) {
    var q = ' ' + String(raw || '').toLowerCase().replace(/-/g, ' ') + ' ';
    if (!SC_LISTY.test(q)) return null;
    var p = { region: 'all', cls: null, pe: 60, dv: 0, rsiMin: 0, rsiMax: 100, sort: 'chg1d', desc: true, fund: false }, parts = [], j, m;
    for (j = 0; j < SC_REGIONS.length; j++) if (SC_REGIONS[j][0].test(q)) { p.region = SC_REGIONS[j][1]; parts.push(SC_REGIONS[j][2]); break; }
    for (j = 0; j < SC_THEMES.length; j++) if (SC_THEMES[j][0].test(q)) { p.cls = SC_THEMES[j][1]; parts.push(SC_THEMES[j][2]); break; }
    m = new RegExp('p ?/? ?e\\s*(?:ratio)?\\s*(?:of\\s*)?' + BELOW + '\\s*' + N_).exec(q) || new RegExp(BELOW + '\\s*' + N_ + '\\s*p ?/? ?e').exec(q);
    if (m) { p.pe = clampN(nn(m[1]), 1, 59); parts.push('P/E ≤ ' + f0(p.pe)); p.sort = 'pe'; p.desc = false; p.fund = true; }
    else if (/\blow p ?\/? ?e\b/.test(q)) { p.pe = 15; parts.push('P/E ≤ 15'); p.sort = 'pe'; p.desc = false; p.fund = true; }
    m = new RegExp('(?:dividend|yield)s?\\s*(?:yield\\s*)?' + ABOVE + '\\s*' + N_).exec(q) || new RegExp(ABOVE + '\\s*' + N_ + '\\s*%?\\s*(?:dividend|yield)').exec(q);
    if (m) { p.dv = clampN(nn(m[1]), 0.1, 20); parts.push('dividend ' + f0(p.dv) + '%+'); }
    else if (/\b(high (dividend|yield)|high yielding)\b/.test(q)) { p.dv = 4; parts.push('dividend 4%+'); }
    else if (/\bdividend/.test(q)) { p.dv = 0.1; parts.push('pays a dividend'); }
    if (p.dv > 0) p.sort = 'div';
    var lo = new RegExp('rsi\\s*' + BELOW + '\\s*' + N_).exec(q), hi = new RegExp('rsi\\s*' + ABOVE + '\\s*' + N_).exec(q), byPe = p.sort === 'pe';
    if (/\boversold\b/.test(q)) { p.rsiMax = 30; parts.push('RSI ≤ 30'); } else if (lo) { p.rsiMax = clampN(nn(lo[1]), 1, 100); parts.push('RSI ≤ ' + f0(p.rsiMax)); }
    if (/\boverbought\b/.test(q)) { p.rsiMin = 70; parts.push('RSI ≥ 70'); } else if (hi) { p.rsiMin = clampN(nn(hi[1]), 0, 99); parts.push('RSI ≥ ' + f0(p.rsiMin)); }
    if (p.rsiMax < 100 && p.dv === 0 && !byPe) { p.sort = 'rsi'; p.desc = false; } else if (p.rsiMin > 0 && p.dv === 0 && !byPe) { p.sort = 'rsi'; p.desc = true; }
    if (/\b(near|close to|at)\s+(their |the |a )?(52 ?week |year |yearly )?highs?\b/.test(q)) { p.sort = 'fromHi'; p.desc = true; parts.push('nearest their 52-week high first'); }
    return parts.length ? { preset: p, parts: parts } : null;
  }
  function presetMatches(i, p) {
    if (p.cls && !(p.cls.charAt(0) === '#' ? (i.themes || []).indexOf(p.cls.slice(1)) >= 0 : i.class === p.cls)) return false;
    if (p.region !== 'all' && i.region !== p.region) return false;
    if (p.fund && (num(i.pe) == null || num(i.mcap) == null)) return false;
    if (p.pe < 60 && num(i.pe) != null && i.pe > p.pe) return false;
    if (p.dv > 0 && (num(i.div) || 0) < p.dv) return false;
    if ((p.rsiMin > 0 || p.rsiMax < 100) && (num(i.rsi) == null || i.rsi < p.rsiMin || i.rsi > p.rsiMax)) return false;
    return true;
  }
  function screenerQuery(p) {
    var o = [];
    if (p.cls) o.push('class=' + encodeURIComponent(p.cls));
    if (p.region !== 'all') o.push('region=' + p.region);
    if (p.fund) o.push('fund=1');
    if (p.pe < 60) o.push('pe=' + p.pe);
    if (p.dv > 0) o.push('dv=' + p.dv);
    if (p.rsiMin > 0 || p.rsiMax < 100) o.push('rsi=' + Math.round(p.rsiMin) + '-' + Math.round(p.rsiMax));
    o.push('sort=' + p.sort, 'dir=' + (p.desc ? 'desc' : 'asc'));
    return '?' + o.join('&');
  }
  var ckey = function (s) { return String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  function resolveSide(side, book) {
    var k = ckey(side), j; if (!k) return null;
    for (j = 0; j < book.length; j++) if (ckey(book[j].symbol) === k) return book[j];
    if (side.length < 3) return null;
    var low = side.toLowerCase(), hit = book.filter(function (i) { return String(i.name || '').toLowerCase().indexOf(low) === 0; });
    hit.sort(function (a, b) { return (num(b.mcap) || 0) - (num(a.mcap) || 0); });
    return hit[0] || null;
  }
  function compareFromQuestion(raw, book) {
    var q = String(raw || '').trim(); if (!q) return null;
    if (!/(\bvs\.?\b|\bversus\b|\bcompare\b|\bcompared\b|,|\bagainst\b)/i.test(q)) return null;
    q = q.replace(/^\s*compare\s+/i, '').replace(/[?!.]+$/, '');
    var sides = q.split(/\s*(?:\bvs\.?\b|\bversus\b|\bagainst\b|\bwith\b|\band\b|\bto\b|,)\s*/i).map(function (s) { return s.replace(/'s$/, '').trim(); }).filter(Boolean);
    if (sides.length < 2 || sides.length > 4) return null;
    var out = [];
    for (var j = 0; j < sides.length; j++) { var i = resolveSide(sides[j], book); if (!i) return null; if (out.indexOf(i) < 0) out.push(i); }
    return out.length >= 2 ? out : null;
  }

  root.ASK = { METRICS: METRICS, CLASS: CLASS, metricStats: metricStats, percentileOf: percentileOf, describeInstrument: describeInstrument, ask: ask, isAdvice: isAdvice, langOf: langOf, REFUSAL: REFUSAL, DISCLAIMER: DISCLAIMER, MAYERR: MAYERR, factsFor: factsFor, screenFromQuestion: screenFromQuestion, compareFromQuestion: compareFromQuestion, presetMatches: presetMatches, fmtPrice: fmtPrice, fmtPct: fmtPct, fmtCount: fmtCount };

  // ---- The page ----
  if (typeof document === 'undefined' || !document.getElementById('ask-form')) return;
  var ENDPOINT = 'https://alfacat.azenha.ai/api/ask', REPORT = 'https://alfacat.azenha.ai/api/ask/report';
  var base = document.getElementById('ask-form').getAttribute('data-base') || '';
  var form = document.getElementById('ask-form'), input = document.getElementById('ask-in'), out = document.getElementById('ask-out'), aiSlot = document.getElementById('ask-ai');
  var book = null, glossary = [], asof = '', loading = null, current = null, lastQ = '';
  var esc = function (s) { return String(s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); };
  var slug = function (s) { return s.replace(/\./g, '_'); };
  function load() {
    if (loading) return loading;
    out.hidden = false; out.innerHTML = '<p class="dim">Loading the book…</p>';
    loading = Promise.all([
      fetch(base + '/data/universe.json').then(function (r) { return r.json(); }),
      fetch(base + '/data/glossary.json').then(function (r) { return r.json(); }).catch(function () { return []; }),
      fetch(base + '/data/meta.json').then(function (r) { return r.json(); }).catch(function () { return {}; }),
    ]).then(function (r) { book = r[0]; glossary = r[1] || []; asof = (r[2] && r[2].latestBar) || ''; },
      function (e) {
        // A failed download must not be remembered: the next question tries again.
        loading = null;
        out.innerHTML = '<p class="dim">Could not load the book — check the connection and ask again.</p>';
        throw e;
      });
    return loading;
  }
  function para(t) { return '<p>' + esc(t) + '</p>'; }
  function rankRows(rows, m) { return rows.map(function (r) { return '<a class="ask-rank" href="' + base + '/ticker/' + slug(r[0].symbol) + '/"><b>' + esc(r[0].symbol) + '</b><span>' + esc(r[0].name) + '</span><em>' + esc(m.fmt(r[1])) + '</em></a>'; }).join(''); }
  function fmtDiv(v) { return (v < 1 ? v.toFixed(2) : v.toFixed(1)) + '%'; }
  var SORTCOL = { chg1d: ['1D', function (i) { return num(i.chg1d); }, fmtPct], div: ['Div', function (i) { return num(i.div); }, function (v) { return v == null ? '—' : fmtDiv(v); }], pe: ['P/E', function (i) { return num(i.pe); }, function (v) { return v == null ? '—' : v.toFixed(1); }], rsi: ['RSI', function (i) { return num(i.rsi); }, function (v) { return v == null ? '—' : v.toFixed(0); }], fromHi: ['From 52w high', function (i) { return num(i.fromHi); }, function (v) { return v == null ? '—' : v.toFixed(1) + '%'; }] };
  function screenCard(sc) {
    var p = sc.preset, col = SORTCOL[p.sort] || SORTCOL.chg1d;
    var rows = book.filter(function (i) { return presetMatches(i, p); });
    rows.sort(function (a, b) { var av = col[1](a), bv = col[1](b); if (av == null && bv == null) return a.symbol < b.symbol ? -1 : 1; if (av == null) return 1; if (bv == null) return -1; return p.desc ? bv - av : av - bv; });
    var h = '<section class="card ask-card"><h3>Screen the book <span class="dim" style="float:right;font-weight:500;font-size:13px">' + (rows.length === 1 ? '1 match' : fmtCount(rows.length) + ' matches') + '</span></h3><p class="dim" style="margin-top:-6px">' + esc(sc.parts.join(' · ')) + ' · sorted by ' + col[0] + '</p>';
    h += rows.slice(0, 5).map(function (i) { var v = col[1](i); return '<a class="ask-rank" href="' + base + '/ticker/' + slug(i.symbol) + '/"><b>' + esc(i.symbol) + '</b><span>' + esc(i.name) + '</span><em>' + esc(col[2](v)) + '</em></a>'; }).join('');
    if (!rows.length) h += para((p.dv > 0 || p.fund) && p.region !== 'all' && p.region !== 'us' ? 'Dividend yields and P/E are on file for US listings only; elsewhere the book carries prices and technicals. Try the same screen for the US.' : 'Nothing in the book meets all of these at the latest close.');
    return h + '<p><a class="btn" href="' + base + '/screener/' + screenerQuery(p) + '">Open in Screener →</a></p></section>';
  }
  function compareCard(items) {
    var rows = [['Price', function (i) { return fmtPrice(i.price, i.ccy); }], ['1D', function (i) { return fmtPct(i.chg1d); }, function (i) { return i.chg1d; }], ['YTD', function (i) { return fmtPct(i.chgYTD); }, function (i) { return i.chgYTD; }], ['P/E', function (i) { return num(i.pe) == null ? '—' : i.pe.toFixed(1); }], ['Div', function (i) { return num(i.div) == null ? '—' : fmtDiv(i.div); }], ['RSI', function (i) { return num(i.rsi) == null ? '—' : String(Math.round(i.rsi)); }], ['Beta', function (i) { return num(i.beta) == null ? '—' : i.beta.toFixed(2); }], ['From 52w high', function (i) { return num(i.fromHi) == null ? '—' : i.fromHi.toFixed(1) + '%'; }], ['Market cap', function (i) { return fmtCap(i.mcap); }]];
    var h = '<section class="card ask-card"><h3>Side by side</h3><div class="tbl-wrap"><table class="ask-cmp"><thead><tr><th></th>' + items.map(function (i) { return '<th><a href="' + base + '/ticker/' + slug(i.symbol) + '/">' + esc(i.symbol) + '</a></th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) { h += '<tr><td>' + r[0] + '</td>' + items.map(function (i) { var c = r[2] ? (num(r[2](i)) == null ? '' : r[2](i) >= 0 ? ' up' : ' down') : ''; return '<td class="num' + c + '">' + esc(r[1](i)) + '</td>'; }).join('') + '</tr>'; });
    return h + '</tbody></table></div><p><a class="btn" href="' + base + '/compare/?symbols=' + items.map(function (i) { return encodeURIComponent(i.symbol); }).join(',') + '">Compare charts →</a></p></section>';
  }
  function render(a) {
    var h = '';
    if (a.compared) h += compareCard(a.compared);
    else if (a.screen) h += screenCard(a.screen);
    if (a.metric || a.term) {
      var m = a.metric, s = m ? metricStats(m, book) : null;
      h += '<section class="card ask-card"><h3>' + esc(m ? m.label : a.term.term) + '</h3>';
      if (a.term) h += para(a.term.def);
      if (m && !s) h += para('The book carries no ' + m.label + ' figures today.');
      if (!m) h += para('This is a concept rather than a figure the book carries per instrument, so there is nothing to rank.');
      if (s) {
        h += para('Known for ' + fmtCount(s.known) + ' of ' + fmtCount(s.total) + ' instruments' + (m.usdOnly ? ' (ranked across USD listings only, since each market states it in its own currency)' : '') + '. Median ' + m.fmt(s.median) + '; the middle half sits between ' + m.fmt(s.q1) + ' and ' + m.fmt(s.q3) + '.');
        s.zones.forEach(function (z) { h += para(z); }); if (m.note) h += para(m.note);
        h += '<div class="ask-rank-h">Highest</div>' + rankRows(s.top, m) + '<div class="ask-rank-h">Lowest</div>' + rankRows(s.bottom, m);
      }
      h += '</section>';
    }
    var i = a.instrument;
    if (i) {
      h += '<section class="card ask-card"><h3>' + esc(i.symbol) + ' · ' + esc(i.name) + '</h3><p class="dim" style="margin-top:-6px">' + esc([CLASS[i.class] || i.class, i.exch, i.sector].filter(Boolean).join(' · ')) + '</p>';
      describeInstrument(i, book).forEach(function (l) { h += para(l); });
      h += '<p><a class="btn" href="' + base + '/ticker/' + slug(i.symbol) + '/">Chart and all metrics →</a></p></section>';
    }
    if (a.alsoInstruments.length) {
      h += '<div class="ask-rank-h">' + (i || a.metric || a.term ? 'Also in the book' : 'In the book') + '</div>' + a.alsoInstruments.map(function (u) { return '<a class="ask-rank" href="' + base + '/ticker/' + slug(u.symbol) + '/"><b>' + esc(u.symbol) + '</b><span>' + esc(u.name) + '</span><em class="' + (num(u.chg1d) == null ? '' : u.chg1d >= 0 ? 'up' : 'down') + '">' + esc(fmtPct(u.chg1d)) + '</em></a>'; }).join('');
    }
    if (a.alsoTerms.length) h += '<div class="ask-rank-h">In the glossary</div><div class="chip-row">' + a.alsoTerms.map(function (t) { return '<button type="button" class="chip" data-ask="' + esc(t.term) + '">' + esc(t.term) + '</button>'; }).join('') + '</div>';
    if (!h) h = '<p class="dim">Nothing on “' + esc(a.query.trim()) + '” in the book or the glossary. The book holds ' + fmtCount(book.length) + ' instruments: US, Canadian, European and Asian shares, ETFs, FX, crypto, commodities and world indexes. Try a ticker, a company name, or a figure such as P/E or RSI.</p>';
    out.hidden = false; out.innerHTML = h;
  }
  function aiCard(r) {
    var lang = r.lang || 'en';
    return '<div class="ask-aicard' + (r.refused ? ' refused' : '') + '"><div class="t">' + (r.refused ? '⛔ Not something I answer' : '✨ AI summary') + '</div><p>' + esc(r.answer) + '</p><p class="dim small">' + (r.refused ? esc(r.disclaimer) : esc((MAYERR[lang] || MAYERR.en) + ' ' + r.disclaimer)) + '</p>' + (r.refused ? '' : '<button type="button" class="ask-report" data-report>⚑ Report this answer</button>') + '</div>';
  }
  function aiSlotButton() { aiSlot.innerHTML = '<button type="button" class="btn ask-aibtn" id="ask-aibtn">✨ Ask AI for a summary</button>'; }
  function askAi() {
    var q = lastQ; if (!q || !current) return;
    var lang = langOf(q);
    if (isAdvice(q)) { aiSlot.innerHTML = aiCard({ refused: true, answer: REFUSAL[lang] || REFUSAL.en, disclaimer: DISCLAIMER[lang] || DISCLAIMER.en, lang: lang }); return; }
    var facts = factsFor(current, book, asof);
    // A comparison sends each named instrument's figures, so the summary can
    // set them side by side from the facts alone.
    if (current.compared) facts = [facts, 'COMPARED:'].concat(current.compared.reduce(function (acc, i) { return acc.concat([i.symbol + ' · ' + i.name + '.'], describeInstrument(i, book)); }, [])).filter(Boolean).join('\n');
    if (!facts) return;
    var ok = true; try { ok = localStorage.getItem('ac-ai-consent') === '1'; } catch (e) {}
    if (!ok) { if (!confirm('To write a summary, your question and the figures shown here are sent to our server and on to Claude, an AI model by Anthropic (or, if it is unavailable, a model on Cloudflare). Nothing that identifies you is sent, and we keep no record of it. Continue?')) return; try { localStorage.setItem('ac-ai-consent', '1'); } catch (e) {} }
    aiSlot.innerHTML = '<p class="dim">Asking…</p>';
    fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: q.slice(0, 300), facts: facts.slice(0, 6000), asof: asof }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.answer) { aiSlotButton(); return; }
        j.lang = j.lang || lang; j.disclaimer = j.disclaimer || DISCLAIMER[j.lang] || DISCLAIMER.en;
        aiSlot.innerHTML = aiCard(j);
        var rb = aiSlot.querySelector('[data-report]');
        if (rb) rb.addEventListener('click', function () {
          var reason = prompt('Why? 1 — a figure is wrong or made up, 2 — it sounds like investment advice, 3 — offensive, 4 — something else', '1');
          var map = { 1: 'wrong', 2: 'advice', 3: 'offensive', 4: 'other' }; if (!reason || !map[reason.trim()]) return;
          fetch(REPORT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason: map[reason.trim()], q: q, answer: j.answer, model: j.model || '', lang: j.lang }) })
            .then(function (r) { rb.textContent = r.ok ? 'Thank you — sent for review.' : 'Could not send the report.'; rb.disabled = true; })
            .catch(function () { rb.textContent = 'Could not send the report.'; });
        });
      })
      .catch(function () { aiSlotButton(); });
  }
  function run(q) {
    q = String(q || '').trim(); if (!q) { out.hidden = true; aiSlot.innerHTML = ''; return; }
    lastQ = q; input.value = q;
    load().then(function () {
      current = ask(q, book, glossary);
      // Never for advice-seeking questions: those are declined as before.
      if (!isAdvice(q)) { current.compared = compareFromQuestion(q, book); current.screen = current.compared ? null : screenFromQuestion(q); }
      render(current);
      if (!current.isEmpty || isAdvice(q) || current.compared) aiSlotButton(); else aiSlot.innerHTML = '';
    }).catch(function (e) { if (window.console) console.error(e); });
    try { history.replaceState(null, '', location.pathname + '?q=' + encodeURIComponent(q)); } catch (e) {}
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); run(input.value); input.blur(); });
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-ask]'); if (c) { run(c.getAttribute('data-ask')); return; }
    if (e.target.closest('#ask-aibtn')) askAi();
  });
  var q0 = new URLSearchParams(location.search).get('q'); if (q0) run(q0);
})(typeof window !== 'undefined' ? window : globalThis);
