"use client";

import Link from "next/link";
import { AboutContact } from "../components/AboutContact";
import { AboutSection } from "../components/AboutSection";
import { Award } from "../components/Award";
import { BrandLogos } from "../components/BrandLogos";
import { CampaignPosters } from "../components/CampaignPosters";
import { HowItWorks } from "../components/HowItWorks";
import { NewsSection } from "../components/NewsSection";
import { PublicFooter } from "../components/PublicFooter";
import { PublicFrame } from "../components/PublicFrame";
import { ViralStage } from "../components/ViralStage";
import { WorksSection } from "../components/WorksSection";
import { awards } from "../lib/awards";

// One page: each part's id is a link in the top menu (components/PublicFrame.js).
export default function HomePage() {
  return (
    <PublicFrame>
      <main>
        <section className="landing home-part home-how" id="how-it-works">
          <HowItWorks><ViralStage /></HowItWorks>
        </section>
        <BrandLogos />
        <section className="landing home-campaigns">
          <div className="brand-section-head">
            <h2>Ongoing campaigns</h2>
            <Link className="text-link" href="/open-campaigns">See all campaigns</Link>
          </div>
          <CampaignPosters limit={4} />
        </section>
        <section className="landing home-part home-award" id="awards">
          {awards.map((award) => <Award key={award.id} award={award} featured />)}
        </section>
        <WorksSection />
        <NewsSection />
        <AboutSection />
        <div className="home-part" id="contact"><AboutContact about={false} /></div>
      </main>
      <PublicFooter />
    </PublicFrame>
  );
}
