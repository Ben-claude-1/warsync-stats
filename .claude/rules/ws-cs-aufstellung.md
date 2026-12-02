---
paths:
  - "src/core/rotation.js"
  - "src/core/state.js"
  - "src/core/png.js"
  - "src/ui/ws.js"
  - "src/ui/cs.js"
  - "src/ui/buildings.js"
  - "src/ui/wsmap.js"
  - "tests/ws_*.spec.js"
  - "tests/cs_*.spec.js"
  - "tests/schluchtsturm_*.spec.js"
---

# Aufstellung Wüstensturm/Schluchtsturm: Gebäude, Typen, Verteilung

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Gemischte T1-Typen je Gebäude (seit 14.09.2026)

„When making the teams for each building, try to have mix types — avoid only
tanks." (Cocojamb, 14.09.2026). Ein Gebäude, an dem nur Tanks stehen, fällt
gegen den passenden Konter geschlossen um. `autoAssign` verteilte bis dahin
stur Index für Index gegen die Slot-Folge und kannte `t1_type` gar nicht.

**Umsortiert wird nur innerhalb einer Runde der Slot-Folge** (`typenMischen` in
`src/core/rotation.js`). Die Folge ist reihum gebaut: erst bekommt jedes Gebäude
seinen ersten Platz, dann jedes seinen zweiten. Wer in derselben Runde steht, ist
damit gleich stark eingestuft — sie untereinander zu tauschen ändert die
Stärke-Leiter nicht, sondern nur, an welches Gebäude jemand geht. Über
Rundengrenzen hinweg zu tauschen hieße dagegen, einen Schwächeren auf ein
wichtigeres Gebäude zu setzen; das ist eine andere Entscheidung und nicht diese.

**Ein T/A/M-Trio je Gebäude geht rechnerisch nicht auf.** XP33 hatte am
14.09.2026 **56 Tanks, 19 Air und 8 Missile** (16 ohne Eintrag) — die knappen
Typen reichen nicht für jedes Gebäude. Das Ziel ist deshalb nicht „überall alle
drei", sondern „den seltenen Typ dorthin, wo er noch fehlt". Über einen echten
Verteilungslauf gemessen kam dabei kein einziges sortenreines Gebäude heraus.

**Unbekannter Typ zählt als halb vertreten** — besser als eine Dopplung,
schlechter als ein Typ, der dem Gebäude noch ganz fehlt. Sonst zöge ein Spieler
ohne Eintrag jede Runde den Platz, der einem bekannten Typ mehr nützt.

Die Zonen-Zugehörigkeit und der Phase-2-Wechsel hängen weiterhin am Gebäude bzw.
an der Stärke-Reihenfolge und sind davon unberührt: die Menge der Gebäude-Plätze
ist dieselbe, nur die Paarung Spieler↔Gebäude ändert sich.

**Der Schluchtsturm folgt derselben Logik** (`csAutoAssign`): auch dort trifft
eine Reihum-Folge Index für Index auf die nach Stärke sortierten Spieler. Ein
Unterschied zählt: die Folge besteht dort aus **drei** Gruppen — Energieturm,
Datenzentren, Probenlager —, und die werden **getrennt** gemischt. Über die
Grenze hinweg zu tauschen verschöbe jemanden zwischen „dort stehen die Starken"
und „dort stehen die Schwächsten", und genau das ist die Stärke-Leiter aus dem
Abschnitt weiter unten. Der Energieturm hat als einzelnes Gebäude nichts zu
tauschen; er bleibt reine Stärke.

Getestet in `tests/ws_typen_mischen.spec.js` und
`tests/schluchtsturm_verteilung.spec.js` — beide Tests sind gegengeprüft: mit der
alten Zuteilung werden sie rot, mit der neuen grün. Im Schluchtsturm prüft ein
zweiter Test ausdrücklich, dass kein Spieler die Gruppengrenze überspringt.

### Assassinen halten kein Gebäude (Wüstensturm)

