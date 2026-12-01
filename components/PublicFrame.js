"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "../lib/googleAuth";
import { roleById } from "../lib/roles";
import { useRole } from "./RoleProvider";

// A link is [href, label]; a dropdown is [label, [[href, label], ...]].
const publicLinks = [
  ["/how-it-works", "How it works"],
  ["/for-creators", "Creators"],
  ["/for-brands", "Brands"],
  ["/artists", "Artists"],
  ["Services", [["/talent-management", "Talent Management"], ["/affiliate-marketing", "Affiliate Marketing"]]],
  ["/open-campaigns", "Campaigns"],
  ["/awards", "Awards"],
  ["/collaborations", "Our works"],
  ["/news", "News"],
  ["/about", "About"],
  ["/contact", "Contact"],
];

// One log-in for everyone. Staff who sign in on a public page (here or in the chat) go straight to their work pages.
function LogIn() {
  const router = useRouter();
  const { account, user, role } = useRole();
  const signedOut = useRef(false);
  useEffect(() => {
    if (account === null) signedOut.current = true;
    else if (account && signedOut.current) router.push(roleById(role).home);
  }, [account, role, router]);

  if (account) return <Link className="join" href={roleById(role).home}>My work</Link>;
  if (user && account === null) return <button className="ghost" type="button" onClick={signOut}>Log out</button>;
  return <Link className="join" href="/login">Log-In</Link>;
}

// The staff pages pass their own links and actions (components/Shell.js).
export function PublicFrame({ children, gate = false, links = publicLinks, actions = null }) {
  const pathname = (usePathname() || "").replace(/\/$/, "");
  const matches = (href) => pathname === href || pathname.startsWith(`${href}/`);
  const hrefs = links.flatMap(([first, second]) => (Array.isArray(second) ? second.map(([href]) => href) : [first]));
  // A longer link that also matches wins, so /payments is not lit on /payments/sheet.
  const current = (href) => (matches(href) && !hrefs.some((other) => other.length > href.length && matches(other)) ? "page" : undefined);
  return (
    <div className={gate ? "public gate" : actions ? "public work" : "public"}>
      <div className="sky" aria-hidden="true" />
      <header className="public-bar">
        <Link className="wordmark" href="/" aria-label="KYNX Influence Hub home">KYN<span>X</span> Influence Hub</Link>
        {gate ? null : (
          <nav className="public-nav" aria-label="Main">
            {links.map(([first, second]) => Array.isArray(second) ? (
              // Keyed by the page, so the dropdown closes after picking one of its links.
              <details key={`${first}-${pathname}`} className="nav-drop">
                <summary aria-current={second.some(([href]) => current(href)) ? "page" : undefined}>{first}</summary>
                <div className="nav-drop-menu">
                  {second.map(([href, label]) => <Link key={href} href={href} aria-current={current(href)}>{label}</Link>)}
                </div>
              </details>
            ) : (
              <Link key={first} href={first} aria-current={current(first)}>{second}</Link>
            ))}
          </nav>
        )}
        <div className="public-actions">
          {gate ? null : actions || <LogIn />}
        </div>
      </header>
      {children}
    </div>
  );
}
