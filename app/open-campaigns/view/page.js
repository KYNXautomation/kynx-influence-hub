"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PublicFrame } from "../../../components/PublicFrame";
import { PublicFooter } from "../../../components/PublicFooter";
import { Poster } from "../../../components/CampaignPosters";
import { formatDay, useOpenCampaigns } from "../../../lib/openCampaigns";
import { contactDetails } from "../../../lib/brandSite";
import { formatNumber } from "../../../lib/format";

function Field({ label, children }) {
  if (!children || (Array.isArray(children) && !children.length)) return null;
  return (
    <div className="req-field">
      <dt>{label}</dt>
      <dd>{Array.isArray(children) ? <ul>{children.map((line) => <li key={line}>{line}</li>)}</ul> : children}</dd>
    </div>
  );
}

function CampaignDetail() {
  const id = useSearchParams().get("id");
  const { campaigns, state } = useOpenCampaigns();
  const campaign = campaigns.find((item) => item.id === id);
  if (state === "loading") return <main className="landing" />;
  if (!campaign) {
    return (
      <main className="landing">
        <p className="empty">That campaign is not open anymore.</p>
        <Link className="text-link" href="/open-campaigns">See ongoing campaigns</Link>
      </main>
    );
  }
  const posting = [formatDay(campaign.postFrom), formatDay(campaign.postTo)].filter(Boolean).join(" to ");
  const apply = `mailto:${contactDetails.email}?subject=${encodeURIComponent(`Campaign application: ${campaign.title}`)}&body=${encodeURIComponent("Name:\nInstagram / TikTok / Facebook links:\nTotal followers:\nWhy I'm a fit:\n")}`;

  return (
    <main className="req-page" style={campaign.poster ? { "--req-bg": `url("${campaign.poster}")` } : undefined}>
      <div className="req-inner">
        <Link className="ed-back" href="/open-campaigns">← All campaigns</Link>
        <div className="req-row">
          <div className="req-poster"><Poster campaign={campaign} /></div>
          <div className="req-info">
            <h1>{campaign.title}</h1>
            <p className="req-meta">{[campaign.brand, campaign.platforms.join(" · ")].filter(Boolean).join(" | ")}</p>
            {campaign.summary ? <p className="req-summary">{campaign.summary}</p> : null}
            <h2>Requirements</h2>
            <dl className="req-fields">
              <Field label="Platforms">{campaign.platforms.join(", ")}</Field>
              <Field label="Minimum followers">{campaign.minFollowers ? formatNumber(campaign.minFollowers) : ""}</Field>
              <Field label="Content">{campaign.niche}</Field>
              <Field label="Location">{campaign.location}</Field>
              <Field label="Deliverables">{campaign.deliverables}</Field>
              <Field label="Apply by">{formatDay(campaign.applyBy)}</Field>
              <Field label="Posting dates">{posting}</Field>
              <Field label="Fee">{campaign.fee}</Field>
            </dl>
            <a className="join" href={apply}>Apply for this campaign</a>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function OpenCampaignPage() {
  return (
    <PublicFrame>
      <Suspense fallback={<main className="landing" />}>
        <CampaignDetail />
      </Suspense>
      <PublicFooter />
    </PublicFrame>
  );
}
