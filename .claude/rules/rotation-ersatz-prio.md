---
paths:
  - "src/core/rotation.js"
  - "src/core/prio.js"
  - "src/ui/prio.js"
  - "src/core/aussetzen.js"
  - "src/ui/karte.js"
  - "src/ui/ws.js"
  - "tests/ersatz_zeiten.spec.js"
  - "tests/prioliste.spec.js"
  - "tests/aussetzen.spec.js"
  - "tests/ws_karte_ersatz.spec.js"
  - "db/*priority*.sql"
  - "db/*ersatz*.sql"
  - "db/*aussetzen*.sql"
  - "db/*event_unique*.sql"
---

# Rotation: Ersatzspieler, Prioliste, Einsatzzähler, Anmeldeschluss, Aussetzen

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Ersatzspieler (beide Events)

Pro Team 20 Hauptplätze plus bis zu 10 Ersatzplätze (`WS_MAX_GESETZT` /
`WS_MAX_ERSATZ` bzw. `CS_MAX_GESETZT` / `CS_MAX_ERSATZ`). Welche Rolle jemand darin
bekommt, teilt `computeRoster()` in `src/core/rotation.js` in vier Gruppen auf:
**fest** (die stärksten `fixedCount`), **Rotation-Haupt** (füllt auf 20 auf),
**Ersatz**, **Warteliste**.

**Beide Events führen dieselben fünf Werte** (`REG_WERTE` in `src/core/rotation.js`),
`teamAssign` wie `csTeamAssign`:

| Wert | Bedeutung | Grenze |
|---|---|---|
| `'A'` · `'B'` | gesetzt, steht in der Aufstellung | 20 je Team |
| `'AE'` · `'BE'` | als Ersatz eingeplant, bekommt kein Gebäude | 10 je Team |
| `'C'` | angemeldet, aber keiner der 30 Plätze | unbegrenzt |

Die Anmeldung hat dafür fünf Knöpfe je Zeile (`A`·`AE`·`B`·`BE`·`C`), alle über
dasselbe `setTeamAssign` / `csSetTeamAssign` — jeder schreibt seinen Wert, ein
zweiter Klick auf den aktiven meldet ab. `teamOf()` beantwortet jede Frage nach dem
Team (`csTeamOf` ist nur noch der alte Name dafür); `'C'` hat keins und liefert
`null`. Die Ersatz-Markierung geht **vor** der Rotation aus dem Rennen — eine Ansage
darf nicht daran scheitern, dass jemand stark ist oder lange aussetzen musste.

**Die Grenze auf 20 + 10 sitzt in `regPlatzPruefen`, nicht an den Knöpfen.** Ohne sie
stünden 39 Anmeldungen auf „gesetzt" und es wäre hinterher nicht mehr zu erkennen,
wer den Platz tatsächlich hat — genau das soll die Rotation entscheiden können. Ein
voller Knopf wird ausgegraut, der Klick darauf bringt zusätzlich eine Meldung.
`'C'` ist bewusst **nicht** begrenzt: es ist der Auffangwert für alle Übrigen, und
davon kann es beliebig viele geben.

**Ersatzspieler stehen nicht in der Aufstellung** — sie bekommen kein Gebäude
(`csPool()` = fest + Rotation-Haupt) und stehen als Namensliste in der Aufstellung
sowie als `SUBS`-Zeile im Übersichtsbild.

**Unter der Karte stehen sie in beiden Events.** Im Schluchtsturm als `SUBS`-Zeile
im Fahrplan des Übersichtsbilds, im Wüstensturm als eigener Streifen unter der
Aufstellungs-Karte (`renderErsatz` / `ersatzBand` in `src/ui/karte.js`). Beides
zählt: die Anzeige im Fenster **und** das PNG — das Bild ist das, was in der
Allianz gepostet wird, und wer nur die Anzeige ergänzt, lässt genau dort die
Ersatzbank weg. Drei Dinge dabei:

- **Der Streifen hängt unter dem Bild, nicht darauf.** Die Höhe der Canvas muss
  deshalb vor dem ersten Strich feststehen — ein späteres `c.height=…` löscht die
  Zeichenfläche wieder. `ersatzBand` rechnet das Maß, gezeichnet wird erst danach.
- **Gerechnet wird aus `wsErsatzListe()`, nicht aus dem DOM** — dieselbe Regel wie
  bei den Namensschildern, sonst hinge das PNG wieder an der Anzeigebreite.
