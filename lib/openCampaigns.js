"use client";

import { useEffect, useState } from "react";
import { cleanCampaigns } from "./campaignRules";
import { supabase } from "./supabase";

// Campaigns live in the Supabase table open_campaigns (supabase/schema.sql): visitors read published ones, staff edit all.
const table = () => supabase.from("open_campaigns");

// Published campaigns for visitors. state: "loading" | "ready" | "error".
export function useOpenCampaigns() {
  const [campaigns, setCampaigns] = useState([]);
  const [state, setState] = useState("loading");
  useEffect(() => {
    let live = true;
    table()
      .select("data")
      .eq("published", true)
      .order("position")
      .then(({ data, error }) => {
        if (!live) return;
        if (error) return setState("error");
        setCampaigns(data.map((row) => row.data));
        setState("ready");
      });
    return () => {
      live = false;
    };
  }, []);
  return { campaigns, state };
}

// Without a staff session the table only shows published campaigns, and saving that list would delete the drafts.
async function requireSession() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Your sign-in is not ready yet. Reload the page and try again.");
}

// Staff only: every campaign, drafts included, in page order.
export async function loadAllCampaigns() {
  await requireSession();
  const { data, error } = await table().select("data").order("position");
  if (error) throw new Error(error.message);
  return { campaigns: data.map((row) => row.data) };
}

// Replaces the whole list: saves every campaign in order, then deletes the ones staff removed.
export async function saveCampaigns(campaigns) {
  await requireSession();
  const rows = cleanCampaigns(campaigns).map((data, position) => ({ id: data.id, position, published: data.published, data }));
  if (rows.length) {
    const { error } = await table().upsert(rows);
    if (error) throw new Error(error.message);
  }
  // Ids are letters, numbers and dashes only (cleanCampaigns), so they are safe inside the filter.
  const removed = rows.length ? table().delete().not("id", "in", `(${rows.map((row) => row.id).join(",")})`) : table().delete().neq("id", "");
  const { error } = await removed;
  if (error) throw new Error(error.message);
  return { count: rows.length };
}

export function campaignPath(campaign) {
  return `/open-campaigns/view/?id=${encodeURIComponent(campaign.id)}`;
}

export function formatDay(value) {
  if (!value) return "";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}
