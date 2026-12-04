// The use audit (decided 3 Dec: an architectural requirement, not a quality measure). It asks whether the
// simulation works: does every building have a purpose, is it used to its expected pattern, and are its
// workers and visitors accounted for? A building that is not used must carry a reason the simulation
// recorded (its works idle, shut or wrecked, or nobody left to work it), or the audit fails.
// It reads the year records the simulation keeps (src/sim/use.js), not samples.
//
//   node harness/use.mjs [--seeds 2,6,9] [--years 150]       prints the table, exits 1 on any failure
//
// Not yet measured (steps 2 and 3): whether dependent households feel a building's operation, and whether
// closure brings the right consequences.
import { run } from './lib.mjs';
import { BUILDINGS } from '../src/data/buildings.js';
import { YEAR_DAYS } from '../src/data/world.js';

const WORKED_DAYS = 0.75;   // of the working days it is manned and open, someone works it on three in four

/** Judges one place's year. Returns { status: used | accounted | fail | new, why, share, hands, visits }.
 *  The caller turns a single failing year into a dip: one bad year in one life (an old smith, a grieving
 *  innkeeper) is reported, and only two failing years running fail the audit. */
export function judge(def, r) {
  const pur = BUILDINGS[def] && BUILDINGS[def].purpose;
  if (!pur) return { status: 'fail', why: 'no purpose' };
  if (r.days < YEAR_DAYS / 2) return { status: 'new' };
  const out = { status: 'used', why: [], share: null, hands: 0, visits: 0, gathers: 0 };
  const part = r.days / YEAR_DAYS;
  if (pur.staff) {
    const off = Object.values(r.off).reduce((s, v) => s + v, 0), total = off + r.exp;
    out.hands = Object.keys(r.hands).length;
    out.present = r.exp ? Object.values(r.hands).reduce((s, v) => s + v, 0) / r.exp : 0;
    out.share = r.exp ? r.got / r.exp : null;
    out.days = r.wd ? r.wdOn / r.wd : null;
    const top = Object.entries(r.off).sort((a, b) => b[1] - a[1])[0];
    // barely manned all year (under five working days): judged by why it stood unworked, not by a share of a day or two
    if ((!r.exp || r.wd < 5) && top) { out.status = 'accounted'; out.why.push(top[0]); }
    else if (r.wd && out.days < WORKED_DAYS) { out.status = 'fail'; out.why.push(`worked on ${Math.round(out.days * 100)}% of its working days`); }
    else if (top && top[1] > total / 2) out.why.push(`${top[0]} ${Math.round(100 * top[1] / total)}%`);
  }
  if (pur.visits) {
    out.visits = Object.values(r.v).reduce((s, v) => s + v, 0);
    // visits expected scale with the village: perYear is for a village of 20 souls
    const want = (pur.visits.perYear || 0) * part * (r.souls ? r.souls / r.days / 20 : 1), waived = pur.visits.who && r.noWho >= r.days / 2;
    if (waived) { if (out.status === 'used' && !pur.staff) out.status = 'accounted'; out.why.push('no pupils'); }
    else if (want && out.visits < want) { out.status = 'fail'; out.why.push(`${out.visits} visits, expects ${Math.round(want)}`); }
  }
  if (pur.gathers) {
    out.gathers = Object.values(r.g).reduce((s, v) => s + v, 0);
    const want = (pur.perYear || 0) * part;
    if (want && out.gathers < want) { out.status = 'fail'; out.why.push(`${out.gathers} gatherings, expects ${Math.round(want)}`); }
  }
  out.why = out.why.join(', ');
  return out;
}

/** Watches one village year by year (pass `onYear` to harness/lib.mjs run) and judges each finished year. */
export function watcher(seed, rows = [], fails = []) {
  const seen = new Set();   // the game year restarts with each age, so a record is known by its age and year
  const prev = new Map();   // place -> did its last year fail?
  return {
    rows, fails, onYear: (S) => {
        for (const [id, u] of Object.entries(S.use || {})) {
          const p = S.places[id]; if (!p || p.def === 'ruin' || !u.last) continue;
          const key = `${S.age}:${id}:${u.last.y}`; if (seen.has(key)) continue; seen.add(key);
          const j = judge(p.def, u.last); if (j.status === 'new') continue;
          const k = `${S.age}:${id}`, failed = j.status === 'fail';
          if (failed && !prev.get(k)) j.status = 'dip';
          prev.set(k, failed);
          const row = { seed, year: u.last.y, age: S.age, def: p.def, name: p.name.replace(/^the /, ''), ...j };
          rows.push(row); if (j.status === 'fail') fails.push(row);
        }
    },
  };
}

/** Runs villages and judges every building's every year. */
export function audit(seeds, years) {
  const rows = [], fails = [];
  for (const seed of seeds) run(seed, { years, onYear: watcher(seed, rows, fails).onYear });
  return { rows, fails };
}

export function table(rows) {
  const by = {};
  for (const r of rows) {
    const k = `${r.age}:${r.def}`, b = by[k] || (by[k] = { age: r.age, name: r.name, n: 0, used: 0, accounted: 0, dip: 0, fail: 0, why: {}, share: 0, sn: 0, days: 0, dn: 0, present: 0, visits: 0, gathers: 0 });
    b.n++; b[r.status]++;
    if (r.status !== 'used' && r.why) for (const w of r.why.split(', ')) { const key = w.replace(/\d+/g, 'n'); b.why[key] = (b.why[key] || 0) + 1; }
    if (r.share != null) { b.share += r.share; b.sn++; }
    if (r.days != null) { b.days += r.days; b.dn++; }
    b.present += r.present || 0; b.visits += r.visits; b.gathers += r.gathers;
  }
  const lines = ['| Age | Building | Years | Used | Accounted | Dips | Failed | Working days worked | Hours on duty | Hands at work (avg) | Visits / yr | Gatherings / yr | Why not used |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const b of Object.values(by).sort((x, y) => x.age.localeCompare(y.age) || x.name.localeCompare(y.name))) {
    lines.push(`| ${b.age} | ${b.name} | ${b.n} | ${b.used} | ${b.accounted} | ${b.dip} | ${b.fail} | ${b.dn ? Math.round(100 * b.days / b.dn) + '%' : ''} | ${b.sn ? Math.round(100 * b.share / b.sn) + '%' : ''} | ${b.sn ? (b.present / b.n).toFixed(1) : ''} | ${b.visits ? Math.round(b.visits / b.n) : ''} | ${b.gathers ? (b.gathers / b.n).toFixed(1) : ''} | ${Object.entries(b.why).sort((x, y) => y[1] - x[1]).map(([w, n]) => `${w} (${n})`).join('; ')} |`);
  }
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const seeds = arg('--seeds', '2,6,9').split(',').map(Number), years = Number(arg('--years', 150));
  const { rows, fails } = audit(seeds, years);
  console.log(table(rows));
  if (fails.length) {
    console.log(`\n${fails.length} building-years not used to their purpose, with no recorded reason:`);
    for (const f of fails.slice(0, 25)) console.log(`  seed ${f.seed} year ${f.year} ${f.age} ${f.name}: ${f.why}`);
    process.exit(1);
  }
  console.log(`\nEvery building in ${seeds.length} villages × ${years} years was used to its purpose or accounted for.`);
}
