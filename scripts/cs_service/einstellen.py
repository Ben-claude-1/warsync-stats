"""Die CS-Einteilung aus dem Werkzeug (`csTeamAssign`) im Spiel setzen.

Ben, 17.11.2026: „das setzen der Spieler funktioniert auch bei Schluchtsturm
genauso wie bei Wuestensturm. du kannst somit das gleiche Skript wie bei
Wuestensturm verwenden, nur auf dem Reiter Schluchtsturm".

Deshalb **kein eigener Einsteller**, sondern `ws_service.einstellen` mit vier
ausgetauschten Teilen — alles andere (Suchfeld, Doppelbeleg Name/Kraft,
Zaehler-Gegenprobe, Ringtausch, erst A dann B) laeuft unveraendert:

1. **Weg:** Events → „Schluchtsturm" → Einsatztruppe A/B → „Verwalten"
   (`cs_service.navigate`), nicht der WS-Weg ueber die Kampfzeit.
2. **Blatt-Tor:** Beim WS erkennt das Tor das Blatt an der Kampfzeit. Beim CS
   kaempfen beide Truppen oft zur selben Zeit (16:00), die Zeit trennt sie also
   nicht — das Blatt ist die Kachel, die angetippt wurde.
3. **Zeile:** Statt des blauen Badges zeigt das CS-Feld den Truppen-Buchstaben
   (`roster.zeile_lesen_cs`). Ein belegtes Feld, dessen Buchstabe nicht sicher
   zu lesen ist, wird `unklar` — dort tippt der Einsteller nicht.
4. **Suchfeld** 85 px tiefer (`suchlauf.SUCHFELD_VERSATZ`), Tipp-Hoehe auf die
   Mitte des CS-Feldes (`feld_dy`).

Der Plan entsteht aus `csTeamAssign`: `soll` ist die Zuordnung selbst, die
Schritte stellen je Blatt erst die Gesetzten, dann die Ersatzleute an.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

from scripts.ws_service import einstellen as ws_einst
from scripts.ws_service import roster as ws_roster
from scripts.ws_service import suchlauf as ws_such
from scripts.ws_service import vision as v
from scripts.ws_service.device import Geraet, GeraetFehler
from scripts.ws_service.navigate import NavigationFehler

from . import navigate, roster, tool
from . import vision_cs as vc
from .suchlauf import CONFIG, SUCHFELD_VERSATZ


def _feld(g: Geraet, bild, box) -> tuple[bool, str | None]:
    """(belegt, Buchstabe) — belegt auch dann, wenn der Buchstabe unsicher ist."""
    x0, y0, x1, y1 = box
    a = bild[y0:y1, x0:x1].astype(int)
    if a.size == 0:
        return False, None
    abw = np.abs(a - g.cfg.get("feld_leer_grau", 181)).max(axis=2)
    if float((abw > 25).mean()) < g.cfg.get("feld_abweichung_schwelle", 0.05):
        return False, None
    return True, vc.feld_buchstabe(bild, box, g.cfg.get("feld_leer_grau", 181),
                                   g.cfg.get("feld_abweichung_schwelle", 0.05))


def zeile_lesen(g: Geraet, bild, y_kopf_ende: int) -> dict:
    """Wie `ws_roster.zeile_lesen` (`platz`, `team_abzeichen`), aus dem CS-Feld."""
    nx0, nx1 = g.cfg["name_box_x"]
    box = (nx0, y_kopf_ende + 8, nx1, y_kopf_ende + 205)
    text = v.ocr(bild, box, psm=6)
    zeilen = [z.strip() for z in text.splitlines() if z.strip()]
    # Das rote Overlay „Bitte um Einsatz fuer Truppe [A]" steht oben rechts im
    # selben Kasten und ist oft die erste Zeile — am 17.11.2026 kam so fuer
    # jeden Bewerber der Name 'Bitte' heraus. Diese Zeilen ueberspringen.
    def _kein_overlay(t: str) -> bool:
        t = t.strip().lower()
        return bool(t) and not (t.startswith("bitte") or "truppe" in t or "einsatz" in t)
    try:
        from scripts.ws_service.ergebnis import SPRACHEN_NAMEN, zeilen_lesen as _zl
        vision = [x["t"] for x in _zl(bild, box, SPRACHEN_NAMEN)]
    except Exception:
        vision = []
    kandidaten = [t.strip() for t in vision if _kein_overlay(t)] or \
                 [t for t in zeilen if _kein_overlay(t)]
    name = kandidaten[0] if kandidaten else ""
    fdy0, fdy1 = g.cfg["feld_dy"]
    felder = {}
    for rolle, schluessel in (("gesetzt", "feld_gesetzt_x"), ("ersatz", "feld_ersatz_x")):
        x0, x1 = g.cfg[schluessel]
        felder[rolle] = _feld(g, bild, (x0, y_kopf_ende + fdy0, x1, y_kopf_ende + fdy1))
    if felder["gesetzt"][0]:
        platz = "gesetzt"
    elif felder["ersatz"][0]:
        platz = "ersatz"
    else:
        platz = "ohne"
    team = felder[platz][1] if platz != "ohne" else None
    return {"name_ocr": name, "kraft": v.kraft(text), "platz": platz,
            "team_abzeichen": team,
            "badge_signal": {r: f[1] or ("?" if f[0] else "-") for r, f in felder.items()}}


def plan_aus_tool(aid: str) -> dict:
    stand = tool.planungsstand(aid)
    soll = {n: w for n, w in (stand.get("csTeamAssign") or {}).items() if w}
    schritte = []
    for blatt in ("A", "B"):
        for wert in (blatt, blatt + "E"):
            for n in sorted(x for x, w in soll.items() if w == wert):
                schritte.append({"blatt": blatt, "name": n, "nach": wert})
    return {"soll": soll, "schritte": schritte, "erzeugt": stand.get("savedAt"),
            "eventDate": "Schluchtsturm"}


def einrichten(g: Geraet) -> None:
    """Die vier Austauschteile in `ws_service.einstellen` einsetzen."""
    fdy0, fdy1 = g.cfg["feld_dy"]
    g.cfg["badge_x"] = {r: sum(g.cfg[k]) // 2 for r, k in
                        (("gesetzt", "feld_gesetzt_x"), ("ersatz", "feld_ersatz_x"))}
    ws_einst.KLICK_DY = (fdy0 + fdy1) // 2
    ws_such._VERSATZ = SUCHFELD_VERSATZ

    def zur_liste(g_, team=None, log=print):
        navigate.zur_teilnehmerliste(g_, team, log=log)
        return {}
    ws_einst.navigate.zur_teilnehmerliste = zur_liste
    ws_einst._blatt_bestimmen = lambda bz, wt, team, basis=None: team.upper()
    ws_einst.roster.zeile_lesen = zeile_lesen


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--schreiben", action="store_true", help="wirklich tippen")
    p.add_argument("--max", type=int, default=200, help="hoechstens so viele Tipps")
    p.add_argument("--team", choices=["A", "B", "a", "b"])
    p.add_argument("--durchgaenge", type=int, default=5)
    p.add_argument("--plan", type=Path, help="fertiges Plan-JSON statt csTeamAssign")
    p.add_argument("--ohne-start", action="store_true",
                   help="BlueStacks laeuft schon — nicht starten/anfassen")
    a = p.parse_args(argv)
    teams = [a.team.upper()] if a.team else ["A", "B"]
    try:
        g = Geraet(json.loads(CONFIG.read_text()))
        einrichten(g)
        if a.ohne_start:
            g.starten = lambda **_: None
        aid = ws_einst.tool.allianz_id(g.cfg["alliance_tag"])
        plan = json.loads(a.plan.read_text()) if a.plan else plan_aus_tool(aid)
        return ws_einst.lauf(g, teams, plan, schreiben=a.schreiben, max_klicks=a.max,
                             durchgaenge=a.durchgaenge, bilder=False, ueber_suche=True)
    except ws_einst.Genug as e:
        ws_einst._log(str(e))
        return 0
    except (ws_einst.EinstellFehler, NavigationFehler, GeraetFehler,
            ws_roster.ScanFehler, roster.MusterAbweichung) as e:
        ws_einst._log(f"ABBRUCH: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
