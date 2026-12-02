---
paths:
  - "src/core/basen.js"
  - "src/ui/basen.js"
  - "scripts/karten_archiv/**"
  - "tests/basen_*.spec.js"
  - "db/*karte_basen*.sql"
---

# Basen der Weltkarte

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Basen der Weltkarte — die eine Tabelle, die dem Server gehört

`karte_basen` (Migration `db/2026-09-08_karte_basen.sql`) ist die **bewusste
Ausnahme** von der Regel oben: Sie steht nicht in `TENANT_TABLES`, und das ist
kein Versehen. Die Weltkarte gehört dem **Server**, nicht einer Allianz — auf ihr
stehen die Basen aller Allianzen, und die fremden sind der interessantere Teil.
AR1S und XP33 spielen beide auf #1668 und sehen dieselbe Karte. Mandantengetrennt
hieße: fünfstellig viele Zeilen doppelt, zwei Scans nötig, zwei Wahrheiten über
denselben Fleck Karte.

Der Zuschnitt ist deshalb `server`, und er ist Pflicht. Weil `api.js` hier nicht
einspringt, steht **jede** Abfrage in `src/core/basen.js` — dieselbe Begründung wie
beim Mandantenfilter: an einer Stelle kann man es nicht vergessen, an zwanzig
schon, und ein fehlender Server-Filter zeigte still die Karte einer fremden Welt.

**Der Schlüssel ist die Koordinate, nicht der Name.** Auf einem Feld steht genau
eine Basis; wer umzieht, hinterlässt seinen Platz einem anderen (`on_conflict=
server,x,y`). Über den Namen zusammenzufassen scheiterte daran, dass die
Texterkennung ihn in zwei Nachbarkacheln verschieden liest — aus einer Basis
würden zwei.

**Der Ort allein reicht aber nicht ganz.** Die gerechnete Weltkoordinate streut um
einen halben Punkt; fällt sie in zwei Kacheln links und rechts der Rundungsgrenze,
wird aus einer Basis doch wieder zwei — am Archiv `karte_nah` traf das 9 % aller
Zeilen (`Recklinghausen` neben `Reckiighausen`). `_nachbarn_falten` in
`auswerten.py` zieht Nachbarfelder mit **ähnlichem** Namen zusammen; der Name muss
dabei mitentscheiden, weil auf zwei benachbarten Feldern sehr wohl zwei
verschiedene Basen stehen können.

**`name` ist, was auf der Karte stand — nicht, wer es sein könnte.** Bis zum
08.09.2026 ersetzte `basen_bauen` den gelesenen Namen durch den Kadernamen, wenn
`match.zuordnen` einen fand. Für den WS-Dienst ist das der richtige Griff — dort
wird eine Liste von Kadermitgliedern gegen den Kader gehalten. Hier ist es der
falsche: gegen 279 Kadernamen laufen die **1934** Namen der ganzen Welt, von denen
fast keiner im Kader steht. Bei Schwelle 0,62 traf es 28, und davon war genau
*einer* unstrittig. Aus `Gabrypoonte` wurde viermal `HARRY POTTER`, aus
`FirefighterPL` `LittleFighter`, aus `Oberst Fabi` `bestbrudi` — gut gelesene,
fremde Spieler, deren Name ausgerechnet in der Spalte verschwand, nach der gesucht
wird. Der Kaderabgleich steht nur noch als **Bericht** im Lauf (ab Ähnlichkeit
`BERICHT_MIN`), geschrieben wird er nicht.

`name_roh` daneben ist der unveränderte OCR-Text samt Allianz-Klammer und
Flaggenresten. Er bleibt stehen, damit eine später verbesserte Erkennung an genau
demselben Material gemessen werden kann, statt neu scannen zu müssen — dieselbe
Haltung wie beim Kartenarchiv selbst. In der Oberfläche steht er klein unter dem
Namen, wenn beide auseinandergehen; ohne Namen steht er an dessen Stelle.

**Ohne lesbaren Namen, aber mit Stufe, ist es trotzdem eine Basis.** Bis zum
09.09.2026 verwarf `basen_bauen` jeden Fund unter drei Zeichen — und mit dem
Namen die richtig gerechnete Koordinate und die gelesene Stufe. Genau so fehlte
Bens eigene Basis (481/554, Stufe 33) vollständig, obwohl der Scan sie gefunden
hatte; die Karte hatte dort ein Loch, wo nachweislich eine Basis steht. Heute
steht sie mit `name` NULL da.

