// Run: node lib/staff.check.mjs
import assert from "node:assert";
import { allows, navFor, roleById, staffRoles } from "./roles.js";

// The staff list itself lives in Supabase (supabase/schema.sql); these check the roles it may hold.
for (const role of staffRoles) assert.equal(roleById(role).id, role, `unknown role: ${role}`);
assert(!staffRoles.includes("brands") && !staffRoles.includes("creators"));

for (const role of ["admin", "finance", "talents", "specialists"]) {
  for (const [path] of navFor(role).flatMap((link) => (Array.isArray(link[1]) ? link[1] : [link]))) assert(allows(role, path), `${role} cannot open ${path}`);
  if (role === "admin") continue;
  assert(!allows(role, "/workspace/automations"), `${role} can open Automations`);
  assert(!allows(role, "/workspace/staff"), `${role} can open the Staff page`);
  assert(!allows(role, "/roster"), `${role} can open the artist editor`);
}
assert(!allows("talents", "/payments") && !allows("specialists", "/payments") && !allows("finance", "/talents"));
for (const role of ["admin", "specialists", "finance", "talents"]) {
  assert(allows(role, "/crm") && allows(role, "/crm/view") && allows(role, "/crm/lists"), `${role} cannot open the creator database`);
  assert(navFor(role).some((link) => link[0] === "/crm"), `${role} has no Creator database link`);
}
assert(!allows("brands", "/crm") && !allows("creators", "/crm"));
console.log("staff checks: all passed");
