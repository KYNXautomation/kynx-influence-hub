"""Import "KYNX Creator's Information and Campaigns.xlsx" into the Supabase creator database.

Run:   python -I scripts/kynx_creators_import.py "C:/path/KYNX Creator's Information and Campaigns.xlsx"
Needs: $env:SUPABASE_SERVICE_KEY set in your own terminal (the Supabase secret key). Never put it in a file.
Check: python -I scripts/kynx_creators_import.py --check
Safe to run again: creators keep what staff entered (only empty fields are filled); contract, talent manager and
the tracker's campaign rows follow the sheet.

Only these columns are read, by header name: from the creator tabs the name, TikTok/Instagram/Facebook links, content
niche and talent manager; from the four tracker tabs the project date, creator, posted link, brand, campaign and deal
status. Phones, addresses, birthdays, bank details, rates, money, SI/TIN and the Brand Database are never read.
"""

import os
import re
import sys
import unicodedata

# -I leaves the script's own folder off the path; crm_import.py sits next to this file.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crm_import import URL, blanks, parse_date, text_or_none, upsert  # noqa: E402

ROSTERS = {"KYNX Exclusive Creators": "Exclusive", "KYNX Non Exclusive Creators": "Non-exclusive"}
TRACKERS = [
    "Exclusive Tracker without SI from KYNX",
    "Exclusive Tracker with SI from KYNX",
    "Non-Exclusive Tracker without SI from KYNX",
    "Non-Exclusive Tracker with SI from KYNX",
]


def clean(value):
    return re.sub(r"\s+", " ", str(value or "")).strip()


def handle(link):
    # Only a profile link counts: a TikTok search link ("tiktok.com/search?q=...") names nobody.
    match = re.search(r"tiktok\.com/@([A-Za-z0-9_.]+)", str(link or ""))
    return match.group(1).lower() if match else None


def fold(text):
    text = unicodedata.normalize("NFKD", clean(text)).encode("ascii", "ignore").decode() if "\ufffd" not in str(text) else clean(text)
    return re.sub(r"[^a-z\ufffd ]", "", text.lower().replace("-", " ")).split()


def rows_with_header(ws, first):
    """Rows under each header row that starts with `first`, as dicts; a title row before a header (one cell) is kept as `section`."""
    if hasattr(ws, "reset_dimensions"):
        ws.reset_dimensions()  # this workbook's read-only sheets report a wrong size and would stop after row 1
    header, section = None, None
    for row in ws.iter_rows(values_only=True):
        cells = [clean(c) for c in row]
        filled = [c for c in cells if c]
        if not filled:
            continue
        if first in cells:
            start = cells.index(first)
            header = [(i, name) for i, name in enumerate(cells) if i >= start and name]
            continue
        if len(filled) == 1 and header and cells[header[0][0]] == filled[0] and not any(cells[i] for i, _ in header[1:]):
            section = filled[0]
            continue
        if header:
            yield section, {name: row[i] if i < len(row) else None for i, name in header}


def read_roster(wb):
    people = {}
    for tab, contract in ROSTERS.items():
        if tab not in wb.sheetnames:
            continue
        for section, r in rows_with_header(wb[tab], "Creator's Full Name"):
            # The Exclusive tab carries a second, non-exclusive table under a "Non - Exclusive Creators" title.
            kind = "Non-exclusive" if section and re.search(r"non\W*exclusive", section, re.I) else contract
            username = handle(r.get("TikTok Link"))
            name = text_or_none(clean(r.get("Creator's Full Name")))
            if not name:
                continue
            if not username:
                print(f"  skipped creator without a TikTok profile link: {name}")
                continue
            niche = [n.strip() for n in str(r.get("Content Niche Select All") or "").split(",") if n.strip()]
            person = people.setdefault(username, {"tiktok_username": username, "name": name, "niche": [], "kynx_contract": kind, "aliases": []})
            # The same creator can be spelled two ways (Jieanne Tiu / Tie): the tab's own main table names them, both spellings match.
            person["aliases"].append(name)
            if section is None:
                person["name"] = name
            if kind == "Exclusive":
                person["kynx_contract"] = "Exclusive"
            for field, column in (("tiktok_url", "TikTok Link"), ("ig_url", "Instagram Link"), ("fb_url", "Facebook Link")):
                link = text_or_none(r.get(column))
                if link and link.upper() != "N/A" and not person.get(field):
                    person[field] = link
            manager = text_or_none(r.get("Talent Manager"))
            if manager and not person.get("talent_manager"):
                person["talent_manager"] = manager
            person["niche"] += [n for n in niche if n not in person["niche"]]
    return people


