import { campaignIds, recordIds } from "./model";

// The site is served at the root of kynxinfluencehub.com (public/CNAME). Use "/<repo>" here and in next.config.mjs to go back to a github.io sub-path.
export const basePath = "";

export function creatorPath(id) {
  return recordIds().includes(id) ? `/creators/${id}` : `/creators/?record=${encodeURIComponent(id)}`;
}

export function campaignPath(id) {
  return campaignIds().includes(id) ? `/campaigns/${id}` : `/campaigns/?open=${encodeURIComponent(id)}`;
}

export function href(path) {
  const [pathname, query] = path.split("?");
  const slashed = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return `${basePath}${slashed}${query ? `?${query}` : ""}`;
}
