"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

// Public by design: row-level security in supabase/schema.sql lets only staff read or write.
const url = "https://qbihptzuxlmzwsovjcrm.supabase.co";
const key = "sb_publishable_u2uqC63LFg6lYuQDmESsyQ_W2PhrogC";

export const supabase = createClient(url, key, { auth: { persistSession: true, storageKey: "kynx-supabase" } });

// The Supabase session made from the staff Google sign-in (lib/googleAuth.js), or null.
export function useStaffSession() {
  const [state, setState] = useState({ ready: false, session: null, error: "" });
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(({ data, error }) => live && setState({ ready: true, session: data.session, error: error?.message || "" }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => live && setState({ ready: true, session, error: "" }));
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}
