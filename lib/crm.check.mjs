// Run: node lib/crm.check.mjs
import assert from "node:assert";
import { socialLinks, webLink, filterCreators, formatCount, normUsername, optionsFrom, sortCreators } from "./crm.js";

const rows = [
  { id: "a", tiktok_username: "marcuzjtrinidad", name: "MJ Trinidad", niche: ["Entertainment"], tier: "Macro", pic: "Cyrus", tiktok_followers: 192600, campaign_count: 3, worked_with_us: true },
  { id: "b", tiktok_username: "gutomdiaries", name: "Alec Zohanne", niche: ["Lifestyle", "Food"], tier: "Mid", pic: "Andrea", tiktok_followers: 124500, campaign_count: 0, worked_with_us: false },
  { id: "c", tiktok_username: "unknownkol", name: null, niche: [], tier: null, pic: null, tiktok_followers: null, campaign_count: 1, worked_with_us: true },
];
const ids = (list) => list.map((row) => row.id);

assert.deepEqual(ids(filterCreators(rows, { q: "MARCUZ" })), ["a"]);
assert.deepEqual(ids(filterCreators(rows, { q: "trinidad" })), ["a"]);
assert.deepEqual(ids(filterCreators(rows, { niche: "Food" })), ["b"]);
assert.deepEqual(ids(filterCreators(rows, { minFollowers: 100000 })), ["a", "b"]);
assert.deepEqual(ids(filterCreators(rows, { maxFollowers: 150000 })), ["b"]);
assert.deepEqual(ids(filterCreators(rows, { worked: "pitched" })), ["b"]);
assert.deepEqual(ids(filterCreators(rows, { worked: "worked" })), ["a", "c"]);
assert.deepEqual(ids(filterCreators(rows, { worked: "all", tier: "", pic: "" })), ["a", "b", "c"]);
assert.deepEqual(ids(filterCreators(rows, { tier: "Mid", pic: "Andrea" })), ["b"]);

assert.deepEqual(ids(sortCreators(rows, "followers")), ["a", "b", "c"]);
assert.deepEqual(ids(sortCreators([rows[2], rows[1], rows[0]], "followers")), ["a", "b", "c"]);
assert.deepEqual(ids(sortCreators(rows, "campaigns")), ["a", "c", "b"]);
assert.deepEqual(ids(sortCreators(rows, "name")), ["b", "a", "c"]);
assert.notEqual(sortCreators(rows, "name"), rows, "sort must not reorder the input");

assert.deepEqual(optionsFrom(rows), { niches: ["Entertainment", "Food", "Lifestyle"], tiers: ["Macro", "Mid"], pics: ["Andrea", "Cyrus"], styles: [] });

assert.equal(formatCount(1234567), "1.2M");
assert.equal(formatCount(118400), "118.4K");
assert.equal(formatCount(950), "950");
assert.equal(formatCount(null), "—");
assert.equal(formatCount(1000), "1K");
assert.equal(normUsername("@ Marcuz"), "marcuz");
assert.equal(normUsername(" @@MarcuzJTrinidad "), "marcuzjtrinidad");
assert.equal(normUsername("https://www.tiktok.com/@GutomDiaries?lang=en"), "gutomdiaries");
assert.equal(normUsername("  "), "");
assert.deepEqual(ids(filterCreators([{ ...rows[0], content_style: "Skits" }, rows[1]], { style: "Skits" })), ["a"]);
assert.deepEqual(optionsFrom([{ ...rows[0], content_style: "Skits" }]).styles, ["Skits"]);
assert.equal(webLink("www.instagram.com/mj"), "https://www.instagram.com/mj");
assert.equal(webLink("https://facebook.com/mj"), "https://facebook.com/mj");
assert.equal(webLink("javascript:alert(1)"), "");
assert.equal(webLink("javascript:alert(document.cookie).x"), "https://javascript:alert(document.cookie).x");
assert.equal(webLink("@mj"), "");
assert.deepEqual(socialLinks({ tiktok_username: "mj", ig_url: "instagram.com/mj" }).map(([key, , url]) => [key, url]), [["tiktok", "https://www.tiktok.com/@mj"], ["instagram", "https://instagram.com/mj"]]);
console.log("crm.js: all checks passed");
