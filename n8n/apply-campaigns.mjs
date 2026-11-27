// Creates (or updates) the n8n workflow that stores the public campaigns.
//   GET  .../webhook/kynx-campaigns       -> { campaigns: [...] } for the website (published only)
//   POST .../webhook/kynx-campaigns-save  -> staff save the full list (Google sign-in + staff list checked)
// Run in PowerShell: $env:GOOGLE_CLIENT_ID="..."; $env:N8N_API_KEY="..."; node n8n/apply-campaigns.mjs
// Run it again after changing lib/staff.js or lib/campaignRules.js. Saved campaigns are kept.
import fs from "node:fs";
import { staffHashes } from "../lib/staff.js";
import { cleanCampaigns } from "../lib/campaignRules.js";

const clientId = process.env.GOOGLE_CLIENT_ID;
const key = process.env.N8N_API_KEY;
if (!/^\d+-[\w]+\.apps\.googleusercontent\.com$/.test(clientId || "")) throw new Error("Set GOOGLE_CLIENT_ID to the Web client ID (…apps.googleusercontent.com).");
if (!key) throw new Error("Set N8N_API_KEY.");
if (!staffHashes.length) throw new Error("Add staff to lib/staff.js first.");

const base = "https://kynx.app.n8n.cloud/api/v1";
const name = "KYNX website campaigns";
const origins = "https://kynxautomation.github.io,http://localhost:3000";
const headers = { "X-N8N-API-KEY": key, "Content-Type": "application/json" };

const saveCode = fs.readFileSync(new URL("./campaigns-save.js", import.meta.url), "utf8")
  .replace(`"__GOOGLE_CLIENT_ID__"`, JSON.stringify(clientId))
  .replace("__STAFF_HASHES__", JSON.stringify(staffHashes))
  .replace("__CLEAN_CAMPAIGNS__", cleanCampaigns.toString());
const listCode = `const store = $getWorkflowStaticData("global");
return [{ json: { campaigns: (store.campaigns || []).filter((item) => item.published), updatedAt: store.updatedAt || "" } }];`;

const webhook = (id, path, method, position) => ({
  id, name: `${method} ${path}`, type: "n8n-nodes-base.webhook", typeVersion: 2, position, webhookId: id,
  parameters: { path, httpMethod: method, responseMode: "responseNode", options: { allowedOrigins: origins } },
});
const respond = (id, nodeName, position, status) => ({
  id, name: nodeName, type: "n8n-nodes-base.respondToWebhook", typeVersion: 1.1, position,
  parameters: { respondWith: "json", responseBody: "={{ JSON.stringify($json) }}", options: { responseCode: status } },
});
const workflow = {
  name,
  nodes: [
    webhook("5d1c2b7e-1111-4c6e-8a10-00000000c001", "kynx-campaigns", "GET", [0, 0]),
    { id: "5d1c2b7e-1111-4c6e-8a10-00000000c002", name: "List campaigns", type: "n8n-nodes-base.code", typeVersion: 2, position: [220, 0], parameters: { jsCode: listCode } },
    respond("5d1c2b7e-1111-4c6e-8a10-00000000c003", "Send campaigns", [440, 0], 200),
    webhook("5d1c2b7e-1111-4c6e-8a10-00000000c004", "kynx-campaigns-save", "POST", [0, 220]),
    { id: "5d1c2b7e-1111-4c6e-8a10-00000000c005", name: "Save campaigns", type: "n8n-nodes-base.code", typeVersion: 2, position: [220, 220], parameters: { jsCode: saveCode } },
    respond("5d1c2b7e-1111-4c6e-8a10-00000000c006", "Send result", [440, 220], "={{ $json.status }}"),
  ],
  connections: {
    "GET kynx-campaigns": { main: [[{ node: "List campaigns", type: "main", index: 0 }]] },
    "List campaigns": { main: [[{ node: "Send campaigns", type: "main", index: 0 }]] },
    "POST kynx-campaigns-save": { main: [[{ node: "Save campaigns", type: "main", index: 0 }]] },
    "Save campaigns": { main: [[{ node: "Send result", type: "main", index: 0 }]] },
  },
  settings: { executionOrder: "v1" },
};

const list = await (await fetch(`${base}/workflows?limit=100`, { headers })).json();
const existing = (list.data || []).find((item) => item.name === name);
const response = await fetch(existing ? `${base}/workflows/${existing.id}` : `${base}/workflows`, { method: existing ? "PUT" : "POST", headers, body: JSON.stringify(workflow) });
const saved = await response.json();
if (!response.ok) throw new Error(`n8n ${existing ? "update" : "create"} failed: HTTP ${response.status} ${JSON.stringify(saved).slice(0, 300)}`);
const activated = await fetch(`${base}/workflows/${saved.id}/activate`, { method: "POST", headers });
if (!activated.ok) throw new Error(`n8n activate failed: HTTP ${activated.status} ${(await activated.text()).slice(0, 300)}`);
console.log(`${existing ? "Updated" : "Created"} and activated "${name}" (${saved.id}).`);
