"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CrmGate } from "../../../components/CrmGate";
import { supabase } from "../../../lib/supabase";
import { formatCount, normUsername } from "../../../lib/crm";
import { formatDate, formatRate } from "../../../lib/format";
import { href } from "../../../lib/paths";

// [column, label, input type]
const fields = [
  ["tiktok_username", "TikTok username", "text"],
  ["name", "Name", "text"],
  ["tiktok_url", "TikTok link", "text"],
  ["tiktok_followers", "TikTok followers", "number"],
  ["ig_url", "Instagram link", "text"],
  ["ig_followers", "Instagram followers", "number"],
  ["fb_url", "Facebook link", "text"],
  ["fb_followers", "Facebook followers", "number"],
  ["tier", "Tier", "text"],
  ["niche", "Niche (comma separated)", "text"],
  ["content_style", "Content style", "text"],
  ["rate_tt_video", "Rate for 1 TikTok video (PHP)", "number"],
  ["contact", "Contact information", "textarea"],
  ["response_speed", "Response speed", "text"],
  ["pic", "PIC", "text"],
  ["remarks", "Remarks", "textarea"],
];

function readForm(form) {
  const data = new FormData(form);
  const row = {};
  for (const [key, , type] of fields) {
    const value = String(data.get(key) || "").trim();
    if (key === "tiktok_username") row[key] = normUsername(value);
    else if (key === "niche") row[key] = value.split(",").map((part) => part.trim()).filter(Boolean);
    else if (type === "number") row[key] = value === "" ? null : Number(value);
    else row[key] = value || null;
  }
  return row;
}

function daysLate(item) {
  if (!item.post_date || !item.post_due) return 0;
  return Math.round((new Date(item.post_date) - new Date(item.post_due)) / 86_400_000);
}

