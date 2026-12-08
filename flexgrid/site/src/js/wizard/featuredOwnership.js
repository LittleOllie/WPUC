/**
 * Per-collection featured ownership (no full-wallet scan).
 */

/** @typedef {'unchecked'|'checking'|'ok'|'zero'|'failed'|'partial'} FeaturedOwnershipStatus */

/**
 * @typedef {object} FeaturedOwnershipEntry
 * @property {FeaturedOwnershipStatus} status
 * @property {number} [count]
 * @property {string} [walletsKey]
 */

export function ownershipKey(chain, contract) {
  return `${String(chain || "eth").toLowerCase()}:${String(contract || "").toLowerCase()}`;
}

/**
 * @param {{ concurrency?: number }} [options]
 */
export function createFeaturedOwnershipStore({ concurrency = 3 } = {}) {
  /** @type {Map<string, FeaturedOwnershipEntry>} */
  const byKey = new Map();
  /** @type {Map<string, Promise<void>>} */
  const inflight = new Map();
  /** @type {Array<{ key: string, walletsKey: string, wallets: string[] }>} */
  const queue = [];
  let active = 0;

  /** @type {(wallets: string[], chain: string, contract: string) => Promise<number>} */
  let queryCount = null;

  /** @type {string[]} */
  let defaultWallets = [];

  function setQueryCount(fn) {
    queryCount = fn;
  }

  function setDefaultWallets(wallets) {
    defaultWallets = Array.isArray(wallets) ? wallets.slice() : [];
  }

  function get(key) {
    return byKey.get(key) || { status: "unchecked" };
  }

  /** @type {(() => void) | null} */
  let onChange = null;

  function setOnChange(fn) {
    onChange = typeof fn === "function" ? fn : null;
  }

  function notify() {
    try {
      onChange?.();
    } catch (_) {
      /* ignore */
    }
  }

  function set(key, entry) {
    byKey.set(key, entry);
    notify();
  }

  function invalidate() {
    byKey.clear();
    inflight.clear();
    queue.length = 0;
  }

  /** Wallet-tab discovery: only upgrade to confirmed positive counts (never imply zero). */
  function mergePositiveCounts(chain, specs, walletsKey) {
    const ch = String(chain || "eth").toLowerCase();
    for (const spec of specs || []) {
      const contract = String(spec.contract || spec.key || "").trim().toLowerCase();
      if (!contract) continue;
      const countRaw = spec.count ?? spec.nfts?.length;
      const count = countRaw != null && !Number.isNaN(Number(countRaw)) ? Number(countRaw) : 0;
      if (count <= 0) continue;
      const key = ownershipKey(ch, contract);
      const prev = byKey.get(key);
      if (!prev || prev.walletsKey !== walletsKey || (prev.count ?? 0) < count) {
        set(key, { status: "ok", count, walletsKey });
      }
    }
  }

  function schedule(chain, contract, walletsKey, wallets) {
    const key = ownershipKey(chain, contract);
    const wList = wallets?.length ? wallets : defaultWallets;
    const cur = byKey.get(key);
    if (cur?.walletsKey === walletsKey && (cur.status === "ok" || cur.status === "zero")) return;
    if (inflight.has(key)) return;
    if (cur?.status === "checking" && cur.walletsKey === walletsKey) return;
    const dup = queue.some((q) => q.key === key && q.walletsKey === walletsKey);
    if (!dup) queue.push({ key, walletsKey, wallets: wList });
    pump();
  }

  async function runOne(item) {
    const { key, walletsKey, wallets } = item;
    const colon = key.indexOf(":");
    const chain = key.slice(0, colon);
    const contract = key.slice(colon + 1);

    if (!queryCount || !wallets?.length) {
      set(key, { status: "failed", walletsKey });
      return;
    }

    const cur = byKey.get(key);
    if (cur?.walletsKey === walletsKey && (cur.status === "ok" || cur.status === "zero")) return;

    const run = (async () => {
      set(key, { status: "checking", walletsKey });
      try {
        const count = await queryCount(wallets, chain, contract);
        const n = Number(count) || 0;
        set(key, { status: n > 0 ? "ok" : "zero", count: n, walletsKey });
      } catch (e) {
        if (e?.name === "NftFetchIncompleteError") {
          const n = Number(e.partialCount) || 0;
          set(key, {
            status: "partial",
            count: n,
            walletsKey,
            message: e?.message || "Ownership count may be incomplete.",
          });
          return;
        }
        set(key, { status: "failed", walletsKey });
      }
    })();

    inflight.set(key, run);
    try {
      await run;
    } finally {
      inflight.delete(key);
    }
  }

  function pump() {
    while (active < concurrency && queue.length) {
      const item = queue.shift();
      if (!item) break;
      const cur = byKey.get(item.key);
      if (
        cur?.walletsKey === item.walletsKey &&
        (cur.status === "ok" || cur.status === "zero")
      ) {
        continue;
      }
      if (inflight.has(item.key)) continue;
      active++;
      runOne(item).finally(() => {
        active = Math.max(0, active - 1);
        pump();
      });
    }
  }

  async function ensureChecked(chain, contract, walletsKey, wallets) {
    const key = ownershipKey(chain, contract);
    const cur = byKey.get(key);
    if (cur?.walletsKey === walletsKey && (cur.status === "ok" || cur.status === "zero")) return cur;
    schedule(chain, contract, walletsKey, wallets);
    const p = inflight.get(key);
    if (p) await p;
    return byKey.get(key) || { status: "unchecked" };
  }

  return {
    byKey,
    get,
    set,
    invalidate,
    mergePositiveCounts,
    schedule,
    ensureChecked,
    setQueryCount,
    setDefaultWallets,
    setOnChange,
  };
}