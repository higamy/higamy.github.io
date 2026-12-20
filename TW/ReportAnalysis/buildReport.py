"""Build a self-contained HTML attack summary from <world>_reports.json.

Usage (from TW/ReportAnalysis):
    python buildReport.py en158

Writes <world>_summary.html from reportTemplate.html. Village, player and tribe
files come from the game's world data. They are cached in the system temp folder
and downloaded again only when over an hour old, as the game asks.
"""
import argparse
import json
import re
import tempfile
import time
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote_plus

HERE = Path(__file__).resolve().parent
UNITS = ["spear", "sword", "axe", "spy", "light", "heavy", "ram", "catapult", "knight", "snob", "militia"]
# Farm space per unit, from interface.php?func=get_unit_info
POP = dict(zip(UNITS, [1, 1, 1, 2, 4, 6, 5, 8, 10, 100, 0]))
BUILDINGS = ["main", "barracks", "stable", "garage", "watchtower", "snob", "smith", "place", "statue", "market",
             "wood", "stone", "iron", "farm", "storage", "hide", "wall"]
DAMAGED = {"Headquarters": "main", "Barracks": "barracks", "Stable": "stable", "Workshop": "garage",
           "Watchtower": "watchtower", "Academy": "snob", "Smithy": "smith", "Rally point": "place",
           "Statue": "statue", "Market": "market", "Timber camp": "wood", "Clay pit": "stone",
           "Iron mine": "iron", "Farm": "farm", "Warehouse": "storage", "Hiding place": "hide", "Wall": "wall"}
# Tribes to draw in red alongside the defending tribe, even if no report involves them.
ENEMY_ALLIES = {"en158": ["Jim Jam Ninjaz"]}
KINDS = ["Nuke", "Half nuke", "Fang", "Fake", "Scout", "Unlabelled"]


def world_file(world, name):
    cache = Path(tempfile.gettempdir()) / "tw-world-data" / world / f"{name}.txt"
    if not cache.exists() or time.time() - cache.stat().st_mtime > 3600:
        cache.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(f"https://{world}.tribalwars.net/map/{name}.txt", timeout=60) as r:
            cache.write_bytes(r.read())
    rows = [line.split(",") for line in cache.read_text(encoding="utf-8").splitlines() if line]
    return rows, datetime.fromtimestamp(cache.stat().st_mtime)


def kind_of(title):
    """The label the sender put in the command name, e.g. "(HALF NUKE 50.1% ...)"."""
    m = re.search(r"- \((HALF NUKE|NUKE|FANG|FAKE|SCOUT)\b", title)
    return m[1].capitalize() if m else "Unlabelled"


def pop(troops):
    return sum(POP[u] * n for u, n in (troops or {}).items())


def as_list(troops):
    return [troops.get(u, 0) for u in UNITS] if troops else None


def last_known(reports):
    """The latest state the reports show for every village in them. Reports must be oldest first."""
    info = {}
    for r in reports:
        a, d, e = r["attacker"], r["defender"], r["espionage"]
        s = info.setdefault(a["villageId"], {})
        s["sent"] = {"t": r["time"], "kind": r["kind"], "to": d["villageId"], "troops": as_list(a["troops"]),
                     "left": as_list({u: n - a["losses"][u] for u, n in a["troops"].items()})}
        s["sentCount"] = s.get("sentCount", 0) + 1

        t = info.setdefault(d["villageId"], {})
        t["hits"] = t.get("hits", 0) + 1
        t["kinds"] = dict(Counter(t.get("kinds", {})) + Counter([r["kind"]]))
        t["last"] = r["time"]
        t["owner"] = d["player"]
        t["killed"] = t.get("killed", 0) + pop(d["losses"])
        t["lost"] = t.get("lost", 0) + pop(a["losses"])
        sources = t.setdefault("from", [])
        if a["villageId"] not in sources:
            sources.append(a["villageId"])
        if d["troops"]:
            t["wiped"] = []
            t["home"] = {"t": r["time"], "troops": as_list({u: n - d["losses"][u] for u, n in d["troops"].items()})}
            # The whole report, for the popup. What it scouted is already in the fields below.
            t["report"] = {
                "t": r["time"], "title": r["title"], "winner": r["winner"], "luck": r["luck"], "morale": r["morale"],
                "night": r["nightBonus"], "haul": r["haul"], "damage": r["damage"], "scouted": bool(e),
                "att": {"player": a["player"], "village": a["village"], "x": a["x"], "y": a["y"], "flag": a["flag"],
                        "buffs": a["buffs"], "troops": as_list(a["troops"]), "losses": as_list(a["losses"])},
                "def": {"player": d["player"], "village": d["village"], "x": d["x"], "y": d["y"], "flag": d["flag"],
                        "buffs": d["buffs"], "troops": as_list(d["troops"]), "losses": as_list(d["losses"])},
            }
        elif "home" in t:
            # No attacker came back, so something at home beat this attack since troops were last seen.
            t["wiped"].append({"t": r["time"], "kind": r["kind"], "pop": pop(a["troops"])})
        if e:
            # Scouted levels are already the levels after this attack's damage.
            # The game leaves out buildings at level 0.
            t["build"] = {"t": r["time"], "levels": {b: e["buildings"].get(b, 0) for b in BUILDINGS}}
            t["res"] = {"t": r["time"], **e["resources"]}
            if e["troopsOutside"]:
                t["out"] = {"t": r["time"], "troops": as_list(e["troopsOutside"])}
            if e["relic"]:
                t["relic"] = e["relic"]
        for dm in r["damage"]:
            key = DAMAGED[dm["building"]]
            b = t.setdefault("build", {"t": r["time"], "levels": {}})
            b["levels"][key] = dm["to"]
            if not e:
                b["damagedSince"] = r["time"]
    return info