def matcher(people):
    names = [(u, fold(alias)) for u, p in people.items() for alias in p["aliases"]]

    def find(raw):
        words = fold(raw)
        if not words:
            return None
        loose = lambda w: re.escape(w).replace("\ufffd", ".")  # noqa: E731  an unreadable letter in the sheet (I\ufffdigo) matches any letter
        whole = "".join(words)
        hits, starts = set(), set()
        for username, tokens in names:
            bare = username.replace("_", "").replace(".", "")
            if words == tokens:
                return username
            if re.match(loose(whole), bare):
                starts.add(username)
            # Every word of the tracker name starts a word of the full name ("Shek" -> Shekinah, "Tan rafa").
            if all(any(re.match(loose(w), t) for t in tokens) for w in words) and len(words) <= len(tokens):
                hits.add(username)
            # A nickname in the handle ("Nina" -> @ninanicoleq, "Tanrafa" -> @tanrafa_), or initials ("MJ").
            elif len(whole) >= 3 and re.search(loose(whole), bare):
                hits.add(username)
            elif len(words) == 1 and len(whole) == 2 and "".join(t[0] for t in tokens[:2]) == whole:
                hits.add(username)
        if len(hits) > 1 and len(starts & hits) == 1:
            hits = starts & hits  # two people share the initials; the handle that starts with them wins ("MJ" -> @mjocampoo)
        return hits.pop() if len(hits) == 1 else None

    return find


def platform_of(link):
    for word, name in (("tiktok", "TikTok"), ("instagram", "Instagram"), ("facebook", "Facebook"), ("fb.", "Facebook"), ("youtu", "YouTube")):
        if word in str(link or "").lower():
            return name
    return None


def read_trackers(wb, find):
    history, unmatched, groups = {}, {}, 0
    for tab in TRACKERS:
        if tab not in wb.sheetnames:
            continue
        for _section, r in rows_with_header(wb[tab], "Project Date"):
            raw = clean(r.get("Creator Name") or r.get("Creator"))
            brand = text_or_none(clean(r.get("Brand")))
            campaign = text_or_none(clean(r.get("Campaign"))) or brand
            if not raw or not campaign:
                continue
            if re.fullmatch(r"\d+\s*kols?", raw, re.I):
                groups += 1
                continue
            username = find(raw)
            if not username:
                unmatched[raw] = unmatched.get(raw, 0) + 1
                continue
            deal = text_or_none(clean(r.get("Deal Status")))
            link = text_or_none(clean(r.get("Posted link")))
            day = parse_date(r.get("Project Date"))
            row = history.setdefault((username, campaign), {"username": username, "campaign": campaign, "brand": brand, "deals": [], "links": 0, "dates": [], "platform": None})
            row["deals"].append(deal)
            row["links"] += 1 if link else 0
            row["platform"] = row["platform"] or platform_of(link)
            if day:
                row["dates"].append(day)
    links = []
    for row in history.values():
        # One row per creator and campaign: ongoing while any of its tracker lines is still Ongoing.
        deals = [d for d in row["deals"] if d]
        deal = "Ongoing" if "Ongoing" in deals else (deals[-1] if deals else None)
        cancelled = deal and deal.lower().startswith("cancel")
        stage = "DROPPED" if cancelled else "POSTED" if row["links"] or deal != "Ongoing" and deal else "CONFIRMED"
        links.append({
            "username": row["username"],
            "campaign": row["campaign"],
            "brand": row["brand"],
            "platform": row["platform"],
            "stage": stage,
            "progress": deal,
            "deliverables_completed": row["links"],
            "post_date": max(row["dates"]) if row["dates"] and stage == "POSTED" else None,
        })
    return links, unmatched, groups


def build(wb):
    people = read_roster(wb)
    links, unmatched, groups = read_trackers(wb, matcher(people))
    return people, links, unmatched, groups