Die **Stufe ist dabei die Bedingung**, nicht Zierrat: von 73 namenlosen Funden in
`karte_kern` tragen 6 eine, die übrigen sind Kartenbeschriftungen und am
Kachelrand angeschnittene Schilder. Über beide Archive stehen so 21 Zeilen ohne
Namen in der Tabelle, bei 2294 Basen insgesamt. Ohne dieses Merkmal zu schreiben
hieße, die Beschriftungen als namenlose Basen in die Karte zu holen — und gegen
die hilft `_marken_aussortieren` dann nicht mehr, denn es urteilt über den Namen.

**Ein neuer Lauf räumt seine Karteileichen weg** (`_verwaiste_raeumen`). Der
Upsert löscht nichts: verschiebt sich eine Koordinate zwischen zwei Läufen um
eine Einheit — weil die Erkennung den Namen anders liest und das Falten anders
ausfällt —, bleibt die alte Zeile daneben stehen und sieht in der Suche wie ein
zweiter Spieler aus. Am 09.09.2026 waren das nach einem zweiten Lauf über
`karte_kern` 22 Zeilen auf 873 Basen und am Kartenrand 48 auf 1319. Aufgeräumt
wird **je Archiv** (`quelle`), nicht je Server: ein Archiv deckt sein Gebiet
vollständig ab, über den Server hinweg zu löschen nähme die Nachbararchive mit.

Gefüllt wird sie aus dem Kartenarchiv:
`python -m scripts.karten_archiv.auswerten --name karte_nah --schreiben`.

Angezeigt und durchsucht wird sie unter „Basen" (`src/ui/basen.js`). **Die Suche
läuft in der Datenbank, nicht im Browser** — eine abgescannte Karte hat
fünfstellig viele Basen. Ein Stern ist der Platzhalter (`Ben*men` findet
`Ben_the_men`), ohne Stern wird als Teilstring gesucht. Getippte `%` und `_`
werden maskiert: `_` steckt in echten Namen, und ungeschützt wäre es ein
„irgendein Zeichen". Getestet in `tests/basen_suche.spec.js`.

#### Was auf einem Namensschild steht, und wie es gelesen wird

Der Bannerfinder liefert die Stelle, `banner.schild_lesen` den Inhalt. Beides
gehört getrennt: `pruefe_banner.py` misst, **ob** ein Schild gefunden wird,
`pruefe_namen.py` misst, **was** darauf steht.

**Zwei Schwellen, nicht eine.** `SCHWELLE` (12,0) stammt aus der Zeit, als hinter
dem Finder noch nichts stand, das einen Fehlfund wieder aussortiert — und sie
kostete echte Basen: `Skirata33` kam auf 9,7 Punkte, `HY07` auf 10,5, beide
fehlten ganz auf der Karte.

Woran das lag, ist am Bild abzulesen und **kein Schriftproblem**: Skirata33 trägt
einen hellblauen Rahmen auf hellem Sand. Von den beiden Faktoren der Punktzahl
steht die Schriftenergie mit 36,7 gut da (Nachbar: 50,5), das **Kantenpaar**
bricht auf 16,2 ein (Nachbar: 49,4) — der Finder sucht ein *dunkles* Band, und
dort gibt es die Helligkeitsstufe schlicht nicht. Eine bessere Kantenmessung
hilft deshalb nicht; die zweite Schwelle schon. Gesucht wird deshalb bis `SCHWELLE_SCHWACH` (9,0)
hinunter; was zwischen beiden liegt, muss in `basen_bauen` **eine gelesene Stufe
oder ein Allianz-Kürzel** mitbringen. Das ist der Unterschied zwischen einer
Basis und einer Kartenbeschriftung: `Nord-Kanone`, `Lv. 70 Großer Sandwurm`,
`Vorbereitung` und die laufende Uhr `05:07` haben keins von beidem. Über
`karte_kern` gemessen: 23 echte Basen dazu, von 13 mitgekommenen Beschriftungen
blieb eine übrig.

Die Suche des Archivs setzt `pruefe_banner.py` deshalb als **zweite Zeile** mit:
sonst prüfte es eine Einstellung, die im Archiv gar nicht läuft (21 Funde,
20 / 21 getroffen bei der sicheren Schwelle · 22 Funde, 20 / 21 bei der
schwachen).

