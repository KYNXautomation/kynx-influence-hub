"use client";

import Link from "next/link";
import { PublicFrame } from "./PublicFrame";
import { useRole } from "./RoleProvider";
import { GoogleButton, signOut } from "../lib/googleAuth";

export function LogInCard({ refused = "" }) {
  return (
    <PublicFrame gate>
      <main className="gate-main">
        <section className="gate-card">
          <Link className="text-link" href="/">← Back to Kynx</Link>
          <h1>{refused ? "This page is for KYNX staff." : "Log in"}</h1>
          {refused ? (
            <>
              <p className="lede">You are signed in as {refused}. Ask an admin to add this address, or use your staff Google account.</p>
              <button className="ghost" type="button" onClick={signOut}>Use another account</button>
            </>
          ) : (
            <>
              <p className="lede">Continue with your Google account.</p>
              <GoogleButton />
            </>
          )}
        </section>
      </main>
    </PublicFrame>
  );
}

// Shows the staff pages only to signed-in staff Google accounts.
export function StaffGate({ children }) {
  const { user, account } = useRole();
  if (account) return children;
  if (account === undefined) return null;
  return <LogInCard refused={user?.email} />;
}
