"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CrmGate } from "../../components/CrmGate";
import { Avatar } from "../../components/Avatar";
import { supabase } from "../../lib/supabase";
import { filterCreators, formatCount, optionsFrom, socialLinks, sortCreators } from "../../lib/crm";
import { Icon } from "../../components/SocialLinks";
import { formatRate } from "../../lib/format";

const pageSize = 100;

async function loadAll() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("creator_summary").select("*").order("id").range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

// Campaign names each creator worked on with KYNX. PITCHED and DROPPED rows do not count (same rule as creator_summary).
async function loadWorked() {
  const worked = new Map();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("creator_campaigns").select("id, creator_id, stage, campaigns(name)").order("id").range(from, from + 999);
    if (error) throw error;
    for (const item of data) {
      if (["PITCHED", "DROPPED"].includes(item.stage || "POSTED") || !item.campaigns?.name) continue;
      const names = worked.get(item.creator_id) || [];
      if (!names.includes(item.campaigns.name)) worked.set(item.creator_id, [...names, item.campaigns.name]);
    }
    if (data.length < 1000) return worked;
  }
}

function Campaigns({ names, worked }) {
  if (names.length === 0) return worked ? "—" : <span className="handle">Pitched only</span>;
  if (names.length === 1) return names[0];
  return (
    <details className="niche-more">
      <summary>{names[0]} +{names.length - 1}</summary>
      <ul>{names.map((name) => <li key={name}>{name}</li>)}</ul>
    </details>
  );
}

function Directory() {
  const [rows, setRows] = useState(null);
  const [worked, setWorked] = useState(new Map());
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ q: "", niche: "", tier: "", pic: "", style: "", minFollowers: null, maxFollowers: null, worked: "all" });
  const [sort, setSort] = useState("followers");
  const [shown, setShown] = useState(pageSize);

  useEffect(() => {
    loadAll().then(setRows, (reason) => setError(reason.message));
    loadWorked().then(setWorked, (reason) => setError(reason.message));
  }, []);

  const options = useMemo(() => optionsFrom(rows || []), [rows]);
  const matches = useMemo(() => sortCreators(filterCreators(rows || [], filters), sort), [rows, filters, sort]);
  const set = (key) => (event) => {
    const value = event.target.value;
    setShown(pageSize);
    setFilters((current) => ({ ...current, [key]: key.endsWith("Followers") ? (value === "" ? null : Number(value)) : value }));
  };

  if (error) return <p className="notice">Could not load creators: {error}</p>;
  if (!rows) return <p className="empty">Loading creators…</p>;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Creator database</p>
        <h1>Every KYNX creator</h1>
        <p className="lede">Creators who worked with KYNX and creators who were pitched. Open one for its campaign history, rate and contact.</p>
      </header>
      <form className="filters" onSubmit={(event) => event.preventDefault()}>
        <label>
          Search
          <input value={filters.q} onChange={set("q")} placeholder="Name, username, niche or remark" />
        </label>
        <label>
          Worked with us
          <select value={filters.worked} onChange={set("worked")}>
            <option value="all">All creators</option>
            <option value="worked">Worked with us</option>
            <option value="pitched">Pitched only</option>
          </select>
        </label>
        <label>
          Niche
          <select value={filters.niche} onChange={set("niche")}>
            <option value="">All niches</option>
            {options.niches.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Tier
          <select value={filters.tier} onChange={set("tier")}>
            <option value="">All tiers</option>
            {options.tiers.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          PIC
          <select value={filters.pic} onChange={set("pic")}>
            <option value="">Anyone</option>
            {options.pics.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Min TikTok followers
          <input type="number" min="0" step="1000" value={filters.minFollowers ?? ""} onChange={set("minFollowers")} placeholder="0" />
        </label>
        <label>
          Content style
          <select value={filters.style} onChange={set("style")}>
            <option value="">Any style</option>
            {options.styles.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Max TikTok followers
          <input type="number" min="0" step="1000" value={filters.maxFollowers ?? ""} onChange={set("maxFollowers")} placeholder="Any" />
        </label>
        <label>
          Sort
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="followers">TikTok followers</option>
            <option value="campaigns">Campaigns with KYNX</option>
            <option value="name">Name</option>
          </select>
        </label>
        <Link className="apply" href="/crm/view?id=new">Add creator</Link>
      </form>
      <p className="result-line">
        {matches.length} {matches.length === 1 ? "creator" : "creators"} · <Link href="/crm/lists">Saved lists</Link>
      </p>
      {matches.length === 0 ? <p className="empty">No creators match these filters.</p> : (
        <table className="roster cols-7">
          <thead>
            <tr>
              <th>Creator</th>
              <th>TikTok</th>
              <th>Tier</th>
              <th>Niche</th>
              <th>PIC</th>
              <th>Rate</th>
              <th>Campaigns</th>
            </tr>
          </thead>
          <tbody>
            {matches.slice(0, shown).map((row) => (
              <tr key={row.id}>
                <td>
                  <span className="who">
                    <span className="avatar-wrap">
                      <Avatar name={row.name || row.tiktok_username} src={row.avatar_url || ""} />
                    </span>
                    <span>
                      <Link href={`/crm/view?id=${row.id}`}><b>{row.name || `@${row.tiktok_username}`}</b></Link>
                      <span className="handle">@{row.tiktok_username}</span>
                      <span className="crm-socials">
                        {socialLinks(row).map(([key, label, url]) => (
                          <a key={key} href={url} target="_blank" rel="noreferrer" aria-label={`${label} of ${row.name || row.tiktok_username}`} title={label}><Icon name={key} size={16} /></a>
                        ))}
                      </span>
                    </span>
                  </span>
                </td>
                <td>{formatCount(row.tiktok_followers)}</td>
                <td>{row.tier || "—"}</td>
                <td>
                  {row.niche?.length > 1 ? (
                    <details className="niche-more">
                      <summary>{row.niche[0]} +{row.niche.length - 1}</summary>
                      <ul>{row.niche.map((item) => <li key={item}>{item}</li>)}</ul>
                    </details>
                  ) : row.niche?.[0] || "—"}
                </td>
                <td>{row.pic || "—"}</td>
                <td>{row.rate_tt_video ? formatRate(row.rate_tt_video) : "—"}</td>
                <td><Campaigns names={worked.get(row.id) || []} worked={row.worked_with_us} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {matches.length > shown ? <button className="apply" type="button" onClick={() => setShown(shown + pageSize)}>Show {Math.min(pageSize, matches.length - shown)} more</button> : null}
    </>
  );
}

export default function CrmPage() {
  return (
    <CrmGate>
      <Directory />
    </CrmGate>
  );
}