**Ein Bildmodell findet nicht mehr als der geometrische Finder.** Gegengeprüft am
09.09.2026 mit `deepseek-ocr:3b` im Grounding-Modus, das Textkästen mit
Koordinaten liefert — über drei Kacheln des Kerngebiets:

| Kachel | geometrisch 12,0 | geometrisch 9,0 | deepseek |
|---|---|---|---|
| `z011_k0003` (dicht) | 19 | 19 | 19, deckungsgleich |
| `z011_k0004` (`Skirata33`) | 18 | 20 | 20 — die beiden Extras sind Bergbaustützpunkt und `Lv.6` |
| `z011_k0002` (`HY07`) | 23 | 24 | 22 — der geometrische findet zwei mehr |

Kein einziges Namensschild, das nur das Modell sieht. Der Engpass lag also nicht
beim Finden, sondern bei der Schwelle und beim Lesen.

**Drei Stichproben, und jede weitere gibt es, weil die vorige einen Fall nicht
enthielt.** Die erste (24 Schilder aus `karte_nah`) stammt vom Kartenrand und
besteht ausschließlich aus *weißen* Namen. Sie war grün, während im Kerngebiet
**kein einziger** Name zu gebrauchen war — aufgefallen ist das Ben, nicht der
Prüfung. Deshalb kam am 09.09.2026 eine zweite über 18 Schilder der eigenen
Allianz dazu (`karte_kern`, blaue Namen, verzierte Rahmen, ein gesperrt
geschriebener Name). Auch die war grün, als **Bens eigene Basis** unlesbar
blieb: sie steht gelbgrün auf der Karte, und in beiden Stichproben kommt diese
Farbe nicht vor. Die dritte hält genau das fest (`Ben the men` gelbgrün,
`Puwe` hellblau im Goldrahmen) und dazu den Fall, an dem die Ziffernmodi
auseinandergingen (`ΧΑΣΑΠΗΣ`, Stufe 34 statt 36). Dessen Name ist griechisch und
mit dem lateinischen Zeichensatz nicht zu lesen — er zählt deshalb bei der Stufe
mit und beim Namen nicht.

| | vorher | jetzt |
|---|---|---|
| **Kartenrand, weiß** — genau richtig | 0 / 20 | 19 / 20 |
| brauchbar (≥ 0,75) | 6 / 20 | 19 / 20 |
| **Eigene Allianz, blau** — genau richtig | 0 / 16 | 15 / 16 |
| brauchbar (≥ 0,75) | 0 / 16 | 16 / 16 |
| **Gelbgrün und Goldrahmen** — genau richtig | 0 / 2 | 2 / 2 |
| Stufe der dritten Stichprobe | 2 / 3 | 3 / 3 |
| Stufe am Kartenrand | gar nicht | 19 / 21, keine falsche |
| Stufe im Kerngebiet | gar nicht | 14 / 18, keine falsche |
| erfundene Allianz-Kürzel | 2 | 0 |

Gescannt sind zwei Gebiete, jedes als eigenes Archiv — die Zeilennummerierung
beginnt je Lauf bei 0, ein gemeinsames Archiv überschriebe sich selbst. Beide
schreiben in dieselbe Tabelle.

| Archiv | Gebiet | Basen | mit Stufe | mit Allianz |
|---|---|---|---|---|
| `karte_nah` | Y 1–324 (Kartenrand) | 1399 | 87 % | 9 % |
| `karte_kern` | X 442–584, Y 400–594 | 886 | 80 % | 95 % |

Der Unterschied zwischen beiden ist kein Messfehler, sondern die Karte selbst: am
Rand siedeln die Allianzlosen in schmucklosen Basen, im Kern stehen die Allianzen
mit geschmückten.

**Gelesen wird mit der Texterkennung von macOS** (`vision_ocr.swift`,
`VNRecognizeTextRequest`) — und zwar auf dem **farbigen** Ausschnitt, nicht auf
der freigestellten Maske. Sie sieht den Grauverlauf der Schrift, den die Maske
gerade wegwirft: aus `LittieFighter` wird `LittleFighter`, aus `marjas2` wieder
`marjo42`.

**Sechs Erkennungen sind über dieselben 38 Wahrheiten gelaufen** (09.09.2026),
alle mit demselben Ausschnitt:

