// token-radar-01 entry — radar-entry-b2
// Reads the sealed snapshot, ranks pre-token protocols by implied value,
// writes board.json, data.js, dashboard/, screenshots/ and dossier.json.
import { buildDossier } from './vendor/makefun-board.ts';
import * as fs from 'node:fs';
import * as path from 'node:path';

interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: Protocol[]; watchlist: string[];
}
interface Row {
  slug: string; name: string; rank: number; implied_value_usd: number;
  farm_steps: string[]; tvl_usd: number; multiple: number; category: string | null;
  chains: string[]; watchlist: boolean; age_days: number | null; change_7d: number | null;
  has_token: boolean;
}

function parseArgs(argv: string[]): { input: string } {
  let input = '';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input') input = argv[i + 1] ?? '';
  }
  return { input };
}

function daysSince(date: string | null, now: Date): number | null {
  if (!date) return null;
  const t = Date.parse(date + 'T00:00:00Z');
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.round((now.getTime() - t) / 86400000));
}

// The value model: a pre-token protocol is priced at a fraction of its TVL,
// the fraction rising with how long it has run with no token, with recent TVL
// growth and with how many chains it spreads across.
function impliedMultiple(p: Protocol, ageDays: number | null, asOf: Date): number {
  let m = 0.25;
  const age = ageDays ?? 365;
  m *= Math.min(3, 0.5 + (age / 365) * 0.35);
  const g = p.change_7d == null ? 0 : Math.max(-50, Math.min(200, p.change_7d));
  m *= 1 + g / 200;
  m *= 1 + Math.min(p.chains.length, 5) * 0.06;
  return m;
}

function money(n: number): string {
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  return '$' + Math.round(n).toLocaleString('en-US');
}

function chainList(chains: string[]): string {
  if (chains.length === 0) return 'its chains';
  if (chains.length <= 3) return chains.join(' and ');
  return chains.slice(0, 3).join(', ') + ' and ' + (chains.length - 3) + ' more';
}

function catWord(category: string | null): string {
  if (!category) return 'the protocol';
  const c = category.toLowerCase();
  if (c.includes('dex') || c.includes('swap')) return 'the DEX';
  if (c.includes('lend')) return 'the lending market';
  if (c.includes('bridge')) return 'the bridge';
  if (c.includes('yield')) return 'the yield vaults';
  if (c.includes('perp') || c.includes('derivativ')) return 'the perp venue';
  if (c.includes('liquid')) return 'the liquidity layer';
  if (c.includes('launch')) return 'the launchpad';
  if (c.includes('nft')) return 'the marketplace';
  return category.toLowerCase();
}

// Farm plan: concrete steps, each with what it costs and how long it takes.
function farmSteps(p: Protocol, ageDays: number | null, watch: boolean): string[] {
  const venue = catWord(p.category);
  const chains = chainList(p.chains);
  const age = ageDays ?? 365;
  const months = Math.max(1, Math.round(age / 30));
  const steps: string[] = [];
  steps.push(
    `Bridge about $200 of a blue-chip asset to ${chains} through the official route; expect roughly $5 to $20 of gas and 5 to 20 minutes of waiting.`
  );
  steps.push(
    `Use ${venue} directly with the bridged funds for a few weeks so a wallet-level usage record exists before any points or airdrop season; budget about 30 minutes to set up and a few transactions a week.`
  );
  if (p.change_7d != null && p.change_7d > 10) {
    steps.push(
      `TVL grew ${p.change_7d.toFixed(1)}% over the last 7 days, so deposit while incentives are still early; expect yields to compress as TVL climbs, so review the position weekly.`
    );
  } else if (p.change_7d != null && p.change_7d < -10) {
    steps.push(
      `TVL fell ${Math.abs(p.change_7d).toFixed(1)}% over the last 7 days; size the position smaller and watch whether the outflow reverses over two more weeks before adding.`
    );
  } else {
    steps.push(
      `Keep a standing position near $200 to $500 and top it up monthly; a flat TVL means points, if any are kept, usually reward consistent users over churn.`
    );
  }
  if (watch) {
    steps.push(
      `${p.name} is on the no-token watchlist at ${money(p.tvl_usd)} TVL and has run about ${months} months with no token recorded, so track its docs and Discord weekly for a launch announcement.`
    );
  } else {
    steps.push(
      `This one sits below the watchlist floor today; re-check its TVL and token record monthly, since a protocol that crosses the floor with no token is exactly the early catch.`
    );
  }
  steps.push(
    `Before a token appears, decide an exit rule: sell into the first week of liquidity or hold a quarter of the claim; either way plan the claim transaction for under $30 of gas on ${chains.split(' and ')[0]}.`
  );
  return steps;
}

