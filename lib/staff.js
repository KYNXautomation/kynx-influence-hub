// SHA-256 of each staff Google address, lowercased, so the addresses are not published in this public repo.
// Add one with: node -e "console.log(require('crypto').createHash('sha256').update('name@gmail.com'.toLowerCase()).digest('hex'))"
// Used by the workspace sign-in (lib/googleAuth.js) and by n8n when staff save campaigns (n8n/apply-campaigns.mjs).
export const staffHashes = [];
// Admins who can use the Automations page. Make each hash the same way; add admins to staffHashes too.
// n8n enforces this list, so run n8n/apply-admin.mjs after changing it.
export const adminHashes = [];
