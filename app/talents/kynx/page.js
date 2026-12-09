"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CrmGate } from "../../../components/CrmGate";
import { supabase } from "../../../lib/supabase";
import { formatDate } from "../../../lib/format";

const views = [["Exclusive", "Exclusive creators"], ["Non-exclusive", "Non-exclusive creators"]];

// Ongoing: the tracker's Deal Status is still Ongoing. Everything else (Done, Pending Payment, ...) is a past collaboration.
const isOngoing = (row) => row.progress === "Ongoing";

function CreatorCampaigns({ creator }) {
  const rows = [...(creator.creator_campaigns || [])].sort((a, b) => isOngoing(b) - isOngoing(a) || String(b.post_date || "").localeCompare(String(a.post_date || "")));
  const ongoing = rows.filter(isOngoing).length;
  return (
    <section className="panel" style={{ marginBottom: 14 }}>
      <div className="section-label">
        <h2>{creator.name || `@${creator.tiktok_username}`}</h2>
        <Link className="text-link" href={`/crm/view?id=${creator.id}`}>Creator database profile</Link>
      </div>
      <p className="meta">
        {[`@${creator.tiktok_username}`, creator.talent_manager ? `Manager ${creator.talent_manager}` : "", `${ongoing} ongoing`, `${rows.length - ongoing} past`].filter(Boolean).join(" · ")}
      </p>
      {rows.length === 0 ? <p className="empty">No campaigns on the tracker yet.</p> : (
        <div className="staff-scroll">
          <table className="staff-table">
            <thead>
              <tr><th>Campaign</th><th>Brand</th><th>Status</th><th>Platform</th><th>Posts</th><th>Date</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.campaigns?.name || "—"}</td>
                  <td>{row.campaigns?.brand || "—"}</td>
                  <td>{isOngoing(row) ? <strong>Ongoing</strong> : row.progress || row.stage || "—"}</td>
                  <td>{row.platform || "—"}</td>
                  <td>{row.deliverables_completed ?? "—"}</td>
                  <td>{row.post_date ? formatDate(row.post_date) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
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
  const shown = (creators || []).filter((item) => item.kynx_contract === view && (!manager || item.talent_manager === manager));
  const ongoing = shown.reduce((sum, item) => sum + (item.creator_campaigns || []).filter(isOngoing).length, 0);

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">KYNX creators</p>
        <h1>Campaigns by creator</h1>
        <p className="lede">From the KYNX Creator&apos;s Information and Campaigns sheet: ongoing campaigns first, then past collaborations.</p>
      </header>
      <div className="sheet-tabs" role="tablist" aria-label="Creator contract">
        {views.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? "active" : ""} onClick={() => { setView(key); setManager(""); }}>
            {label}
          </button>
        ))}
      </div>
      {view === "Exclusive" && managers.length ? (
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
      {creators ? (
        <>
          <div className="stats">
            <div className="stat"><b>{shown.length}</b><span>{view === "Exclusive" ? "Exclusive creators" : "Non-exclusive creators"}</span></div>
            <div className="stat"><b>{ongoing}</b><span>Ongoing campaigns</span></div>
          </div>
          {shown.length === 0 ? <p className="empty">No creators here yet. Run scripts/kynx_creators_import.py.</p> : shown.map((creator) => <CreatorCampaigns key={creator.id} creator={creator} />)}
        </>
      ) : null}
    </>
  );
}

// Exclusive and non-exclusive KYNX creators with their campaigns, from the creator database (staff only).
export default function KynxCreatorsPage() {
  return (
    <CrmGate active="/talents/kynx">
      <Roster />
    </CrmGate>
  );
}
