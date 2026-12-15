"use client";

import { useEffect, useState } from "react";
import { basePath } from "../lib/paths";

// Aerial river photographs that read as paintings, in public/paintings. Unsplash, free licence:
// silt LSauIsrXas8 (Danny Rienecker), gold dA-D2YWPF_8 (Kristaps Ungurs), slate qd2FKfmZtqY (Karsten Winegeart),
// meadow qRPbIbbTANA (Nick Martin), delta xJlrK1GSwc4 (Freysteinn G. Jonsson).
const names = ["silt", "gold", "slate", "meadow", "delta"];

// Four frames beside a heading. Each starts on a random painting; every 3.5s a random frame fades to the one not on show,
// so no two frames ever match. Styles in app/glow.css.
export function Paintings() {
  const [order, setOrder] = useState(names);

  useEffect(() => {
    setOrder([...names].sort(() => Math.random() - 0.5));
    const timer = setInterval(() => setOrder((now) => {
      const next = [...now];
      const frame = Math.floor(Math.random() * 4);
      [next[frame], next[4]] = [next[4], next[frame]];
      return next;
    }), 3500);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="paintings" aria-hidden="true">
      {order.slice(0, 4).map((shown, frame) => (
        <div key={frame}>
          {names.map((name) => <img key={name} className={name === shown ? "on" : undefined} src={`${basePath}/paintings/${name}.webp`} alt="" decoding="async" />)}
        </div>
      ))}
    </div>
  );
}
