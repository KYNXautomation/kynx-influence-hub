"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Workspace } from "../../../components/Workspace";
import { useStaffSession } from "../../../lib/supabase";
import { cleanCampaigns, platformOptions } from "../../../lib/campaignRules";
import { campaignPath, loadAllCampaigns, saveCampaigns } from "../../../lib/openCampaigns";
import { shrinkPhoto } from "../../../lib/photo";

const blank = () => ({ id: `c-${Date.now().toString(36)}`, title: "", brand: "", poster: "", summary: "", published: false, platforms: [], niche: "", minFollowers: 0, location: "", deliverables: [], applyBy: "", postFrom: "", postTo: "", fee: "" });

function CampaignForm({ item, onDone, onCancel }) {
  const [draft, setDraft] = useState({ ...item, deliverables: item.deliverables.join("\n") });
  const [error, setError] = useState("");
  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

  async function choosePoster(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const poster = await shrinkPhoto(file, 900);
      if (poster.length > 400000) throw new Error("That poster is too detailed; try a smaller image.");
      set("poster", poster);
      setError("");
    } catch (reason) {
      setError(reason.message);
    }
  }

  function submit(event) {
    event.preventDefault();
    try {
      onDone(cleanCampaigns([{ ...draft, deliverables: draft.deliverables }])[0]);
    } catch (reason) {
      setError(reason.message.replace(/^Campaign 1: /, ""));
    }
  }

  return (
    <form className="roster-fields" onSubmit={submit}>
      <label>Title<input required value={draft.title} placeholder="Shopee 12.12 Birthday Sale" onChange={(e) => set("title", e.target.value)} /></label>
      <label>Brand<input value={draft.brand} onChange={(e) => set("brand", e.target.value)} /></label>
      <label className="talent-check"><input type="checkbox" checked={draft.published} onChange={(e) => set("published", e.target.checked)} /> Show on the website</label>
      <label className="wide">Summary<textarea value={draft.summary} placeholder="One or two lines about the campaign." onChange={(e) => set("summary", e.target.value)} /></label>
      <fieldset className="wide collab-pick">
        <legend>Platforms</legend>
        {platformOptions.map((name) => (
          <label key={name} className="talent-check">
            <input type="checkbox" checked={draft.platforms.includes(name)} onChange={() => set("platforms", draft.platforms.includes(name) ? draft.platforms.filter((x) => x !== name) : [...draft.platforms, name])} /> {name}
          </label>
        ))}
      </fieldset>
      <label>Minimum followers<input inputMode="numeric" value={draft.minFollowers || ""} onChange={(e) => set("minFollowers", e.target.value)} /></label>
      <label>Content / niche<input value={draft.niche} placeholder="Beauty, lifestyle" onChange={(e) => set("niche", e.target.value)} /></label>
      <label>Location<input value={draft.location} placeholder="Philippines" onChange={(e) => set("location", e.target.value)} /></label>
      <label>Fee<input value={draft.fee} placeholder="₱5,000–₱10,000, or Product only" onChange={(e) => set("fee", e.target.value)} /></label>
      <label className="wide">Deliverables (one per line)<textarea value={draft.deliverables} placeholder={"1 TikTok video (30–60s)\n2 Instagram stories"} onChange={(e) => set("deliverables", e.target.value)} /></label>
      <label>Apply by<input type="date" value={draft.applyBy} onChange={(e) => set("applyBy", e.target.value)} /></label>
      <label>Posting from<input type="date" value={draft.postFrom} onChange={(e) => set("postFrom", e.target.value)} /></label>
      <label>Posting to<input type="date" value={draft.postTo} onChange={(e) => set("postTo", e.target.value)} /></label>
      <label>Poster image<input type="file" accept="image/*" onChange={choosePoster} /></label>
      <label>…or poster link<input value={draft.poster.startsWith("data:") ? "" : draft.poster} placeholder="https://…" onChange={(e) => set("poster", e.target.value)} /></label>
      {draft.poster ? <img className="poster-preview" src={draft.poster} alt="Poster preview" /> : null}
      {error ? <p className="wide sheet-error" role="alert">{error}</p> : null}
      <div className="wide button-row" style={{ justifyContent: "flex-start" }}>
        <button className="apply" type="submit">Keep changes</button>
        <button className="ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

// Staff edit the campaigns shown on the public Campaigns page; they are stored in Supabase (open_campaigns) so visitors see them.
export default function OpenCampaignsAdmin() {
  // Waits for the Supabase staff session: without it only published campaigns would load.
  const { session } = useStaffSession();
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!session || items) return;
    loadAllCampaigns()
      .then((data) => setItems(data.campaigns))
      .catch((reason) => setNotice(`Could not load campaigns: ${reason.message}`));
  }, [session, items]);

  function change(next) {
    setItems(next);
    setDirty(true);
    setNotice("Not saved yet. Press Save to publish your changes.");
  }

  async function save() {
    setBusy(true);
    try {
      const data = await saveCampaigns(items);
      setDirty(false);
      setNotice(`Saved ${data.count} campaign${data.count === 1 ? "" : "s"}. The website shows the published ones.`);
    } catch (reason) {
      setNotice(`Not saved: ${reason.message}`);
    } finally {
      setBusy(false);
    }
  }

  const list = items || [];
  const adding = editing && !list.some((item) => item.id === editing);

  return (
    <Workspace active="/workspace/open-campaigns">
      <header className="page-head">
        <p className="eyebrow">Website</p>
        <h1>Public campaigns.</h1>
        <p className="lede">The ongoing campaigns creators see on the website, with their requirements. Changes go live when you press Save.</p>
      </header>
      <div className="button-row" style={{ justifyContent: "flex-start", marginBottom: 18 }}>
        <button className="apply" type="button" disabled={!items} onClick={() => setEditing(blank().id)}>Add campaign</button>
        <button className="join" type="button" disabled={!dirty || busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        <Link className="text-link" href="/open-campaigns" target="_blank">View the public page ↗</Link>
      </div>
      {notice ? <p className="notice" role="status">{notice}</p> : null}
      {!items ? null : (
        <div className="stack">
          {adding ? (
            <section className="panel talent-card">
              <h3>New campaign</h3>
              <CampaignForm item={{ ...blank(), id: editing }} onCancel={() => setEditing("")} onDone={(item) => { change([item, ...list]); setEditing(""); }} />
            </section>
          ) : null}
          {list.length === 0 && !adding ? <p className="empty">No campaigns yet. Add the first one.</p> : null}
          {list.map((item, index) => (
            <article className="panel talent-card" key={item.id}>
              <div className="collab-admin-row">
                <span>
                  <strong>{item.title}</strong>
                  <span className="meta">{[item.brand, item.published ? "On the website" : "Hidden", item.applyBy ? `Apply by ${item.applyBy}` : ""].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="button-row">
                  <button className="ghost" type="button" disabled={index === 0} onClick={() => change(list.map((x, i) => (i === index - 1 ? item : i === index ? list[index - 1] : x)))} aria-label={`Move ${item.title} up`}>↑</button>
                  {item.published ? <Link className="ghost" href={campaignPath(item)} target="_blank">View</Link> : null}
                  <button className="ghost" type="button" onClick={() => setEditing(editing === item.id ? "" : item.id)}>{editing === item.id ? "Close" : "Edit"}</button>
                  <button className="ghost talent-delete" type="button" onClick={() => window.confirm(`Delete ${item.title}?`) && change(list.filter((x) => x.id !== item.id))}>Delete</button>
                </span>
              </div>
              {editing === item.id ? <CampaignForm item={item} onCancel={() => setEditing("")} onDone={(next) => { change(list.map((x) => (x.id === item.id ? next : x))); setEditing(""); }} /> : null}
            </article>
          ))}
        </div>
      )}
    </Workspace>
  );
}
