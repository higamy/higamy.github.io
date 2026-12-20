"""Fetch public Tribal Wars reports and save them as structured data.

Usage (from TW/ReportAnalysis):
    python fetchReports.py en158 reportsToAdd.txt

The text file can be anything containing report IDs: the in-game
"[report]...[/report]" list, public_report links, or bare IDs.
Results go to <world>_reports.json, keyed by report ID. Reports already in
that file are skipped, so new lists can be added at any time.

Options:
    --html DIR   keep the downloaded pages in DIR, and reuse any already there
    --reparse    parse reports again even if they are already saved
"""
import argparse
import html
import json
import re
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path

REQUEST_GAP_S = 0.25
HERE = Path(__file__).resolve().parent


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", "", s))).strip()


def number(s):
    return int(re.sub(r"\D", "", clean(s)))


def first(pattern, s, required=True):
    m = re.search(pattern, s, re.S)
    if not m and required:
        raise ValueError(f"could not find {pattern!r}")
    return m


def units(s):
    """Every unit shown, including zeros."""
    found = re.findall(r"data-unit-count=\"(\d+)\" class='unit-item unit-item-(\w+)", s)
    if not found:
        raise ValueError("unit row is empty")
    return {u: int(n) for n, u in found}


def resources(s):
    """The game leaves out a resource when there is none of it."""
    res = {"wood": 0, "stone": 0, "iron": 0}
    for name, amount in re.findall(r'class="icon header (\w+)"[^>]*>\s*</span>((?:\d|<span class="grey">\.</span>)+)', s):
        res[name] = number(amount)
    return res


def row(label, s):
    m = re.search(rf"<t[dh][^>]*>\s*{label}:\s*</t[dh]>(.*?)</tr>", s, re.S)
    return m[1] if m else None


def pop_left(side):
    return sum(n - side["losses"][u] for u, n in side["troops"].items())


def parse_side(s, label, village_label):
    player = first(r'info_player&amp;id=(\d+)"\s*(?:title="(.*?)")?\s*>(.*?)</a>', row(label, s))
    village = first(r'data-id="(\d+)"><a[^>]*>(.*?)</a>', row(village_label, s))
    name = first(r"^(.*) \((\d+)\|(\d+)\) K\d+$", clean(village[2]))
    quantity, losses = row("Quantity", s), row("Losses", s)
    flag, buffs = row("Flag", s), row("Buffs", s)
    return {
        "playerId": int(player[1]),
        "player": clean(player[3]),
        "tribe": html.unescape(player[2]) if player[2] is not None else None,  # None = no tribe
        "villageId": int(village[1]),
        "village": name[1],
        "x": int(name[2]),
        "y": int(name[3]),
        "troops": units(quantity) if quantity else None,
        "losses": units(losses) if losses else None,
        "flag": clean(flag) if flag else None,
        "buffs": [clean(b) for b in re.split(r"<br\s*/?>", buffs) if clean(b)] if buffs else [],
    }


