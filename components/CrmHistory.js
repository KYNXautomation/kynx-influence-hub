"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { normUsername } from "../lib/crm";
import { formatDate } from "../lib/format";

// A creator's campaigns with KYNX from the creator database (Supabase), matched by TikTok username.
// Shows nothing to someone the database does not let in (not signed in as staff).
export function CrmHistory({ tiktok, title = "Campaigns with KYNX" }) {
  const username = normUsername(tiktok);
  const [state, setState] = useState({ username: "", creator: null, rows: [] });

  useEffect(() => {
    if (!username) return undefined;
    let live = true;
    supabase
      .from("creators")
      .select("id, creator_campaigns(id, stage, platform, post_due, post_date, campaigns(name, brand, start_date))")
      .eq("tiktok_username", username)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        const rows = error || !data ? [] : [...(data.creator_campaigns || [])].sort((a, b) => String(b.post_date || b.post_due || b.campaigns?.start_date || "").localeCompare(String(a.post_date || a.post_due || a.campaigns?.start_date || "")));
        setState({ username, creator: error ? null : data, rows });
      });
    return () => {
      live = false;
    };
  }, [username]);

  if (!username || state.username !== username || !state.creator) return null;
  return (
    <section className="panel" style={{ marginTop: 14 }}>
      <div className="section-label">
        <h2>{title} ({state.rows.length})</h2>
        <Link className="text-link" href={`/crm/view?id=${state.creator.id}`}>Creator database profile</Link>
      </div>
      {state.rows.length === 0 ? <p className="empty">No campaigns in the creator database yet.</p> : (
        <div className="staff-scroll">
          <table className="staff-table">
            <thead>
              <tr><th>Campaign</th><th>Brand</th><th>Platform</th><th>Stage</th><th>Posted</th></tr>
            </thead>
            <tbody>
              {state.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.campaigns?.name || "—"}</td>
                  <td>{row.campaigns?.brand || "—"}</td>
                  <td>{row.platform || "—"}</td>
                  <td>{row.stage || "—"}</td>
                  <td>{row.post_date ? formatDate(row.post_date) : row.post_due ? `Due ${formatDate(row.post_due)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
