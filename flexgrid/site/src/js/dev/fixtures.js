/**
 * Dev-only preview inventories (no live NFT API).
 * Enable: localhost + `?preview=small|large|empty|errors|partial`
 * Uses real registered contract addresses so Featured picks match fixture data.
 */

import { KNOWN_COLLECTIONS } from "../collections/knownCollections.js";

const CONTRACT = Object.fromEntries(
  KNOWN_COLLECTIONS.map((k) => [k.id, k.contract.toLowerCase()])
);

/** Per-token preview art (must not be collection logos — those are pick-UI only). */
function previewTokenArt(seed, hue = 220) {
  const h = (hue + seed * 37) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<rect width="256" height="256" fill="hsl(${h} 62% 42%)"/>
<text x="128" y="138" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif" font-size="28" font-weight="700">#${seed}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getPreviewScenario() {
  if (typeof window === "undefined") return null;
  const h = String(window.location?.hostname || "");
  const local = h === "localhost" || h === "127.0.0.1";
  if (!local) return null;
  const q = new URLSearchParams(window.location.search).get("preview");
  return q && String(q).trim() ? String(q).trim().toLowerCase() : null;
}

export function isPreviewFixtureActive() {
  return Boolean(getPreviewScenario());
}

/** Temporary dev default — localhost only, enable with `?testWallet=1`. */
export const DEV_DEFAULT_TEST_WALLET = "0x4d127eaba5b8288f7c8c3d0eb42b43cd35ac9ddd";

export function isLocalDevHost() {
  if (typeof window === "undefined") return false;
  const h = String(window.location?.hostname || "");
  return h === "localhost" || h === "127.0.0.1";
}

/**
 * Pre-fill wallet on Paste step. Localhost only.
 * `?testWallet=1` → DEV_DEFAULT_TEST_WALLET; `?testWallet=0x…` → that address.
 */
export function getDevTestWallet() {
  if (!isLocalDevHost()) return null;
  const q = new URLSearchParams(window.location.search);
  if (!q.has("testWallet")) return null;
  const raw = String(q.get("testWallet") || "").trim();
  if (!raw || raw === "1" || raw.toLowerCase() === "true") {
    return DEV_DEFAULT_TEST_WALLET.toLowerCase();
  }
  if (/^0x[a-fA-F0-9]{40}$/.test(raw)) return raw.toLowerCase();
  return DEV_DEFAULT_TEST_WALLET.toLowerCase();
}

export function showDevTestWalletBanner() {
  const w = getDevTestWallet();
  if (!w) return;
  const el = document.getElementById("fgPreviewBanner");
  if (!el) return;
  el.hidden = false;
  const short = `${w.slice(0, 6)}…${w.slice(-4)}`;
  const line = `Dev test wallet pre-filled: ${short} (remove ?testWallet= from URL for a blank field)`;
  el.textContent = el.textContent ? `${el.textContent} · ${line}` : line;
}

export function showPreviewBanner() {
  const id = getPreviewScenario();
  if (!id) return;
  const el = document.getElementById("fgPreviewBanner");
  if (!el) return;
  el.hidden = false;
  el.textContent = `Development preview fixture: ${id} — not real wallet data`;
}

function nft(seed, collectionId, name, image, broken = false) {
  const contract = CONTRACT[collectionId] || `0xpreview${String(collectionId).slice(0, 8)}`;
  const tokenId = String(seed);
  const art = image || previewTokenArt(seed, collectionId === "bearish" ? 28 : collectionId === "quirklings" ? 300 : 210);
  const imageUrl = broken ? "https://invalid.preview.flexgrid/broken.png" : art;
  return {
    contract: { address: contract, name },
    contractAddress: contract,
    tokenId,
    title: `${name} #${tokenId}`,
    name: `${name} #${tokenId}`,
    sourceKey: contract,
    image: imageUrl,
    _rawImageUrl: imageUrl,
    media: [{ gateway: imageUrl, thumbnail: imageUrl, raw: imageUrl }],
  };
}

function pack(scenario) {
  if (scenario === "empty") return [];
  if (scenario === "errors") {
    throw new Error("[Preview] Simulated API failure");
  }

  if (scenario === "partial") {
    return [
      nft(1, "quirkies", "Quirkies", a),
      nft(2, "quirkies", "Quirkies", a, true),
      nft(3, "quirklings", "Quirklings", b),
    ];
  }

  if (scenario === "large") {
    const out = [];
    for (let i = 1; i <= 48; i += 1) {
      const col = i % 3 === 0 ? "bearish" : i % 2 === 0 ? "quirklings" : "quirkies";
      const label = col === "bearish" ? "BEARISH" : col === "quirklings" ? "Quirklings" : "Quirkies";
      out.push(nft(i, col, label, previewTokenArt(i, col === "bearish" ? 28 : col === "quirklings" ? 300 : 210), i % 11 === 0));
    }
    return out;
  }

  return [
    nft(1, "quirkies", "Quirkies", previewTokenArt(1, 210)),
    nft(2, "quirkies", "Quirkies", previewTokenArt(2, 215)),
    nft(3, "quirklings", "Quirklings", previewTokenArt(3, 300)),
    nft(4, "quirklings", "Quirklings", previewTokenArt(4, 305)),
    nft(5, "bearish", "BEARISH", previewTokenArt(5, 28)),
    nft(6, "bearish", "BEARISH", previewTokenArt(6, 32), true),
  ];
}

/**
 * @returns {Promise<unknown[] | undefined>} undefined = use live API
 */
/** @param {string} scenario */
export function buildPreviewNftPack(scenario) {
  return pack(String(scenario || "small").trim().toLowerCase());
}

export async function tryPreviewNftFetch() {
  const scenario = getPreviewScenario();
  if (!scenario) return undefined;
  await new Promise((r) => setTimeout(r, 80));
  return buildPreviewNftPack(scenario);
}

/** Filter preview rows to a single contract (hex, lowercase). */
export function filterPreviewByContract(rows, contractAddress) {
  if (!Array.isArray(rows) || !contractAddress) return rows || [];
  const want = String(contractAddress).trim().toLowerCase();
  return rows.filter((nft) => {
    const a = String(
      nft?.contract?.address || nft?.contractAddress || nft?.sourceKey || ""
    )
      .trim()
      .toLowerCase();
    return a === want;
  });
}