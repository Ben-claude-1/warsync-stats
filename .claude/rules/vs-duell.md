---
paths:
  - "src/ui/vs.js"
  - "src/core/vstage.js"
  - "src/ui/vstage.js"
  - "scripts/vs_service/**"
  - "scripts/routinen/**"
  - "tests/vs_*.spec.js"
  - "db/*vs_*.sql"
  - "db/*lwa_allianz*.sql"
---

# VS-Duell: Gegner und Tagespunkte

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Der VS-Gegner wird gewählt, nicht einprogrammiert (seit 13.09.2026)

Unter „VS-Duell" → „🎯" stehen zwei Auswahlfelder: erst der Server, dann die
Allianz. Vorher standen `VS_GEGNER_SERVER`/`VS_GEGNER_TAG` hart in
`src/ui/vs.js`, und jeder Gegnerwechsel — also jede Woche — war eine
Code-Änderung samt Build.

**Der eingestellte Gegner gehört der Allianz, das Stöbern dem Gerät.** Wer der
Gegner der Woche ist, ist eine gemeinsame Auskunft und liegt deshalb im
geteilten Planungsstand (`ws_planner_state`, Schlüssel `vs`, in `PLANNER_KEYS`);
setzen darf ihn nur `canAccess('ws')`. Daneben darf jeder frei in fremden
Servern und Allianzen blättern, ohne die gemeinsame Wahl zu verstellen — dieser
Blick lebt bewusst nur im Modul (`_vsBlick`) und **nicht** im `localStorage`:
ein vergessener Blick auf eine fremde Allianz stünde sonst wochenlang da und
sähe aus wie der Gegner. Ein Neuladen führt zurück auf das Eingestellte.

Ist nichts eingestellt, steht dort kein Vorgabewert — ein geratener Gegner wäre
eine Behauptung, die niemand aufgestellt hat. Der Reiter heißt dann „🎯 Gegner".

**Die Auswahlliste kommt aus der Sicht `lwa_allianz_liste`, nicht aus
`lwa_allianzen`** (Migration `db/2026-09-13_lwa_allianz_liste.sql`). In der
Tabelle steht nur, wessen Mitgliederliste jemand geholt hat, und die kostet eine
Anfrage am Kontingent je Allianz: auf dem frisch geholten #1655 war das **eine**
von 73. Eine Auswahl daraus sähe leer aus, obwohl der Kartenabruf alle Kürzel
längst kennt. Die Sicht gruppiert deshalb `lwa_spieler` nach `(server, allianz)`
— im Browser ginge das nicht, PostgREST kann kein DISTINCT und die Rohliste sind
fünfstellig viele Zeilen.

`power` und `kills` summieren dort nur über Spieler mit Mitgliederliste;
`mit_daten` sagt, auf wie vielen sie beruhen. Ist es 0, steht in der Auswahl
**„ohne Kraft/Kills"** und darunter der Befehl, der sie holt. Das ist die zweite
Hälfte der Auskunft: ohne den Hinweis sieht eine Allianz, deren Liste fehlt, aus
wie eine harmlose — dieselbe Falle wie „Stufe 0" gegen „nicht gelesen".

Nachzutragen ist damit nur noch das Kontingent-teure Stück:
`scripts/lwatlas/sync.py --server 1655 --nur-allianz cult --schreiben` holt
Karte plus **eine** Mitgliederliste (zwei Anfragen statt rund 110).

Getestet in `tests/vs_gegner.spec.js`. Der Test trägt **kein** Kürzel fest ein —
der Gegner wechselt wöchentlich, ein verdrahtetes `SDWE` wäre jeden Montag rot,
ohne dass etwas kaputt ist. Geprüft wird stattdessen, dass die Abfrage dem
folgt, was die Karte über sich behauptet, dass ein Blick nichts schreibt und
dass ohne `canAccess('ws')` kein Setzen-Knopf erscheint.

### VS: die Punkte je Tag, nicht je Woche (seit 17.09.2026)

Das Ziel ist ein **Tagesziel** — 7,2 Mio, je Tag eine eigene Aufgabe (Montag
Radar, Mittwoch Technologie …). Die Wochensumme beantwortet die Frage deshalb
nicht: 43,2 Mio können sechs ordentliche Tage sein oder zwei starke und vier
leere. `VS_TAGESZIEL` steht in `src/core/config.js` vorn, `VS_TARGET` ist daraus
abgeleitet.

