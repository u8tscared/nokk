// Centaines : « Je commence ma centaine », compteur, alerte à 100 et bilan 20 % / 80 %.
import { test, expect } from '@playwright/test';
import { startDemo } from './helpers.js';

test('commencer une centaine, la voir monter, bilan à 100', async ({ page }) => {
  const errors = await startDemo(page);
  await page.locator('[data-testid=serie-start]:visible').first().click();
  const start = page.getByTestId('serie-start-sheet');
  await expect(start).toBeVisible();
  await start.getByTestId('serie-go').click();
  const bar = page.locator('[data-testid=serie-bar]:visible').first();
  await expect(bar).toContainText('0 / 100');
  // 99 dons de 10 € déjà saisis par ce binôme.
  await page.evaluate(() => {
    const { store } = window.__nokk;
    const d = store.data.value;
    const s = d.sessions.find((x) => x.serie);
    const by = s.crew;
    const doorId = d.doors[0].id;
    const t = Date.now();
    const extra = Array.from({ length: 99 }, (_, i) => ({ id: 'tv' + i, ts: t + i, doorId, sectorId: d.doors[0].sectorId, by, result: 'donne', amount: 1000, calendars: 1, method: 'especes' }));
    store.setData((x) => ({ ...x, visits: [...x.visits, ...extra] }));
  });
  await expect(page.locator('[data-testid=serie-bar]:visible').first()).toContainText('99 / 100');
  // Le 100e : un don de 20 € à la porte suivante.
  await page.locator('[data-testid=next-door]:visible').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByTestId('yes').click();
  await sheet.locator('.amount-tile').filter({ hasText: /^20 €/ }).click();
  await page.getByTestId('validate').click();
  const bilan = page.getByTestId('serie-sheet');
  await expect(bilan).toBeVisible();
  await expect(bilan.getByTestId('serie-sheet-count')).toHaveText('100 / 100 calendriers');
  await expect(bilan.getByTestId('serie-total')).toHaveText(/1\s010\s€/);
  await expect(bilan.getByTestId('serie-keep')).toHaveText(/202\s€/);
  await expect(bilan.getByTestId('serie-give')).toHaveText(/808\s€/);
  await bilan.getByTestId('serie-ok').click();
  await page.evaluate(() => window.__nokk.nav.go('stats'));
  await expect(page.getByTestId('stats-series')).toContainText('100/100');
  expect(errors).toEqual([]);
});

test('« Retirer » une tournée explique que rien n\'est effacé', async ({ page }) => {
  await startDemo(page);
  await page.locator('[data-testid=start-tour]:visible').click();
  await page.locator('[data-testid=end-tour]:visible').click();
  const report = page.getByTestId('tour-report');
  await report.getByTestId('report-remove').click();
  await expect(report.getByTestId('report-remove-ask')).toContainText("Rien n'est effacé");
  const n = await page.evaluate(() => window.__nokk.store.data.value.visits.length);
  await report.getByTestId('report-remove-ok').click();
  expect(await page.evaluate(() => window.__nokk.store.data.value.visits.length)).toBe(n);
});
