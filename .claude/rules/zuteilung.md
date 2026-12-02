---
paths:
  - "src/core/zuteilung.js"
  - "src/ui/zuteilung.js"
  - "src/core/abmeldung.js"
  - "scripts/vorschlag_zuteilung.mjs"
  - "tests/zuteilung.spec.js"
  - "db/*abmeldung*.sql"
  - "db/*ersatz_wunsch*.sql"
---

# Reiter „Verteilung": wer diesmal zuschaut

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Der Reiter „🧮 Verteilung": wer diesmal zuschaut (seit 16.09.2026)

Zwischen Anmeldung und Aufstellung, und genau dazwischen gehört er: die
Anmeldung sagt, wer will, die Aufstellung, wer wo steht — hier wird entschieden,
**wer keinen der 60 Plätze bekommt**. Logik in `src/core/zuteilung.js`, Anzeige
in `src/ui/zuteilung.js`, ein Knopf rechnet.

**Die gemeldete Zeit ist die Nebenbedingung, nicht der Wunsch des Planers.** Wer
sich für 13:00 gemeldet hat, steht in der A-Liste — das Kürzel trägt sie mit
(`AC` heißt „für A gemeldet, kein Platz"). Daraus folgt die eigentliche
Auskunft, und sie war vorher nirgends sichtbar: am 16.09.2026 standen **31
Leute für 30 A-Plätze und 39 für 30 B-Plätze**. Team A ist strukturell leer,
Team B überfüllt; die Ausschluss-Entscheidung ist fast vollständig eine
Entscheidung über Team B. Jemanden hinüberzuschieben hieße, ihn auf eine Zeit
einzuteilen, für die er sich nicht gemeldet hat — möglich (`Puwe` steht so da),
aber eine Wette darauf, dass er erscheint.

**`AE`/`BE` ist kein Ausschluss.** Im Wüstensturm spielen alle 30 gleichzeitig;
der Ersatz bekommt nur kein Gebäude. Wer wirklich zuschaut, steht auf `AC`/`BC`
— und nur diese Liste ist die Entscheidung.

Die Regeln greifen in dieser Reihenfolge (`AUSSCHLUSS_REGELN`):

1. **Wer sich vorher abgemeldet hat, wird nicht eingeplant** — und ist
   entschuldigt (siehe unten).
2. **Die stärksten `fixCount` je Team haben einen festen Platz** und schauen nie
   zu — auch nicht nach einem Fehlen.
3. **Wer gefehlt hat, setzt aus** — die ⛔-Marke, die die Allianz sich selbst
   gegeben hat. Am 16.09. waren das fünf, und sie lösten Team A allein auf.
4. **Alle übrigen rotieren:** gezählt wird **Anmeldungen + Ausschlüsse** — jede
   Anmeldung ein Punkt, Zuschauen zählt doppelt; der kleinste Stand schaut als
   nächster zu.
5. **Ein Stern wiegt einen halben Schritt** (`ZUT_STERN_ROT`).
6. **Der Leistungsindex zählt halb zum Rotationsstand dazu** (`ZUT_INDEX_ROT` 0,5,
   seit 05.11.2026, Vorgabe Ben) und entscheidet danach bei Gleichstand. Vorher
   wirkte er nur bei Gleichstand — Meister28 (Index 1,85) schaute mit dem
   niedrigsten Stand der Stammspieler zu. 0,5 ist der kleinste Wert, der wirkt;
   ein ganzer Schritt Rückstand braucht mehr als einen Index-Punkt Vorsprung.
   Bewusst ungedeckelt; ohne Index gilt 1,0.
7. Bei Gleichstand die Stärke.

**Die Rotation entscheidet, der Index ist nachgelagert** (Vorgabe Ben,
30.09.2026). Bis dahin stand es umgekehrt: Index vorn, Fairness als Bonus darauf
(Prio-Marke ein halber, jede C-Runde ein Fünftel Index, gedeckelt bei 0,6). Das
hat **nicht rotiert** — `Carmen0804` (Index 0,11), `KiLLuminaTi` (0,28) und
`Stalker24601` (0,23) wären zum dritten Mal ausgeschlossen worden, während
**39 von 73** Angemeldeten noch nie zugeschaut hatten. Der Grund ist rechnerisch:
bei einer Indexspanne von 0,26 … 6,56 kann ein bei 0,6 gedeckelter Zuschlag eine
Rangfolge nicht drehen, nur beugen — Carmen0804 fehlten 0,44 zur Kante, am Deckel
noch 0,24. **Ein gedeckelter Bonus ist keine Rotation.** `schutz()` liefert
deshalb `[rot, wert, kraft]`.

**Aktivität zählt als Guthaben, nicht als Nenner** (Vorgabe Ben, 16.10.2026):
`rot = Anmeldungen + Ausschlüsse + 0,5 · Stern`, also `Einsätze + 2 × zugeschaut`.
Vorher stand dort allein `c_total` — eine absolute Strichliste, in der die Zahl
der Anmeldungen gar nicht vorkam, und die den Aktiveren messbar bestrafte:
`LittleAnt` stand am 16.10. auf der Raus-Liste (6 von 6 Wochen gemeldet, einmal
zugeschaut), während `Sturzhelm`, `ThAnos`, `Skirata33` und `Maggo1979` mit je 5
Anmeldungen und zwei Ausschlüssen drinblieben. `Narddiggity oao` stand mit
**einer** Anmeldung über zehn Spielern mit 6 von 6. **Die Quote wäre das
Gegenteil, nicht die Lösung** — 3 von 30 sind 10 %, 2 von 12 sind 17 %, danach
müsste der Aktivere zuschauen. Der Preis: das Guthaben wächst unbegrenzt mit, ein
Neuzugang muss mehrere Wochen zuschauen; begrenzt wird das erst von einem Fenster
über die letzten Wochen (`ws_anmeldestand`). Die Bank (`bankVon`) ist bewusst
**nicht** mitgezogen — das hebt zwei Entscheidungen vom 30.09. auf, siehe
[`docs/themen/zuteilung-wer-schaut-zu.md`](docs/themen/zuteilung-wer-schaut-zu.md).

Die Ausschlüsse kommen weiter aus `c_total`, **nicht** aus `counter`: der fällt auf
0 zurück, sobald jemand wieder gespielt hat, und wer abwechselnd spielt und
zuschaut, stünde darin dauerhaft bei 0 — genau der Fall aller drei. Wer keine
Zeile hat, hat nie zugeschaut.

**Der halbe Schritt beim Stern ist die ganze Aussage „ein klein wenig öfter".**
Weil der Rotationsstand ganzzahlig bleibt, zieht ein Stern damit an allen vorbei,
die gleich weit sind, und an niemandem, der einen Schritt weiter ist. **Der
Schritt ist seit dem 16.10.2026 eine Anmeldung**, nicht eine C-Runde — die zählt
jetzt zwei Punkte. Jede Zahl ≥ 1 wäre wieder eine Ausnahme — beide Grenzen sind
gegengeprüft (mit 1,0 bzw. 0 wird je ein Test rot). Vorher schützte der Stern absolut, sichtbar an der Kante:
`Ghost Fighter X` blieb mit 0,52 drin, `KiLLuminaTi` ging mit 0,68.

**Die Mannschaft wird dadurch schwächer, und das ist bewusst so entschieden.** Der
Einwand vom 16.09.2026 (eine Fairness-Regel darf die Rangfolge nicht drehen) ist
nicht widerlegt, sondern überstimmt — er steht als Testname da, damit ihn niemand
später als Fehler „repariert".

**Die Ersatzbank rotiert genauso** (ebenfalls 30.09.2026, `bankVon`). Vorher
besetzte sie die Kraft — die stärksten 20 in die Aufstellung, der Rest ohne
Gebäude —, und über vier echte WS-Tage war das keine Rotation, sondern eine
Einteilung auf Dauer: von **89 Spielern mit Historie waren 42 noch nie** auf der
Bank und **20 ausschließlich** dort. Gezählt wird die **Historie selbst**
(`einsatzBilanzAlle()` über `ws_participation.substitute`), nicht ein neuer
Zähler — einmal je Vorschlag geholt und in `merkmale()` hereingereicht. Vier
Schlüssel, je kleiner desto eher Bank: **Runden ohne Gebäude (Bank +
zugeschaut, Stern +1,5)** · wie oft gesetzt (absteigend) · Stern · Kraft. Bis zum 05.11.2026
zählte im ersten Schlüssel nur die Bank — Desnodus (4× zugeschaut, 1× Bank, nie
gesetzt) ging dadurch als Erster auf die Bank, obwohl er am längsten kein
Gebäude hatte.

Drei Dinge, die zusammengehören:

- **Die festen Plätze rotieren nicht.** „Fest gesetzt" heißt fest *in der
  Aufstellung*; sonst stünden je Woche drei bis vier der zehn Stärksten ohne
  Gebäude da und das Silo ginge an einen Schwächeren. Der Ersatz-Wunsch schlägt
  den festen Platz weiterhin — und **belegt keinen** (seit 05.11.2026): wer auf
  die Bank will, zählt bei den stärksten `fixCount` je Team nicht mit, der
  Nächststärkere rückt nach.
- **Der Stern zählt auf der Bank anderthalb Runden ohne Gebäude**
  (`ZUT_STERN_BANK`, seit 05.11.2026, Vorgabe Ben). Bis dahin stand er nur
  *hinter* der Historie und wirkte erst bei Gleichstand — Mika Pika (★,
  3 Runden ohne Gebäude, 6× Startteam) saß dadurch trotz Stern auf der Bank.
  Gemessen an Team B blieb er mit 0,5 und mit 1 dort, erst ab 1,5 spielt er;
  der Wert ist also der kleinste, der wirkt. Die Grenze nach oben gilt weiter:
  wer zwei Runden länger kein Gebäude hatte, geht auch vor einem Stern ins
  Startteam. Getestet in „der Stern zählt auf der Bank anderthalb Runden —
  nicht zwei", gegengeprüft mit 0 und 2,5.
- **Der Stern-Tausch am Rand der 20 ist weggefallen** (`ZUT_STERN_INDEX`). Er war
  richtig, solange die Bank nach Kraft besetzt wurde; jetzt wäre er ein Loch in
  der Rotation — ein Stern käme nie mehr auf die Bank.

Die Stärke entscheidet weiterhin, **welches** Gebäude jemand innerhalb der
Aufstellung bekommt (`autoAssign` über die Slot-Folge) — andere Datei, andere
Frage.

Im Reiter steht der Rotationsstand in jeder Zeile als vier Marken mit je einer
Zahl: `📝 9 · 🛡 6 · 🪑 2 · 👁 1` — angemeldet, Startteam, Ersatzbank,
ausgesetzt. Die drei hinteren ergeben zusammen die vordere. Auch `👁 0` steht da
— gerade die Null ist die Auskunft. Bis zum 05.11.2026 standen sie als Paare da
(`🔄 9/1 🪑 2/6`): die zweite Zahl hieß hinter 🔄 „zugeschaut", hinter 🪑
„gesetzt", und Longrows `7/2` neben Mika Pikas `2/6` sah aus wie ein
Widerspruch. 👁 ist dasselbe Symbol wie unter der Aufstellungs-Karte. An dieser
Stelle stand früher die Prio-Marke; die zählt hier nicht mehr mit und wäre als
Badge eine Behauptung.

**Die Zahl der festen Plätze steht im Kopf des Reiters** (seit 18.09.2026).
`alliances.ws_fixed_count` (Default 15) gab es schon, bedient unter „Aufstellung
→ ⚙ Erweitert" — sie wirkte aber nur auf `computeRoster()` und war dem
Verteilungs-Reiter unbekannt. Jetzt reicht `ui/zuteilung.js` sie als `fixCount`
hinein (core darf nicht auf ui zugreifen), und beide Stepper rufen dieselbe
`changeWsFixedCount` auf — zwei Bedienstellen, **eine** Fassung der Logik.
Ein fester Platz ist außerdem kein Wackelkandidat an der Schnittkante und wird
vom Stern-Vortritt nicht verdrängt; der **Ersatz-Wunsch** schlägt ihn dagegen
weiterhin, denn dort steht jemand freiwillig und spielt ja mit.
Die Rückfallzeile im Überhang (»sind alle fest, muss trotzdem einer gehen«) ist
kein toter Code: ohne sie liefe die Schleife endlos, sobald jemand `fixCount`
über die Zahl der Plätze hinaus stellte.

**Dass der Fixplatz die ⛔-Marke schlägt, ist nur zusammen mit der
Vorab-Abmeldung richtig.** Sonst hieße „fest gesetzt" auch „darf folgenlos
fehlen". `ws_abmeldung` (Migration `db/2026-09-18_ws_abmeldung.sql`, Logik
`src/core/abmeldung.js`, gesetzt mit 🚫 im Reiter) ist die Aussage „ich kann
diesen Freitag nicht" — eine eigene Tabelle, weil sie einem **künftigen** Event
gilt und dessen Teilnahme-Zeilen erst beim Anmeldeschluss entstehen. Drei
Wirkungen aus derselben Zeile: der Vorschlag plant ihn nicht ein (und **sein
Fixplatz verfällt nicht** — sonst bekäme der Nächststärkste keinen), die
Prio-Marke bleibt aus (`wsPrioVerrechnen` lässt ihn aus `ohnePlatz` heraus — sie
gleicht aus, dass jemand spielen *wollte*), und `wsFreezeTeam` schreibt
`ws_participation.excused = true`. **Daran hängt die eigentliche Zusage:**
`eintragen.py` schreibt für Entschuldigte keine `ws_aussetzen`-Zeile.

