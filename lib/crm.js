// Search, filter and sort for the creator database (/crm). Rows are Supabase `creator_summary` rows.

export function filterCreators(rows, { q = "", niche = "", tier = "", pic = "", style = "", minFollowers = null, maxFollowers = null, worked = "all" } = {}) {
  const needle = q.trim().toLowerCase();
  return rows.filter((row) => {
    if (needle && ![row.tiktok_username, row.name, row.remarks, ...(row.niche || [])].some((field) => field && String(field).toLowerCase().includes(needle))) return false;
    if (niche && !(row.niche || []).includes(niche)) return false;
    if (tier && row.tier !== tier) return false;
    if (style && row.content_style !== style) return false;
    if (pic && !(row.pic || "").split(",").map((name) => name.trim()).includes(pic)) return false;
    if (minFollowers != null && !(row.tiktok_followers >= minFollowers)) return false;
    if (maxFollowers != null && !(row.tiktok_followers != null && row.tiktok_followers <= maxFollowers)) return false;
    if (worked === "worked" && !row.worked_with_us) return false;
    if (worked === "pitched" && row.worked_with_us) return false;
    return true;
  });
}

// Numbers high to low with blanks last; names A to Z.
export function sortCreators(rows, key) {
  const label = (row) => (row.name || row.tiktok_username || "").toLowerCase();
  const number = { followers: "tiktok_followers", campaigns: "campaign_count" }[key];
  return [...rows].sort((a, b) => {
    if (!number) return label(a).localeCompare(label(b));
    const x = a[number] ?? -1;
    const y = b[number] ?? -1;
    return y - x || label(a).localeCompare(label(b));
  });
}

export function optionsFrom(rows) {
  const sorted = (values) => [...new Set(values.map((value) => (value || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return {
    niches: sorted(rows.flatMap((row) => row.niche || [])),
    tiers: sorted(rows.map((row) => row.tier)),
    pics: sorted(rows.flatMap((row) => (row.pic || "").split(","))),
    styles: sorted(rows.map((row) => row.content_style)),
  };
}

// Same rule as norm_username in scripts/crm_import.py: lowercase, no @, username pulled out of a profile link.
export function normUsername(value) {
  const text = String(value || "").trim().toLowerCase();
  const link = /tiktok\.com\/@([^/?\s]+)/.exec(text);
  return (link ? link[1] : text).replace(/^@+/, "").trim();
}

export function formatCount(n) {
  if (n == null) return "—";
  const short = (value, unit) => `${Number(value.toFixed(1))}${unit}`;
  if (n >= 1e6) return short(n / 1e6, "M");
  if (n >= 1e3) return short(n / 1e3, "K");
  return String(n);
}

// A stored link as a safe web address: adds https:// when missing, so "javascript:" and the like never become links.
export function webLink(value) {
  const text = String(value || "").trim();
  if (!text.includes(".") || /\s/.test(text)) return "";
  return /^https?:\/\//i.test(text) ? text : `https://${text.replace(/^\/+/, "")}`;
}

// [network, label, url] for each social the creator has; TikTok falls back to the username.
export function socialLinks(row) {
  return [
    ["tiktok", "TikTok", webLink(row.tiktok_url) || (row.tiktok_username ? `https://www.tiktok.com/@${row.tiktok_username}` : "")],
    ["instagram", "Instagram", webLink(row.ig_url)],
    ["facebook", "Facebook", webLink(row.fb_url)],
  ].filter(([, , url]) => url);
}
