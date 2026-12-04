// What each building is for, who works it today, and the record of its use (decided 3 Dec: every building
// declares a purpose and shows that it fulfils it). The purposes are data, in src/data/buildings.js.
//
// Each morning everyone in work is given a post: the place of their trade they go to today. A trade can work
// in several places (the miller and labourer at the watermill and the windmill, farm hands in the fields,
// the intake and, in autumn and winter, the barn), and a place short of hands takes one from a place of the
// same trades that has more than it wants. A place nobody can work stands idle and says so; one that
// recruits takes on someone from a nearby trade, or a newcomer comes for it.
//
// S.use[place] = { cur, last, manned, since, told }: `cur` is this year's record and `last` the year before:
//   y       the game year            days   days it stood       souls   people in the village, summed over those days
//   exp     working slots (ticks) when it was manned and expected to be worked
//   got     of those, slots when at least one of its hands was on duty: at work there, or on the way to it
//   wd, wdOn working days it was manned and open, and of those the days someone came to work it
//   off     { reason: ticks } slots it could not be worked: idle, shut, broken, unmanned, storm (open air), fair
//           (a holiday, like Sunday, except at the inn)
//   hands   { agent id: ticks worked }      v   { act: visits }      g   { gathering: count }
//   noWho   days with none of the people its visits are for (no pupils for a school)
import { BUILDINGS } from '../data/buildings.js';
import { IDEA } from '../data/ideas.js';
import { JOBS, MAXPOP, SEASON_DAYS, TPD, YEAR_DAYS } from '../data/world.js';
import { effect } from './effects.js';
import { log } from './log.js';
import { arrive } from './people.js';
import { dayInSeason, dayStart, fairOn, hourOf, isAdult, isSunday, LIVE, N, P, PN, rnd, S, seasonOf, yearOf } from './state.js';

export const purposeOf = p => (p && BUILDINGS[p.def] && BUILDINGS[p.def].purpose) || null;

/** Why a place cannot be worked at all just now (its works is idle, shut or wrecked), or null. */
const IDEA_OF_PLACE = {};
export function offReason(p) {
  const d = IDEA_OF_PLACE[p.def] !== undefined ? IDEA_OF_PLACE[p.def] : (IDEA_OF_PLACE[p.def] = Object.values(IDEA).find(x => x.places && x.places.includes(p.def)) || null);
  const t = d && S.tech[d.id];
  if (!t || t.state !== 'built') return null;
  if (t.closed) return 'shut';
  if (t.idleUntil > S.tick) return 'idle';
  if (t.brokenUntil > S.tick) return 'broken';
  return null;
}
export function inSeason(p, season = seasonOf()) {
  const st = purposeOf(p) && purposeOf(p).staff;
  return !!st && (!st.seasons || st.seasons.includes(season));
}
export function wantOf(p, season = seasonOf()) {
  const st = purposeOf(p) && purposeOf(p).staff; if (!st) return 0;
  const w = st.want ?? 1;
  if (typeof w === 'string') return Math.max(1, effect(w));
  if (typeof w === 'object') return w[season] ?? 0;
  return w;
}
function rec(id) {
  const u = S.use[id] || (S.use[id] = { manned: false });
  if (!u.cur || u.cur.y !== yearOf()) { if (u.cur) u.last = u.cur; u.cur = { y: yearOf(), days: 0, souls: 0, exp: 0, got: 0, wd: 0, wdOn: 0, off: {}, hands: {}, v: {}, g: {}, noWho: 0 }; }
  return u;
}
/** A year's record is kept, and the one before; places that are gone are forgotten. */
function rollYear() {
  for (const id of Object.keys(S.use)) { if (!purposeOf(P[id])) { delete S.use[id]; continue; } rec(id); }
}
const canWork = (a, p) => purposeOf(p).staff.jobs.includes(a.job);
const tooOld = a => a.age >= 62;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const OLD = 66;   // everyone at a place this old: it takes on help

