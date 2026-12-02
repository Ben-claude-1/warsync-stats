"""Schluchtsturm: Angemeldete auf Team A und B verteilen — wie in der Vorwoche.

    .venv/bin/python -m scripts.cs_service.teams_verteilen VORWOCHE.json BERICHT.json
    .venv/bin/python -m scripts.cs_service.teams_verteilen VORWOCHE.json BERICHT.json --schreiben

`VORWOCHE.json` ist der `csTeamAssign` von vor dem Suchlauf ({name: wert}, z. B.
aus `~/.local/state/warsync/cs_service/sicherungen/`), `BERICHT.json` der Bericht
des Suchlaufs (Feld `zuordnung`: AC/BC/ABC je Angemeldetem).

Geschrieben werden nur `A`/`B` — wer davon gesetzt und wer Ersatz ist, rechnet
danach die Rotation des Werkzeugs (`cs_plan.mjs` → `csRosterGroups`), nicht
dieses Skript. Danach `event_ablauf.py cs --ohne-mitglieder --ohne-suchlauf`.

Die Regeln (Ben, 30.11.2026):

1. **Wer letzte Woche in Team A war (A/AE), bleibt in A; B/BE bleibt in B.**
   Der Wunsch im Spiel zaehlt dann nicht — er wird nur gemeldet.
2. **Neue kommen nach Wunsch**, ohne Wunsch ins kleinere Team, nie ueber 30.
3. **Spielen beide Teams zur selben Zeit (`csTime` A = B), wird der Ueberhang
   gleichmaessig verteilt.** Ueber 20 hinaus wird jeder Ersatz — haette nur ein
   Team Ersatz, steht das andere ohne da, wenn jemand ausfaellt. Am 30.11.2026
   waren es A 20 + 0 und B 20 + 4. Wer wechselt, in dieser Reihenfolge:
   wer sich fuer das kleinere Team gemeldet hat (Neue vor Vorwoche-Spielern),
   dann Neue ohne passenden Wunsch; jeweils der Schwaechste zuerst — er waere
   im grossen Team am ehesten Ersatz geworden. Spielen die Teams zu
   verschiedenen Zeiten, gilt das nicht: dort kann ein Ersatz nicht einfach im
   anderen Team aushelfen, und der Wunsch nach der Uhrzeit wiegt schwerer.
"""
from __future__ import annotations

import json
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

MAX_TEAM = 30          # 20 gesetzt + 10 Ersatz
GESETZT = 20
SICHERUNGEN = Path.home() / ".local/state/warsync/cs_service/sicherungen"


def psql(sql: str) -> str:
    return subprocess.run(["docker", "exec", "supabase-db", "psql", "-U", "postgres", "-At",
                           "-c", sql], capture_output=True, text=True, check=True).stdout


def verteilen(vorwoche: dict, zuordnung: dict, kraft: dict, gleichzeitig: bool):
    """Gibt ({name: 'A'|'B'}, Meldungen) zurueck. Reine Rechnung, ohne DB."""
    team_alt = {n: w[0] for n, w in vorwoche.items() if w in ("A", "AE", "B", "BE")}
    jetzt = {n: w for n, w in zuordnung.items() if w and n in kraft}
    wunsch = {n: (w[0] if w in ("AC", "BC") else None) for n, w in jetzt.items()}

    neu, meldungen, neue = {}, [], []
    for n in jetzt:
        if n in team_alt:
            neu[n] = team_alt[n]
            if wunsch[n] and wunsch[n] != team_alt[n]:
                meldungen.append(f"{n}: war {team_alt[n]}, Wunsch {wunsch[n]} — Vorwoche gilt")
        else:
            neue.append(n)

    def groesse(t):
        return sum(1 for v in neu.values() if v == t)

    for n in sorted(neue, key=lambda x: -kraft.get(x, 0)):
        t = wunsch[n] or ("A" if groesse("A") <= groesse("B") else "B")
        if groesse(t) >= MAX_TEAM:
            t = "B" if t == "A" else "A"
        neu[n] = t

    if gleichzeitig:
        while True:
            gross, klein = sorted("AB", key=groesse, reverse=True)
            if groesse(gross) <= GESETZT or groesse(gross) - groesse(klein) < 2 \
                    or groesse(klein) >= MAX_TEAM:
                break
            kandidaten = [n for n, v in neu.items() if v == gross
                          and (wunsch[n] == klein or n not in team_alt)]
            if not kandidaten:
                meldungen.append(f"Ueberhang {gross} {groesse(gross)} : {klein} "
                                 f"{groesse(klein)} — niemand ohne Vorwoche-Bindung "
                                 f"oder mit Wunsch {klein} zum Wechseln")
                break
            n = min(kandidaten, key=lambda x: (wunsch[x] != klein, x in team_alt,
                                                kraft.get(x, 0)))
            neu[n] = klein
            grund = f"Wunsch {klein}" if wunsch[n] == klein else "neu, ohne Bindung"
            meldungen.append(f"{n}: {gross} → {klein} (Ueberhang ausgleichen, {grund})")
    return neu, meldungen


