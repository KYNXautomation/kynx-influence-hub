"use client";

import { AboutContact } from "../components/AboutContact";
import { PublicFrame } from "../components/PublicFrame";
import { PublicFooter } from "../components/PublicFooter";
import { Award } from "../components/Award";
import { HowItWorks } from "../components/HowItWorks";
import { ViralStage } from "../components/ViralStage";
import { CampaignPosters } from "../components/CampaignPosters";
import Link from "next/link";
import { awards } from "../lib/awards";

export default function HomePage() {
  return (
    <PublicFrame>
      <section className="landing home-how">
        <HowItWorks><ViralStage /></HowItWorks>
      </section>
      <section className="landing home-campaigns">
        <div className="brand-section-head">
          <h2>Ongoing campaigns</h2>
          <Link className="text-link" href="/open-campaigns">See all campaigns</Link>
        </div>
        <CampaignPosters limit={4} />
      </section>
      <section className="landing home-award">
        <Award award={awards[0]} featured />
      </section>
      <AboutContact about={false} />
      <PublicFooter />
    </PublicFrame>
  );
}