def totals(reports):
    lost, killed, dmg = Counter(), Counter(), Counter()
    for r in reports:
        lost.update(r["attacker"]["losses"])
        killed.update(r["defender"]["losses"] or {})
        for dm in r["damage"]:
            dmg[DAMAGED[dm["building"]]] += dm["from"] - dm["to"]
    return {
        "n": len(reports),
        "villages": len({r["defender"]["villageId"] for r in reports}),
        "unknown": sum(r["defender"]["troops"] is None for r in reports),
        "sentPop": sum(pop(r["attacker"]["troops"]) for r in reports),
        "lostPop": pop(lost),
        "killedPop": pop(killed),
        "lost": as_list(lost),
        "killed": as_list(killed),
        "dmg": dict(dmg),
        "haul": sum(r["haul"]["total"] for r in reports if r["haul"]),
    }


def grouped(reports, key):
    groups = defaultdict(list)
    for r in reports:
        groups[key(r)].append(r)
    return {k: totals(v) for k, v in groups.items()}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("world")
    world = ap.parse_args().world
    saved = json.loads((HERE / f"{world}_reports.json").read_text(encoding="utf-8"))
    # Attacks on your own villages (e.g. a paladin test) are left out.
    reports = sorted((dict(r, kind=kind_of(r["title"])) for r in saved.values()
                      if r["attacker"]["playerId"] != r["defender"]["playerId"]), key=lambda r: r["time"])
    info = last_known(reports)

    villages, fetched = world_file(world, "village")
    players = {int(p[0]): p for p in world_file(world, "player")[0]}
    allies = {unquote_plus(a[1]): int(a[0]) for a in world_file(world, "ally")[0]}
    # The attacking tribe is drawn in blue and the defending tribe in red.
    tribe_names = [Counter(r[s]["tribe"] for r in reports).most_common(1)[0][0] for s in ("attacker", "defender")]
    red_names = [tribe_names[1]] + ENEMY_ALLIES.get(world, [])
    sides = {allies[tribe_names[0]]: 0, **{allies[n]: 1 for n in red_names}}
    names = {i: n for n, i in allies.items()}

    # Villages of the blue and red tribes in full, everything else as bare coordinates.
    owners, owner_index, shown, others = [], {}, [], []
    for v in villages:
        vid, x, y, pid, points = int(v[0]), int(v[2]), int(v[3]), int(v[4]), int(v[5])
        p = players.get(pid)
        tribe = int(p[2]) if p else 0
        if tribe in sides or vid in info:
            if pid not in owner_index:
                owner_index[pid] = len(owners)
                owners.append([unquote_plus(p[1]) if p else "Barbarian",
                               sides.get(tribe, -1), names.get(tribe, "no tribe")])
            shown.append([vid, unquote_plus(v[1]), x, y, owner_index[pid], points])
        else:
            others.append((x, y))
    xs, ys = [m[2] for m in shown], [m[3] for m in shown]
    box = [min(xs) - 5, min(ys) - 5, max(xs) + 5, max(ys) + 5]
    others = [c for x, y in others if box[0] <= x <= box[2] and box[1] <= y <= box[3] for c in (x, y)]
    missing = set(info) - {m[0] for m in shown}
    if missing:
        print(f"Note: {len(missing)} villages in the reports are not in the world data")

    hours = defaultdict(Counter)
    for r in reports:
        hours[r["time"][:13]][r["kind"]] += 1

    data = {
        "world": world, "tribes": tribe_names, "redTribes": red_names, "attacker": reports[-1]["attacker"]["player"],
        "start": reports[0]["time"], "end": reports[-1]["time"], "mapTime": fetched.isoformat(timespec="minutes"),
        "pop": [POP[u] for u in UNITS], "buildings": BUILDINGS, "kinds": KINDS,
        "total": totals(reports),
        "byKind": grouped(reports, lambda r: r["kind"]),
        "byDefender": grouped(reports, lambda r: r["defender"]["player"]),
        "hours": hours, "owners": owners, "villages": shown, "others": others, "box": box, "info": info,
    }
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    page = (HERE / "reportTemplate.html").read_text(encoding="utf-8").replace("/*DATA*/null", blob)
    out = HERE / f"{world}_summary.html"
    out.write_text(page, encoding="utf-8", newline="\n")
    print(f"{out.name}: {len(reports)} reports, {len(shown)} tribe villages, {len(page) // 1024} KB")


if __name__ == "__main__":
    main()