def run(path):
    import openpyxl
    import requests

    key = "".join(ch for ch in os.environ.get("SUPABASE_SERVICE_KEY", "") if ch.isprintable()).strip()
    if not key:
        sys.exit("Set SUPABASE_SERVICE_KEY in this terminal first.")
    people, links, unmatched, groups = build(openpyxl.load_workbook(path, read_only=True, data_only=True))

    session = requests.Session()
    session.headers.update({"apikey": key, "Authorization": f"Bearer {key}"})
    profile = ["tiktok_username", "name", "tiktok_url", "ig_url", "fb_url", "niche"]
    rows = [{f: p.get(f, [] if f == "niche" else None) for f in profile} for p in people.values()]
    added = upsert(session, "creators", rows, "tiktok_username", keep_existing=True)
    usernames = ",".join(f'"{u}"' for u in people)
    stored = {r["tiktok_username"]: r for r in session.get(f"{URL}/rest/v1/creators", params={"select": ",".join(["id"] + profile), "tiktok_username": f"in.({usernames})"}).json()}
    filled = 0
    for row in rows:
        patch = blanks(stored.get(row["tiktok_username"], {}), row)
        if patch:
            upsert(session, "creators", [{"tiktok_username": row["tiktok_username"], **patch}], "tiktok_username")
            filled += 1
    # Contract and talent manager follow the sheet on every run.
    upsert(session, "creators", [{"tiktok_username": u, "kynx_contract": p["kynx_contract"], "talent_manager": p.get("talent_manager")} for u, p in people.items()], "tiktok_username")

    # Campaigns: name and brand only, so a campaign already in the database keeps its other fields.
    names = {}
    for row in links:
        names.setdefault(row["campaign"], row["brand"])
    upsert(session, "campaigns", [{"name": n, "brand": b} for n, b in names.items() if n], "name", keep_existing=True)
    campaign_ids = {}
    for start in range(0, 100_000, 1000):
        page = session.get(f"{URL}/rest/v1/campaigns", params={"select": "id,name", "order": "id", "offset": start, "limit": 1000}).json()
        campaign_ids.update({r["name"]: r["id"] for r in page})
        if len(page) < 1000:
            break
    fields = ["platform", "stage", "progress", "deliverables_completed", "post_date"]
    upsert(session, "creator_campaigns", [{**{f: r[f] for f in fields}, "creator_id": stored[r["username"]]["id"], "campaign_id": campaign_ids[r["campaign"]]} for r in links], "creator_id,campaign_id")

    exclusive = sum(1 for p in people.values() if p["kynx_contract"] == "Exclusive")
    ongoing = sum(1 for r in links if r["progress"] == "Ongoing")
    print(f"creators {len(people)} (exclusive {exclusive}, non-exclusive {len(people) - exclusive}); new {len(added)}, empty fields filled {filled}")
    print(f"campaign rows {len(links)} (ongoing {ongoing}, past {len(links) - ongoing}); group rows skipped {groups}")
    if unmatched:
        print("Tracker names not matched to one creator (left out):")
        for name, count in sorted(unmatched.items()):
            print(f"  {name!r}: {count} row(s)")


