export const roles = [
  { id: "admin", label: "Admin", detail: "KYNX approval, the live tracker, and campaign money. One approver clears a nomination onto the client sheet.", home: "/workspace" },
  { id: "specialists", label: "Specialist / PIC", detail: "You own your creators from the pitch through the post. One creator, one PIC.", home: "/creators" },
  { id: "finance", label: "Finance", detail: "Brand payment, creator cost on the tracker, boosting, and VAT. A rate counts after the three gates.", home: "/payments" },
  { id: "talents", label: "Talent manager", detail: "Your talents: contracts, availability, rate cards, and the campaigns they are on.", home: "/talents" },
  { id: "creators", label: "Exclusive creators", detail: "Your ongoing campaigns: what to post, by when, and where each one stands.", home: "/workspace" },
];

// Specialists who can be a PIC.
export const specialists = ["Annie", "Nisha", "Daneca", "Angel"];

// Roles an admin can give a staff Google account on the Staff page.
export const staffRoles = ["admin", "finance", "talents", "specialists"];

export function roleById(id) {
  return roles.find((role) => role.id === id) || roles[0];
}

// The campaign posters every staff member can add. Labelled "Campaigns": the old internal Campaigns link was the same list of work.
const publicCampaigns = ["/workspace/open-campaigns", "Campaigns"];

// Every KYNX creator, past and pitched (Supabase). All staff except exclusive creators.
const creatorDatabase = ["/crm", "Creator database"];

// A link is [href, label]; a dropdown is [label, [[href, label], ...]].
export function navFor(role) {
  if (role === "specialists") return [publicCampaigns, ["/creators", "Creators"], creatorDatabase, ["/reviews", "Reviews"]];
  if (role === "finance") return [["/payments", "Payments"], ["/payments/sheet", "Payment sheet"], ["/payments/revenue", "Revenue tracker"], ["/impact", "Generated views"], publicCampaigns, creatorDatabase];
  if (role === "talents") return [["/talents", "Exclusive creators"], ["/talents/kynx", "Campaigns by creator"], publicCampaigns, creatorDatabase];
  if (role === "creators") return [["/workspace", "My campaigns"]];
  return [
    ["/workspace", "Overview"],
    publicCampaigns,
    creatorDatabase,
    ["/reviews", "Reviews"],
    ["Exclusive creators", [["/talents", "Management"], ["/talents/kynx", "Campaigns by creator"], ["/roster", "Website profiles"]]],
    ["Finance", [["/payments", "Payments"], ["/payments/sheet", "Payment sheet"], ["/payments/revenue", "Revenue tracker"], ["/impact", "Generated views"]]],
    ["/workspace/collaborations", "Collaborations"],
    ["/workspace/automations", "Automations"],
    ["/workspace/staff", "Staff"],
  ];
}

const brandPages = ["/services", "/about", "/works", "/contact"];

export function allows(role, path) {
  const current = (path || "/").replace(/\/$/, "") || "/";
  if (brandPages.some((page) => current === page || current.startsWith(`${page}/`))) return false;
  if (role === "admin") return true;
  const roots = {
    specialists: ["/campaigns", "/creators", "/reviews", publicCampaigns[0], creatorDatabase[0]],
    finance: ["/payments", "/campaigns", "/impact", "/creators", publicCampaigns[0], creatorDatabase[0]],
    creators: ["/creators"],
    talents: ["/talents", "/campaigns", publicCampaigns[0], creatorDatabase[0]],
  };
  if (current === "/" || current === "/workspace" || current === "/login" || current.startsWith("/login/") || current === "/signup" || current.startsWith("/signup/")) return true;
  return (roots[role] || []).some((root) => current === root || current.startsWith(`${root}/`));
}

export function canSeeRecord(role, record, { creatorId, specialist }) {
  if (!record) return false;
  if (role === "creators") return record.creatorId === creatorId;
  if (role === "specialists" && specialist !== "all") return record.owner === specialist;
  return true;
}
