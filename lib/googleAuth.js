"use client";

import { useEffect, useRef, useState } from "react";
import { staff } from "./staff";
import { supabase } from "./supabase";

// OAuth 2.0 Web client ID from Google Cloud (APIs & Services > Credentials). Public by design.
export const googleClientId = "";

// shortcut: this gate runs in the browser; it hides the workspace but cannot protect data served to the page. Workspace data must stay in each browser (as now) until there is a server.

const storageKey = "kynx-google";
const changed = "kynx-google-change";

function decode(credential) {
  const part = credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  const json = decodeURIComponent(atob(part).split("").map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`).join(""));
  return JSON.parse(json);
}

function read() {
  try {
    const user = JSON.parse(localStorage.getItem(storageKey) || "null");
    return user && user.exp * 1000 > Date.now() + 60_000 ? user : null;
  } catch {
    return null;
  }
}

function save(user) {
  try {
    if (user) localStorage.setItem(storageKey, JSON.stringify(user));
    else localStorage.removeItem(storageKey);
  } catch {
    /* private mode: the sign-in lasts for this page only */
  }
  window.dispatchEvent(new Event(changed));
}

export function signOut() {
  window.google?.accounts?.id?.disableAutoSelect();
  supabase.auth.signOut();
  save(null);
}

async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The staff entry ({ role, person }) for a Google address, or null when it is not on the list.
export async function findStaff(email) {
  const hash = await sha256(email.trim().toLowerCase());
  return staff.find((member) => member.hash === hash) || null;
}

// The signed-in Google account ({ email, name, picture, credential, exp }), or null once the 1-hour token expires.
export function useGoogleUser() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => setUser(read());
    sync();
    setReady(true);
    window.addEventListener(changed, sync);
    window.addEventListener("storage", sync);
    const timer = setInterval(sync, 60_000);
    return () => {
      window.removeEventListener(changed, sync);
      window.removeEventListener("storage", sync);
      clearInterval(timer);
    };
  }, []);
  return { user, ready };
}

let scriptPromise;
function loadScript() {
  scriptPromise ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Google sign-in did not load."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

// Google's own "Sign in with Google" button.
export function GoogleButton({ text = "signin_with" }) {
  const ref = useRef(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!googleClientId) {
      setError("Google sign-in is not set up yet.");
      return;
    }
    let live = true;
    loadScript()
      .then(() => {
        if (!live || !ref.current) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: ({ credential }) => {
            const { email, name, picture, exp, email_verified: verified } = decode(credential);
            if (!verified) {
              setError("Use a Google account with a verified email.");
              return;
            }
            save({ email, name, picture, exp, credential });
            // The same Google token opens the creator database; work pages without it still run if this fails.
            supabase.auth.signInWithIdToken({ provider: "google", token: credential }).then(({ error }) => error && console.error("Creator database sign-in:", error.message));
          },
        });
        window.google.accounts.id.renderButton(ref.current, { theme: "outline", size: "large", shape: "pill", text });
      })
      .catch((reason) => live && setError(reason.message));
    return () => {
      live = false;
    };
  }, [text]);
  return (
    <div className="google-button">
      <div ref={ref} />
      {error ? <p className="meta" role="alert">{error}</p> : null}
    </div>
  );
}
