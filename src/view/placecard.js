// A building's card: tap a building in the valley (or Show on a chronicle entry) to read its record.
// Who built it, why it stands where it does, what stood there before, what it was once called, and how
// it is wearing (src/sim/placement.js keeps the record).
import { BUILDINGS } from '../data/buildings.js';
import { familyPlural } from '../sim/heraldry.js';
import { wears } from '../sim/placement.js';
import { FIRST_AGE } from '../data/ages.js';
import { calYear, LIVE, numberWord, P, S } from '../sim/state.js';
import { inSeason, offReason, purposeOf } from '../sim/use.js';
import { SEASONS } from '../data/world.js';
import { placeTraceLines, traceCard } from './traces.js';

const $ = id => document.getElementById(id);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let shown = null;

/** The lines of a place's record, in the annals' plain voice. */
export function placeLines(p) {
  const r = p.record || {}, def = BUILDINGS[p.def] || {}, out = [];
  if (p.def === 'ruin') out.push(`What is left of ${esc(p.wasName || 'an older building')}${r.year ? `, built in ${r.year}` : ''}. No one has used it for a long while.`);
  else if (r.was) out.push(`Built in ${r.keptFrom} as ${esc(r.was)}, and kept on the same footings ever since.`);
  else if (r.year) out.push(`Built in ${r.year}${r.by ? (p.home ? ` for ${esc(r.by)}` : `, ${esc(r.by)}'s idea`) : def.founding ? (r.age && r.age !== FIRST_AGE ? ', when the new village was laid out over the old' : ', when the village was laid out') : ''}.`);
  if (r.why && p.def !== 'ruin') out.push(`It stands ${esc(r.why)}.`);
  if (r.over && !(r.why || '').includes(r.over)) out.push(`${esc(cap(r.over))} stood here before it${r.overYear ? `, from ${r.overYear}` : ''}.`);
  for (const c of p.carved || []) out.push(`Carved above the door: the arms of the ${esc(familyPlural(c.family))}.`);
  out.push(...useLines(p));
  out.push(...placeTraceLines(p));
  if (p.def !== 'ruin' && wears(p)) {
    const w = p.wear || 0;
    out.push(p.decay || w >= 1 ? 'It is falling down, and no one has the money to mend it.' : w >= 0.55 ? 'It is worn, and patched where the weather has got in.' : 'It is in good repair.');
    if (p.rebuilt) out.push(`Last rebuilt in ${calYear(p.rebuilt)}.`);
  }
  return out;
}

const VISIT = { buy: 'to buy bread', steal: null, meal: 'for a meal', social: 'for company', chapel: 'to church', gather: 'for a wedding or a burial',
  lessons: 'to lessons', play: 'to play', fair: 'for the fair', stroll: 'on a walk' };
const GATHER = { feast: ['feast', 'feasts'], court: ['sitting of the court', 'sittings of the court'], election: ['vote', 'votes'] };
const who = id => { const a = S.agents[id]; return a ? `<span class="who" data-id="${a.id}">${esc(a.first)}</span>` : null; };
const and = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0];
/** What a building is for, who works it and who comes to it: the record of its use (src/sim/use.js). */
export function useLines(p) {
  const pur = purposeOf(p), u = S.use && S.use[p.id];
  if (!pur || p.def === 'ruin') return [];
  const out = [`<span class="purpose">${esc(cap(pur.what))}.</span>`];
  if (!u) return out;
  const r = u.cur && u.cur.days >= 5 ? u.cur : u.last || u.cur, when = r === u.cur ? 'This year' : 'Last year';
  if (!r) return out;
  if (pur.staff) {
    const st = pur.staff;
    if (st.seasons && !inSeason(p)) out.push(`It is worked in ${and(st.seasons.map(s => SEASONS[s].toLowerCase()))}.`);
    else if (!u.manned && !offReason(p)) out.push(typeof st.want === 'string' ? 'It stands idle: there are no hands to be had.' : 'It stands idle: there is nobody to work it.');
    const hands = Object.entries(r.hands).sort((a, b) => b[1] - a[1]).map(([id]) => who(id)).filter(Boolean);
    if (hands.length) out.push(`${when} it was worked by ${and(hands.slice(0, 4))}${hands.length > 4 ? ` and ${numberWord(hands.length - 4)} more` : ''}.`);
  }
  const visits = Object.entries(r.v).filter(([k]) => VISIT[k]).sort((a, b) => b[1] - a[1]);
  if (visits.length) out.push(`${when}: ${and(visits.slice(0, 3).map(([k, n], i) => `${n} ${i ? '' : n === 1 ? 'visit ' : 'visits '}${VISIT[k]}`.replace('  ', ' ')))}.`);
  const gathers = Object.entries(r.g).filter(([k]) => GATHER[k]);
  if (gathers.length) out.push(`${when}: ${and(gathers.map(([k, n]) => `${n === 1 ? 'one' : n} ${GATHER[k][n === 1 ? 0 : 1]}`))} here.`);
  return out;
}

export function showPlace(id) {
  const p = P[id], box = $('placeCard');
  if (!p || !box) return;
  shown = id;
  box.innerHTML = `<button class="pcclose" type="button" aria-label="Close">×</button><h3>${esc(cap(p.name))}</h3>${placeLines(p).map(l => `<p>${l}</p>`).join('')}${insideLine(p)}`;
  box.hidden = false;
}
/** Who is in a building now, each name tappable. */
export function insideOf(id) { const p = P[id]; return p && p.indoor ? LIVE.filter(a => a.arrived && a.at === id) : []; }
function insideLine(p) {
  const folk = insideOf(p.id);
  if (!p.indoor) return '';
  if (!folk.length) return '<p class="inside">No one is in.</p>';
  const asleep = folk.every(a => a.act.type === 'sleep');
  const names = folk.slice(0, 10).map(a => `<span class="who" data-id="${a.id}">${esc(a.first)}</span>`);
  const list = folk.length > 10 ? `${names.join(', ')}, and ${folk.length - 10} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `<p class="inside">${asleep ? 'Asleep inside' : 'Inside now'}: ${list}.</p>`;
}
/** The card for a trace on the land: pegs where an idea was given up, or an old family's name. */
export function showTrace(tr) {
  const c = traceCard(tr), box = $('placeCard');
  if (!c || !box) return hidePlace();
  shown = null;
  box.innerHTML = `<button class="pcclose" type="button" aria-label="Close">×</button><h3>${esc(c.title)}</h3>${c.lines.map(l => `<p>${l}</p>`).join('')}`;
  box.hidden = false;
}
/** The building whose card is open, if any (its roof is lifted to show who is inside). */
export function shownPlace() { return shown; }
export function hidePlace() { const box = $('placeCard'); if (box) box.hidden = true; shown = null; }
/** Keeps an open card current as the village changes (rebuilt, worn, fallen to ruin). */
export function refreshPlace() { if (shown) { if (P[shown]) showPlace(shown); else hidePlace(); } }

document.addEventListener('click', e => { if (e.target.closest('.pcclose')) hidePlace(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && shown) hidePlace(); });
