import { describe, it, expect } from 'vitest';
import { snapToStreet, mergeSectorDoors, doorKey } from '../../src/lib/place.js';

const sector = { streets: [{ name: 'Rue des Lilas', lines: [[[4.80, 45.80], [4.802, 45.80]]] }] };
const sq = [[4.799, 45.799], [4.803, 45.799], [4.803, 45.801], [4.799, 45.801]];

describe('placer une porte', () => {
  it('rattache le point à sa rue pour le parcours', () => {
    const r = snapToStreet(sector, 'rue des lilas', [4.801, 45.8002]);
    expect(r.p).toEqual([4.801, 45.8002]);
    expect(r.snap[1]).toBeCloseTo(45.80, 5);
    expect(r.along).toBeGreaterThan(60);
    expect(r.along).toBeLessThan(100);
  });
  it('sans rue connue, garde le point tel quel', () => {
    expect(snapToStreet(sector, 'Impasse X', [4.9, 45.9])).toEqual({ p: [4.9, 45.9], snap: [4.9, 45.9], line: 0, along: 0 });
  });
});

describe('modifier le tracé', () => {
  const old = [
    { id: 's1-a', sectorId: 's1', street: 'Rue des Lilas', num: '18', p: [4.8005, 45.8], along: 40 },
    { id: 's1-b', sectorId: 's1', street: 'Rue des Lilas', num: '19', p: [4.801, 45.8], moved: true },
    { id: 's1-c', sectorId: 's1', street: 'Rue Loin', num: '2', p: [4.9, 45.9] },
    { id: 's1-d', sectorId: 's1', street: 'Rue Loin', num: '4', p: [4.9, 45.9] },
  ];
  const found = [
    { id: 'x1', street: 'rue des lilas', num: '18', p: [4.8005, 45.8], along: 41 },
    { id: 'x2', street: 'Rue des Lilas', num: '19', p: [4.8, 45.8], along: 5 },
    { id: 'x3', street: 'Rue des Lilas', num: '20', p: [4.8015, 45.8] },
  ];
  const r = mergeSectorDoors({ sectorId: 's1', oldDoors: old, found, polygon: sq, visited: new Set(['s1-d']) });
  it('garde les portes connues avec leur identifiant', () => {
    expect(r.doors.find((d) => d.id === 's1-a').along).toBe(41);
    expect(r.doors.find((d) => d.id === 's1-b').p).toEqual([4.801, 45.8]); // déplacée à la main : sa place reste
  });
  it('ajoute les nouveaux numéros et retire les portes hors tracé jamais visitées', () => {
    expect(r.added).toBe(1);
    expect(r.doors.find((d) => d.num === '20').id).toBe('s1-x3');
    expect(r.doors.some((d) => d.id === 's1-c')).toBe(false);
    expect(r.doors.some((d) => d.id === 's1-d')).toBe(true); // un passage dessus : on la garde
    expect(r.removed).toBe(1);
    expect(r.doors).toHaveLength(4);
  });
  it('compare les adresses sans accents ni majuscules', () => {
    expect(doorKey({ street: 'Allée Émile', num: '3 Bis' })).toBe(doorKey({ street: 'allee emile', num: '3 bis' }));
  });
});
