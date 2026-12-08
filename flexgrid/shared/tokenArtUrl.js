/**
 * Pick token art URLs with post-reveal safety: Alchemy `image.cachedUrl` can lag after a collection reveal
 * while on-chain / metadata `image` already points at per-token art (e.g. Blackwater Rats).
 */

function tryParseJsonObject(value) {
  if (value == null) return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;
  const t = value.trim();
  if (!t || (t[0] !== "{" && t[0] !== "[")) return null;
  try {
    const o = JSON.parse(t);
    return typeof o === "object" && o !== null ? o : null;
  } catch {
    return null;
  }
}

/** Merge parsed metadata layers (Alchemy v2/v3). */
export function mergedTokenMetadata(nft) {
  const m0 = tryParseJsonObject(nft?.metadata) || (typeof nft?.metadata === "object" && nft.metadata ? nft.metadata : {});
  const m1 = tryParseJsonObject(nft?.rawMetadata) || (typeof nft?.rawMetadata === "object" && nft.rawMetadata ? nft.rawMetadata : {});
  const m2 = tryParseJsonObject(nft?.raw?.metadata) || (typeof nft?.raw?.metadata === "object" && nft.raw?.metadata ? nft.raw.metadata : {});
  return { ...m0, ...m1, ...m2 };
}

/** Comparison key so ipfs/http variants of the same asset match. */
export function normArtCompareKey(url) {
  if (url == null || url === "") return "";
  let s = String(url).trim();
  if (!s) return "";
  if (s.startsWith("//")) s = `https:${s}`;
  const ipfsMatch = s.match(/(?:ipfs:\/\/|\/ipfs\/)([a-zA-Z0-9]+)(?:\/(.*))?/);
  if (ipfsMatch) {
    const cid = ipfsMatch[1];
    const path = (ipfsMatch[2] || "").split("?")[0];
    return `ipfs:${cid.toLowerCase()}${path ? `/${path}` : ""}`;
  }
  try {
    if (/^https?:\/\//i.test(s)) {
      const u = new URL(s);
      u.hash = "";
      u.search = "";
      return `${u.protocol}//${u.hostname.toLowerCase()}${u.pathname}`.replace(/\/$/, "");
    }
  } catch (_) {
    /* fall through */
  }
  return s.toLowerCase();
}

function pushUrl(out, seen, value) {
  if (value == null) return;
  if (typeof value === "object" && value) {
    const u = value.url || value.uri || value.gateway;
    if (typeof u === "string") pushUrl(out, seen, u);
    return;
  }
  const s = String(value).trim();
  if (!s || s === "[object Object]" || seen.has(s)) return;
  seen.add(s);
  out.push(s);
}

/** Metadata-first art URLs (not Alchemy CDN mirrors). */
export function metadataArtUrls(nft) {
  const merged = mergedTokenMetadata(nft);
  const seen = new Set();
  const out = [];
  const fields = [
    merged.image,
    merged.image_url,
    nft?.raw?.metadata?.image,
    nft?.raw?.metadata?.image_url,
    nft?.rawMetadata?.image,
    nft?.rawMetadata?.image_url,
    nft?.normalized_metadata?.image,
    nft?.normalized_metadata?.image_url,
  ];
  for (const f of fields) pushUrl(out, seen, f);
  return out;
}

/** Alchemy image object fields (CDN cache — may be stale post-reveal). */
export function alchemyMirrorUrls(nft) {
  const img = nft?.image;
  if (img == null) return [];
  if (typeof img === "string") return [img.trim()].filter(Boolean);
  if (typeof img !== "object") return [];
  const out = [];
  const seen = new Set();
  for (const k of ["cachedUrl", "pngUrl", "thumbnailUrl", "originalUrl"]) {
    pushUrl(out, seen, img[k]);
  }
  return out;
}

export function mediaArtUrls(nft) {
  const out = [];
  const seen = new Set();
  const m0 = nft?.media?.[0];
  if (m0) {
    pushUrl(out, seen, m0.gateway);
    pushUrl(out, seen, m0.raw);
    pushUrl(out, seen, m0.thumbnail);
    pushUrl(out, seen, m0.url);
  }
  return out;
}

function isCollectionLogoUrl(url, collectionLogo) {
  const logo = String(collectionLogo || "").trim();
  if (!logo || !url) return false;
  return normArtCompareKey(url) === normArtCompareKey(logo);
}

/** Shared pre-reveal OpenSea mirror — not per-token art (Blackwater-style post-reveal). */
export function isLikelySharedSeadnPlaceholderUrl(url) {
  const s = String(url || "").trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    if (!/seadn\.io$/i.test(u.hostname)) return false;
    return /\/ethereum\/0x[a-f0-9]{40}\/[a-f0-9]{16,64}\/[a-f0-9]{16,64}\.(jpeg|jpg|png|webp)$/i.test(u.pathname);
  } catch (_) {
    return false;
  }
}

