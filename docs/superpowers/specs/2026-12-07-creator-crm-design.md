# Creator CRM in the staff pages: design

Date: 2026-12-07. Status: waiting for approval.

## Intent

KYNX wants a single place to keep every creator it has worked with or pitched, so that staff stop working from the Lark sheet "KYNX Internal CRM v2". The model is Meltwater's influencer tool, minus outside data: the records are KYNX's own. Every staff member can see everything, rates and contact details included.

## Goals

- A creator directory with search and filters: niche, tier, follower range, PIC, content style, "worked with us" versus "pitched only".
- A creator profile:
  - TikTok, Instagram and Facebook links with follower counts
  - tier, niche, content style, rate, contact information and remarks
  - every KYNX campaign the creator took part in, from the tracker: stage, deliverables, cost, due and post dates, and days late
- Staff can add and edit creators, and log a creator on a campaign, from the website. This replaces the Lark sheet.
- Saved lists, for example "Food creators for the December Shopee pitch".
- TikTok follower counts refresh automatically from the username.

## Non-goals (first version)

- No outside data services, and no search for new creators beyond KYNX's own records.
- No outreach sending (email or DM) and no contracts.
- Campaign money (revenue, profit, VAT) stays out. Those numbers stay in the existing finance pages and in Lark for now.
- The empty "Brands Database" and "Team Performance" tabs are not imported.
- The KOL_PITCHING tab and the auto tabs (CAMPAIGN_KOL_TRACKER_AUTO, CAMPAIGN_ROLLUP_AUTO, Dashboard, YEARLY_PROFIT) are not imported. They are formulas over the other tabs.

## Anti-goals

- Creator personal data (contacts, rates) must never appear in the public website code, in the git repo, or on any page a visitor can load without signing in as staff.
- Lark must not be left half-updated alongside the website. After the import, the website is the place where creator data is kept.

## Constraints

- The website is a Next.js static export on GitHub Pages, with no server of its own.
- Staff sign-in is the held "One Log-In" work on branch `brand-public-pages`. It is not live yet and waits for a Google Client ID. The CRM ships with it.
- Staff Google addresses are only stored in the repo as SHA-256 hashes (lib/staff.js), and that stays as is.
- Secrets (the Supabase service key, the Google client secret) never go into files in the repo and are never pasted into chat.
- Pages are static: a profile is a query-string page (`/workspace/creators/view?id=…`), the same way `app/artists/view` works.

## Approaches

Approaches considered:

- **A. Supabase becomes the home.** Chosen by the user.
  - Postgres stores the data.
  - Supabase Auth handles Google sign-in.
  - The database refuses anyone who is not on the staff list.
  - The website reads and writes the data directly.
- **B. Lark stays the home.**
  - A Lark developer app copies the data into Supabase on a timer, and the website only shows it.
  - Rejected: it needs Lark admin API setup, the data is always out of date, and notes made on the site can't go back to Lark.

## Design

### Data (Supabase Postgres)

- `staff`: one row per staff Google address, with its role. The real addresses live only in this private table.
- `creators`:
  - tiktok_username (unique, lowercase, no @), name
  - tiktok_url and tiktok_followers; ig_url and ig_followers; fb_url and fb_followers
  - tier, niche (text array), content_style, rate_tt_video, contact, response_speed, pic, remarks
  - followers_checked_at, created_at, updated_at
- `campaigns`: name (unique), brand, objective, start_date, end_date, status. Brand and dates come from CAMPAIGNS_DATABASE; the money columns are left out.
- `creator_campaigns` (from CAMPAIGN_KOL_TRACKER):
  - creator_id, campaign_id, platform, pic, stage, progress, risk_level
  - deliverables_required, deliverables_completed, creator_cost
  - draft_due, post_due, post_date
- `lists` and `list_items`: a saved list holds creators.
- "Worked with us" is worked out from the data: a creator counts if they have at least one `creator_campaigns` row whose stage is past pitching.

### Access

- Row-level security is on for every table.
- Read and write are allowed only when the signed-in Google address appears in `staff`.
- The site carries only the public Supabase "anon" key, which is safe with these rules.

### Sign-in

- Supabase Auth with the Google provider. It needs one Google OAuth client, the same one the held Log-In is waiting for.
- The existing role logic in lib/staff.js keeps deciding which work pages each person sees.

### Import (one time)

- A local Node script reads the exported .xlsx and upserts the data into Supabase.
- It uses the service key from a local environment variable, never from a file in the repo.
- Rows are matched on TikTok username. Usernames in the tracker that are missing from the Master Database become creators with only a username.
- The script prints a count report.

### Follower refresh

- A Supabase Edge Function, run weekly by pg_cron, reads each creator's public TikTok profile page and updates tiktok_followers and followers_checked_at.
- Profiles it cannot read keep their old number.
- Instagram and Facebook counts are edited by hand. Instagram blocks reading without a login.
- Reading TikTok this way breaks TikTok's terms. The user accepted this for KYNX's own creators.

### Pages (on branch brand-public-pages, staff only, in the website's design)

- `/workspace/creators`:
  - search box, filters, and a sortable table or cards
  - a creator count
  - an "Add creator" button
- `/workspace/creators/view?id=…`: the profile with the campaign history, an edit form, and "add to list".
- `/workspace/lists`: the saved lists, each one opening its creators.

## Calls I made (check these)

- All 980 Master Database rows are imported, pitched-only included, with the "worked with us" filter separating them.
- Campaign revenue and profit are left out of the first version.
- Instagram followers are edited by hand, not scraped.
- The refresh runs weekly.

## Left to the builder

- Exact column clean-up rules (follower numbers stored as text, niche split on commas, "False"/"True" OR Status).
- The page layout within the existing work-page design.
- Supabase project region (Singapore is closest).

## Needed from the user before the build can go live

1. A Supabase account and project, with the project URL and anon key. Both are public by design.
2. A Google OAuth client (Client ID and secret), entered in Supabase's Google provider settings. I'll give step-by-step instructions.
3. The real staff Google addresses, typed straight into the Supabase `staff` table.
4. For the import: the service key, set as an environment variable on this computer for the one run.
