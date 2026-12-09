// Supabase Edge Function: receives the "KYNX Creator's Information and Campaigns" Google Sheet from its Apps Script
// (sheet-script.gs, every hour and on "Sync now") and saves the roster and campaigns in the creator database.
// Deploy with "Verify JWT" off; the script proves itself with the KYNX_SHEET_KEY secret instead.
// Only names, profile links, niche, talent manager, contract and the trackers' campaign columns are read.
// Phones, addresses, birthdays, bank details, rates, money and SI/TIN never leave the sheet (the script does not send them).

const ROSTERS = { "KYNX Exclusive Creators": "Exclusive", "KYNX Non Exclusive Creators": "Non-exclusive" };
const TRACKERS = [
  "Exclusive Tracker without SI from KYNX",
  "Exclusive Tracker with SI from KYNX",
  "Non-Exclusive Tracker without SI from KYNX",
  "Non-Exclusive Tracker with SI from KYNX",
];
// The sheet names at least this many creators; fewer means a renamed tab or a broken send, so nothing is changed.
const MIN_CREATORS = 5;
const MAX_ROWS = 5000;

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
const textOrNull = (value) => {
  const text = clean(value);
  return text && !["-", "N/A", "n/a", "None", "False"].includes(text) ? text : null;
};

export function handle(link) {
  // Only a profile link counts: a TikTok search link ("tiktok.com/search?q=...") names nobody.
  const match = /tiktok\.com\/@([A-Za-z0-9_.]+)/.exec(String(link ?? ""));
  return match ? match[1].toLowerCase() : null;
}

function fold(text) {
  let value = clean(text);
  if (!value.includes("�")) value = value.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  return value.toLowerCase().replace(/-/g, " ").replace(/[^a-z� ]/g, "").split(" ").filter(Boolean);
}

