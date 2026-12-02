---
paths:
  - "src/core/players.js"
  - "src/core/leistung.js"
  - "src/core/helden.js"
  - "src/ui/profil.js"
  - "tests/leistungsindex.spec.js"
  - "tests/t1_typ.spec.js"
  - "tests/laborstufe.spec.js"
  - "tests/heldenverlauf.spec.js"
  - "db/*ws_players*.sql"
  - "db/*t1*.sql"
  - "db/*helden*.sql"
  - "db/*heroes*.sql"
---

# Spielerdaten: Leistungsindex, Stärke-Verlauf, T1-Typ, Laborstufe

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Leistungsindex: wer aus seinem Konto etwas macht (seit 14.09.2026)

Neben der Einsatz-Bilanz steht in der Anmeldeliste eine Marke `📈 1,99`: die
Einzelpunkte eines Spielers im Verhältnis zum **Median seines Events**
(`src/core/leistung.js`, angezeigt in `anmeldeZeile`). 1,0 ist Durchschnitt.

**Je Event normiert, weil die Rohzahl nichts aussagt.** Am 11.09.2026 holte
dieselbe Stammbesetzung 1,99 statt 2,25 Mio Punkte — ein Rückgang, der am
Gegner lag und nicht an ihr. Ungerechnet stünde nach einem schweren Event die
ganze Mannschaft schlechter da.

**Median statt Mittelwert.** In jedem Event steht einer weit oben (9,08 Mio
gegen einen Median von 0,91); gegen den Mittelwert gerechnet fiele die halbe
Mannschaft künstlich unter 1,0.

**Dass der Index trägt, ist gemessen, nicht behauptet.** Über die beiden
Freitage vom 04. und 11.09. liegt seine Korrelation zwischen zwei Wochen bei
**0,82**, und 22 von 32 Spielern landen beide Male auf derselben Seite des
Durchschnitts. Zum Anlass: am 11.09. waren 23 der 55 Eingesetzten neu, und sie
holten 0,79 Mio gegen 1,99 Mio der Rückkehrer — bei nur 17 % weniger
Heldenkraft. Pro Einheit Kontostärke also das Doppelte, und Stärke erklärt
höchstens ein Viertel des Abstands.

**Der Index misst Kills — deshalb steht die Eroberer-Marke daneben.** Die
Gesamtpunktzahl einer Kampfergebnis-Mail besteht zu **99,8 %** aus Killpunkten
(Legolio am 04.09.: 4.741.524 gesamt, davon 4.731.518 Kills). Eroberungspunkte
laufen in einer rund 230-mal kleineren Währung — der Beste kam auf 20.610 — und
verschwinden darin. GeneralBlücher stand mit 0,74 im unteren Drittel und war
trotzdem in **beiden** Team-A-Events der beste Eroberer. Eine Aufschlüsselung je
Spieler gibt die Mail nicht her; was sie hergibt, sind die vier Kategorie-Besten
je Event. Die stehen deshalb als `🏰 2×` **neben** dem Index statt in ihm: beide
Zahlen in eine zu pressen hieße, ein Umrechnungsverhältnis zu erfinden, das
niemand kennt.

Gelesen wird der MVP-Block von `mvp_lesen` in `scripts/ws_service/ergebnis.py`,
geschrieben werden `mvp_overall`/`mvp_kills`/`mvp_conquest`/`mvp_collect` in
`ws_events` (die Spalten gab es schon; gefüllt war nur `mvp_overall`, und zwar
aus Platz 1 der Rangliste statt aus dem Block). Drei Fallen stecken darin:

- **Erst paaren, dann zuordnen.** Rechts neben der Beschriftung steht auch das
  Bild des Spielers, und dessen Aufschrift (`GENERAL`, `BLÜCHER`) liegt der
  Zeile näher als der Name. Ein Eintrag ist nur, was einen **Wert direkt unter
  sich in derselben Spalte** hat.
- **Der Name steht über seiner Beschriftung**, nie darunter — bei einzeiliger
  39 px, bei zweizeiliger 102 px. Symmetrisch gegriffen holte die
  Eroberungszeile den Sammel-Besten, der 86 px darunter steht.
- **Verglichen wird auf dem Buchstabenkern.** `ʚɞASTRIDʚɞ` steht im Kader, im
  MVP-Block kam `ASTRID 1") |` an: gegen den vollen Namen 0,71 Ähnlichkeit und
  damit zu wenig, auf den Kern gebracht 0,92. Die Schwelle zu senken wäre der
  schlechtere Weg — sie muss fremde Namen weiter auseinanderhalten.

