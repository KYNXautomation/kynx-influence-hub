// Where the KYNX bots run (the office, the team, the chat). Change this one line if the address changes, for example to a kynxbots.com domain.
export const BOTS_URL = "https://humble-respect-production-b038032c.up.railway.app";

// The public view of the office (no data, nothing to change). It is safe to show inside a page; signing in happens on the bots' own address.
export const BOTS_OFFICE_EMBED = `${BOTS_URL}/office?public=1&embed=1`;