def parse_report(report_id, page):
    if "Publicized report" not in page or f"public_report/{report_id}" not in page:
        raise ValueError("page is not this public report")
    body = page[page.index("Publicized report"):page.index("For quick copy")]
    at_def = body.index('id="attack_info_def"')
    att = body[body.index('id="attack_info_att"'):at_def]
    rest = body[at_def:]
    dfn = re.split(r'<h4>Espionage|<table id="attack_results"|<div class="no-preview', rest)[0]

    head = first(r"<h3>(.*?)</h3>\s*<h4>(.*?)</h4>\s*<h3>(.*?) (has won|scouted .*?)</h3>", body)
    attacker = parse_side(att, "Attacker", "Origin")
    defender = parse_side(dfn, "Defender", "Destination")
    if defender["troops"] is None and "None of your troops have returned" not in dfn:
        raise ValueError("no defender troops and no reason given")

    # The report names the winner by player name ("X has won"), or says "X scouted Y" for a scout attack.
    winner = clean(head[3])
    if head[4] != "has won":
        result = "attacker"
    elif attacker["player"] != defender["player"]:
        result = "attacker" if winner == attacker["player"] else "defender"
    else:
        # An attack on your own village: the name cannot tell, so the attacker won if anything survived.
        result = "attacker" if pop_left(attacker) else "defender"

    espionage = None
    buildings = re.search(r'id="attack_spy_building_data"[^>]*value="(.*?)"', rest, re.S)
    if buildings:
        relic = row("Relic scouted", rest)
        away = re.search(r'<table id="attack_spy_away">(.*?)</table>\s*</td>', rest, re.S)
        scouted = row("Resources scouted", rest)
        espionage = {
            "resources": resources(scouted) if scouted else None,
            "buildings": {b["id"]: int(b["level"]) for b in json.loads(html.unescape(buildings[1]))},
            "troopsOutside": units(away[1]) if away else None,
            "relic": clean(relic) if relic else None,
        }

    haul = None
    haul_row = row("Haul", rest)
    if haul_row:
        total = first(r"<td>([^/]*?(?:</span>[^/]*?)*)/((?:\d|<span class=\"grey\">\.</span>)+)</td>", haul_row)
        haul = {**resources(haul_row), "total": number(total[1]), "capacity": number(total[2])}

    damage = []
    for source in ("rams", "catapults"):
        text = row(f"Damage by {source}", rest)
        if text:
            m = first(r"^The (.+) has been damaged and downgraded from level (\d+) to level (\d+)$", clean(text))
            damage.append({"by": source, "building": m[1], "from": int(m[2]), "to": int(m[3])})

    return {
        "time": datetime.strptime(clean(head[2]), "%b %d, %Y %H:%M:%S").isoformat(),
        "title": clean(head[1]),
        "winner": result,
        "luck": float(first(r'<td class="nobg"[^>]*><b>(-?[\d.]+)%</b>', body)[1]),
        "morale": int(first(r"Morale: (\d+)%", body)[1]),
        "nightBonus": "Night bonus for the defender" in body,
        "attacker": attacker,
        "defender": defender,
        "espionage": espionage,
        "haul": haul,
        "damage": damage,
        "paladinXp": [
            {"paladin": clean(n), "xp": number(x)}
            for n, x in re.findall(r"unit_knight\.webp[^>]*>([^<]*)</th>\s*<td[^>]*>\s*<img[^>]*green_plus[^>]*>\s*([\d.]+) XP", rest)
        ],
    }


def download(world, report_id):
    req = urllib.request.Request(
        f"https://{world}.tribalwars.net/public_report/{report_id}", headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        page = r.read().decode("utf-8")
    time.sleep(REQUEST_GAP_S)
    return page


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("world")
    ap.add_argument("list", type=Path)
    ap.add_argument("--html", type=Path)
    ap.add_argument("--reparse", action="store_true")
    args = ap.parse_args()

    out = HERE / f"{args.world}_reports.json"
    reports = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}
    ids = list(dict.fromkeys(re.findall(r"\b[0-9a-f]{32}\b", args.list.read_text(encoding="utf-8"))))
    todo = [i for i in ids if args.reparse or i not in reports]
    print(f"{len(ids)} IDs in the list, {len(todo)} to process")

    failed, in_a_row = [], 0
    for report_id in todo:
        try:
            cached = args.html / f"{report_id}.html" if args.html else None
            if cached and cached.exists():
                page = cached.read_text(encoding="utf-8")
            else:
                page = download(args.world, report_id)
                if cached:
                    args.html.mkdir(parents=True, exist_ok=True)
                    cached.write_text(page, encoding="utf-8")
            reports[report_id] = parse_report(report_id, page)
            in_a_row = 0
        except Exception as e:
            failed.append(report_id)
            in_a_row += 1
            print(f"FAILED {report_id}: {e}")
            if in_a_row >= 8:
                print("Stopping: 8 failures in a row")
                break

    # One report per line keeps the file compact and the git diffs readable.
    ordered = sorted(reports.items(), key=lambda kv: (kv[1]["time"], kv[0]))
    lines = ",\n".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in ordered)
    out.write_text("{\n" + lines + "\n}\n", encoding="utf-8", newline="\n")
    print(f"{len(reports)} reports saved in {out.name}, {len(failed)} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
