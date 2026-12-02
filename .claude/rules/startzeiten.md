---
paths:
  - "src/core/helpers.js"
  - "src/core/rotation.js"
  - "src/ui/ws.js"
  - "src/ui/cs.js"
  - "scripts/vs_service/run.py"
  - "tests/zeit_sommer_winter.spec.js"
---

# Startzeiten

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Startzeiten: europäisch und Serverzeit

Geplant wird nach europäischer Zeit, im Spiel wird nach Serverzeit angesagt. **Die
Serverzeit ist fest UTC−2, ohne Sommerzeit** (`SERVER_UTC_H`), die europäische springt
— im Sommer liegt der Server vier Stunden zurück, im Winter drei. Bis zum 30.10.2026
stand fest −4, und nach der Umstellung zeigte das Aufstellungsbild 13:00 statt 12:00.

Gespeichert wird deshalb ein **Schlüssel** (`'13:00'` in `WS_ZEITEN`, `wsTime`,
`ws_events.time_slot`), der für eine feste Serverzeit steht: Schlüssel − 4 h
(`SERVER_DIFF_H`, `serverZeit('13:00')` → `'09:00'`). Die EU-Zeit rechnet erst die
Anzeige, für das Datum des Events und ausdrücklich in `Europe/Berlin`, nicht in der
Zeitzone des Geräts: `euZeit('13:00', datum)` → `'13:00'` im Sommer, `'12:00'` im
Winter; `zeitLang` setzt beides zusammen. Im Wüstensturm gilt der kommende Freitag
(`wsZeitLang`, `wsEuZeit`). **Wer irgendwo den Schlüssel als EU-Zeit anzeigt, holt
den Fehler zurück** — auch in Knöpfen und Reitern. Derselbe Fehler stand im
Servertag (`serverHeute`, `vs_service/run.py`: jetzt über UTC) und im Scan-Dienst
(`roster.eu_jetzt`, für den Balken „Lokale Zeit"). Getestet in
`tests/zeit_sommer_winter.spec.js`, mit gestellter Uhr und einem Gerät in New York.

| Event | Mögliche Zeiten | Vorgabe |
|---|---|---|
| Wüstensturm | 13:00 · 22:00 · 03:00 (`WS_ZEITEN`) | A 13:00 · B 22:00 |
| Schluchtsturm | 16:00 · 03:00 (`CS_ZEITEN`) | beide 16:00 |

Die Zeit hängt **am Team**, nicht am Event: A und B können gleich oder verschieden
liegen. Umgestellt wird über `wsZeitPicker` / `csZeitPicker` (Aufstellung, beim
Schluchtsturm zusätzlich in der Anmeldung).

Gespeichert wird im geteilten Planungsstand (`ws` → `wsTime`, `cs` → `csTime`), damit
alle Geräte dieselbe Zeit sehen. **Der Wüstensturm zieht zusätzlich das Event nach:**
`setWsZeit` schreibt `ws_events.time_slot` des kommenden Freitags mit. Vergangene
Events bleiben unberührt — dort gilt, wann tatsächlich gespielt wurde. Ein Wochen-Reset
lässt die Zeiten stehen.
