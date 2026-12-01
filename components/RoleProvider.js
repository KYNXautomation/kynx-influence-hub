"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { findStaff, useGoogleUser } from "../lib/googleAuth";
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
  const [creatorId, setCreatorId] = useState("c03");
  const [specialist, setSpecialist] = useState("all");
  const [talentManager, setTalentManager] = useState(talentManagers[0]);
  const [ready, setReady] = useState(false);
  const { user, ready: userReady } = useGoogleUser();
  const email = user?.email || "";
  const [checked, setChecked] = useState({ email: "", member: null });

  useEffect(() => {
    if (!email) return undefined;
    let live = true;
    findStaff(email).then((member) => live && setChecked({ email, member }));
    return () => {
      live = false;
    };
  }, [email]);

  // The signed-in staff entry, null when there is none, or undefined while it is being checked.
  const account = !userReady ? undefined : !email ? null : checked.email === email ? checked.member : undefined;

  useEffect(() => {
    try {
      const savedRole = localStorage.getItem(roleKey);
      const savedCreator = localStorage.getItem(creatorKey);
      const savedSpecialist = localStorage.getItem(specialistKey);
      if (roleById(savedRole).id === savedRole) setRole(savedRole);
      if (creators.some((creator) => creator.id === savedCreator)) setCreatorId(savedCreator);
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

  const creator = creators.find((item) => item.id === creatorId) || creators[2];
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
