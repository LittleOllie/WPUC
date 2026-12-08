// Lightweight image loader / resolver used by app.js.
// Frontend-only: no backend logic, no API calls beyond fetching the image URLs themselves.

const SESSION_KEY = "flexgrid_imageLoader_cache_v1";

/**
 * In-session cache: rawUrl -> resolvedUrl (string) OR null (known-bad).
 * This is intentionally simple to avoid interfering with any existing business logic.
 */
const memCache = new Map();
const failCache = new Map(); // rawUrl -> timestamp ms
/** loaderId -> Promise<string|null> — dedupe concurrent candidate resolution for the same NFT art key */
const inflightResolve = new Map();

const FAIL_TTL_MS = 25_000;

function now() {
  return Date.now();
}

function isFreshFail(rawUrl) {
  const t = failCache.get(rawUrl);
  return typeof t === "number" && now() - t < FAIL_TTL_MS;
}

function markFail(rawUrl) {
  failCache.set(rawUrl, now());
  memCache.set(rawUrl, null);
}

function markOk(rawUrl, resolvedUrl) {
  if (!rawUrl) return;
  memCache.set(rawUrl, resolvedUrl || rawUrl);
}

/** Read session-ish cache keyed by FlexGrid raw-art stable id (`cacheKeyFromRawArt`). */
export function peekResolvedForRawArt(rawArtCacheKey) {
  const key = String(rawArtCacheKey || "").trim();
  if (!key || !memCache.has(key)) return undefined;
  return memCache.get(key);
}

/** Persist a resolved winning URL keyed by FlexGrid raw-art stable id (used by grid fast-load). */
export function primeResolvedRawArt(rawArtCacheKey, resolvedUrl) {
  const key = String(rawArtCacheKey || "").trim();
  const win = String(resolvedUrl || "").trim();
  if (!key || !win) return;
  markOk(key, win);
  persistSoon();
}

/** Mark a failure for the FlexGrid stable raw-art cache key so we stop hammering known-bad combos. */
export function noteRawArtResolveFailed(rawArtCacheKey) {
  const key = String(rawArtCacheKey || "").trim();
  if (!key) return;
  markFail(key);
  persistSoon();
}

function safeParseJSON(s) {
  try {
    return JSON.parse(s);
  } catch (_) {
    return null;
  }
}

export function hydrateImageLoaderFromSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const parsed = safeParseJSON(raw);
    if (!parsed || typeof parsed !== "object") return;
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k !== "string") continue;
      // Only restore known-good URLs — stale `null` failures used to block retries for whole sessions.
      if (typeof v === "string" && v.trim()) memCache.set(k, v.trim());
    }
  } catch (_) {
    // ignore
  }
}

function persistSoon() {
  try {
    const obj = Object.create(null);
    for (const [k, v] of memCache.entries()) {
      if (typeof k !== "string") continue;
      if (typeof v === "string" && v.trim()) obj[k] = v.trim();
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(obj));
  } catch (_) {
    // ignore
  }
}

function tryLoadImage(url, timeoutMs = 12_000) {
  return new Promise((resolve, reject) => {
    if (!url) return reject(new Error("empty url"));
    const img = new Image();
    let done = false;

    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      try {
        img.src = "";
      } catch (_) {}
      reject(new Error("timeout"));
    }, timeoutMs);

    const finishOk = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(url);
    };

    img.onload = () => {
      try {
        const nw = img.naturalWidth || 0;
        const nh = img.naturalHeight || 0;
        if (nw >= 4 && nh >= 4) finishOk();
        else reject(new Error("tiny"));
      } catch (_) {
        finishOk();
      }
    };
    img.onerror = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(new Error("error"));
    };

    // Allow CORS images to load without tainting canvas when possible
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.loading = "eager";
    img.src = url;
  });
}

/**
 * Resolve a "raw" art url against a list of candidate urls.
 * The app builds candidates (ipfs/arweave/http gateways); we only pick the first that actually loads.
 */
/**
 * @param {string} rawUrl — stable loader id (often `cacheKeyFromRawArt`) or raw art URL
 * @param {string[]} candidates
 * @param {{ mapTryUrl?: (u: string) => string, timeoutMs?: number, rawArt?: string }} [opts]
 */
