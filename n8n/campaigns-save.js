// n8n Code node "Save campaigns" (Run Once for All Items), placed after the POST webhook.
// Only signed-in staff can save. n8n/apply-campaigns.mjs fills in the three values below.
const CLIENT_ID = "__GOOGLE_CLIENT_ID__";
const STAFF_HASHES = __STAFF_HASHES__;
const cleanCampaigns = __CLEAN_CAMPAIGNS__;

const body = $input.first().json.body || {};
const reply = (status, json) => [{ json: { status, ...json } }];

let info;
try {
  info = await this.helpers.httpRequest({ url: "https://oauth2.googleapis.com/tokeninfo", qs: { id_token: String(body.idToken || "") }, json: true });
} catch {
  return reply(401, { error: "Your sign-in has expired. Sign in again." });
}
if (info.aud !== CLIENT_ID || String(info.email_verified) !== "true" || Number(info.exp) * 1000 < Date.now()) {
  return reply(401, { error: "Your sign-in has expired. Sign in again." });
}
const bytes = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(info.email).toLowerCase()));
const hash = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
if (!STAFF_HASHES.includes(hash)) return reply(403, { error: "This account is not on the staff list." });

// Staff load every campaign, drafts included; the public GET only lists published ones.
if (body.action === "load") {
  const saved = $getWorkflowStaticData("global");
  return reply(200, { campaigns: saved.campaigns || [], updatedAt: saved.updatedAt || "" });
}

let campaigns;
try {
  campaigns = cleanCampaigns(body.campaigns);
} catch (error) {
  return reply(400, { error: error.message });
}
const store = $getWorkflowStaticData("global");
store.campaigns = campaigns;
store.updatedBy = String(info.email).toLowerCase();
store.updatedAt = new Date().toISOString();
return reply(200, { ok: true, count: campaigns.length, updatedAt: store.updatedAt });
