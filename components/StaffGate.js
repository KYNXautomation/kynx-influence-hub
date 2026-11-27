"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicFrame } from "./PublicFrame";
import { GoogleButton, isStaff, signOut, useGoogleUser } from "../lib/googleAuth";

// Shows the workspace only to signed-in staff Google accounts.
export function StaffGate({ children }) {
  const { user, ready } = useGoogleUser();
  const [staff, setStaff] = useState(null);

  useEffect(() => {
    let live = true;
    setStaff(null);
    if (user) isStaff(user.email).then((ok) => live && setStaff(ok));
    return () => {
      live = false;
    };
  }, [user]);

  if (user && staff) return children;
  if (!ready || (user && staff === null)) return null;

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