Bis zur Öffnung des Silos um Min 10:00 bewegen sich die Assassinen frei und nullen
Gegner — sie haben **keine feste Zuordnung**. Vorher standen sie als Stärkste vorn
im Pool und bekamen von `autoAssign` denselben Phase-1-Gebäudeplatz wie alle
anderen; die Ansage behauptete damit eine Stellung, die im Spiel niemand hält, und
das Gebäude galt als besetzt, obwohl niemand dort blieb.

Der Schnitt sitzt in `autoAssign` (`src/ui/buildings.js`): die Slot-Folge `slotSeqE`
wird erst **hinter** den Assassinen abgezählt (`bldPool = ph1.slice(assN)`). Die
wichtigsten Gebäude gehen damit an Arsenal und Söldner, die sie ab Min 10 räumen —
`z5Count` zählt deshalb nur noch diese beiden, denn wer kein Gebäude hatte, räumt
auch keins.

Vier Dinge, die zusammengehören:

- **Assassine und Gebäude schließen sich aus.** Wer im Rollen-Slot `ass` landet,
  verliert `bldAssign`/`bldAssignPh2`; wer von dort auf ein Gebäude gezogen wird,
  ist keiner mehr und wird Zonen-Spieler (`moveChip` in `src/ui/vs.js` führt `ass`
  bewusst nicht mehr in `_actualRole`). Beides zugleich wäre genau der Zustand, den
  es nicht geben darf.
- **Sie stehen unter der Karte, nicht darauf** — wie der Ersatz. In Phase 1 fehlen
  sie in jeder Zone, deshalb tragen der Streifen unter dem Kartenbild
  (`renderWSMapSvg`), der Kasten unter den Zonen-Karten (`wsZoneCards`), die
  Canvas-Karte (`_buildWSCardsCanvas` in `src/core/png.js`) und der Block
  `⚔ ASSASSINEN` in der Mail sie nach. Ohne das fehlten die stärksten Spieler im
  geposteten Phase-1-Bild vollständig.
- **Die Höhe des Streifens muss vor dem ersten Strich feststehen** (`assH`) — im
  SVG geht sie in die viewBox, dieselbe Regel wie beim Ersatz-Band.
- **In Phase 2 ändert sich nichts.** Ab Min 10:00 stehen die Assassinen wie gehabt
  in der Z5-Spalte am Silo; der Streifen darunter entfällt dort.

Getestet in `tests/ws_assassinen.spec.js`.

### Gebäude-Reihenfolge und Slots: eine Vorgabe, nicht drei

Die Reihenfolge in der Karte „📋 Gebäude-Strategie" entscheidet, welches Gebäude
die stärksten Spieler bekommt — `autoAssign` zählt die Slot-Folge in genau dieser
Reihenfolge ab. Sie stand als Literal an **drei** Stellen: `src/core/state.js`
sowie `moveBldPrio` und `renderStrategyCard` in `src/ui/buildings.js`. Drei Kopien
laufen auseinander, sobald jemand nur eine anfasst, und dann zeigt die Karte eine
andere Reihenfolge, als das Verschieben zugrunde legt. Sie steht deshalb nur noch
in `BLD_ORDER_DEFAULT` / `bldSlotsDefault()` in `src/core/state.js`.

Vorgabe seit dem 03.09.2026 ist der Stand, den XP33 eingestellt hatte: **Silo
zuerst** (80/s, ab Min 10 das wertvollste Einzelgebäude), dann die beiden
Ölraffinerien, dann die Lazarette; Arsenal und Söldnerfabrik hinten und mit `0`
Slots, weil Assassinen und Sammler Phase 2 abdecken. Team B hält die
Ölraffinerien mit vier statt zwei Plätzen — die Slots sind Kapazität, kein
Sollwert, und die Asymmetrie ist gewollt.

Drei Dinge, die zusammengehören:

- **Kopieren, nicht durchreichen.** `changeBldSlot` schreibt mit `bs[key]=…`
  direkt in das Objekt, das `getBldSlots` liefert. Käme dort die Vorgabe selbst
  heraus, veränderte ein Klick auf `+` den Standard für beide Teams und jede
  weitere Allianz — nach dem ersten Klick wäre der Standard nicht mehr der
  Standard. Deshalb `Object.freeze` auf der Liste und eine **Funktion** für die
  Slots, die jedes Mal ein frisches Objekt baut.