export async function resolveImageUrlWithCandidates(rawUrl, candidates = [], opts = {}) {
  const key = String(rawUrl || "").trim();
  if (!key) return null;

  if (memCache.has(key)) return memCache.get(key);
  if (isFreshFail(key)) return null;

  if (inflightResolve.has(key)) {
    try {
      return await inflightResolve.get(key);
    } catch (_) {
      return null;
    }
  }

  const mapTryUrl = typeof opts.mapTryUrl === "function" ? opts.mapTryUrl : (u) => u;
  const timeoutMs = Math.max(4000, Math.min(55_000, Number(opts.timeoutMs) || 12_000));

  const task = (async () => {
    const uniq = [];
    const seen = new Set();
    // First arg is often a composite cache key (`0x…::tokenId::https…`); only seed tries when it is a real URL.
    const seed = /^https?:\/\//i.test(key) || key.startsWith("data:") || key.startsWith("blob:") ? [key] : [];
    const rawArt = typeof opts.rawArt === "string" ? opts.rawArt.trim() : "";
    if (rawArt && (rawArt.startsWith("http") || rawArt.startsWith("data:") || rawArt.startsWith("ipfs"))) {
      const mapped = mapTryUrl(rawArt);
      if (mapped && !seen.has(mapped)) {
        seen.add(mapped);
        uniq.push(mapped);
      }
    }
    for (const u of [...seed, ...(Array.isArray(candidates) ? candidates : [])]) {
      const s = typeof u === "string" ? u.trim() : "";
      if (!s) continue;
      const tryU = mapTryUrl(s) || s;
      if (seen.has(tryU)) continue;
      seen.add(tryU);
      uniq.push(tryU);
    }

    for (const u of uniq) {
      try {
        const ok = await tryLoadImage(u, timeoutMs);
        markOk(key, ok);
        persistSoon();
        return ok;
      } catch (_) {
        // keep trying next candidate
      }
    }

    markFail(key);
    persistSoon();
    return null;
  })();

  inflightResolve.set(key, task);
  try {
    return await task;
  } finally {
    inflightResolve.delete(key);
  }
}

export function clearImageLoaderSession() {
  memCache.clear();
  failCache.clear();
  inflightResolve.clear();
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (_) {
    // ignore
  }
}

export function clearImageLoaderFailure(rawUrl) {
  const key = String(rawUrl || "").trim();
  if (!key) return;
  failCache.delete(key);
  if (memCache.get(key) === null) memCache.delete(key);
  persistSoon();
}

/**
 * Used by export flow to warm the cache; best-effort only.
 */
export async function preloadResolvedUrlsForExport(urls = []) {
  const list = Array.isArray(urls) ? urls : [];
  const tasks = [];
  for (const u of list) {
    const key = String(u || "").trim();
    if (!key) continue;
    if (memCache.has(key) && memCache.get(key)) continue;
    tasks.push(
      tryLoadImage(key, 18_000)
        .then(() => {
          markOk(key, key);
        })
        .catch(() => {
          // ignore
        })
    );
  }
  if (tasks.length) {
    await Promise.allSettled(tasks);
    persistSoon();
  }
}

/**
 * Produces a stable-ish cache key for NFT/custom image objects.
 * This is UI-only caching; do not include secrets.
 *
 * For string URLs, optional `identity` (`{ contract, tokenId }`) scopes session cache so many
 * pre-reveal NFTs that share one placeholder URL do not share one `peekResolved` / memCache entry
 * (fixes Mac showing old placeholder art for some tokens after reveal while iPhone session was fresh).
 */
export function cacheKeyFromRawArt(raw, identity) {
  try {
    if (!raw) return "";
    if (typeof raw === "string") {
      const s = raw.trim();
      if (!s) return "";
      const id = identity && typeof identity === "object" ? identity : null;
      if (id) {
        const c = id.contract != null ? String(id.contract).trim().toLowerCase() : "";
        const tid = id.tokenId != null ? String(id.tokenId).trim() : "";
        if (c && tid) return `${c}::${tid}::${s}`;
      }
      return s;
    }
    if (typeof raw === "object") {
      const parts = [];
      if (raw.contract) parts.push(String(raw.contract));
      if (raw.tokenId != null) parts.push(String(raw.tokenId));
      if (raw.token_id != null) parts.push(String(raw.token_id));
      if (raw.image) parts.push(String(raw.image));
      if (raw.imageUrl) parts.push(String(raw.imageUrl));
      if (raw._rawImageUrl) parts.push(String(raw._rawImageUrl));
      if (raw._displayImageUrl) parts.push(String(raw._displayImageUrl));
      return parts.filter(Boolean).join("::");
    }
    return String(raw);
  } catch (_) {
    return "";
  }
}

