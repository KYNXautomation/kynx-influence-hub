"use client";

import { useEffect, useState } from "react";

// The "KYNX website campaigns" n8n workflow (n8n/apply-campaigns.mjs).
const base = "https://kynx.app.n8n.cloud/webhook";
const listUrl = `${base}/kynx-campaigns`;
const saveUrl = `${base}/kynx-campaigns-save`;

// Published campaigns for visitors. state: "loading" | "ready" | "error".
export function useOpenCampaigns() {
  const [campaigns, setCampaigns] = useState([]);
  const [state, setState] = useState("loading");
  useEffect(() => {
    let live = true;
    fetch(listUrl)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((data) => {
        if (!live) return;
        setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
        setState("ready");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, []);
  return { campaigns, state };
}

async function staffCall(idToken, body) {
  const response = await fetch(saveUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, ...body }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error || `The save service answered ${response.status}.`);
  return data;
}

// Staff only: every campaign, drafts included.
export const loadAllCampaigns = (idToken) => staffCall(idToken, { action: "load" });
export const saveCampaigns = (idToken, campaigns) => staffCall(idToken, { campaigns });

export function campaignPath(campaign) {
  return `/open-campaigns/view/?id=${encodeURIComponent(campaign.id)}`;
}

export function formatDay(value) {
  if (!value) return "";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}
