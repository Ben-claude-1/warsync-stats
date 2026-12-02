---
paths:
  - "src/core/state.js"
  - "src/core/auth.js"
  - "src/ui/admin.js"
  - "src/ui/login.js"
  - "tests/allianzen.spec.js"
---

# Rollen

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Rollen

| Stufe | Spalte | Darf |
|---|---|---|
| Super-Admin | `ws_players.super_admin` | alles, über alle Allianzen · umschalten, anlegen, stilllegen, Spieler kopieren |
| Allianz-Admin | `ws_players.alliance_admin` | alles **innerhalb seiner** Allianz, Admin-Panel eingeschlossen |
| R1–R5 | `ws_players.role` | wie bisher |

Der Super-Admin stand früher als Name im Quelltext (`name==='Ben_the_men'`). Das trägt
nicht mehr, sobald derselbe Name in zwei Allianzen steht — jetzt ist es eine Spalte.

`canAccess('alliances')` ist die einzige Prüfung, die dem Super-Admin vorbehalten
bleibt; alles andere gilt für beide Verwalterstufen. `adminSetPerm` vergibt nur
`ws_admin`, `profile_edit`, `alliance_admin` — **`super_admin` wird nicht aus einer
einzelnen Allianz heraus vergeben**, sondern in der Datenbank.

Drei Dinge, die nicht wegoptimiert werden dürfen:

- **Beim Wechsel fällt der ganze Mandanten-Zustand zurück** (`resetTenantState()` in
  `src/core/state.js`, ausgelöst von `switchAlliance`). Eine stehengebliebene
  Aufstellung würde beim nächsten Speichern in die neue Allianz geschrieben.
- **`plannerPush` merkt sich die Allianz beim Einplanen, nicht beim Ausführen.** Der
  Push ist um 900 ms entprellt; wer in der Zwischenzeit umschaltet, überschriebe sonst
  die fremde Aufstellung. Drei Schichten sichern das: `plannerCancelPending()` beim
  Wechsel, der Vergleich `AID()!==aid` im Timer und das mitgegebene `{alliance:aid}`.
- **Die Anmeldung sucht über alle Allianzen und fragt bei Mehrdeutigkeit nach.**
  Derselbe Name mit demselben Passwort in zwei Allianzen führt zur Auswahl, nicht zum
  Raten — sonst arbeitete jemand in der falschen Allianz, ohne es zu merken. Der
  Super-Admin ist davon ausgenommen; er kann ohnehin umschalten. Die Reihenfolge der
  Kandidaten ist nach Allianz-Tag festgelegt, nicht der Laune der Datenbank überlassen.

Getestet in `tests/allianzen.spec.js`. Der wichtigste Test ist der erste: er hört bei
einem vollen Durchlauf jede Anfrage mit und verlangt, dass keine Mandanten-Tabelle ohne
Allianz angefasst wird.
