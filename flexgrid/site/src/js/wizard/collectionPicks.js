/**
 * Chain-aware collection pick identities for Paste → Pick → Flex.
 */

import {
  KNOWN_COLLECTIONS,
  isValidEvmContract,
  logoForKnownCollection,
} from "../collections/knownCollections.js";

/** @typedef {'featured'|'wallet'|'contract'} PickSource */

/** @typedef {{ id: string, chain: string, contract: string, name: string, source: PickSource, logo?: string|null, count?: number }} CollectionPickSpec */

export function knownPickId(knownId) {
  return `known:${String(knownId || "").trim()}`;
}

export function contractPickId(chain, contract) {
  const c = String(chain || "eth").trim().toLowerCase();
  const a = String(contract || "").trim().toLowerCase();
  return `${c}:${a}`;
}

/** One selection id per collection (featured `known:` preferred over `chain:contract`). */
export function canonicalPickId(id) {
  const raw = String(id || "").trim();
  if (raw.startsWith("known:")) return raw;
  const parsed = parsePickId(raw);
  if (!parsed) return raw;
  const hit = KNOWN_COLLECTIONS.find(
    (k) =>
      k.contract.toLowerCase() === parsed.contract.toLowerCase() &&
      String(k.chain).toLowerCase() === String(parsed.chain).toLowerCase()
  );
  if (hit) return knownPickId(hit.id);
  return contractPickId(parsed.chain, parsed.contract);
}

/** @param {string} id */
export function parsePickId(id) {
  const raw = String(id || "").trim();
  if (raw.startsWith("known:")) {
    const kid = raw.slice(6);
    const hit = KNOWN_COLLECTIONS.find((k) => k.id === kid);
    if (!hit) return null;
    return {
      id: raw,
      chain: hit.chain,
      contract: hit.contract.toLowerCase(),
      name: hit.name,
      source: "featured",
      knownId: kid,
    };
  }
  const colon = raw.indexOf(":");
  if (colon > 0) {
    const chain = raw.slice(0, colon);
    const contract = raw.slice(colon + 1);
    if (isValidEvmContract(contract) || chain === "solana") {
      return {
        id: raw,
        chain,
        contract: contract.toLowerCase(),
        name: "",
        source: "wallet",
      };
    }
  }
  return null;
}

/** @param {import('../collections/knownCollections.js').KnownCollection} item */
export function specFromKnown(item) {
  return {
    id: knownPickId(item.id),
    knownId: item.id,
    chain: item.chain,
    contract: item.contract.toLowerCase(),
    name: item.name,
    source: "featured",
  };
}

/** @param {{ key: string, name: string, chain?: string, count?: number, logo?: string|null }} row */
export function specFromWalletCollection(row, chain) {
  const key = String(row.key || "").trim().toLowerCase();
  const ch = String(chain || row.chain || "eth").trim().toLowerCase();
  const hit = KNOWN_COLLECTIONS.find(
    (k) => k.contract.toLowerCase() === key && String(k.chain).toLowerCase() === ch
  );
  if (hit) {
    return {
      ...specFromKnown(hit),
      source: "wallet",
      count: row.count ?? row.nfts?.length,
      logo: logoForKnownCollection(hit.id) || row.logo,
    };
  }
  return {
    id: contractPickId(ch, key),
    chain: ch,
    contract: key,
    name: row.name || "Collection",
    source: "wallet",
    logo: row.logo,
    count: row.count,
  };
}

/** @param {Set<string>} selectedIds @param {Map<string, CollectionPickSpec>} extra */
export function resolvePickSpecs(selectedIds, extra = new Map()) {
  /** @type {CollectionPickSpec[]} */
  const out = [];
  const seen = new Set();
  for (const id of selectedIds) {
    const canon = canonicalPickId(id);
    if (seen.has(canon)) continue;
    seen.add(canon);
    const fromExtra = extra.get(id) || extra.get(canon);
    if (fromExtra) {
      out.push(fromExtra);
      continue;
    }
    const parsed = parsePickId(id);
    if (parsed) {
      const name =
        parsed.name ||
        KNOWN_COLLECTIONS.find((k) => k.id === parsed.knownId)?.name ||
        "Collection";
      out.push({ ...parsed, name });
    }
  }
  return out;
}