def check():
    import openpyxl

    wb = openpyxl.Workbook()
    ex = wb.active
    ex.title = "KYNX Exclusive Creators"
    head = ["Creator's Full Name", "Facebook Link", "Instagram Link", "TikTok Link", "Mobile Number", "Home Address", "Bank Name", "Content Niche\nSelect All", "Talent Manager", "1 organic TT video rate range"]
    ex.append(["Exclusive Creators"])
    ex.append(head)
    ex.append(["Ana Ysabel Buenaventura", "N/A", "https://www.instagram.com/x", "https://www.tiktok.com/@anaysa?x=1", "0999 000 0000", "Secret Street 1", "BPI", "Beauty,Fashion", "Andrea", "10,000 - 30,000"])
    ex.append(["Nicole Quinzon", "N/A", None, "https://www.tiktok.com/@ninanicoleq", "0999", "Hidden Road", "BDO", "Lifestyle", "Maxine", "5000"])
    ex.append(["Michael Jhay C. Ocampo", None, None, "https://www.tiktok.com/@mjocampoo", None, None, None, "Comedy", "Andrea", None])
    ex.append(["Marcuz John Trinidad", None, None, "https://www.tiktok.com/@marcuzjtrinidad", None, None, None, "Comedy", "Cyrus", None])
    ex.append(["Non - Exclusive Creators"])
    ex.append(head)
    ex.append(["Elena Leonardo", None, None, "https://www.tiktok.com/search?q=elena", None, None, None, "Beauty", None, None])
    ex.append(["Jieanne Tie", None, None, "https://www.tiktok.com/@tiujieanne", None, None, None, "Beauty", None, None])
    ex.append(["Joaquin I\u00f1igo Reyes", None, None, "https://www.tiktok.com/@itsinigoreyes", "0917", "Some Ave", None, "Lifestyle", None, None])
    nx = wb.create_sheet("KYNX Non Exclusive Creators")
    nx.append(["Non Exclusive Creators"])
    nx.append(["Creator's Full Name", "TikTok Link", "Bank Details", "Content Niche\nSelect All"])
    nx.append(["Joaquin I\u00f1igo Reyes", "https://www.tiktok.com/@itsinigoreyes", "BDO 0020 5008", "Lifestyle"])
    nx.append(["Jieanne Tiu", "https://www.tiktok.com/@tiujieanne", None, "Beauty"])
    tr = wb.create_sheet("Exclusive Tracker without SI from KYNX")
    tr.append(["Creator Projects & Revenue Tracker"])
    tr.append([None, "Project Date", "Creator Name", "Posted link", "Creator Status", "Brand", "Talent Manager", "Campaign", "Net Pay", "Deal Status"])
    tr.append([None, "2026-06-30", "Ysa", "https://vt.tiktok.com/a", "Exclusive", "Shopee ", "Andrea", "Pinakamurang Data", 98765, "Done"])
    tr.append([None, "2026-07-02", "Ysa", None, "Exclusive", "Shopee", "Andrea", "Pinakamurang Data", 98765, "Ongoing"])
    tr.append([None, "(before joining KYNX)", "Nina", "https://www.instagram.com/p/1", "Exclusive", "Dito", "Maxine", None, 5, "Done"])
    tr.append([None, "2026-08-01", "MJ", None, "Exclusive", "Tinder", "Andrea", "Tinder face check", 5, None])
    tr.append([None, "2026-08-01", "I\ufffdigo", None, "Non-exclusive", "Pantene", "Andrea", "Pantene Campaign", 5, "Pending Payment"])
    tr.append([None, "2026-08-02", "Jieanne Tiu", None, None, "Pantene", "Andrea", "Pantene Campaign", 5, "Done"])
    tr.append([None, "2026-08-01", "3 KOLs", None, None, "PAL", "Andrea", "PAL Week", 5, "Done"])
    tr.append([None, "2026-08-01", "Paige Arota", None, None, "PAL", "Andrea", "PAL Week", 5, "Done"])
    people, links, unmatched, groups = build(wb)

    assert set(people) == {"anaysa", "ninanicoleq", "mjocampoo", "marcuzjtrinidad", "itsinigoreyes", "tiujieanne"}, people.keys()
    assert people["anaysa"]["kynx_contract"] == "Exclusive" and people["anaysa"]["talent_manager"] == "Andrea"
    assert people["anaysa"]["niche"] == ["Beauty", "Fashion"] and "fb_url" not in people["anaysa"]
    assert people["itsinigoreyes"]["kynx_contract"] == "Non-exclusive", "the second table on the Exclusive tab is non-exclusive"
    rows = {(r["username"], r["campaign"]): r for r in links}
    ysa = rows[("anaysa", "Pinakamurang Data")]
    assert people["tiujieanne"]["name"] == "Jieanne Tiu" and ("tiujieanne", "Pantene Campaign") in rows
    assert len(links) == 5 and ysa["progress"] == "Ongoing" and ysa["brand"] == "Shopee" and ysa["deliverables_completed"] == 1
    assert ysa["stage"] == "POSTED" and ysa["post_date"] == "2026-07-02"
    nina = rows[("ninanicoleq", "Dito")]
    assert nina["platform"] == "Instagram" and nina["post_date"] is None and nina["progress"] == "Done"
    assert rows[("mjocampoo", "Tinder face check")]["stage"] == "CONFIRMED"
    assert rows[("itsinigoreyes", "Pantene Campaign")]["stage"] == "POSTED"
    assert unmatched == {"Paige Arota": 1} and groups == 1
    leaked = str(people) + str(links)
    for secret in ("Secret Street", "Hidden Road", "0999", "BDO", "BPI", "98765", "10,000", "0020 5008"):
        assert secret not in leaked, f"{secret} leaked"
    print("kynx_creators_import: all checks passed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        check()
    elif len(sys.argv) == 2:
        run(sys.argv[1])
    else:
        sys.exit(__doc__)