Ein Bericht von vor dem 14.09.2026 kennt den Block nicht; `bericht_laden` liest
ihn dann aus den **gespeicherten Belegbildern** nach (`mvp_aus_bildern`). Genau
dafür liegen sie da: eine später dazugekommene Auswertung soll an demselben
Material nachgeholt werden, statt das Spiel erneut abzufahren.

**Daneben steht die Handmarke ⭐** (`ws_players.stern`, Migration
`db/2026-09-14_ws_players_stern.sql`): „bringt viel", gesetzt von Hand per Klick
in der Anmeldeliste (`sternUmschalten`, nur `canAccess('ws')`). Sie ersetzt den
Index nicht, sie ergänzt ihn — was jemand an Spielverständnis, Absprache und
Eroberung mitbringt, sieht der Mensch und nicht die Punktzahl. Am 14.09.2026
nannte Cocojamb elf Namen im Allianz-Chat; **sieben** davon standen auch im Index
oben, **vier** nicht. Genau diese vier wären ohne Handmarke durchgefallen. Die
elf sind vorbelegt.

Der Klick schreibt **erst in die Anzeige, dann in die Datenbank**, und nimmt die
Marke bei einem Fehler zurück. Andersherum hinge sie bei jedem Umschalten am
Netz. Ungesetzt erscheint der Stern nur für den, der ihn setzen darf — sonst
stünde bei neunundneunzig Spielern ein leerer Stern herum, den die meisten gar
nicht anklicken können.

**Der leere Stern darf zurückhaltend sein, aber nicht unsichtbar.** Bei 12 px und
22 % Deckkraft war er das: Ben hat die Marke nach dem Einbau nicht gefunden und
für fehlend gehalten, und die Suche nach der Ursache ging erst durch Spalte,
PostgREST, Bundle-Stempel und Live-Stand — alles in Ordnung, der Schalter war
nur nicht zu sehen. Ein Bedienelement, das man suchen muss, existiert für den
Nutzer nicht. Seit dem 15.09.2026 sind es 15 px und 45 %; verwechseln lässt er
sich trotzdem nicht, denn der gesetzte ist gefüllt und golden, der ungesetzte
eine blasse Kontur.

Nicht zu verwechseln mit `⭐ Prio 3` aus der Prioliste: die trägt immer eine Zahl
und ist violett, die Handmarke ist ein blanker goldener Stern.

Getestet in `tests/leistungsindex.spec.js`. Der wichtigste Test ist der dritte:
der schwächste Spieler des Feldes trägt die Eroberer-Marke — fiele sie weg,
sähe er aus wie ein Totalausfall.

### Stärke-Verlauf (Truppen und Helden)

Jede Eintragung einer Stärke schreibt über `savePlayerHistory` **eine neue Zeile**
in `ws_player_history` (Zeitstempel `recorded_at` setzt die Datenbank) und
aktualisiert nebenbei `ws_players.t1_updated_at` für die Veraltet-Anzeige.
Überschrieben wird nichts — nur die Korrektur eines Verlaufs-Eintrags
(`APP.historyEditId`) patcht eine bestehende Zeile.

Eine Zeile ist ein **Schnappschuss aller bekannten Werte**: Felder, die gerade
nicht eingetragen wurden, übernimmt `savePlayerHistory` aus dem aktuellen
Spielerstand. Deshalb steht die Heldenkraft auch in Zeilen, in denen nur T1
geändert wurde.

Gezeichnet wird über `renderHistoryChart(name, modus)` mit zwei Modi
(`HIST_MODI` in `src/ui/profil.js`), sichtbar in Profil, Spieler-Overlay und
Allianz-Detail:

| Modus | Felder | Achse |
|---|---|---|
| `truppen` | T1–T4 (stehen in Mio in der DB) | ab 0 |
| `helden` | `hero_power` (absolut, /1e6) | um die Werte herum |

Drei Dinge, die nicht wegoptimiert werden dürfen:

- **Getrennte Diagramme.** Truppen liegen bei 20–30 Mio, Helden bei 150–200 Mio.
  Auf einer Achse wären die Truppenlinien platt.
- **Die Helden-Achse beginnt nicht bei null.** Die Heldenkraft wächst um wenige
  Prozent im Monat — ab null wäre jede Entwicklung eine waagerechte Linie. Damit
  der Ausschnitt nicht täuscht, ist die Achse durchgehend beschriftet und
  `histDelta` nennt Zuwachs und Prozent im Klartext.
- **Jede Linie läuft nur über ihre eigenen Datenpunkte.** Vorher lief sie über
  alle Einträge — ein Eintrag ohne diesen Wert riss die Linie auf null herunter.

Eingetragen wird die Heldenkraft in Mio (`171,0`), gespeichert absolut
(`171000000`) — im Profil (`manHP`, jeder für sich) und im Allianz-Detail
(`apd-hp`, `canAccess('profile_edit')`). Im Profil genügt die Heldenkraft allein;
sie steht im Spiel auf einem anderen Bildschirm als die Truppenstärke.

