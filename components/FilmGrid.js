"use client";

import { useState } from "react";
import { artistNames, coverFor, videoRoot } from "../lib/collaborations";
import { creators } from "../lib/model";
import { artistPhoto } from "../lib/showcase";
import { WorkVideo } from "./WorkVideo";

// The player loads only after a click, so a page full of films streams nothing until asked.
function Film({ src, poster, label }) {
  const [playing, setPlaying] = useState(false);
  return (
    <li className="film-card">
      {playing ? <WorkVideo src={src} poster={poster} autoPlay /> : (
        <button type="button" aria-label={`Play ${label}`} onClick={() => setPlaying(true)}>
          {poster ? <img src={poster} alt="" loading="lazy" /> : null}
          <span className="film-play" aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

// Every campaign film of the given works, as playable 9:16 cards. Styles in app/glow.css.
export function FilmGrid({ items }) {
  const films = items.flatMap((item) => (item.videos || []).map((id, index) => {
    const artist = creators.find((creator) => creator.id === item.artistIds?.[index]);
    return { id, poster: (artist && artistPhoto(artist)) || coverFor(item), label: `${artist?.name || artistNames(item)[0] || "film"} for ${item.brand}` };
  }));
  if (!films.length) return <p className="empty">No films for this brand yet.</p>;
  return (
    <ul className="film-grid">
      {films.map((film) => <Film key={film.id} src={`${videoRoot}/${film.id}/playlist.m3u8`} poster={film.poster} label={film.label} />)}
    </ul>
  );
}