Tabellen `vs_tage` und `vs_tage_lauf` (Migration `db/2026-09-17_vs_tage.sql`,
beide in `TENANT_TABLES`), Logik in `src/core/vstage.js`, Anzeige unter
„VS-Duell" → „📅 Tage" mit Wochenraster und der Zählung **je Wochentag**.

**Drei Zustände, nicht zwei.** Die Rangliste im Spiel endet bei **100 Zeilen**,
und XP33 hat genau 100 aktive Mitglieder. Ein Fehlender ist deshalb nur dann
belegt „nicht angetreten", wenn der Lauf das Listenende erreicht hat **und** die
Liste nicht voll war — beides steht in `vs_tage_lauf`. Sonst steht ein Strich,
keine Null. `nullZaehltAls()` entscheidet das an einer Stelle.

**Der laufende Tag zählt nicht mit.** Wer heute um 10 Uhr 2 Mio hat, ist noch
dabei. Maßgeblich ist die Serverzeit (UTC−2, `serverHeute()`); die
Punkte werden angezeigt, die Spalte heißt „läuft". Ohne diese Ausnahme stünde
jeden Tag die halbe Allianz auf der Mängelliste.

Getestet in `tests/vs_tage.spec.js`, gegengeprüft an beiden Stellen.

#### Der Dienst dahinter

`scripts/vs_service/run.py`: Basis → Allianzduell → „Rang" → „Tagesrang" → Haken
„Deine Allianz" → je Tagesreiter scrollen. **Ein Lauf holt die ganze Woche** —
die Reiter decken Mo–Sa ab und werden mit dem Tageswechsel Sa → So zurückgesetzt (00:00 Serverzeit = Sonntag 03:00 MEZ / 04:00 MESZ; Korrektur Ben 15.11.2026 — hier stand vorher „Sonntag um 24:00“); eine
vergangene Woche ist im Spiel nicht mehr zu sehen. Ein versäumter Sonntag kostet
sie ganz.

**Diese Liste hängt nicht** — 25 von 25 Rastungen griffen, Median 452 px
(`pruefe_scroll.py`, 17.09.2026). Der Scroll-Hänger des Wüstensturm-Dienstes
tritt hier nicht auf; jede Zeile wird rund dreimal gesehen.

**Zusammengeführt wird über den Punktwert.** Er war über 164 Rohzeilen in *allen*
50 Zeilen einstimmig, während Namen zwischen drei Lesungen schwankten und
zweistellige Ränge die erste Ziffer verloren (29 und 44 kamen beide als `4` an).
Der Rang wird aus der Punktreihenfolge abgeleitet, die gelesene Ziffer ist nur
Gegenprobe.

Fünf Fallen, jede einmal eingetreten:

- **Die Spaltenüberschrift ist keine Zeile.** „Kommandant" steht fest bei y≈506
  mitten in der Namensspalte; als Zeile gelesen bekam sie die Punktzahl der
  ersten echten Zeile und verschob jeden Rang darunter um eins.
- **Die eigene grüne Zeile bewegt sich nicht mit.** Reicht das Messfenster der
  Vorlagensuche in sie hinein, gilt jeder Schritt als Stillstand. Gelesen wird
  bis y=1880, gemessen nur bis y=1840.
- **Beim Zurückscrollen taugt der untere Streifen nicht** — er rutscht dabei aus
  dem Bild. `nach_oben` las das als „bin oben", brach nach einem Schritt ab, und
  der Lauf hielt das Ende der vorigen Liste für einen vollständigen Tag.
- **Der Haken „Deine Allianz" ist nicht dauerhaft.** Frisch geöffnet steht die
  Liste auf heute und ohne Filter. Er wird deshalb nach **jedem** Tageswechsel
  geprüft — ungefiltert stünden die Gegner mit drin.
- **Ein leerer OCR-Titel heißt „noch keine Auskunft", nicht „falscher
  Bildschirm".** Der Blick fiel mitten in die Animation. `warte_auf_titel`
  schaut mehrmals; verglichen wird ähnlich statt gleich (`allianzdull`).

**Ein Tag wird ersetzt, nicht ergänzt** (`tool.schreibe_tag` löscht erst). Sonst
blieben die Zeilen eines misslungenen Laufs daneben stehen und sähen aus wie
richtige.

