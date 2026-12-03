// A village's development, decade by decade or half-century by half-century (Rob's test, 3 Dec): what was built,
// rebuilt, left to decay and lost; who lived, died, came and went; what people did for a living; how the
// settlement's footprint moved; and what happened that lasted. Its question is whether the village changes, so
// it reports what differs between one snapshot and the next.
//
//   node harness/development.mjs --seed 3 --to 1792 [--every 50] [--hold] [--out review/dev.md]
//
// --hold keeps the manor village in its own age (no interlude), to see what it does with the centuries.
import fs from 'node:fs';
import path from 'node:path';
import { run } from './lib.mjs';
import { tick } from '../src/sim/clock.js';
import { AGES } from '../src/data/ages.js';
import { calYear, S } from '../src/sim/state.js';
import { familyKey } from '../src/sim/heraldry.js';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const seed = +arg('--seed', 3), to = +arg('--to', 1792), every = +arg('--every', 50), hold = process.argv.includes('--hold');
const out = arg('--out', `review/development-${seed}${hold ? '-held' : ''}.md`);

const keepNext = AGES.medieval.next;
if (hold) AGES.medieval.next = null;   // no successor: the manor age never closes
const plain = h => String(h).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const live = () => S.agents.filter(a => !a.dead);

function snapshot() {
  const people = live(), places = {};
  for (const p of Object.values(S.places)) places[p.id] = { def: p.def, name: p.name, kind: p.kind, home: !!p.home, field: p.kind === 'field', ruin: p.def === 'ruin', rebuilt: p.rebuilt || 0, decay: p.decay || 0, wear: p.wear || 0, era: p.era, x: p.x, y: p.y, w: p.w, h: p.h };
  const built = Object.values(places).filter(p => !p.field && !p.ruin);
  const xs = built.flatMap(p => [p.x, p.x + p.w]), ys = built.flatMap(p => [p.y, p.y + p.h]);
  const jobs = {}; for (const a of people) if (a.age >= 16) jobs[a.job] = (jobs[a.job] || 0) + 1;
  return {
    year: calYear(), tick: S.tick, age: S.age, era: S.era || 0,
    pop: people.length, homes: new Set(people.map(a => a.home)).size,
    families: new Set(people.map(familyKey)), jobs, places,
    footprint: xs.length ? { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 } : null,
  };
}

/** What changed between two snapshots, and what the annals record in between. */
function change(a, b) {
  const ids = new Set([...Object.keys(a.places), ...Object.keys(b.places)]), d = { built: [], gone: [], rebuilt: [], decaying: [], worn: [], renamed: [] };
  for (const id of ids) {
    const p = a.places[id], q = b.places[id];
    if (!p && q) { if (!q.field) d.built.push(q.ruin ? q.name : q.name); continue; }
    if (p && !q) { if (!p.field) d.gone.push(p.name); continue; }
    if (q.field || q.ruin) continue;
    if (q.rebuilt && q.rebuilt !== p.rebuilt) d.rebuilt.push(q.name);
    if (q.decay && !p.decay) d.decaying.push(q.name);
    if (Math.floor(q.wear * 3) > Math.floor(p.wear * 3)) d.worn.push(q.name);
    if (p.name !== q.name) d.renamed.push(`${p.name} → ${q.name}`);
  }
  const came = [...b.families].filter(f => !a.families.has(f)), went = [...a.families].filter(f => !b.families.has(f));
  const jobs = [...new Set([...Object.keys(a.jobs), ...Object.keys(b.jobs)])].map(j => [j, (a.jobs[j] || 0), (b.jobs[j] || 0)]).filter(([, x, y]) => x !== y);
  const dead = S.agents.filter(x => x.dead && !x.dead.longAgo && x.dead.t > a.tick && x.dead.t <= b.tick);
  const causes = {}; for (const x of dead) { const c = x.dead.exiled ? 'left' : String(x.dead.cause).replace(/\b(his|her)\b/, 'their'); causes[c] = (causes[c] || 0) + 1; }
  const born = S.agents.filter(x => x.born != null && x.born > a.tick && x.born <= b.tick).length;
  const ann = S.annals.filter(e => e.t > a.tick && e.t <= b.tick);
  const cats = {}; for (const e of ann) cats[e.c] = (cats[e.c] || 0) + 1;
  const marks = ann.filter(e => ['era', 'tech'].includes(e.c) || (e.c === 'season' && e.k === 'bad' && e.condition) || e.abandoned || /plague|pestilence|famine|war\b/i.test(e.h))
    .filter(e => !(e.c === 'tech' && !/goes up|are laid out|not to be|built|opens|is finished|comes to nothing|cannot yet/i.test(e.h)))
    .map(e => `${calYear(e.t)}: ${plain(e.h)}`);
  return { d, came, went, jobs, dead: dead.length, causes, born, entries: ann.length, cats, marks };
}

