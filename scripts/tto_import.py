"""Import the Shopee x KYNX MCN TTO workbook (October-December Shopee TTO) into the Supabase creator database.

Run:   python -I scripts/tto_import.py "C:/path/[Shopee x Kynx] 2026 Q4 MCN TTO.xlsx"
Needs: $env:SUPABASE_SERVICE_KEY set in your own terminal (the Supabase secret key). Never put it in a file.
Check: python -I scripts/tto_import.py --check
Safe to run again: new creators are added, existing creators only get empty fields filled, campaign rows are updated.
Reads each month's "Confirmed KOLs" and "Posting Sheet" tabs. The brand seeding columns (receiver, address, phone) are never read.
"""

import os
import sys

# -I leaves the script's own folder off the path; crm_import.py sits next to this file.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crm_import import URL, blanks, norm_username, parse_count, parse_date, text_or_none, upsert  # noqa: E402

MONTHS = {"OCT": "October Shopee TTO", "NOV": "November Shopee TTO", "DEC": "December Shopee TTO"}
POSTS = 4
# Posting Sheet columns, by position (the header text differs between months): 0 affiliate ID, 2 TikTok username,
# then four posts of six columns each starting at 5: date submitted (+0), video ID (+2).
POST_START, POST_WIDTH = 5, 6


def stage_for(status, posted):
    if str(status or "").strip().lower() == "fall out":
        return "DROPPED"
    if posted >= POSTS:
        return "POSTED"
    return "POSTING" if posted else "CONFIRMED"


def build_rows(wb):
    creators, campaigns, history = {}, [], []
    for tab, campaign in MONTHS.items():
        if f"{tab} Confirmed KOLs" not in wb.sheetnames:
            continue
        campaigns.append({"name": campaign, "brand": "Shopee", "objective": "TTO affiliate posts", "start_date": None, "end_date": None, "status": None})
        posts = {}
        if f"{tab} Posting Sheet" in wb.sheetnames:
            for row in list(wb[f"{tab} Posting Sheet"].iter_rows(values_only=True))[2:]:
                if not row or not row[0]:
                    continue
                dates, videos = [], 0
                for n in range(POSTS):
                    base = POST_START + n * POST_WIDTH
                    if base + 2 < len(row) and text_or_none(row[base + 2]):
                        videos += 1
                        day = parse_date(row[base])
                        if day:
                            dates.append(day)
                posts[str(row[0]).strip()] = (videos, max(dates) if dates else None)
        for row in list(wb[f"{tab} Confirmed KOLs"].iter_rows(values_only=True))[1:]:
            if not row or len(row) < 9:
                continue
            name, aff_id, _aff_user, program, tk_user, tk_link, followers, _approved, status = row[:9]
            username = norm_username(tk_user) or norm_username(tk_link)
            if not username:
                continue
            videos, last = posts.get(str(aff_id or "").strip(), (0, None))
            creator = creators.setdefault(username, {"tiktok_username": username, "niche": []})
            for field, value in (("name", text_or_none(name)), ("tiktok_url", text_or_none(tk_link)), ("tiktok_followers", parse_count(followers))):
                if value and not creator.get(field):
                    creator[field] = value
            niche = text_or_none(program)
            if niche and niche not in creator["niche"]:
                creator["niche"].append(niche)
            stage = stage_for(status, videos)
            history.append({
                "username": username,
                "campaign": campaign,
                "platform": "TikTok",
                "stage": stage,
                "progress": text_or_none(program),
                "deliverables_required": POSTS,
                "deliverables_completed": videos,
                "post_date": last if stage == "POSTED" else None,
            })
    # One row per creator and campaign: a KOL listed twice in a month keeps the later row.
    history = list({(row["username"], row["campaign"]): row for row in history}.values())
    return list(creators.values()), campaigns, history