| Erkennung | genau | brauchbar |
|---|---|---|
| macOS Vision, Farbband | **33 / 38** | 37 |
| `deepseek-ocr:3b` (Ollama), großer Ausschnitt | 32 / 38 | 36 |
| `deepseek-ocr:3b`, Farbband | 31 / 38 | 36 |
| `qwen2.5vl:7b` (Ollama) | 29 / 38 | 32 |
| Tesseract auf dem Farbband | 27 / 38 | 35 |
| Tesseract auf der Maske (Ausgangsstand) | 24 / 38 | 36 |
| `llama3.2-vision:11b` | — | Ollama lehnt die Anfrage ab |

Eine Zeichenmehrheit über Vision + deepseek + qwen käme auf 35 / 38 — für einen
Namen mehr kostet sie das Sechzigfache an Rechenzeit (3 s statt 0,05 s je Schild)
und wurde deshalb verworfen. **`deepseek-ocr` braucht einen kurzen Befehl**
(`<image>\nFree OCR.`); auf eine ausführliche Anweisung antwortet es leer.

**Zwei mechanische Nachbesserungen holen die letzten zwei Namen** — von 34 auf
36 von 38:

- **Zwillinge** (`entzwillingen`): Vision greift regelmäßig zu kyrillischen und
  griechischen Doppelgängern lateinischer Zeichen — aus `[XP33]Mo By` wurde
  `ХРЗЗMo By`, aus `Commander 1c6a31657` wurde `1сба31657`. Am Bildschirm sieht
  das gleich aus, in der Suche ist es ein anderer Name. Ersetzt wird nur, wenn
  der Rest lateinisch ist; ein wirklich griechisch geschriebener Name
  (`ΧΑΣΑΠΗΣ`) besteht ganz aus fremden Zeichen und bleibt stehen.
- **Die vom Spiel vergebenen Namen** (`_erzeugten_namen_glaetten`):
  `Commander`/`Kommandant` plus Hexzahl und Serverkennung. Genau dort verwechselt
  jede Erkennung `1` mit `l`/`i`; hinter dem Wort können aber nur Hexziffern
  stehen, die Korrektur ist also begründet statt geraten.

`name_roh` bleibt davon unberührt — er ist der Beleg und wird nicht geglättet.

Die Maske bleibt trotzdem nötig: sie sagt, **wo** das Namensband liegt und welche
Farbe die Schrift hat. Tesseract bleibt der Rückfall, wenn Vision nichts liefert
oder es die Werkzeuge nicht gibt (kein macOS, kein Swift) — dort ist die
Erkennung schlechter, aber der Lauf bricht nicht ab. Das Werkzeug wird beim
ersten Gebrauch nach `~/.local/state/warsync/vision_ocr` gebaut und läuft als
**Dienst**: ein Einzelaufruf kostet 0,17 s, im Dienst sind es 0,05 s je Schild —
bei zweieinhalbtausend Schildern je Archiv der Unterschied zwischen sieben
Minuten und zwei. Die Ziffern des Stufenschilds liest weiterhin Tesseract mit
Ziffern-Whitelist.

**Ein Spielername hat keinen Balken.** Er steht als helle Schrift mit dunklem Saum
frei auf der Karte; nur Allianz- und Gebäudeschilder haben die dunkle Leiste, für
die `_kasten` gebaut ist. Genau daran scheiterte die alte Lesung: sie schnitt den
gemessenen Balken aus und schwellte ihn hart — bei einem freistehenden Namen war
das mal das halbe Wort, mal Wiese. `_schriftmaske` stellt stattdessen die Schrift
frei und wirft lange waagerechte Strukturen weg — Zäune und Zierrahmen sind hell
wie die Schrift, aber kein Buchstabenstrich ist eine Bannerbreite lang.

**Die Schriftfarbe wird gemessen, nicht festgelegt** (`_schriftfarbe`). An dieser
Stelle stand eine feste Sättigungsgrenze, und sie ist an *jeder* neuen Namensfarbe
gebrochen — beide Male erst dann, als jemandem ein Ausfall auffiel:

- `S < 70` ließ die **hellblauen** Namen der eigenen Allianz nicht durch (gemessen
  S um 96, H um 97): von rund tausend Glyphenpixeln kamen 128 an, aus
  `[XP33]S a p p h y` wurde `z£Ts`, und in der ganzen Kachel war kein Name zu
  gebrauchen.