- **Canvas ist kein DOM**: die Beschriftung läuft über `trs()`. Im HTML daneben
  steht sie deutsch und wird von der Anzeigeschicht übersetzt — dafür muss die
  Regel in `I18N_EN_RE` **vor** dem allgemeinen `\bErsatz\b` stehen, sonst
  übersetzt die generische nur das erste Wort und lässt den Rest deutsch stehen.

Getestet in `tests/ws_karte_ersatz.spec.js`.

Drei Dinge dürfen dabei nicht wegoptimiert werden:

- **Beim Laden dürfen `'AE'`/`'BE'`/`'C'` nicht zurückgebogen werden.** Genau das tat
  `loadWSState` eine Zeit lang mit `'AE'`→`'A'`; heute wäre es das stille Löschen
  einer Entscheidung. Beide Loader prüfen jetzt gegen `REG_WERTE`, unbekannte Werte
  fliegen raus. Die Prüfung darf **nicht** über `teamOf()` laufen — `'C'` hat kein
  Team und verschwände dabei lautlos.
- **Der Pool sortiert erst nach Gruppe, dann nach Stärke** (`wsPoolSort` / `csPoolSort`).
  Sonst nimmt ein starker Ersatzspieler einem gemeldeten die Schlüsselrolle weg —
  Silo im Wüstensturm, Assassine im Schluchtsturm.
- **Beim Anlegen einer Teilnahme-Zeile muss `substitute` mitgeschrieben werden**
  (`ddSave`, `saveResult2`). `reliability()` rechnet über genau diese Spalte: ein
  nicht gebrauchter Ersatzspieler ist kein Absager und gehört nicht in den Nenner.
  Bei fixiertem Kader stammt das Kennzeichen aus dem Kader, nicht aus der aktuellen
  Einteilung.

Getestet in `tests/ersatz_zeiten.spec.js` und `tests/prioliste.spec.js`.

### Prioliste: wer beim nächsten Mal vorgezogen wird