**Verlauf vollständig laden.** `loadData` holt `ws_player_history` über
`sbGetAll` in Blöcken. Ein festes `limit=500` stand vorher da und schnitt still
ab, sobald die Tabelle darüber wuchs (am 11.08.2026 waren es 557 Zeilen) — die
ältesten Einträge fehlten in jedem Diagramm, ohne Fehlermeldung. PostgREST
deckelt zusätzlich bei 1000 Zeilen je Antwort (`PGRST_DB_MAX_ROWS`), ein größeres
`limit` allein hilft also nicht.

### T1-Typ: Tank, Air oder Missile

Die T1-Stärke allein sagt nicht, womit jemand marschiert — und für die Aufstellung
ist genau das die zweite Hälfte der Auskunft: 48 Mio Tank und 48 Mio Air gehören an
verschiedene Gebäude. `ws_players.t1_type` hält den Kurzcode `'T'`/`'A'`/`'M'`
(Migration `db/2026-09-02_ws_players_t1_type.sql`), `T1_TYP` in `src/core/players.js`
bildet ihn auf Beschriftung, Symbol und Farbe ab.

Eingetragen wird er an denselben drei Stellen wie die Stärken, jeweils direkt neben
T1: Profil (`manT1Type`), Allianz-Detail (`apd-t1-type`) und „Neuen Spieler anlegen"
(`new-pl-t1type`). Alle drei rendern **dasselbe** `t1TypSelect()` — getrennte Listen
liefen sonst irgendwann auseinander.

Vier Dinge, die zusammengehören:

- **Kein Vorgabewert.** `NULL` heißt „unbekannt" und wird nirgends geraten; wo nichts
  steht, steht auch in der Oberfläche nichts. Ein Vorgabewert wäre eine Behauptung
  über einen Spieler, den nie jemand gefragt hat.
- **Ein leeres Auswahlfeld löscht.** Anders als bei den Zahlenfeldern, wo leer
  „nicht angefasst" heißt, ist das Feld beim Rendern vorbelegt — die Auswahl von
  „– unbekannt" ist deshalb eine Entscheidung und muss durchgehen. Verglichen wird
  gegen den bisherigen Stand, nicht gegen `''`.
- **Der Typ ist kein Verlaufswert.** `savePlayerHistory` baut seine Zeile aus einer
  festen Feldliste; `t1_type` landet dadurch nur in `ws_players`, und ein reiner
  Typwechsel legt keinen Verlaufs-Eintrag an. Eine Truppengattung ist eine
  Eigenschaft, keine Messreihe — im Diagramm hätte sie keine Achse.
- **Ein reiner Typwechsel muss speicherbar sein.** `saveStrength` und
  `apdSaveManual` brechen sonst mit „Bitte mindestens einen Wert eingeben" ab,
  weil die vier Zahlenfelder unverändert sind.

Tank/Air/Missile bleiben auch auf Deutsch stehen — so heißen sie im Spiel, wie die
Gebäude im Schluchtsturm. Übersetzt sind nur „T1-Typ" und „– unbekannt".

Getestet in `tests/t1_typ.spec.js`.

**Woher die Werte kamen.** 62 XP33-Spieler wurden am 02.09.2026 aus der
Anmelde-Tabelle der Allianz übernommen (Google Sheet `14Cs0OVv…`, acht Blätter von
31Jul bis 28Aug, Import als `db/2026-09-02_xp33_t1_import.sql`). Der Typ war über
alle Blätter widerspruchsfrei. Zwei Regeln beim Abgleich, die beim nächsten Import
wieder gelten:

- **Namen nur normalisiert vergleichen** — ohne Leerzeichen, ohne Diakritika,
  kleingeschrieben. Roh verglichen fehlten 38 von 135 Namen; normalisiert waren es
  drei, und alle drei waren Zeichenverwechslungen (`lIBlackJackll` ↔
  `IIBlackJackII`, `Vicky 1301` ↔ `Vicky13012`, `anyanakamura1` ↔ `ayanakamura1`).
- **Eine ältere Quelle überschreibt keinen neueren Messwert.** Cocojamb und
  Meister28 waren am 29.08. gemessen und blieben stehen. `t1_updated_at` bekam das
  Datum der Quelle (28.08.), nicht das des Imports — sonst behauptete die
  Veraltet-Anzeige eine Frische, die diese Zahlen nicht haben.

### Laborstufe: das Saison-Gebäude (seit 28.09.2026)

