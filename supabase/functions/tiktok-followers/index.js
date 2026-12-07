// Supabase Edge Function "tiktok-followers": refreshes TikTok follower counts from each creator's public profile page.
// Deploy: Supabase > Edge Functions > Deploy a new function > Via editor, name tiktok-followers, paste this file.
// Runs every 3 hours from pg_cron (see the schedule block at the end of supabase/schema.sql).
// Reading TikTok pages this way is against TikTok's terms; KYNX accepted that for its own creators.

// 60 a run keeps it under the 150-second function limit; every 3 hours covers about 2,300 creators in 5 days.
const perRun = 60;
const pauseMs = 1500;
// Stop well before the 150-second limit even when TikTok is slow.
const budgetMs = 120_000;

export function parseFollowers(html) {
  const match = /"followerCount":(\d+)/.exec(html || "");
  return match ? Number(match[1]) : null;
}

async function refresh() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const due = await fetch(`${url}/rest/v1/creators?select=id,tiktok_username&order=followers_checked_at.asc.nullsfirst&limit=${perRun}`, { headers }).then((r) => r.json());
  if (!Array.isArray(due)) return { error: due };
  const started = Date.now();
  let updated = 0;
  let checked = 0;
  for (const creator of due) {
    if (Date.now() - started > budgetMs) break;
    checked++;
    let followers = null;
    try {
      const page = await fetch(`https://www.tiktok.com/@${encodeURIComponent(creator.tiktok_username)}`, {
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9" },
      });
      followers = parseFollowers(await page.text());
    } catch {
      /* keep the old number */
    }
    const patch = { followers_checked_at: new Date().toISOString() };
    if (followers !== null) {
      patch.tiktok_followers = followers;
      updated++;
    }
    await fetch(`${url}/rest/v1/creators?id=eq.${creator.id}`, { method: "PATCH", headers, body: JSON.stringify(patch) });
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
  return { checked, updated };
}

if (globalThis.Deno) {
  Deno.serve(async () => Response.json(await refresh()));
}
