// Run: node supabase/functions/creators-sheet/check.mjs [sheet.json]
// Runs the sheet's Apps Script (sheet-script.gs) on fake tabs, then the function's matching (index.js) on what it would send.
// sheet.json (optional): { [tab]: rows of cells } exported from the real workbook, to print what a sync would save.
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";
import { build, handle, save } from "./index.js";

const script = fs.readFileSync(new URL("./sheet-script.gs", import.meta.url), "utf8");
const context = { Date, Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) }, Session: { getScriptTimeZone: () => "UTC" } };
vm.runInNewContext(script, context);
const sheet = (values) => ({ getDataRange: () => ({ getValues: () => values }) });
const send = (tabs) => Object.fromEntries(Object.entries(tabs).map(([name, values]) => [name, context.readTab(sheet(values), context.TABS[name])]));

const head = ["Creator's Full Name", "Facebook Link", "Instagram Link", "TikTok Link", "Mobile Number", "Home Address", "Bank Name", "Content Niche\nSelect All", "Talent Manager", "1 organic TT video rate range"];
const tabs = send({
  "KYNX Exclusive Creators": [
    ["Exclusive Creators"],
    head,
    ["Ana Ysabel Buenaventura", "N/A", "https://www.instagram.com/x", "https://www.tiktok.com/@anaysa?x=1", "0999 000 0000", "Secret Street 1", "BPI", "Beauty,Fashion", "Andrea", "10,000 - 30,000"],
    ["Nicole Quinzon", "N/A", "", "https://www.tiktok.com/@ninanicoleq", "0999", "Hidden Road", "BDO", "Lifestyle", "Maxine", "5000"],
    ["Michael Jhay C. Ocampo", "", "", "https://www.tiktok.com/@mjocampoo", "", "", "", "Comedy", "Andrea", ""],
    ["Marcuz John Trinidad", "", "", "https://www.tiktok.com/@marcuzjtrinidad", "", "", "", "Comedy", "Cyrus", ""],
    ["Non - Exclusive Creators"],
    head,
    ["Elena Leonardo", "", "", "https://www.tiktok.com/search?q=elena", "", "", "", "Beauty", "", ""],
    ["Jieanne Tie", "", "", "https://www.tiktok.com/@tiujieanne", "", "", "", "Beauty", "", ""],
    ["Joaquin Iñigo Reyes", "", "", "https://www.tiktok.com/@itsinigoreyes", "0917", "Some Ave", "", "Lifestyle", "", ""],
  ],
  "KYNX Non Exclusive Creators": [
    ["Non Exclusive Creators"],
    ["Creator's Full Name", "TikTok Link", "Bank Details", "Content Niche\nSelect All"],
    ["Joaquin Iñigo Reyes", "https://www.tiktok.com/@itsinigoreyes", "BDO 0020 5008", "Lifestyle"],
    ["Jieanne Tiu", "https://www.tiktok.com/@tiujieanne", "", "Beauty"],
  ],
  "Exclusive Tracker without SI from KYNX": [
    ["Creator Projects & Revenue Tracker"],
    ["", "Project Date", "Creator Name", "Posted link", "Creator Status", "Brand", "Talent Manager", "Campaign", "Net Pay", "Deal Status"],
    ["", new Date("2026-06-30T00:00:00Z"), "Ysa", "https://vt.tiktok.com/a", "Exclusive", "Shopee ", "Andrea", "Pinakamurang Data", 98765, "Done"],
    ["", new Date("2026-07-02T00:00:00Z"), "Ysa", "", "Exclusive", "Shopee", "Andrea", "Pinakamurang Data", 98765, "Ongoing"],
    ["", "(before joining KYNX)", "Nina", "https://www.instagram.com/p/1", "Exclusive", "Dito", "Maxine", "", 5, "Done"],
    ["", "2026-08-01", "MJ", "", "Exclusive", "Tinder", "Andrea", "Tinder face check", 5, ""],
    ["", "2026-08-01", "I�igo", "", "Non-exclusive", "Pantene", "Andrea", "Pantene Campaign", 5, "Pending Payment"],
    ["", "2026-08-02", "Jieanne Tiu", "", "", "Pantene", "Andrea", "Pantene Campaign", 5, "Done"],
    ["", "2026-08-01", "3 KOLs", "", "", "PAL", "Andrea", "PAL Week", 5, "Done"],
    ["", "2026-08-01", "Paige Arota", "", "", "PAL", "Andrea", "PAL Week", 5, "Done"],
  ],
});

const sent = JSON.stringify(tabs);
for (const secret of ["Secret Street", "Hidden Road", "0999", "BDO", "BPI", "98765", "10,000", "0020 5008", "Mobile", "Net Pay"]) {
  assert(!sent.includes(secret), `${secret} would leave the sheet`);
}

