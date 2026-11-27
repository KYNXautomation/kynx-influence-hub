// Run: node n8n/campaigns-save.check.mjs — runs n8n/campaigns-save.js against a fake n8n.
import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import { cleanCampaigns } from "../lib/campaignRules.js";

const clientId = "123-abc.apps.googleusercontent.com";
const staff = crypto.createHash("sha256").update("boss@ky-nx.com").digest("hex");
const source = fs.readFileSync(new URL("./campaigns-save.js", import.meta.url), "utf8")
  .replace(`"__GOOGLE_CLIENT_ID__"`, JSON.stringify(clientId))
  .replace("__STAFF_HASHES__", JSON.stringify([staff]))
  .replace("__CLEAN_CAMPAIGNS__", cleanCampaigns.toString());
const run = new Function("$input", "$getWorkflowStaticData", `return (async function () { ${source} }).call(this);`);
const token = (email, extra = {}) => ({ aud: clientId, email, email_verified: "true", exp: String(Math.floor(Date.now() / 1000) + 3600), ...extra });
const save = async (info, campaigns, store = {}) => {
  const ctx = { helpers: { httpRequest: async () => { if (info instanceof Error) throw info; return info; } } };
  const [out] = await run.call(ctx, { first: () => ({ json: { body: { idToken: "t", campaigns } } }) }, () => store);
  return { ...out.json, store };
};
const good = [{ id: "shopee-12-12", title: "Shopee 12.12", brand: "Shopee", published: true, platforms: ["TikTok", "Snapchat"], minFollowers: "10000", deliverables: "1 TikTok video\n\n2 IG stories", applyBy: "2026-12-05", postFrom: "bad", fee: "Paid" }];

const ok = await save(token("Boss@KY-NX.com"), good);
assert.equal(ok.status, 200, ok.error);
assert.deepEqual(ok.store.campaigns[0].platforms, ["TikTok"]);
assert.deepEqual(ok.store.campaigns[0].deliverables, ["1 TikTok video", "2 IG stories"]);
assert.equal(ok.store.campaigns[0].minFollowers, 10000);
assert.equal(ok.store.campaigns[0].postFrom, "");
assert.equal((await save(token("someone@gmail.com"), good)).status, 403, "not staff");
assert.equal((await save(new Error("400"), good)).status, 401, "bad token");
assert.equal((await save(token("boss@ky-nx.com", { aud: "x" }), good)).status, 401, "other site");
assert.equal((await save(token("boss@ky-nx.com"), [{ ...good[0], poster: "javascript:alert(1)" }])).status, 400, "bad poster");
assert.equal((await save(token("boss@ky-nx.com"), [good[0], good[0]])).status, 400, "duplicate id");
assert.equal((await save(token("boss@ky-nx.com"), "nope")).status, 400, "not a list");
const kept = { campaigns: [{ id: "old" }] };
await save(token("someone@gmail.com"), good, kept);
assert.deepEqual(kept.campaigns, [{ id: "old" }], "a refused save changes nothing");
const ctxLoad = { helpers: { httpRequest: async () => token("boss@ky-nx.com") } };
const [loaded] = await run.call(ctxLoad, { first: () => ({ json: { body: { idToken: "t", action: "load" } } }) }, () => ({ campaigns: [{ id: "draft", published: false }] }));
assert.deepEqual(loaded.json.campaigns, [{ id: "draft", published: false }], "staff see drafts");
const ctxOther = { helpers: { httpRequest: async () => token("someone@gmail.com") } };
const [refused] = await run.call(ctxOther, { first: () => ({ json: { body: { idToken: "t", action: "load" } } }) }, () => ({ campaigns: [{ id: "draft" }] }));
assert.equal(refused.json.status, 403, "visitors cannot load drafts");
console.log("campaign save checks pass");
