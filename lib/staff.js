// Each staff Google account: the SHA-256 of its lowercased address (so addresses are not published in this public repo) and its role.
// Make a hash with: node -e "console.log(require('crypto').createHash('sha256').update('name@gmail.com'.toLowerCase()).digest('hex'))"
// role is an id from lib/roles.js. Only admins can switch sides. person opens that talent manager's or specialist's own list; without it they can pick.
// Used by the workspace sign-in (components/RoleProvider.js) and by n8n, which enforces it when staff save campaigns or admins use Automations.
// Run n8n/apply-campaigns.mjs after changing this list, and n8n/apply-admin.mjs after changing an admin.
export const staff = [
  { hash: "9affb18cc8ba373abb120e01c4af071d487a19275001f0616bc472223237d607", role: "admin" },
  { hash: "2f53ea7567e78d25f7d9158beab9f41522e337ac0c9bdfdef4743caf021c7b81", role: "admin" },
  { hash: "ab5bab30779de3f5855ccda2164adbbc1d38f0f046ee7c58cb19f96e031d793c", role: "admin" },
  { hash: "5fe7a4ee63ca11996e1899e9d44807bb936f021cf49a13058d9f6585ad72b218", role: "finance" },
  { hash: "9ae63810ad1201ba8f2b4a4f80fe2b91344db284392e46a209ac9496b57d8c72", role: "finance" },
  { hash: "ffc0be04af44104c513e31170a747effebbee6fbac20416a050a74c238a8e12d", role: "finance" },
  { hash: "9b1ed842e96cb9d70c5d1b3fbb07ae322684fa5f0e3b2dc3e80068beb80b0009", role: "finance" },
  { hash: "09643f55f3d3ce90b7405425a21a37e734531fe7ac9f47be0698a7632a5feebb", role: "talents", person: "Cyrus" },
  { hash: "d88126178a77252dcd494d1fbab7cc1a408bed0071586907ba53536dfd8dda60", role: "talents", person: "Maxine" },
  { hash: "88195db374b26658071eae3462353e760f26a66d3067832b0fc0ddfc9a93e5a7", role: "talents", person: "Andrea" },
  { hash: "a517a514d6f90b346c5134d9f3dd78761afc0bd291444f4464b11eaba9984aa1", role: "specialists", person: "Nisha" },
  { hash: "c2a4831d4bcde38d5a86e0f84feea490075d875406e63b4623af98eae5991ce1", role: "specialists", person: "Daneca" },
  { hash: "73ba19f62c756b95c7836cdb50e4fef1d0aed3df3c9d9464c0c51b511e094a72", role: "specialists", person: "Annie" },
  { hash: "75bcecdc110252c9fa1a6d490cabe86a1d6e9bcac551fdb459a47e629d2c3667", role: "specialists", person: "Angel" },
  { hash: "47e6f016a6f8d59bfea64494dae01935085a66a9acdd05485879cd9ff6ba3630", role: "specialists" },
  { hash: "769ecf580994366ec9ba52359d19694b079be12c6edf2245019518d9ee5a7a4b", role: "specialists" },
];

export const staffHashes = staff.map((member) => member.hash);
export const adminHashes = staff.filter((member) => member.role === "admin").map((member) => member.hash);
