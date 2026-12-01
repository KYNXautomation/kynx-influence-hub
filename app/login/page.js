"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogInCard } from "../../components/StaffGate";
import { useRole } from "../../components/RoleProvider";
import { roleById } from "../../lib/roles";

// Staff go to their work pages; anyone else goes back to the website, signed in.
export default function LoginPage() {
  const router = useRouter();
  const { account, user, role } = useRole();
  useEffect(() => {
    if (account) router.replace(roleById(role).home);
    else if (account === null && user) router.replace("/");
  }, [account, user, role, router]);
  return account === null && !user ? <LogInCard /> : null;
}