**Geschrieben wird, was gefunden wurde** (seit 24.09.2026). Eine gescheiterte
Gegenprobe verwarf vorher den ganzen Tag — am 22.09.2026 waren das 96 richtig
gelesene Zeilen, weil beim Scrollen **eine** durchgefallen war. Der Tag steht
jetzt mit `vollstaendig=false` da, und daran hängen beide Sicherungen: die
Oberfläche zeigt für einen Fehlenden einen Strich statt einer Null, und
`--nur-fehlende` liest ihn beim nächsten Lauf erneut. Die Gegenprobe entscheidet
damit nur noch über `vollstaendig`. Verweigert wird allein, was den vorhandenen
Stand **verschlechtern** würde (`lauf.schreiben_erlaubt`, geprüft in
`scripts/vs_service/pruefe_schreibregel.py`) — sonst ersetzte ein halb gelesener
Lauf einen guten, und das fiele niemandem auf. `--erzwingen` heißt jetzt genau
das und nicht mehr „trotz Gegenprobe".

**Die Schrittweite ist gemessen: 904 px, nicht mehr.** Über drei volle Tage aus
den gespeicherten Bildern nachgerechnet (jedes n-te Bild = n-fache Schrittweite):
bei 904 px (3,6 Zeilen) wird jede Zeile gefunden, bei 1356 px (5,4 Zeilen) fehlen
**sechs Spieler** — an allen drei Tagen gleich. Ins Fenster passen 5,1 Zeilen,
oberste und unterste sind angeschnitten und liefern keine Punktzahl; vollständig
lesbar sind rund **vier**. Gefahren wird das als zwei Rastungen in einer Geste
(`punkte` 24 × 41 px), nicht als eine größere — 41 px je Punkt erzeugt BlueStacks'
Mausrad selbst.

**Periodisch laeuft er ueber den Hub** (seit 17.09.2026). Im Portal unter
„Routinen" steht die Gruppe **WarSync** mit der Routine „VS-Tagespunkte lesen"
(cron `0 5 * * 2-6` und Sonntag `40 2 * * 0`, montags nicht — seit 15.11.2026). Dazwischen sitzt `scripts/routinen/starter.py` als eigener
Dienst (LaunchAgent `com.onemann.warsync-routinen`, `127.0.0.1:8793`): die
Routinen kennen als allgemeine Aktion nur `http`, und die bricht nach zehn
Sekunden ab — der Scan braucht zwanzig Minuten. Der Starter antwortet deshalb
sofort und loest den Lauf von sich ab. **Positivliste statt freiem Befehl**, nur
auf `127.0.0.1` gebunden. Ein fertiger Lauf wird in einem Faden abgeholt, sonst
bliebe er Zombie und der naechste Start bekaeme fuer immer eine 409.
**Je Lauf ein eigenes Protokoll** unter `routinen/<name>/laeufe/<zeit>.log`
(`letzter_lauf.log` ist der Symlink darauf) — das überschriebene Einzelprotokoll
hat am 12.10.2026 die Ursache von sechs Ausfallnächten gekostet.

**BlueStacks wird vor jedem Lauf neu gestartet, auch wenn es läuft** (Vorgabe
Ben, 12.10.2026): `bluestacks_start.sh neu` bzw. `Geraet.starten(neu=True)`.
Eine lange laufende Instanz liefert keine brauchbaren Daten mehr — vom 08. bis
12.10. stand die Rangliste jede Nacht auf **„Wird geladen"**, und der Lauf hielt
das für ein Listenende: vier Scrollschritte ins Leere, „98 Kadermitglieder nicht
angetreten", Rückgabe 0. Die Woche vom 05.–10.10. ist dadurch verloren, denn die
Tagesreiter werden Sonntag zurückgesetzt. Drei Schranken dagegen:
`liste.laedt_noch` (gemessen: 22 von 22 erkannt, 0 Fehlalarme,
`pruefe_laden.py`), **null Zeilen gelten nie als Tag**, und ein Lauf ohne eine
einzige Zeile endet mit **Code 1** statt „ok". Die volle Begründung steht in
[`docs/themen/vs-duell.md`](docs/themen/vs-duell.md).

**Die Tagesliste ist der schärfste Kaderabgleich, den es gibt.** Sie zeigt alle
Mitglieder, und die Allianz hat genau 100 Plätze. Am 17.09.2026 fiel so eine
Umbenennung auf: `bonrow` stand in der Liste und in keinem Kader, genau ein
Kadername (`notCraidenAnymore`, davor `CraideN`) in keiner Liste — bei voller
100er-Liste ist das ein Beweis, keine Vermutung. **`apdRename` fasste dabei nicht
alle Tabellen an**: `ws_priority`, `ws_aussetzen` und `vs_tage` fehlten in der
Liste und wären als Waisen zurückgeblieben.
