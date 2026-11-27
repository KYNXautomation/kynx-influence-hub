"use client";

import { PublicFrame } from "../../components/PublicFrame";
import { PublicFooter } from "../../components/PublicFooter";
import { CampaignPosters } from "../../components/CampaignPosters";

export default function OpenCampaignsPage() {
  return (
    <PublicFrame>
      <main className="landing">
        <header className="page-head">
          <p className="eyebrow">Campaigns</p>
          <h1>Ongoing campaigns.</h1>
          <p className="lede">Brand campaigns open to creators right now. Open one to see who can join, what to make, the dates and the fee.</p>
        </header>
        <CampaignPosters />
      </main>
      <PublicFooter />
    </PublicFrame>
  );
}
