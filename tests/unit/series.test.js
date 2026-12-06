import { describe, it, expect } from 'vitest';
import { computeSeries, serieSplit } from '../../src/lib/series.js';

const gift = (ts, by, amount, n = 1, method = 'especes') => ({ id: 'v' + ts, ts, by, result: 'donne', amount, calendars: n, method });
const serie = (id, crew, openedAt, extra = {}) => ({ id, serie: true, crew, openedAt, closedAt: null, size: 100, ...extra });

describe('centaines', () => {
  it('compte les calendriers du binôme, d\'une tournée à l\'autre, et se termine à 100', () => {
    const visits = [];
    for (let i = 0; i < 60; i++) visits.push(gift(1000 + i, ['m', 's'], 1000));
    for (let i = 0; i < 45; i++) visits.push(gift(900000 + i, ['m', 's'], 1200)); // la semaine suivante
    const d = { meId: 'm', visits, sessions: [serie('c1', ['m', 's'], 500)] };
    const [r] = computeSeries(d);
    expect(r.calendars).toBe(100);
    expect(r.full).toBe(true);
    expect(r.amount).toBe(60 * 1000 + 40 * 1200);
    expect(r.perCalendar).toBe(Math.round(r.amount / 100));
  });
  it('deux binômes en parallèle ont chacun leur centaine', () => {
    const d = {
      meId: 'm',
      visits: [gift(10, ['m', 's'], 1000), gift(11, ['a', 'b'], 2000, 2), gift(12, ['m', 's'], 500), gift(13, ['x'], 900)],
      sessions: [serie('c1', ['m', 's'], 1), serie('c2', ['a', 'b'], 1)],
    };
    const [r1, r2] = computeSeries(d);
    expect(r1.calendars).toBe(2);
    expect(r1.amount).toBe(1500);
    expect(r2.calendars).toBe(2);
    expect(r2.amount).toBe(2000);
  });
  it('ignore les dons avant le début et après l\'arrêt, et les tournées', () => {
    const d = {
      meId: 'm',
      visits: [gift(5, ['m'], 1000), gift(20, ['m'], 1000), gift(40, ['m'], 1000)],
      sessions: [{ id: 't1', startedAt: 0, endedAt: 100, crew: ['m'] }, serie('c1', ['m'], 10, { closedAt: 30 })],
    };
    const rows = computeSeries(d);
    expect(rows).toHaveLength(1);
    expect(rows[0].calendars).toBe(1);
    expect(rows[0].done).toBe(true);
    expect(rows[0].full).toBe(false);
  });
  it('20 % gardés, 80 % reversés, chèques et carte déjà reversés', () => {
    const r = { amount: 100000, especes: 70000, cheque: 20000, carte: 10000 };
    const sp = serieSplit(r, 20);
    expect(sp.keep).toBe(20000);
    expect(sp.give).toBe(80000);
    expect(sp.giveCash).toBe(50000);
  });
});
