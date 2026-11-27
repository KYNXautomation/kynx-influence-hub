// Run: node n8n/chat-limit.check.mjs — runs n8n/chat-limit.js against a fake n8n.
import assert from "node:assert";
import fs from "node:fs";

const clientId = "123-abc.apps.googleusercontent.com";
const source = fs.readFileSync(new URL("./chat-limit.js", import.meta.url), "utf8").replace("__GOOGLE_CLIENT_ID__", clientId);
const run = new Function("$input", "$getWorkflowStaticData", `return (async function () { ${source} }).call(this);`);
const AsyncRun = (ctx, json, store) => run.call(ctx, { first: () => ({ json }) }, () => store);

const valid = { aud: clientId, email: "Visitor@Gmail.com", email_verified: "true", exp: String(Math.floor(Date.now() / 1000) + 3600) };
const google = (answer) => ({ helpers: { httpRequest: async () => { if (answer instanceof Error) throw answer; return answer; } } });
const message = { action: "sendMessage", sessionId: "s1", chatInput: "hi", metadata: { page: "/", idToken: "token" } };

const store = {};
for (let i = 1; i <= 10; i++) {
  const [out] = await AsyncRun(google(valid), message, store);
  assert.equal(out.json.blocked, false, `message ${i} allowed: ${out.json.output}`);
  assert.equal(out.json.chatInput, "hi");
  assert.equal(out.json.metadata.idToken, undefined, "token is not passed to the AI");
}
const [eleventh] = await AsyncRun(google(valid), message, store);
assert.equal(eleventh.json.blocked, true);
assert.match(eleventh.json.output, /10 messages/);
assert.equal(store.counts["visitor@gmail.com"], 10);

// A new day resets the count.
store.day = "2000-01-01";
assert.equal((await AsyncRun(google(valid), message, store))[0].json.blocked, false);

assert.equal((await AsyncRun(google(valid), { ...message, metadata: { page: "/" } }, {}))[0].json.blocked, true, "no token");
assert.equal((await AsyncRun(google(new Error("400")), message, {}))[0].json.blocked, true, "bad token");
assert.equal((await AsyncRun(google({ ...valid, aud: "other" }), message, {}))[0].json.blocked, true, "token for another site");
assert.equal((await AsyncRun(google({ ...valid, email_verified: "false" }), message, {}))[0].json.blocked, true, "unverified email");
console.log("chat limit checks pass");
