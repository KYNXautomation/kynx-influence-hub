// n8n Code node "Trim reply" (Run Once for All Items), the last step before the website gets its answer.
// Sends only what the page shows: never step settings, credentials, pinned data or run data (they hold creators' details).
const { route, action } = $("Check admin").first().json;
const { statusCode, body } = $input.first().json;
const reply = (status, json) => [{ json: { status, ...json } }];
const service = route === "grok" ? "Grok" : "n8n";

if (!statusCode) return reply(502, { error: `${service} could not be reached. Try again.` });
if (statusCode === 401 || statusCode === 403) return reply(502, { error: `${service} refused its API key. Check the ${service === "n8n" ? "n8n API" : "xAi"} credential in n8n.` });
if (statusCode === 404) return reply(502, { error: service === "n8n" ? "n8n could not find that. Refresh the list." : "Grok could not find its model. Update the model in n8n/apply-admin.mjs." });
if (statusCode >= 300) return reply(502, { error: `${service} answered with error ${statusCode}.` });

if (action === "chat") {
  const text = (body.output || []).filter((part) => part.type === "message").flatMap((part) => part.content || [])
    .filter((part) => part.type === "output_text").map((part) => part.text).join("\n").trim();
  return text ? reply(200, { text }) : reply(502, { error: "Grok sent an empty answer. Try again." });
}

const isTrigger = (node) => /(trigger|\.webhook)$/i.test(node.type);
const steps = (workflow) => (workflow.nodes || []).filter((node) => !node.type.endsWith(".stickyNote"));

if (action === "list") {
  const workflows = body.data.filter((item) => !item.isArchived).map((item) => ({
    id: item.id, name: item.name, active: Boolean(item.active), updatedAt: item.updatedAt, steps: steps(item).length, self: item.id === $workflow.id,
  }));
  return reply(200, { workflows, more: Boolean(body.nextCursor) });
}

if (action === "get") {
  const links = [];
  for (const [from, outputs] of Object.entries(body.connections || {})) {
    for (const groups of Object.values(outputs)) for (const group of groups || []) for (const link of group || []) links.push([from, link.node]);
  }
  const nodes = steps(body).map((node) => ({ name: node.name, type: node.type.split(".").pop(), position: node.position, disabled: Boolean(node.disabled), trigger: isTrigger(node) }));
  return reply(200, { id: body.id, name: body.name, active: Boolean(body.active), nodes, links });
}

if (action === "runs") {
  return reply(200, { runs: body.data.map(({ id, status, mode, startedAt, stoppedAt }) => ({ id: String(id), status, mode, startedAt, stoppedAt })) });
}

if (action === "failure") {
  const result = body.data?.resultData || {};
  // Emails and long numbers (phones, bank accounts) are removed; other words can remain.
  const message = String(result.error?.message || "n8n did not keep the error details. Open this run in n8n.")
    .replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, "[email]").replace(/\+?\d(?:[\s().-]?\d){6,}/g, "[number]").slice(0, 600);
  return reply(200, { id: String(body.id), step: result.error?.node?.name || result.lastNodeExecuted || "", message });
}

return reply(200, { ok: true });
