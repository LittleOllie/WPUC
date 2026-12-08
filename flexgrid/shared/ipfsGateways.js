/**
 * Central IPFS gateway ordering for FlexGrid (Worker + browser).
 * Update here only — avoid duplicating dead gateways in app.js / worker.js.
 */

/** Worker-side fetches (no CORS). Ordered by reliability in Nov 2025 testing. */
export const IPFS_GATEWAY_PREFIXES = [
  "https://dweb.link/ipfs/",
  "https://w3s.link/ipfs/",
  "https://ipfs.io/ipfs/",
  "https://gateway.pinata.cloud/ipfs/",
];

/**
 * Browser-direct gateway URLs (CORS-capable only).
 * Excludes cloudflare-ipfs.com (DNS failures) and nftstorage.link (frequent CORS blocks).
 */
export const IPFS_GATEWAY_PREFIXES_BROWSER = [
  "https://dweb.link/ipfs/",
  "https://w3s.link/ipfs/",
  "https://ipfs.io/ipfs/",
  "https://gateway.pinata.cloud/ipfs/",
];

export const DEPRECATED_GATEWAY_HOSTS = Object.freeze([
  "cloudflare-ipfs.com",
  "nftstorage.link",
]);

export const MAX_IPFS_GATEWAY_ATTEMPTS = 4;

export function sanitizeIpfsPathForGateway(ipfsPath) {
  return String(ipfsPath || "")
    .trim()
    .replace(/^ipfs:\/\//i, "")
    .replace(/^\/+/, "");
}

/** @param {string} ipfsPath @param {{ browser?: boolean }} [opts] */
export function buildIpfsGatewayUrls(ipfsPath, opts = {}) {
  const path = sanitizeIpfsPathForGateway(ipfsPath);
  if (!path) return [];
  const prefixes = opts.browser ? IPFS_GATEWAY_PREFIXES_BROWSER : IPFS_GATEWAY_PREFIXES;
  const cap = Math.min(prefixes.length, MAX_IPFS_GATEWAY_ATTEMPTS);
  return prefixes.slice(0, cap).map((prefix) => prefix + path);
}

export function isDeprecatedGatewayUrl(url) {
  const s = String(url || "").toLowerCase();
  return DEPRECATED_GATEWAY_HOSTS.some((host) => s.includes(host));
}