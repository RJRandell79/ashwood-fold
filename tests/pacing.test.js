// Pacing (decided 30 Oct and 3 Dec): crossroads are rare enough to matter, and the industrial ages keep to the
// valley's real history, with word of each new thing reaching each valley at its own time.
import { describe, it, expect } from 'vitest';
import { run } from '../harness/lib.mjs';
import { tick } from '../src/sim/clock.js';
import { calYear, S } from '../src/sim/state.js';
import { IDEA } from '../src/data/ideas.js';
import { OPENS_PER_ERA } from '../src/data/crossroads.js';
import { TPD, YEAR_DAYS } from '../src/data/world.js';

describe('pacing', () => {
  it('an ignored game meets at most five crossroads an era, plus one crisis', () => {
    for (const seed of [2, 5]) {
      run(seed, { years: 0 });
      const per = {}, seen = new Set();
      for (let i = 0; i < 70 * YEAR_DAYS * TPD; i++) {
        tick();
        for (const o of (S.xr && S.xr.open) || []) {
          const k = `${o.id}:${o.opened}`;
          if (!seen.has(k)) { seen.add(k); const e = `${S.age}:${S.era || 0}`; per[e] = (per[e] || 0) + 1; }
        }
      }
      for (const n of Object.values(per)) expect(n).toBeLessThanOrEqual(OPENS_PER_ERA + 1);
      expect(seen.size).toBeGreaterThan(3);
    }
  });

  it('nobody thinks of a mill, canal, steam or railway before word of it reaches the valley', () => {
    const heard = [];
    for (const seed of [3, 9]) {
      run(seed, { years: 0, age: 'industrial' });
      for (let i = 0; i < 80 * YEAR_DAYS * TPD; i++) {
        tick();
        if (i % TPD) continue;
        for (const id of ['cottonmill', 'canal', 'steam', 'railway']) {
          const d = IDEA[id], t = S.tech[id];
          if (t.state !== 'none' && t.state !== 'abandoned') expect(calYear()).toBeGreaterThanOrEqual(d.notBefore);
          if (t.heard != null) { expect(t.heard).toBeGreaterThanOrEqual(d.notBefore); expect(t.heard).toBeLessThan(d.notBefore + (d.spread ?? 12)); }
        }
      }
      heard.push(S.tech.cottonmill.heard);
    }
    expect(heard.every(y => y != null)).toBe(true);
  });
});
