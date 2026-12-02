# WarSync Stats — Workflow-Regeln

Diese Regeln gelten für jede Session in diesem Repo. Bei Verstoß bricht der Pre-Push-Hook automatisch ab.

## Wird ein Thema genannt: erst die Themen-Datei lesen

Zu jedem Thema dieses Projekts liegt **eine** Datei unter [`docs/themen/`](docs/themen/) —
Index mit Stichwörtern in [`docs/themen/README.md`](docs/themen/README.md). Sie bündelt aus
allen bisherigen Sessions, was zu dem Thema gilt: die Regeln, die Messungen dahinter, die
widerlegten Annahmen und die Sessions zum Nachlesen.

**Nennt Ben ein Thema (Schluchtsturm, Scroll-Hänger, Basen, LW Atlas, Prioliste, …), zuerst
die passende Datei öffnen — vor dem Suchen im Code.** Reicht sie nicht: per Grep in
[`SESSIONS.md`](SESSIONS.md) und dann den verlinkten Digest unter `docs/sessions/`.

Was dort neu gelernt wird, gehört auch dorthin zurück — die Themen-Datei ist die Stelle, an
der eine Erkenntnis die nächste Session erreicht.

## Aufbau: Module unter `src/`, gebaut nach `dist/`

`index.html` ist bewusst leer (14 Zeilen) — nur Kopfdaten, `<div id="app">`, das Stylesheet
und `<script type="module" src="dist/main.js">`. **Dort wird nichts einprogrammiert.**

```
src/core/    Logik ohne DOM-Ausgabe: config, api, auth, state, i18n, helpers,
             players, hive, png, tenant, alliance  →  das Wiederverwendbare
src/ui/      je Bereich eine Datei: ws, cs, vs, allianz, admin, hive, karte, …
src/app/     shell, render, init, globals
src/main.js  Einstiegspunkt
src/styles.css
```

**Nach jeder Änderung an `src/` bauen:** `npm run build` (esbuild, ~10 ms). Ohne den
Build ändert sich live nichts — `dist/main.js` ist das, was ausgeliefert wird, und
liegt deshalb mit im Git. `npm run watch` baut bei jedem Speichern.

