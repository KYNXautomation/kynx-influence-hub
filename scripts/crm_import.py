"""One-time import of the Lark export "KYNX Internal CRM v2.xlsx" into the Supabase creator database.

Run:   python -I scripts/crm_import.py "C:/path/KYNX Internal CRM v2.xlsx"
Needs: $env:SUPABASE_SERVICE_KEY set in your own terminal (the Supabase secret key). Never put it in a file.
Check: python -I scripts/crm_import.py --check
Safe to run again: creators already in the database keep what staff entered; only empty fields are filled in.
"""

import os
import re
import sys
from datetime import date, datetime

URL = "https://qbihptzuxlmzwsovjcrm.supabase.co"


def norm_username(value):
    if value is None:
        return None
    text = str(value).strip().lower()
    # Some cells hold a profile link instead of a username.
    match = re.search(r"tiktok\.com/@([^/?\s]+)", text)
    if match:
        text = match.group(1)
    text = text.lstrip("@").strip()
    if not text or text in ("sample", "-", "n/a", "none"):
        return None
    return text


def parse_count(value):
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return int(round(value)) if value > 0 else None
    text = str(value).strip().upper().replace(",", "").replace(" ", "")
    match = re.fullmatch(r"(\d+(?:\.\d+)?)([KM]?)", text)
    if not match:
        return None
    number = float(match.group(1)) * {"": 1, "K": 1_000, "M": 1_000_000}[match.group(2)]
    return int(round(number)) or None


def parse_money(value):
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value if value > 0 else None
    if value is None:
        return None
    # One amount only: "5,000", "PHP 5k", "1.5M". A range like "5,000-8,000" is left blank, not guessed.
    text = str(value).upper().replace(",", "").replace("PHP", "").replace("₱", "").strip()
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([KM]?)", text)
    if not match:
        return None
    number = float(match.group(1)) * {"": 1, "K": 1_000, "M": 1_000_000}[match.group(2)]
    return number or None


def parse_int(value):
    number = parse_money(value)
    return int(number) if number is not None else None


def parse_date(value):
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if value is None:
        return None
    text = str(value).strip()
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y", "%B %d, %Y", "%b %d, %Y"):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            pass
    return None


def text_or_none(value):
    if value is None or isinstance(value, bool):
        return None
    text = str(value).strip()
    return text if text and text not in ("-", "False", "None") else None


def table(ws, header_row=1, data_from=2):
    rows = list(ws.iter_rows(values_only=True))
    header = [str(cell).strip() if cell is not None else "" for cell in rows[header_row - 1]]
    for row in rows[data_from - 1:]:
        if any(cell not in (None, "") for cell in row):
            yield {name: row[i] if i < len(row) else None for i, name in enumerate(header) if name}


def pick(record, prefix):
    for name, value in record.items():
        if name.lower().startswith(prefix.lower()):
            return value
    return None


def build_rows(wb):
    creators = {}
    for r in table(wb["KOL Master Database"], 1, 3):
        username = norm_username(r.get("TikTok Username"))
        if not username:
            continue
        niche = [part.strip() for part in str(r.get("Niche") or "").split(",") if part.strip() and part.strip() not in ("False", "-")]
        creators[username] = {
            "tiktok_username": username,
            "name": text_or_none(r.get("Name")),
            "tiktok_url": text_or_none(r.get("TikTok Link")),
            "tiktok_followers": parse_count(r.get("TikTok Followers")),
            "ig_url": text_or_none(r.get("IG Link")),
            "ig_followers": parse_count(r.get("IG Followers")),
            "fb_url": text_or_none(r.get("FB Link")),
            "fb_followers": parse_count(r.get("FB Followers")),
            "tier": text_or_none(r.get("Tier")),
            "niche": niche,
            "content_style": text_or_none(r.get("Content Style")),
            "rate_tt_video": parse_money(pick(r, "Rate for 1 TT")),
            "contact": text_or_none(pick(r, "Contact Information")),
            "response_speed": text_or_none(r.get("Response Speed")),
            "pic": text_or_none(r.get("PIC")),
            "remarks": text_or_none(r.get("Remarks")),
        }

    campaigns = {}
    if "CAMPAIGNS_DATABASE" in wb.sheetnames:
        for r in table(wb["CAMPAIGNS_DATABASE"]):
            name = text_or_none(r.get("Campaign Name"))
            if name:
                campaigns[name] = {
                    "name": name,
                    "brand": text_or_none(r.get("Brand")),
                    "objective": text_or_none(r.get("Objective")),
                    "start_date": parse_date(r.get("Start Date")),
                    "end_date": parse_date(r.get("End Date")),
                    "status": text_or_none(r.get("Status")),
                }

    history = {}
    for r in table(wb["CAMPAIGN_KOL_TRACKER"]):
        username = norm_username(r.get("KOL Username"))
        name = text_or_none(r.get("Campaign Name"))
        if not username or not name:
            continue
        creators.setdefault(username, {"tiktok_username": username, "niche": []})
        campaigns.setdefault(name, {"name": name})
        # A creator listed twice on one campaign: the last row wins.
        history[(username, name)] = {
            "username": username,
            "campaign": name,
            "platform": text_or_none(r.get("Platform")),
            "pic": text_or_none(r.get("PIC")),
            "stage": text_or_none(r.get("Stage")),
            "progress": text_or_none(r.get("Progress")),
            "risk_level": text_or_none(r.get("Risk Level")),
            "deliverables_required": parse_int(r.get("Deliverables Required")),
            "deliverables_completed": parse_int(r.get("Deliverables Completed")),
            "creator_cost": parse_money(r.get("Creator Cost")),
            "draft_due": parse_date(r.get("Draft Due Date")),
            "post_due": parse_date(r.get("Post Due Date")),
            "post_date": parse_date(r.get("Post Date")),
        }

    # The pitching sheet and the auto tracker fill gaps the master list leaves (niche, tier, followers, rate, PIC), never overwrite it.
    for sheet, user_col in (("KOL_PITCHING", "TikTok Username (Auto)"), ("CAMPAIGN_KOL_TRACKER_AUTO", "KOL Username")):
        if sheet not in wb.sheetnames:
            continue
        for r in table(wb[sheet], 2, 3):
            username = norm_username(r.get(user_col))
            if not username:
                continue
            creator = creators.setdefault(username, {"tiktok_username": username, "niche": []})
            pic = text_or_none(r.get("PIC"))
            found = {
                "niche": [part.strip() for part in str(r.get("Content Niche") or "").split(",") if part.strip()],
                "tier": text_or_none(r.get("Tier (Auto)") or r.get("Tier")),
                "tiktok_followers": parse_count(r.get("Followers")),
                "rate_tt_video": parse_money(r.get("Rate") or r.get("Creator Cost (= Rate)")),
                "pic": pic.title() if pic and pic.isupper() else pic,
                "tiktok_url": text_or_none(r.get("TikTok Link")),
            }
            for name, value in found.items():
                if value and not creator.get(name):
                    creator[name] = value
    return list(creators.values()), list(campaigns.values()), list(history.values())


