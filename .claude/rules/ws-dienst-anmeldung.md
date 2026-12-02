---
paths:
  - "scripts/ws_service/**"
  - "scripts/touch_aufnahme.py"
  - "scripts/tap_recorder.py"
  - "scripts/bluestacks_start.sh"
---

# Dienst: Anmeldung aus dem Spiel übernehmen

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Dienst: Anmeldung aus dem Spiel übernehmen

`scripts/ws_service/` liest die Wüstensturm-Anmeldung direkt aus Last War (über
BlueStacks und ADB) und schreibt sie als `teamAssign` in den Planungsstand. Damit
entfällt das Abtippen der Liste, an dem vorher jede Woche eine halbe Stunde hing.

```
.venv/bin/python -m scripts.ws_service.run              # nur lesen, Bericht
.venv/bin/python -m scripts.ws_service.run --schreiben  # und ins Tool übernehmen
.venv/bin/python -m scripts.ws_service.run --pruefen    # zeigt, was im Bild erkannt wird
```

Der Weg: Hauptkarte → Events → Reiter „Wüstensturm" → „Teilnehmer auswählen" →
die Liste durchscrollen. Berichte und Sicherungen liegen unter
`~/.local/state/warsync/ws_service/`.

**Jeder Lauf legt Beweisbilder ab** (seit 24.09.2026, `belege.py`): je Spieler der
Streifen, aus dem sein Wert gelesen wurde — Zeit-Balken mit Uhrzeit, Name,
Heldenkraft, beide Badge-Felder —, abgelegt als `<Spielername>.png` samt
`index.json` und `uebersicht.html`. Damit ist eine Rückfrage („ich war doch
angemeldet") zu beantworten, statt eine Zahl behaupten zu müssen.

Geschnitten wird **in** `roster.durchlauf`, also aus demselben Bild und im selben
Augenblick wie die Lesung: ein später nachgestellter Screenshot wäre kein Beleg,
weil R4 und R5 die Zuordnung jederzeit umstellen dürfen. Je **Balkenfarbe** ein
Ausschnitt, nicht je gesehener Zeile — dieselbe Zeile viermal sieht viermal gleich
aus, zwei Farben sind dagegen zwei Aussagen (Doppelmelder). Die Belege laufen immer
mit, nicht auf Wunsch: ein Schalter hieße, dass sie ausgerechnet bei dem Lauf
fehlen, nach dem jemand fragt.

**Der Scroll-Lauf kann „nicht angemeldet" nicht belegen** — er ankert am
Zeit-Balken und sieht nur die Angemeldeten. Dafür gibt es
`scripts/ws_service/suchlauf.py` (seit 24.09.2026 im Repo, vorher ein Skript im
State-Ordner, das seine Bilder überschrieb): er schlägt jeden Kadernamen einzeln im
Suchfeld nach und sieht die Zeile in beiden Fällen. Geschrieben wird dort
**ersetzend** und nur über den ganzen Kader.

**Getippt wird die Schreibweise des Spiels, nicht der Kadername** (seit
30.09.2026, `suchnamen.json`, geladen von `match.suchname`). Das Suchfeld sucht
wörtlich: `Ben_the_men` heißt im Spiel `Ben the men` und lieferte deshalb am
29.09.2026 als einziger von 97 Namen **gar keine Zeile** — was wie „nicht
angemeldet" aussieht und keines ist. Der Kader wird dafür nicht angeglichen; der
Name im Werkzeug ist richtig, und die Umbenennung wäre eine Änderung an
dreizehn Tabellen, um ein Leerzeichen zu treffen. **Es ist ausdrücklich eine
zweite Datei neben `aliase.json`**, weil die beiden in entgegengesetzte
Richtungen zeigen: dort stehen Fehllesungen (`XAZANHZ` für `ΧΑΣΑΠΗΣ`), also
Namen, die im Spiel niemand trägt — ins Suchfeld getippt suchen sie einen
Spieler, den es nicht gibt.

Gemessen in `scripts/ws_service/pruefe_belege.py` — 40 von 40 Tafeln zeigen die
richtige Zeile, gegengeprüft mit `--gegenprobe` (Schnitt um 320 px verschoben:
17 falsch). Details in [`docs/themen/ws-dienst-anmeldung.md`](docs/themen/ws-dienst-anmeldung.md).

**Was eine Zeile bedeutet.** Wer sich angemeldet hat, trägt über seiner Zeile
einen farbigen Balken mit der gewählten Uhrzeit; wer nicht, hat keinen. Rechts
stehen zwei Felder — links „gesetzt", rechts „Ersatz", genau unter den Zählern
👤x und 👤↺ der Kopfzeile. Daraus folgen die fünf Werte: Badge links = `A`/`B`,
Badge rechts = `AE`/`BE`, Balken ohne Badge = `C`, **kein Balken = gar nicht
angemeldet**. Für den Letzten wird nichts geschrieben — auch kein leerer Wert.
Ein `null` wäre eine Aussage, die niemand getroffen hat.

**Im Badge steht der Buchstabe des Teams, und der schlägt den Balken** (seit
16.09.2026, `roster.team_abzeichen`). Vorher kam das Team aus der Farbe des
Balkens über der Zeile. Über die 220 Bilder eines von Hand gescrollten
Mitschnitts gemessen (`pruefe_team_abzeichen.py`): **219 von 219** belegten
Feldern gelesen, 212 wie der Balken, 7 dagegen — und die sieben haben zwei
verschiedene Ursachen:

- **Wer sich für beide Zeiten meldet, hat zwei Balken.** Dieselbe Zeile
  (`ZephyrusXI`, 150,8M) stand in `bild_009` unter einem grünen „09:00 ~ 09:30"
  und in `bild_010` unter einem orangen „18:00 ~ 18:30"; das Abzeichen war
  beide Male ein `A`. Das ist **kein Fehler und kein Flackern der Anzeige**: die
  Anmeldung erlaubt beide Uhrzeiten, und die Liste zeigt sie abwechselnd. Über
  den Mitschnitt gemessen betrifft es 2 von 84 Namen (`ZephyrusXI`,
  `Mammon90`) — das Abzeichen blieb bei beiden über alle Bilder dasselbe.
  **Die Auskunft ist wertvoll, nicht störend:** wer beide Farben zeigt, ließe
  sich in beiden Teams einplanen.
- **Balken und Abzeichen sagen nicht dasselbe.** Bei `Puwe` steht in **allen**
  drei Bildern ein oranger Balken über einem `A`-Abzeichen. Das ist kein
  Fehler: Der Balken nennt die Zeit, für die sich jemand gemeldet hat, das
  Abzeichen das Team, in das er eingeteilt **ist**. Beides kann auseinandergehen
  — und für `teamAssign` zählt die Einteilung.

Über fünf Spieler führte die Balkenfarbe zu widersprüchlichen Werten, die die
Gegenprobe scheitern ließen; mit dem Abzeichen blieb genau einer übrig.

Gelesen wird der Buchstabe als **Bild, nicht als Text** — Tesseract und die
Texterkennung von macOS liefern bei diesem verzierten Einzelzeichen meist gar
nichts (`A` in 4 von 10 Fällen, `B` nie). Der Vorlagenabgleich
(`scripts/ws_service/vorlagen/team_a.png`, `team_b.png`) trennt beide dagegen
sauber: der richtige Buchstabe kommt auf 0,96–1,00, der falsche auf 0,59–0,68.
Wer ohne Platz ist, hat kein Abzeichen — für ihn bleibt es beim Balken.

Welche Uhrzeit welches Team ist, kommt aus `wsTime` im Planungsstand, nicht aus
dem Code: die Zeiten sind je Team umstellbar (`WS_ZEITEN`) und wechseln.

**Wer beide Zeiten gemeldet hat, steht im Bericht** (seit 16.09.2026,
`match.beide_zeiten`). Das Abzeichen sagt, in welchem Team jemand *ist*; der
Balken, für welche Zeiten er *könnte*. Beim Nachrücken ist die zweite Auskunft
die nützlichere, und sie fiel vorher weg: `zu_werten` wertete den Balken nur
aus, wo kein Abzeichen stand — also bei niemandem, der einen Platz hat. Heute
wird er immer gelesen und je Spieler über alle seine Zeilen gesammelt
(`balken_teams`). Im Mitschnitt vom 16.09. sind das 2 von 69 (`Mammon90`,
`ZephyrusXI`). **Ein Name, der dort fehlt, heißt „nicht gesehen", nicht „nur
eine Zeit"** — wer nur in einem Bild stand, kann den Wechsel gar nicht gezeigt
haben; die Zahl der Zeilen steht deshalb daneben.

**Bei Streit zwischen Farbe und Uhrzeit gewinnt die Farbe.** Bis dahin war es
umgekehrt, und das war falsch herum: über die 242 Zeilen des Mitschnitts wurden
überhaupt nur **26 Uhrzeiten** gelesen, und **4 davon falsch** — jede drehte
das Team. Die Erkennung macht aus `18:00` ein `13:00`, und das ist ausgerechnet
die *lokale* Zeit des anderen Teams; bei `NuSReT` und `Little Kong` steht im
Bild nachweislich `Serverzeit: … 18:00 ~ 18:30` über einem orangen Balken. Die
Uhrzeit bleibt trotzdem stehen — nur eine Stufe höher: über **alle** Zeilen
gemittelt sagt sie überhaupt erst, was die Farbe bedeutet. Gemessen in
`pruefe_balken_zeit.py`.

**Grün gehört dem Blatt, nicht dem Team** (seit 17.09.2026, `roster.farb_teams`).
Im Code stand fest `{"gruen": "A", "orange": "B"}`, und das ist widerlegt: grün
sind die, die sich für die Zeit des **gerade gescannten Blatts** gemeldet haben.
Über zwei Mitschnitte desselben Tages — 12:45 Uhr auf Blatt A (grün = 09:00 = A,
16×), 23:37 Uhr auf Blatt B (grün = 18:00/18:30 = B, 23×).

Betroffen sind nur Zeilen **ohne** Abzeichen, denn das Abzeichen schlägt den
Balken — also ausgerechnet die Ausgeschlossenen, bei denen `AC`/`BC` die ganze
Auskunft ist: im Lauf vom 23:37 landeten `Carmen0804` und `Naruto1284` auf `AC`
statt `BC`, `Stalker24601` umgekehrt. Quelle ist deshalb das gescannte Blatt
(`run.py` aus der Kampfzeit, `mitlesen.py` aus `--team`), und beide bestimmen es
jetzt **vor** der Farbzuordnung. Die gelesenen Uhrzeiten sind die Gegenprobe;
widersprechen sie der Mehrheit nach, wird das gemeldet.

**Auch die Blatt-Erkennung im Mitschnitt hing daran** — sie nahm die Mehrheit der
Farben und zeigte damit in *beiden* Mitschnitten auf das falsche Blatt: die
Zeilen des anderen Teams stehen ebenso in der Liste. `pruefe_team_abzeichen.py`
nimmt das Blatt als zweites Argument; ohne den Nachzug maß es über einen
B-Mitschnitt 163 Scheinabweichungen — eine Messung, die ihre eigene Annahme misst.

**Jeder Zähler der Gegenprobe wird für sich geprüft** (`roster.zaehler_pruefen`).
War einer der beiden unlesbar, fiel vorher die **ganze** Gegenprobe aus; am
17.09.2026 blieb der Ersatz-Zähler von R3 offen, und damit verschwand auch der
Vergleich der Gesetzten, der dagestanden hätte („gefunden 19, Spiel sagt 20").
Fehlt die Aufschlüsselung je Rang, springt die Zahl über der Liste ein — sie sagt
nur, *dass* etwas fehlt, statt *wo*, liest sich dafür aber zuverlässiger. In der
Meldung steht, woher der Sollwert kam.

**Die Heldenkraft wird beim Scan gleich mit gepflegt** (seit 15.09.2026,
`tool.schreibe_heldenkraft`). Neben jedem Namen in der Anmeldeliste steht die
Heldenkraft — dieselbe Zahl, die `match.py` ohnehin zum Zuordnen der Namen
gegen den Kader liest —, vorher fiel sie nach dem Scan unter den Tisch und
musste weiterhin von Hand im Profil eingetragen werden. Geschrieben wird wie
eine manuelle Eingabe: erst `ws_players.hero_power`, dann eine Momentaufnahme
nach `ws_player_history` (`changed_by='ws_service'`), analog zu
`savePlayerHistory()` in `src/ui/allianz.js`.

Drei Dinge dabei:

- **Läuft auch dann, wenn die Teilnehmerliste selbst verworfen wird.** Eine
  unvollständig gescannte Liste (siehe Scroll-Hänger unten) sagt nichts darüber
  aus, ob die einzelnen gelesenen Zeilen falsch wären — die Gegenprobe der
  Teilnehmerliste ist deshalb keine Bedingung für die Heldenkraft.
- **Nur sichere Namenstreffer.** Geschrieben wird ausschließlich aus
  `erg["treffer"]` (`match.zuordnen`) — eine unsichere Zeile („offen") darf
  nicht die Heldenkraft eines falschen Spielers überschreiben.
- **Unveränderte Werte werden übersprungen.** Sonst wüchse `ws_player_history`
  bei jedem Wochenlauf um eine Zeile je Spieler, auch wenn sich nichts getan
  hat.

**Text wird gelesen, Zustand wird gemessen.** Namen liest Tesseract nicht
buchstabengetreu — aus `IIBlackJackII` wird `IBlackJackli`. Das reicht, weil der
Name anschließend gegen den Kader in `ws_players` abgeglichen wird (`match.py`,
normalisiert wie beim T1-Import: ohne Leerzeichen, ohne Diakritika,
kleingeschrieben). Woran die Auswertung wirklich hängt, wird deshalb **nicht**
aus Text gewonnen: ob ein Badge da ist, entscheidet der Blau-Rot-Abstand der
Pixel (Badge ≈ +56, leeres Feld ≈ −2), und welches Team darin steht, der
Vorlagenabgleich auf dem Buchstaben. Bleibt ein Name unsicher, wird er
**gemeldet statt geraten** — lieber eine Lücke im Bericht als ein Wert beim
Falschen.

**Bekannte Fehllesungen stehen in `aliase.json`, nicht im Kader.** Wo zwischen
Bild und Kader kein gemeinsames Zeichen steht, hilft kein Ähnlichkeitswert:
`ΧΑΣΑΠΗΣ` kommt als `XAZANHZ` an, das Kapitälchen-Unicode `ꜱɪɴɴᴇʀ` als
`SINNER`. Die Datei ordnet dem **Kadernamen** seine Lesarten zu und hängt sie
als zusätzliche Schreibweise in dieselbe Ähnlichkeitsprüfung — damit trifft
auch eine leicht abweichende Lesung. Den Kader an die OCR anzupassen wäre der
falsche Weg: die Namen im Tool sind richtig, und mit dem echten Namen verlöre
man die Anzeige und jeden späteren Abgleich.

**Dieselbe Lesart darf nur einmal vergeben werden.** Der Rest-Durchlauf in
`match.py` streicht jeden getroffenen Kadernamen aus dem Kandidatenkreis. Steht
dieselbe Zeile im nächsten Bild noch einmal da, ist ihr eigener Name dadurch
schon weg — und sie bekommt zwangsläufig einen **anderen**: am 16.09.2026 wurde
`'JG ASTRID OG'` (116,7M) einmal `ʚɞ ASTRID ʚɞ` (0,60) und einmal `Stargreg`
(0,44 bei 1,4 % Kraftabstand). Aus 20 gesetzten Spielern wurden so 21, und die
Gegenprobe fiel durch — ausgerechnet an einem Lauf, der die Liste vollständig
gesehen hatte. Beide Durchläufe merken sich deshalb, welche Lesart sie schon
vergeben haben.

**Verglichen wurde dafür die wörtliche Lesart, und genau daran lief es am
17.09.2026 erneut vorbei.** Dieselbe Ersatz-Zeile kam in vier Bildern als
`'JG ASTRID 3g'`, `'DG ASTRID 3G'`, `'JG ASTRID JG'` und `'JG ASTRID 9G'` an; der
Wortvergleich sah vier verschiedene Dinge, `Stargreg` stand wieder da, und die
Ersatzbank hatte 11 von 10 Plätzen. **Eine Zeile ist nicht ihr Text**
(`match._dieselbe_zeile`): wiedererkannt wird sie an Kraftzahl, Platz und
Abzeichen **und** der Ähnlichkeit der beiden Lesungen (0,75 — `dgastrid3g` gegen
`jgastrid3g` kommt auf 0,90). Die Kraft allein reicht nicht: bei einer
Nachkommastelle sind Doppelungen im Kader zu erwarten. Gefaltet wird **vor** dem
Rest-Durchlauf, angetreten ist die häufigste Lesung — eine Zeile, ein Versuch.

**Im selben Bild entscheidet die Lage statt des Textes.** Beim Scrollen zeichnet
die Liste neu, und ein Bild trifft sie gelegentlich mittendrin: derselbe Kopf
wird zweimal gefunden, ein paar Dutzend Pixel versetzt, und die zweite Lesung
fällt entsprechend aus — `ღ SWORD ღ` stand einmal als `'n3 SWORD n'` und 39 px
darüber als `'JOOパンセーとン'`. Zwei *verschiedene* Zeilen liegen in einem Bild
immer eine ganze Zeilenhöhe auseinander (`ZEILE_MIN_ABSTAND_PX` 150, Zeilenhöhe
rund 210). Ein fehlendes Abzeichen steht dem nicht entgegen — `None` heißt „nicht
gelesen", nicht „anderes Team" —, und der **Wert** kommt dann von der sicheren
Lesung: dieselben Pixel, einmal besser und einmal schlechter gemessen.

Fünf Dinge, die nicht wegoptimiert werden dürfen:

- **Die Geste ist es nicht — hier ist jede Erklärung gestorben, die eine war.**
  Sechs Anläufe, jeder einzeln gemessen, jeder widerlegt. Wer hier eine siebte
  Geste bauen will, baut die siebte vergebliche:

  | Erklärung | Status |
  |---|---|
  | Strecke zu kurz (150 px) | widerlegt — Bens Züge waren kürzer und gingen durch |
  | zu langsam ziehen (2000 ms) | widerlegt — Bens Hand zieht mit 244 px/s und wird angenommen |
  | zu schnell / S-Taste nachbilden (2329 px/s) | **widerlegt — Ben hat es am 16.09.2026 gegengeprüft: hilft nicht** |
  | fehlender Tipp vor dem Wisch | widerlegt — löste echte Hänger nicht |
  | 500 ms am Endpunkt halten (`halten_s`) | widerlegt — Lauf 6 war der schlechteste der Nacht |
  | Langdruck löst einen Dialog aus | widerlegt — löst nachweislich nichts aus |

  **Die Gemeinsamkeit aller Messungen: während eines Hängers kommt _keine_
  Geste an — jede misst 0 px.** Die App lebt weiter (der übrige Bildschirm
  bewegt sich), nur die Liste nimmt nichts mehr an. Es ist also gar keine Frage
  der Geste, und deshalb konnte keine Geste es lösen.

  **Was übrig bleibt, stand seit dem 02.09.2026 in `device.py`** und wurde eine
  ganze Nacht lang umarbeitet statt gelesen: *„Last War blockiert beim Scrollen
  in unbekanntes Listenterrain kurz selbst. Dagegen hilft nur Zeit, keine
  ausgefeiltere Nachbildung."* Der einzige Hänger, der sich von allein löste,
  tat das nach **47 Sekunden** — beim sechsten Versuch, dem mit der längsten
  Pause. Und jeder Eingriff von Ben hat vor allem Zeit gekostet.

  **Die Eingriffskurve ist der klarste Beleg** (Touch-Mitschnitt vom
  16.09.2026; **Mehrfinger-Gesten kann der Dienst gar nicht erzeugen**, sie sind
  damit ein harter Nachweis für eine Hand am Trackpad):

  | Lauf | Hand-Gesten | zugeordnet |
  |---|---|---|
  | 3b (00:46) | 2 | 63 |
  | 4 (01:11) | 5 | 52 |
  | 5 (01:22) | 3 | 55 |
  | 6 (01:36) | **0** | 36 |
  | 7 (01:51) | **0** | 15 |
  | 8 (10:13) | **0**, frisches Spiel | 16 |

  Mit Eingriff 52–63, ohne 15–36. Es ist **keine** Zeitkurve — eine
  „Verfall durch Laufzeit"-Hypothese fiel mit Lauf 8, einem eben gestarteten
  Spiel. **Der Scanner kommt ohne Bens Hand nicht durch die Liste.** Der
  pragmatische Weg ist deshalb `mitschreiben.py` (siehe unten): ein Mensch
  scrollt, der Rechner schaut zu — 68 zugeordnete Spieler gegen 16.

  Aktuelle Gegenmaßnahme: `pause_nach_s` 0,9 → **2,5 s** nach *jedem* Schritt,
  nicht erst beim Hänger — die Pause soll verhindern, dass er entsteht, statt
  ihn hinterher aufbrechen zu wollen (Begründung als `_kommentar_pause` in
  `config.json`). **Nächster ehrlicher Schritt:** den Mitschnitt einer echten
  Hand-Geste **roh nachspielen**, Ereignis für Ereignis über `sendevent`. Sechs
  Nachbauten sind gescheitert; die Aufnahme enthält das Original.

  **Der zweite Hebel ist unabhängig vom Hänger und größer: Redundanz.** 42 von
  65 Zeilen werden nur **einmal** gesehen — ein Lesefehler ist sofort ein
  verlorener Spieler. Bei ~280 px statt 451 px Schrittweite sieht der Scan jede
  Zeile dreimal und kann die häufigste Lesung nehmen.

  **Die Sorge ums Nachschleudern ist gemessen und unbegründet.** Über den
  Mitschnitt per Vorlagenabgleich verfolgt, verschiebt eine S-Tasten-Geste den
  Inhalt um median 238 und höchstens 513 Pixel — bei 850 Pixeln Fensterhöhe.
  Es kann keine Zeile durchfallen. Die Zahl gehört bei jeder Änderung an der
  Geste nachgemessen: **Bewegung < Fensterhöhe** ist die Bedingung, nicht
  Langsamkeit.

  **`adb shell input keyevent 47` hilft nicht.** Die Tastenbelegung sitzt in
  BlueStacks auf dem Mac, nicht in Android; ein über ADB eingespeister
  Tastendruck läuft daran vorbei und bewirkt nichts. Nachzubilden wäre die
  Geste, nicht der Tastendruck — was nach obiger Tabelle allerdings nichts
  bringt.
- **Sechs stehende Bilder, nicht drei, bevor „Listenende" gilt.** Auch mit der
  richtigen Geste hakt die Liste gelegentlich. Ein zusätzlicher Anlauf kostet
  Sekunden, ein zu früher Abbruch den ganzen Lauf — und er sieht hinterher aus
  wie ein vollständiger Scan. Angesetzt wird bei jedem Versuch anders (andere
  Spalte, etwas längere Strecke, mehr Zeit).
- **Der aktive Reiter trägt kein Wort, sondern ein Bild.** Wer das Blatt über
  den Reitertext sucht, findet das bereits geöffnete nie und schiebt den
  Streifen bis zum Anschlag. Geprüft wird deshalb der **Blatt-Titel**
  („Wüstensturm" oben links im Fenster), der Reitertext dient nur zum Finden.
  Wie viele Reiter es gibt, hängt an den laufenden Events — feste Koordinaten
  treffen dort früher oder später den falschen.
- **Jede Rang-Gruppe wird genau einmal aufgeklappt.** Gemerkt wird sie am
  OCR-Text ihres Balkens, der sich beim Scrollen nicht ändert. Ohne dieses
  Gedächtnis tippt derselbe Balken im nächsten Bild erneut — und klappt zu.
- **Zwei Gegenproben, und beide müssen aufgehen.** Die Zähler der Rang-Kopfzeilen
  (R4: 👤x 7) werden gegen das Gefundene gehalten — je Rang, damit ein Fehler
  auch zeigt, *wo* er sitzt. Ihre Summe wiederum muss die Gesamtzahl über der
  Liste treffen; sonst wurde eine ganze Rang-Gruppe übersprungen, was den
  Einzelzählern allein nicht auffällt. Passt etwas nicht, wird **nicht
  geschrieben** — eine halb gelesene Liste ist schlimmer als gar keine, weil sie
  plausibel aussieht. `--erzwingen` ist für Notfälle da.
- **Eine Zahl, die sich geändert hat, ist kein Fehler.** In der Anmeldephase
  dürfen R4 und R5 die Zuordnung jederzeit umstellen; zwischen zwei Läufen kann
  aus „20/20 gesetzt" ein „15/20" werden, ohne dass am Scan etwas falsch war.
  Der Dienst liest einen Zustand, keine Wahrheit auf Dauer — deshalb trägt jeder
  Bericht seinen Zeitstempel und die Restzeit bis zum Anmeldeschluss.
- **Rang-Balken werden über den Pixelanteil erkannt, nicht über den
  Zeilenmittelwert.** Symbole und Zahlen brechen den Balken in der Mitte auf; im
  Mittelwert zerfällt er dort in zwei dünne Ränder, die durch jede Mindesthöhe
  fallen. Nach Anteil gemessen liegt er durchgehend bei 0,6…1,0, Spielerzeilen
  bei 0,0. Die Zähler selbst sind weiß auf hellem Flieder und erst nach
  Umkehrung lesbar — und nur mit `--psm 6`, weil die Einzelzeichen-Modi die Null
  durchfallen lassen.
- **Ohne `--schreiben` passiert nichts.** Der Lauf dauert zehn bis zwanzig
  Minuten; ein Fehlgriff wäre die Aufstellung einer ganzen Woche. Vor dem
  Schreiben legt der Dienst eine Sicherung des bisherigen Planungsstands ab und
  zieht `savedAt` mit — sonst hält ein offener Browser-Tab seinen älteren Stand
  für den neueren und schreibt ihn zurück.

Nach dem Anmeldeschluss (Donnerstag 04:00) gibt es „Teilnehmer auswählen" nicht
mehr, sondern rechts „Teilnehmer" mit den 30 Eingeteilten. Der Dienst erkennt
das am fehlenden Knopf im unteren Streifen und bricht mit `AnmeldungGeschlossen`
ab, statt irgendwohin zu tippen.

**Die Einteilung ist danach trotzdem lesbar** (seit 25.09.2026): `--offen`
navigiert nicht, sondern liest den Dialog, der auf dem Schirm steht; `--truppe
A|B|ALLE` schaltet über das Auswahlfeld **im** Dialog zwischen den beiden
Teilnehmerlisten. **Diese Fassung des Dialogs sitzt 195 px höher** — das
Auswahlfeld schiebt alles darunter hoch, und das ist dreimal einzeln
aufgefallen (Zähler-Block, Suchfeld, Listenfenster). Gemessen wird der Versatz
deshalb einmal am Zähler-Block (`navigate.dialog_versatz`, **vor**
`liste_offen`), `list_view` und `dialog_header` ziehen mit. Den Anker wählt
`durchlauf` selbst: fehlen die Zeit-Balken, ankert es am Trennstreifen
(`ohne_balken`). Geschrieben wird **zusammengeführt** — wer nicht gesehen wurde,
behält sein `AC`/`BC`.

**Ab dann fehlen auch die Zeit-Balken — und mit ihnen die Anmeldung** (seit
17.09.2026). Die Abzeichen bleiben lesbar, `AC`/`BC` nicht: wer aussortiert
wurde, ist danach von jemandem, der sich nie gemeldet hat, nicht mehr zu
unterscheiden. **Der Scan muss deshalb vor Donnerstag 04:00 laufen.** Am
17.09. um 12:00 fand der Mitschnitt über 66 Bilder 0 Zeilen; das sah aus wie
der Renderfehler vom 09.09., blieb aber nach `am force-stop` und Neustart so.
Daneben stand statt „Kampftag: … 13:00 ~ 13:30" ein „Schlacht beginnt in".

Gelesen wird die Liste in diesem Zustand über einen zweiten Anker
(`roster.zeilenkoepfe`, Schalter `--ohne-balken`): den 28 px hohen beigen
**Trennstreifen zwischen zwei Zeilenkarten**, gemessen in der leeren rechten
Spalte, Zeilenabstand 320 px. Rot über Blau trennt ihn von den fliederfarbenen
Rang-Balken, die Helligkeit vom Weiß der Karte. Als Kennung liefert er `None`
statt einer geratenen Farbe — die Auskunft ist weg, nicht verschoben.

Das Suchfenster des Team-Abzeichens muss beide Anker aushalten: mit Balken
sitzt es bei `dy` 60, am Trennstreifen bei 93. Mit dem alten Fenster
(+45…+185) fiel der untere Rand der 110 px hohen Vorlage heraus und der
Abgleich brach von 0,99 auf 0,35 ein — beide Buchstaben gleich schlecht, also
`None`. Seit +215 werden über `lauf10` **176 statt 170** Abzeichen gelesen.

**Der Stand nach dem Zusammenführen wird noch einmal geprüft**
(`roster.bestand_pruefen`). `zaehler_pruefen` misst den Fund; was hinterher im
Werkzeug steht, ist etwas anderes, denn die Zusammenführung löscht nie. Wer
aussortiert wurde und dessen Zeile ein Lauf nicht gesehen hat, bliebe sonst
still auf seinem alten `A` — aus 20 gesetzten würden 21. Gemeldet wird
namentlich, wessen Wert *nicht* aus diesem Lauf stammt; korrigiert wird
nichts, denn über eine ungesehene Zeile weiß der Lauf nichts.

`scripts/ws_service/hin_zur_liste.py` navigiert zur Liste und sagt, ob die
Balken da sind — bevor jemand zehn Minuten von Hand scrollt.

Alle Koordinaten in `config.json` gelten für **2560×2560** — die Auflösung, die
`scripts/bluestacks_start.sh` setzt. Der `wm size`-Override überlebt keinen
Neustart der Instanz; deshalb prüft der Dienst die Auflösung beim Start und
bricht ab, statt ins Leere zu tippen.

### Von Hand scrollen, mitschreiben, hinterher auswerten (seit 16.09.2026)

Solange der Dienst nicht allein durch die Liste kommt, gibt es den Weg daneben:
ein Mensch scrollt, der Rechner schaut nur zu.

```
.venv/bin/python -u -m scripts.ws_service.mitschreiben --name lauf9
.venv/bin/python -m scripts.ws_service.mitschreiben --auswerten <ordner> --team A
.venv/bin/python -m scripts.ws_service.mitschreiben --auswerten <ordner> --nur-rechnen --schreiben
```

`mitschreiben.py` tippt und wischt **nichts** — nur `screencap`, und abgelegt
wird jedes Bild, in dem sich etwas geändert hat. `mitlesen.py` liest hinterher
mit **denselben** Funktionen wie der Dienst (`roster.zeitkoepfe`,
`roster.zeile_lesen`), dieselben Gegenproben gelten. Das Trennen ist der Punkt:
Sammeln muss Schritt halten (0,7 s je Bild), Lesen kostet je Zeile eine
Texterkennung. `--nur-rechnen` rechnet aus `roh.json` neu, ohne die Bilder
wieder durch die Erkennung zu schicken — eine Änderung am Abgleich ist damit in
Sekunden gemessen statt in Minuten.

Der erste Lauf am 16.09.2026: 220 Bilder, 242 Rohzeilen, **68 Spieler
zugeordnet**, Gegenprobe `20/20` gesetzt. Zum Vergleich der maschinelle Lauf
desselben Vormittags: 30 Zeilen, 16 zugeordnet, bei `R3 14/82` steckengeblieben.

**Was der Mitschnitt über den Hänger sagt.** Parallel lief
`scripts/touch_aufnahme.py`. Von Bens 76 Wischen gingen **50 über 450 px, und
davon wurde kein einziger abgewiesen** (46 voll, 4 halb). Wirkungslos blieben
nur kurze Wische und Tipps — die ignoriert eine Scrollliste ohnehin. Auch kein
einziger Fremdeingriff: von 129 gemessenen Bewegungen hatte **jede** eine Geste
davor, Rücksprünge gab es keine.

Damit fällt die Tempo-Erklärung: Bens Hand zieht mit **244 px/s** (Median
610 px in 2221 ms, 72 Stützpunkte) — fast genau das Tempo, das der Dienst als
„zu langsam" verworfen hatte —, und die Liste nimmt es an. Der Dienst ahmt
seit dem 02.09.2026 die S-Taste nach (2329 px/s) und bleibt trotzdem hängen.
Der Unterschied liegt also nicht im Tempo, sondern darin, dass die Geste
synthetisch ist. Was Bens Pfad zusätzlich zeigt und kein Nachbau bisher hatte:
Finger aufsetzen, **eine halbe Sekunde ruhig liegen lassen**, ziehen, am Ende
**noch eine Sekunde halten**, erst dann loslassen.

### Touch-Mitschnitt: vormachen statt beschreiben

`scripts/touch_aufnahme.py` schneidet mit, wo jemand in BlueStacks tippt und
wischt — Grundlage, um einen Ablauf als Skript nachzubauen. Je Geste eine
Zeile in `gesten.jsonl` plus ein Bildschirmfoto beim Aufsetzen des Fingers;
Ablage `~/.local/state/warsync/aufnahme/<zeit>_<name>/`, `aktuell` zeigt auf den
letzten Lauf.

**Der Touch-Rohbereich bildet X anders ab als Y.** In Y ergibt 0–32767 genau
die 2560 Bildschirmpixel. In X deckt er das ganze 16:9-Fenster ab (physisch
2560×1440), und der quadratische Bildschirm sitzt in dessen Mitte:
`x = 1280 + (roh/32768 − 0,5) · 4551`. Gemessen am 11.09.2026 gegen die
Kopfzeile von Androids „Zeigerposition"; mit dem naiven Faktor lag ein Tipp
bei x≈640 um 280 px daneben. In der Bildmitte fällt es nicht auf — deshalb
stimmte der Mitschnitt der S-Tasten-Geste (x=1280). `rad_schritt` in
`device.py` rechnet X noch mit dem naiven Faktor; das trifft nur den seitlichen
Versatz der Ausweich-Varianten (80 px werden 45 px).

**Unveränderte Koordinaten meldet `getevent` nicht.** Tippt man zweimal auf
dieselbe Stelle, fehlt beim zweiten Mal die X- oder Y-Zeile. Der Rekorder
führt deshalb die letzte Position je Finger mit; ohne das fielen solche
Gesten ganz aus der Aufnahme.
