/**
 * Curated collections for scoped wallet loads (fewer API pages than full-wallet scan).
 * Chains: eth by default; expand as verified.
 */

import { knownCollectionLogoUrl } from "./knownCollectionLogos.js";

/** @typedef {{ id: string, name: string, chain: string, contract: string, aliases?: string[], logo?: string|null }} KnownCollection */

/** @type {KnownCollection[]} */
export const KNOWN_COLLECTIONS = [
  {
    id: "ddg",
    name: "Drop Ded Gorgez",
    chain: "eth",
    contract: "0x9c51a3cb5094b26aa1dcb380f3dc7e1a7c681c2d",
    aliases: ["gorgez", "drop dead", "dropded", "ded gorgez", "ddg"],
  },
  {
    id: "quirkies",
    name: "Quirkies",
    chain: "eth",
    contract: "0xd4b7d9bb20fa20ddada9ecef8a7355ca983cccb1",
    aliases: ["quirkie", "quirky"],
  },
  {
    id: "quirklings",
    name: "Quirklings",
    chain: "eth",
    contract: "0x8f1b132e9fd2b9a2b210baa186bf1ae650adf7ac",
    aliases: ["quirkling"],
  },
  {
    id: "ogenies",
    name: "OGenies",
    chain: "eth",
    contract: "0x5b12e009e1b5f14b1e8f3a3b9fb3ca165702dcbd",
    aliases: ["ogenie", "og genies"],
  },
  {
    id: "longlost",
    name: "The Long Lost",
    chain: "eth",
    contract: "0x1347a97789cd3aa0b11433e8117f55ab640a0451",
    aliases: ["long lost", "tll"],
  },
  {
    id: "spaceriders",
    name: "Space Riders",
    chain: "eth",
    contract: "0xc9d198089d6c31d0ca5cc5b92c97a57a97bbfde2",
    aliases: ["space riders", "sr"],
  },
  {
    id: "killabears",
    name: "Killabears",
    chain: "eth",
    contract: "0xc99c679c50033bbc5321eb88752e89a93e9e83c5",
    aliases: ["killa bears", "kb"],
  },
  {
    id: "akcb",
    name: "A Kid Called Beast",
    chain: "eth",
    contract: "0x77372a4cc66063575b05b44481f059be356964a4",
    aliases: ["akcb", "kid called beast", "beast"],
  },
  {
    id: "cots",
    name: "Call of the Stars",
    chain: "eth",
    contract: "0x11ad9906f148c6b452f9617b350ce5c98660ab1c",
    aliases: ["call of the stars", "stars"],
  },
  {
    id: "ghostlabs",
    name: "Ghost Labs",
    chain: "eth",
    contract: "0x375dfbe7ebdf082276fc0cb9447932dc1bb6e306",
    aliases: ["ghost lab", "ghosts"],
  },
  {
    id: "ltt",
    name: "Less Than Three",
    chain: "eth",
    contract: "0x4ef6f6a7ee7d1cf7f1f7bfad2ba56baab868de48",
    aliases: ["less than three", "<3", "ltt"],
  },
  {
    id: "bearish",
    name: "BEARISH",
    chain: "eth",
    contract: "0xbea2154925227028a3323b4d83e5fa24c1973510",
    aliases: ["bearish", "bearish bears", "bears"],
  },
  {
    id: "rugdollz",
    name: "RugDollz",
    chain: "eth",
    contract: "0x291ac379af66e25bd8488b3154f076b27b9f9e36",
    aliases: ["rugdollz", "rug dollz", "officialrugdollz", "rug dolls"],
  },
  {
    id: "squigz",
    name: "Squigz",
    chain: "eth",
    contract: "0x8c9a02c0585200c4c65608df6b8def543d33792a",
    aliases: ["squig", "squigs"],
  },
  {
    id: "inx",
    name: "INX",
    chain: "eth",
    contract: "0x1dafd82031eff6863adf3a25907310faee72ca5f",
    aliases: ["inx"],
  },
];

function norm(s) {
  return String(s || "")
    .trim()
    .toLowerCase();
}

/** @param {string} chain */
export function knownCollectionsForChain(chain) {
  const c = norm(chain);
  return KNOWN_COLLECTIONS.filter((k) => norm(k.chain) === c);
}

/** @param {string} chain @param {string} query */
/** Logo path for curated directory (local asset when available). */
export function logoForKnownCollection(item) {
  if (!item) return null;
  if (typeof item === "string") return knownCollectionLogoUrl(item);
  return item.logo || knownCollectionLogoUrl(item.id);
}

export function searchKnownCollections(chain, query) {
  const q = norm(query);
  const list = knownCollectionsForChain(chain);
  if (!q) return list;
  const out = [];
  for (const item of list) {
    const blob = [item.name, item.contract, ...(item.aliases || [])].join(" ").toLowerCase();
    if (blob.includes(q) || item.contract.toLowerCase().includes(q)) out.push(item);
    if (out.length >= 16) break;
  }
  return out;
}

export function isValidEvmContract(addr) {
  return /^0x[a-f0-9]{40}$/i.test(String(addr || "").trim());
}