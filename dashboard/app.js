// Token Radar dashboard — renders the board, a detail view and a filtered view.
// Views are chosen by query string so headless screenshots can pick a state:
//   index.html                      board
//   index.html?view=detail&id=slug  one protocol
//   index.html?view=filtered&q=term pre-filtered board
(function () {
  const R = window.RADAR;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    return '$' + Math.round(n).toLocaleString('en-US');
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Farm plan, mirrored from the board generator: same templates, keyed on
  // what the snapshot itself carries (category, chains, age, 7-day change).
  function farmSteps(r) {
    const chains = r.chains.length ? (r.chains.length <= 3 ? r.chains.join(' and ')
      : r.chains.slice(0, 3).join(', ') + ' and ' + (r.chains.length - 3) + ' more') : 'its chains';
    const c = (r.cat || '').toLowerCase();
    const venue = c.includes('dex') || c.includes('swap') ? 'the DEX'
      : c.includes('lend') ? 'the lending market'
      : c.includes('bridge') ? 'the bridge'
      : c.includes('yield') ? 'the yield vaults'
      : c.includes('perp') || c.includes('derivativ') ? 'the perp venue'
      : c.includes('launch') ? 'the launchpad'
      : r.cat ? r.cat.toLowerCase() : 'the protocol';
    const months = Math.max(1, Math.round((r.age == null ? 365 : r.age) / 30));
    const s = [];
    s.push('Bridge about $200 of a blue-chip asset to ' + chains + ' through the official route; expect roughly $5 to $20 of gas and 5 to 20 minutes of waiting.');
    s.push('Use ' + venue + ' directly with the bridged funds for a few weeks so a wallet-level usage record exists before any points or airdrop season; budget about 30 minutes to set up and a few transactions a week.');
    if (r.g7 != null && r.g7 > 10) s.push('TVL grew ' + r.g7.toFixed(1) + '% over the last 7 days, so deposit while incentives are still early; expect yields to compress as TVL climbs, so review the position weekly.');
    else if (r.g7 != null && r.g7 < -10) s.push('TVL fell ' + Math.abs(r.g7).toFixed(1) + '% over the last 7 days; size the position smaller and watch whether the outflow reverses over two more weeks before adding.');
    else s.push('Keep a standing position near $200 to $500 and top it up monthly; a flat TVL means points, if any are kept, usually reward consistent users over churn.');
    if (r.watch) s.push(esc(r.name) + ' is on the no-token watchlist at ' + fmt(r.tvl) + ' TVL and has run about ' + months + ' months with no token recorded, so track its docs and Discord weekly for a launch announcement.');
    else s.push('This one sits below the watchlist floor today; re-check its TVL and token record monthly, since a protocol that crosses the floor with no token is exactly the early catch.');
    s.push('Before a token appears, decide an exit rule: sell into the first week of liquidity or hold a quarter of the claim; either way plan the claim transaction for under $30 of gas on ' + chains.split(' and ')[0] + '.');
    return s;
  }

  $('asof').textContent = R.as_of;
  $('s-tvl').textContent = fmt(R.total_tvl_usd);
  $('s-imp').textContent = fmt(R.total_implied_usd);
  $('s-n').textContent = R.rows.length;
  $('s-w').textContent = R.watchlist_count;
  $('model').textContent = R.model;

  let sortK = 'rank', sortDir = 1, q = '', wonly = false;

  function visible() {
    const t = q.trim().toLowerCase();
    return R.rows.filter((r) =>
      (!wonly || r.watch) &&
      (!t || (r.name + ' ' + (r.cat || '')).toLowerCase().includes(t)));
  }

  function renderBoard() {
    const rows = visible().slice().sort((a, b) => {
      const x = a[sortK], y = b[sortK];
      const c = typeof x === 'string' ? String(x).localeCompare(String(y)) : (x - y);
      return c * sortDir;
    });
    $('count').textContent = rows.length + ' of ' + R.rows.length + ' protocols';
    $('rows').innerHTML = rows.map((r) =>
      '<tr data-slug="' + esc(r.slug) + '"' + (r.watch ? ' class="wl"' : '') + '>' +
      '<td class="num">' + r.rank + '</td>' +
      '<td>' + esc(r.name) + '</td>' +
      '<td class="dim">' + esc(r.cat || '—') + '</td>' +
      '<td class="right">' + fmt(r.tvl) + '</td>' +
      '<td class="right" style="color:var(--accent)">' + fmt(r.implied) + '</td>' +
      '<td class="right dim">' + r.mult.toFixed(2) + 'x</td>' +
      '<td><span class="pill' + (r.watch ? ' on' : '') + '">' + (r.watch ? 'WATCH' : '—') + '</span></td>' +
      '</tr>').join('');
  }

  function renderDetail(slug) {
    const r = R.rows.find((x) => x.slug === slug) || R.rows[0];
    const age = r.age == null ? 'unknown' : Math.round(r.age / 30) + ' months';
    $('detail').innerHTML =
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="cat">' + esc(r.cat || 'Uncategorised') + ' · ' + esc(r.chains.join(', ')) + '</div>' +
      '<div class="grid">' +
      cell('Rank', '#' + r.rank) + cell('Implied cap', fmt(r.implied)) +
      cell('TVL', fmt(r.tvl)) + cell('MCap / TVL', r.mult.toFixed(3) + 'x') +
      cell('Age, no token', age) + cell('7d TVL change', r.g7 == null ? '—' : r.g7.toFixed(1) + '%') +
      cell('Watchlist', r.watch ? 'yes' : 'no') +
      '</div>' +
      '<h3>How to farm it</h3><ol>' +
      farmSteps(r).map((s) => '<li>' + s + '</li>').join('') + '</ol>';
    function cell(k, v) { return '<div class="cell"><span class="k">' + k + '</span><span class="v">' + v + '</span></div>'; }
    $('view-board').hidden = true;
    $('view-detail').hidden = false;
  }

  function boardView() {
    $('view-detail').hidden = true;
    $('view-board').hidden = false;
  }

  $('rows').addEventListener('click', (e) => {
    const tr = e.target.closest('tr');
    if (tr) { location.search = '?view=detail&id=' + tr.dataset.slug; }
  });
  $('q').addEventListener('input', (e) => { q = e.target.value; renderBoard(); });
  $('wonly').addEventListener('change', (e) => { wonly = e.target.checked; renderBoard(); });
  $('back').addEventListener('click', () => { location.search = ''; });
  document.querySelectorAll('thead th[data-k]').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.k;
      sortDir = k === sortK ? -sortDir : (k === 'rank' || k === 'name' ? 1 : -1);
      sortK = k;
      renderBoard();
    });
  });

  const params = new URLSearchParams(location.search);
  const view = params.get('view') || 'board';
  if (view === 'detail') {
    renderDetail(params.get('id'));
  } else {
    if (view === 'filtered') {
      q = params.get('q') || '';
      $('q').value = q;
      wonly = params.get('watch') === '1';
      $('wonly').checked = wonly;
    }
    renderBoard();
  }
})();