39 Anmeldungen auf 30 Plätze. Die neun Übriggebliebenen bekommen `'C'`; damit es
nicht Woche für Woche dieselben trifft, führt jede Allianz einen Zähler in
`ws_priority` (Migrationen `db/2026-09-01_ws_priority.sql` und
`db/2026-09-02_ws_priority_gemeinsam.sql`, Logik in `src/core/prio.js`, Reiter
„⭐ Prio" vor der Anmeldung in `src/ui/prio.js` — er hängt in **beiden** Events):

| Beim Anmeldeschluss | Zähler |
|---|---|
| stand auf `'C'` | +1 |
| hatte einen der 30 Plätze | −1, nie unter 0 |
| war gar nicht angemeldet | unverändert — die Prio gilt nächste Woche weiter |

Angezeigt wird nur, wer über 0 steht. Wer immer eingeteilt wird, kommt gar nicht
erst in die Liste.

**Der Zähler gehört seit dem 12.11.2026 allein dem Wüstensturm** (Vorgabe Ben:
den Schluchtsturm gibt es im Spiel nicht mehr). Vorher zahlten beide Events auf
dieselbe Zahl ein. Das hatte einen Preis: `c_total` speist die WS-Rotation, die
CS-Anteile standen aber in keinem Wochenstand, und bei 13 Spielern lief die Zahl
nicht mehr nachvollziehbar auseinander (Desnodus 4 statt 2). `prioVerrechnen` mit
`mode:'cs'` zählt nicht mehr, und `c_total` ist aus den WS-Wochen neu gerechnet
(`ws_anmeldestand` für die C, `ws_participation` für die Plätze). Den offenen
`counter` hat die Neuberechnung bewusst nicht angefasst — darin stecken
Korrekturen von Hand über die +/−-Knöpfe.

**Die Liste schlägt vor, sie teilt nicht ein.** Sie ändert weder Rotation noch
Aufstellung — sie steht als ⭐-Marke neben dem Namen in beiden Anmeldungen und als
sortierte Tabelle im eigenen Reiter. Das war ausdrücklich so gewollt: die Einteilung
nach dem Anmeldeschluss um 04:00 soll niemand mehr automatisch umbauen.

Vier Dinge, die zusammengehören:

- **Eigene Tabelle statt Auswertung von `ws_participation`.** Ein `'C'`-Spieler
  gehört zu keinem Team und damit zu keinem Event — es gibt keine Zeile, an die man
  ihn hängen könnte. Er bekommt deshalb bewusst **keine** Teilnahme-Zeile; sein
  Nichteinsatz steht allein im Zähler. Nebeneffekt, der so gewollt ist: er zählt in
  `reliability()` nicht als Absager.
- **Verrechnet wird erst, wenn der Kader steht und neu geladen ist**
  (`wsPrioVerrechnen` / `csPrioVerrechnen`). Vorher liefert `wsRosterGroups()` die
  Live-Vorschau statt des fixierten Kaders, und der Zähler hinge davon ab, wer gerade
  in der Anmeldung schiebt.
- **Zwei Stempel halten das idempotent**, `last_ws_date` und `last_cs_date`. Zwei
  Geräte, die gleichzeitig laden, oder ein zweites Schließen derselben Woche zählen
  nicht doppelt. Getrennt sein **müssen** sie, weil beide Anmeldeschlüsse auf
  denselben Tag fallen können — mit einer gemeinsamen Datumsspalte blockierte der
  eine den anderen, und der zweite Event zählte gar nicht. Dazu holt
  `prioVerrechnen` die Tabelle **vor** dem Rechnen frisch — gegen einen veralteten
  lokalen Stand wäre der Stempel blind. Bewusst ohne `catch`: mit einer leeren Liste
  weiterzurechnen hieße, jeden gewachsenen Zähler auf 1 zurückzusetzen. Der Preis: eine
  nach dem Schließen geänderte `'C'`-Liste wird nicht nachgetragen — dafür gibt es
  die `+`/`−`-Stepper im Reiter, und die fassen die Stempel **nicht** an.
- **Für einen Zähler, der auf 0 bleibt, wird keine Zeile angelegt.** Sonst stünde die
  halbe Allianz mit einer Null in der Tabelle.

**Zwei Zahlen, zwei Fragen.** `counter` ist die Warteschlange und fällt beim
nächsten Einsatz wieder; `c_total` (Migration `db/2026-09-03_ws_priority_gesamt.sql`)
zählt **nur hoch**. Wer abwechselnd spielt und aussetzt, steht bei `counter`
dauernd bei 0 oder 1 — dass es über Monate immer dieselben trifft, sieht man erst
an der Gesamtsumme. Die `+`/`−`-Stepper fassen `c_total` nicht an: sie rücken
jemanden in der Warteschlange, sie schreiben die Vergangenheit nicht um.

### Wie oft war wer eingeteilt

Neben den beiden C-Zählern steht die **Einsatz-Bilanz**: wie oft jemand gesetzt
(`'A'`/`'B'`) und wie oft als Ersatz (`'AE'`/`'BE'`) im Kader stand — **je Event
getrennt**, weil Wüstensturm und Schluchtsturm zwei Verpflichtungen sind. A und B
werden zusammengefasst: welches der beiden Teams jemand spielt, sagt über die
Belastung nichts aus und wechselt ohnehin wöchentlich.

**Abgeleitet, nicht gezählt.** `einsatzBilanzAlle()` in `src/core/rotation.js` liest
`ws_participation` (`substitute`, `waitlisted`) mit `ws_events.mode` in *einem*
Durchlauf über alle Zeilen. Eine abgeleitete Zahl kann nicht auseinanderlaufen und
gilt rückwirkend für alle Events, die schon in der Datenbank stehen. Für `'C'` geht
das nicht — dort gibt es keine Teilnahme-Zeile, deshalb ist `c_total` gespeichert.

Der eine Durchlauf ist Absicht: pro Spieler zu suchen wäre bei vierstellig vielen
Teilnahme-Zeilen und vierzig Spielern in jeder Tabellenzeile spürbar. Aufrufer
holen die Bilanz deshalb **einmal** und greifen dann in das Ergebnis (`wsAnmeldung`,
`bilanzKarte`).

Sichtbar an drei Stellen: als Tabelle „Einsatz-Bilanz" unter der Warteschlange (alle
aktiven Spieler), als Block „Einteilung" im Spielerprofil-Overlay, und als Zeile
„Bisher WS 5/1 · CS 2/0 · C 3" in der Wüstensturm-Anmeldung. Die Zeile trägt
bewusst **kein** `<strong>` in der Mitte: jedes Element zerschneidet den Textknoten,
und die Anzeigeschicht übersetzt je Knoten — auf Englisch stünde die Zeile sonst
halb deutsch da.

`ws_priority` gehört in `TENANT_TABLES`; `on_conflict` führt
`'alliance_id,player_name'` — eine Zeile je Spieler, `mode` gibt es nicht mehr.
`prioVerrechnen({mode})` entscheidet damit nur noch, welcher der beiden Stempel
gesetzt wird. Getestet in `tests/prioliste.spec.js`.

### Anmeldeschluss und fixierter Kader (Wüstensturm)

**Donnerstag 04:00 Ortszeit** ist Anmeldeschluss für den Wüstensturm am Freitag. Ab
dann steht der Kader fest: die eingeteilten Spieler stehen als `ws_participation`-Zeilen
(`registered=true`, `played=false`) am Freitags-Event und ändern sich nicht mehr,
egal wer danach noch an der Aufstellung schiebt.

