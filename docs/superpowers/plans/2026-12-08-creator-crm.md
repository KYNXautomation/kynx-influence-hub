# Creator CRM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a staff-only creator database inside the KYNX work pages. It is filled from the Lark export "KYNX Internal CRM v2.xlsx" and stored in Supabase.

**Architecture:**
- Supabase Postgres holds the creators, campaigns, creator-campaign history and saved lists. Row-level security lets in only addresses that are in the `staff` table.
- The existing Google Identity Services button already returns a Google ID token. That token signs into Supabase with `signInWithIdToken`, so the Log-In stays the same.
- The static Next.js pages read and write through `@supabase/supabase-js`, using the publishable key.
- A Python script imports the .xlsx file once.
- A Supabase Edge Function, called weekly by pg_cron, refreshes TikTok follower counts.

**Tech Stack:** Next.js 15 static export, React 19, `@supabase/supabase-js` v2, Supabase Postgres, pg_cron and pg_net, Supabase Edge Functions (Deno), Python 3.13 with openpyxl and requests.

**Spec:** `docs/superpowers/specs/2026-12-07-creator-crm-design.md`

## Global Constraints

- Branch: `brand-public-pages`, which is held and not live. Never push this work to `main` until the held Log-In ships.
- Supabase URL: `https://qbihptzuxlmzwsovjcrm.supabase.co`. Publishable key: `sb_publishable_u2uqC63LFg6lYuQDmESsyQ_W2PhrogC`. Both are public by design and may be committed.
- The service or secret key is read only from the environment variable `SUPABASE_SERVICE_KEY`. It is never written to a file and never pasted in chat.
- Creator personal data (contacts, rates) never goes into the repo, the static build or a public page. The .xlsx file stays outside the repo and is passed in as a path argument.
- Staff Google addresses stay hashes in `lib/staff.js`. Real addresses go only into the Supabase `staff` table, typed in by the user.
- Pages are static. A profile uses a query string (`/crm/view?id=<uuid>`), like `app/artists/view/page.js`.
- `/creators` already exists (the campaign ledger). The new section lives under `/crm`, labelled "Creator database".
- Every staff role except `brands` and `creators` can open `/crm`, and all of them see rates and contacts.
- Campaign money (revenue, profit, VAT) is not imported.
- Do not run `next build` while the dev server runs. Test against the dev server.

## Review Focus

- **A username written with an @, capitals or spaces** (" @MarcuzJTrinidad "): it must match the same creator. The import tests use `norm_username`.
- **Follower values stored as text** ("118.4K", "1.2M", "35,900", "-", empty): store a number, or null. Never 0 and never a crash. Tested by `parse_count`.
- **A tracker username missing from the Master Database:** it still becomes a creator, with just the username, and counts as worked-with-us. Tested in `build_rows`.
- **A signed-in Google account that is not staff:** the page shows "This account is not on the KYNX staff list" with no data, because the database returns nothing. Checked in Task 2, step 5.
- **The import run twice:** no duplicate creators, campaigns or history rows. Enforced by upsert on unique keys, and checked in Task 4, step 6.

---

### Task 1: Database schema and access rules

**Files:**
- Create: `supabase/schema.sql`

**Interfaces:**
- Produces these tables, used by every later task:
  - `staff(email text pk, role text)`
  - `creators(id uuid pk default gen_random_uuid(), tiktok_username text unique not null, name, tiktok_url, tiktok_followers bigint, ig_url, ig_followers bigint, fb_url, fb_followers bigint, tier, niche text[], content_style, rate_tt_video numeric, contact, response_speed, pic, remarks, followers_checked_at timestamptz, created_at, updated_at)`
  - `campaigns(id uuid pk, name text unique not null, brand, objective, start_date date, end_date date, status)`
  - `creator_campaigns(id uuid pk, creator_id fk cascade, campaign_id fk cascade, platform, pic, stage, progress, risk_level, deliverables_required int, deliverables_completed int, creator_cost numeric, draft_due date, post_due date, post_date date, unique(creator_id, campaign_id))`
  - `lists(id uuid pk, name text not null, created_by text default auth.jwt()->>'email', created_at)`
  - `list_items(list_id fk cascade, creator_id fk cascade, pk(list_id, creator_id))`
  - view `creator_summary` (`security_invoker = on`): every `creators` column, plus `campaign_count int` and `worked_with_us bool` (`campaign_count > 0`). Every tracker row is stage POSTED, so any history row means the creator worked with KYNX.
  - function `is_staff() returns bool`: `exists(select 1 from staff where lower(email) = lower(auth.jwt()->>'email'))`, `security definer`, `stable`.

