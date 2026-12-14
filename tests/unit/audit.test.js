// Audit des statistiques (2026-12-14) : les mêmes chiffres partout, et le binôme compté ensemble.
import { describe, it, expect } from 'vitest';
import { doorState, sectorStats, indexVisits, unitsOf } from '../../src/lib/model.js';
import { residentStates } from '../../src/lib/residents.js';
import { repairData } from '../../src/lib/integrity.js';
import { teamResolver, apportion } from '../../src/lib/teams.js';
import { breakdown, peopleOf, teamsOf } from '../../src/lib/compta.js';
import { computeSeries } from '../../src/lib/series.js';

const v = (id, ts, result, extra = {}) => ({ id, ts, doorId: 'b', sectorId: 's1', result, by: ['m'], ...extra });
const base = (extra = {}) => ({
  members: [{ id: 'm', name: 'Marceau' }, { id: 's', name: 'Steve' }],
  sectors: [{ id: 's1', name: 'Centre' }], doors: [], visits: [], handovers: [], stock: [], sessions: [], meId: 'm', ...extra,
});

describe('immeubles : un absent revu ne compte qu\'une fois', () => {
  it('absent noté au n° de logement, puis donné sur le nom de la boîte', () => {
    const door = { id: 'b', flats: 4, residents: [{ id: 'r1', name: 'Dupont', unit: '12' }], residentsSet: true };
    const list = [v('1', 1, 'absent', { unit: '12' }), v('2', 2, 'donne', { rid: 'r1', unit: '12', amount: 1000 })];
    expect(unitsOf(list, door)).toHaveLength(1);
    expect(doorState(door, list).absents).toBe(0);
    const st = residentStates(door, list);
    expect(st).toHaveLength(1);
    expect(st[0].state).toBe('donne');
  });
  it('un passage dont l\'habitant a disparu de la liste reste visible dans l\'immeuble', () => {
    const door = { id: 'b', flats: 3, residents: [{ id: 'r1', name: 'Dupont' }], residentsSet: true };
    const list = [v('1', 1, 'absent', { rid: 'rX', unit: 'Martin', name: 'Martin' })];
    const st = residentStates(door, list);
    expect(st.map((x) => x.state)).toEqual(['todo', 'absent']);
    expect(st[1].ghost).toBe(true);
    expect(doorState(door, list).absents).toBe(1);
  });
  it('la réparation remet l\'habitant perdu dans la liste des boîtes', () => {
    const d = base({ doors: [{ id: 'b', sectorId: 's1', flats: 2, residents: [{ id: 'r1', name: 'Dupont' }] }], visits: [v('1', 1, 'absent', { rid: 'rX', unit: 'Martin', name: 'Martin' })] });
    const r = repairData(d);
    expect(r.fixes).toBe(1);
    expect(r.d.doors[0].residents.map((x) => x.id)).toEqual(['r1', 'rX']);
    expect(r.d.doors[0].residents[1].name).toBe('Martin');
    expect(repairData(r.d).fixes).toBe(0);
  });
});

describe('statistiques : les données du journal se retrouvent partout', () => {
  it('par secteur : le passage suit le secteur de sa porte', () => {
    const d = base({
      sectors: [{ id: 's1', name: 'A' }, { id: 's2', name: 'B' }],
      doors: [{ id: 'h', sectorId: 's2', flats: 1 }],
      visits: [{ id: '1', ts: 1, doorId: 'h', sectorId: 's1', result: 'donne', amount: 1000, by: ['m'] }],
    });
    const b = breakdown(d);
    expect(b.bySector.find((x) => x.id === 's2').calendars).toBe(1);
    expect(b.bySector.find((x) => x.id === 's1').calendars).toBe(0);
  });
  it('un passage sans nom apparaît dans « Non attribué », et la somme des personnes = le total', () => {
    const d = base({ visits: [
      { id: '1', ts: 1, result: 'donne', amount: 1000, by: ['m', 's'] },
      { id: '2', ts: 2, result: 'donne', amount: 1000, by: [] },
      { id: '3', ts: 3, result: 'donne', amount: 1000, by: ['gone'] },
    ] });
    const b = breakdown(d);
    expect(b.unassigned.given).toBe(2);
    const sum = b.byMember.reduce((s, m) => s + m.given, 0) + b.unassigned.given;
    expect(sum).toBe(b.all.calendars);
  });
  it('25 calendriers à deux : 13 + 12, pas 13 + 13', () => {
    const visits = Array.from({ length: 25 }, (_, i) => ({ id: 'v' + i, ts: i, result: 'donne', amount: 1000, by: ['m', 's'] }));
    const p = peopleOf(base(), visits);
    expect(p.map((x) => x.given).sort()).toEqual([12, 13]);
    expect(p.reduce((s, x) => s + x.share, 0)).toBe(25000);
    expect(apportion([0.5, 0.5, 0.5, 0.5])).toEqual([1, 1, 0, 0]);
  });
});

describe('à deux sur deux téléphones', () => {
  const tour = { id: 't', startedAt: 100, endedAt: 1000, crew: ['m', 's'], by: 'm' };
  const visits = [
    { id: 'a', ts: 200, result: 'donne', amount: 1000, by: ['m', 's'] }, // téléphone de Marceau
    { id: 'b', ts: 300, result: 'donne', amount: 1000, calendars: 2, by: ['s'] }, // téléphone de Steve, réglé « seul »
    { id: 'c', ts: 5e6, result: 'donne', amount: 1000, by: ['s'] }, // Steve seul, un autre jour
  ];
  it('un don noté seul pendant la tournée à deux compte pour le binôme', () => {
    const teamOf = teamResolver({ sessions: [tour] });
    expect(teamOf(visits[1])).toEqual(['m', 's']);
    expect(teamOf(visits[2])).toEqual(['s']);
    const teams = teamsOf(base({ sessions: [tour], visits }));
    const pair = teams.find((t) => t.key === 'm+s');
    expect(pair.calendars).toBe(3);
    expect(pair.amount).toBe(2000);
    expect(teams.find((t) => t.key === 's').calendars).toBe(1);
  });
  it('la centaine du binôme réunit les deux téléphones', () => {
    const d = base({ sessions: [tour, { id: 'c1', serie: true, crew: ['m', 's'], openedAt: 50, closedAt: null, size: 100 }, { id: 'c2', serie: true, crew: ['s'], openedAt: 4e6, closedAt: null, size: 100 }], visits });
    const [pair, solo] = computeSeries(d);
    expect(pair.calendars).toBe(3);
    expect(solo.calendars).toBe(1);
  });
  it('commencée sur les deux téléphones : une seule centaine compte, sans doublon vide', () => {
    const d = base({ sessions: [
      { id: 'c1', serie: true, crew: ['m', 's'], openedAt: 50, closedAt: null, size: 100 },
      { id: 'c2', serie: true, crew: ['s', 'm'], openedAt: 60, closedAt: null, size: 100 },
    ], visits });
    const rows = computeSeries(d);
    expect(rows).toHaveLength(1);
    expect(rows[0].s.id).toBe('c2');
    expect(rows[0].calendars).toBe(4);
  });
});

describe('repasses', () => {
  it('immeuble sans liste : un absent revu au même logement ne reste pas absent', () => {
    const door = { id: 'b', flats: 6 };
    const list = [v('1', 1, 'absent', { unit: '3B' }), v('2', 2, 'donne', { unit: '3b ', amount: 500 })];
    expect(doorState(door, list).absents).toBe(0);
    const st = sectorStats([door], indexVisits(list));
    expect(st.absents).toBe(0);
    expect(st.repasse).toBe(0);
  });
});
