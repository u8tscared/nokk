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
