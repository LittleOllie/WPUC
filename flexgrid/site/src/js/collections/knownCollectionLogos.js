/**
 * Local collection logos (served from flexgrid site assets).
 */

const BASE = "src/assets/collections";

/** @type {Record<string, string>} id → path under site root */
export const KNOWN_COLLECTION_LOGOS = {
  ddg: `${BASE}/ddg.webp`,
  quirkies: `${BASE}/quirkies.webp`,
  quirklings: `${BASE}/quirklings.webp`,
  ogenies: `${BASE}/ogenies.webp`,
  longlost: `${BASE}/long-lost.webp`,
  spaceriders: `${BASE}/space-riders.webp`,
  killabears: `${BASE}/killabears.webp`,
  akcb: `${BASE}/akcb.webp`,
  cots: `${BASE}/cots.webp`,
  ghostlabs: `${BASE}/ghostlabs.webp`,
  ltt: `${BASE}/ltt.webp`,
  bearish: `${BASE}/bearish.webp`,
  rugdollz: `${BASE}/rugdollz.webp`,
  squigz: `${BASE}/squigz.webp`,
  inx: `${BASE}/inx.webp`,
};

/** @param {string} id */
export function knownCollectionLogoUrl(id) {
  const key = String(id || "").trim().toLowerCase();
  return KNOWN_COLLECTION_LOGOS[key] || null;
}