// Adds the Google sign-in check and the 10-messages-a-day limit in front of the chatbot's AI Agent.
// Run: GOOGLE_CLIENT_ID=... node n8n/apply-chat-limit.mjs                 (updates n8n/kynx-chatbot.json)
//      GOOGLE_CLIENT_ID=... N8N_API_KEY=... node n8n/apply-chat-limit.mjs  (also updates the live workflow)
// Safe to run again: it replaces its own steps.
import fs from "node:fs";

const clientId = process.env.GOOGLE_CLIENT_ID;
if (!/^\d+-[\w]+\.apps\.googleusercontent\.com$/.test(clientId || "")) throw new Error("Set GOOGLE_CLIENT_ID to the Web client ID (…apps.googleusercontent.com).");

const workflowFile = new URL("./kynx-chatbot.json", import.meta.url);
const code = fs.readFileSync(new URL("./chat-limit.js", import.meta.url), "utf8").replace("__GOOGLE_CLIENT_ID__", clientId);
const n8n = { base: "https://kynx.app.n8n.cloud/api/v1", workflowId: "n03bSeEx9wjmqLNj" };
const names = { check: "Check sign-in and limit", gate: "Allowed?", stop: "Limit reached" };

function withLimit(workflow) {
  const trigger = workflow.nodes.find((node) => node.type.endsWith(".chatTrigger"));
  const agent = workflow.nodes.find((node) => node.type.endsWith(".agent"));
  const [x, y] = trigger.position;
  const nodes = workflow.nodes.filter((node) => !Object.values(names).includes(node.name));
  nodes.push(
    { id: "b7c1e0a2-0001-4d2a-9c11-0000000000a1", name: names.check, type: "n8n-nodes-base.code", typeVersion: 2, position: [x + 220, y], parameters: { jsCode: code } },
    {
      id: "b7c1e0a2-0002-4d2a-9c11-0000000000a2",
      name: names.gate,
      type: "n8n-nodes-base.if",
      typeVersion: 2.2,
      position: [x + 440, y],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 },
          conditions: [{ id: "c1", leftValue: "={{ $json.blocked }}", rightValue: false, operator: { type: "boolean", operation: "false", singleValue: true } }],
          combinator: "and",
        },
        options: {},
      },
    },
    { id: "b7c1e0a2-0003-4d2a-9c11-0000000000a3", name: names.stop, type: "n8n-nodes-base.noOp", typeVersion: 1, position: [x + 660, y + 200], parameters: {} },
  );
  agent.position = [x + 660, y];
  const connections = Object.fromEntries(Object.entries(workflow.connections).filter(([from]) => !Object.values(names).includes(from)));
  connections[trigger.name] = { main: [[{ node: names.check, type: "main", index: 0 }]] };
  connections[names.check] = { main: [[{ node: names.gate, type: "main", index: 0 }]] };
  connections[names.gate] = { main: [[{ node: agent.name, type: "main", index: 0 }], [{ node: names.stop, type: "main", index: 0 }]] };
  return { ...workflow, nodes, connections };
}

const local = withLimit(JSON.parse(fs.readFileSync(workflowFile, "utf8")));
fs.writeFileSync(workflowFile, JSON.stringify(local, null, 2) + "\n");
console.log("n8n/kynx-chatbot.json updated");

const key = process.env.N8N_API_KEY;
if (key) {
  const url = `${n8n.base}/workflows/${n8n.workflowId}`;
  const headers = { "X-N8N-API-KEY": key, "Content-Type": "application/json" };
  const live = await (await fetch(url, { headers })).json();
  if (!live.nodes) throw new Error(`n8n read failed: ${JSON.stringify(live).slice(0, 200)}`);
  const next = withLimit(live);
  const response = await fetch(url, { method: "PUT", headers, body: JSON.stringify({ name: next.name, nodes: next.nodes, connections: next.connections, settings: { executionOrder: "v1" } }) });
  if (!response.ok) throw new Error(`n8n update failed: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
  console.log("live n8n workflow updated");
}
