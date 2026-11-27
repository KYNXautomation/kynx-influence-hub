// Public campaigns: the shape staff may save. Runs in the browser before saving and again in n8n
// (n8n/apply-campaigns.mjs copies this function into the save step), so keep it plain JavaScript.
export const platformOptions = ["TikTok", "Instagram", "Facebook"];

export function cleanCampaigns(input) {
  const platforms = ["TikTok", "Instagram", "Facebook"];
  const text = (value, max) => String(value ?? "").trim().slice(0, max);
  const lines = (value) => (Array.isArray(value) ? value : String(value ?? "").split("\n")).map((line) => text(line, 200)).filter(Boolean).slice(0, 12);
  const date = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? "")) ? String(value) : "");
  if (!Array.isArray(input)) throw new Error("Campaigns must be a list.");
  if (input.length > 24) throw new Error("Keep it to 24 campaigns or fewer.");
  const seen = new Set();
  return input.map((raw, index) => {
    const name = `Campaign ${index + 1}`;
    const id = text(raw?.id, 40);
    if (!/^[a-z0-9-]+$/.test(id) || seen.has(id)) throw new Error(`${name}: needs a unique id (letters, numbers, dashes).`);
    seen.add(id);
    const title = text(raw.title, 120);
    if (!title) throw new Error(`${name}: needs a title.`);
    const poster = String(raw.poster ?? "").trim();
    const posterOk = poster === "" || (/^https:\/\/\S+$/.test(poster) && poster.length <= 600) || (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(poster) && poster.length <= 400000);
    if (!posterOk) throw new Error(`${title}: the poster must be an uploaded image or an https:// link.`);
    const minFollowers = Math.max(0, Math.round(Number(raw.minFollowers) || 0));
    return {
      id,
      title,
      brand: text(raw.brand, 80),
      poster,
      summary: text(raw.summary, 600),
      published: raw.published === true,
      platforms: (Array.isArray(raw.platforms) ? raw.platforms : []).filter((item) => platforms.includes(item)),
      niche: text(raw.niche, 80),
      minFollowers,
      location: text(raw.location, 80),
      deliverables: lines(raw.deliverables),
      applyBy: date(raw.applyBy),
      postFrom: date(raw.postFrom),
      postTo: date(raw.postTo),
      fee: text(raw.fee, 120),
    };
  });
}
