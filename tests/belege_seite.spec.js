import { test, expect } from '@playwright/test';
import { isolateDb, fakeLogin, collectErrors, fixturePlayers } from './helpers.js';

// Seite „📷 Belege": alle Anmeldescreenshots, filterbar nach Event, Datum und
// Spieler (src/ui/belege.js). Die Bilder liegen als Base64 in ws_anmeldebeleg;
// die Liste kommt ohne Bildspalte, das Bild erst beim Sichtbarwerden der Karte.

// 1×1-PNG — der Inhalt ist egal, es geht darum, dass ein Bild ankommt.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const BELEGE = [
  { id: 1, player_name: 'Testspieler 01', mode: 'ws', event_date: '2026-11-27', quelle: 'suchlauf', wert: 'A', erkannt_um: '2026-11-26T20:00:00Z' },
  { id: 2, player_name: 'Testspieler 02', mode: 'ws', event_date: '2026-11-27', quelle: 'suchlauf', wert: null, erkannt_um: '2026-11-26T20:01:00Z' },
  { id: 3, player_name: 'Testspieler 01', mode: 'ws', event_date: '2026-12-04', quelle: 'suchlauf', wert: 'BE', erkannt_um: '2026-12-03T20:00:00Z' },
  { id: 4, player_name: 'Testspieler 01', mode: 'cs', event_date: '2026-11-30', quelle: 'suchlauf', wert: 'AC', erkannt_um: '2026-11-30T18:00:00Z' },
  { id: 5, player_name: 'Testspieler 03', mode: 'cs', event_date: '2026-11-30', quelle: 'suchlauf', wert: null, erkannt_um: '2026-11-30T18:01:00Z' },
];

async function oeffne(page, { belege = BELEGE, role = 'superadmin' } = {}) {
  await isolateDb(page);
  const anfragen = [];
  // Spätere Routen gehen vor: erst die Belege, dann der Rest von isolateDb.
  await page.route('**/rest/v1/ws_anmeldebeleg*', async (route) => {
    const url = new URL(route.request().url());
    anfragen.push(url.search);
    if (url.searchParams.get('select') === 'bild') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ bild: PNG }]) });
    }
    const off = Number(url.searchParams.get('offset') || 0);
    const lim = Number(url.searchParams.get('limit') || 1000);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(belege.slice(off, off + lim)) });
  });
  await page.goto('/index.html');
  await fakeLogin(page, { role, players: fixturePlayers(3) });
  await page.evaluate(() => window.nav('belege'));
  return anfragen;
}

const karten = (page) => page.locator('#belege-liste .beleg-img');

test('Reiter fehlt ohne ws-Recht', async ({ page }) => {
  await isolateDb(page);
  await page.goto('/index.html');
  await fakeLogin(page, { role: 'r3', players: fixturePlayers(3) });
  await page.evaluate(() => { window.nav('ws'); });
  await expect(page.locator('.stab', { hasText: 'Belege' })).toHaveCount(0);
});

test('Reiter im Wüstensturm und im Schluchtsturm öffnet die Seite mit vorgewähltem Event', async ({ page }) => {
  await oeffne(page);
  await page.evaluate(() => window.nav('ws'));
  await page.locator('.stab', { hasText: 'Belege' }).click();
  await expect(karten(page)).toHaveCount(3);
  await expect(page.locator('.card select').nth(0)).toHaveValue('ws');
  // „Zurück" führt auf das Event, von dem man kam.
  await page.getByRole('button', { name: /Zurück zum Event/ }).click();
  await expect(page.locator('.stab', { hasText: 'Historie' })).toBeVisible();
  await page.evaluate(() => window.nav('cs'));
  await page.locator('.stab', { hasText: 'Belege' }).click();
  await expect(karten(page)).toHaveCount(2);
  await expect(page.locator('.card select').nth(0)).toHaveValue('cs');
  // Vorwahl lässt sich aufheben.
  await page.locator('.card select').nth(0).selectOption('');
  await expect(karten(page)).toHaveCount(5);
});

test('Zeigt alle Belege beider Events samt Bild', async ({ page }) => {
  const errors = collectErrors(page);
  await oeffne(page);
  await expect(karten(page)).toHaveCount(5);
  await expect(page.locator('#belege-liste img').first()).toBeVisible();
  await expect(page.locator('#belege-liste')).toContainText('5 Belege');
  expect(errors.relevant).toEqual([]);
});

test('Filter Event schränkt ein und leert ein unpassendes Datum', async ({ page }) => {
  await oeffne(page);
  const selects = page.locator('.card select');
  await selects.nth(1).selectOption('2026-12-03');
  await expect(karten(page)).toHaveCount(1);
  // Auf Schluchtsturm umschalten: den 03.12. gibt es dort nicht — Datum fällt auf „Alle".
  await selects.nth(0).selectOption('cs');
  await expect(karten(page)).toHaveCount(2);
  await expect(selects.nth(1).locator('option')).toHaveText(['Alle Daten', /30\.11\.2026/]);
});

test('Filter Datum', async ({ page }) => {
  await oeffne(page);
  await page.locator('.card select').nth(0).selectOption('ws');
  await page.locator('.card select').nth(1).selectOption('2026-11-26');
  await expect(karten(page)).toHaveCount(2);
});

test('Filter Spieler: Teiltreffer, ohne dass das Feld den Fokus verliert', async ({ page }) => {
  await oeffne(page);
  const feld = page.locator('input[type=search]');
  await feld.click();
  await page.keyboard.type('spieler 01');
  await expect(karten(page)).toHaveCount(3);
  await expect(feld).toBeFocused();
  await page.locator('.card select').nth(0).selectOption('cs');
  await expect(karten(page)).toHaveCount(1);
});

test('„nicht angemeldet" steht dort, wo wert leer ist; Zurücksetzen zeigt wieder alles', async ({ page }) => {
  await oeffne(page);
  await page.locator('input[type=search]').fill('Testspieler 03');
  await expect(karten(page)).toHaveCount(1);
  await expect(page.locator('#belege-liste')).toContainText('nicht angemeldet');
  await page.getByRole('button', { name: 'Zurücksetzen' }).click();
  await expect(karten(page)).toHaveCount(5);
});

test('Mehr als 1000 Belege werden vollständig geladen (PostgREST-Deckel)', async ({ page }) => {
  const viele = Array.from({ length: 1500 }, (_, i) => ({
    id: i + 1, player_name: `Testspieler ${String(i % 3 + 1).padStart(2, '0')}`, mode: 'ws',
    event_date: '2026-11-27', quelle: 'suchlauf', wert: 'A', erkannt_um: '2026-11-26T20:00:00Z',
  }));
  const anfragen = await oeffne(page, { belege: viele });
  await expect(page.locator('#belege-liste')).toContainText('1500 Belege');
  expect(anfragen.filter((q) => q.includes('limit=')).length).toBe(2);
});

test('Seitenweise: 20 Karten je Seite', async ({ page }) => {
  const viele = Array.from({ length: 45 }, (_, i) => ({
    id: i + 1, player_name: 'Testspieler 01', mode: 'ws',
    event_date: '2026-11-27', quelle: 'suchlauf', wert: 'A', erkannt_um: `2026-11-26T20:${String(i).padStart(2, '0')}:00Z`,
  }));
  await oeffne(page, { belege: viele });
  await expect(karten(page)).toHaveCount(20);
  await page.getByRole('button', { name: /Weiter/ }).click();
  await page.getByRole('button', { name: /Weiter/ }).click();
  await expect(karten(page)).toHaveCount(5);
});
