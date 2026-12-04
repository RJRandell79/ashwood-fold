// Checks the idea records for mistakes that would otherwise only show up mid-game.
import { EFFECT_BASE, IDEA, IDEAS } from '../data/ideas.js';
import { CHARGE_NAMES } from '../data/heraldry.js';
import { JOBS } from '../data/world.js';
import { BUILDINGS, CROSSINGS, LEGACIES, LINES } from '../data/buildings.js';
import { SIGNALS, SIGNAL_EVENTS } from './signals.js';
import { CROSSROADS } from '../data/crossroads.js';
import { RELIEFS } from './crossroads.js';

const ANSWERS = ['food', 'connectivity', 'economy', 'social'];

export function validateIdeas(ideas = IDEAS) {
  const errors = [], ids = new Set();
  const known = new Set(ideas.map(d => d.id));
  for (const d of ideas) {
    const where = `idea ${d.id}`;
    if (ids.has(d.id)) errors.push(`${where}: duplicate id`);
    ids.add(d.id);
    for (const k of ['name', 'what', 'hint']) if (typeof d[k] !== 'string' || !d[k]) errors.push(`${where}: missing ${k}`);
    if (!(d.backers > 0) || !(d.cost > 0)) errors.push(`${where}: needs backers and cost`);
    for (const r of (d.requires || []).flat()) if (!known.has(r)) errors.push(`${where}: requires unknown idea ${r}`);
    if (!ANSWERS.includes(d.answers)) errors.push(`${where}: answers must be one of ${ANSWERS.join(', ')}`);
    if (d.possibleWhen && !(d.possibleWhen in SIGNALS)) errors.push(`${where}: possible only when unknown signal ${d.possibleWhen}`);
    for (const j of d.inventorJobs || []) if (!(j in JOBS)) errors.push(`${where}: unknown inventor trade ${j}`);
    if (!d.inventorJobs || !d.inventorJobs.length) errors.push(`${where}: nobody can think of it`);
    for (const s of Object.keys((d.pressure && d.pressure.when) || {})) if (!(s in SIGNALS)) errors.push(`${where}: unknown signal ${s}`);
    for (const ev of Object.keys((d.pressure && d.pressure.on) || {})) if (!SIGNAL_EVENTS.includes(ev)) errors.push(`${where}: unknown event ${ev}`);
    for (const [name, e] of Object.entries(d.effects || {})) {
      if (!(name in EFFECT_BASE)) errors.push(`${where}: unknown effect ${name}`);
      if (!('set' in e) && !('mul' in e)) errors.push(`${where}: effect ${name} needs set or mul`);
      if (e.while && !known.has(e.while)) errors.push(`${where}: effect ${name} depends on unknown idea ${e.while}`);
      if (e.manned && !BUILDINGS[e.manned]) errors.push(`${where}: effect ${name} depends on unknown building ${e.manned}`);
    }
    for (const j of Object.keys(d.threatens || {})) if (!(j in JOBS)) errors.push(`${where}: threatens unknown trade ${j}`);
    if (d.sabotage && !BUILDINGS[d.sabotage.place]) errors.push(`${where}: sabotage at unknown place ${d.sabotage.place}`);
    if (d.hires && !BUILDINGS[d.hires.place]) errors.push(`${where}: hires at unknown place ${d.hires.place}`);
    for (const b of d.places || []) if (!BUILDINGS[b]) errors.push(`${where}: raises unknown building ${b}`);
    if (d.line && !LINES[d.line]) errors.push(`${where}: unknown line ${d.line}`);
    if (d.crossing && !CROSSINGS[d.crossing]) errors.push(`${where}: unknown crossing ${d.crossing}`);
    if (d.emblem && !CHARGE_NAMES[d.emblem]) errors.push(`${where}: emblem ${d.emblem} has no name`);
  }
  // Places that appear with an idea must name a real one.
  // Every idea must be reachable: requirements form no cycle and lead back to ideas needing nothing.
  const state = {};
  const visit = (id, path) => {
    if (state[id] === 'done') return;
    if (state[id] === 'busy') { errors.push(`requirement cycle: ${[...path, id].join(' -> ')}`); return; }
    state[id] = 'busy';
    const d = ideas.find(x => x.id === id);
    for (const r of ((d && d.requires) || []).flat()) visit(r, [...path, id]);
    state[id] = 'done';
  };
  for (const d of ideas) visit(d.id, []);
  // Every era from 1 up must be opened by at least one idea (several ideas may open the same era).
  const eras = [...new Set(ideas.filter(d => d.opensEra).map(d => d.opensEra))].sort((a, b) => a - b);
  eras.forEach((e, i) => { if (e !== i + 1) errors.push(`eras are not opened 1, 2, 3...: found ${eras.join(', ')}`); });
  return [...new Set(errors)];
}

