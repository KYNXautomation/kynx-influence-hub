// Creates (or updates) the n8n workflow behind the admin Automations page: POST .../webhook/kynx-admin
// First, in n8n > Credentials, add one "n8n API" credential (Base URL https://kynx.app.n8n.cloud/api/v1)
// and one "xAi" credential (Grok). Their keys stay in n8n; this script only links them by ID.
// Run in PowerShell: $env:GOOGLE_CLIENT_ID="..."; $env:N8N_API_KEY="..."; node n8n/apply-admin.mjs
// Run it again after changing adminHashes in lib/staff.js or the model below.
import fs from "node:fs";
import { adminHashes } from "../lib/staff.js";

const model = "grok-4.7";
const clientId = process.env.GOOGLE_CLIENT_ID;
const key = process.env.N8N_API_KEY;
if (!/^\d+-[\w]+\.apps\.googleusercontent\.com$/.test(clientId || "")) throw new Error("Set GOOGLE_CLIENT_ID to the Web client ID (…apps.googleusercontent.com).");
if (!key) throw new Error("Set N8N_API_KEY.");
if (!adminHashes.length) throw new Error("Add admins to adminHashes in lib/staff.js first.");

const base = "https://kynx.app.n8n.cloud/api/v1";
const name = "KYNX website admin";
const origins = "https://kynxautomation.github.io,https://kynxinfluencehub.com,https://www.kynxinfluencehub.com,http://localhost:3000";
const headers = { "X-N8N-API-KEY": key, "Content-Type": "application/json" };

async function api(path, method = "GET", body) {
  const response = await fetch(`${base}${path}`, { method, headers, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error(`n8n ${method} ${path} failed: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
  return response.json();
}

async function all(path) {
  const items = [];
  let cursor = "";
  do {
    const page = await api(`${path}?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    items.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

const credentials = await all("/credentials");
function credential(type, label) {
  const found = credentials.filter((item) => item.type === type);
  if (found.length !== 1) throw new Error(`n8n needs exactly one "${label}" credential, but has ${found.length}.`);
  return { [type]: { id: found[0].id, name: found[0].name } };
}

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), "utf8");
const gateCode = read("./admin-gate.js")
  .replace(`"__GOOGLE_CLIENT_ID__"`, JSON.stringify(clientId))
  .replace("__ADMIN_HASHES__", JSON.stringify(adminHashes))
  .replace(`"__MODEL__"`, JSON.stringify(model));

const node = (number, nodeName, type, typeVersion, position, parameters, extra = {}) => ({
  id: `7a3e5f10-2222-4b8d-9c20-00000000d00${number}`, name: nodeName, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters, ...extra,
});
const request = (number, nodeName, y, type, label, parameters) => node(number, nodeName, "httpRequest", 4.2, [660, y], {
  authentication: "predefinedCredentialType",
  nodeCredentialType: type,
  ...parameters,
  options: { timeout: 60000, response: { response: { fullResponse: true, neverError: true, responseFormat: "json" } } },
}, { credentials: credential(type, label), onError: "continueRegularOutput" });
const to = (...names) => ({ main: names.map((next) => [{ node: next, type: "main", index: 0 }]) });

const workflow = {
  name,
  nodes: [
    node(1, "POST kynx-admin", "webhook", 2, [0, 0], { path: "kynx-admin", httpMethod: "POST", responseMode: "responseNode", options: { allowedOrigins: origins } }, { webhookId: "7a3e5f10-2222-4b8d-9c20-00000000d001" }),
    node(2, "Check admin", "code", 2, [220, 0], { jsCode: gateCode }),
    node(3, "Where to", "switch", 3.2, [440, 0], { mode: "expression", numberOutputs: 3, output: `={{ ["n8n", "grok", "refused"].indexOf($json.route) }}` }),
    request(4, "Ask n8n", -160, "n8nApi", "n8n API", { method: "={{ $json.method }}", url: "={{ $json.url }}" }),
    request(5, "Ask Grok", 0, "xAiApi", "xAi", { method: "POST", url: "https://api.x.ai/v1/responses", sendBody: true, contentType: "json", specifyBody: "json", jsonBody: "={{ JSON.stringify($json.body) }}" }),
    node(6, "Trim reply", "code", 2, [880, -80], { jsCode: read("./admin-reply.js") }),
    node(7, "Send reply", "respondToWebhook", 1.1, [1100, 0], { respondWith: "json", responseBody: "={{ JSON.stringify($json) }}", options: { responseCode: "={{ $json.status }}" } }),
  ],
  connections: {
    "POST kynx-admin": to("Check admin"),
    "Check admin": to("Where to"),
    "Where to": to("Ask n8n", "Ask Grok", "Send reply"),
    "Ask n8n": to("Trim reply"),
    "Ask Grok": to("Trim reply"),
    "Trim reply": to("Send reply"),
  },
  // Runs hold sign-in tokens and full n8n replies (with creators' details), so n8n must not keep them.
  settings: { executionOrder: "v1", saveDataSuccessExecution: "none", saveDataErrorExecution: "none", saveManualExecutions: false, saveExecutionProgress: false },
};

const existing = (await all("/workflows")).find((item) => item.name === name && !item.isArchived);
const saved = await api(existing ? `/workflows/${existing.id}` : "/workflows", existing ? "PUT" : "POST", workflow);
await api(`/workflows/${saved.id}/publish`, "POST", {});
console.log(`${existing ? "Updated" : "Created"} and turned on "${name}" (${saved.id}).`);