function Profile({ id }) {
  const isNew = id === "new";
  const [creator, setCreator] = useState(isNew ? {} : null);
  const [history, setHistory] = useState([]);
  const [lists, setLists] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [editing, setEditing] = useState(isNew);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (isNew) return;
    supabase.from("creators").select("*").eq("id", id).maybeSingle().then(({ data, error }) => setCreator(error ? { error: error.message } : data || { error: "No creator with this link." }));
    loadHistory();
  }, [id, isNew]);

  function loadHistory() {
    supabase
      .from("creator_campaigns")
      .select("*, campaigns(name, brand)")
      .eq("creator_id", id)
      .order("post_date", { ascending: false, nullsFirst: false })
      .then(({ data }) => setHistory(data || []));
  }

  useEffect(() => {
    supabase.from("lists").select("id, name").order("name").then(({ data }) => setLists(data || []));
    supabase.from("campaigns").select("id, name").order("name").then(({ data }) => setCampaigns(data || []));
  }, []);

  async function save(event) {
    event.preventDefault();
    const row = readForm(event.currentTarget);
    if (!row.tiktok_username) return setNotice("Add the TikTok username, then save again.");
    const query = isNew ? supabase.from("creators").insert(row) : supabase.from("creators").update(row).eq("id", id);
    const { data, error } = await query.select().single();
    if (error) return setNotice(error.code === "23505" ? "A creator with this TikTok username is already in the database." : `Not saved: ${error.message}`);
    setCreator(data);
    setEditing(false);
    setNotice("Saved for all staff.");
    // The id lives in the query string, so a new creator reloads on its own link.
    if (isNew) window.location.replace(href(`/crm/view?id=${data.id}`));
  }

  async function addToList(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    let listId = String(data.get("list") || "");
    const newName = String(data.get("newList") || "").trim();
    if (listId === "new") {
      if (!newName) return setNotice("Name the new list first.");
      const made = await supabase.from("lists").insert({ name: newName }).select().single();
      if (made.error) return setNotice(`List not made: ${made.error.message}`);
      listId = made.data.id;
      setLists((current) => [...current, made.data]);
    }
    const { error } = await supabase.from("list_items").upsert({ list_id: listId, creator_id: id });
    setNotice(error ? `Not added: ${error.message}` : "Added to the list.");
  }

  // Puts this creator on a campaign (or updates their entry on it).
  async function logCampaign(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const number = (key) => (String(data.get(key) || "").trim() === "" ? null : Number(data.get(key)));
    const date = (key) => String(data.get(key) || "") || null;
    const row = {
      creator_id: id,
      campaign_id: String(data.get("campaign") || ""),
      platform: String(data.get("platform") || "").trim() || null,
      pic: String(data.get("pic") || "").trim() || null,
      stage: String(data.get("stage") || "") || null,
      deliverables_required: number("deliverables_required"),
      deliverables_completed: number("deliverables_completed"),
      creator_cost: number("creator_cost"),
      post_due: date("post_due"),
      post_date: date("post_date"),
    };
    if (!row.campaign_id) return setNotice("Pick a campaign first.");
    const { error } = await supabase.from("creator_campaigns").upsert(row, { onConflict: "creator_id,campaign_id" });
    if (error) return setNotice(`Campaign not logged: ${error.message}`);
    form.reset();
    setNotice("Campaign logged.");
    loadHistory();
  }

  if (!creator) return <p className="empty">Loading creator…</p>;
  if (creator.error) return <p className="notice">{creator.error} <Link href="/crm">Back to the creator database</Link></p>;

  return (
    <>
      <p className="result-line"><Link href="/crm">← Creator database</Link></p>
      <header className="page-head">
        <p className="eyebrow">{isNew ? "New creator" : creator.tier || "Creator"}</p>
        <h1>{isNew ? "Add a creator" : creator.name || `@${creator.tiktok_username}`}</h1>
        {isNew ? null : (
          <p className="lede">
            @{creator.tiktok_username}
            {creator.niche?.length ? ` · ${creator.niche.join(", ")}` : ""}
            {creator.pic ? ` · PIC ${creator.pic}` : ""}
          </p>
        )}
      </header>
      {notice ? <p className="notice">{notice}</p> : null}

      {editing ? (
        <form className="filters" onSubmit={save}>
          {fields.map(([key, label, type]) => {
            const value = key === "niche" ? (creator.niche || []).join(", ") : creator[key] ?? "";
            return (
              <label key={key}>
                {label}
                {type === "textarea" ? <textarea name={key} defaultValue={value} rows={3} /> : <input name={key} type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} defaultValue={value} required={key === "tiktok_username"} />}
              </label>
            );
          })}
          <button className="apply" type="submit">Save</button>
          {isNew ? null : <button type="button" onClick={() => setEditing(false)}>Cancel</button>}
        </form>
      ) : (
        <>
          <section className="fact-grid" aria-label="Creator facts">
            <div className="fact"><b>{formatCount(creator.tiktok_followers)}</b><span>TikTok followers</span></div>
            <div className="fact"><b>{formatCount(creator.ig_followers)}</b><span>Instagram followers</span></div>
            <div className="fact"><b>{formatCount(creator.fb_followers)}</b><span>Facebook followers</span></div>
            <div className="fact"><b>{creator.rate_tt_video ? formatRate(creator.rate_tt_video) : "—"}</b><span>Rate, 1 TikTok video</span></div>
          </section>
          <section className="panel">
            <p>
              <a href={creator.tiktok_url || `https://www.tiktok.com/@${creator.tiktok_username}`} target="_blank" rel="noreferrer">TikTok</a>
              {creator.ig_url ? <> · <a href={creator.ig_url} target="_blank" rel="noreferrer">Instagram</a></> : null}
              {creator.fb_url ? <> · <a href={creator.fb_url} target="_blank" rel="noreferrer">Facebook</a></> : null}
            </p>
            <p><b>Contact:</b> <span style={{ whiteSpace: "pre-line" }}>{creator.contact || "—"}</span></p>
            <p><b>Content style:</b> {creator.content_style || "—"} · <b>Response speed:</b> {creator.response_speed || "—"}</p>
            <p><b>Remarks:</b> {creator.remarks || "—"}</p>
            <p className="handle">
              {creator.followers_checked_at ? `TikTok followers checked ${formatDate(creator.followers_checked_at)}` : "TikTok followers not checked yet"}
            </p>
            <button className="apply" type="button" onClick={() => setEditing(true)}>Edit</button>
          </section>
          <form className="filters" onSubmit={addToList}>
            <label>
              Add to list
              <select name="list" key={lists.length} defaultValue={lists[0]?.id || "new"}>
                {lists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
                <option value="new">New list…</option>
              </select>
            </label>
            <label>
              New list name
              <input name="newList" placeholder="Only for a new list" />
            </label>
            <button className="apply" type="submit">Add</button>
          </form>

          <h2>Campaigns with KYNX ({history.length})</h2>
          <form className="filters" onSubmit={logCampaign}>
            <label>
              Log a campaign
              <select name="campaign" key={campaigns.length} defaultValue="">
                <option value="">Pick a campaign</option>
                {campaigns.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>
              Stage
              <select name="stage" defaultValue="POSTED">
                {["PITCHED", "CONFIRMED", "DRAFTING", "POSTED"].map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>Platform<input name="platform" placeholder="TikTok, Instagram" /></label>
            <label>PIC<input name="pic" defaultValue={creator.pic || ""} /></label>
            <label>Deliverables done<input name="deliverables_completed" type="number" min="0" /></label>
            <label>Deliverables required<input name="deliverables_required" type="number" min="0" /></label>
            <label>Cost (PHP)<input name="creator_cost" type="number" min="0" step="any" /></label>
            <label>Post due<input name="post_due" type="date" /></label>
            <label>Posted on<input name="post_date" type="date" /></label>
            <button className="apply" type="submit">Log campaign</button>
          </form>
          {history.length === 0 ? <p className="empty">No KYNX campaigns yet: pitched only.</p> : (
            <table className="roster cols-7">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Platform</th>
                  <th>PIC</th>
                  <th>Deliverables</th>
                  <th>Cost</th>
                  <th>Post due</th>
                  <th>Posted</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => {
                  const late = daysLate(item);
                  return (
                    <tr key={item.id}>
                      <td><b>{item.campaigns?.name}</b><div className="handle">{item.campaigns?.brand || ""}{item.stage ? ` · ${item.stage}` : ""}</div></td>
                      <td>{item.platform || "—"}</td>
                      <td>{item.pic || "—"}</td>
                      <td>{item.deliverables_completed ?? "—"} / {item.deliverables_required ?? "—"}</td>
                      <td>{item.creator_cost ? formatRate(item.creator_cost) : "—"}</td>
                      <td>{item.post_due ? formatDate(item.post_due) : "—"}</td>
                      <td>{item.post_date ? formatDate(item.post_date) : "—"}{late > 0 ? <div className="handle">{late} days late</div> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </>
  );
}

export default function CrmViewPage() {
  const [id, setId] = useState(null);
  useEffect(() => {
    setId(new URLSearchParams(window.location.search).get("id") || "new");
  }, []);
  return <CrmGate>{id === null ? null : <Profile key={id} id={id} />}</CrmGate>;
}