assert.equal(handle("https://www.tiktok.com/@russ_sntgo?fbclid=1"), "russ_sntgo");
assert.equal(handle("https://www.tiktok.com/search?q=elena"), null);
const { people, links, unmatched, groups, skipped } = build(tabs);
assert.deepEqual([...people.keys()].sort(), ["anaysa", "itsinigoreyes", "marcuzjtrinidad", "mjocampoo", "ninanicoleq", "tiujieanne"]);
assert.equal(people.get("anaysa").kynx_contract, "Exclusive");
assert.equal(people.get("anaysa").talent_manager, "Andrea");
assert.deepEqual(people.get("anaysa").niche, ["Beauty", "Fashion"]);
assert.equal(people.get("anaysa").fb_url, undefined);
assert.equal(people.get("itsinigoreyes").kynx_contract, "Non-exclusive", "the second table on the Exclusive tab is non-exclusive");
assert.equal(people.get("tiujieanne").name, "Jieanne Tiu");
const byKey = Object.fromEntries(links.map((row) => [`${row.username} ${row.campaign}`, row]));
assert.equal(links.length, 5);
const ysa = byKey["anaysa Pinakamurang Data"];
assert.deepEqual([ysa.progress, ysa.stage, ysa.brand, ysa.deliverables_completed, ysa.post_date], ["Ongoing", "POSTED", "Shopee", 1, "2026-07-02"]);
const nina = byKey["ninanicoleq Dito"];
assert.deepEqual([nina.platform, nina.post_date, nina.progress], ["Instagram", null, "Done"]);
assert.equal(byKey["mjocampoo Tinder face check"].stage, "CONFIRMED");
assert.equal(byKey["itsinigoreyes Pantene Campaign"].stage, "POSTED");
assert(byKey["tiujieanne Pantene Campaign"]);
assert.deepEqual(unmatched, { "Paige Arota": 1 });
assert.equal(groups, 1);
assert.deepEqual(skipped, ["Elena Leonardo"]);
// save() against a fake Supabase: what it writes, in what order.
globalThis.Deno = { env: { get: (name) => ({ SUPABASE_URL: "https://db.example", SUPABASE_SERVICE_ROLE_KEY: "service" })[name] } };
const calls = [];
globalThis.fetch = async (url, options) => {
  const path = decodeURIComponent(url.replace("https://db.example/rest/v1/", ""));
  calls.push({ method: options.method, path, prefer: options.headers.Prefer || "", body: options.body ? JSON.parse(options.body) : null });
  let body = "";
  if (options.method === "GET" && path.startsWith("creators?")) body = JSON.stringify([...people.keys()].map((u, i) => ({ id: `id-${u}`, tiktok_username: u, name: u === "anaysa" ? "Ana (staff edit)" : null, niche: [] })));
  if (options.method === "GET" && path.startsWith("campaigns?")) body = JSON.stringify([{ id: "k-shopee", name: "Pinakamurang Data" }, { id: "k-dito", name: "Dito" }, { id: "k-tinder", name: "Tinder face check" }, { id: "k-pantene", name: "Pantene Campaign" }]);
  return new Response(body || null, { status: options.method === "POST" ? 201 : options.method === "PATCH" ? 204 : 200 });
};
const result = await save(tabs);
assert.equal(result.ok, true, JSON.stringify(result));
assert.deepEqual([result.creators, result.exclusive, result.campaigns, result.ongoing], [6, 4, 5, 1]);
const order = calls.map((c) => `${c.method} ${c.path.split("?")[0]}`);
assert.equal(order[0], "POST creators");
assert(calls[0].prefer.includes("ignore-duplicates"), "new creators only; staff edits kept");
assert.equal(order[1], "GET creators");
assert(calls[1].path.includes('tiktok_username=in.("anaysa"'));
const patches = calls.filter((c) => c.method === "PATCH" && c.path.includes("tiktok_username=eq."));
assert(patches.length >= 1 && !patches.some((c) => "name" in c.body && c.path.endsWith("eq.anaysa")), "a staff-edited name is not overwritten");
const contract = calls.find((c) => c.method === "POST" && c.path.startsWith("creators") && c.prefer.includes("merge"));
assert.deepEqual(contract.body.find((r) => r.tiktok_username === "anaysa"), { tiktok_username: "anaysa", kynx_contract: "Exclusive", talent_manager: "Andrea" });
assert(calls.some((c) => c.method === "PATCH" && c.path.includes("kynx_contract=not.is.null&tiktok_username=not.in.(")), "creators gone from the sheet lose their contract");
const campaigns = calls.find((c) => c.method === "POST" && c.path.startsWith("campaigns"));
assert(campaigns.prefer.includes("ignore-duplicates") && campaigns.body.every((r) => Object.keys(r).join() === "name,brand"));
const history = calls.find((c) => c.path.startsWith("creator_campaigns"));
assert.equal(order.at(-1), "POST creator_campaigns");
assert.deepEqual(history.body.find((r) => r.campaign_id === "k-shopee"), { platform: "TikTok", stage: "POSTED", progress: "Ongoing", deliverables_completed: 1, post_date: "2026-07-02", creator_id: "id-anaysa", campaign_id: "k-shopee" });
assert(!JSON.stringify(calls).includes("98765"), "money never sent");
calls.length = 0;
const tiny = await save({ "KYNX Exclusive Creators": tabs["KYNX Exclusive Creators"].slice(0, 2) });
assert.equal(tiny.ok, false);
assert.equal(calls.length, 0, "a near-empty send changes nothing");
console.log("creators-sheet: all checks passed");

if (process.argv[2]) {
  const real = JSON.parse(fs.readFileSync(process.argv[2], "utf8"), (k, v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T00:00:00$/.test(v) ? new Date(`${v}Z`) : v));
  const result = build(send(real));
  const ongoing = result.links.filter((row) => row.progress === "Ongoing").length;
  const exclusive = [...result.people.values()].filter((p) => p.kynx_contract === "Exclusive").length;
  console.log(`creators ${result.people.size} (exclusive ${exclusive}); campaign rows ${result.links.length} (ongoing ${ongoing}); group rows ${result.groups}`);
  console.log("unmatched", result.unmatched);
}