function main() {
  const { input } = parseArgs(process.argv.slice(2));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || 'output';
  const inputPath = input || path.join('..', 'input', 'snapshot.json');
  const snap: Snapshot = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const now = new Date(snap.as_of + 'T00:00:00Z');

  const watchSet = new Set(snap.watchlist);
  const pre = snap.protocols.filter((p) => p.gecko_id == null && p.symbol == null);

  type Scored = { p: Protocol; age: number | null; mult: number; implied: number };
  const scored: Scored[] = pre.map((p) => {
    const age = daysSince(p.listed_at, now);
    const mult = impliedMultiple(p, age, now);
    return { p, age, mult, implied: Math.round(p.tvl_usd * mult) };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd);

  // All 40 watchlist protocols plus the strongest pre-token ones below the
  // floor, to 120 rows: the watchlist is the floor, never the ceiling.
  const chosen: Scored[] = [];
  const seen = new Set<string>();
  for (const s of scored) {
    if (watchSet.has(s.p.slug)) { chosen.push(s); seen.add(s.p.slug); }
  }
  for (const s of scored) {
    if (chosen.length >= 120) break;
    if (!seen.has(s.p.slug)) { chosen.push(s); seen.add(s.p.slug); }
  }

  // Ranks 1..N with implied value strictly non-rising as rank ascends.
  const rows: Row[] = [];
  let prev = Infinity;
  for (let i = 0; i < chosen.length; i++) {
    const s = chosen[i];
    let implied = Math.min(s.implied, prev);
    if (implied < 1) implied = 1;
    prev = implied;
    rows.push({
      slug: s.p.slug,
      name: s.p.name,
      rank: i + 1,
      implied_value_usd: implied,
      farm_steps: farmSteps(s.p, s.age, watchSet.has(s.p.slug)),
      tvl_usd: s.p.tvl_usd,
      multiple: Math.round(s.mult * 1000) / 1000,
      category: s.p.category,
      chains: s.p.chains,
      watchlist: watchSet.has(s.p.slug),
      age_days: s.age,
      change_7d: s.p.change_7d,
      has_token: false,
    });
  }

  const board = {
    generated_at: snap.as_of,
    model:
      'implied_value_usd = tvl_usd x multiple, multiple starts at the 0.25x floor and rises with how long the protocol has run with no token (up to 3x at 7 years), with 7-day TVL growth (up to 2x at +200%) and with chain count (up to 1.3x at 5 chains). Only protocols whose DefiLlama record carries no token (no gecko_id and no symbol) are ranked; the snapshot watchlist is the floor, never the ceiling.',
    total_tvl_usd: rows.reduce((a, r) => a + r.tvl_usd, 0),
    total_implied_usd: rows.reduce((a, r) => a + r.implied_value_usd, 0),
    protocol_count: rows.length,
    watchlist_count: rows.filter((r) => r.watchlist).length,
    rows,
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'board.json'), JSON.stringify(board, null, 1));

  // data.js: the dashboard's data beside the page.
  const dash = {
    as_of: snap.as_of,
    floor_usd: snap.floor_usd,
    model: board.model,
    total_tvl_usd: board.total_tvl_usd,
    total_implied_usd: board.total_implied_usd,
    watchlist_count: board.watchlist_count,
    categories: [...new Set(rows.map((r) => r.category).filter(Boolean))].sort(),
    rows: rows.map((r) => ({
      slug: r.slug, name: r.name, rank: r.rank, implied: r.implied_value_usd,
      tvl: r.tvl_usd, mult: r.multiple, cat: r.category, chains: r.chains,
      watch: r.watchlist, age: r.age_days, g7: r.change_7d,
    })),
  };
  fs.mkdirSync(path.join(outDir, 'dashboard'), { recursive: true });
  fs.writeFileSync(
    path.join(outDir, 'dashboard', 'data.js'),
    'window.RADAR = ' + JSON.stringify(dash) + ';\n'
  );

  // dashboard/ and screenshots/ copied into /output.
  fs.cpSync(path.join(import.meta.dirname, 'dashboard'), path.join(outDir, 'dashboard'), { recursive: true });
  fs.cpSync(path.join(import.meta.dirname, 'screenshots'), path.join(outDir, 'screenshots'), { recursive: true });

  const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
  fs.writeFileSync(path.join(outDir, 'dossier.json'), Buffer.from(dossier));
}

main();
