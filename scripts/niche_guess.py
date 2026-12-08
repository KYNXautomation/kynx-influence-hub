"""Suggest niches for creators who have none, from their TikTok bio and latest captions, for staff to review.

Step 1: python -I scripts/niche_guess.py guess
        Writes Downloads/kynx-niche-guesses.csv. Open it in Excel, delete the rows you disagree with,
        fix any suggested_niche (several: comma-separated, using niches already in the database), save as CSV.
Step 2: python -I scripts/niche_guess.py apply "C:/Users/USER/Downloads/kynx-niche-guesses.csv"
        Adds the kept suggestions. Then delete the CSV.
Needs: $env:SUPABASE_SERVICE_KEY set in your own terminal (the Supabase secret key). Never put it in a file.
Check: python -I scripts/niche_guess.py --check

How it guesses: it learns which words and hashtags go with each niche from the creators that already have one
(naive Bayes), then scores the rest. Bios and captions come from the tiktok-followers Edge Function.
The TTO programs ("ANY Gen Z", "ANY Millennial") are audiences, not niches: those creators count as having none,
and their program stays.
"""

import csv
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crm_import import URL, upsert  # noqa: E402

OUT = os.path.join(os.path.expanduser("~"), "Downloads", "kynx-niche-guesses.csv")
MIN_CONFIDENCE = 0.6
MIN_EXAMPLES = 5
COLUMNS = ["tiktok_username", "suggested_niche", "confidence", "because_of", "current_niche", "bio"]


def is_audience(label):
    return label.strip().upper().startswith("ANY")


def real_niches(niche):
    return [label for label in niche or [] if not is_audience(label)]


def tokens(text):
    # Words and hashtags (the # dropped), any language; numbers and very short words carry no niche.
    return {word for word in re.findall(r"[^\W_]{3,}", (text or "").lower()) if not word.isdigit()}


def train(examples):
    """examples: [(set of tokens, [niches])]. Returns the model guess() reads."""
    docs, counts = {}, {}
    for words, labels in examples:
        for label in labels:
            docs[label] = docs.get(label, 0) + 1
            bag = counts.setdefault(label, {})
            for word in words:
                bag[word] = bag.get(word, 0) + 1
    labels = [label for label, n in docs.items() if n >= MIN_EXAMPLES]
    vocab = {word for label in labels for word in counts[label]}
    total = sum(docs[label] for label in labels)
    return {
        "labels": labels,
        "vocab": vocab,
        "prior": {label: math.log(docs[label] / total) for label in labels},
        "counts": {label: counts[label] for label in labels},
        "size": {label: sum(counts[label].values()) for label in labels},
    }


def guess(model, words):
    """Best niche, its probability, and the three words that pushed it most; None when nothing is known."""
    words = [word for word in words if word in model["vocab"]]
    if not words or not model["labels"]:
        return None
    vocab = len(model["vocab"])

    def weight(label, word):
        return math.log((model["counts"][label].get(word, 0) + 1) / (model["size"][label] + vocab))

    scores = {label: model["prior"][label] + sum(weight(label, word) for word in words) for label in model["labels"]}
    best = max(scores, key=scores.get)
    top = scores[best]
    confidence = 1 / sum(math.exp(score - top) for score in scores.values())
    others = [label for label in model["labels"] if label != best] or [best]
    lift = {word: weight(best, word) - max(weight(label, word) for label in others) for word in words}
    because = sorted(lift, key=lift.get, reverse=True)[:3]
    return best, confidence, because


def session_from_env():
    import requests

    key = "".join(ch for ch in os.environ.get("SUPABASE_SERVICE_KEY", "") if ch.isprintable()).strip()
    if not key:
        sys.exit("Set SUPABASE_SERVICE_KEY in this terminal first.")
    session = requests.Session()
    session.headers.update({"apikey": key, "Authorization": f"Bearer {key}"})
    return session


def fetch(session, fields):
    rows = []
    for start in range(0, 100_000, 1000):
        response = session.get(f"{URL}/rest/v1/creators", params={"select": fields, "order": "id", "offset": start, "limit": 1000})
        if response.status_code >= 300:
            sys.exit(f"creators: {response.status_code} {response.text[:300]}")
        page = response.json()
        rows.extend(page)
        if len(page) < 1000:
            break
    return rows


def suggest(rows):
    """rows from the database. Returns (suggestions, creators without a niche, of those with no bio or captions)."""
    text = {row["tiktok_username"]: tokens(f"{row.get('tiktok_bio') or ''} {row.get('tiktok_captions') or ''}") for row in rows}
    model = train([(text[row["tiktok_username"]], real_niches(row["niche"])) for row in rows if real_niches(row["niche"]) and text[row["tiktok_username"]]])
    missing = [row for row in rows if not real_niches(row["niche"])]
    out, blank = [], 0
    for row in missing:
        if not text[row["tiktok_username"]]:
            blank += 1
            continue
        result = guess(model, text[row["tiktok_username"]])
        if result and result[1] >= MIN_CONFIDENCE:
            best, confidence, because = result
            out.append({
                "tiktok_username": row["tiktok_username"],
                "suggested_niche": best,
                "confidence": f"{confidence:.0%}",
                "because_of": ", ".join(because),
                "current_niche": ", ".join(row["niche"] or []),
                "bio": (row.get("tiktok_bio") or "").replace("\n", " "),
            })
    out.sort(key=lambda r: -int(r["confidence"].rstrip("%")))
    return out, len(missing), blank


