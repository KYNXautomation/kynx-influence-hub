"use client";

import { useState } from "react";
import { useCollaborations } from "../lib/collaborations";
import { CollabGrid } from "./CollabGrid";
import { FilmGrid } from "./FilmGrid";

// The Our works part of the home page: playable films, then the case studies.
export function WorksSection() {
  const { items } = useCollaborations();
  const [brand, setBrand] = useState("All");
  const live = items.filter((item) => item.published);
  const brands = ["All", ...new Set(live.map((item) => item.brand).filter(Boolean))];
  const shown = live.filter((item) => brand === "All" || item.brand === brand);

  return (
    <section className="landing home-part news-page" id="our-works">
      <div className="news-rule">
        <h2>Our works</h2>
        <div className="news-filters" role="tablist" aria-label="Brand">
          {brands.map((name) => (
            <button key={name} type="button" role="tab" aria-selected={brand === name} className={brand === name ? "active" : undefined} onClick={() => setBrand(name)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <p className="lede collab-lede">Brands we have worked with, the KYNX artists on each campaign, and what we made.</p>
      <FilmGrid items={shown} />
      <h3 className="case-head">Case studies</h3>
      <CollabGrid items={shown} />
    </section>
  );
}