function isAlchemyNftCdnUrl(url) {
  return /nft2?-cdn\.alchemy\.com/i.test(String(url || ""));
}

/**
 * Primary raw art URL for a token — prefers on-chain/metadata when it disagrees with Alchemy cached CDN.
 * @param {object} nft
 * @param {{ collectionLogo?: string }} [opts]
 */
export function pickPrimaryTokenArtUrl(nft, opts = {}) {
  if (!nft || typeof nft !== "object") return null;
  const logo = opts.collectionLogo;

  const meta = metadataArtUrls(nft).filter((u) => !isCollectionLogoUrl(u, logo));
  const mirrors = alchemyMirrorUrls(nft).filter((u) => !isCollectionLogoUrl(u, logo));
  const media = mediaArtUrls(nft).filter((u) => !isCollectionLogoUrl(u, logo));

  const cached =
    (typeof nft?.image === "object" && nft.image?.cachedUrl) ||
    mirrors.find((u) => String(u).includes("nft-cdn") || String(u).includes("nft2-cdn")) ||
    "";
  const original =
    typeof nft?.image === "object" && typeof nft.image?.originalUrl === "string"
      ? nft.image.originalUrl.trim()
      : "";
  const cachedKey = cached ? normArtCompareKey(cached) : "";
  const originalKey = original ? normArtCompareKey(original) : "";

  for (const m of meta) {
    const mk = normArtCompareKey(m);
    if (mk && cachedKey && mk !== cachedKey) return m;
  }

  /**
   * Post-reveal Blackwater-style: every token shares one OpenSea `originalUrl` (silhouette)
   * while Alchemy `cachedUrl` is unique per token with real art.
   */
  if (
    cached &&
    original &&
    cachedKey &&
    originalKey &&
    cachedKey !== originalKey &&
    isAlchemyNftCdnUrl(cached) &&
    isLikelySharedSeadnPlaceholderUrl(original) &&
    !isCollectionLogoUrl(cached, logo)
  ) {
    return cached;
  }

  if (
    original &&
    cachedKey &&
    originalKey &&
    originalKey !== cachedKey &&
    !isCollectionLogoUrl(original, logo) &&
    !isLikelySharedSeadnPlaceholderUrl(original)
  ) {
    return original;
  }

  for (const u of [...media, ...mirrors]) {
    const k = normArtCompareKey(u);
    if (k && cachedKey && k !== cachedKey) return u;
  }

  if (cached && isAlchemyNftCdnUrl(cached)) return cached;

  for (const m of meta) {
    if (m) return m;
  }

  for (const u of [...media, ...mirrors]) {
    if (u) return u;
  }

  if (typeof nft.image === "string" && nft.image.trim() && !isCollectionLogoUrl(nft.image, logo)) {
    return nft.image.trim();
  }
  return null;
}

/** Ordered unique candidates for fallbacks (primary first). */
export function collectTokenArtUrlVariants(nft, opts = {}) {
  const primary = pickPrimaryTokenArtUrl(nft, opts);
  const seen = new Set();
  const out = [];
  const add = (u) => {
    const s = typeof u === "string" ? u.trim() : "";
    if (!s || seen.has(s)) return;
    seen.add(s);
    out.push(s);
  };
  if (primary) add(primary);
  for (const u of [...metadataArtUrls(nft), ...mediaArtUrls(nft), ...alchemyMirrorUrls(nft)]) add(u);
  return out;
}

/** True when many tokens in one contract share one art URL (typical stale pre-reveal indexer row). */
export function contractsWithSharedArtFingerprint(nfts, minTokens = 3, shareThreshold = 0.85) {
  if (!Array.isArray(nfts) || nfts.length < minTokens) return [];
  const groups = new Map();
  for (const nft of nfts) {
    if (!nft || typeof nft !== "object") continue;
    const contract = String(
      nft.contractAddress || nft.contract?.address || nft.collection?.address || ""
    )
      .trim()
      .toLowerCase();
    if (!contract) continue;
    if (!groups.has(contract)) groups.set(contract, []);
    groups.get(contract).push(nft);
  }
  const stale = [];
  for (const [contract, group] of groups) {
    if (group.length < minTokens) continue;
    const counts = new Map();
    for (const n of group) {
      const fp = normArtCompareKey(pickPrimaryTokenArtUrl(n) || "");
      if (!fp) continue;
      counts.set(fp, (counts.get(fp) || 0) + 1);
    }
    let max = 0;
    for (const c of counts.values()) if (c > max) max = c;
    if (max / group.length >= shareThreshold) stale.push(contract);
  }
  return stale;
}