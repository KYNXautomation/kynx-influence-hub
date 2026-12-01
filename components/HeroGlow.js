// Decoration behind a page's heading: a floor of grid lines with light beams, and the glowing horizon. Styles in app/glow.css.
export function HeroGlow() {
  return (
    <div className="hero-glow" aria-hidden="true">
      <div className="hero-floor">
        <div className="hero-lines"><i /><i /><i /><i /></div>
      </div>
      <div className="hero-horizon" />
    </div>
  );
}