Der Schnitt läuft **im Browser beim Laden** (`wsRosterCheck` aus `loadData`), nicht als
Serverdienst — er passiert also beim ersten Seitenaufruf nach 04:00. Nur mit
`canAccess('ws')`.

Drei Regeln, die nicht wegoptimiert werden dürfen:

- **Erst sperren, dann schreiben.** Die Sperre ist ein bedingter PATCH auf
  `ws_events.roster_locked_at` mit Filter `roster_locked_at=is.null`. Laden zwei Geräte
  gleichzeitig, bekommt genau eines eine Zeile zurück. Andersherum würden beide den
  Kader schreiben und erst danach merken, dass sie zu spät sind.
- **Ein leerer Kader wird nie fixiert.** Sonst sperrt ausgerechnet das Gerät, das die
  Einteilung noch nicht geladen hat, das Event mit null Spielern zu — dieselbe Falle
  wie beim Planungsstand.
- **Scheitert das Schreiben, wird die Sperre zurückgenommen.** Sonst stünde das Event
  als fixiert da, ohne Kader, und niemand käme mehr heran.

**Die Ergebnis-Wege dürfen den Kader nicht überschreiben.** `saveResult2` hat früher
alle Teilnahme-Zeilen des Events gelöscht und neu geschrieben, wobei `registered` aus
der *aktuellen* Aufstellung abgeleitet wurde — wer nach dem Anmeldeschluss aus der
Aufstellung flog, galt rückwirkend als nie angemeldet. Jetzt werden bestehende Zeilen
aktualisiert statt ersetzt, und bei fixiertem Kader bleibt `registered` unangetastet.
Wer nicht im Kader steht, aber Punkte hat, wird mit `registered=false` angelegt.
`ddPlayerTableHtml` füllt bei fixiertem Kader ebenfalls nicht mehr aus `getLineup()` auf.

`ws_events` hat einen Unique-Index auf `(event_date, team)`, `ws_participation` einen auf
`(event_id, player_name)`. Ohne die kamen Dubletten: `ensureWeeklyEvents` prüft nur den
lokal geladenen Stand, weshalb am 31.07. sieben Event-Paare für denselben Freitag
entstanden. Migration: `db/2026-08-07_ws_event_unique.sql`.

**Nach Schema-Änderungen `NOTIFY pgrst, 'reload schema';`** — sonst kennt PostgREST die
neue Spalte nicht und die App bekommt sie schlicht nicht geliefert.

### Aussetzen nach einem Fehlen (seit 11.09.2026)

Wer beim Wüstensturm im fixierten Kader stand und nicht gespielt hat, setzt beim
nächsten aus. `ws_aussetzen` (Migration `db/2026-09-11_ws_aussetzen.sql`, in
`TENANT_TABLES`) hält eine Zeile je Spieler und Event, **bei dem** er aussetzt —
nicht bei dem er gefehlt hat; das steht in `quelle_event_id` und weiterhin in
`ws_participation`. Eine eigene Tabelle aus demselben Grund wie die Prioliste:
für das künftige Event gibt es beim Eintragen noch keine Teilnahme-Zeile.

Geschrieben wird sie vom Ergebnis-Dienst, angezeigt als „⛔ Aussetzen" neben dem
Namen in der Wüstensturm-Anmeldung des betreffenden Freitags
(`src/core/aussetzen.js`, `ctx.aussetzen` in `anmeldeZeile`). **Die Marke schlägt
vor, sie sperrt nicht** — eingeteilt wird im Spiel, und die Knöpfe bleiben
bedienbar. Das ✕ in der Marke (nur `canAccess('ws')`) hebt sie auf, etwa wenn
sich jemand nachträglich entschuldigt hat; es löscht die Zeile, das Fehlen
bleibt in `ws_participation` stehen.

`aussetzenAufheben(mode, eventDate, name)` hat den Namen hinten, weil die
Anmeldezeile ihn an einen Aufruf-Präfix der jeweiligen Ansicht hängt
(`ctx.aussetzenAuf`). Getestet in `tests/aussetzen.spec.js`.

**Seit dem 18.09.2026 gibt es zwei Ausnahmen**, und beide gehören zusammen: ein
fester Platz übergeht die Marke (sie bleibt sichtbar, wird aber nicht
vollstreckt), und wer sich **vorher** abgemeldet hat, bekommt gar keine — er
gilt als entschuldigt. Siehe den Reiter „🧮 Verteilung" weiter oben.