`ws_players.lab_level` hält die Stufe des Optoelektronischen Labors (Saison 4,
Migration `db/2026-09-28_ws_players_labor.sql`). Sie steht **neben** der T1-Kraft
und nicht in ihr: an der Stufe hängt die Güte der Truppen, 45 Mio auf Stufe 26
sind etwas anderes als 45 Mio auf Stufe 20. Angezeigt über `labMark()`/`LAB_SYM`
(🔬), eingegeben über `labInput()` — ein Feld für alle drei Eingabestellen
(`manLab`, `apd-lab`, `new-pl-lab`), aus demselben Grund wie `t1TypSelect()`.

Es gelten dieselben vier Regeln wie beim T1-Typ: kein Vorgabewert (`NULL` heißt
„nicht bekannt", **nicht** „Stufe 0" — die Oberfläche zeigt dann gar nichts), ein
geleertes Feld löscht, die Stufe ist kein Verlaufswert, und eine reine
Stufenänderung muss allein speicherbar sein. Zahlenfeld statt Auswahlliste: die
Stufen wachsen mit jeder Saison.

**In der Anmeldeliste steht sie an der T1-Zahl, nicht als siebte Marke.** Die
Breiten in `MARKEN_SLOTS` sind gemessen — 342 px gegen 339 px am Handy —, eine
weitere Spalte liefe rechts aus der Zeile. Auf der T1-Zeile von `staerkeSpalte()`
kostet sie keine zusätzliche Zeilenhöhe, und dort gehört sie hin: sie
qualifiziert genau diese Zahl.

Getestet in `tests/laborstufe.spec.js` — geprüft wird beides, dass die Stufe
dasteht und dass das Markenraster sechs Spalten behält.

**Woher die Werte kamen.** 64 XP33-Spieler am 28.09.2026 aus einer
Allianzankündigung („XP33 Census — Optoelectronic lab, T1 type and T1 power"):
jeder hat seine drei Werte als Kommentar hinterlassen, Format
`<Laborstufe> <Typ> <T1 in Mio>` (`25 T 53`). Gelesen über ADB aus BlueStacks,
29 Bildschirmfotos, je Wisch 450 px bei 800 ms mit rund zwei Zeilen Überlappung.
Vier Dinge, die beim nächsten Zensus wieder gelten:

- **Die Kommentarzahl im Reiter ist die Gegenprobe.** „Kommentar(66)" gegen 66
  gelesene Kommentare — ohne sie wäre nicht zu belegen, dass das Scrollen nichts
  übersprungen hat. Die 66 Kommentare sind **64 Spieler**: CROWNY und Nico4382
  haben nachgebessert, und es zählt der spätere Eintrag. Wer stumpf über die
  Namen bügelt, schreibt den veralteten.
- **Das Format ist eine Bitte, keine Maske.** Neben `25 T 53` kamen `26 T48`
  (ohne Leerzeichen), `25 À 50` (französische Tastatur, `À` = Air),
  `Labo 24 - T1 45,33` und ein Selbst-Antwort-Kommentar „Antworten CROWNY:
  25 T 48 / Now 26 T 48". **Mystz 96 hat keinen Typ genannt** — dessen `t1_type`
  blieb unangetastet, statt ihn zu raten.
- **Gelesen wird mit dem Auge, nicht mit OCR.** Die Namen tragen Sonderzeichen,
  die jede Texterkennung verfehlt (`ꜱɪɴɴᴇʀ`, `Ðeprecated`, `lIBlackJackll`,
  `ΧΑΣΑΠΗΣ`, `ღ SWORD ღ`, `lemon小木瓜`). Alle 64 ließen sich danach **exakt**
  einem Kadernamen zuordnen; zwei Fallen dabei sind unsichtbar: `HARRY  POTTER`
  steht im Kader mit **zwei** Leerzeichen, und `Ben the men` heißt dort
  `Ben_the_men`.
- **Eine Selbstauskunft ist keine Messung.** Gerundet wird laut Ansage auf die
  nächste ganze Zahl, und wer kurz vor dem Aufstieg steht, darf die nächste Stufe
  nennen. Die Gegenprobe vor dem Schreiben war deshalb: **kein T1-Wert darf
  sinken** — 63 von 64 sind gewachsen, einer blieb gleich, keiner fiel. Ein
  einziger Typ widersprach dem Kader (CrystalMaidenn `T` → `A`); da gewinnt die
  Aussage des Spielers über sich selbst.

Geschrieben wurden `t1`, `t1_type`, `lab_level` und `t1_updated_at` (Datum der
**Quelle**, 28.09., nicht des Imports) plus 63 Verlaufszeilen mit
`changed_by='T1-Census (Allianzankuendigung)'` — dasselbe Etikett wie beim Zensus
vom 02.09.2026, damit beide Erhebungen zusammen auffindbar bleiben.
