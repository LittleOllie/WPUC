/** SSRF / abuse guards for Worker `/img` proxy. */

const BLOCKED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "[::1]",
  "metadata.google.internal",
  "metadata",
]);

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal"];

const PRIVATE_IPV4 = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3}|127\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;

const ALLOWED_SCHEMES = new Set(["http:", "https:"]);

/** Hostnames we always allow for plain HTTP(S) image fetches (CDN / providers). */
const TRUSTED_IMAGE_HOST_PATTERNS = [
  /\.alchemy\.com$/i,
  /(^|\.)g\.alchemy\.com$/i,
  /seadn\.io$/i,
  /openseauserdata\.com$/i,
  /arweave\.net$/i,
  /ar-io\.net$/i,
  /nftstorage\.link$/i,
  /ipfs\.io$/i,
  /dweb\.link$/i,
  /w3s\.link$/i,
  /pinata\.cloud$/i,
  /cloudflare-ipfs\.com$/i,
  /helius-rpc\.com$/i,
  /mypinata\.cloud$/i,
  /\.ipfs\.dweb\.link$/i,
  /\.ipfs\.w3s\.link$/i,
  /\.ipfs\.nftstorage\.link$/i,
  /(^|\.)seadn\.io$/i,
  /\.googleusercontent\.com$/i,
  /\.cloudfront\.net$/i,
  /^bearish\.s3(\.[a-z0-9-]+)?\.amazonaws\.com$/i,
  /^bearish\.s3\.amazonaws\.com$/i,
];

function pathLooksLikeImage(pathname) {
  return /\.(png|jpe?g|gif|webp|avif|bmp)(\?|#|$)/i.test(String(pathname || ""));
}

function hostnameBlocked(host) {
  const h = String(host || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (BLOCKED_HOSTS.has(h)) return true;
  if (PRIVATE_IPV4.test(h)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((s) => h.endsWith(s))) return true;
  if (h === "metadata" || h.endsWith(".metadata")) return true;
  return false;
}

function isTrustedImageHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return TRUSTED_IMAGE_HOST_PATTERNS.some((re) => re.test(h));
}

/**
 * @returns {{ ok: true } | { ok: false, code: number, message: string }}
 */
export function validateImageProxyUrl(rawUrl, { ipfsPathResolved = false } = {}) {
  const s = String(rawUrl || "").trim();
  if (!s) return { ok: false, code: 400, message: "Missing url" };

  if (/^data:image\//i.test(s)) {
    if (/^data:image\/svg\+xml/i.test(s)) {
      return { ok: false, code: 400, message: "SVG data URLs not supported" };
    }
    return { ok: true };
  }

  if (/^ar:\/\//i.test(s)) return { ok: true };

  if (ipfsPathResolved) return { ok: true };

  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    return { ok: false, code: 400, message: "Invalid url" };
  }

  if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
    return { ok: false, code: 400, message: "Unsupported URL scheme" };
  }

  if (hostnameBlocked(parsed.hostname)) {
    return { ok: false, code: 403, message: "Host not allowed" };
  }

  const looksIpfs =
    /\/ipfs\//i.test(s) ||
    /\.ipfs\.(dweb|w3s)\.link$/i.test(parsed.hostname) ||
    /ipfs\.io\/ipfs/i.test(s);

  if (looksIpfs || isTrustedImageHost(parsed.hostname) || pathLooksLikeImage(parsed.pathname)) {
    return { ok: true };
  }

  // Public HTTPS: content-type is validated when the Worker fetches (blocks HTML/JSON SSRF).
  if (parsed.protocol === "https:" && !hostnameBlocked(parsed.hostname)) {
    return { ok: true };
  }

  if (parsed.protocol === "http:" && isTrustedImageHost(parsed.hostname)) {
    return { ok: true };
  }

  return { ok: false, code: 403, message: "Image host not allowed" };
}