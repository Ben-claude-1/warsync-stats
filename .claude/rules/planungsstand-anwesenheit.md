---
paths:
  - "src/core/state.js"
  - "src/core/presence.js"
  - "tests/anwesenheit.spec.js"
  - "tests/ws_karte_label.spec.js"
  - "db/*planner_state*.sql"
  - "db/*presence*.sql"
---

# Geteilter Planungsstand und Anwesenheit

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Geteilter Planungsstand

Aufstellung (WS + CS), Gebäude-Zuordnung, Kartenbild und Label-Positionen liegen in
`ws_planner_state` (`key` → `data` jsonb). Keys: `ws`, `cs`, `karte`, `karte_bg`.
Vorher lag das nur im `localStorage`, deshalb sah die Aufstellung auf jedem Gerät anders aus.

Regeln beim Laden (`plannerResolve`):
- Die DB gewinnt. Der lokale Stand nur dann, wenn sein `savedAt` neuer ist **und** der
  Nutzer schreiben darf — das ist der Offline-Fall.
- Ein **leerer** Stand verdrängt nie automatisch einen gefüllten. Sonst hätte das Gerät
  gewonnen, das zufällig zuerst lädt.
- Bewusstes Leeren (Aufstellung zurücksetzen, Wochen-Reset) läuft über `saveWSState` →
  `plannerPush` und geht immer durch.

Schreiben darf nur `canAccess('ws')` / `canAccess('cs')` — der Check sitzt im Client, die
Tabelle selbst steht wie alle anderen offen. `updated_at` setzt ein Trigger in der DB,
nicht der Client; verglichen wird ausschließlich das `savedAt` im Payload.

`karte_bg` (Base64-Bild) wird **nicht** beim Seitenaufruf geladen, sondern erst beim
Öffnen der Aufstellungs-Karte.

**Kartenbild ist zweistufig.** In `karte_bg` steht der Standard für die ganze Allianz.
„🔄 Eigenes Bild" speichert nur in den `localStorage` dieses Geräts und setzt das Flag
`ws_karte_bg_own` — solange es gesetzt ist, ignoriert das Gerät den Standard. „↺ Standardbild"
löscht das Flag, „🌐 Als Standard für alle" (nur `canAccess('ws')`) schreibt das aktuelle Bild
als neuen Standard. Ein Upload allein ändert für andere also nichts.

**Anzeige und PNG-Export sind entkoppelt.** `renderTags` skaliert die Schilder mit der
angezeigten Kartenbreite (Faktor 0.0175 ≈ 11px bei 632px), aber mit Untergrenze 9px —
maßstabsgetreu wären es am Handy 5.9px und damit unlesbar. `buildKarteCanvas` zeichnet
deshalb **nicht** aus dem DOM, sondern aus `pos`/`getGroups()` mit demselben Faktor auf
die Canvas-Breite. Ergebnis: das PNG ist auf jedem Gerät bitgleich, die Vorschau am Handy
zeigt die Schilder etwas größer als das Bild.

Wer das wieder über `getBoundingClientRect()` löst, holt sich den alten Fehler zurück:
der Export skalierte mit `naturalWidth / Anzeigebreite` und fiel am Handy doppelt so
groß aus wie am Mac.

**Das Team-Schild folgt demselben Faktor** (0.02215 ≈ 14px bei 632px), in `renderTags`
wie in `buildKarteCanvas`. Es hing im Export an `cw/18` — bei 1206px Bildbreite 67px
statt 27px, gut zweieinhalbmal so groß wie im Fenster: im geposteten Bild lag es über
dem halben Kartenkopf, während die Vorschau ein kleines Schild zeigte. Größe, Polster,
Radius und der farbige Balken links stehen deshalb in denselben Verhältnissen zur
Schriftgröße wie im CSS. Getestet in `tests/ws_karte_label.spec.js` — gemessen wird die
Schrift, mit der die Canvas das Schild zeichnet, gegen die der Anzeige, hochgerechnet
auf die Bildbreite. Nur auf dem Desktop: am Handy zeigt die Anzeige das Schild bewusst
größer als der Maßstab hergibt (Untergrenze 11px), dort prüfte der Vergleich die
Ausnahme statt der Regel.

### Wer ist gerade angemeldet (seit 31.08.2026)

Im Admin-Bereich steht ganz oben die Karte „🟢 Gerade angemeldet". Die Anmeldung
lebt ausschließlich im Browser-Tab (`APP.user`, ein Neuladen führt zurück auf die
Anmeldeseite) — es gibt keine Sitzung auf dem Server, die man fragen könnte. Wer
da ist, meldet sich deshalb selbst: jeder angemeldete Tab schreibt im Minutentakt
eine Zeile in `ws_presence` fort (`src/core/presence.js`, Migration
`db/2026-08-31_ws_presence.sql`).

Vier Dinge, die zusammengehören:

- **Zeitstempel statt Flag.** Wer den Tab zumacht, meldet sich nicht ab. Ein Feld
  `online` stünde danach bis in alle Ewigkeit auf „an"; `last_seen` verfällt von
  selbst. Als anwesend gilt, wer sich in den letzten drei Minuten gemeldet hat
  (`PRESENCE_ONLINE_MS`), alle anderen stehen unter „Zuletzt gesehen".
- **Nur der sichtbare Tab schlägt.** Ein Tab im Hintergrund heißt nicht, dass
  jemand am Gerät sitzt. Ein weggelegtes Handy fällt so nach drei Minuten aus der
  oberen Liste — die ehrlichere Auskunft.
- **Je Gerät eine Zeile.** Der Schlüssel ist `(alliance_id, player_name,
  device_id)`; die `device_id` liegt als zufällige ID im `localStorage`
  (bewusst **ohne** `lsKey()`-Suffix, sie gehört dem Browser und nicht der
  Allianz). Ohne sie überschrieben sich Handy und Laptop desselben Menschen. Die
  Anzeige fasst sie wieder zu einer Zeile zusammen: „Ben · iPhone · Mac".
- **`first_seen` wird bei jedem Schlag mitgeschickt.** Ließe man das Feld weg,
  bliebe der Wert der vorigen Sitzung stehen und die Karte behauptete
  „angemeldet seit gestern 09:00" für jemanden, der eben erst kam.

Beim Wechsel der Allianz löscht `presenceBeat` erst die Zeile in der alten —
sonst stünde man dort noch minutenlang, obwohl man längst woanders schaut. Beim
Abmelden räumt `presenceRemove` die Zeile weg, **bevor** `APP.user` auf `null`
geht; danach wüsste sie nicht mehr, wessen Zeile gemeint ist.

Die Karte frischt sich alle 30 Sekunden selbst auf (`presenceRefreshCard`
schreibt nur in `#adm-presence-body`) und **nicht** über `renderPage()`: das
würde jedes Mal wegwerfen, was der Admin gerade in „Neuen Spieler anlegen" oder
ins Passwortfeld getippt hat.

Getestet in `tests/anwesenheit.spec.js`.
