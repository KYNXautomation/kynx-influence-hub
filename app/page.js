"use client";

import { AboutContact } from "../components/AboutContact";
import { AboutSection } from "../components/AboutSection";
import { Award } from "../components/Award";
import { BrandLogos } from "../components/BrandLogos";
import { HowItWorks } from "../components/HowItWorks";
import { PublicFooter } from "../components/PublicFooter";
import { PublicFrame } from "../components/PublicFrame";
import { ViralStage } from "../components/ViralStage";
import { awards } from "../lib/awards";

// One page: each part's id is a link in the top menu (components/PublicFrame.js).
export default function HomePage() {
  return (
    <PublicFrame>
      <main>
        <section className="landing home-part home-how" id="how-it-works">
          <HowItWorks />
          <ViralStage />
        </section>
        <BrandLogos />
        <section className="landing home-part home-award" id="awards">
          {awards.map((award) => <Award key={award.id} award={award} featured />)}
        </section>
        <AboutSection />
        <div className="home-part" id="contact"><AboutContact about={false} /></div>
      </main>
      <PublicFooter />
    </PublicFrame>
  );
}
