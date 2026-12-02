---
paths:
  - "scripts/ws_service/ergebnis*.py"
  - "scripts/ws_service/eintragen.py"
  - "scripts/karten_archiv/vision_ocr.swift"
---

# Dienst: Kampfergebnis aus dem Postfach lesen

> Ausgelagert aus `CLAUDE.md` (13.11.2026), Abschnitt „Daten-Layer“. Text unverändert.

### Dienst: Kampfergebnis aus dem Postfach lesen

`scripts/ws_service/ergebnis.py` liest die Rangliste aus der Mail
„[Wüstensturm]-Kampfergebnis!": Basis → Mail → Ordner „Event" → Mail öffnen →
unter „Individuelle Punkte" herunterscrollen. Heraus kommen Platz, Name und
Punkte je Spieler, dazu die Gesamtpunkte beider Allianzen und die Zuordnung zum
Kader. Ohne `--schreiben` bleibt es beim Bericht.

```
.venv/bin/python -m scripts.ws_service.ergebnis            # neuestes Ergebnis
.venv/bin/python -m scripts.ws_service.ergebnis --nr 2     # das zweitneueste
.venv/bin/python -m scripts.ws_service.ergebnis --pruefen  # nur das aktuelle Bild
.venv/bin/python -m scripts.ws_service.ergebnis --schreiben          # lesen und eintragen
.venv/bin/python -m scripts.ws_service.ergebnis --bericht <ordner> --schreiben
.venv/bin/python -m scripts.ws_service.ergebnis --offen --hierbleiben  # die Mail, die gerade offen ist
.venv/bin/python -m scripts.ws_service.ergebnis --offen --alias skyluna=senasinasona
```

**Ältere Ergebnisse nachtragen.** Wer eine ältere Mail von Hand öffnet, liest
sie mit `--offen`: das Skript scrollt sie an den Anfang zurück (dort liest es die
Gesamtpunkte) und navigiert nicht selbst. Zwei Dinge sind dabei anders:

- **Umbenannte Spieler** stehen in der Mail unter dem Namen, der zum Kampf galt.
  `--alias ALT=NEU` (mehrfach möglich) ordnet sie zu; ohne den Hinweis sieht
  kein Abgleich, dass `skyluna` und `senasinasona` dieselbe Spielerin sind.
- **Aussetzen wird nicht geschrieben, wenn der Kader der Folgewoche schon
  steht.** Die Marke käme zu spät, um etwas zu bewirken, und stünde als
  Behauptung über eine Woche da, in der längst gespielt wurde. Das Fehlen selbst
  steht trotzdem im Event.

**`--schreiben` trägt ein** (`eintragen.py`): Gesamtpunkte, Sieg/Niederlage,
Gegner-Server und MVP am Event; `played`/`individual_pts`/`rank` an jeder
Kaderzeile; wer ohne Kaderplatz mitgespielt hat, mit `registered=false`. Wer im
fixierten Kader stand und in der Liste fehlt, bekommt `played=false` — die
Oberfläche zeigt das als „Gefehlt" — **und setzt beim nächsten Wüstensturm aus**
(siehe unten). Die Ersatzbank zählt mit: im Wüstensturm spielen alle 30
gleichzeitig. Entschuldigte und Warteliste setzen nicht aus. Namen ohne
Kadertreffer werden nicht eingetragen, nur gemeldet. Drei Sperren, mit
`--erzwingen` zu übergehen: die Gegenprobe muss aufgehen, mindestens die Hälfte
der Gelesenen muss im Kader des Events stehen (sonst ist es die Mail des
anderen Teams), höchstens zehn Fehlende. Vorher liegt eine Sicherung im
Berichtsordner. Welches Event gemeint ist, ergibt sich aus Datum und Uhrzeit der
Mail; spielen A und B zur selben Zeit, entscheidet der Kader.

Berichte und Belegbilder unter `~/.local/state/warsync/ws_ergebnis/<zeit>/`.
Erster Lauf am 11.09.2026: 28 Spieler, 26 sofort zugeordnet, alle Gegenproben grün.

Fünf Dinge, die nicht wegoptimiert werden dürfen:

- **Der Platz kommt aus der Reihenfolge auf dem Bildschirm** — weder aus der
  Platzziffer (verzierte Schrift, aus 11 wird 17) noch aus der Punktzahl.
  Nach Punkten zu sortieren lässt ausgerechnet die Zahl über den Platz
  entscheiden, die falsch gelesen sein kann: im Test rutschte Republica58 mit
  einer verdeckten Ziffer von Platz 2 auf Platz 24, ohne dass es auffiel. Die
  Bilder werden über gemeinsame Zeilen aneinandergelegt (`_einfuegen`).
- **Drei Gegenproben**: Punkte fallen von oben nach unten, gelesene
  Platzziffern passen zur Position, und jedes Bild teilt eine Zeile mit dem
  vorigen — sonst fehlt dazwischen etwas.
- **Gelesen wird mit Lage** (`vision_ocr.swift --boxen`): Platz, Name und
  Punkte sind drei getrennte Texte, und erst die Lage sagt, was zu einer Zeile
  gehört. Die Mails im Ordner werden über ihren Titel gesucht, nicht über eine
  Stelle — eine neue Mail oben verschiebt alle anderen. Gesperrt geschriebene
  Namen (`H  A  N  A  N`) liefert Vision als Einzelstücke nebeneinander; alles
  rechts vom Namen auf seiner Höhe gehört deshalb dazu.
- **Die übrigen Lesungen zählen mit.** Jede Zeile steht in mehreren Bildern,
  und gewonnen hat die häufigste Lesung. Chinesische Zeichen liest Vision aber
  jedes Mal anders: `小木瓜lemon` kam über dieselben Bilder einmal als Treffer
  heraus und einmal als `[331/lmn`. Bleibt ein Name offen, treten deshalb die
  anderen Lesungen gegen den Rest-Kader an, mit der strengen Schwelle der
  ersten Runde und nur, wenn alle Treffer auf denselben Spieler zeigen.
  Verglichen wird dabei im **Skelett**: griechische und kyrillische Buchstaben
  auf ihr lateinisches Gegenstück gebracht. Griechisch kann Vision gar nicht,
  `ΧΑΣΑΠΗΣ` kommt als `XAZANHM` oder `ХАZАПНЕ` an.
- **Namen liest Vision mit Japanisch vorn, alles andere mit Englisch/Deutsch**
  (`SPRACHEN_NAMEN` / `SPRACHEN_TEXT`). Mit Englisch/Deutsch kam von
  `V ベジータ王子` nur `v` an; Japanisch *hinter* Englisch änderte gar nichts,
  die erste Sprache entscheidet. Über die drei Läufe vom 11.09.2026 (80 Zeilen)
  ging dabei kein lateinischer Name verloren, zugeordnet stieg von 78 auf 80.
  Datum und Kopf bleiben bei Englisch/Deutsch: mit Japanisch vorn wurde aus
  `22:30:13` einmal `22:30:73`, und an der Uhrzeit hängt, welches Event gemeint
  ist. Zeichen in voller Breite (`［XP33］`) fängt NFKC in `zeilen_lesen` ab.
  `vision_ocr.swift` nimmt die Sprachen dafür als `--sprachen`; ohne die Angabe
  liest es wie bisher, das Kartenarchiv ist davon nicht berührt.
