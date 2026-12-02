---
paths:
  - "src/ui/anmeldung.js"
  - "src/ui/anmeldehistorie.js"
  - "src/core/anmeldehistorie.js"
  - "tests/anmeldung_*.spec.js"
  - "tests/ws_anmeldehistorie.spec.js"
---

# Die Anmeldeliste

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Die Anmeldeliste: eine Zeile für beide Events

Wüstensturm und Schluchtsturm hatten zwei verschiedene Listen. Der Schluchtsturm
eine schmale Zeile, der Wüstensturm einen Block mit T1–T4, Wachstums-Prognose,
Ø-Punkten und Anwesenheit seit Mai. Entschieden wird an dieser Stelle aber in
beiden Events dasselbe — wer spielt. Beide rendern deshalb **dieselbe** Zeile aus
`src/ui/anmeldung.js` (`anmeldeZeile`, `anmeldeBlock`); getrennte Listen liefen
sonst wieder auseinander, wie schon bei den Auswahlfeldern für den T1-Typ.

Was verschieden bleibt, steckt in `ctx` und wird von der jeweiligen Ansicht
gefüllt: Team-Farben (WS blau/orange, CS grün/blau), die Grenzen und der Name der
Funktion hinter den Knöpfen (`setTeamAssign` bzw. `csSetTeamAssign`). Das sind die
Stellen, an denen sich die Events wirklich unterscheiden — alles andere ist
Anzeige und gehört ins gemeinsame Modul.

**Sortiert wird nach der Gesamtkraft der Helden** (`nachHeldenkraft`), nicht mehr
nach `byRankThenHero`. Der Rang stand vorher davor und schob die R5/R4 nach oben,
unabhängig davon, was sie mitbringen; beim Einteilen zählt die Stärke, nicht die
Allianz-Position. `byRankThenHero` gilt weiter dort, wo es um die Allianz selbst
geht (Mitgliederliste, Allianz-Detail).

**Heldenkraft und T1 stehen nebeneinander.** Die eine Zahl sagt nichts über die
andere: 171 Mio Heldenkraft bei 30 Mio T1 ist ein anderer Spieler als umgekehrt,
und welche der beiden zählt, hängt am Event und an der Rolle. Der Umschalter
„Verteilung nach" (T1 ↔ Heldenkraft) steuert deshalb nur noch das Auto-Verteilen,
nicht mehr, was in der Liste steht.

Mitgegangen ist die Zeile „Bisher WS 5/1 · CS 2/0 · C 3" — sie stand vorher nur im
Wüstensturm und hängt jetzt in beiden Listen unter dem Namen. Weggefallen sind im
Wüstensturm T2–T4 samt Prognose, die Ø-Punkte, „Seit 08.05", das Rang-Abzeichen
und der ✕-Knopf; abgemeldet wird wie im Schluchtsturm mit einem zweiten Klick auf
den aktiven Knopf. `regStats()` hing allein an dieser Zeile und ist mit ihr weg.

**Der Name schrumpft nicht mehr als Letzter.** Alles rechts von ihm — Stern,
Eroberer-, Leistungs-, Aussetzen-, Prio- und Rollenmarke, Stärke, Zuverlässigkeit
und die sechs Knöpfe — trug `flex-shrink:0`, nachgeben konnte deshalb nur der
Name. Am Handy blieben ihm gemessene **22 px von 339 px**, also zwei Zeichen;
gekürzt wurde ausgerechnet das, wonach man in der Liste sucht. Sichtbar wurde es
erst, als die Zeile voll wurde (sechster Knopf mit `AC`/`BC`, dazu die Marken vom
14.09.2026) — auf dem Desktop war nie etwas abgeschnitten.

Alles rechts vom Namen steht deshalb in **einem** Block, und der bricht als Ganzes
um: `flex:1 1 140px` für den Namen, `flex:0 0 auto` für den Block. Auf dem Desktop
passt beides nebeneinander in die 546 px des Fensters (eine Zeile wie bisher,
235 px für den Namen), am Handy nicht — dort rutscht der Block darunter und der
Name bekommt die vollen 339 px. Zwei Dinge dabei:

