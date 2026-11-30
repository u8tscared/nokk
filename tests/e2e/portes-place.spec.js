import { test, expect } from '@playwright/test';
import { startDemo } from './helpers.js';

const sectorOf = (page) => page.evaluate(() => { const { store } = window.__nokk; const s = store.currentSector.value; return { id: s.id, n: store.data.value.doors.filter((d) => d.sectorId === s.id).length }; });

test('ajouter une porte en choisissant sa place sur la carte, puis la déplacer', async ({ page }) => {
  const errors = await startDemo(page);
  const before = await sectorOf(page);
  await page.getByTestId('sector-chip').click();
  await page.getByTestId('map-add-door').click();
  await page.locator('#anum').fill('19');
  await page.locator('#astreet').fill('Rue de Test');
  await page.getByTestId('add-door-pick').click();
  const picker = page.getByTestId('place-picker');
  await expect(picker).toBeVisible();
  await page.waitForFunction(() => !!window.__nokkPickMap);
  const target = await page.evaluate(() => { const m = window.__nokkPickMap; const c = m.getCenter(); m.jumpTo({ center: [c.lng + 0.001, c.lat + 0.0005] }); return m.getCenter().toArray(); });
  await page.getByTestId('pick-done').click();
  await expect(picker).toBeHidden();
  const door = await page.evaluate(() => window.__nokk.store.data.value.doors.find((d) => d.num === '19' && d.street === 'Rue de Test'));
  expect(door.sectorId).toBe(before.id);
  expect(door.p[0]).toBeCloseTo(target[0], 6);
  expect(door.p[1]).toBeCloseTo(target[1], 6);

  // Déplacer : la carte s'ouvre sur la porte, on glisse, on valide.
  await page.evaluate((id) => window.__nokk.openDoor(id), door.id);
  await page.getByRole('button', { name: 'Modifier' }).first().click();
  await page.getByTestId('move-door').click();
  await expect(page.getByTestId('place-picker')).toBeVisible();
  await page.waitForFunction(() => !!window.__nokkPickMap);
  const start = await page.evaluate(() => window.__nokkPickMap.getCenter().toArray());
  expect(start[0]).toBeCloseTo(door.p[0], 6);
  const to = await page.evaluate(() => { const m = window.__nokkPickMap; const c = m.getCenter(); m.jumpTo({ center: [c.lng - 0.002, c.lat] }); return m.getCenter().toArray(); });
  await page.getByTestId('pick-done').click();
  const moved = await page.evaluate((id) => window.__nokk.store.data.value.doors.find((d) => d.id === id), door.id);
  expect(moved.p[0]).toBeCloseTo(to[0], 6);
  expect(moved.moved).toBe(true);
  expect(errors).toEqual([]);
});

test('« C\'est ici » pose la porte sur ma position', async ({ page }) => {
  const errors = await startDemo(page);
  await page.getByTestId('sector-chip').click();
  await page.getByTestId('map-add-door').click();
  await page.locator('#anum').fill('777');
  await page.getByTestId('add-door-here').click();
  await expect.poll(() => page.evaluate(() => window.__nokk.store.data.value.doors.find((d) => d.num === '777')?.p)).toBeTruthy();
  const p = await page.evaluate(() => window.__nokk.store.data.value.doors.find((d) => d.num === '777').p);
  // En démo, la position est simulée et avance : la porte tombe là où l'on est (à quelques mètres près).
  const here = await page.evaluate(() => window.__nokk.store.position.value.p);
  expect(Math.abs(p[0] - here[0])).toBeLessThan(0.0006);
  expect(Math.abs(p[1] - here[1])).toBeLessThan(0.0006);
  expect(errors).toEqual([]);
});

test('modifier le tracé d\'un secteur garde ses portes', async ({ page }) => {
  await page.route(/overpass|interpreter|data\.geopf\.fr/, (r) => r.abort());
  const errors = await startDemo(page);
  const before = await sectorOf(page);
  await page.evaluate(() => window.__nokk.nav.go('secteurs'));
  await page.getByRole('button', { name: /^Options du / }).first().click();
  await page.getByTestId('sector-reshape').click();
  await expect(page.getByTestId('creator-map')).toBeVisible();
  await page.getByTestId('draw-done').click();
  await page.getByTestId('create-sector').click();
  const after = await page.evaluate((id) => window.__nokk.store.data.value.doors.filter((d) => d.sectorId === id).length, before.id);
  expect(after).toBe(before.n);
  expect(errors).toEqual([]);
});