In der Anmeldeliste teilt sich die Marke den **Rasterplatz der ⛔-Marke** — beide
sagen dasselbe und schließen sich aus, und die Breiten in `MARKEN_SLOTS` sind
gemessen. Sie heißt deshalb **„🚫 Abwesend" und nicht „Abgemeldet"**: gemessen
85,4 px gegen 86 px Budget. Ein Zeichen mehr wäre rechts aus der Zeile gelaufen.

**Die Prio darf nicht absolut schützen** — überholt seit dem 30.09.2026, aber die
Begründung gilt weiter und ist der Grund, warum die Rotation heute eine **eigene
Skala** ist statt eines größeren Zuschlags. Als harte Sperre auf der Index-Skala
flog `ZEUS XS` heraus (133 Mio, Index 0,74), während `Little Kong` blieb (101 Mio,
Index 0,19): eine Fairness-Regel, die die Mannschaft an der falschen Stelle
schwächt. `ZUT_PRIO_BONUS` und `ZUT_GESAMT_BONUS` gibt es nicht mehr;
`ws_priority.counter` steuert nur noch die ⭐-Marke der Prioliste.

**Ein Stern rückt nur am Rand der 20 vor, nicht mitten hinein** (`ZUT_STERN_INDEX`
1,5). Getauscht wird gegen den **schwächsten** der 20, und nur wenn der weder
Stern trägt noch den besseren Index hat. Ohne diese Enge verdrängte ein
116-Mio-Stern einen 132-Mio-Spieler, weil dessen Index zufällig niedriger war.

