---
paths:
  - "src/**"
  - "db/**"
---

# Mehrere Allianzen — Mandantentrennung

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Mehrere Allianzen (seit 25.08.2026)

Es gibt nicht mehr *die* Allianz, sondern mehrere nebeneinander: `alliances`
(`tag`, `name`, `server`, `active`). Jede Zeile in einer Mandanten-Tabelle trägt eine
`alliance_id` — **NOT NULL, ohne Default**. Ein vergessenes `alliance_id` soll laut
scheitern statt still in der falschen Allianz zu landen.

Die Trennung sitzt an **einer** Stelle: `src/core/api.js`. Jede Anfrage an eine Tabelle
aus `TENANT_TABLES` (`src/core/tenant.js`) bekommt die aktuelle Allianz automatisch —
GET/PATCH/DELETE als Filter in der URL, POST/UPSERT als Spalte im Datensatz.

**Nicht an den Aufrufstellen filtern.** Der Filter steht bewusst nicht in den rund
sechzig `sbGet`/`sbPatch`-Aufrufen: eine vergessene Stelle wäre still — sie lieferte
die Daten der anderen Allianz mit oder überschriebe sie, ohne Fehlermeldung. Deshalb
gibt es auch **keine rohen `fetch(SB+'/rest/v1/…')` mehr**; wer einen braucht, nimmt
`sbPost`/`sbPostRet`/`sbPatchRet` mit `{prefer:…}`. Bewusst über alle Allianzen hinweg
arbeitet nur, wer `{scoped:false}` setzt (Anmeldung, Tabelle `alliances`); eine
bestimmte fremde Allianz adressiert `{alliance:id}` (Spieler kopieren).

Kommt eine Tabelle dazu, gehört sie in `TENANT_TABLES` — sonst ist sie über alle
Allianzen hinweg sichtbar.

**Eindeutigkeit gilt je Allianz.** `ws_players.name`, `ws_events(event_date,team)`,
`zug_rides.ride_date`, `vs_weeks.week_start`, `ws_rankings`, `ws_player_coords` und der
Primärschlüssel von `ws_planner_state` haben die `alliance_id` im Index. Nur so kann
derselbe Mensch in zwei Allianzen stehen. Tabellen, die über einen Fremdschlüssel schon
an einer Allianz hängen (`ws_participation` → `ws_events`, `ws_poll_votes` → `ws_polls`,
`vs_entries` → `vs_weeks`), bleiben unangetastet. **`on_conflict` muss die Spalte
mitführen** — `'alliance_id,key'`, `'alliance_id,ride_date'`, `'alliance_id,event_date,team'`.

**localStorage trägt die Allianz im Schlüssel** (`lsKey()` in `src/core/tenant.js`):
`warsync_ws_state@<uuid>`, ebenso Schluchtsturm und Kartenbild. Ohne Suffix zeigte ein
Wechsel der Ansicht die Aufstellung der vorigen Allianz — der lokale Puffer wäre ein
Leck zwischen zwei Mandanten.

Migrationen: `db/2026-08-25_multi_alliance.sql`, `db/2026-08-25_xp33_setup.sql`.
