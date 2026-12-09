"use client";

import { Workspace } from "../../../components/Workspace";
import { useRole } from "../../../components/RoleProvider";
import { BOTS_OFFICE_EMBED, BOTS_URL } from "../../../lib/bots";

// The KYNX bots: they send the MOAs and billing statements, read the KOLs' replies, run the sign-up forms and answer in chat.
export default function AutomationsPage() {
  const { account } = useRole();
  return (
    <Workspace active="/workspace/automations">
      <header className="page-head">
        <p className="eyebrow">Admin</p>
        <h1>Automations</h1>
        <p className="lede">The KYNX bots send MOAs and billing statements, file the signed copies, run the sign-up forms and handle KOL emails. Click a bot in the office to chat with it.</p>
      </header>
      {account?.role === "admin" ? (
        <section className="bots-card">
          <div className="button-row bots-actions">
            <a className="apply" href={`${BOTS_URL}/office`} target="_blank" rel="noopener noreferrer">Open the bots (sign in with Google)</a>
            <a className="text-link" href={`${BOTS_URL}/team`} target="_blank" rel="noopener noreferrer">Team</a>
            <a className="text-link" href={`${BOTS_URL}/needs`} target="_blank" rel="noopener noreferrer">Needs you</a>
            <a className="text-link" href={`${BOTS_URL}/forms`} target="_blank" rel="noopener noreferrer">Forms</a>
          </div>
          <iframe className="bots-frame" src={BOTS_OFFICE_EMBED} title="The KYNX bots' office" loading="lazy" allow="clipboard-write" />
          <p className="bots-note">This is a live view of the office. To chat with a bot or change anything, open the bots and sign in with Google. It opens in a new tab.</p>
        </section>
      ) : (
        <p className="empty">Only admins can open the automations.</p>
      )}
    </Workspace>
  );
}