- `S < 105` ließ die **gelbgrüne** Schrift von Bens eigener Basis nicht durch.
  Gelesen wurde `zr`; weil ein Fund ohne Namen damals ganz herausflog, fehlte die
  Basis in der Tabelle vollständig — mit richtiger Koordinate und richtig
  gelesener Stufe 33 daneben.

Deshalb entscheidet keine Konstante mehr, sondern das Bild: der erste Durchgang
findet mit einer **permissiven** Maske (nur Helligkeit) das Namensband, im Band
gewinnt die größte Farbgruppe, und der zweite Durchgang liest nur diese Farbe.
Das stellt sich auf jede Namensfarbe selbst ein und wirft nebenbei den Zierrahmen
weg: bei `Puwe` gewinnt über den ganzen Ausschnitt der Goldrahmen, im Band die
hellblaue Schrift.

**Beschriftungen sind in reiner Farbe gezeichnet, Namen nie** — das ersetzt, was
vorher die Sättigungsgrenze nebenbei besorgte. Über die Gruppe im Band gemessen:
Bergbaustützpunkt, Pyramide, Gerichtsplatz und Allianz-Banner liegen bei
S-Median 255, Spielernamen bei 113 bis 157. Ab `BESCHRIFTUNG_S` gilt der Fund
deshalb als Beschriftung und wird nicht gelesen.

**Die vier Ziffernmodi müssen sich einig sein.** Vorher gewann der erste, der
überhaupt eine plausible Zahl lieferte — und bei `ΧΑΣΑΠΗΣ` (458/557) war das der
falsche: psm 8 und 13 lasen `36`, psm 10 und 7 `34`, in der Tabelle stand 36. Der
Ziffernblock ist dort oben angeschnitten, die `4` verliert ihre Spitze. Das
Fenster zu vergrößern hilft nicht — bei 0,80 Bannerhöhen fällt der Kartenrand von
19 auf 8 von 21 richtigen Stufen, weil dann das Namensband mit im Block steht.
Uneinigkeit ist das ehrlichere Signal: wo die Modi auseinandergehen, ist die
Ziffer beschädigt, und `NULL` heißt „nicht gelesen".

**Die Stufe bekommt zwei Anläufe.** Sie hängt an der Unterkante des Namensbandes,
und das Farbband fällt gelegentlich enger aus als das permissive — bei
`Ghost Fighter X` so weit, dass das Hexagon aus dem Suchfenster fällt. Über
`karte_kern` gemessen kostete das 14 von 905 Stufen, keine davon falsch. Der
zweite Anlauf am permissiven Band holt sie zurück.

**Genommen wird der breiteste Schriftblock in Reichweite**, nicht der unter der
Fundstelle. Bei geschmückten Basen misst `_kasten` die Leiste des Zierrahmens, und
deren Mitte liegt neben dem Namen: bei `marjo42` landete sie auf einer
Vogelscheuche am Rahmenende, gelesen wurde `r`. Der Name ist dagegen immer der
längste zusammenhängende Text im Band. Die Reichweite von drei Bannerhöhen ist der
Schutz davor, den Nachbarn zu greifen — im dichten Kerngebiet stehen die Schilder
rund 390 px auseinander.

**Die Landesflagge gehört nicht zum Namen** — sie hing vorher an jedem zweiten
Namen als `L=`, `Ka` oder `f=`. Erkannt wird sie an der **Farbe**, nicht an der
Größe: eine Flagge ist bunt, Schrift ist es nie. Über 22 Schilder gemessen liegt
der Anteil gesättigter Pixel unter den hellen bei einer Flagge zwischen 0,20 und
0,84, bei Text zwischen 0,00 und 0,06 — dazwischen ist nichts. Vorher entschied
die Breite des letzten Stücks, und das ging zweimal daneben: bei den gesperrt
geschriebenen Namen (`S a p p h y`) steht jeder Buchstabe für sich und der letzte
flog als vermeintliche Flagge heraus, und bei `Mo By` verschwand das zweite Wort.

**Die Stufe wird jetzt gelesen** — aus dem Schild unter dem Namen, nicht aus dem
Banner. Sechs Dinge daran haben je einen falschen oder fehlenden Wert erzeugt,
bevor sie dastanden:

