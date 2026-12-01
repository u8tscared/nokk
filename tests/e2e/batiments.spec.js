// Retours terrain du 1er décembre : changer de bâtiment, supprimer un bâtiment, calendriers en direct.
import { test, expect } from '@playwright/test';
import { startDemo } from './helpers.js';

async function freshBuilding(page) {
  return page.evaluate(() => {
    const d = window.__nokk.store.data.value;
    return d.doors.find((x) => x.sectorId === d.currentSectorId && x.flats > 1 && !d.visits.some((v) => v.doorId === x.id)).id;
  });
}

test('changer de bâtiment : Nokk ne ramène plus tout de suite à l\'immeuble quitté', async ({ page }) => {
  const errors = await startDemo(page);
  const id = await freshBuilding(page);
  await page.evaluate((id) => window.__nokk.openDoor(id), id);
  const sheet = page.getByRole('dialog');
  await sheet.getByTestId('pf-skip').click();
  await sheet.getByRole('button', { name: 'Absent' }).click();
  await expect(sheet.getByTestId('building-help')).toContainText('Immeuble terminé');
  await sheet.getByTestId('leave-building').click();
  await expect(sheet.getByText('Où aller ensuite ?')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const name = await page.evaluate((id) => { const x = window.__nokk.store.data.value.doors.find((d) => d.id === id); return x.num + ' ' + x.street; }, id);
  await expect(page.locator('[data-testid=next-door]:visible .next-title')).not.toHaveText(name);
  expect(errors).toEqual([]);
});

test('supprimer un bâtiment du secteur, avec ses passages, et annuler', async ({ page }) => {
  const errors = await startDemo(page);
  const id = await freshBuilding(page);
  await page.evaluate((id) => window.__nokk.openDoor(id), id);
  await page.getByTestId('pf-skip').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Absent' }).click();
  await page.getByTestId('edit-building').click();
  const form = page.getByRole('dialog').last();
  await form.getByTestId('delete-door').click();
  await expect(form.getByTestId('delete-door-ask')).toContainText('1 passage');
  await form.getByTestId('delete-door-all').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const after = await page.evaluate((id) => { const d = window.__nokk.store.data.value; return [d.doors.some((x) => x.id === id), d.visits.filter((v) => v.doorId === id).length]; }, id);
  expect(after).toEqual([false, 0]);
  await page.getByRole('button', { name: 'Annuler' }).first().click();
  const back = await page.evaluate((id) => { const d = window.__nokk.store.data.value; return [d.doors.some((x) => x.id === id), d.visits.filter((v) => v.doorId === id).length]; }, id);
  expect(back).toEqual([true, 1]);
  expect(errors).toEqual([]);
});

test('pendant la tournée : les calendriers en haut, par personne et au total', async ({ page }) => {
  const errors = await startDemo(page);
  await page.evaluate(() => {
    const s = window.__nokk.store;
    const d = s.data.value;
    const two = d.members.filter((m) => m.role === 'pompier').slice(0, 2).map((m) => m.id);
    s.setData((x) => ({ ...x, crew: two, meId: two[0] }));
  });
  await page.locator('[data-testid=start-tour]:visible').click();
  const live = page.locator('[data-testid=tour-live]:visible');
  await expect(live.getByTestId('tour-calendars')).toBeVisible();
  const n0 = parseInt(await live.getByTestId('tour-calendars').innerText(), 10);
  await page.locator('[data-testid=next-door]:visible').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByTestId('yes').click();
  await sheet.locator('.amount-tile').filter({ hasText: /^20 €/ }).click();
  await page.getByTestId('validate').click();
  await page.keyboard.press('Escape');
  await expect.poll(async () => parseInt(await live.getByTestId('tour-calendars').innerText(), 10)).toBeGreaterThan(n0);
  await expect(live.getByTestId('tour-people')).toContainText(/total \d+ calendrier/);
  await page.screenshot({ path: `test-results/tournee-calendriers-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});