function parseDate(value) {
  const text = clean(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  if (!/[a-z]/i.test(text) || /joining/i.test(text)) return null;
  const time = Date.parse(`${text} UTC`);
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
}

function platformOf(link) {
  const text = String(link ?? "").toLowerCase();
  for (const [word, name] of [["tiktok", "TikTok"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["fb.", "Facebook"], ["youtu", "YouTube"]]) {
    if (text.includes(word)) return name;
  }
  return null;
}

// tabs: { [tab name]: [{ section: "Non - Exclusive Creators" } | { cells: { [header]: value } }] }, as sheet-script.gs sends them.
function* rows(tabs, tab) {
  let section = null;
  for (const row of (Array.isArray(tabs?.[tab]) ? tabs[tab] : []).slice(0, MAX_ROWS)) {
    if (row && typeof row.section === "string") section = row.section;
    else if (row && row.cells && typeof row.cells === "object") yield [section, row.cells];
  }
}

function readRoster(tabs, skipped) {
  const people = new Map();
  for (const [tab, contract] of Object.entries(ROSTERS)) {
    for (const [section, r] of rows(tabs, tab)) {
      // The Exclusive tab carries a second, non-exclusive table under a "Non - Exclusive Creators" title.
      const kind = section && /non\W*exclusive/i.test(section) ? "Non-exclusive" : contract;
      const name = textOrNull(r["Creator's Full Name"]);
      if (!name) continue;
      const username = handle(r["TikTok Link"]);
      if (!username) {
        if (!skipped.includes(name)) skipped.push(name);
        continue;
      }
      if (!people.has(username)) people.set(username, { tiktok_username: username, name, niche: [], kynx_contract: kind, aliases: [] });
      const person = people.get(username);
      // The same creator can be spelled two ways (Jieanne Tiu / Tie): the tab's own main table names them, both spellings match.
      person.aliases.push(name);
      if (section === null) person.name = name;
      if (kind === "Exclusive") person.kynx_contract = "Exclusive";
      for (const [field, column] of [["tiktok_url", "TikTok Link"], ["ig_url", "Instagram Link"], ["fb_url", "Facebook Link"]]) {
        const link = textOrNull(r[column]);
        if (link && !person[field]) person[field] = link;
      }
      const manager = textOrNull(r["Talent Manager"]);
      if (manager && !person.talent_manager) person.talent_manager = manager;
      for (const niche of String(r["Content Niche Select All"] ?? "").split(",").map((item) => item.trim()).filter(Boolean)) {
        if (!person.niche.includes(niche)) person.niche.push(niche);
      }
    }
  }
  return people;
}

function matcher(people) {
  const names = [...people.values()].flatMap((person) => person.aliases.map((alias) => [person.tiktok_username, fold(alias)]));
  // An unreadable letter in the sheet (I�igo) matches any letter.
  const loose = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/�/g, ".");
  return (raw) => {
    const words = fold(raw);
    if (!words.length) return null;
    const whole = words.join("");
    let hits = new Set();
    const starts = new Set();
    for (const [username, tokens] of names) {
      const bare = username.replace(/[_.]/g, "");
      if (words.join(" ") === tokens.join(" ")) return username;
      if (new RegExp(`^${loose(whole)}`).test(bare)) starts.add(username);
      // Every word of the tracker name starts a word of the full name ("Shek" -> Shekinah, "Tan rafa").
      if (words.length <= tokens.length && words.every((word) => tokens.some((token) => new RegExp(`^${loose(word)}`).test(token)))) hits.add(username);
      // A nickname in the handle ("Nina" -> @ninanicoleq, "Tanrafa" -> @tanrafa_), or initials ("MJ").
      else if (whole.length >= 3 && new RegExp(loose(whole)).test(bare)) hits.add(username);
      else if (words.length === 1 && whole.length === 2 && tokens.slice(0, 2).map((token) => token[0]).join("") === whole) hits.add(username);
    }
    const both = [...hits].filter((username) => starts.has(username));
    if (hits.size > 1 && both.length === 1) hits = new Set(both); // shared initials: the handle that starts with them wins ("MJ" -> @mjocampoo)
    return hits.size === 1 ? [...hits][0] : null;
  };
}

function readTrackers(tabs, find) {
  const history = new Map();
  const unmatched = {};
  let groups = 0;
  for (const tab of TRACKERS) {
    for (const [, r] of rows(tabs, tab)) {
      const raw = clean(r["Creator Name"] ?? r.Creator);
      const brand = textOrNull(r.Brand);
      const campaign = textOrNull(r.Campaign) || brand;
      if (!raw || !campaign) continue;
      if (/^\d+\s*kols?$/i.test(raw)) {
        groups++;
        continue;
      }
      const username = find(raw);
      if (!username) {
        unmatched[raw] = (unmatched[raw] || 0) + 1;
        continue;
      }
      const key = `${username}\n${campaign}`;
      if (!history.has(key)) history.set(key, { username, campaign, brand, deals: [], links: 0, dates: [], platform: null });
      const row = history.get(key);
      const link = textOrNull(r["Posted link"]);
      row.deals.push(textOrNull(r["Deal Status"]));
      if (link) row.links++;
      row.platform ||= platformOf(link);
      const day = parseDate(r["Project Date"]);
      if (day) row.dates.push(day);
    }
  }
  const links = [...history.values()].map((row) => {
    // One row per creator and campaign: ongoing while any of its tracker lines is still Ongoing.
    const deals = row.deals.filter(Boolean);
    const deal = deals.includes("Ongoing") ? "Ongoing" : deals.at(-1) ?? null;
    const stage = deal && /^cancel/i.test(deal) ? "DROPPED" : row.links || (deal && deal !== "Ongoing") ? "POSTED" : "CONFIRMED";
    return {
      username: row.username,
      campaign: row.campaign,
      brand: row.brand,
      platform: row.platform,
      stage,
      progress: deal,
      deliverables_completed: row.links,
      post_date: stage === "POSTED" && row.dates.length ? row.dates.sort().at(-1) : null,
    };
  });
  return { links, unmatched, groups };
}

export function build(tabs) {
  const skipped = [];
  const people = readRoster(tabs, skipped);
  const { links, unmatched, groups } = readTrackers(tabs, matcher(people));
  return { people, links, unmatched, groups, skipped };
}

export async function save(tabs) {
  const { people, links, unmatched, groups, skipped } = build(tabs);
  if (people.size < MIN_CREATORS) return { ok: false, error: `Only ${people.size} creators found; check the tab names. Nothing was changed.` };
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const call = async (path, method, body, prefer) => {
    const response = await fetch(`${url}/rest/v1/${path}`, { method, headers: prefer ? { ...headers, Prefer: prefer } : headers, body: body && JSON.stringify(body) });
    if (!response.ok) throw new Error(`${method} ${path.split("?")[0]}: ${response.status} ${(await response.text()).slice(0, 200)}`);
    // return=minimal answers 201 or 204 with no body.
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };
  const upsert = (table, body, onConflict, keep) => call(`${table}?on_conflict=${onConflict}`, "POST", body, `resolution=${keep ? "ignore" : "merge"}-duplicates,return=minimal`);

  // Creators: new ones are added; existing ones keep what staff entered and only get empty fields filled.
  const profile = ["tiktok_username", "name", "tiktok_url", "ig_url", "fb_url", "niche"];
  const fresh = [...people.values()].map((person) => Object.fromEntries(profile.map((field) => [field, person[field] ?? (field === "niche" ? [] : null)])));
  await upsert("creators", fresh, "tiktok_username", true);
  const usernames = [...people.keys()].map((username) => `"${username}"`).join(",");
  const stored = new Map((await call(`creators?select=id,${profile.join(",")}&tiktok_username=in.(${usernames})`, "GET")).map((row) => [row.tiktok_username, row]));
  let filled = 0;
  for (const row of fresh) {
    const old = stored.get(row.tiktok_username) || {};
    const empty = (value) => value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length);
    const patch = Object.fromEntries(Object.entries(row).filter(([field, value]) => field !== "tiktok_username" && !empty(value) && empty(old[field])));
    if (Object.keys(patch).length) {
      await call(`creators?tiktok_username=eq.${row.tiktok_username}`, "PATCH", patch);
      filled++;
    }
  }
  // Contract and talent manager follow the sheet; a creator no longer on it loses both.
  await upsert("creators", [...people.values()].map((person) => ({ tiktok_username: person.tiktok_username, kynx_contract: person.kynx_contract, talent_manager: person.talent_manager ?? null })), "tiktok_username");
  await call(`creators?kynx_contract=not.is.null&tiktok_username=not.in.(${usernames})`, "PATCH", { kynx_contract: null, talent_manager: null });

  // Campaigns: name and brand only, so a campaign already in the database keeps its other fields.
  const brands = new Map();
  for (const row of links) if (!brands.has(row.campaign)) brands.set(row.campaign, row.brand);
  if (brands.size) await upsert("campaigns", [...brands].map(([name, brand]) => ({ name, brand })), "name", true);
  const campaignIds = new Map();
  for (let offset = 0; ; offset += 1000) {
    const page = await call(`campaigns?select=id,name&order=id&offset=${offset}&limit=1000`, "GET");
    page.forEach((row) => campaignIds.set(row.name, row.id));
    if (page.length < 1000) break;
  }
  const fields = ["platform", "stage", "progress", "deliverables_completed", "post_date"];
  const rowsOut = links.map((row) => ({ ...Object.fromEntries(fields.map((field) => [field, row[field]])), creator_id: stored.get(row.username).id, campaign_id: campaignIds.get(row.campaign) }));
  // shortcut: rows deleted from the sheet stay on the site (creator_campaigns also holds Lark and TTO history, with no
  // column saying where a row came from); change the row's Deal Status instead. Add a source column if deletes must sync.
  if (rowsOut.length) await upsert("creator_campaigns", rowsOut, "creator_id,campaign_id");

  const exclusive = [...people.values()].filter((person) => person.kynx_contract === "Exclusive").length;
  const ongoing = links.filter((row) => row.progress === "Ongoing").length;
  return {
    ok: true,
    creators: people.size,
    exclusive,
    nonExclusive: people.size - exclusive,
    filled,
    campaigns: links.length,
    ongoing,
    past: links.length - ongoing,
    groupRowsSkipped: groups,
    withoutTikTokLink: skipped,
    unmatched,
  };
}

// Same length and every character equal, without stopping at the first difference.
function sameSecret(a, b) {
  if (typeof a !== "string" || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

if (globalThis.Deno) {
  Deno.serve(async (request) => {
    if (request.method !== "POST") return Response.json({ ok: false, error: "POST only." }, { status: 405 });
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ ok: false, error: "The request was not JSON." }, { status: 400 });
    }
    const secret = Deno.env.get("KYNX_SHEET_KEY");
    if (!secret) return Response.json({ ok: false, error: "Set the KYNX_SHEET_KEY secret on this function." }, { status: 500 });
    if (!sameSecret(body?.key, secret)) return Response.json({ ok: false, error: "Wrong key." }, { status: 401 });
    try {
      return Response.json(await save(body.tabs));
    } catch (error) {
      return Response.json({ ok: false, error: String(error.message || error) }, { status: 500 });
    }
  });
}
