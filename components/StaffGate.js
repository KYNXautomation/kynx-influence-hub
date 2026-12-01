"use client";

import Link from "next/link";
import { PublicFrame } from "./PublicFrame";
import { useRole } from "./RoleProvider";
import { GoogleButton, signOut } from "../lib/googleAuth";

// Shows the workspace only to signed-in staff Google accounts.
export function StaffGate({ children }) {
  const { user, account } = useRole();

  if (account) return children;
  if (account === undefined) return null;

  return (
    <PublicFrame gate>
      <main className="gate-main">
        <section className="gate-card">
          <Link className="text-link" href="/">← Back to Kynx</Link>
          <p className="eyebrow">Staff</p>
          <h1>{user ? "This account is not on the staff list." : "Log in to the workspace."}</h1>
          {user ? (
            <>
              <p className="lede">You are signed in as {user.email}. Ask an admin to add this address, or use your staff Google account.</p>
              <button className="ghost" type="button" onClick={signOut}>Use another account</button>
            </>
          ) : (
            <>
              <p className="lede">Sign in with the Google account KYNX has on its staff list.</p>
              <GoogleButton />
            </>
          )}
        </section>
      </main>
    </PublicFrame>
  );
}