- **„↺ Standard" setzt nur die Reihenfolge zurück**, nicht Slots, Aufstellung
  oder Einteilung. Der Knopf sitzt in der Strategie-Karte direkt über den ▲▼ und
  fragt vorher nach: zwölf Gebäude von Hand zu sortieren ist Arbeit, und ein
  Fehlgriff wäre sie los. Bei bereits gültigem Standard ist er ausgegraut.
  Der Wochen-Reset (`resetWSAnmeldung`) fasst die Reihenfolge weiterhin **nicht**
  an — die andere Allianz hat ihre eigene und würde sie sonst beim Wochenwechsel
  verlieren.
- **Ein gekürzter Stand zählt als keiner.** `bldOrder()` nimmt einen gespeicherten
  Wert erst ab zwölf Einträgen; sonst verschwänden die fehlenden Gebäude aus der
  Karte, ohne dass jemand sie entfernt hätte.

Die Rückfrage läuft über den `trs()`-Umweg um `window.confirm`, und die
Anzeigeschicht faltet dabei jeden Zeilenumbruch zu einem Leerzeichen — der
Schlüssel in `I18N_EN` darf deshalb **kein** `\n` enthalten, sonst greift er nie.

Getestet in `tests/ws_gebaeude_standard.spec.js`.

### Kartenhälfte, Spawnzonen und Einstellungsvarianten (Schluchtsturm)

Die Auto-Verteilung belegte bis dahin immer alle zwölf Gebäude. Das passt für
**Ordnungshüter** — eine Allianz allein gegen zwei, die die ganze Karte abdecken
muss. Für **Morgenbringer** stimmt es nicht: das sind zwei Allianzen, die sich die
Karte teilen, und wer alles beplant, plant die Hälfte für jemand anderen mit.

Drei Einstellungen unter „⚙ Erweitert", alle **je Team**:

| Einstellung | Werte | wirkt |
|---|---|---|
| Bespielte Kartenhälfte | `ganz` · `links` · `rechts` (`CS_SEITEN`) | sperrt die Gebäude der anderen Hälfte |
| Gebäude an den Spawnzonen | `aus` · `eigen` · `gegner` (`CS_SPAWN_REGEL`) | sperrt die Gebäude vor einer Spawnzone |
| Einstellungsvariante | frei benannt, max. `CS_PRESET_MAX` | speichert und lädt beides samt Sollstärken |

**Die Spawn-Regel gibt es in beide Richtungen, und das ist Absicht.** Vor jeder
Spawnzone stehen dauernd Spieler, die auf ihren Teleport-Cooldown warten. Am
*eigenen* Spawn heißt das, dass die Gebäude nebenbei mitgenommen werden — es muss
niemand fest hin. Am *gegnerischen* heißt es das Gegenteil: was man dort nimmt, ist
sofort wieder weg. Welche Lesart gilt, entscheidet der Nutzer, nicht der Code.
Welche Gebäude gemeint sind, steht ausgeschrieben in `CS_SPAWN_BLD` — Datenzentren
vor dem Nord-Spawn (Ordnungshüter), Probenlager vor den Süd-Spawns (Morgenbringer).

Vier Dinge, die nicht wegoptimiert werden dürfen:

- **`csEffSlots` füllt die frei gewordenen Plätze wieder auf.** Sperrt man eine
  Hälfte, bleiben sonst genau die Spieler ohne Gebäude stehen, die vorher drüben
  standen. Aufgefüllt wird reihum über die verbliebenen Startgebäude, wie schon in
  `csAutoAssign`. Die eingestellte Sollstärke bleibt daneben unverändert stehen und
  gilt wieder, sobald die Sperre fällt.
- **`csKapazitaet` warnt, wenn es nicht aufgeht.** „Nur links" plus „eigenen Spawn
  aussparen" lässt bei Morgenbringern nur Energieturm und Datenzentrum I übrig: bei
  `CS_MAXCAP` 5 sind das 10 Plätze plus 5 Assassinen für 20 Spieler. Ohne die
  Warnung fielen fünf still in „nicht zugewiesen".