- [ ] **Step 1: Write `supabase/schema.sql`**
  - Create the tables and view above.
  - Add an `updated_at` trigger on `creators`.
  - Run `alter table … enable row level security` on all six tables.
  - Add one policy per table: `for all to authenticated using (is_staff()) with check (is_staff())`. `staff` gets select only.
  - No policy for `anon`.

- [ ] **Step 2: The user runs it.** In Supabase, open **SQL Editor → New query**, paste the file and click **Run**. Expected: "Success. No rows returned".

- [ ] **Step 3: Verify that anon is shut out**

  Run:
  ```bash
  curl -s "https://qbihptzuxlmzwsovjcrm.supabase.co/rest/v1/creators?select=id" -H "apikey: sb_publishable_u2uqC63LFg6lYuQDmESsyQ_W2PhrogC"
  ```
  Expected: `[]`. A permission error is also fine. Creator data is not.

- [ ] **Step 4: The user adds the staff.** In the SQL Editor, run `insert into staff(email, role) values ('…','admin'), …;` with the real Gmail addresses. Expected: "Success".

- [ ] **Step 5: Commit**

  ```bash
  git add supabase/schema.sql
  git commit -m "Creator database: Supabase tables, staff-only access rules."
  ```

### Task 2: Supabase client and sign-in bridge

**Files:**
- Modify: `package.json` (add `@supabase/supabase-js`)
- Create: `lib/supabase.js`
- Modify: `lib/googleAuth.js`, at `save()` and `signOut()`

**Interfaces:**
- Consumes: the `credential` (Google ID token) already in the GIS callback in `lib/googleAuth.js`.
- Produces:
  - `supabase` (client) and `useStaffSession(): { ready: bool, session: object|null, error: string }`, both from `lib/supabase.js`.
  - `signOut()` now also calls `supabase.auth.signOut()`.

- [ ] **Step 1:** Run `npm install @supabase/supabase-js@^2`. Expected: it is added to dependencies.

- [ ] **Step 2: Create `lib/supabase.js`.**
  - It exports a `createClient(URL, KEY, { auth: { persistSession: true, storageKey: "kynx-supabase" } })`, built from the Global Constraints values.
  - It also exports `useStaffSession()`, which subscribes to `onAuthStateChange`.

- [ ] **Step 3: Sign into Supabase in the GIS callback in `lib/googleAuth.js`.**
  - After `save({...})`, call `supabase.auth.signInWithIdToken({ provider: "google", token: credential })`.
  - If it fails, keep the Google sign-in and log the error to the console. The work pages without CRM data must still work.
  - In `signOut()`, also call `supabase.auth.signOut()`.

- [ ] **Step 4: The user sets up Google in Supabase.**
  - Create a Google OAuth Web client, with authorized JavaScript origins `http://localhost:3000` and `https://kynxautomation.github.io`.
  - Put its Client ID into `googleClientId` in `lib/googleAuth.js`.
  - In Supabase, go to **Authentication → Sign In / Providers → Google**. Turn it on, paste the Client ID and secret, and save.

- [ ] **Step 5: Verify in the dev server.**
  - A staff account signs in: `supabase.auth.getSession()` in the browser console returns a session whose `user.email` is the staff address.
  - A non-staff Google account: `supabase.from("creators").select("id")` returns `[]`.

- [ ] **Step 6: Commit**

  ```bash
  git add package.json package-lock.json lib/supabase.js lib/googleAuth.js
  git commit -m "Staff Log-In also signs into the creator database."
  ```

