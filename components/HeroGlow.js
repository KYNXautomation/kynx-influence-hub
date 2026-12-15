import { Paintings } from "./Paintings";

const path = "M-80 560 H430 a150 150 0 0 0 150 -150 V330 a150 150 0 0 1 150 -150 H860 a150 150 0 0 1 150 150 V410 a150 150 0 0 0 150 150 H1700";

// Behind a page's heading: the repeated outlines of the KYNX logo as one long ribbon. It draws itself once, then drifts. Public pages add paintings at the sides. Styles in app/glow.css.
export function HeroGlow({ paintings = true }) {
  return (
    <div className="hero-glow" aria-hidden="true">
      <svg viewBox="0 0 1600 760" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 9 }, (_, i) => <path key={i} d={path} pathLength="1" transform={`translate(${i * 11} ${i * 11})`} style={{ "--i": i }} />)}
      </svg>
      {paintings ? <Paintings /> : null}
    </div>
  );
}