/** Each midnight: posts for the day, recruiting, idle notices and the guild's feasts. */
export function staffDay() {
  if (!S.use) S.use = {};
  // yesterday: was it a working day for each place, and did anyone come to work it?
  for (const u of Object.values(S.use)) if (u.cur && u.dExp) { u.cur.wd++; if (u.dGot) u.cur.wdOn++; u.dExp = u.dGot = 0; }
  const season = seasonOf();
  if (season === 0 && dayInSeason() === 1) rollYear();
  for (const id of Object.keys(S.use)) if (!purposeOf(P[id])) delete S.use[id];   // gone, or fallen to ruin
  const today = dayStart();   // midnight runs at the start of a day
  for (const p of Object.values(P)) if (purposeOf(p)) { const c = rec(p.id).cur; c.days++; c.souls += LIVE.length; }
  const staffed = Object.values(P).filter(p => purposeOf(p) && purposeOf(p).staff);
  const open = staffed.filter(p => !offReason(p) && inSeason(p, season) && wantOf(p, season) > 0);
  const workers = LIVE.filter(a => isAdult(a) && a.job && a.job !== 'child');
  const count = new Map(open.map(p => [p.id, 0]));
  for (const a of workers) {
    const mine = open.filter(p => canWork(a, p));
    if (!mine.length) { a.post = null; continue; }
    const at = mine.find(p => p.id === a.work) || mine.find(p => p.def === JOBS[a.job]) || mine[0];   // the trade's own place first
    a.post = at.id; count.set(at.id, count.get(at.id) + 1);
  }
  // a place short of hands takes one from a place of the same trades that has more than it wants
  for (const q of open) {
    for (let guard = 0; guard < 99 && count.get(q.id) < wantOf(q, season); guard++) {
      const spare = workers.filter(a => a.post && a.post !== q.id && canWork(a, q) && count.get(a.post) > wantOf(P[a.post], season))
        .sort((x, y) => (JOBS[x.job] === x.post) - (JOBS[y.job] === y.post) || y.id - x.id)[0];
      if (!spare) break;
      count.set(spare.post, count.get(spare.post) - 1); spare.post = q.id; count.set(q.id, count.get(q.id) + 1);
    }
  }
  for (const p of staffed) {
    const u = rec(p.id), on = count.has(p.id), n = on ? count.get(p.id) : 0;
    u.manned = n > 0;
    u.why = offReason(p);   // works idle, shut or wrecked: decided at midnight, so kept for the day's ticks
    if (n > 0) takeHelp(p, workers.filter(a => a.post === p.id));
    const pur = purposeOf(p), office = pur.staff.jobs.includes('reeve');   // the reeve's hall waits for the vote
    if (!on || n > 0) {
      // worked again after a real spell of idleness (a season or more), not a day's gap
      if (u.told && n > 0 && S.tick - u.since >= TPD * SEASON_DAYS) { const who = workers.filter(a => a.post === p.id); log(`${cap(PN(p.id))} is worked again: ${who.map(N).slice(0, 2).join(' and ')}${who.length > 2 ? ' and others' : ''} ${who.length > 1 ? 'are' : 'is'} at work there.`, 'event', null, { place: p.id }); }
      u.since = 0; u.told = false; continue;
    }
    if (!u.since) u.since = S.tick;
    if (!u.told && !office && S.tick - u.since >= TPD) {
      u.told = true;
      // the first time a place stands idle is a story for the annals; after that, the running chronicle
      log(typeof pur.staff.want === 'string' ? `${cap(PN(p.id))} stands idle: there are no hands to be had.` : pur.recruit ? `${cap(PN(p.id))} stands idle: there is nobody to work it.` : `${cap(PN(p.id))} stands idle: nobody in the village follows the trade.`, 'event', u.idleBefore ? null : 'work', { place: p.id });
      u.idleBefore = true;
    }
    if (pur.recruit && S.tick - u.since >= TPD && !(S.cool['recruit-' + p.id] > S.tick)) recruit(p, u);
  }
  // the guild keeps a feast in its hall in the middle of each season
  if (dayInSeason() === 3) for (const p of Object.values(P)) {
    const pur = purposeOf(p);
    if (pur && pur.gathers && pur.gathers.includes('feast') && !S.gathers.some(g => g.type === 'feast'))
      S.gathers.push({ id: S.gid++, type: 'feast', place: p.id, start: today + 102, end: today + 126 });
  }
}

/** When everyone working a place is old, a younger relative comes to help and learns the trade, or failing
 *  that someone in a loose trade (the old smith takes on an apprentice; the miller's son joins him at the mill). */
function takeHelp(p, hands) {
  if (!hands.length || !hands.every(a => a.age >= OLD) || S.cool['help-' + p.id] > S.tick) return;
  if (hands.some(a => a.job === 'reeve') || rnd() > 0.3) return;
  S.cool['help-' + p.id] = S.tick + TPD * YEAR_DAYS;
  const old = hands.sort((x, y) => y.age - x.age)[0], job = old.job;
  if (job === 'reeve') return;   // an office, not a trade: the vote decides who holds it
  const thin = LIVE.filter(b => b.work === 'fields').length < 4;
  const free = a => isAdult(a) && a.age < 40 && a.job !== job && !['reeve', 'innkeeper', 'baker', 'miller', 'smith', 'herbalist'].includes(a.job) && !(thin && a.work === 'fields') && S.tick - (a.switched || -1e9) > TPD * YEAR_DAYS;
  const kin = a => a.parents.includes(old.id) || old.parents.some(i => a.parents.includes(i)) || a.parents.some(i => S.agents[i] && S.agents[i].parents.includes(old.id)) || a.home === old.home;
  const young = LIVE.filter(free).sort((x, y) => kin(y) - kin(x) || ['labourer', 'pedlar', 'carter', 'farmhand'].includes(y.job) - ['labourer', 'pedlar', 'carter', 'farmhand'].includes(x.job) || y.tr.diligence - x.tr.diligence)[0];
  if (!young || (!kin(young) && !['labourer', 'pedlar', 'carter', 'farmhand'].includes(young.job))) return;
  const was = young.job; young.prevJob = was; young.job = job; young.work = old.work; young.switched = S.tick; young.post = p.id;
  log(kin(young) ? `${N(old)} is ${Math.floor(old.age)} and slow at ${PN(p.id)} now. ${N(young)} gives up ${was} work to learn the trade beside ${old.sex === 'f' ? 'her' : 'him'}.`
    : `${N(old)} can no longer keep up at ${PN(p.id)}, and takes on ${N(young)}, who leaves ${was} work to learn the trade.`, 'event', 'work', { ids: [young.id, old.id], place: p.id });
}

