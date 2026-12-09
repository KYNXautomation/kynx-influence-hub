"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CrmGate } from "../../../components/CrmGate";
import { supabase } from "../../../lib/supabase";
import { formatDate } from "../../../lib/format";

const views = [["Exclusive", "Exclusive creators"], ["Non-exclusive", "Non-exclusive creators"], ["History", "History"]];

// Ongoing: the tracker's Deal Status is still Ongoing. Everything else (Done, Pending Payment, ...) is history.
const isOngoing = (row) => row.progress === "Ongoing";
const byDate = (a, b) => String(b.post_date || "").localeCompare(String(a.post_date || ""));
const creatorName = (creator) => creator.name || `@${creator.tiktok_username}`;

function CreatorCampaigns({ creator, rows }) {
  return (
    <section className="panel" style={{ marginBottom: 14 }}>
      <div className="section-label">
        <h2>{creatorName(creator)}</h2>
        <Link className="text-link" href={`/crm/view?id=${creator.id}`}>Creator database profile</Link>
      </div>
      <p className="meta">{[`@${creator.tiktok_username}`, creator.talent_manager ? `Manager ${creator.talent_manager}` : "", `${rows.length} ongoing`].filter(Boolean).join(" · ")}</p>
      <div className="staff-scroll">
        <table className="staff-table">
          <thead>
            <tr><th>Campaign</th><th>Brand</th><th>Platform</th><th>Posts</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.campaigns?.name || "—"}</td>
                <td>{row.campaigns?.brand || "—"}</td>
                <td>{row.platform || "—"}</td>
                <td>{row.deliverables_completed ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function History({ creators }) {
  const rows = creators.flatMap((creator) => (creator.creator_campaigns || []).filter((row) => !isOngoing(row)).map((row) => ({ ...row, creator }))).sort(byDate);
  if (!rows.length) return <p className="empty">No finished campaigns yet.</p>;
  return (
    <section className="panel">
      <div className="staff-scroll">
        <table className="staff-table">
          <thead>
            <tr><th>Creator</th><th>Contract</th><th>Campaign</th><th>Brand</th><th>Status</th><th>Date</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><Link className="text-link" href={`/crm/view?id=${row.creator.id}`}>{creatorName(row.creator)}</Link></td>
                <td>{row.creator.kynx_contract}</td>
                <td>{row.campaigns?.name || "—"}</td>
                <td>{row.campaigns?.brand || "—"}</td>
                <td>{row.progress || row.stage || "—"}</td>
                <td>{row.post_date ? formatDate(row.post_date) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Roster() {
  const [creators, setCreators] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState("Exclusive");
  const [manager, setManager] = useState("");

  useEffect(() => {
    supabase
      .from("creators")
      .select("id, name, tiktok_username, kynx_contract, talent_manager, creator_campaigns(id, stage, progress, platform, deliverables_completed, post_date, campaigns(name, brand))")
      .not("kynx_contract", "is", null)
      .order("name")
      .then(({ data, error: failure }) => (failure ? setError(failure.message) : setCreators(data)));
  }, []);

  const managers = [...new Set((creators || []).map((item) => item.talent_manager).filter(Boolean))].sort();
  const mine = (creators || []).filter((item) => !manager || item.talent_manager === manager);
  const shown = mine
    .filter((item) => item.kynx_contract === view)
    .map((creator) => ({ creator, rows: (creator.creator_campaigns || []).filter(isOngoing).sort(byDate) }));
  const busy = shown.filter((item) => item.rows.length);
  const idle = shown.filter((item) => !item.rows.length);
  const ongoing = busy.reduce((sum, item) => sum + item.rows.length, 0);

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">KYNX creators</p>
        <h1>Campaigns by creator</h1>
        <p className="lede">From the KYNX Creator&apos;s Information and Campaigns sheet. Ongoing campaigns per creator; finished ones are under History.</p>
      </header>
      <div className="sheet-tabs" role="tablist" aria-label="Creator campaigns">
        {views.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? "active" : ""} onClick={() => setView(key)}>
            {label}
          </button>
        ))}
      </div>
      {managers.length ? (
        <form className="filters" onSubmit={(event) => event.preventDefault()}>
          <label>Talent manager
            <select value={manager} onChange={(event) => setManager(event.target.value)}>
              <option value="">All</option>
              {managers.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        </form>
      ) : null}
      {error ? <p className="notice">Could not load creators: {error}</p> : null}
      {!creators && !error ? <p className="empty">Loading creators…</p> : null}
      {creators && view === "History" ? <History creators={mine} /> : null}
      {creators && view !== "History" ? (
        <>
          <div className="stats">
            <div className="stat"><b>{busy.length}</b><span>Creators on a campaign</span></div>
            <div className="stat"><b>{ongoing}</b><span>Ongoing campaigns</span></div>
          </div>
          {busy.length === 0 ? <p className="empty">No ongoing campaigns.</p> : busy.map((item) => <CreatorCampaigns key={item.creator.id} creator={item.creator} rows={item.rows} />)}
          {idle.length ? <p className="meta">No ongoing campaign: {idle.map((item) => creatorName(item.creator)).join(", ")}</p> : null}
        </>
      ) : null}
    </>
  );
}

// Exclusive and non-exclusive KYNX creators: ongoing campaigns, and finished ones under History (creator database, staff only).
export default function KynxCreatorsPage() {
  return (
    <CrmGate active="/talents/kynx">
      <Roster />
    </CrmGate>
  );
}