def blanks(existing, fresh):
    """The fields of fresh that are empty in existing: what a re-run may fill without touching staff edits."""
    return {name: value for name, value in fresh.items() if name != "tiktok_username" and value not in (None, "", []) and existing.get(name) in (None, "", [])}


def upsert(session, table_name, rows, key, keep_existing=False):
    # keep_existing: rows already in the database stay as staff left them (no overwrite on a re-run).
    prefer = "resolution=ignore-duplicates,return=representation" if keep_existing else "resolution=merge-duplicates,return=representation"
    out = []
    for start in range(0, len(rows), 500):
        batch = rows[start:start + 500]
        response = session.post(f"{URL}/rest/v1/{table_name}", params={"on_conflict": key}, json=batch, headers={"Prefer": prefer})
        if response.status_code >= 300:
            sys.exit(f"{table_name}: {response.status_code} {response.text[:300]}")
        out.extend(response.json())
    return out


def run(path):
    import openpyxl
    import requests

    # Ctrl+V in some terminals adds an invisible ^V character in front of the pasted key, which Supabase rejects with a bare 400.
    key = "".join(ch for ch in os.environ.get("SUPABASE_SERVICE_KEY", "") if ch.isprintable()).strip()
    if not key:
        sys.exit("Set SUPABASE_SERVICE_KEY in this terminal first.")
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    creators, campaigns, history = build_rows(wb)

    # Every creator row must carry the same keys for a bulk upsert.
    fields = sorted({name for row in creators for name in row})
    creators = [{name: row.get(name, [] if name == "niche" else None) for name in fields} for row in creators]

    session = requests.Session()
    session.headers.update({"apikey": key, "Authorization": f"Bearer {key}"})
    added = upsert(session, "creators", creators, "tiktok_username", keep_existing=True)
    stored = {}
    for start in range(0, 100_000, 1000):
        page = session.get(f"{URL}/rest/v1/creators", params={"select": ",".join(["id"] + fields), "order": "id", "offset": start, "limit": 1000}).json()
        stored.update({row["tiktok_username"]: row for row in page})
        if len(page) < 1000:
            break
    creator_ids = {username: row["id"] for username, row in stored.items()}

    # Fill empty fields of creators already in the database, one bulk upsert per set of fields.
    groups = {}
    for row in creators:
        patch = blanks(stored.get(row["tiktok_username"], {}), row)
        if patch:
            groups.setdefault(tuple(sorted(patch)), []).append({"tiktok_username": row["tiktok_username"], **patch})
    filled = sum(len(rows) for rows in groups.values())
    for rows in groups.values():
        upsert(session, "creators", rows, "tiktok_username")
    campaign_fields = ["name", "brand", "objective", "start_date", "end_date", "status"]
    campaign_ids = {row["name"]: row["id"] for row in upsert(session, "campaigns", [{f: c.get(f) for f in campaign_fields} for c in campaigns], "name")}
    links = []
    for row in history:
        link = {k: v for k, v in row.items() if k not in ("username", "campaign")}
        link["creator_id"] = creator_ids[row["username"]]
        link["campaign_id"] = campaign_ids[row["campaign"]]
        links.append(link)
    upsert(session, "creator_campaigns", links, "creator_id,campaign_id")
    worked = len({row["username"] for row in history})
    print(f"new creators {len(added)}, existing creators with empty fields filled {filled} (staff entries kept)")
    print(f"creators {len(creator_ids)} (worked with us {worked}, pitched only {len(creator_ids) - worked}), campaigns {len(campaign_ids)}, history rows {len(links)}")


