"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { creators } from "../lib/model";
import { basePath } from "../lib/paths";
import { artistPath } from "../lib/showcase";
import { videoRoot } from "../lib/collaborations";
import { formatNewsDate, news, newsKinds } from "../lib/news";

const perPage = 6;

function CardArt({ item, artist }) {
  const [thumbFailed, setThumbFailed] = useState(false);
  if (item.image) return <img src={`${basePath}${item.image}`} alt="" />;
  if (item.thumb && !thumbFailed) {
    return <img src={item.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setThumbFailed(true)} />;
  }
  // Our own campaigns show a frame of the film; anything else without a picture gets a name tile.
  if (item.kind === "work" && artist?.videoId) return <img loading="lazy" src={`${videoRoot}/${artist.videoId}/thumbnail`} alt="" />;
  return (
    <div className="news-tile" aria-hidden="true">
      <span>{item.brand || artist?.name || item.source}</span>
      <small>{item.source}</small>
    </div>
  );
}

function NewsCard({ item }) {
  const artist = item.artistId ? creators.find((creator) => creator.id === item.artistId) : null;
  const date = formatNewsDate(item.date);
  const inner = (
    <>
      <CardArt item={item} artist={artist} />
      <span className="news-band">
        <span className="news-title">{item.title}</span>
        <span className="news-sub">{[item.source, date].filter(Boolean).join(" · ")}</span>
      </span>
    </>
  );
  if (item.href) {
    return <a className="news-card" href={item.href} target="_blank" rel="noreferrer" title={item.summary}>{inner}</a>;
  }
  if (artist) {
    return <Link className="news-card" href={artistPath(artist)} title={item.summary}>{inner}</Link>;
  }
  return <div className="news-card" title={item.summary}>{inner}</div>;
}

// The News part of the home page.
export function NewsSection() {
  const top = useRef(null);
  const [kind, setKind] = useState("all");
  const [page, setPage] = useState(1);
  const shown = news.filter((item) => kind === "all" || item.kind === kind);
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const current = Math.min(page, pages);
  const slice = shown.slice((current - 1) * perPage, current * perPage);

  function choose(next) {
    setKind(next);
    setPage(1);
  }

  function go(next) {
    setPage(next);
    top.current.scrollIntoView();
  }

  return (
    <section className="landing home-part news-page" id="news" ref={top}>
      <div className="news-rule">
        <h2>News</h2>
        <div className="news-filters" role="tablist" aria-label="News type">
          {newsKinds.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={kind === id} className={kind === id ? "active" : undefined} onClick={() => choose(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {slice.length === 0 ? <p className="empty">No news here yet.</p> : (
        <div className="news-grid">
          {slice.map((item) => <NewsCard key={item.id} item={item} />)}
        </div>
      )}
      {pages > 1 ? (
        <nav className="news-pages" aria-label="News pages">
          <button type="button" disabled={current === 1} onClick={() => go(current - 1)}>Previous</button>
          {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
            <button key={number} type="button" aria-current={number === current ? "page" : undefined} onClick={() => go(number)}>{number}</button>
          ))}
          <button type="button" disabled={current === pages} onClick={() => go(current + 1)}>Next →</button>
        </nav>
      ) : null}
    </section>
  );
}
