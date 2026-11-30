// The "KYNX website admin" n8n workflow (n8n/apply-admin.mjs) checks the admin's sign-in on every call.
const url = "https://kynx.app.n8n.cloud/webhook/kynx-admin";
export const editorUrl = (id, runId) => `https://kynx.app.n8n.cloud/workflow/${id}${runId ? `/executions/${runId}` : ""}`;

export async function adminCall(idToken, action, extra = {}) {
  let response;
  try {
    response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...extra, idToken, action }) });
  } catch {
    throw new Error("The automation service is not reachable. Run n8n/apply-admin.mjs if it is not set up yet.");
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 404 && !data.error) throw new Error("The automation service is not set up yet. Run n8n/apply-admin.mjs.");
  if (!response.ok || data.error) throw new Error(data.error || `The automation service answered ${response.status}.`);
  return data;
}

// One n8n workflow can hold many separate flows. Returns each connected group, named after its trigger.
export function splitFlows(nodes, links) {
  const byName = new Map(nodes.map((node) => [node.name, node]));
  const near = new Map(nodes.map((node) => [node.name, []]));
  const known = links.filter(([from, to]) => byName.has(from) && byName.has(to));
  for (const [from, to] of known) {
    near.get(from).push(to);
    near.get(to).push(from);
  }
  const seen = new Set();
  const flows = [];
  for (const start of nodes) {
    if (seen.has(start.name)) continue;
    seen.add(start.name);
    const names = [start.name];
    for (let i = 0; i < names.length; i += 1) {
      for (const next of near.get(names[i])) {
        if (seen.has(next)) continue;
        seen.add(next);
        names.push(next);
      }
    }
    const inside = new Set(names);
    const members = names.map((name) => byName.get(name));
    const triggers = members.filter((node) => node.trigger);
    flows.push({
      name: (triggers[0] || members[0]).name,
      off: triggers.length > 0 && triggers.every((node) => node.disabled),
      nodes: members,
      links: known.filter(([from]) => inside.has(from)),
    });
  }
  return flows;
}

// What the bot may read: names, links and statuses only.
export function botContext({ workflows, open, flows, flow, runs, failure }) {
  const lines = ["Automations:", ...workflows.map((item) => `- ${item.name}: ${item.active ? "on" : "off"}, ${item.steps} steps`)];
  if (open) {
    lines.push("", `Open automation: ${open.name}`);
    if (failure) lines.push(`Failed run ${failure.id}: step "${failure.step || "unknown"}", error: ${JSON.stringify(failure.message)}`);
    lines.push("Recent runs:", ...runs.map((run) => `- ${run.id}: ${run.status}, started ${run.startedAt || "not yet"}`));
    lines.push("Flows:", ...flows.map((item) => `- ${item.name}: ${item.nodes.length} steps${item.off ? ", trigger off" : ""}`));
    if (flow) {
      lines.push(`Flow on screen: ${flow.name}`, "Steps:", ...flow.nodes.map((node) => `- ${node.name} (${node.type}${node.disabled ? ", off" : ""})`));
      lines.push("Links:", ...flow.links.map(([from, to]) => `- ${from} -> ${to}`));
    }
  }
  return lines.join("\n").slice(0, 30000);
}
