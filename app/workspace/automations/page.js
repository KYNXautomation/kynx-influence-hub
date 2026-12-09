"use client";

import { useEffect, useRef, useState } from "react";
import { Workspace } from "../../../components/Workspace";
import { useRole } from "../../../components/RoleProvider";
import { fresh, GoogleButton, useGoogleUser } from "../../../lib/googleAuth";
import { BOTS_URL, hubUrl } from "../../../lib/bots";

// Automations is the KYNX bots' office. The site is already signed in with Google, so this page hands that sign-in to the bots
// (a form POST in this tab) and the office opens, no second sign-in. Going back here from the office does not bounce you forward again.
export default function AutomationsPage() {
  const { account } = useRole();
  const { user, ready } = useGoogleUser();
  const form = useRef(null);
  const [note, setNote] = useState("Opening the bots…");
  const [hub, setHub] = useState("");
  const admin = account?.role === "admin";

  useEffect(() => setHub(hubUrl()), []);
  useEffect(() => {
    if (!ready || !admin || !hub) return;
    // The bots need a Google token under an hour old; the site itself stays signed in longer.
    if (!fresh(user)) { setNote("Confirm your Google account to open the bots."); return; }
    const back = performance.getEntriesByType("navigation")[0]?.type === "back_forward";
    if (back) { setNote("You came back from the bots."); return; }
    form.current?.submit();
  }, [ready, admin, user, hub]);

  return (
    <Workspace active="/workspace/automations">
      {account === undefined ? null : !admin ? (
        <p className="empty">Only admins can open the automations.</p>
      ) : (
        <form ref={form} method="post" action={`${BOTS_URL}/auth/site`} className="bots-open">
          <input type="hidden" name="credential" value={user?.credential || ""} />
          <input type="hidden" name="next" value="/office" />
          <input type="hidden" name="back" value={hub} />
          <p>{note}</p>
          {fresh(user) ? <button className="apply" type="submit">Open the KYNX bots</button> : <GoogleButton text="continue_with" />}
        </form>
      )}
    </Workspace>
  );
}