def check():
    import openpyxl

    assert norm_username(" @MarcuzJTrinidad ") == "marcuzjtrinidad"
    assert norm_username("https://www.tiktok.com/@gutomdiaries?lang=en") == "gutomdiaries"
    assert norm_username("SAMPLE") is None and norm_username("") is None
    assert parse_count("118.4K") == 118400
    assert parse_count("1.2M") == 1200000
    assert parse_count("35,900") == 35900
    assert parse_count(118400.0) == 118400
    assert parse_count("-") is None and parse_count(None) is None and parse_count("N/A") is None
    assert parse_date(datetime(2026, 3, 5)) == "2026-03-05" and parse_date("3/5/2026") == "2026-03-05"

    wb = openpyxl.Workbook()
    master = wb.active
    master.title = "KOL Master Database"
    master.append(["TikTok Username", "Name ", "TikTok Followers", "Niche", "Rate for 1 TT video ", "PIC"])
    master.append(["SAMPLE", "SAMPLE", 100000000, "False", 1, "x"])
    master.append(["@GutomDiaries", "Alec", "124.5K", "Lifestyle, Food", 5000, "Andrea"])
    tracker = wb.create_sheet("CAMPAIGN_KOL_TRACKER")
    tracker.append(["Campaign Name", "KOL Username", "Platform ", "Stage", "Creator Cost"])
    tracker.append(["Shopee VIP 1", "marcuzjtrinidad", "TikTok", "POSTED", 3000])
    creators, campaigns, history = build_rows(wb)
    assert len(creators) == 2 and len(campaigns) == 1 and len(history) == 1, (creators, campaigns, history)
    alec = next(c for c in creators if c["tiktok_username"] == "gutomdiaries")
    assert alec["tiktok_followers"] == 124500 and alec["niche"] == ["Lifestyle", "Food"] and alec["rate_tt_video"] == 5000
    assert history[0]["platform"] == "TikTok" and history[0]["creator_cost"] == 3000
    assert norm_username("@ Marcuz") == "marcuz"
    assert parse_money("5,000") == 5000 and parse_money("5k") == 5000 and parse_money("1.5M") == 1500000
    assert parse_money("5,000-8,000") is None and parse_money("TBD") is None and parse_money(7500.0) == 7500.0

    class FakeSession:
        def __init__(self):
            self.calls = []

        def post(self, url, params=None, json=None, headers=None):
            self.calls.append((url, (headers or {}).get("Prefer", "")))
            return type("R", (), {"status_code": 201, "json": lambda self: [], "text": ""})()

    pitch = wb.create_sheet("KOL_PITCHING")
    pitch.append(["note"])
    pitch.append(["PIC", "TikTok Username (Auto)", "Followers", "Tier (Auto)", "Content Niche", "Rate"])
    pitch.append(["ANNIE", "marcuzjtrinidad", 207600, "Mid", "POV / Skit", "need rate"])
    pitch.append(["NISHA", "gutomdiaries", 1, "Nano", "Gaming", 1])
    pitch.append(["ANGEL", "newkol", "27K", "Micro", "Lifestyle", "8,000"])
    creators, _, _ = build_rows(wb)
    by = {c["tiktok_username"]: c for c in creators}
    assert by["marcuzjtrinidad"]["niche"] == ["POV / Skit"] and by["marcuzjtrinidad"]["pic"] == "Annie" and by["marcuzjtrinidad"]["tiktok_followers"] == 207600
    assert by["marcuzjtrinidad"].get("rate_tt_video") is None
    assert by["gutomdiaries"]["niche"] == ["Lifestyle", "Food"] and by["gutomdiaries"]["pic"] == "Andrea" and by["gutomdiaries"]["tiktok_followers"] == 124500
    assert by["newkol"]["rate_tt_video"] == 8000 and by["newkol"]["tier"] == "Micro"
    assert blanks({"niche": [], "pic": "Cyrus", "tier": None}, {"tiktok_username": "a", "niche": ["Food"], "pic": "Annie", "tier": "Mid", "remarks": None}) == {"niche": ["Food"], "tier": "Mid"}

    fake = FakeSession()
    upsert(fake, "creators", [{"tiktok_username": "a"}], "tiktok_username", keep_existing=True)
    assert "ignore-duplicates" in fake.calls[0][1], fake.calls
    print("crm_import: all checks passed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        check()
    elif len(sys.argv) == 2:
        run(sys.argv[1])
    else:
        sys.exit(__doc__)
