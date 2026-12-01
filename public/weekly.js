// The week's note on the theme baskets, written on the server from the
// site's own figures (alfacat-bot /api/weekly) and checked figure by figure
// before it is published. Shows nothing until a note exists.
(function () {
  var mount = document.getElementById('weekly-note');
  if (!mount) return;
  var esc = function (s) { return String(s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); };
  fetch('https://alfacat.azenha.ai/api/weekly').then(function (r) { return r.ok ? r.json() : null; }).then(function (n) {
    if (!n || !n.text) return;
    mount.innerHTML =
      '<section class="weekly-card"><h3>✦ The week in the baskets · ' + esc(n.from) + ' → ' + esc(n.asof) + '</h3>' +
      '<p>' + esc(n.text) + '</p>' +
      '<p class="weekly-note">Written by an AI model from AlfaCat’s figures, each one checked before publishing. AI can be wrong — the figures are the source. Information, not investment advice.</p></section>';
  }).catch(function () {});
})();
