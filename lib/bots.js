// Where the KYNX bots run (the office, the team, the chat). Change this one line if the address changes, for example to a kynxbots.com domain.
export const BOTS_URL = "https://humble-respect-production-b038032c.up.railway.app";

// The workspace address the office links back to ("← KYNX Hub"). Needs the browser, so it is read when used.
export const hubUrl = () => `${window.location.origin}/kynx-influence-hub/workspace/`;