### Task 3: Creator filters and formatting (pure logic)

**Files:**
- Create: `lib/crm.js`
- Test: `lib/crm.check.mjs`

**Interfaces:**
- Produces:
  - `filterCreators(rows, { q, niche, tier, pic, minFollowers, maxFollowers, worked })`, which returns a new array. `rows` are `creator_summary` rows. `worked` is `"all" | "worked" | "pitched"`.
  - `sortCreators(rows, key)`, where `key` is `"followers" | "name" | "campaigns"`, descending for numbers and ascending for name.
  - `optionsFrom(rows)`, which returns `{ niches, tiers, pics }`: sorted, unique and non-empty.
  - `formatCount(n)`, which gives `"—"` for null, otherwise `"1.2M"`, `"118.4K"` or `"950"`.

- [ ] **Step 1: Write the failing test `lib/crm.check.mjs`.** Assert:
  - `filterCreators` with `q: "marcuz"` matches `tiktok_username` "marcuzjtrinidad" and name "MJ Trinidad", case-insensitive.
  - `niche: "Food"` matches a row whose `niche` is `["Lifestyle","Food"]`.
  - `minFollowers: 100000` drops a row whose `tiktok_followers` is null.
  - `worked: "pitched"` keeps only rows with `worked_with_us === false`.
  - `sortCreators(rows, "followers")` puts null last.
  - `formatCount(1234567) === "1.2M"`, `formatCount(118400) === "118.4K"`, `formatCount(950) === "950"` and `formatCount(null) === "—"`.
  - The test ends with `console.log("crm.js: all checks passed")`.