- **Energieturm und Labor gehören zu jeder Hälfte** (`CS_MITTE`). Beide stehen in
  `CS_ANCHOR` auf `x:194`, also auf der Mittelachse; ihr `side` dort ist nur ein
  Tiebreak fürs SVG-Layout und taugt nicht als Aussage. Wer stattdessen `side`
  abfragt, verliert bei „nur rechts" den Energieturm — das wertvollste Dauergebäude.
- **`csPresetLoad` stempelt die Slots auf die Fraktion des Zielteams.** Sonst rechnet
  `csGetSlots` die geladenen Zahlen beim nächsten Zugriff auf die Vorgaben zurück,
  weil `f` und `m` noch aus der gespeicherten Variante stammen — die Variante wäre
  sofort wieder weg.

**Eine Variante gehört zu einer Fraktion, nicht zu einem Team.** Welches Team welche
Fraktion spielt, wechselt wöchentlich; der Zuschnitt hängt dagegen fest an der
Fraktion, weil die Karte asymmetrisch ist. Daraus folgen drei Dinge:

- **Eindeutig ist `(name, faction)`, nicht der Name** (`csPresetFind`). „XP33-Aufstellung
  alt" gibt es sinnvollerweise für beide Fraktionen; ein reiner Namensvergleich träfe
  beim Überschreiben die falsche.
- **Die Auswahlliste gruppiert nach Fraktion**, die des Teams zuerst. Die fremden
  bleiben sichtbar — verstecken hieße, jemand sucht eine Variante, die da ist.
- **Laden über die Fraktionsgrenze fragt nach.** Erlaubt, aber fast immer ein
  Versehen: die Sollstärken sind um den anderen Spawn herum gebaut.

Das `label` eines `<optgroup>` ist ein Attribut und kein Textknoten — der
i18n-Observer fasst es nicht an. Der Fraktionsname dort läuft deshalb ausdrücklich
über `trs()`.

Varianten liegen im `cs`-Payload von `ws_planner_state` (`csPresets`), nicht unter
einem eigenen Key — damit teilen sie Speichern, Auflösen und Mandantentrennung mit
dem übrigen Schluchtsturm-Stand. Sie speichern die Aufstellung selbst nicht; die
entsteht beim nächsten Auto-Verteilen neu.

Getestet in `tests/schluchtsturm_varianten.spec.js`.

### Die Stärke-Leiter der Auto-Verteilung (Schluchtsturm)

`csAutoAssign` verteilt in **einer** Reihenfolge, und die ist die Stärke:

1. die Stärksten werden **Assassinen** (Ziel Hochsicherheitslabor, kein Startgebäude),
2. dann der **Energieturm** (`CS_TURM`) — er wird voll besetzt, bevor ein
   Datenzentrum überhaupt jemanden bekommt,
3. dann gleichmäßig die **Datenzentren** (`CS_DZ`), reihum über beide,
4. **zuletzt die Probenlager** (`CS_LAGER`). Mit 15/s bringen sie am wenigsten ein
   und werden nicht umkämpft; dort stehen die Schwächsten richtig.

**Der Energieturm ist eine eigene Stufe, kein Teil der Gruppe „vorne"** (seit
16.09.2026). Er bringt mit 50/s mehr als beide Datenzentren zusammen (je 20/s)
und wird am härtesten umkämpft. Reihum über alle drei verteilt bekam er nur
jeden dritten Spieler — bei den Ordnungshütern die Ränge 6, 9, 12, 15 und 18 —
und stand damit mit derselben Mannschaft da wie ein halb so wertvolles
Datenzentrum. Heute sind es die Ränge 6 bis 10.

Zwei Fassungen davor lief Schritt 2 reihum über **alle sieben** Startgebäude. Die
Probenlager bekamen dadurch Spieler aus der Mitte des Feldes, und die beiden
Schwächsten standen am Energieturm und am Datenzentrum.

Vier Dinge, die zusammengehören:

