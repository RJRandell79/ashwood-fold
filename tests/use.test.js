import { describe, expect, it } from 'vitest';
import { run } from '../harness/lib.mjs';
import { judge } from '../harness/use.mjs';
import { BUILDINGS } from '../src/data/buildings.js';
import { validateBuildings } from '../src/sim/validate.js';
import { S, LIVE } from '../src/sim/state.js';
import { manned, purposeOf } from '../src/sim/use.js';

const rec = o => ({ days: 20, souls: 400, exp: 1000, got: 800, wd: 60, wdOn: 58, off: {}, hands: { 1: 700 }, v: {}, g: {}, noWho: 0, ...o });

describe('every building has a purpose and shows it is used (decided 3 Dec)', () => {
  it('every building that is not a home or a ruin declares what it is for', () => {
    expect(validateBuildings()).toEqual([]);
    for (const [id, b] of Object.entries(BUILDINGS)) if (!b.home && id !== 'ruin') expect(b.purpose, id).toBeTruthy();
  });

  it('judges a year: used, accounted for by a recorded reason, or failed', () => {
    expect(judge('forge', rec()).status).toBe('used');
    expect(judge('forge', rec({ wdOn: 20 })).status).toBe('fail');
    expect(judge('forge', rec({ exp: 0, got: 0, wd: 0, wdOn: 0, off: { unmanned: 900 } }))).toMatchObject({ status: 'accounted', why: 'unmanned' });
    expect(judge('cottonmill', rec({ exp: 0, got: 0, wd: 0, wdOn: 0, off: { shut: 900 } })).why).toBe('shut');
    expect(judge('chapel', rec({ v: { chapel: 2 } })).status).toBe('fail');
    expect(judge('chapel', rec({ v: { chapel: 20 } })).status).toBe('used');
    expect(judge('school', rec({ v: {}, noWho: 15 })).status).toBe('accounted');
    expect(judge('guildhall', rec({ g: { feast: 4 } })).status).toBe('used');
    expect(judge('forge', rec({ days: 4 })).status).toBe('new');
    expect(judge('market', rec({ wd: 2, wdOn: 0, off: { unmanned: 800 } })).status).toBe('accounted');   // manned a day or two all year
  });

  it('a village records who works each place and who comes to it', () => {
    run(9, { years: 3 });
    for (const id of ['mill', 'fields', 'forge', 'bakery']) {
      const r = S.use[id] && S.use[id].last;
      expect(r, id).toBeTruthy();
      expect(r.wdOn / r.wd, id).toBeGreaterThan(0.75);
      for (const h of Object.keys(r.hands)) expect(['miller', 'labourer', 'farmer', 'farmhand', 'smith', 'baker'].includes(S.agents[h].job) || S.agents[h].prevJob, id).toBeTruthy();
    }
    expect(S.use.bakery.last.v.buy).toBeGreaterThan(20);
    expect(S.use.square.last.v.play + S.use.square.last.v.social).toBeGreaterThan(20);
    // everyone in work has a post at a place of their trade, where one stands
    for (const a of LIVE) if (a.post) expect(purposeOf(S.places[a.post]).staff.jobs).toContain(a.job);
  });

  it('a works only does its work while someone works it', () => {
    run(9, { years: 1 });
    expect(manned('mill')).toBe(true);
    expect(manned('windmill')).toBe(false);   // not built
  });
});