- **Geschlossen wird über die Ziffern hinweg.** Sie zerschneiden das Hexagon in
  zwei Lappen; ohne das Schließen misst man einen Lappen und liest die halbe Zahl.
- **Dünne Stege werden vorher weggeputzt.** Die Zierrahmen der geschmückten Basen
  — Geländer, Goldbögen, Blütenranken — laufen quer durch das Schild und
  verschmelzen mit ihm. Ein Öffnen mit senkrechtem Element trennt beides.
- **Waagerecht entscheidet die Fundstelle, senkrecht die Zoomstufe.** Die Breite
  des Schilds ist verlässlich, seine Höhe nicht: verschmilzt es mit dem Bauwerk
  darunter, füllt die Fläche das ganze Suchfenster (Höhe 56 statt 23). Wo es
  senkrecht sitzt, muss man aber nicht messen — die Unterkante steht 0,53
  Bannerhöhen unter dem Namensband (an 19 Schildern gemessen, Streuung 20–31 px
  um 25). Nur eine senkrecht plausible Fläche zählt mit ihrer eigenen Unterkante.
- **Ein angeschnittenes Schild gilt als ungelesen**, sonst wird aus 12 eine 2.
  Dazu die Gegenprobe „so viele Ziffern wie Klumpen".
- **Hell heißt auch hier nicht weiß — diesmal andersherum.** Beim Namen war die
  Maske zu eng (siehe oben), beim Schild war sie zu weit: `S < 60` ließ das helle
  Hintergrundbild hinter der Basis mit durch (Rüstung, Fell, Eis — alles blass und
  kaum gesättigt). Es berührt das Hexagon direkt, das Schließen verschmolz beides
  zu einem Klumpen, und der fiel durch die Breitenprüfung. `S < 40` hält die
  Verunreinigung unter der Schwelle, ohne das Hexagon selbst zu verlieren.
- **Angeschnitten wird an der Ziffer gemessen, nicht am Kastenrand.** Vorher zählte
  jeder dunkle Pixel am Rand als Schnitt — traf aber meist die Facettenkante des
  Hexagons oder eine dünne Zierlinie, die quer durch den ganzen Block läuft und
  links wie rechts den Rand berührt, ohne eine Ziffer zu sein. Ein kurzes
  waagerechtes Öffnen putzt sie weg; angeschnitten ist nur noch, wessen
  **Ziffernklumpen** selbst den Rand berührt.

Das ist der Unterschied zwischen Kartenrand und Kerngebiet: dort ist fast jede
Basis geschmückt, und die Stufe fiel deshalb auf 16 % gegen 78 % am Rand. Die
ersten vier Punkte hoben das Kerngebiet auf 40 %, die beiden letzten auf **80 %**
— der Rand stieg dabei von 78 auf 84 %. `NULL` heißt weiterhin „nicht gelesen",
nicht „Stufe 0" — die Oberfläche zeigt einen Strich.

**Gemessen wird gefaltet, nicht roh.** Am Kartenrand steht fast jede Basis in zwei
Kacheln; `_nachbarn_falten` nimmt die Stufe, die eine der beiden gelesen hat.
131 zusätzlich gelesene Rohschilder ergaben dort deshalb nur 80 Zeilen mehr — wer
den Nutzen einer Änderung an den Rohfunden abliest, überschätzt ihn.

**Ein Kürzel braucht eine Klammer, und es kommt darauf an, welche.** In `zerlegen`
durfte die öffnende Klammer fehlen und die Ziffer `1` als schließende gelten. Das
zerlegte jeden klammerlosen Namen mit einer Eins: `Conand1990` wurde zur Allianz
`ONAND` mit dem Namen `990`. Getroffen hat es fast nur die, um die es geht — **19
von 20** Basen am Kartenrand tragen überhaupt kein Kürzel, denn dort siedeln die
Allianzlosen. Heute gibt es zwei Regeln:

- **Mit öffnender Klammer** darf die schließende ein OCR-Zwilling sein (`1`, `l`,
  `I`, noch ein `[`). Vorn steht dann ein Zeichen, mit dem kein Spielername
  beginnt — das trägt die Unsicherheit. Die öffnende kommt oft doppelt (`[(`), im
  Kürzel stehen Leerzeichen (`[KU RL]`) und Zeichen-Zwillinge (`[C¥KA}`).