- **Sortiert wird ausdrücklich nach `csPower`, nicht nach der Pool-Reihenfolge.**
  Der Pool ist `fest` (die Stärksten) plus `rotationHaupt`, und letztere stehen in
  der Reihenfolge, wer am längsten aussetzen musste. Wer überhaupt mitspielt, ist
  eine Frage der Fairness — welche Rolle er bekommt, eine der Stärke. Bei der
  Vorgabe (15 Fixplätze, 5 Assassinen) ändert die Sortierung nichts; erst wer die
  Fixplatz-Zahl unter die Zahl der Assassinen senkt, hätte sonst einen
  Rotations-Spieler statt des Stärksten im Labor. Welche Kennzahl gilt, entscheidet
  der Umschalter „Verteilung nach" (T1 ↔ Heldenkraft).
- **Reihum bleibt es innerhalb jeder Gruppe.** Kein Probenlager steht leer,
  solange ein anderes zwei Mann hat, und die Datenzentren gehen nie um mehr als
  einen Mann auseinander.
- **Ein vorgesehenes Gebäude bleibt trotzdem nie leer.** Reicht die Leiter nicht
  bis unten, stopft die Reparatur die Lücke mit dem **schwächsten** Platz eines
  überversorgten Gebäudes. Bei elf Angemeldeten (5 Assassinen, 6 übrig, drei
  Gebäude à 5 Plätzen) verschlänge der volle Energieturm sonst fast alles und
  das zweite Datenzentrum stünde mit 0/s da — teurer als der eine Platz, den der
  Turm dafür abgibt. Die Spitze bleibt am Turm (Ränge 6–9), die Lücken decken
  die Ränge 10 und 11. Danach wird die Folge **stabil nach Gruppe** sortiert;
  ohne das stünde der eingesetzte Platz mitten im Block des Turms und ein
  Schwächerer bekäme das wertvollere Gebäude.
- **Reicht der Kader nicht für alle Plätze, fehlen sie zuerst im Probenlager.**
  Das ist die billigste Lücke, und `csKapazitaet()` meldet sie ohnehin.

**Der T1-Typ mischt nur, wo es eine Wahl gibt.** `typenMischen` läuft je Gruppe
(siehe unten); der Energieturm ist eine Gruppe aus *einem* Gebäude, dort steht
die Spitze des Feldes und es gibt nichts zu tauschen. Gemischt wird zwischen den
beiden Datenzentren und zwischen den Probenlagern. Ein sortenreiner Energieturm
ist damit möglich — ihn aufzubrechen hieße, einen Schwächeren an das wertvollste
Startgebäude zu setzen, und das ist die Entscheidung, die dieser Abschnitt
gerade andersherum trifft.

Getestet in `tests/schluchtsturm_verteilung.spec.js`. Beide neuen Prüfungen sind
gegengeprüft: mit der alten, gemeinsamen Gruppe werden sie rot.

### Die Gebäude-Karten im Übersichtsbild enden am Kartenrand

Unter dem Bild steht der Kasten „WECHSEL-FAHRPLAN", und er wird **nach** den
Gebäude-Karten gezeichnet. Eine Karte, die unter den Kartenrand rutscht, wird
also von ihm zugedeckt — nicht umgekehrt. Sichtbar war das an den untersten
Namen: sie standen im Kasten und waren weiß auf weiß.

Getroffen ist immer die **letzte Karte einer Spalte**, und zwar systematisch:
Probenlager I und II stehen in `CS_ANCHOR` beide auf `y:398` (III und IV
ebenso). Das zweite wird deshalb bei jeder Aufstellung unter das erste
geschoben und sammelt allen Versatz der Spalte ein.

`layout()` in `src/ui/cs.js` schiebt die Spalte deshalb nach dem Setzen von oben
noch einmal **von unten nach oben** zurecht: jede Karte gibt die Grenze für die
darüber vor. Der frühere Lauf war wirkungslos — er rückte zuerst die unterste
Karte an ihren *noch unverschobenen* Vorgänger heran (also um 0) und erst
danach den Vorgänger. Der gewonnene Platz kam bei der untersten nie an.

Passt eine Spalte auch dicht gepackt nicht mehr in die Karte, bleibt der
Überstand stehen: Karten übereinanderzuschieben wäre nicht besser.

Getestet in `tests/cs_karte_rand.spec.js` — gemessen wird an dem, was der Nutzer
sieht: kein Text einer Karte darf unter der Oberkante des Fahrplan-Kastens
liegen.
