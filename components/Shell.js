"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HeroGlow } from "./HeroGlow";
import { PublicFooter } from "./PublicFooter";
import { PublicFrame } from "./PublicFrame";
import { Avatar } from "./Avatar";
import { useRole } from "./RoleProvider";
import { creators } from "../lib/model";
import { allows, navFor, roleById, roles, specialists } from "../lib/roles";
import { talentManagers } from "../lib/talents";
import { StaffGate } from "./StaffGate";
import { signOut } from "../lib/googleAuth";

export function Shell({ children }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { account, user, role, setRole, creator, creatorId, setCreatorId, specialist, setSpecialist, talentManager, setTalentManager } = useRole();
  const current = roleById(role);
  const allowed = allows(role, pathname);
  const profileName = role === "creators" ? creator.name : role === "specialists" && specialist !== "all" ? specialist : role === "talents" ? talentManager : current.label;

  useEffect(() => {
    if (account && !allowed) router.replace(current.home);
  }, [account, allowed, current.home, router]);

  function chooseRole(next) {
    setRole(next);
    router.push(roleById(next).home);
  }

  const actions = (
    <>
      {account?.role === "admin" ? (
        <label>
          Side
          <select value={role} onChange={(event) => chooseRole(event.target.value)}>
            {roles.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      ) : null}
      {role === "creators" ? (
        <label>
          Profile
          <select value={creatorId} onChange={(event) => setCreatorId(event.target.value)}>
            {creators.filter((item) => item.manager).map((item) => <option key={item.id} value={item.id}>{item.handle ? `@${item.handle}` : item.name}</option>)}
          </select>
        </label>
      ) : null}
      {role === "specialists" && !account?.person ? (
        <label>
          PIC
          <select value={specialist} onChange={(event) => setSpecialist(event.target.value)}>
            <option value="all">All specialists</option>
            {specialists.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      ) : null}
      {role === "talents" && !account?.person ? (
        <label>
          Manager
          <select value={talentManager} onChange={(event) => setTalentManager(event.target.value)}>
            {talentManagers.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      ) : null}
      <div className="profile-card">
        <Avatar name={profileName} />
        <span>
          <strong>{profileName}</strong>
          <small>{user?.email}</small>
        </span>
      </div>
      <button className="ghost" type="button" onClick={() => { signOut(); router.push("/"); }}>Log out</button>
    </>
  );

  return (
    <StaffGate>
      <PublicFrame links={navFor(role)} actions={actions}>
        <main className="main">
          <HeroGlow paintings={false} />
          {role === "brands" ? <p className="tagline">Structured Influence. Scalable Impact.</p> : null}
          {allowed ? children : (
            <header className="page-head">
              <p className="eyebrow">{current.label}</p>
              <h1>Opening {current.label.toLowerCase()}.</h1>
            </header>
          )}
        </main>
        <PublicFooter />
      </PublicFrame>
    </StaffGate>
  );
}
