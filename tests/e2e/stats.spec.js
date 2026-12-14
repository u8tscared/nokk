// Statistiques : un seul endroit pour tous les chiffres, cohérent avec le journal.
import { test, expect } from '@playwright/test';
import { startDemo, noHorizontalScroll } from './helpers.js';

test('les statistiques reprennent tous les absents du journal et les calendriers par personne', async ({ page }) => {
  const errors = await startDemo(page);
  await page.evaluate(() => window.__nokk.nav.go('stats'));
  await expect(page.getByTestId('stats')).toBeVisible();
  await noHorizontalScroll(page);
  // Le nombre d'absents des statistiques = le nombre de lignes « Absent » du journal.
  const n = await page.getByTestId('stats-result-absent').locator('.end').innerText();
  const expected = await page.evaluate(() => window.__nokk.store.data.value.visits.filter((v) => v.result === 'absent' && !v.closed).length);
  expect(+n).toBe(expected);
  await expect(page.getByTestId('stats-members')).toContainText('cal.');
  await page.getByTestId('stats-result-absent').click();
  await expect(page.getByTestId('screen-journal')).toBeVisible();
  await expect(page.getByTestId('journal-chip-absent')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('journal-chip-absent')).toContainText(String(expected));
  await page.screenshot({ path: `test-results/stats-journal-${test.info().project.name}.png` });
  await page.getByTestId('journal-stats').click();
  await expect(page.getByTestId('stats')).toBeVisible();
  await page.screenshot({ path: `test-results/stats-${test.info().project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test('par secteur : qui a fait quoi', async ({ page }) => {
  const errors = await startDemo(page);
  await page.evaluate(() => window.__nokk.nav.go('stats'));
  const row = page.locator('[data-testid^=stats-sector-]').filter({ hasNot: page.locator('[data-testid^=stats-sector-people-]') }).first();
  await row.click();
  const people = page.locator('[data-testid^=stats-sector-people-]').first();
  await expect(people).toBeVisible();
  await expect(people).toContainText('cal.');
  await noHorizontalScroll(page);
  await people.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/stats-secteur-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});

test('à deux : le total du binôme réunit les deux téléphones, et les parts tombent juste', async ({ page }) => {
  const errors = await startDemo(page);
  const expected = await page.evaluate(() => {
    const { store } = window.__nokk;
    const d = store.data.value;
    const [a, b] = d.members;
    const t0 = Date.now() - 3600e3;
    const door = d.doors[0];
    // Tournée lancée par A avec B ; B saisit sur son téléphone, noté « seul ».
    const visits = [
      { id: 'pv1', ts: t0 + 60e3, doorId: door.id, sectorId: door.sectorId, result: 'donne', amount: 1000, calendars: 1, method: 'especes', by: [a.id, b.id] },
      { id: 'pv2', ts: t0 + 120e3, doorId: door.id, sectorId: door.sectorId, result: 'donne', amount: 2000, calendars: 2, method: 'especes', by: [b.id] },
    ];
    store.setData((x) => ({ ...x, meId: a.id, crew: [a.id, b.id], sessions: [...(x.sessions || []), { id: 'pt', startedAt: t0, endedAt: t0 + 600e3, crew: [a.id, b.id], by: a.id }], visits: [...x.visits, ...visits] }));
    const key = [a.id, b.id].sort();
    const teamOf = (v) => {
      const s = store.data.value.sessions.find((z) => z.id === 'pt');
      return v.by.length === 1 && s.crew.includes(v.by[0]) && v.ts >= s.startedAt && v.ts <= s.endedAt ? [...s.crew].sort() : [...v.by].sort();
    };
    return store.data.value.visits.filter((v) => v.result === 'donne' && !v.closed && teamOf(v).join('+') === key.join('+')).reduce((s, v) => s + (v.calendars ?? 1), 0);
  });
  await page.evaluate(() => window.__nokk.nav.go('stats'));
  await expect(page.getByTestId('stats-pair')).toBeVisible();
  await expect(page.getByTestId('stats-pair-calendars')).toHaveText(String(expected));
  const parts = await page.getByTestId('stats-pair-people').innerText();
  const m = parts.match(/(\d+) \+ \S+ (\d+) = (\d+)/);
  expect(+m[1] + +m[2]).toBe(+m[3]);
  await noHorizontalScroll(page);
  await page.waitForTimeout(900);
  await page.getByTestId('stats-pair').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/stats-binome-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});
