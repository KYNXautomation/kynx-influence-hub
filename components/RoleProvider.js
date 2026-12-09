"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { fresh, signOut, useGoogleUser } from "../lib/googleAuth";
import { supabase, useStaffSession } from "../lib/supabase";
import { creators } from "../lib/model";
import { roleById } from "../lib/roles";
import { talentManagers } from "../lib/talents";

const RoleContext = createContext(null);
const roleKey = "kynx-role";
const creatorKey = "kynx-role-creator";
const specialistKey = "kynx-role-specialist";
const managerKey = "kynx-role-talent-manager";

export function RoleProvider({ children }) {
  const [role, setRole] = useState("admin");
  // Only exclusive creators (those with a talent manager) have a creator view.
  const [creatorId, setCreatorId] = useState(() => creators.find((item) => item.manager).id);
  const [specialist, setSpecialist] = useState("all");
  const [talentManager, setTalentManager] = useState(talentManagers[0]);
  const [ready, setReady] = useState(false);
  const { user, ready: userReady } = useGoogleUser();
  const email = (user?.email || "").toLowerCase();
  const credential = user?.credential || "";
  const { ready: sessionReady, session } = useStaffSession();
  const sessionEmail = (session?.user?.email || "").toLowerCase();
  const [checked, setChecked] = useState({ email: "", member: null });
  const tried = useRef("");

  // The Google token opens a Supabase session; the staff table (edited on the Staff page) gives the role.
  useEffect(() => {
    if (!email || !sessionReady) return undefined;
    if (sessionEmail && sessionEmail !== email) {
      supabase.auth.signOut();
      return undefined;
    }
    if (!sessionEmail) {
      // The Supabase session ended and the Google token is too old to open a new one: sign in again.
      if (!fresh(user)) {
        signOut();
        return undefined;
      }
      if (tried.current === credential) return undefined;
      tried.current = credential;
      supabase.auth.signInWithIdToken({ provider: "google", token: credential }).then(({ error }) => {
        if (!error) return;
        console.error("Staff sign-in:", error.message);
        setChecked({ email, member: null });
      });
      return undefined;
    }
    let live = true;
    supabase
      .from("staff")
      .select("role, person")
      .eq("email", email)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error("Staff list:", error.message);
        if (live) setChecked({ email, member: data || null });
      });
    return () => {
      live = false;
    };
  }, [email, credential, sessionReady, sessionEmail, user]);

  // The signed-in staff entry, null when there is none, or undefined while it is being checked.
  const account = !userReady ? undefined : !email ? null : checked.email === email ? checked.member : undefined;

  useEffect(() => {
    try {
      const savedRole = localStorage.getItem(roleKey);
      const savedCreator = localStorage.getItem(creatorKey);
      const savedSpecialist = localStorage.getItem(specialistKey);
      if (roleById(savedRole).id === savedRole) setRole(savedRole);
      if (creators.some((creator) => creator.id === savedCreator && creator.manager)) setCreatorId(savedCreator);
      if (savedSpecialist) setSpecialist(savedSpecialist);
      const savedManager = localStorage.getItem(managerKey);
      if (talentManagers.includes(savedManager)) setTalentManager(savedManager);
    } catch {
      /* keep the operations side */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(roleKey, role);
    localStorage.setItem(creatorKey, creatorId);
    localStorage.setItem(specialistKey, specialist);
    localStorage.setItem(managerKey, talentManager);
  }, [ready, role, creatorId, specialist, talentManager]);

  const creator = creators.find((item) => item.id === creatorId) || creators.find((item) => item.manager);
  // Only admins switch sides. Everyone else gets the role and name on the staff list, whatever this browser saved.
  const fixed = account && account.role !== "admin" ? account : null;
  const view = {
    role: fixed?.role || role,
    specialist: (fixed?.role === "specialists" && fixed.person) || specialist,
    talentManager: (fixed?.role === "talents" && fixed.person) || talentManager,
  };
  return (
    <RoleContext.Provider value={{ ...view, account, user, setRole, creatorId, setCreatorId, creator, setSpecialist, setTalentManager }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const value = useContext(RoleContext);
  if (!value) throw new Error("useRole must be used inside RoleProvider");
  return value;
}
