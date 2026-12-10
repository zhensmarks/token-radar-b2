// Local gate check for this entry (the kit ships no scorer for token-radar-01:
// `grade-local` refuses program/v1 kits with an unpublished scorer).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { buildDossier } from './vendor/makefun-board.ts';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] ?? join(here, 'out');
const SNAP = JSON.parse(readFileSync(process.argv[3] ??
  'C:/Users/bengs/makefun-bounties/token-radar-kit2/token-radar-01-kit/token-radar-kit3/token-radar-01-kit/input/snapshot.json', 'utf8'));
const slugs = new Set(SNAP.protocols.map((p) => p.slug));
const fails = [];
const ok = (cond, name, detail) => { if (!cond) fails.push(`${name}: ${detail}`); else console.log(`pass ${name}`); };

const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const NET = /https?:\/\//;

const dash = join(OUT, 'dashboard');
const walk = (dir, root = dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  return e.isDirectory() ? walk(p, root) : [{ path: p, rel: p.slice(root.length + 1), size: statSync(p).size }];
});
const files = walk(dash);
ok(existsSync(join(dash, 'index.html')), 'dashboard_files:index.html', 'missing');
ok(files.some((f) => f.rel.endsWith('.css')), 'dashboard_files:css', 'no css');
ok(files.some((f) => f.rel.endsWith('.js')), 'dashboard_files:js', 'no js');
ok(files.length <= 400, 'dashboard_files:count', files.length);
ok(files.reduce((s, f) => s + f.size, 0) <= 4_194_304, 'dashboard_files:bytes', 'too big');
for (const f of files) {
  ok(NAME.test(f.rel.split('/').pop()), 'dashboard_files:name', f.rel);
  const text = readFileSync(f.path, 'utf8');
  if (NET.test(text)) fails.push(`dashboard_files:network ${f.rel}`);
}
if (!fails.some((f) => f.startsWith('dashboard_files'))) console.log('pass dashboard_files');

const raw = JSON.parse(readFileSync(join(OUT, 'board.json'), 'utf8'));
const rows = Array.isArray(raw) ? raw : raw.rows;
ok(statSync(join(OUT, 'board.json')).size <= 8_388_608, 'board_file:bytes', 'too big');
ok(Array.isArray(rows) && rows.length >= 100 && rows.length <= 4000, 'board_file:rows', rows?.length);
const seen = new Set();
let shapeFail = false;
for (const r of rows) {
  if (!slugs.has(r.slug)) { fails.push(`board_file:slug ${r.slug}`); shapeFail = true; }
  if (typeof r.name !== 'string' || r.name.trim() === '') { fails.push(`board_file:name ${r.slug}`); shapeFail = true; }
  if (!Number.isSafeInteger(r.rank) || r.rank <= 0) { fails.push(`board_file:rank ${r.slug}`); shapeFail = true; }
  if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) { fails.push(`board_file:implied ${r.slug}`); shapeFail = true; }
  if (seen.has(r.slug)) { fails.push(`board_file:dup ${r.slug}`); shapeFail = true; }
  seen.add(r.slug);
  const steps = r.farm_steps;
  if (!Array.isArray(steps) || steps.length < 3 || steps.length > 12) { fails.push(`farm_steps:count ${r.slug}`); continue; }
  for (const s of steps) {
    const t = String(s).trim();
    if (t.length < 20 || t.length > 600) fails.push(`farm_steps:len ${r.slug} ${t.length}`);
  }
}
ok(!shapeFail, 'board_file:shape', 'see above');
const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
let sorted = true;
for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) sorted = false;
for (let i = 1; i < rows.length; i++) if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) sorted = false;
ok(sorted, 'sorted_by_value', 'ranks or order');
ok(new Set(rows.map((r) => r.implied_value_usd)).size > 1, 'sorted_by_value:distinct', 'all equal');
const missing = SNAP.watchlist.filter((s) => !seen.has(s));
ok(missing.length === 0, 'coverage', missing.join(','));

const shotDir = join(OUT, 'screenshots');
const shots = readdirSync(shotDir).filter((n) => !n.startsWith('.'));
ok(shots.length >= 3 && shots.length <= 4, 'screenshots:count', shots.length);
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
for (const n of shots) {
  const buf = readFileSync(join(shotDir, n));
  ok(NAME.test(n), 'screenshots:name', n);
  ok(buf.length <= 524_288, 'screenshots:bytes', `${n} ${buf.length}`);
  ok(buf.slice(1, 4).toString() === 'PNG', 'screenshots:png', n);
  const { w, h } = pngSize(buf);
  const long = Math.max(w, h), short = Math.min(w, h);
  ok(long <= 1440 && short >= 800, 'screenshots:dims', `${n} ${w}x${h}`);
}

const dossier = readFileSync(join(OUT, 'dossier.json'));
const built = buildDossier(OUT, { text_max_bytes: 65536 });
ok(Buffer.compare(dossier, Buffer.from(built)) === 0, 'dossier_matches', 'bytes differ');
ok(dossier.length <= 1_572_864, 'dossier:bytes', dossier.length);

console.log(fails.length === 0 ? '\nGATE OK' : `\n${fails.length} FAILURES:\n${fails.slice(0, 20).join('\n')}`);
process.exit(fails.length === 0 ? 0 : 1);
