"use client";

import { useState } from "react";
import Link from "next/link";
import { campaignPath, useOpenCampaigns } from "../lib/openCampaigns";
import { platformOptions } from "../lib/campaignRules";

function Poster({ campaign }) {
  if (campaign.poster) return <img src={campaign.poster} alt="" loading="lazy" />;
  return <span className="poster-blank" aria-hidden="true"><b>{campaign.brand || "KYNX"}</b><small>Campaign</small></span>;
}

// Ongoing campaigns as tall posters, filterable by platform. `limit` shows the first few (home page).
export function CampaignPosters({ limit }) {
  const { campaigns, state } = useOpenCampaigns();
  const [platform, setPlatform] = useState("All");
  const tabs = ["All", ...platformOptions.filter((name) => campaigns.some((item) => item.platforms.includes(name)))];
  const shown = campaigns.filter((item) => platform === "All" || item.platforms.includes(platform)).slice(0, limit || undefined);

  if (state === "loading") return <p className="meta">Loading campaigns…</p>;
  if (state === "error" || campaigns.length === 0) return <p className="empty">No open campaigns right now. Check back soon, or <Link className="text-link" href="/talent-management">apply to join KYNX</Link>.</p>;

  return (
    <div className="posters">
      {limit ? null : (
        <div className="poster-tabs" role="tablist" aria-label="Platform">
          {tabs.map((name) => (
            <button key={name} type="button" role="tab" aria-selected={platform === name} className={platform === name ? "active" : undefined} onClick={() => setPlatform(name)}>{name}</button>
          ))}
        </div>
      )}
      <ul className="poster-grid">
        {shown.map((campaign) => (
          <li key={campaign.id}>
            <Link href={campaignPath(campaign)}>
              <span className="poster-frame"><Poster campaign={campaign} /></span>
              <span className="poster-title">{campaign.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export { Poster };
