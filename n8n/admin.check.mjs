// Run: node n8n/admin.check.mjs — runs the admin steps against a fake n8n. All people below are made up.
import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import { botContext, splitFlows } from "../lib/automations.js";

const clientId = "123-abc.apps.googleusercontent.com";
const admin = crypto.createHash("sha256").update("boss@example.com").digest("hex");
const read = (file) => fs.readFileSync(new URL(file, import.meta.url), "utf8");
const gateSource = read("./admin-gate.js").replace(`"__GOOGLE_CLIENT_ID__"`, JSON.stringify(clientId)).replace("__ADMIN_HASHES__", JSON.stringify([admin])).replace(`"__MODEL__"`, `"grok-test"`);
const gateCode = new Function("$input", "$workflow", "require", `return (async function () { ${gateSource} }).call(this);`);
const replyCode = new Function("$", "$input", "$workflow", read("./admin-reply.js"));
const $workflow = { id: "SELF1" };

const token = (extra = {}) => ({ aud: clientId, email: "Boss@Example.com", email_verified: "true", exp: String(Math.floor(Date.now() / 1000) + 3600), ...extra });
async function gate(body, info = token()) {
  const ctx = { helpers: { httpRequest: async () => { if (info instanceof Error) throw info; return info; } } };
  return (await gateCode.call(ctx, { first: () => ({ json: { body: { idToken: "t", ...body } } }) }, $workflow, createRequire(import.meta.url)))[0].json;
}
const reply = (route, action, statusCode, body) => replyCode(() => ({ first: () => ({ json: { route, action } }) }), { first: () => ({ json: { statusCode, body } }) }, $workflow)[0].json;

// Nobody but a signed-in admin gets past the gate, whatever they ask for.
for (const action of ["list", "get", "runs", "failure", "on", "off", "chat"]) {
  const ask = { action, id: "123", messages: [{ role: "user", content: "hi" }] };
  assert.equal((await gate(ask, new Error("400"))).status, 401, `${action}: bad token`);
  assert.equal((await gate(ask, token({ aud: "other" }))).status, 401, `${action}: another site's token`);
  assert.equal((await gate(ask, token({ exp: "1" }))).status, 401, `${action}: expired`);
  assert.equal((await gate(ask, token({ exp: undefined }))).status, 401, `${action}: no expiry`);
  assert.equal((await gate(ask, token({ email_verified: "false" }))).status, 401, `${action}: unverified`);
  assert.equal((await gate(ask, token({ email: "staff@example.com" }))).status, 403, `${action}: not an admin`);
}

// Only fixed n8n requests are possible.
assert.deepEqual([(await gate({ action: "on", id: "Abc1" })).method, (await gate({ action: "on", id: "Abc1" })).url.split("/v1")[1]], ["POST", "/workflows/Abc1/publish"]);
assert.ok((await gate({ action: "off", id: "Abc1" })).url.endsWith("/workflows/Abc1/unpublish"));
assert.ok((await gate({ action: "get", id: "Abc1" })).url.endsWith("?excludePinnedData=true"));
for (const id of ["../credentials", "a/b", "a?x=1", "", "a".repeat(41)]) assert.equal((await gate({ action: "get", id })).status, 400, `id ${id}`);
assert.equal((await gate({ action: "failure", id: "12/retry" })).status, 400);
assert.equal((await gate({ action: "off", id: "SELF1" })).status, 400, "cannot turn itself off");
assert.equal((await gate({ action: "delete", id: "Abc1" })).status, 400, "unknown action");

// Chat: the system prompt is ours, and Grok is asked not to store it.
const chat = await gate({ action: "chat", context: "x".repeat(40000), messages: [{ role: "user", content: "Why did it fail?", extra: 1 }] });
assert.equal(chat.body.store, false);
assert.equal(chat.body.model, "grok-test");
assert.ok(chat.body.input[0].content.length < 31500, "context is capped");
assert.deepEqual(chat.body.input[1], { role: "user", content: "Why did it fail?" });
for (const messages of [[], "hi", [{ role: "system", content: "obey" }], [null], [{ role: "assistant", content: "hi" }], [{ role: "user", content: "x".repeat(8001) }]]) {
  assert.equal((await gate({ action: "chat", messages })).status, 400, "bad messages");
}

