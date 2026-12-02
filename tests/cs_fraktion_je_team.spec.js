import { test, expect } from '@playwright/test';
import { isolateDb, fakeLogin, collectErrors, fixturePlayers } from './helpers.js';

// Die Fraktion wird im Schluchtsturm je Match ausgelost und kann für Team A und
// Team B verschieden sein. Am 26.11.2026 stand Team B im Tool auf Ordnungshüter,
// im Spiel aber auf Morgenbringer: die Auswahl zeigte nur das Team, das oben im
// Reiter gewählt war. Seitdem stehen beide Teams nebeneinander zur Auswahl.

test('Fraktion & Skills: beide Teams getrennt einstellbar, ohne Team-Reiter zu wechseln', async ({ page }) => {
  const errors = collectErrors(page);
  await isolateDb(page);
  await page.goto('/index.html');
  await fakeLogin(page, { players: fixturePlayers(10) });
  await page.evaluate(() => {
    window.APP.csTeam = 'A';
    window.APP.csFaction = { A: 'ordnung', B: 'ordnung' };
    window.APP.csView = 'fraktion';
    window.nav('cs');
  });

  const knoepfe = page.locator('button[onclick^="csSetFaction("]');
  await expect(knoepfe).toHaveCount(4);
  await expect(page.locator('button[onclick="csSetFaction(\'B\',\'morgen\')"]')).toBeVisible();

  await page.locator('button[onclick="csSetFaction(\'B\',\'morgen\')"]').click();
  const f = await page.evaluate(() => ({ ...window.APP.csFaction, team: window.APP.csTeam }));
  expect(f).toEqual({ A: 'ordnung', B: 'morgen', team: 'A' });

  await page.locator('button[onclick="csSetFaction(\'A\',\'morgen\')"]').click();
  expect(await page.evaluate(() => window.APP.csFaction)).toEqual({ A: 'morgen', B: 'morgen' });
  expect(errors.relevant).toEqual([]);
});
