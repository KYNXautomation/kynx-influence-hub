// Run: node lib/staff.check.mjs
import assert from "node:assert";
import { allows, navFor, roleById, specialists } from "./roles.js";
import { adminHashes, staff, staffHashes } from "./staff.js";

assert.equal(new Set(staffHashes).size, staff.length, "an account is listed twice");
for (const { hash, role, person } of staff) {
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(roleById(role).id, role, `unknown role: ${role}`);
  if (role === "specialists" && person) assert(specialists.includes(person), `${person} is not a specialist`);
}
assert(adminHashes.length > 0 && adminHashes.every((hash) => staffHashes.includes(hash)));

for (const role of ["admin", "finance", "talents", "specialists"]) {
  for (const [path] of navFor(role).flatMap((link) => (Array.isArray(link[1]) ? link[1] : [link]))) assert(allows(role, path), `${role} cannot open ${path}`);
  if (role === "admin") continue;
  assert(!allows(role, "/workspace/automations"), `${role} can open Automations`);
  assert(!allows(role, "/roster"), `${role} can open the artist editor`);
}
assert(!allows("talents", "/payments") && !allows("specialists", "/payments") && !allows("finance", "/talents"));
for (const role of ["admin", "specialists", "finance", "talents"]) {
  assert(allows(role, "/crm") && allows(role, "/crm/view") && allows(role, "/crm/lists"), `${role} cannot open the creator database`);
  assert(navFor(role).some((link) => link[0] === "/crm"), `${role} has no Creator database link`);
}
assert(!allows("brands", "/crm") && !allows("creators", "/crm"));
console.log("staff.js: all checks passed");