**`index.html` wird beim Bauen gestempelt.** `scripts/stamp_assets.mjs` hängt an
`dist/main.js` und `src/styles.css` den Inhalts-Hash an (`?v=91ba0045`) und läuft
automatisch hinter `npm run build`. Ohne das blieb ein Gerät nach einem Deploy auf
dem alten Bundle hängen — GitHub Pages liefert dieselbe URL, der Browser holt sie
nicht neu. Am 27.08.2026 kam daher beim Anlegen eines Spielers
`null value in column "alliance_id"`: der zwischengespeicherte Bundle stammte von
vor dem Multi-Allianz-Umbau. Die geänderte `index.html` gehört mit in den Commit;
`npm run watch` stempelt nicht (im Entwicklungs-Browser hilft „Cache deaktivieren").

**`src/app/globals.js` ist erzeugt, nicht handgepflegt.** Die Inline-Handler im
gerenderten HTML (`onclick="nav('home')"`) rufen über den globalen Namensraum auf, den
es nach dem Bundeln nicht mehr gibt. Die Datei legt genau die dort benutzten Namen
zurück auf `window`. **Wer eine neue Funktion aus einem `onclick` heraus aufruft, muss
sie dort ergänzen** — sonst kommt erst beim Klick „is not a function".

Ein Symbol gehört genau einem Modul. Zwei Modulvariablen (`_vsResultData`,
`_karteBgPulled`) wurden beim Umbau dorthin verschoben, wo sie beschrieben werden:
ES-Module lassen Zuweisungen an Importe nicht zu, das bricht sonst den Build.

`scripts/split_modules.py` hat die Aufteilung einmalig aus der alten einteiligen
`index.html` erzeugt. Es ist Beleg, kein Werkzeug für den Alltag — die Quelle ist
jetzt `src/`.

## Nur auf `main` arbeiten

- `main` ist die einzige aktive Branch und liegt 1:1 auf GitHub Pages live.
- `master` ist eingefroren als Backup eines früheren WIP-Stands. **Nicht mehr darauf arbeiten oder hin-mergen.**
- Falls Feature-Branch nötig: `git checkout -b feature/<name> origin/main`. Niemals von `master`.

## Standard-Ablauf bei jeder Änderung

```
git checkout main
git pull --rebase origin main      # Remote-Commits zuerst einholen
# … ändern …
git add <files>
git commit -m "..."
git push origin main               # Pre-Push-Hook prüft erneut Synchronität
```

Der Pre-Push-Hook (`scripts/git-hooks/pre-push`, aktiviert via `git config core.hooksPath scripts/git-hooks`) verweigert den Push, sobald `origin/main` Commits hat, die lokal fehlen — verhindert das Szenario, wo Live-Stand und lokaler Stand auseinanderdriften.

## Bei Permission-Denied vom Hook

Push wurde abgewiesen → es gibt Remote-Commits, die lokal fehlen.

```
git pull --rebase origin main
# Konflikte lösen falls nötig
git push origin main
```

## Sprachen (DE/EN)

Die Oberfläche wird weiterhin **auf Deutsch geschrieben**. Englisch entsteht durch eine
Anzeigeschicht in `index.html` (Block `I18N`): nach jedem Rendern laufen Textknoten und die
Attribute `placeholder`/`title`/`aria-label` durch `I18N_EN` (feste Strings) bzw. `I18N_EN_RE`
(Muster für Texte mit eingesetzten Werten). Bei `LANG==='de'` startet der Observer nicht.

**Bei neuen UI-Texten:** deutschen String wie gewohnt schreiben, danach die englische
Entsprechung in `I18N_EN` ergänzen. Fehlt sie, bleibt der Text auf Englisch deutsch stehen —
die App bricht nicht. Was fehlt, zeigt in der Browser-Konsole `i18nMissing()`.

Zwei Fallen:
- **Reihenfolge in `I18N_EN_RE`** — die Muster werden verkettet angewandt, spezifische Regeln
  müssen vor generischen stehen, sonst frisst die generische weg, worauf die spezifische zielt.
- **`TEXTAREA` wird nicht übersetzt.** Dort stehen die Allianz-Nachrichten (Mail-Export,
  Strategie-Briefing, Allianz-Text), die im Spiel gepostet werden. Sonst speichert ein
  englischer Nutzer beim Bearbeiten eine englische Ansage für die ganze Allianz.
- **Canvas ist kein DOM** — Beschriftungen in den PNG-Exporten brauchen einen expliziten
  `trs()`-Aufruf.

Zahlen und Datum folgen über `LOC()` mit (`de-DE` ↔ `en-GB`), nicht `'de-DE'` hart schreiben.

**Ausnahme: das Schluchtsturm-Übersichtsbild (`csMapSvg`) ist immer englisch**, auch bei
deutscher Oberfläche. Es wird als PNG in der Allianz gepostet, und im Spiel heißen die
Gebäude englisch — auch auf dem Hintergrundbild `assets/cs_map_bg.png`. Dafür gibt es
`trEN()`: dieselbe Übersetzung wie `trs()`, nur ohne die `LANG`-Abfrage. Neue Texte in
diesem SVG deshalb über `trEN()` führen und keine deutschen Wörter fest einsetzen
(auch nicht in zusammengesetzten Strings wie `'ab '+zeit`).

Der i18n-Observer hilft dort nicht: `I18N_SKIP` enthält `SVG`, SVG-Texte laufen also
grundsätzlich nicht durch die Anzeigeschicht.

## Was nie tun

- **Nicht** direkt im GitHub-UI Dateien ändern (würde Hook nicht durchlaufen).
- **Nicht** Branch-Protection deaktivieren.
- **Nicht** mit `--force` pushen außer in echten Notfällen, und dann nur nach klarer Absprache.
- **Nicht** auf `master` arbeiten oder von `master` rebasen.

## Daten-Layer

App schreibt/liest gegen den lokalen Postgres im Docker-Container `supabase-db` über Tailscale Funnel `https://mac-studio.taild5562c.ts.net:8443/rest/v1/`. Das ist seit dem Cutover die einzige produktive Datenbank.

## Ausgelagertes Detailwissen (Daten-Layer)

Die Abschnitte des Daten-Layers stehen in eigenen Dateien. Dateien unter `.claude/rules/`
lädt Claude Code von selbst, sobald passende Code-Dateien gelesen oder bearbeitet werden
(`paths:` im Kopf der Datei). Für Fragen ohne Code-Bezug die passende Datei gezielt öffnen.

- [`.claude/rules/mehrere-allianzen.md`](.claude/rules/mehrere-allianzen.md) — Mandanten-Tabellen, `alliance_id`, `TENANT_TABLES`, `sbGet`/`sbPatch`, `on_conflict`, localStorage-Schlüssel (lädt automatisch bei passenden Dateien)
- [`.claude/rules/rollen.md`](.claude/rules/rollen.md) — Rollen/Rechte, wer was darf (lädt automatisch bei passenden Dateien)
- [`.claude/rules/lw-atlas.md`](.claude/rules/lw-atlas.md) — LW Atlas als zweite Quelle für Karte, Spieler, Allianzen (lädt automatisch bei passenden Dateien)
- [`.claude/rules/vs-duell.md`](.claude/rules/vs-duell.md) — VS-Gegner, VS-Punkte je Tag, VS-Dienst (lädt automatisch bei passenden Dateien)
- [`.claude/rules/basen-weltkarte.md`](.claude/rules/basen-weltkarte.md) — `karte_basen`, Kartenarchiv/Vollscan, Namensschilder lesen (lädt automatisch bei passenden Dateien)
- [`.claude/rules/planungsstand-anwesenheit.md`](.claude/rules/planungsstand-anwesenheit.md) — `ws_planner_state`, `plannerResolve`, wer ist angemeldet (lädt automatisch bei passenden Dateien)
- [`.claude/rules/startzeiten.md`](.claude/rules/startzeiten.md) — europäische Zeit vs. Serverzeit (UTC−2), `WS_ZEITEN` (lädt automatisch bei passenden Dateien)
- [`.claude/rules/rotation-ersatz-prio.md`](.claude/rules/rotation-ersatz-prio.md) — Ersatzspieler, Prioliste, „wie oft eingeteilt", fixierter Kader, Aussetzen nach Fehlen (lädt automatisch bei passenden Dateien)
- [`.claude/rules/spielerdaten.md`](.claude/rules/spielerdaten.md) — Leistungsindex, Stärke-Verlauf, T1-Typ, Laborstufe (lädt automatisch bei passenden Dateien)
- [`.claude/rules/ws-cs-aufstellung.md`](.claude/rules/ws-cs-aufstellung.md) — T1-Typen mischen, Assassinen, Gebäude-Reihenfolge/Slots, Kartenhälfte/Spawn, Stärke-Leiter, Übersichtsbild (lädt automatisch bei passenden Dateien)
- [`.claude/rules/anmeldeliste.md`](.claude/rules/anmeldeliste.md) — Anmeldeliste (eine Zeile für beide Events) (lädt automatisch bei passenden Dateien)
- [`.claude/rules/zuteilung.md`](.claude/rules/zuteilung.md) — Reiter 🧮 Verteilung, Abmeldung, Ersatzwunsch (lädt automatisch bei passenden Dateien)
- [`.claude/rules/vision-server.md`](.claude/rules/vision-server.md) — Vision-Server Port 8444, Funnel-Freigaben, `/analyze-*` (lädt automatisch bei passenden Dateien)
- [`.claude/rules/ws-dienst-anmeldung.md`](.claude/rules/ws-dienst-anmeldung.md) — WS-Dienst Anmeldung (BlueStacks, Scrollen, Mitschreiben, Touch-Mitschnitt) (lädt automatisch bei passenden Dateien)
- [`.claude/rules/ws-dienst-ergebnis.md`](.claude/rules/ws-dienst-ergebnis.md) — Kampfergebnis aus dem Postfach (lädt automatisch bei passenden Dateien)
- [`.claude/rules/backup.md`](.claude/rules/backup.md) — DB-Backup und Prüfung (lädt automatisch bei passenden Dateien)
- [`docs/claude/kampfsimulation.md`](docs/claude/kampfsimulation.md) — Kampfberichte aus Fotos.app sammeln, `combat_reports`, Formeln (wird nicht automatisch geladen)

## Themen-Übersicht

Die Liste unten zeigt nur die jüngsten Sessions. **Alle** Themen dieses Projekts
stehen in [`SESSIONS.md`](SESSIONS.md) — dort per Grep nach Stichwort suchen,
Details je Session unter `docs/sessions/`.
