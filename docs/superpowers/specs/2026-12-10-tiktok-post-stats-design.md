# TikTok post stats in the CRM sheet: design

## Intent
KYNX staff want each KOL post's performance in "KYNX Internal CRM v2" without typing it in. The numbers go straight into the sheet, next to the post links staff already keep there.

## Goals
- For every row with a TikTok Post link, fill in:
  - **Views**: the post's play count.
  - **Engagement**: likes + comments + shares.
  - **ER %**: Engagement ÷ Views.
- Keep the numbers current while a post is still growing, then leave them alone.

## Non-goals
- No Instagram or Facebook numbers. Decided: TikTok only.
- No website page for this yet.
- No AI. This is plain code, with no Claude API cost.

## Anti-goals
- Never write to any other column. Date Confirmed and TikTok Ad Code are filled by an existing automation; Boosting Status is left for later.
- Never send personal data out of the sheet. Only TikTok links leave it.

## Constraints
- TikTok often blocks Google's servers. The fetching therefore runs in a Supabase Edge Function, which already reads TikTok reliably (tiktok-followers).
- Apps Script runs stop after 6 minutes, and an Edge Function request has a time limit too. Links go to the function in batches.
- Headers are on row 2. The full header text is cut off in the screenshot ("Views (Octo…", "Engagemen…", "ER % (Octob…").

## Approaches considered
1. **Sheet script, with Supabase fetching (chosen).** The sheet script sends links to a function, the function returns the numbers, and the script writes them. Reliable fetching, and staff stay in the sheet.
2. **Links pasted on the website.** Means double entry. Rejected.
3. **Sheet script fetches TikTok itself.** Simplest, but Google's servers get blocked by TikTok. Rejected.

## Design
- **Edge Function `tiktok-posts`** (Deno):
  - Accepts POST `{ links: [url, ...] }`, at most 25 per call, with the same shared-secret header pattern as creators-sheet.
  - Each link: follow `vt.tiktok.com` redirects, read the post page's embedded JSON (`stats`: playCount, diggCount, commentCount, shareCount), and return `{ url, views, likes, comments, shares }` or `{ url, error }`.
  - A few fetches run at once, with a short pause between them, to stay polite to TikTok.
- **Apps Script** (added as its own file in the CRM sheet):
  - Finds its columns on row 2 by how each header starts: "TikTok Post", "Views", "Engagement", "ER %", "Date Confirmed". This works whatever the month in brackets is.
  - Picks the rows that are due:
    - daily while Date Confirmed is 30 days old or less, or empty;
    - weekly (Mondays) up to 90 days;
    - never after that.
  - Sends their links in batches and writes Views, Engagement and ER % (as a percentage) into those rows. It writes nothing for links that fail, and lists the failures in the run log.
  - Runs once a day on a time trigger, and also from a menu item "KYNX → Update TikTok numbers now".
  - Script properties: `KYNX_POSTS_URL` and `KYNX_SHEET_KEY`.
- **Tests:** a Node check with saved TikTok page samples for the parser, and a fake fetch for the batching and the column-writing logic.

## Left to the builder
Batch size and concurrency tuning; the exact error text in the log.
