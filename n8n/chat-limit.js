// n8n Code node "Check sign-in and limit" (Run Once for All Items).
// Verifies the visitor's Google ID token, then allows 10 messages per Google account per day (Manila time).
// The client ID placeholder below is filled in by n8n/apply-chat-limit.mjs.
const CLIENT_ID = "__GOOGLE_CLIENT_ID__";
const LIMIT = 10;

const item = $input.first().json;
const token = item.metadata?.idToken || item.idToken;
const blocked = (output) => [{ json: { blocked: true, output } }];

if (!token) return blocked("Please sign in with Google to chat.");

let info;
try {
  info = await this.helpers.httpRequest({ url: "https://oauth2.googleapis.com/tokeninfo", qs: { id_token: token }, json: true });
} catch {
  return blocked("Your sign-in has expired. Please sign in with Google again.");
}
if (info.aud !== CLIENT_ID || String(info.email_verified) !== "true" || Number(info.exp) * 1000 < Date.now()) {
  return blocked("Your sign-in has expired. Please sign in with Google again.");
}

const email = String(info.email).toLowerCase();
const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const store = $getWorkflowStaticData("global");
// Keep only today's counts.
if (store.day !== day) {
  store.day = day;
  store.counts = {};
}
const used = store.counts[email] || 0;
if (used >= LIMIT) {
  return blocked(`You've used your ${LIMIT} messages for today. Come back tomorrow, or use the contact page: https://kynxautomation.github.io/kynx-influence-hub/contact/`);
}
store.counts[email] = used + 1;

const { idToken, ...metadata } = item.metadata || {};
return [{ json: { ...item, idToken: undefined, metadata: { ...metadata, email }, blocked: false } }];
