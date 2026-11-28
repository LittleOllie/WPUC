import {
  buildIpfsGatewayUrls,
  isDeprecatedGatewayUrl,
} from "../../../../shared/ipfsGateways.js";

/** @typedef {(rawUrl: string, extraUrls?: string[]) => string[]} BuildCandidates */

/**
 * Build ordered load candidates: Worker proxy first for non-CDN, then trusted URLs.
 * @param {string} rawUrl
 * @param {string[]} extraUrls
 * @param {{
 *   normalizeImageUrl: (u: string) => string|null,
 *   toProxyUrl: (u: string) => string|null,
 *   getIpfsPath: (u: string) => string,
 *   isFastCdnImageUrl: (u: string) => boolean,
 * }} deps
 */
export function buildImageCandidates(rawUrl, extraUrls = [], deps) {
  const seeds = [
    ...new Set(
      [rawUrl, ...(Array.isArray(extraUrls) ? extraUrls : [])]
        .map((u) => String(u || "").trim())
        .filter(Boolean),
    ),
  ];
  if (!seeds.length) return [];

  const candidates = [];
  const seen = new Set();

  const push = (u) => {
    const s = String(u || "").trim();
    if (!s || seen.has(s) || isDeprecatedGatewayUrl(s)) return;
    seen.add(s);
    candidates.push(s);
  };

  const { normalizeImageUrl, toProxyUrl, getIpfsPath, isFastCdnImageUrl } = deps;

  for (const seed of seeds) {
    const normalized = normalizeImageUrl(seed);
    if (!normalized) continue;

    if (isFastCdnImageUrl(normalized)) {
      push(normalized);
      const proxy = toProxyUrl(seed);
      if (proxy) push(proxy);
    } else {
      const proxy = toProxyUrl(seed);
      if (proxy) push(proxy);
      push(normalized);
    }

    const ipfsPath = getIpfsPath(seed);
    if (ipfsPath) {
      for (const url of buildIpfsGatewayUrls(ipfsPath, { browser: true })) {
        push(url);
      }
    }
  }

  return candidates;
}

export function buildImageCandidatesFromSeeds(urls, max, deps) {
  const out = [];
  const seen = new Set();
  for (const u of urls || []) {
    for (const c of buildImageCandidates(u, [], deps)) {
      if (!c || seen.has(c)) continue;
      seen.add(c);
      out.push(c);
      if (out.length >= max) return out;
    }
  }
  return out;
}