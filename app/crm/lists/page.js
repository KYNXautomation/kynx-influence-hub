"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CrmGate } from "../../../components/CrmGate";
import { supabase } from "../../../lib/supabase";
import { formatCount } from "../../../lib/crm";

function Lists() {
  const [lists, setLists] = useState(null);
  const [open, setOpen] = useState("");
  const [items, setItems] = useState([]);
  const [notice, setNotice] = useState("");

  const load = () => supabase.from("lists").select("id, name, created_by, list_items(count)").order("created_at", { ascending: false }).then(({ data, error }) => (error ? setNotice(error.message) : setLists(data)));
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!open) return setItems([]);
    supabase
      .from("list_items")
      .select("creator_id, creators(id, name, tiktok_username, tiktok_followers, tier, pic)")
      .eq("list_id", open)
      .then(({ data }) => setItems(data || []));
  }, [open]);

  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name") || "").trim();
    if (!name) return;
    const { error } = await supabase.from("lists").insert({ name });
    if (error) return setNotice(`List not made: ${error.message}`);
    form.reset();
    load();
  }

  async function remove(creatorId) {
    const { error } = await supabase.from("list_items").delete().eq("list_id", open).eq("creator_id", creatorId);
    if (error) return setNotice(`Not removed: ${error.message}`);
    setItems((current) => current.filter((item) => item.creator_id !== creatorId));
    load();
  }

  if (!lists) return notice ? <p className="notice">{notice}</p> : <p className="empty">Loading lists…</p>;
  const current = lists.find((list) => list.id === open);

  return (
    <>
      <p className="result-line"><Link href="/crm">← Creator database</Link></p>
      <header className="page-head">
        <p className="eyebrow">Creator database</p>
        <h1>Saved lists</h1>
        <p className="lede">Shortlists for pitches. Add creators from their profile page.</p>
      </header>
      {notice ? <p className="notice">{notice}</p> : null}
      <form className="filters" onSubmit={create}>
        <label>
          New list
          <input name="name" placeholder="Food creators for the December Shopee pitch" required />
        </label>
        <button className="apply" type="submit">Make list</button>
      </form>
      {lists.length === 0 ? <p className="empty">No lists yet.</p> : (
        <ul className="list-picker">
          {lists.map((list) => (
            <li key={list.id}>
              <button type="button" className={list.id === open ? "apply" : ""} onClick={() => setOpen(list.id === open ? "" : list.id)}>
                {list.name} ({list.list_items?.[0]?.count ?? 0})
              </button>
            </li>
          ))}
        </ul>
      )}
      {current ? (
        <>
          <h2>{current.name}</h2>
          {items.length === 0 ? <p className="empty">This list is empty.</p> : (
            <table className="roster cols-6">
              <thead>
                <tr><th>Creator</th><th>TikTok</th><th>Tier</th><th>PIC</th><th>Username</th><th></th></tr>
              </thead>
              <tbody>
                {items.map(({ creator_id: creatorId, creators: creator }) => (
                  <tr key={creatorId}>
                    <td><Link href={`/crm/view?id=${creatorId}`}><b>{creator?.name || `@${creator?.tiktok_username}`}</b></Link></td>
                    <td>{formatCount(creator?.tiktok_followers)}</td>
                    <td>{creator?.tier || "—"}</td>
                    <td>{creator?.pic || "—"}</td>
                    <td>@{creator?.tiktok_username}</td>
                    <td><button type="button" onClick={() => remove(creatorId)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : null}
    </>
  );
}

export default function CrmListsPage() {
  return (
    <CrmGate>
      <Lists />
    </CrmGate>
  );
}
