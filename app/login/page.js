"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { StaffGate } from "../../components/StaffGate";
import { useRole } from "../../components/RoleProvider";
import { roleById } from "../../lib/roles";

function ToWorkspace() {
  const router = useRouter();
  const { role } = useRole();
  useEffect(() => {
    router.replace(roleById(role).home);
  }, [role, router]);
  return null;
}

export default function LoginPage() {
  return (
    <StaffGate>
      <ToWorkspace />
    </StaffGate>
  );
}