- **Kein fester Sockel für den rechten Block.** Mit `flex:1 1 300px` wächst er auf
  dem Desktop über seinen Inhalt hinaus, und die Differenz ist Totraum hinter den
  Knöpfen: dem Namen blieben 190 px statt 235. Der Umbruch am Handy hing nie am
  Sockel, sondern daran, dass der Block als Ganzes umbricht.
- **Keine Medienabfrage.** Das Stylesheet hat keine, und eine geratene
  Gerätebreite wäre die falsche Größe — gerechnet wird mit dem Platz, der
  tatsächlich da ist.

Getestet in `tests/anmeldung_liste.spec.js` und `tests/anmeldung_namen.spec.js` —
der zweite misst in **beiden** Fenstergrößen, ob der Name in den Platz passt, den
er bekommt. Nur auf dem Desktop zu prüfen wäre blind gewesen.

**Die Marken stehen in einem festen Raster** (seit 16.09.2026). Sie standen als
Flex-Kette nebeneinander: fehlte eine, rückte jede folgende nach links. Dieselbe
Angabe stand damit in keinen zwei Zeilen an derselben Stelle — die Liste war nur
zu lesen, indem man jede Zeile einzeln entzifferte, statt eine Spalte
hinunterzusehen. Jede der sechs Marken hat deshalb ihren festen Platz
(`MARKEN_SLOTS` in `src/ui/anmeldung.js`), und fehlt sie, bleibt der Platz leer.

Vier Dinge, die zusammengehören:

- **Eine fehlende Marke braucht eine leere Zelle.** In einem Grid füllt das erste
  Kind Spalte 1, das zweite Spalte 2. Ein `''` erzeugt **kein** Element, die
  nächste Marke rutschte also in dessen Spalte — genau der Fehler, der behoben
  werden soll. `MARKEN_SLOTS.map(…||'<span></span>')` ist der ganze Kniff, und
  die Gegenprobe im Test hängt an dieser einen Stelle.
- **Das Raster steht auf einer eigenen Zeile.** Gemessen braucht es 342 px; in
  der Namensspalte stünden am Desktop 235 px zur Verfügung, in der bisherigen
  Kette neben Stärke, Zuverlässigkeit und sechs Knöpfen rund 110 px. Ein starres
  Raster **und** einzeilig schließen sich damit aus — die sechs Knöpfe, Stärke
  und Zuverlässigkeit belegen allein 275 px der 572 px. Der Preis ist eine um
  16 px höhere Zeile je Spieler.
- **Die Breiten sind gemessen, nicht geraten**, mit je einem Pixel Reserve:
  `🏰 12×` 42,8 · `📈 12,99` 52,4 · `⛔ Aussetzen ✕` 85,7 · `⭐ Prio 12` 58,1 ·
  `Warteliste` 59,3. Am Handy stehen dem Raster nur **339 px** zur Verfügung; ein
  erster Anlauf mit großzügigen Werten und 6 px Abstand kam auf 358 px und lief
  rechts aus der Zeile. Wer eine Marke um ein Zeichen verlängert, muss hier
  nachmessen.
- **Nur die letzte Spalte darf nachgeben** (`minmax(0,60px)`). 342 px gegen
  339 px geht um drei Pixel nicht auf, und die Rolle ist die richtige Stelle
  dafür: Sie steht am Ende, ihr Kürzen verschiebt also keine Position, und von
  ihren vier Werten braucht nur `Warteliste` die volle Breite. Das Badge trägt
  deshalb `text-overflow:ellipsis` — ohne das liefe es über den Zeilenrand.

Getestet in `tests/anmeldung_raster.spec.js`, und der Test ist gegengeprüft: ohne
die leeren Zellen wird er rot, und zwar in der Zeile, der die vorderen Marken
fehlen. Er misst die x-Position jeder Marke in **jeder** Zeile gegen die erste —
das ist das, was der Nutzer sieht. Die zweite Prüfung („passt in die Zeile") wäre
allein wertlos, die erste ohne sie ebenso: sechs Nullspalten stünden auch
„überall gleich".