**Der Ersatz-Wunsch ist eine Aussage des Spielers, keine Schätzung über ihn**
(`ws_players.ersatz_wunsch`, Migration `db/2026-09-16_ws_players_ersatz_wunsch.sql`).
Longrow hat am 16.09.2026 gesagt, ihm sei es nicht so wichtig zu spielen; als
Name im Quelltext wäre das in einem Monat eine Zeile, die niemand mehr erklären
kann — dieselbe Falle wie beim Super-Admin. Er schlägt die Rangfolge: wer ihn
setzt, landet im Ersatz, auch wenn seine Kraft für die 20 reichte. Umgeschaltet
wird er über 🪑, wie der Stern erst in der Anzeige, dann in der DB — **seit dem
05.11.2026 auch direkt in der Wüstensturm-Anmeldung**, neben den sechs
Anmeldeknöpfen. Er entscheidet über Fixplatz und Bank und gehört deshalb zur
Anmeldung, nicht erst hinter die Rechnung. Im Schluchtsturm steht er nicht —
die Verteilung gibt es nur im Wüstensturm.

**Der Kasten „⇅ An der Schnittkante" zeigt, wo ein Tausch billig ist** (`ZUT_GRENZE_N`,
seit 16.09.2026): je Team links die drei Schwächsten, die spielen, rechts die drei
Stärksten, die zuschauen — mit dem Vergleichswert daneben. Zwischen ihnen liegen oft
Hundertstel, und nur dort lohnt es, von Hand zu tauschen. Wer eine ⛔-Marke trägt, steht
dort **nicht**: Aussetzen nach einem Fehlen ist eine Regel, keine Abwägung. Die Kante wird
**einmal** gerechnet und dann markiert *und* ausgegeben — zweimal formuliert lief die
Gegenprobe zum Test ins Leere, weil nur eine der beiden Fassungen kaputt war.