- [ ] **Step 2:** Run `node lib/crm.check.mjs`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/crm.js`.** Search `q` across `tiktok_username`, `name`, `niche` and `remarks`.

- [ ] **Step 4:** Run `node lib/crm.check.mjs`. Expected: `crm.js: all checks passed`.

- [ ] **Step 5: Commit**

  ```bash
  git add lib/crm.js lib/crm.check.mjs
  git commit -m "Creator database: search, filter and sort logic."
  ```

### Task 4: One-time import from the Lark export

**Files:**
- Create: `scripts/crm_import.py`

**Interfaces:**
- Consumes the Task 1 tables, `SUPABASE_SERVICE_KEY` from the environment, and an .xlsx path as `argv[1]`.
- Produces:
  - `norm_username(s) -> str | None`: strip, lowercase and remove a leading `@`. Empty, "SAMPLE" or "-" gives None.
  - `parse_count(v) -> int | None`: handles floats, "118.4K", "1.2M" and "35,900". "-", "", None and "N/A" give None.
  - `parse_date(v) -> "YYYY-MM-DD" | None`.
  - `build_rows(wb) -> (creators: list[dict], campaigns: list[dict], history: list[dict])`.
- Sheet mapping:
  - `KOL Master Database`: header row 1, data from row 3 (row 2 is the SAMPLE row).
  - `CAMPAIGN_KOL_TRACKER`: header row 1.
  - `CAMPAIGNS_DATABASE`: header row 1. Take only Campaign Name, Brand, Objective, Start Date, End Date and Status.
  - Header names are matched after `.strip()`. For example, "Platform " becomes "Platform".
  - Niche is split on commas and trimmed.
  - "Rate for 1 TT video" is matched by a header that starts with "Rate for 1 TT".
  - History keeps the `stage` value as it is (all POSTED).
  - Campaigns named in the tracker but missing from `CAMPAIGNS_DATABASE` become campaigns with only a name.

- [ ] **Step 1: Write a failing self-check.** Under `if __name__ == "__main__" and sys.argv[1:] == ["--check"]`, assert:
  - `norm_username(" @MarcuzJTrinidad ") == "marcuzjtrinidad"`
  - `parse_count("118.4K") == 118400` and `parse_count("1.2M") == 1200000`
  - `parse_count("35,900") == 35900` and `parse_count(118400.0) == 118400`
  - `parse_count("-") is None`
  - `build_rows` on an openpyxl workbook built in memory, with one master creator and one tracker row for a different username, returns 2 creators, 1 campaign and 1 history row.
  - It prints `crm_import: all checks passed`.

- [ ] **Step 2:** Run `python -I scripts/crm_import.py --check`. Expected: it fails, because the functions are missing.

- [ ] **Step 3: Implement the parsing functions and the upload.**
  - Upload with `requests` to `/rest/v1/<table>?on_conflict=<key>`, using the headers `apikey`, `Authorization: Bearer <service key>` and `Prefer: resolution=merge-duplicates,return=representation`.
  - Upload in batches of 500: creators first (key `tiktok_username`), then campaigns (key `name`).
  - Map the returned ids by username and by name.
  - Then upload history (key `creator_id,campaign_id`), merging duplicate tracker rows for the same pair (last row wins).
  - Print the counts: creators, worked-with-us, campaigns and history rows.

- [ ] **Step 4:** Run `python -I scripts/crm_import.py --check`. Expected: `crm_import: all checks passed`.

- [ ] **Step 5: Run the real import.**
  1. The user sets the key in their own terminal: `$env:SUPABASE_SERVICE_KEY = "<secret key>"`.
  2. Run `python -I scripts/crm_import.py "C:/Users/USER/Downloads/KYNX Internal CRM v2.xlsx"`.
  - Expected: about 2,169 creators worked with KYNX (more counting pitched-only), about 2,900 history rows, and no errors.

- [ ] **Step 6: Run it again.** Expected: the same counts, and the row counts in the table editor do not change.

- [ ] **Step 7: Commit only the script, never the .xlsx file.**

  ```bash
  git add scripts/crm_import.py
  git commit -m "Creator database: one-time import from the Lark CRM export."
  ```

### Task 5: Creator database pages

**Files:**
- Create: `app/crm/page.js` (directory), `app/crm/view/page.js` (profile and edit), `app/crm/lists/page.js` (saved lists)
- Create: `components/CrmGate.js`
- Modify: `lib/roles.js` (nav and `allows`), `lib/staff.check.mjs`
- Modify: the work-page CSS file used by the `.public.work` pages (find it with `grep -rn "\.work" app/*.css`)

**Interfaces:**
- Consumes `supabase` and `useStaffSession` (Task 2) and `filterCreators`, `sortCreators`, `optionsFrom` and `formatCount` (Task 3).
- Produces:
  - Routes `/crm`, `/crm/view?id=` and `/crm/lists`.
  - Nav label "Creator database". For admin it sits in the main list after "Creators"; for specialists, finance and talents it is a top-level link.

- [ ] **Step 1: Extend `lib/staff.check.mjs`.**
  - For `admin`, `specialists`, `finance` and `talents`: `assert(allows(role, "/crm"))` and `assert(allows(role, "/crm/view"))`.
  - `assert(!allows("brands", "/crm") && !allows("creators", "/crm"))`.

- [ ] **Step 2:** Run `node lib/staff.check.mjs`. Expected: FAIL (cannot open /crm).

- [ ] **Step 3: Add `/crm`** to `navFor` and to the `roots` of specialists, finance and talents in `lib/roles.js`. Admin already allows everything.

- [ ] **Step 4:** Run `node lib/staff.check.mjs`. Expected: `staff.js: all checks passed`.

- [ ] **Step 5: `components/CrmGate.js`** wraps its children in `Workspace`.
  - While loading, it shows "Loading creators…".
  - With no Supabase session, it shows "Sign in with your KYNX Google account to see the creator database."
  - When a query returns zero rows and `is_staff` is false, it shows "This account is not on the KYNX staff list." To get `is_staff`, call `supabase.rpc("is_staff")`; also grant execute on `is_staff` to authenticated in schema.sql.

- [ ] **Step 6: `/crm`**
  - Load `creator_summary` once (`select * order by tiktok_followers desc nulls last`, using `.range` pages of 1000 until done).
  - Show a search box, selects for niche, tier and PIC (from `optionsFrom`), a follower minimum, and a Worked-with-us/Pitched-only/All toggle.
  - Show a count, "N creators", and a table: name and username, TikTok, IG, tier, niche, PIC, campaigns.
  - Each row links to `/crm/view?id=`.
  - Filter in memory with `filterCreators`.
  - An "Add creator" button opens the empty edit form on `/crm/view?id=new`.

- [ ] **Step 7: `/crm/view?id=`**
  - Show the profile with links, followers and `followers_checked_at`, tier, niche, content style, rate, contact, PIC and remarks.
  - Show campaign history from `creator_campaigns` joined with `campaigns(name, brand)`, newest `post_date` first: campaign, brand, platform, deliverables, cost, post due, post date, and days late when post_date > post_due.
  - An **Edit** button turns the fields into inputs and saves with `update`. With `id=new` it uses `insert`; `tiktok_username` is required and normalized like `norm_username`.
  - **Add to list** picks or creates a list.

- [ ] **Step 8: `/crm/lists`.** Show the lists with counts. Opening a list shows its creators, each with a remove button. A new list is created by name.

- [ ] **Step 9: Verify in the dev server**, signed in as staff after the Task 4 import.
  - `/crm` shows the full count.
  - Search "trinidad" finds MJ Trinidad.
  - "Pitched only" plus "Worked with us" equals "All".
  - A profile shows its campaigns.
  - An edit survives a reload.
  - Adding a creator to a new list shows in `/crm/lists`.
  - There are no console errors at 1440 or 390 wide.

- [ ] **Step 10: Commit**

  ```bash
  git add app/crm components/CrmGate.js lib/roles.js lib/staff.check.mjs <css file>
  git commit -m "Creator database pages: directory, profile with campaign history, saved lists."
  ```

### Task 6: Weekly TikTok follower refresh

**Files:**
- Create: `supabase/functions/tiktok-followers/index.js`
- Create: `supabase/functions/tiktok-followers/check.mjs`
- Modify: `supabase/schema.sql`, adding a commented "schedule" block that the user runs separately

**Interfaces:**
- Produces:
  - `parseFollowers(html: string) -> number | null`, exported from `index.js`. It reads `"followerCount":<n>` from the page's embedded JSON (`__UNIVERSAL_DATA_FOR_REHYDRATION__`).
  - The function updates up to 150 creators per run, oldest `followers_checked_at` first (nulls first).
  - It sets `tiktok_followers` only when the parse succeeds, and always sets `followers_checked_at`.
  - It waits 1.5 s between profiles.
  - It runs `Deno.serve` only when `globalThis.Deno` exists, so Node can import it.

- [ ] **Step 1: Write a failing `check.mjs`.**
  - `parseFollowers('…"stats":{"followerCount":192600,"heartCount":1}…') === 192600`
  - `parseFollowers("<html>login</html>") === null`
  - It prints `tiktok-followers: all checks passed`.

- [ ] **Step 2:** Run `node supabase/functions/tiktok-followers/check.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement `index.js`.**
  - It fetches `https://www.tiktok.com/@<username>` with a desktop browser User-Agent.
  - It uses the env values `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, which Edge Functions provide on their own.

- [ ] **Step 4:** Run the check. Expected: `tiktok-followers: all checks passed`.

- [ ] **Step 5: The user deploys the function.**
  1. In Supabase, go to **Edge Functions → Deploy a new function → Via editor**.
  2. Name it `tiktok-followers`, paste `index.js` and deploy.
  3. Run the schedule SQL: `cron.schedule('tiktok-followers', '0 3 * * 1', …net.http_post…)`. This runs every Monday at 03:00 UTC.

- [ ] **Step 6:** Click **Test** once on the function. Expected: the response says how many profiles were updated (more than 0), and those creators get a fresh `followers_checked_at`.

- [ ] **Step 7: Commit**

  ```bash
  git add supabase/functions supabase/schema.sql
  git commit -m "Creator database: weekly TikTok follower refresh."
  ```