/** Someone from a nearby trade takes on a place nobody works, or a newcomer comes for it. */
function recruit(p, u) {
  const r = purposeOf(p).recruit;
  if (r.whileWage && effect(r.whileWage.effect) < r.whileWage.min) return;   // nobody takes up a trade that no longer pays
  if (r.whileWage && effect(r.whileWage.effect) < r.whileWage.min) return;   // nobody takes up a trade that no longer pays
  const thin = LIVE.filter(b => b.work === 'fields').length < 4;
  const cand = LIVE.filter(a => isAdult(a) && !tooOld(a) && r.from.includes(a.job) && !(thin && a.work === 'fields') && S.tick - (a.switched || -1e9) > TPD * YEAR_DAYS)
    .sort((x, y) => x.coins - y.coins || x.id - y.id)[0];
  if (cand) {
    if (rnd() > 0.4) return;
    const was = cand.job; cand.prevJob = was; cand.job = r.job; cand.work = JOBS[r.job] || p.id; cand.switched = S.tick; cand.post = p.id;
    S.cool['recruit-' + p.id] = S.tick + TPD * SEASON_DAYS;
    log(`${N(cand)} gives up ${was} work to take on ${PN(p.id)}.`, 'event', 'work', { ids: [cand.id], place: p.id });
    return;
  }
  if (S.tick - u.since >= TPD * 5 && LIVE.length < MAXPOP && rnd() < 0.25) {
    const n = arrive(r.job, `to work ${PN(p.id)}`);
    if (n) { n.post = p.id; S.cool['recruit-' + p.id] = S.tick + TPD * SEASON_DAYS; }
  }
}

/** Each tick: which places are being worked, against what each expects. */
export function useTick() {
  if (!S.use) return;
  const h = hourOf(), sun = isSunday(), season = seasonOf();
  const at = new Map();
  // on duty: at work or on the way to it (the walk to the far fields is part of the day), or awake at their own
  // post (the innkeeper taking a meal at the inn still keeps it); hands' hours count only once they are there
  for (const a of LIVE) {
    const there = a.arrived && a.at && (a.act.type === 'work' || (a.at === a.post && a.act.type !== 'sleep'));
    const place = there ? a.at : (a.act.type === 'work' && !a.arrived ? a.act.place : null);
    if (!place) continue;
    at.set(place, (at.get(place) || 0) + 1);
    const u = there && S.use[place]; if (u && u.cur) u.cur.hands[a.id] = (u.cur.hands[a.id] || 0) + 1;
  }
  const holiday = fairOn();
  for (const id in S.use) {
    const p = P[id], pur = purposeOf(p); if (!pur || !pur.staff) continue;
    const st = pur.staff, [h0, h1] = st.hours || [7, 18];
    if (h < h0 || h >= h1 || (sun && !st.sundays) || (st.seasons && !st.seasons.includes(season))) continue;
    const u = S.use[id]; if (!u.cur) continue;
    const why = (u.why !== undefined ? u.why : offReason(p)) || (u.manned ? null : 'unmanned') || (S.storm > 0 && !p.indoor ? 'storm' : null) || (holiday && !st.jobs.includes('innkeeper') ? 'fair' : null);
    if (why) { u.cur.off[why] = (u.cur.off[why] || 0) + 1; continue; }
    u.cur.exp++; u.dExp = 1; if (at.get(p.id)) { u.cur.got++; u.dGot = 1; }
  }
}

/** Someone arrives somewhere: a visit counts as use where its purpose names that kind of visit. */
export function useVisit(a) {
  const u = S.use && S.use[a.at]; if (!u || !u.cur) return;
  const pur = purposeOf(P[a.at]); if (!pur || !pur.visits || !pur.visits.acts.includes(a.act.type)) return;
  u.cur.v[a.act.type] = (u.cur.v[a.act.type] || 0) + 1;
}
export function useGather(g) {
  const u = S.use && S.use[g.place]; if (!u || !u.cur) return;
  u.cur.g[g.type] = (u.cur.g[g.type] || 0) + 1;
}
/** Days a school stood with no child of an age for lessons. */
export function useWhoDay() {
  if (!S.use) return;
  const pupils = LIVE.some(a => a.age >= 6 && a.age < 14);
  for (const p of Object.values(P)) { const pur = purposeOf(p); if (pur && pur.visits && pur.visits.who === 'pupils' && !pupils && S.use[p.id] && S.use[p.id].cur) S.use[p.id].cur.noWho++; }
}

/** Is a building of this kind standing and worked today? (A works that is not worked does not do its work.) */
export function manned(def) {
  if (!S.use) return true;
  return Object.values(P).some(p => p.def === def && S.use[p.id] && S.use[p.id].manned);
}