**`c_total` war zwei Wochen lang ein Bonus und ist seit dem 30.09.2026 der erste
Schlüssel** (siehe oben). Warum der Zwischenschritt nicht reichte, ist an der
Datenlage nachzulesen: am 16.09.2026 stand die Spalte bei **allen 33** Spielern auf
genau 1, ein flacher Zuschlag für alle verschob die Reihenfolge um genau einen
Tausch (Stalker24601 rein, Snailnuts raus). Zwei Wochen später war die Spalte
gewachsen — und der gedeckelte Bonus hat die Rangfolge trotzdem nicht gedreht.
**Eine Regel, deren Wirkung von der Datenlage abhängt, ist erst dann geprüft, wenn
die Daten da sind.**

**Die Reihenfolge der Schritte ist der halbe Wert des Reiters.** Alle vier Töpfe
sind voll (20 + 10 je Team) — solange das so ist, nimmt Last War **keinen**
Wechsel an. `zuteilungSchritte` legt die Züge deshalb so, dass nach jedem
einzelnen Schritt jeder Zähler innerhalb seiner Grenze bleibt, und gruppiert sie
nach Blatt: sonst schaltet man zwanzigmal um. Ein Wechsel über die Teamgrenze
zerfällt in zwei Schritte — auf dem einen Blatt abmelden, auf dem anderen
setzen; anders ist er nicht zu bedienen. Hinter jedem Schritt stehen die vier
Zähler, wie sie danach im Spiel stehen müssen; das ist die Kontrolle, ob man
sich vertippt hat.