def main(argv: list[str]) -> int:
    pfade = [a for a in argv if not a.startswith("--")]
    if len(pfade) != 2:
        print(__doc__)
        return 2
    vorwoche = json.loads(Path(pfade[0]).read_text())
    zuordnung = json.loads(Path(pfade[1]).read_text())["zuordnung"]
    schreiben = "--schreiben" in argv

    aid = psql("select id from alliances where tag='XP33'").strip()
    stand = json.loads(psql(f"select data from ws_planner_state where alliance_id='{aid}' "
                            f"and key='cs'"))
    kraft = {}
    for z in psql(f"select name, coalesce(hero_power,0) from ws_players "
                  f"where alliance_id='{aid}' and active").splitlines():
        n, k = z.rsplit("|", 1)
        kraft[n] = int(k)
    zeiten = stand.get("csTime") or {}
    gleichzeitig = bool(zeiten) and zeiten.get("A") == zeiten.get("B")

    fremd = [n for n, w in zuordnung.items() if w and n not in kraft]
    if fremd:
        print("angemeldet, aber nicht aktiv im Kader:", ", ".join(fremd))
    neu, meldungen = verteilen(vorwoche, zuordnung, kraft, gleichzeitig)

    print(f"Kampfzeit A {zeiten.get('A')} · B {zeiten.get('B')} — "
          f"{'gleichzeitig, Ueberhang wird ausgeglichen' if gleichzeitig else 'getrennt'}")
    for t in "AB":
        namen = sorted((n for n, v in neu.items() if v == t), key=lambda x: -kraft.get(x, 0))
        print(f"\nTeam {t}: {len(namen)} ({min(len(namen), GESETZT)} gesetzt, "
              f"{max(0, len(namen) - GESETZT)} Ersatz)")
        for n in namen:
            herkunft = f"Vorwoche {vorwoche[n]}" if vorwoche.get(n) in ("A", "AE", "B", "BE") \
                else f"neu, Wunsch {zuordnung[n]}"
            print(f"  {n:<24} {kraft.get(n, 0) / 1e6:6.1f} Mio  {herkunft}")
    if meldungen:
        print("\nHinweise:")
        for m in meldungen:
            print("  " + m)

    if schreiben:
        SICHERUNGEN.mkdir(parents=True, exist_ok=True)
        t = datetime.now(UTC)
        sicherung = SICHERUNGEN / f"cs_planner_{t.astimezone():%Y%m%d_%H%M%S}_vor_teams.json"
        sicherung.write_text(json.dumps(stand, ensure_ascii=False, indent=1))
        stand["csTeamAssign"] = neu
        stand["savedAt"] = t.strftime("%Y-%m-%dT%H:%M:%S.") + f"{t.microsecond // 1000:03d}Z"
        stand["csAnmeldungClosed"] = False
        rumpf = json.dumps(stand, ensure_ascii=False).replace("'", "''")
        psql(f"update ws_planner_state set data='{rumpf}'::jsonb "
             f"where alliance_id='{aid}' and key='cs'")
        print(f"\ncsTeamAssign geschrieben (Sicherung: {sicherung}).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