- **Ohne öffnende Klammer** — sie fällt am Bildrand weg (`ZOMG]Oli`) — muss die
  schließende eine *echte* sein. Ziffern und Buchstaben sind hier ausgeschlossen;
  genau dort saß der alte Fehler.

Das brachte die Klammerreste im Namen von 117 auf 15 Zeilen.

**Zwischen den Klammern stehen vier Zeichen, und die gehören nie zum Namen**
(seit 11.09.2026). Die schließende Klammer liest die Erkennung ebenso oft als
`J`, `/`, `T`, `i` oder Leerzeichen wie als `]` — in rund 150 Basen stand das
Kürzel danach im Namen (`[CYKAJRYKITA6`, `[NOGE Rostig`) oder fraß den
Namensanfang mit (`[NOGEJklausi2` → Allianz `NOGEJK`). Steht die öffnende
Klammer da, sind die nächsten **vier** Zeichen das Kürzel und das fünfte die
Klammer, egal als was sie ankam (`_TAG_VIER` in `banner.py`). Zwei Feinheiten:
nach einem Buchstaben-Zwilling folgt kein zweiter (`[CYKAJJOHNO` ist `JOHNO`),
und `i`/`j`/`T` sind nur vor Großbuchstabe oder Ziffer Klammer.

Drei Zeichen gibt es trotzdem — `[Wah]` steht über siebzigmal sauber gelesen da.
Deshalb baut `basen_bauen` aus dem ganzen Lauf ein **Verzeichnis der Kürzel**
(`kuerzel_sammeln`, ab drei Lesungen) und zerlegt jeden Rohtext damit noch
einmal. Das Verzeichnis trennt, was ohne Wissen nicht geht (`[NRLNVovan chick`,
`IKISSIZLIL 22`, `[WahlDr field`), und bringt Zwillinge auf eine Schreibweise
(`ARIS` → `AR1S`, `0WUB` → `OWUB`). Ohne öffnende Klammer braucht auch ein
bekanntes Kürzel ein Satzzeichen dahinter (`RPTC|paco 411`) — sonst verlöre ein
allianzloser `Wahlberg` seinen Anfang an `[Wah]`. Nach dem Zusammenführen zieht
`kuerzelrest_abziehen` ab, was vom Kürzel der längeren Lesung noch vorn hängt
(`iSSITipsx` neben `[kiSS]Tipsx`). Geprüft in `pruefe_kuerzel.py` an echten
Rohtexten, auch an denen, die **nicht** zerlegt werden dürfen.

**Beschriftungen sind keine Basen** (`_marken_aussortieren`). Der Bannerfinder
liefert auch die Allianz-Banner über den Gebieten und die Namen von
Kartenobjekten: `Wal` (von „Walhalla") stand 63-mal in der Tabelle, `Nortn German`
52-mal, `KISS OF WA` 21-mal, dazu `Lv. 4` und `Schatz des Sandwurms`. Der
Prüfstein ist die **Spielregel, nicht die Optik**: ein Spieler hat genau *eine*
Basis, also kann ein Name an vier weit auseinanderliegenden Orten kein
Spielername sein. Zwei frühere Anläufe scheiterten am Bild — die Schrifthöhe
trennt Banner und Spielernamen nicht (0,40–0,64 gegen 0,60–1,09 Bannerhöhen), und
das Stufenschild taugt nicht als Beweis, es fehlt bei jeder fünften echten Basis.
Drei Orte reichen ausdrücklich nicht: dort sind es meist zwei verschiedene
Spieler, deren Namen die Erkennung gleich gelesen hat.

Die Beschriftungen der Bergbaustützpunkte fallen schon vorher heraus — seit dem
09.09.2026 aber **ausdrücklich** und nicht mehr als Nebenwirkung einer festen
Sättigungsgrenze, die es nicht mehr gibt: `schild_lesen` verwirft, wessen
Schriftfarbe im Band rein ist (S-Median ab `BESCHRIFTUNG_S`).

Zwei Schilder der Stichprobe liest die Erkennung seitdem trotzdem: das
Allianz-Banner `[KURL] Kein Plan Allianz` und ein Gebäudeschild. Sie sind weiße
Schrift auf dunkler Leiste und damit optisch von einem Spielernamen nicht zu
unterscheiden — sie herauszuhalten ist Aufgabe der Spielregel oben, nicht der
Maske. `pruefe_namen.py` zeigt das als „Nicht-Spieler weg 1 / 3".