def run_guess():
    rows = fetch(session_from_env(), "tiktok_username,niche,tiktok_bio,tiktok_captions")
    out, missing, blank = suggest(rows)
    # utf-8-sig so Excel shows emoji and accents in bios.
    with open(OUT, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, COLUMNS)
        writer.writeheader()
        writer.writerows(out)
    print(f"creators without a niche {missing}: suggestions {len(out)}, no bio or captions yet {blank}, unsure {missing - blank - len(out)}")
    print(f"review: {OUT}")


def plan(rows, kept):
    """rows: database creators. kept: review rows. Returns (patches, unknown niches). Never replaces a real niche."""
    by_name = {row["tiktok_username"]: row for row in rows}
    known = {label for row in rows for label in real_niches(row["niche"])}
    patches, unknown = [], set()
    for line in kept:
        row = by_name.get((line.get("tiktok_username") or "").strip())
        wanted = [label.strip() for label in (line.get("suggested_niche") or "").split(",") if label.strip()]
        bad = [label for label in wanted if label not in known]
        unknown.update(bad)
        if not row or not wanted or bad or real_niches(row["niche"]):
            continue
        patches.append({"tiktok_username": row["tiktok_username"], "niche": wanted + [label for label in row["niche"] or [] if label not in wanted]})
    return patches, unknown


def run_apply(path):
    session = session_from_env()
    # Excel may save plain CSV in the Windows code page; usernames and niches are plain text either way.
    with open(path, newline="", encoding="utf-8-sig", errors="replace") as f:
        kept = list(csv.DictReader(f))
    patches, unknown = plan(fetch(session, "tiktok_username,niche"), kept)
    if patches:
        upsert(session, "creators", patches, "tiktok_username")
    print(f"niches added {len(patches)} of {len(kept)} rows")
    if unknown:
        print(f"skipped, not a niche in the database (check spelling): {', '.join(sorted(unknown))}")


def check():
    food = [({"adobo", "recipe", "ulam"}, ["Food"])] * 5
    beauty = [({"makeup", "skincare", "glow"}, ["Beauty"])] * 5
    model = train(food + beauty + [({"rare"}, ["Gaming"])])
    assert sorted(model["labels"]) == ["Beauty", "Food"], "a niche with under 5 examples must not be suggested"
    best, confidence, because = guess(model, {"recipe", "adobo", "hello"})
    assert best == "Food" and confidence > 0.9 and set(because) <= {"recipe", "adobo"}
    assert guess(model, {"hello"}) is None
    assert tokens("Mom of 2 🍳 #PinoyFood 2024 easy_recipes") == {"mom", "pinoyfood", "easy", "recipes"}
    assert real_niches(["ANY Gen Z", "Beauty"]) == ["Beauty"] and real_niches(None) == []

    rows = [{"tiktok_username": f"f{i}", "niche": ["Food"], "tiktok_bio": "adobo recipe", "tiktok_captions": "ulam"} for i in range(5)]
    rows += [{"tiktok_username": f"b{i}", "niche": ["Beauty"], "tiktok_bio": "makeup", "tiktok_captions": "skincare glow"} for i in range(5)]
    rows += [
        {"tiktok_username": "newcook", "niche": ["ANY Gen Z"], "tiktok_bio": "easy adobo", "tiktok_captions": None},
        {"tiktok_username": "quiet", "niche": [], "tiktok_bio": None, "tiktok_captions": None},
    ]
    out, missing, blank = suggest(rows)
    assert missing == 2 and blank == 1 and [r["tiktok_username"] for r in out] == ["newcook"] and out[0]["suggested_niche"] == "Food"

    kept = [
        {"tiktok_username": "newcook", "suggested_niche": "Food"},
        {"tiktok_username": "f0", "suggested_niche": "Beauty"},
        {"tiktok_username": "quiet", "suggested_niche": "Fod"},
    ]
    patches, unknown = plan(rows, kept)
    assert patches == [{"tiktok_username": "newcook", "niche": ["Food", "ANY Gen Z"]}], "a real niche must never be replaced"
    assert unknown == {"Fod"}
    print("niche_guess: all checks passed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        check()
    elif sys.argv[1:] == ["guess"]:
        run_guess()
    elif len(sys.argv) == 3 and sys.argv[1] == "apply":
        run_apply(sys.argv[2])
    else:
        sys.exit(__doc__)
