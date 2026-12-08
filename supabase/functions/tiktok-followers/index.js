// Supabase Edge Function "tiktok-followers": refreshes each creator's TikTok follower count, tier, profile picture, bio and latest captions.
// Deploy: Supabase > Edge Functions > Deploy a new function > Via editor, name tiktok-followers, paste this file.
// Runs every 20 minutes from pg_cron (see the schedule block at the end of supabase/schema.sql).
// Reading TikTok pages this way is against TikTok's terms; KYNX accepted that for its own creators.

// Reads TikTok's creator embed page: the normal profile page now answers automated reads with a "Please wait" check.
// About 30 creators a run fit the 120-second budget, so every 20 minutes covers about 2,700 creators in 1-2 days.
const perRun = 60;
const pauseMs = 1500;
// Stop well before the 150-second function limit even when TikTok is slow.
const budgetMs = 120_000;
// TikTok's picture links expire within days, so each picture is copied into this public Storage bucket.
const bucket = "avatars";
const maxPictureBytes = 300_000;
const browser = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9" };

export function parseFollowers(html) {
  const match = /"followerCount":(\d+)/.exec(html || "");
  return match ? Number(match[1]) : null;
}

// The creator's own picture (userInfo), not a video cover. Only a TikTok CDN https link is accepted.
export function parseAvatar(html) {
  const match = /"userInfo":\{[^}]*?"avatarThumbUrl":("(?:[^"\\]|\\.)*")/.exec(html || "");
  if (!match) return null;
  try {
    const url = new URL(JSON.parse(match[1]));
    return url.protocol === "https:" && /\.tiktokcdn(-[a-z]+)?\.com$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

// The creator's bio and latest video captions, kept so staff can guess a niche for creators who have none.
const maxCaptionChars = 2000;

export function parseBio(html) {
  const match = /"userInfo":\{[^}]*?"signature":("(?:[^"\\]|\\.)*")/.exec(html || "");
  if (!match) return null;
  try {
    return JSON.parse(match[1]).trim() || null;
  } catch {
    return null;
  }
}

export function parseCaptions(html) {
  const captions = [];
  for (const match of (html || "").matchAll(/"desc":("(?:[^"\\]|\\.)*")/g)) {
    try {
      const text = JSON.parse(match[1]).trim();
      if (text) captions.push(text);
    } catch {
      /* skip a caption that is not valid JSON */
    }
  }
  return captions.length ? captions.join("\n").slice(0, maxCaptionChars) : null;
}

// The tier bands the Lark sheets used: under 10K Nano, under 50K Micro, under 100K Mid, under 1M Macro, else Mega.
export function tierFor(followers) {
  if (followers == null) return null;
  return followers < 10_000 ? "Nano" : followers < 50_000 ? "Micro" : followers < 100_000 ? "Mid" : followers < 1_000_000 ? "Macro" : "Mega";
}

// Copies the picture into Storage and returns its public address, or null if it could not be copied.
async function storePicture(url, key, creatorId, pictureUrl) {
  const picture = await fetch(pictureUrl, { signal: AbortSignal.timeout(8000), headers: browser });
  const type = picture.headers.get("content-type") || "";
  if (!picture.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
  const bytes = await picture.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > maxPictureBytes) return null;
  const path = `${bucket}/${creatorId}.jpg`;
  const saved = await fetch(`${url}/storage/v1/object/${path}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": type, "x-upsert": "true", "Cache-Control": "max-age=86400" },
    body: bytes,
  });
  // The ?v= part makes browsers load a changed picture instead of the cached one.
  return saved.ok ? `${url}/storage/v1/object/public/${path}?v=${Date.now()}` : null;
}

async function refresh() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const due = await fetch(`${url}/rest/v1/creators?select=id,tiktok_username&order=followers_checked_at.asc.nullsfirst&limit=${perRun}`, { headers }).then((r) => r.json());
  if (!Array.isArray(due)) return { error: due };
  const started = Date.now();
  let updated = 0;
  let pictures = 0;
  let checked = 0;
  for (const creator of due) {
    if (Date.now() - started > budgetMs) break;
    checked++;
    const patch = { followers_checked_at: new Date().toISOString() };
    try {
      const page = await fetch(`https://www.tiktok.com/embed/@${encodeURIComponent(creator.tiktok_username)}`, { signal: AbortSignal.timeout(8000), headers: browser });
      const html = await page.text();
      const followers = parseFollowers(html);
      if (followers !== null) {
        patch.tiktok_followers = followers;
        patch.tier = tierFor(followers);
        updated++;
      }
      const bio = parseBio(html);
      if (bio) patch.tiktok_bio = bio;
      const captions = parseCaptions(html);
      if (captions) patch.tiktok_captions = captions;
      const pictureUrl = parseAvatar(html);
      const stored = pictureUrl ? await storePicture(url, key, creator.id, pictureUrl) : null;
      if (stored) {
        patch.avatar_url = stored;
        pictures++;
      }
    } catch {
      /* keep the old number and picture */
    }
    await fetch(`${url}/rest/v1/creators?id=eq.${creator.id}`, { method: "PATCH", headers, body: JSON.stringify(patch) });
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
  return { checked, updated, pictures };
}

if (globalThis.Deno) {
  Deno.serve(async () => Response.json(await refresh()));
}
