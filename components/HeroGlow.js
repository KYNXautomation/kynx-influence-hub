import { basePath } from "../lib/paths";

// Unsplash photographs (free licence) of Icelandic glacial rivers, in public/backdrops:
// silt LSauIsrXas8 (Danny Rienecker), gold dA-D2YWPF_8 (Kristaps Ungurs), slate qd2FKfmZtqY (Karsten Winegeart).
const frames = ["silt", "gold", "slate"];

// Behind a page's heading: aerial photographs that cross-fade and drift. Styles in app/glow.css.
export function HeroGlow() {
  return (
    <div className="hero-glow" aria-hidden="true">
      {frames.map((name, i) => (
        <img
          key={name}
          src={`${basePath}/backdrops/${name}.webp`}
          srcSet={`${basePath}/backdrops/${name}-1200.webp 1200w, ${basePath}/backdrops/${name}.webp 2400w`}
          sizes="100vw"
          alt=""
          fetchPriority={i === 0 ? "high" : "low"}
          decoding="async"
        />
      ))}
    </div>
  );
}