def run(path):
    import openpyxl
    import requests

    key = "".join(ch for ch in os.environ.get("SUPABASE_SERVICE_KEY", "") if ch.isprintable()).strip()
    if not key:
        sys.exit("Set SUPABASE_SERVICE_KEY in this terminal first.")
    creators, campaigns, history = build_rows(openpyxl.load_workbook(path, read_only=True, data_only=True))
    fields = ["tiktok_username", "name", "tiktok_url", "tiktok_followers", "niche"]
    creators = [{field: row.get(field, [] if field == "niche" else None) for field in fields} for row in creators]

    session = requests.Session()
    session.headers.update({"apikey": key, "Authorization": f"Bearer {key}"})
    added = upsert(session, "creators", creators, "tiktok_username", keep_existing=True)
    stored = {}
    for start in range(0, 100_000, 1000):
        page = session.get(f"{URL}/rest/v1/creators", params={"select": ",".join(["id"] + fields), "order": "id", "offset": start, "limit": 1000}).json()
        stored.update({row["tiktok_username"]: row for row in page})
        if len(page) < 1000:
            break
    groups = {}
    for row in creators:
        patch = blanks(stored.get(row["tiktok_username"], {}), row)
        if patch:
            groups.setdefault(tuple(sorted(patch)), []).append({"tiktok_username": row["tiktok_username"], **patch})
    for rows in groups.values():
        upsert(session, "creators", rows, "tiktok_username")

    campaign_ids = {row["name"]: row["id"] for row in upsert(session, "campaigns", campaigns, "name")}
    links = [{**{k: v for k, v in row.items() if k not in ("username", "campaign")}, "creator_id": stored[row["username"]]["id"], "campaign_id": campaign_ids[row["campaign"]]} for row in history]
    upsert(session, "creator_campaigns", links, "creator_id,campaign_id")
    by_stage = {}
    for row in history:
        by_stage[row["stage"]] = by_stage.get(row["stage"], 0) + 1
    print(f"new creators {len(added)}, existing creators with empty fields filled {sum(len(r) for r in groups.values())}")
    print(f"campaigns {', '.join(campaign_ids)}; campaign rows {len(links)} {by_stage}")


def check():
    import openpyxl

    assert stage_for("Fall out", 4) == "DROPPED" and stage_for("Acquired", 4) == "POSTED"
    assert stage_for("Acquired", 2) == "POSTING" and stage_for("Acquired", 0) == "CONFIRMED"
    wb = openpyxl.Workbook()
    kols = wb.active
    kols.title = "OCT Confirmed KOLs"
    kols.append(["Affiliate Name", "Affiliate ID", "Affiliate Username", "Program", "TK Username", "TikTok Link", "TikTok Followers", "Approval Date", "Status"])
    kols.append(["Jane E", 111, "janeaff", "Beauty", "IJaneyFinds", "www.tiktok.com/@ijaneyfinds", 2260, None, "Acquired"])
    kols.append(["Cath F", 222, "cathaff", "Fashion", "", "https://www.tiktok.com/@maamcath", "1.2K", None, "Fall out"])
    sheet = wb.create_sheet("OCT Posting Sheet")
    sheet.append(["KOL DETAILS"])
    sheet.append(["Aff ID"])
    post = lambda day, video: [day, "aff", video, "utm", "Approved", "Approved"]  # noqa: E731
    sheet.append([111, "janeaff", "ijaneyfinds", "Beauty", "Acquired", *post("2026-09-26", "769"), *post("2026-10-02", "770"), *post(None, None), *post(None, None), "seed", "Receiver", "Secret Street 1", "0999"])
    creators, campaigns, history = build_rows(wb)
    assert [c["name"] for c in campaigns] == ["October Shopee TTO"]
    jane = next(c for c in creators if c["tiktok_username"] == "ijaneyfinds")
    assert jane["tiktok_followers"] == 2260 and jane["niche"] == ["Beauty"] and jane["name"] == "Jane E"
    rows = {r["username"]: r for r in history}
    assert rows["ijaneyfinds"]["stage"] == "POSTING" and rows["ijaneyfinds"]["deliverables_completed"] == 2 and rows["ijaneyfinds"]["post_date"] is None
    assert rows["maamcath"]["stage"] == "DROPPED"
    assert "Secret Street 1" not in str(creators) + str(history), "seeding address leaked"
    print("tto_import: all checks passed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        check()
    elif len(sys.argv) == 2:
        run(sys.argv[1])
    else:
        sys.exit(__doc__)
