"use client";

import { useEffect, useRef, useState } from "react";
import { Workspace } from "../../../components/Workspace";
import { useGoogleUser } from "../../../lib/googleAuth";
import { adminCall, botContext, editorUrl, splitFlows } from "../../../lib/automations";

const box = { width: 180, height: 64 };
const starters = ["What does this automation do?", "Why did the last run fail?", "Which flows are turned off?"];
const when = (value) => (value ? new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" }) : "—");

function FlowMap({ flow, failedStep }) {
  const map = useRef(null);
  useEffect(() => {
    // Scroll only the map, not the page, to the step that failed.
    const failed = map.current?.querySelector(".failed");
    if (failed) map.current.scrollTo({ left: failed.offsetLeft - (map.current.clientWidth - box.width) / 2, top: failed.offsetTop - (map.current.clientHeight - box.height) / 2 });
  }, [failedStep]);
  const left = Math.min(...flow.nodes.map((node) => node.position[0])) - 24;
  const top = Math.min(...flow.nodes.map((node) => node.position[1])) - 24;
  const at = new Map(flow.nodes.map((node) => [node.name, { x: node.position[0] - left, y: node.position[1] - top }]));
  const width = Math.max(...[...at.values()].map((p) => p.x)) + box.width + 24;
  const height = Math.max(...[...at.values()].map((p) => p.y)) + box.height + 24;
  return (
    <div className="flow-map" ref={map} tabIndex={0} role="region" aria-label={`Steps in ${flow.name}`}>
      <div style={{ width, height, position: "relative" }}>
        <svg width={width} height={height} aria-hidden="true">
          {flow.links.map(([from, to], index) => {
            const a = at.get(from);
            const b = at.get(to);
            const [x1, y1, x2, y2] = [a.x + box.width, a.y + box.height / 2, b.x, b.y + box.height / 2];
            const bend = Math.max(24, Math.abs(x2 - x1) / 2);
            return <path key={index} d={`M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`} />;
          })}
        </svg>
        <ul>
          {flow.nodes.map((node) => (
            <li
              key={node.name}
              className={["flow-step", node.trigger && "trigger", node.disabled && "off", node.name === failedStep && "failed"].filter(Boolean).join(" ")}
              style={{ left: at.get(node.name).x, top: at.get(node.name).y, ...box }}
              title={node.name}
            >
              <strong>{node.name.split("|").pop().trim()}</strong>
              <small>{node.name === failedStep ? "Failed here" : node.type}{node.disabled ? " · off" : ""}</small>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function GrokPanel({ credential, context }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const log = useRef(null);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy]);

  async function send(event, preset) {
    event.preventDefault();
    const content = (preset ?? draft).trim();
    if (!content || busy) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      // Long answers are shortened in the history so the next question is still accepted.
      const history = next.slice(-12).map((message) => ({ ...message, content: message.content.slice(0, 8000) }));
      const { text } = await adminCall(credential, "chat", { messages: history, context });
      setMessages([...next, { role: "assistant", content: text }]);
    } catch (reason) {
      setMessages(messages);
      setDraft(content);
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel grok-panel" aria-label="Grok assistant">
      <header>
        <h2>Ask Grok</h2>
        <p className="meta">Explains and troubleshoots. It cannot change anything. Don’t paste creators’ personal or bank details.</p>
      </header>
      <div className="chatbot-log" ref={log} aria-live="polite">
        {messages.length === 0 ? (
          <div className="chatbot-starters">
            {starters.map((question) => <button key={question} type="button" onClick={(event) => send(event, question)}>{question}</button>)}
          </div>
        ) : null}
        {messages.map((message, index) => <p key={index} className={`chatbot-msg ${message.role === "user" ? "me" : "bot"}`}>{message.content}</p>)}
        {busy ? <p className="chatbot-msg bot typing">Thinking…</p> : null}
      </div>
      {error ? <p className="sheet-error" role="alert">{error}</p> : null}
      <form onSubmit={send}>
        <textarea
          rows={2}
          value={draft}
          maxLength={2000}
          aria-label="Question for Grok"
          placeholder="Ask about your automations"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) send(event);
          }}
        />
        <button type="submit" className="apply" disabled={busy || !draft.trim()}>Send</button>
      </form>
    </section>
  );
}

// Inside the workspace, so it only loads once the staff sign-in is done. n8n checks the admin list itself.
function Automations() {
  const { user } = useGoogleUser();
  const credential = user?.credential;
  const [data, setData] = useState(null);
  const [view, setView] = useState(null);
  const [flowIndex, setFlowIndex] = useState(0);
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const asked = useRef(false);

  // One request at a time, so a slow answer never replaces a newer one.
  async function work(job) {
    setBusy(true);
    setNotice("");
    try {
      await job();
    } catch (reason) {
      setNotice(reason.message);
    } finally {
      setBusy(false);
    }
  }

  const loadList = async () => setData(await adminCall(credential, "list"));

  useEffect(() => {
    if (!credential || asked.current) return;
    asked.current = true;
    work(loadList);
  }, [credential]);

  const open = (item) => work(async () => {
    const [workflow, { runs }] = await Promise.all([adminCall(credential, "get", { id: item.id }), adminCall(credential, "runs", { id: item.id })]);
    setView({ workflow, runs, flows: splitFlows(workflow.nodes, workflow.links) });
    setFlowIndex(0);
    setFailure(null);
  });

  function toggle(item) {
    const question = item.active
      ? `Turn off "${item.name}"? Its forms, schedules and email checks all stop until it is turned on again.`
      : `Turn on "${item.name}"? n8n will publish its latest saved version, including any unpublished edits. It can start sending emails and updating sheets right away.`;
    if (!window.confirm(question)) return;
    work(async () => {
      await adminCall(credential, item.active ? "off" : "on", { id: item.id });
      setNotice(`${item.name} is now ${item.active ? "off" : "on"}.`);
      await loadList();
    });
  }

  const showFailure = (run) => work(async () => {
    const details = await adminCall(credential, "failure", { id: run.id });
    setFailure(details);
    const index = view.flows.findIndex((item) => item.nodes.some((node) => node.name === details.step));
    if (index >= 0) setFlowIndex(index);
  });

  const workflows = data?.workflows || [];
  const flow = view?.flows[flowIndex];

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Admin</p>
        <h1>Automations.</h1>
        <p className="lede">See your n8n automations, turn them on or off, find failed runs, and ask Grok about them. To edit steps, open the automation in n8n.</p>
      </header>
      {notice ? <p className="notice" role="status">{notice}</p> : null}
      {!data ? (busy ? <p className="meta" role="status">Loading automations…</p> : <button className="ghost" type="button" onClick={() => work(loadList)}>Try again</button>) : (
        <div className="automation-grid">
          <div className="automation-main" aria-busy={busy}>
            <section className="panel">
              <div className="collab-admin-row">
                <h2>All automations</h2>
                <button className="ghost" type="button" disabled={busy} onClick={() => work(loadList)}>Refresh</button>
              </div>
              {workflows.length === 0 ? <p className="empty">No automations in n8n yet.</p> : null}
              {data.more ? <p className="meta">Showing the first 250. Open n8n to see the rest.</p> : null}
              <ul className="automation-list">
                {workflows.map((item) => (
                  <li key={item.id} className="collab-admin-row">
                    <span>
                      <strong>{item.name}</strong>
                      <span className="meta">{item.steps} steps · edited {when(item.updatedAt)}{item.self ? " · runs this page" : ""}</span>
                    </span>
                    <span className="button-row">
                      <span className={`status ${item.active ? "ready" : "hold"}`}>{item.active ? "On" : "Off"}</span>
                      <button className="ghost" type="button" disabled={busy} aria-pressed={view?.workflow.id === item.id} onClick={() => open(item)} aria-label={`Open ${item.name}`}>Open</button>
                      {item.self ? null : <button className="ghost" type="button" disabled={busy} onClick={() => toggle(item)} aria-label={`Turn ${item.active ? "off" : "on"} ${item.name}`}>{item.active ? "Turn off" : "Turn on"}</button>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {view ? (
              <section className="panel">
                <div className="collab-admin-row">
                  <h2>{view.workflow.name}</h2>
                  <a className="ghost" href={editorUrl(view.workflow.id)} target="_blank" rel="noreferrer">Open in n8n ↗</a>
                </div>
                {flow ? (
                  <>
                    <label className="flow-pick">
                      Flow
                      <select value={flowIndex} onChange={(event) => setFlowIndex(Number(event.target.value))}>
                        {view.flows.map((item, index) => <option key={item.name} value={index}>{item.name.trim()} ({item.nodes.length} steps{item.off ? ", trigger off" : ""})</option>)}
                      </select>
                    </label>
                    <FlowMap key={`${view.workflow.id}-${flowIndex}`} flow={flow} failedStep={failure?.step} />
                  </>
                ) : <p className="empty">This automation has no steps yet.</p>}

                <h3>Recent runs</h3>
                {failure ? (
                  <p className="notice" role="status">
                    <strong>Run {failure.id}{failure.step ? ` failed at “${failure.step}”` : " failed"}.</strong> {failure.message}
                  </p>
                ) : null}
                {view.runs.length === 0 ? <p className="empty">No saved runs.</p> : (
                  <ul className="automation-list">
                    {view.runs.map((run) => (
                      <li key={run.id} className="collab-admin-row">
                        <span><strong>{when(run.startedAt)}</strong><span className="meta">Run {run.id} · {run.mode}</span></span>
                        <span className="button-row">
                          <span className={`status ${run.status === "success" ? "" : "hold"}`}>{run.status}</span>
                          {["error", "crashed"].includes(run.status) ? <button className="ghost" type="button" disabled={busy} onClick={() => showFailure(run)} aria-label={`Why run ${run.id} failed`}>Why?</button> : null}
                          <a className="ghost" href={editorUrl(view.workflow.id, run.id)} target="_blank" rel="noreferrer" aria-label={`Open run ${run.id} in n8n`}>n8n ↗</a>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : null}
          </div>
          <GrokPanel credential={credential} context={botContext({ workflows, open: view?.workflow, flows: view?.flows, flow, runs: view?.runs, failure })} />
        </div>
      )}
    </>
  );
}

export default function AutomationsPage() {
  return (
    <Workspace active="/workspace/automations">
      <Automations />
    </Workspace>
  );
}