Zwei Fehler steckten darin, und beide fielen nur auf, weil die Ansicht die
**übrig gebliebenen Züge ausdrücklich meldet**, statt sie zu verschlucken:

- **Die Abbruchbremse rechnete mit der schrumpfenden Restliste.** Sie stand als
  `offen.length * 4 + 8` in der Schleifenbedingung, und `offen` wird mit jedem
  Zug kürzer: bei 39 Zügen war die Grenze nach 33 Schritten auf 32 gefallen und
  die Folge brach ab, während drei Züge offenstanden — Team B blieb auf 19/20.
  Die Grenze steht jetzt **vor** der Schleife fest.
- **Ein Ringtausch muss aufgebrochen werden.** Stehen nur noch Züge offen, deren
  Ziel voll ist (`A → AE` *und* `AE → A` bei 20/20 und 10/10), blockieren sie
  sich gegenseitig und kein Anfang ist möglich. Im Spiel löst man das, indem man
  einen abmeldet: sein Platz wird frei, die Kette läuft, und am Ende wird er
  wieder gesetzt. Das kostet einen Schritt mehr und steht in der Liste als
  „macht Platz, kommt unten wieder" — bewusst anders beschriftet als das
  Abmelden für einen Teamwechsel, sonst sucht man ihn auf dem falschen Blatt.

**Von selbst geschrieben wird nichts.** Eingeteilt wird im Spiel, das Werkzeug
bekommt den neuen Stand beim nächsten Scan. Der Vorschlag lebt deshalb nur im
Modul und **nicht** im Planungsstand — eine gespeicherte alte Rechnung sähe eine
Woche später aus wie die Einteilung.

**Auf Knopfdruck schon** („✍ In die Anmeldung übernehmen", seit 24.09.2026).
Hier stand, dass es diesen Knopf nicht geben soll, weil im Tool dann die
Wunsch-Aufstellung stünde und im Spiel die echte. Der Einwand bleibt richtig und
ist der Grund für drei Bedingungen: **die Schrittliste bleibt stehen** (gerechnet
gegen `_spielstand`, den Schnappschuss von vor dem Übernehmen — sonst hieße es
sofort „Nichts zu tun", obwohl im Spiel nichts geschehen ist), **ein C-Wert wird
nie von einem C-Wert überschrieben** (sonst verlöre ein `'ABC'` beim Ausschluss
die Hälfte seiner Uhrzeiten), und die Rückfrage sagt ausdrücklich, dass das Spiel
unberührt bleibt. Vor dem Schreiben prüft `zuteilungUebernehmen` zusätzlich jeden
Topf gegen `ZUT_CAP` und schreibt lieber gar nichts — der Vorschlag zählt nur
aktive Spieler, eine stehengebliebene Zeile eines stillgelegten aber zählt in der
Anmeldung mit. Geschrieben wird `APP.teamAssign` in einem Zug über
`saveWSState()`, nicht Name für Name: einzeln bricht der erste Zug in einen
vollen Topf ab. Ein Neuladen wirft `_spielstand` weg — danach kann das Werkzeug
nicht mehr sagen, was im Spiel noch fehlt, und der Kasten sagt das auch.

**Was der Reiter nicht wissen kann:** wer sich seit dem letzten Scan abgemeldet
hat, steht noch in `teamAssign` und nimmt einen Platz weg (am 16.09. zwei).
Ebenso kennt er die „beide Zeiten"-Auskunft nur für die ohne Platz (`ABC`) —
für Eingeteilte steht im Werkzeug nur das Team, nicht die gemeldete Zeit. Beides
steht als Hinweis im Kopf des Reiters, statt es zu verschweigen.

Getestet in `tests/zuteilung.spec.js`. Zwei der Tests sind gegengeprüft: ohne
den Ersatz-Wunsch und mit der Prio als hartem Schutz werden sie rot. Der
Ausschnitt dafür muss **nach unten begrenzt** werden — ohne die Grenze steht die
ganze Schrittliste mit im Text, und dort kommt jeder Name vor; ein Test darauf
ist immer grün.
