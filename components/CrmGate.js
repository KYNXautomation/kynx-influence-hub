"use client";

import { useEffect, useState } from "react";
import { Workspace } from "./Workspace";
import { supabase, useStaffSession } from "../lib/supabase";

// Opens the creator database only for a Supabase session whose Google address is on the staff table.
export function CrmGate({ active = "/crm", children }) {
  const { ready, session } = useStaffSession();
  const [staff, setStaff] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return setStaff(null);
    let live = true;
    supabase.rpc("is_staff").then(({ data, error: failure }) => {
      if (!live) return;
      setError(failure ? failure.message : "");
      setStaff(!failure && data === true);
    });
    return () => {
      live = false;
    };
  }, [session]);

  let body = null;
  if (!ready || (session && staff === null)) body = <p className="empty">Loading creators…</p>;
  else if (!session) body = <p className="empty">Sign in with your KYNX Google account to see the creator database.</p>;
  else if (error) body = <p className="notice">Could not reach the creator database: {error}</p>;
  else if (!staff) body = <p className="empty">This account is not on the KYNX staff list.</p>;
  return <Workspace active={active}>{body || children}</Workspace>;
}