/** Checks the building records: every one needs a footprint and a known legacy. */
export function validateBuildings(buildings = BUILDINGS) {
  const errors = [];
  for (const [id, b] of Object.entries(buildings)) {
    if (!LEGACIES.includes(b.legacy)) errors.push(`building ${id}: legacy must be one of ${LEGACIES.join(', ')}`);
    if (!(b.w > 0 && b.h > 0)) errors.push(`building ${id}: needs a footprint`);
    // every building that is not a home or a ruin declares what it is for (decided 3 Dec)
    const pur = b.purpose;
    if (!b.home && id !== 'ruin' && !pur) errors.push(`building ${id}: needs a purpose`);
    if (pur) {
      if (!pur.what) errors.push(`building ${id}: purpose needs a what`);
      if (!pur.staff && !pur.visits && !pur.gathers) errors.push(`building ${id}: purpose needs staff, visits or gathers`);
      for (const j of (pur.staff && pur.staff.jobs) || []) if (!(j in JOBS)) errors.push(`building ${id}: staffed by unknown trade ${j}`);
      if (pur.staff && typeof pur.staff.want === 'string' && !(pur.staff.want in EFFECT_BASE)) errors.push(`building ${id}: wants hands by unknown effect ${pur.staff.want}`);
      if (pur.recruit && (!(pur.recruit.job in JOBS) || !pur.staff || !pur.staff.jobs.includes(pur.recruit.job))) errors.push(`building ${id}: recruits a trade that does not work it`);
      for (const j of (pur.recruit && pur.recruit.from) || []) if (!(j in JOBS)) errors.push(`building ${id}: recruits from unknown trade ${j}`);
      if (pur.recruit && pur.recruit.whileWage && !(pur.recruit.whileWage.effect in EFFECT_BASE)) errors.push(`building ${id}: recruits while unknown effect ${pur.recruit.whileWage.effect}`);
    }
  }
  return errors;
}

/** Checks the crossroads records: signals, ideas and reliefs they name must exist. */
/** Checks historical condition records (src/data/conditions.js). */
export function validateConditions(records) {
  const errors = [], ids = new Set(records.map(c => c.id));
  for (const c of records) {
    const where = `condition ${c.id}`;
    if (!Array.isArray(c.years) || c.years.length !== 2 || c.years[0] > c.years[1]) errors.push(`${where}: years must be [first, last]`);
    if (!(c.chance >= 0 && c.chance <= 1)) errors.push(`${where}: chance must be between 0 and 1`);
    if (c.after && !ids.has(c.after)) errors.push(`${where}: comes after unknown condition ${c.after}`);
    if (!c.begin) errors.push(`${where}: needs a begin line`);
    for (const name of Object.keys(c.effects || {})) if (!(name in EFFECT_BASE)) errors.push(`${where}: unknown effect ${name}`);
    for (const [k, v] of Object.entries(c.stores || {})) if (!['grain', 'flour', 'bread'].includes(k) || !(v >= 0 && v <= 1)) errors.push(`${where}: stores must be shares of grain, flour or bread`);
    if (c.stops && !(IDEA[c.stops.idea] && c.stops.idle && c.stops.closed && c.stops.reopened)) errors.push(`${where}: stops needs a known idea and idle, closed and reopened lines`);
    if (c.mortality && !(c.mortality.cause && c.mortality.end)) errors.push(`${where}: a visitation needs a cause and an end line`);
  }
  return errors;
}

export function validateCrossroads(records = CROSSROADS) {
  const errors = [];
  for (const c of records) {
    const where = `crossroads ${c.id}`;
    if (!(c.when in SIGNALS)) errors.push(`${where}: unknown signal ${c.when}`);
    if (!ANSWERS.includes(c.answers)) errors.push(`${where}: answers must be one of ${ANSWERS.join(', ')}`);
    if (!c.options || !c.options.length) errors.push(`${where}: needs at least one option`);
    for (const o of c.options || []) {
      if (!!o.favour === !!o.relief) errors.push(`${where}: option "${o.label}" needs exactly one of favour or relief`);
      if (o.favour && !IDEA[o.favour]) errors.push(`${where}: favours unknown idea ${o.favour}`);
      if (o.relief && !RELIEFS.includes(o.relief)) errors.push(`${where}: unknown relief ${o.relief}`);
      if (!o.label || !o.intent) errors.push(`${where}: every option needs a label and an intent`);
    }
  }
  return errors;
}