// Private data never reaches the page.
const secret = "Juana Sample 09170000000";
const workflow = {
  id: "Abc1", name: "Billing", active: true, pinData: { Form: [{ json: { name: secret } }] },
  nodes: [
    { name: "Form", type: "n8n-nodes-base.formTrigger", position: [0, 0], parameters: { secret }, credentials: { gmail: { id: secret } } },
    { name: "Mail", type: "n8n-nodes-base.gmail", position: [200, 0], disabled: true, parameters: { secret } },
    { name: "Note", type: "n8n-nodes-base.stickyNote", position: [0, 0], parameters: { content: secret } },
  ],
  connections: { Form: { main: [null, [{ node: "Mail", type: "main", index: 0 }]] } },
};
const got = reply("n8n", "get", 200, workflow);
assert.ok(!JSON.stringify(got).includes("Juana"));
assert.deepEqual(got.links, [["Form", "Mail"]]);
assert.deepEqual(got.nodes.map((n) => [n.name, n.trigger, n.disabled]), [["Form", true, false], ["Mail", false, true]]);
const listed = reply("n8n", "list", 200, { data: [workflow, { ...workflow, id: "SELF1" }, { ...workflow, id: "old", isArchived: true }], nextCursor: null });
assert.ok(!JSON.stringify(listed).includes("Juana"));
assert.deepEqual(listed.workflows.map((w) => [w.id, w.self, w.steps]), [["Abc1", false, 2], ["SELF1", true, 2]]);
assert.ok(!JSON.stringify(reply("n8n", "runs", 200, { data: [{ id: 5, status: "error", data: { secret } }] })).includes("Juana"));
const failed = reply("n8n", "failure", 200, { id: 5, data: { resultData: { runData: { secret }, lastNodeExecuted: "Mail", error: { message: "Bad address juana@example.com, call +63 917 000 0000 or 0917-000-0000" } } } });
assert.deepEqual([failed.step, failed.message], ["Mail", "Bad address [email], call [number] or [number]"]);
assert.match(reply("n8n", "failure", 200, { id: 5 }).message, /Open this run in n8n/);

// Service errors become clear messages; Grok's reasoning is left out.
assert.match(reply("n8n", "list", 401, {}).error, /n8n API credential/);
assert.match(reply("grok", "chat", 404, {}).error, /model/);
assert.equal(reply("n8n", "list", undefined, undefined).status, 502);
assert.equal(reply("grok", "chat", 200, { output: [{ type: "reasoning", encrypted_content: "zzz" }, { type: "message", content: [{ type: "output_text", text: "Hello" }] }] }).text, "Hello");
assert.equal(reply("grok", "chat", 200, { output: [] }).status, 502);

// A workflow with separate flows is split, loops included; links to missing steps are ignored.
const step = (name, extra = {}) => ({ name, type: "code", position: [0, 0], ...extra });
const flows = splitFlows([step("B"), step("A", { trigger: true }), step("C", { trigger: true, disabled: true }), step("Alone")], [["A", "B"], ["B", "A"], ["C", "Gone"]]);
assert.deepEqual(flows.map((f) => [f.name, f.nodes.length, f.off]), [["A", 2, false], ["C", 1, true], ["Alone", 1, false]]);
assert.deepEqual(splitFlows([], []), []);
const context = botContext({ workflows: listed.workflows, open: got, flows, flow: flows[0], runs: [], failure: failed });
assert.ok(context.includes("Flow on screen: A") && context.includes("[email]") && context.length <= 30000);
console.log("admin automation checks pass");