// --- play it out ---
run(seed, { years: 0 });
// the annals keep only their latest entries, so each period's are read as the period closes
const changes = [], take = () => { const s = snapshot(); if (snaps.length) changes.push(change(snaps[snaps.length - 1], s)); snaps.push(s); };
const snaps = [snapshot()], start = calYear();
let next = Math.ceil((start + 1) / every) * every, passes = [];
while (calYear() < to) {
  const age = S.age;
  tick();
  if (S.age !== age) { passes.push({ from: age, to: S.age, at: calYear(), before: snaps[snaps.length - 1].year }); take(); next = Math.ceil((calYear() + 1) / every) * every; }
  if (calYear() >= next) { take(); next += every; }
}
take();
AGES.medieval.next = keepNext;

// --- write it up ---
const L = [];
L.push(`# Development of Ashwood Fold, seed ${seed}${hold ? ', the manor village held in its age' : ''}`, '');
L.push(`From ${snaps[0].year} to ${snaps[snaps.length - 1].year}, a snapshot every ${every} years${passes.length ? ` and at each interlude (${passes.map(p => `${p.from} to ${p.to}, ${p.at}`).join('; ')})` : ''}. Land ownership is not modelled, so it is not reported.`, '');
L.push('## At a glance', '');
L.push('| Year | Age, era | People | Homes | Families | Buildings | New | Gone | Rebuilt | Decaying | Families in / out | Annals entries | Footprint (cells) |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
const rows = [];
for (let i = 0; i < snaps.length; i++) {
  const s = snaps[i], c = i ? changes[i - 1] : null;
  const b = Object.values(s.places).filter(p => !p.field && !p.ruin).length;
  L.push(`| ${s.year} | ${s.age}, ${s.era} | ${s.pop} | ${s.homes} | ${s.families.size} | ${b} | ${c ? c.d.built.length : '–'} | ${c ? c.d.gone.length : '–'} | ${c ? c.d.rebuilt.length : '–'} | ${c ? c.d.decaying.length : '–'} | ${c ? `${c.came.length} / ${c.went.length}` : '–'} | ${c ? c.entries : '–'} | ${s.footprint ? `${Math.round(s.footprint.w)} × ${Math.round(s.footprint.h)}` : '–'} |`);
  if (c) rows.push({ s, prev: snaps[i - 1], c });
}
L.push('');
for (const { s, prev, c } of rows) {
  L.push(`## ${prev.year} to ${s.year}${prev.age !== s.age ? ' (across the interlude)' : ''}`, '');
  const fp = prev.footprint && s.footprint ? Math.hypot(s.footprint.cx - prev.footprint.cx, s.footprint.cy - prev.footprint.cy) : 0;
  L.push(`- **People:** ${prev.pop} → ${s.pop}. Born ${c.born}, died ${c.dead}${c.dead ? ` (${Object.entries(c.causes).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}.`);
  L.push(`- **Families:** ${c.came.length ? `new: ${c.came.join(', ')}` : 'no new families'}; ${c.went.length ? `gone: ${c.went.join(', ')}` : 'none gone'}.`);
  L.push(`- **Work:** ${c.jobs.length ? c.jobs.map(([j, x, y]) => `${j} ${x}→${y}`).join(', ') : 'unchanged'}.`);
  L.push(`- **Built:** ${c.d.built.length ? c.d.built.join(', ') : 'nothing'}.`);
  if (c.d.gone.length) L.push(`- **Gone:** ${c.d.gone.join(', ')}.`);
  if (c.d.rebuilt.length) L.push(`- **Rebuilt:** ${c.d.rebuilt.join(', ')}.`);
  if (c.d.decaying.length) L.push(`- **Falling down:** ${c.d.decaying.join(', ')}.`);
  L.push(`- **Wearing:** ${c.d.worn.length} buildings visibly older.`);
  L.push(`- **Footprint:** ${prev.footprint ? `${Math.round(prev.footprint.w)} × ${Math.round(prev.footprint.h)}` : '–'} → ${s.footprint ? `${Math.round(s.footprint.w)} × ${Math.round(s.footprint.h)}` : '–'} cells; the centre moved ${fp.toFixed(1)} cells.`);
  L.push(`- **The annals:** ${c.entries} entries (${Object.entries(c.cats).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(', ')}).`);
  if (c.marks.length) { L.push('- **What happened that lasted:**'); for (const m of c.marks.slice(0, 14)) L.push(`  - ${m}`); if (c.marks.length > 14) L.push(`  - …and ${c.marks.length - 14} more`); }
  L.push('');
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, L.join('\n'));
console.log(`${out}: ${snaps[0].year} to ${snaps[snaps.length - 1].year}, ${snaps.length} snapshots`);
