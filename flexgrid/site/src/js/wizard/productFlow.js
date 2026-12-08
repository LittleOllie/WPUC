/**
 * Paste → Pick → Flex — customer presentation flow.
 */

import { MAX_WALLET_ADDRESSES } from "../core/constants.js";
import {
  KNOWN_COLLECTIONS,
  searchKnownCollections,
  isValidEvmContract,
  logoForKnownCollection,
} from "../collections/knownCollections.js";
import {
  knownPickId,
  contractPickId,
  canonicalPickId,
  parsePickId,
  specFromKnown,
  specFromWalletCollection,
  resolvePickSpecs,
} from "./collectionPicks.js";
import { applyChainToHiddenSelect } from "./chainStep.js";
import {
  getDevTestWallet,
  buildPreviewNftPack,
  getPreviewScenario,
  isPreviewFixtureActive,
} from "../dev/fixtures.js";
import { state } from "../core/state.js";
import { createFeaturedOwnershipStore, ownershipKey } from "./featuredOwnership.js";

/** @typedef {'paste'|'pick'|'loading'|'flex'} ProductPane */

/** @type {ProductPane} */
/** @type {ProductPane} */
let pane = "paste";
/** @type {'featured'|'wallet'} */
let pickTab = "featured";
let walletDiscoverChain = "eth";

/** @type {Set<string>} */
const selectedPickIds = new Set();
/** @type {Map<string, import('./collectionPicks.js').CollectionPickSpec>} */
const walletPickSpecs = new Map();

/** @type {{ chain: string|null, items: import('./collectionPicks.js').CollectionPickSpec[], loading: boolean, error: string }} */
const walletDiscovery = {
  chain: null,
  scannedKey: "",
  items: [],
  loading: false,
  error: "",
  scanMessage: "",
  scanProgress: null,
};

let syncLegacyWallets = null;
let onWalletNext = null;
let onMakeFlexGrid = null;
let onDiscoverWallet = null;
/** @type {(wallets: string[], chain: string, contract: string) => Promise<number>} */
let onQueryFeaturedOwnership = null;
let getImageLoadSnapshot = () => ({ total: 0, loaded: 0, failed: 0 });
let loadingSkipRequested = false;
/** When user entered the loading pane (Make FlexGrid → grid ready). */
let productLoadingPaneStartedAt = 0;

const LOADING_PANE_MIN_MS = 5000;
const LOADING_GATE_MIN_MS = 5000;
const LOADING_GATE_MAX_MS = 90000;
const LOADING_GATE_TARGET_FRAC = 0.38;

/** Per-collection featured ownership (no full-wallet scan on pick entry). */
const featuredStore = createFeaturedOwnershipStore({ concurrency: 3 });
let featuredWalletKeyCache = "";

/** Add-collection overlay (Flex options) — separate pick selection. */
let addPickTab = "featured";
let addWalletDiscoverChain = "eth";
/** @type {Set<string>} */
const addSelectedPickIds = new Set();

function getWalletScanKey() {
  syncWalletRowsToLegacyTextarea();
  const legacy = $("walletInput");
  const raw = legacy ? String(legacy.value || "") : "";
  const parts = raw
    .replace(/\n/g, " ")
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return parts.join("|");
}

function getWalletAddresses() {
  syncWalletRowsToLegacyTextarea();
  const legacy = $("walletInput");
  const raw = legacy ? String(legacy.value || "") : "";
  return raw
    .replace(/\n/g, " ")
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function invalidateFeaturedOwnership() {
  featuredStore.invalidate();
}

function featuredEntryForPickId(id) {
  const parsed = parsePickId(canonicalPickId(id));
  if (!parsed) return { status: "unchecked" };
  return featuredStore.get(ownershipKey(parsed.chain, parsed.contract));
}

function ownedCountForPickId(id) {
  const entry = featuredEntryForPickId(id);
  if (entry.status === "ok") return entry.count ?? 0;
  if (entry.status === "zero") return 0;
  return undefined;
}

function scheduleFeaturedOwnershipForPick(parsed) {
  if (!parsed) return;
  const walletKey = getWalletScanKey();
  if (!walletKey) return;
  const wallets = getWalletAddresses();
  featuredStore.setDefaultWallets(wallets);
  featuredStore.schedule(parsed.chain, parsed.contract, walletKey, wallets);
}

function scheduleFeaturedOwnershipForSelection() {
  const walletKey = getWalletScanKey();
  if (!walletKey) return;
  featuredStore.setDefaultWallets(getWalletAddresses());
  for (const id of selectedPickIds) {
    scheduleFeaturedOwnershipForPick(parsePickId(canonicalPickId(id)));
  }
}

function selectionOwnershipSummary() {
  let owned = 0;
  let notOwned = 0;
  let unknown = 0;
  let checking = 0;
  /** @type {string[]} */
  const notOwnedNames = [];
  for (const id of selectedPickIds) {
    const parsed = parsePickId(canonicalPickId(id));
    if (!parsed) continue;
    const entry = featuredEntryForPickId(id);
    const name = parsed.name || "Collection";
    if (entry.status === "checking") checking += 1;
    else if (entry.status === "ok" && (entry.count ?? 0) > 0) owned += 1;
    else if (entry.status === "zero") {
      notOwned += 1;
      notOwnedNames.push(name);
    } else unknown += 1;
  }
  return { owned, notOwned, notOwnedNames, unknown, checking, total: selectedPickIds.size };
}

async function waitForAppConfigReady(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      if (typeof window !== "undefined" && window.__fgConfigReady) return true;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 80));
  }
  return false;
}

function $(id) {
  return document.getElementById(id);
}

const HERO_IMG_BASE = "src/assets/images/";

const HERO_VIDEO_SELECTOR = ".fg-brand-hero__ollie, .fg-brand-hero__dad";

function prepareHeroVideo(v) {
  if (!v || v.tagName !== "VIDEO") return;
  v.muted = true;
  v.defaultMuted = true;
  v.autoplay = true;
  v.loop = true;
  v.playsInline = true;
  v.controls = false;
  v.removeAttribute("controls");
  v.setAttribute("playsinline", "");
  v.setAttribute("webkit-playsinline", "");
  v.setAttribute("x-webkit-airplay", "deny");
  v.setAttribute("disablepictureinpicture", "");
  v.setAttribute(
    "controlslist",
    "nodownload noplaybackrate noremoteplayback nofullscreen",
  );
  if (v.dataset.fgHeroVideoBound === "1") return;
  v.dataset.fgHeroVideoBound = "1";
  const replay = () => tryPlayHeroVideo(v);
  v.addEventListener("loadeddata", replay, { passive: true });
  v.addEventListener("canplay", replay, { passive: true });
  if (typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) tryPlayHeroVideo(e.target);
        }
      },
      { threshold: 0.12 },
    );
    io.observe(v);
  }
}

export function tryPlayHeroVideo(v) {
  if (!v || v.tagName !== "VIDEO") return;
  prepareHeroVideo(v);
  try {
    const p = v.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (_) {}
}

/** (Re)start hero character loops — mobile needs this after source swaps and first touch. */
export function kickHeroVideos(root = document) {
  const scope = root && root.querySelectorAll ? root : document;
  scope.querySelectorAll(HERO_VIDEO_SELECTOR).forEach((v) => tryPlayHeroVideo(v));
}

let heroGestureKickBound = false;

function bindHeroVideoGestureKick() {
  if (heroGestureKickBound || typeof document === "undefined") return;
  heroGestureKickBound = true;
  const kick = () => kickHeroVideos(document);
  document.addEventListener("touchstart", kick, { capture: true, passive: true });
  document.addEventListener("click", kick, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") kick();
  });
}

function heroStamp() {
  const stamp = typeof window !== "undefined" ? window.__FG_BUILD_STAMP__ : "";
  return stamp ? `?b=${stamp}` : "";
}

function setHeroCharacter(el, assetBase) {
  if (!el) return;
  const file = `${assetBase}.mp4`;
  if (el.dataset.fgChar === file) return;
  el.dataset.fgChar = file;
  const suffix = heroStamp();
  const url = `${HERO_IMG_BASE}${file}${suffix}`;
  if (el.tagName === "VIDEO") {
    prepareHeroVideo(el);
    let source = el.querySelector("source");
    if (!source) {
      source = document.createElement("source");
      source.type = "video/mp4";
      el.appendChild(source);
    }
    source.src = url;
    try {
      el.load();
    } catch (_) {}
    tryPlayHeroVideo(el);
    return;
  }
  el.src = url;
  el.onerror = () => {
    el.onerror = null;
    el.src = `${HERO_IMG_BASE}${assetBase}.png${suffix}`;
  };
}

function syncBrandHero() {
  const hero = $("fgBrandHero");
  if (!hero) return;

  const show = pane === "paste" || pane === "pick" || pane === "loading" || pane === "flex";
  hero.hidden = !show;
  if (!show) return;

  hero.classList.remove(
    "fg-brand-hero--paste",
    "fg-brand-hero--pick",
    "fg-brand-hero--loading",
    "fg-brand-hero--flex"
  );
  hero.classList.add(`fg-brand-hero--${pane}`);

  const buildChars =
    pane === "loading" || (pane === "pick" && pickTab === "wallet" && walletDiscovery.loading);
  setHeroCharacter($("fgHeroOllie"), buildChars ? "ollie-build" : "ollie-flex");
  setHeroCharacter($("fgHeroDad"), buildChars ? "dad-build" : "dad-flex");
  hero.classList.toggle("fg-brand-hero--building", buildChars && pane === "pick");
  kickHeroVideos(hero);

  const logo = $("fgHeroLogo");
  if (logo) {
    logo.alt = pane === "loading" ? "" : "Little Ollie FlexGrid Lab";
    logo.setAttribute("aria-hidden", pane === "loading" ? "true" : "false");
  }
}

/** Labs-style per-letter rainbow (matches labs-new .labs-rainbow-word). */
function initRainbowPhrases(root = document) {
  root.querySelectorAll("[data-fg-rainbow]").forEach((el) => {
    if (el.dataset.fgRainbowReady === "1") return;
    const phrase = String(el.getAttribute("data-fg-rainbow") || el.textContent || "").trim();
    if (!phrase) return;
    el.textContent = "";
    const wrap = document.createElement("span");
    wrap.className = "fg-rainbow-word";
    for (const ch of phrase) {
      const s = document.createElement("span");
      s.textContent = ch === " " ? "\u00a0" : ch;
      wrap.appendChild(s);
    }
    el.appendChild(wrap);
    el.dataset.fgRainbowReady = "1";
  });
}

export function isProductFlow() {
  return document.body.classList.contains("fg-product");
}

export function getFlowPane() {
  return pane;
}

export function setFlowPane(next) {
  pane = next;
  if (next === "loading") {
    productLoadingPaneStartedAt = Date.now();
    loadingSkipRequested = false;
  }
  syncProductDom();
  if (next === "pick") {
    renderPickGallery();
    scheduleFeaturedOwnershipForSelection();
  }
}

export function getSelectedPickCount() {
  return selectedPickIds.size;
}

export function getSelectedPickIds() {
  return new Set(selectedPickIds);
}

export function syncWalletRowsToLegacyTextarea() {
  const legacy = $("walletInput");
  const wrap = $("fgWalletRows");
  if (!legacy || !wrap) return;
  const parts = [...wrap.querySelectorAll(".fg-wallet-row-input")]
    .map((i) => String(i.value || "").trim())
    .filter(Boolean);
  legacy.value = parts.join("\n");
  syncLegacyWallets?.();
}

function splitAddresses(text) {
  return String(text || "")
    .split(/[\s,;]+/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

function rowValidAny(addr) {
  const a = String(addr || "").trim();
  if (!a) return false;
  if (a.length > 40 && !a.startsWith("0x")) return true; // solana-ish
  return /^0x[a-fA-F0-9]{40}$/.test(a);
}

function walletsValid() {
  const wrap = $("fgWalletRows");
  if (!wrap) return false;
  const filled = [...wrap.querySelectorAll(".fg-wallet-row-input")]
    .map((i) => String(i.value || "").trim())
    .filter(Boolean);
  return filled.length > 0 && filled.every(rowValidAny);
}

function updateNextBtn() {
  const btn = $("fgContinueWallet");
  if (btn) btn.disabled = !walletsValid();
}

function createWalletRow(value = "") {
  const row = document.createElement("div");
  row.className = "fg-wallet-row";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "fg-input fg-wallet-row-input";
  input.placeholder = "Paste wallet address";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.value = value;

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "fg-icon-btn";
  remove.setAttribute("aria-label", "Remove");
  remove.textContent = "×";

  const refreshRemove = () => {
    const wrap = $("fgWalletRows");
    const rows = wrap ? wrap.querySelectorAll(".fg-wallet-row") : [];
    remove.hidden = rows.length <= 1;
  };

  input.addEventListener("input", () => {
    syncWalletRowsToLegacyTextarea();
    updateNextBtn();
  });
  input.addEventListener("paste", (e) => {
    const text = e.clipboardData?.getData("text") || "";
    const parts = splitAddresses(text);
    if (parts.length > 1) {
      e.preventDefault();
      hydrateWalletRows(parts);
    }
  });
  remove.addEventListener("click", () => {
    const wrap = $("fgWalletRows");
    if (!wrap) return;
    if (wrap.querySelectorAll(".fg-wallet-row").length <= 1) input.value = "";
    else row.remove();
    refreshRemove();
    syncWalletRowsToLegacyTextarea();
    updateNextBtn();
  });

  row.appendChild(input);
  row.appendChild(remove);
  refreshRemove();
  return row;
}

export function hydrateWalletRows(addresses) {
  const wrap = $("fgWalletRows");
  if (!wrap) return;
  wrap.innerHTML = "";
  const merged = addresses?.length ? addresses : [""];
  merged.slice(0, MAX_WALLET_ADDRESSES).forEach((a) => wrap.appendChild(createWalletRow(a)));
  syncWalletRowsToLegacyTextarea();
  updateNextBtn();
}

function togglePick(id) {
  const canon = canonicalPickId(id);
  if (selectedPickIds.has(canon)) {
    selectedPickIds.delete(canon);
    for (const k of [...selectedPickIds]) {
      if (canonicalPickId(k) === canon) selectedPickIds.delete(k);
    }
  } else {
    selectedPickIds.add(canon);
    if (pickTab === "featured") {
      scheduleFeaturedOwnershipForPick(parsePickId(canon));
    }
  }
  updatePickChrome();
  renderPickGallery();
}

function updatePickChrome() {
  const count = $("fgPickCount");
  const hint = $("fgPickHint");
  const btn = $("fgMakeFlexGrid");
  const sticky = document.querySelector(".fg-pick-sticky");
  const n = selectedPickIds.size;
  if (count) {
    count.textContent =
      n === 0
        ? "No collections selected yet"
        : n === 1
          ? "1 collection selected"
          : `${n} collections selected`;
  }

  let hintText = "";
  let blockFlex = false;
  if (n > 0 && pickTab === "featured") {
    const sum = selectionOwnershipSummary();
    if (sum.checking > 0 && sum.owned === 0 && sum.notOwned === 0) {
      hintText = "Checking ownership for your selections…";
    } else if (sum.notOwned > 0) {
      const names = sum.notOwnedNames.slice(0, 3);
      const extra = sum.notOwnedNames.length > names.length ? ` +${sum.notOwnedNames.length - names.length} more` : "";
      const list = names.join(", ") + extra;
      if (sum.owned === 0 && sum.unknown === 0) {
        hintText = `${list} ${sum.notOwned === 1 ? "isn't" : "aren't"} in the wallet you entered. Pick one you own, or use My wallet.`;
        blockFlex = true;
      } else {
        hintText = `${list} — not in your wallet; we'll flex the rest only.`;
      }
    }
  }

  if (hint) {
    if (hintText) {
      hint.textContent = hintText;
      hint.hidden = false;
    } else {
      hint.textContent = "";
      hint.hidden = true;
    }
    hint.classList.toggle("fg-pick-hint--warn", blockFlex || hintText.includes("not in your wallet"));
    hint.classList.toggle("fg-pick-hint--block", blockFlex);
  }

  if (sticky) sticky.classList.toggle("fg-pick-sticky--has-picks", n > 0);
  if (btn) {
    const featuredBlock = pickTab === "featured" && blockFlex;
    btn.disabled = n === 0 || featuredBlock;
  }
}

function galleryLogoForSpec(spec) {
  const chain = String(spec.chain || "eth").toLowerCase();
  const contract = String(spec.contract || "").trim().toLowerCase();
  const known =
    (spec.knownId && KNOWN_COLLECTIONS.find((k) => k.id === spec.knownId)) ||
    KNOWN_COLLECTIONS.find(
      (k) => k.contract.toLowerCase() === contract && String(k.chain).toLowerCase() === chain
    ) ||
    (contract
      ? KNOWN_COLLECTIONS.find((k) => k.contract.toLowerCase() === contract)
      : null);
  const local = known ? logoForKnownCollection(known.id) : spec.knownId ? logoForKnownCollection(spec.knownId) : null;
  return local || spec.logo || null;
}

function galleryTile(spec, { badge, onSelect } = {}) {
  const id = canonicalPickId(spec.id || knownPickId(spec.knownId) || contractPickId(spec.chain, spec.contract));
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fg-gallery-tile";
  btn.dataset.pickId = id;
  const pickSet = typeof onSelect === "function" ? addSelectedPickIds : selectedPickIds;
  if (pickSet.has(id) || pickSet.has(canonicalPickId(id))) btn.classList.add("is-selected");

  const art = document.createElement("span");
  art.className = "fg-gallery-art";
  const logo = galleryLogoForSpec(spec);
  if (logo) {
    const img = document.createElement("img");
    img.src = logo.startsWith("/") ? logo : `/${logo.replace(/^\//, "")}`;
    img.alt = "";
    img.width = 96;
    img.height = 96;
    img.decoding = "async";
    img.addEventListener("error", () => {
      if (!img.dataset.fgRetried && !logo.startsWith("/")) {
        img.dataset.fgRetried = "1";
        img.src = logo;
        return;
      }
      img.remove();
      art.textContent = (spec.name || "?").charAt(0).toUpperCase();
      art.classList.add("fg-gallery-art--letter");
    });
    art.appendChild(img);
  } else {
    art.textContent = (spec.name || "?").charAt(0).toUpperCase();
    art.classList.add("fg-gallery-art--letter");
  }

  const name = document.createElement("span");
  name.className = "fg-gallery-name";
  name.textContent = spec.name || "Collection";

  btn.appendChild(art);
  btn.appendChild(name);
  const countNum =
    badge != null && badge !== ""
      ? parseInt(String(badge), 10)
      : spec.count != null && !Number.isNaN(Number(spec.count))
        ? Number(spec.count)
        : null;
  if (countNum != null && !Number.isNaN(countNum)) {
    const owned = document.createElement("span");
    owned.className = "fg-gallery-owned";
    owned.textContent = countNum === 1 ? "1 owned" : `${countNum} owned`;
    btn.appendChild(owned);
  } else if (pickTab === "featured") {
    const pickKey = canonicalPickId(id);
    const entry = featuredEntryForPickId(pickKey);
    if (entry.status === "checking") {
      const owned = document.createElement("span");
      owned.className = "fg-gallery-owned fg-gallery-owned--pending";
      owned.textContent = "Checking…";
      btn.appendChild(owned);
    } else if (entry.status === "failed") {
      const owned = document.createElement("span");
      owned.className = "fg-gallery-owned fg-gallery-owned--failed";
      owned.textContent = "Couldn't check";
      btn.appendChild(owned);
    } else if (entry.status === "partial") {
      const known = entry.count ?? 0;
      const owned = document.createElement("span");
      owned.className = "fg-gallery-owned fg-gallery-owned--warn";
      owned.textContent = known > 0 ? `${known}+ owned (partial)` : "Incomplete check";
      owned.title = entry.message || "Could not load every NFT for an accurate count.";
      btn.appendChild(owned);
    } else if (entry.status === "ok" || entry.status === "zero") {
      const known = ownedCountForPickId(pickKey);
      if (known !== undefined) {
        const owned = document.createElement("span");
        owned.className = "fg-gallery-owned";
        if (known > 0) {
          owned.textContent = known === 1 ? "1 owned" : `${known} owned`;
        } else {
          owned.classList.add("fg-gallery-owned--warn");
          owned.textContent = "Not in wallet";
        }
        btn.appendChild(owned);
      }
    }
  }

  const check = document.createElement("span");
  check.className = "fg-gallery-check";
  check.setAttribute("aria-hidden", "true");
  check.textContent = "✓";
  btn.appendChild(check);

  btn.addEventListener("click", () => (typeof onSelect === "function" ? onSelect(id) : togglePick(id)));
  return btn;
}

export function renderPickGallery() {
  const gallery = $("fgPickGallery");
  const search = String($("fgPickSearch")?.value || "").trim().toLowerCase();
  if (!gallery) return;
  gallery.innerHTML = "";

  if (pickTab === "featured") {
    const items = searchKnownCollections("eth", search);
    for (const item of items) {
      const spec = specFromKnown(item);
      gallery.appendChild(
        galleryTile({ ...spec, knownId: item.id, logo: logoForKnownCollection(item.id) })
      );
    }
    const custom = $("scopedContractInput")?.value;
    if (isValidEvmContract(custom) && !search) {
      const id = contractPickId($("fgContractNet")?.value || "eth", custom);
      if (![...gallery.children].some((c) => c.dataset.pickId === id)) {
        gallery.appendChild(
          galleryTile({
            id,
            chain: $("fgContractNet")?.value || "eth",
            contract: custom.toLowerCase(),
            name: "Custom contract",
            source: "contract",
          })
        );
      }
    }
  } else {
    if (walletDiscovery.loading) {
      syncWalletScanPanel();
      return;
    }
    if (walletDiscovery.error) {
      const p = document.createElement("p");
      p.className = "fg-gallery-status fg-gallery-status--err";
      p.textContent = walletDiscovery.error;
      gallery.appendChild(p);
    }
    let items = walletDiscovery.items;
    if (search) {
      items = items.filter((s) => s.name.toLowerCase().includes(search) || s.contract.includes(search));
    }
    if (!items.length && !walletDiscovery.loading) {
      const p = document.createElement("p");
      p.className = "fg-gallery-status";
      p.textContent = walletDiscoverChain === "solana"
        ? "No collections found on Solana for these wallets yet."
        : "No collections found on this network. Try Featured or another network.";
      gallery.appendChild(p);
    }
    for (const spec of items) {
      const badge = spec.count != null ? String(spec.count) : undefined;
      gallery.appendChild(galleryTile(spec, { badge }));
    }
  }
  updatePickChrome();
}

function syncPickTabs() {
  document.querySelectorAll("[data-fg-pick-tab]").forEach((btn) => {
    const on = btn.getAttribute("data-fg-pick-tab") === pickTab;
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  const netRow = $("fgWalletNetRow");
  if (netRow) netRow.hidden = pickTab !== "wallet";
  const title = $("fgPickTitle");
  const lead = $("fgPickLead");
  if (title) title.textContent = "Pick your collections.";
  if (lead) lead.textContent = "Choose as many as you like.";
  const netTag = $("fgPickNetTag");
  if (netTag) netTag.hidden = pickTab !== "featured";
  if (pickTab !== "wallet") {
    const panel = $("fgWalletScanPanel");
    if (panel) panel.hidden = true;
    const search = $("fgPickSearch");
    if (search) search.hidden = false;
    const gallery = $("fgPickGallery");
    if (gallery) gallery.hidden = false;
    const contractDetails = document.querySelector("#fg-pane-pick .fg-contract-details");
    if (contractDetails) contractDetails.hidden = false;
  } else if (!walletDiscovery.loading) {
    syncWalletScanPanel();
  }
}

function updateWalletScanBar(fraction) {
  const fill = $("fgWalletScanBarFill");
  const bar = $("fgWalletScanBar");
  if (!fill) return;
  const indeterminate = fraction == null || Number.isNaN(fraction);
  fill.classList.toggle("fg-loading-bar__fill--indeterminate", indeterminate);
  if (indeterminate) {
    fill.style.width = "";
    if (bar) bar.setAttribute("aria-valuenow", "0");
  } else {
    const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    fill.style.width = `${pct}%`;
    if (bar) bar.setAttribute("aria-valuenow", String(pct));
  }
}

export function syncWalletScanPanel() {
  const panel = $("fgWalletScanPanel");
  const scanning = pane === "pick" && pickTab === "wallet" && walletDiscovery.loading;
  if (panel) {
    panel.hidden = !scanning;
    panel.setAttribute("aria-busy", scanning ? "true" : "false");
  }
  const search = $("fgPickSearch");
  if (search) search.hidden = scanning;
  const gallery = $("fgPickGallery");
  if (gallery) gallery.hidden = scanning;
  const contractDetails = document.querySelector("#fg-pane-pick .fg-contract-details");
  if (contractDetails) contractDetails.hidden = scanning;
  const status = $("fgWalletScanStatus");
  if (status) {
    status.textContent = walletDiscovery.scanMessage || "Scanning your wallet…";
  }
  updateWalletScanBar(walletDiscovery.scanProgress);
  syncBrandHero();
}

/** @param {{ message?: string, progress?: number|null }} opts — progress 0–1, or null for indeterminate */
export function setWalletScanProgress({ message, progress } = {}) {
  if (message != null && String(message).trim()) {
    walletDiscovery.scanMessage = String(message).trim();
  }
  if (progress !== undefined) {
    walletDiscovery.scanProgress = progress;
  }
  syncWalletScanPanel();
  const lead = $("fgPickLead");
  if (lead && pane === "pick" && pickTab === "wallet" && walletDiscovery.loading) {
    lead.textContent = walletDiscovery.scanMessage || "Finding collections in your wallet…";
  }
}

async function ensureWalletDiscovery() {
  const scanKey = `${getWalletScanKey()}|${walletDiscoverChain}`;
  if (walletDiscovery.scannedKey === scanKey && !walletDiscovery.loading && !walletDiscovery.error) {
    renderPickGallery();
    return;
  }
  walletDiscovery.loading = true;
  walletDiscovery.error = "";
  walletDiscovery.scanMessage = "Checking your wallets…";
  walletDiscovery.scanProgress = null;
  renderPickGallery();
  syncWalletScanPanel();
  try {
    const rows = await onDiscoverWallet?.(walletDiscoverChain);
    walletDiscovery.chain = walletDiscoverChain;
    walletDiscovery.items = rows || [];
    walletPickSpecs.clear();
    for (const spec of walletDiscovery.items) {
      walletPickSpecs.set(spec.id, spec);
    }
  } catch (e) {
    walletDiscovery.error = String(e?.message || "Could not scan wallet.");
    walletDiscovery.items = [];
  } finally {
    walletDiscovery.loading = false;
    walletDiscovery.scanMessage = "";
    walletDiscovery.scanProgress = null;
    walletDiscovery.scannedKey = `${getWalletScanKey()}|${walletDiscoverChain}`;
    featuredStore.mergePositiveCounts(walletDiscoverChain, walletDiscovery.items, getWalletScanKey());
    syncWalletScanPanel();
    renderPickGallery();
    updatePickChrome();
    const lead = $("fgPickLead");
    if (lead && pickTab === "wallet") lead.textContent = "Choose as many as you like.";
  }
}

export function syncProductDom() {
  if (!isProductFlow()) return;

  const panes = ["fg-pane-paste", "fg-pane-pick", "fg-pane-loading", "fg-pane-flex"];
  const map = { paste: "fg-pane-paste", pick: "fg-pane-pick", loading: "fg-pane-loading", flex: "fg-pane-flex" };
  for (const id of panes) {
    const el = $(id);
    if (el) el.hidden = map[pane] !== id;
  }

  const header = $("fgAppHeader");
  const back = $("fgAppBack");
  const progress = $("fgAppProgress");
  if (header) {
    header.classList.toggle("fg-app-header--paste", pane === "paste");
    header.classList.toggle("fg-app-header--pick", pane === "pick");
    header.classList.toggle("fg-app-header--flex", pane === "flex");
    header.classList.toggle("fg-app-header--loading", pane === "loading");
  }
  if (back) {
    back.hidden = false;
    back.setAttribute("aria-hidden", pane === "paste" ? "true" : "false");
  }
  if (progress) progress.textContent = "";

  const gridStage = $("gridStageWrapper");
  const prefetch = isProductLoadingGateActive();
  if (pane === "flex") {
    if (gridStage) gridStage.hidden = false;
    document.body.dataset.fgOnGrid = "1";
  } else if (gridStage && pane !== "flex") {
    if (pane !== "loading" || !prefetch) gridStage.hidden = true;
    if (pane !== "flex") delete document.body.dataset.fgOnGrid;
  }

  document.body.dataset.fgFlow = pane;

  if (pane === "loading") setFlowLoadingProgress(null);
  if (pane !== "loading") {
    setLoadingExtrasVisible(false);
    delete document.body.dataset.fgLoadingGate;
  }

  syncBrandHero();
}

function setLoadingExtrasVisible(show) {
  const extras = $("fgLoadingExtras");
  if (extras) extras.hidden = !show;
}

function beginLoadingExtras() {
  setLoadingExtrasVisible(false);
  document.body.dataset.fgLoadingGate = "1";
  try {
    window.__fgRenderUiForPrefetch?.();
  } catch (_) {}
  loadingSkipRequested = false;
}

function endLoadingExtras() {
  setLoadingExtrasVisible(false);
  delete document.body.dataset.fgLoadingGate;
  loadingSkipRequested = false;
}

/**
 * Stay on loading after grid build — prefetch tiles + skip button.
 * @param {{ isStale?: () => boolean }} opts
 */
export async function waitForProductLoadingGate({ isStale = () => false } = {}) {
  beginLoadingExtras();
  const start = Date.now();

  return new Promise((resolve) => {
    const tick = () => {
      if (isStale()) {
        endLoadingExtras();
        resolve("stale");
        return;
      }

      const { total, loaded, failed } = getImageLoadSnapshot();
      const settled = total ? Math.min(total, loaded + failed) : 0;
      const elapsed = Date.now() - start;
      if (total > 0) {
        setFlowLoadingProgress(settled / total);
        const pending = Math.max(0, total - settled);
        if (failed > 0) {
          setFlowLoadingMessage(
            `Loading artwork… ${settled} of ${total} (${failed} failed, ${pending} pending)`
          );
        } else {
          setFlowLoadingMessage(`Loading artwork… ${settled} of ${total}`);
        }
      } else {
        setFlowLoadingProgress(null);
        setFlowLoadingMessage(elapsed < 800 ? "Gathering the gang…" : "Building your FlexGrid…");
      }

      const minDone = elapsed >= LOADING_GATE_MIN_MS;
      const artReady = total === 0 ? minDone : settled >= total;
      const timedOut = elapsed >= LOADING_GATE_MAX_MS;
      const slow = elapsed >= 12000 && total > 0 && settled < total;
      const paneElapsed = Date.now() - (productLoadingPaneStartedAt || start);
      const paneMinDone = paneElapsed >= LOADING_PANE_MIN_MS;
      const canOfferSkip =
        paneMinDone &&
        (slow || (timedOut && !artReady) || (failed > 0 && settled >= total));
      setLoadingExtrasVisible(canOfferSkip);

      const canLeaveLoading =
        paneMinDone && (loadingSkipRequested || (minDone && artReady) || timedOut);

      if (canLeaveLoading) {
        endLoadingExtras();
        resolve(loadingSkipRequested ? "skip" : timedOut ? "timeout" : "ready");
        return;
      }
      setTimeout(tick, 220);
    };
    tick();
  });
}

export function isProductLoadingGateActive() {
  return document.body.dataset.fgLoadingGate === "1";
}

/** Keep build animation on screen at least LOADING_PANE_MIN_MS from Make FlexGrid. */
export async function ensureMinimumLoadingPaneTime() {
  const t0 = productLoadingPaneStartedAt || Date.now();
  const remain = LOADING_PANE_MIN_MS - (Date.now() - t0);
  if (remain <= 0) return;
  setFlowLoadingMessage("Putting it all together…");
  await new Promise((r) => setTimeout(r, remain));
}

export function setFlowLoadingMessage(msg) {
  const el = $("fgLoadingStatus");
  if (el) el.textContent = msg || "Finding your goodies…";
}

/** @param {number|null|undefined} fraction 0–1, or null for indeterminate bar */
export function setFlowLoadingProgress(fraction) {
  const fill = $("fgLoadingBarFill");
  const bar = $("fgLoadingBar");
  if (!fill) return;
  const indeterminate = fraction == null || Number.isNaN(fraction);
  fill.classList.toggle("fg-loading-bar__fill--indeterminate", indeterminate);
  if (indeterminate) {
    fill.style.width = "";
    if (bar) bar.setAttribute("aria-valuenow", "0");
  } else {
    fill.style.transform = "none";
    const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    fill.style.width = `${pct}%`;
    if (bar) bar.setAttribute("aria-valuenow", String(pct));
  }
}

export function productFlowBack() {
  if (pane === "pick") {
    setFlowPane("paste");
    return;
  }
  if (pane === "flex") {
    setFlowPane("pick");
    window.__fgProductLeaveGrid?.();
  }
}

export function applyWalletDiscoveryResults(chain, collections) {
  walletDiscovery.chain = chain;
  walletDiscovery.loading = false;
  walletDiscovery.error = "";
  walletDiscovery.items = [];
  walletPickSpecs.clear();
  for (const c of collections || []) {
    const spec = specFromWalletCollection(c, chain);
    if (!spec.logo && c.logo) spec.logo = c.logo;
    spec.count = c.count ?? c.nfts?.length ?? 0;
    walletDiscovery.items.push(spec);
    walletPickSpecs.set(spec.id, spec);
  }
  walletDiscovery.scannedKey = `${getWalletScanKey()}|${chain}`;
  featuredStore.mergePositiveCounts(chain, walletDiscovery.items, getWalletScanKey());
  if (pane === "pick") renderPickGallery();
  updatePickChrome();
}

export function initProductFlow({
  onWalletContinue,
  syncWalletsFromInput,
  makeFlexGrid,
  discoverWallet,
  queryFeaturedOwnership,
  getImageLoadSnapshot: getImageLoadSnapshotFn,
}) {
  document.body.classList.add("fg-product", "fg-app-v3");
  const queryOwnedFn =
    queryFeaturedOwnership ||
    (typeof window !== "undefined" ? window.__fgQueryFeaturedOwnership : null);
  onWalletNext = onWalletContinue;
  syncLegacyWallets = syncWalletsFromInput;
  onMakeFlexGrid = makeFlexGrid;
  onDiscoverWallet = discoverWallet;
  onQueryFeaturedOwnership = queryOwnedFn;
  featuredStore.setQueryCount(async (wallets, chain, contract) => {
    if (isPreviewFixtureActive()) {
      const want = String(contract || "").trim().toLowerCase();
      const rows = buildPreviewNftPack(getPreviewScenario() || "small") || [];
      let n = 0;
      for (const row of rows) {
        const c = String(row?.contract?.address || row?.contractAddress || "")
          .trim()
          .toLowerCase();
        if (c === want) n += 1;
      }
      return n;
    }
    await waitForAppConfigReady();
    if (typeof queryOwnedFn !== "function") throw new Error("Ownership query unavailable");
    return queryOwnedFn(wallets, chain, contract);
  });
  featuredStore.setOnChange(() => {
    if (pane !== "pick") return;
    renderPickGallery();
    updatePickChrome();
  });
  if (typeof getImageLoadSnapshotFn === "function") {
    getImageLoadSnapshot = getImageLoadSnapshotFn;
  }

  $("fgLoadingGo")?.addEventListener("click", () => {
    loadingSkipRequested = true;
        setFlowLoadingMessage("Opening your FlexGrid…");
  });

  const params = new URLSearchParams(window.location.search);
  const slug = params.get("collection");
  if (slug) {
    const hit = KNOWN_COLLECTIONS.find((k) => k.id === slug || k.name.toLowerCase() === slug.toLowerCase());
    if (hit) {
      selectedPickIds.add(knownPickId(hit.id));
      pane = "pick";
    }
  }

  const devWallet = getDevTestWallet();
  hydrateWalletRows(devWallet ? [devWallet] : []);

  $("fgContinueWallet")?.addEventListener("click", () => {
    syncWalletRowsToLegacyTextarea();
    const nextKey = getWalletScanKey();
    if (nextKey && nextKey !== featuredWalletKeyCache) {
      invalidateFeaturedOwnership();
      featuredWalletKeyCache = nextKey;
    }
    onWalletNext?.();
  });

  $("fgAddWallet")?.addEventListener("click", () => {
    const wrap = $("fgWalletRows");
    if (!wrap || wrap.querySelectorAll(".fg-wallet-row").length >= MAX_WALLET_ADDRESSES) return;
    wrap.appendChild(createWalletRow(""));
    syncWalletRowsToLegacyTextarea();
    updateNextBtn();
  });

  $("fgAppBack")?.addEventListener("click", () => window.flexgridFlowBack?.());

  document.querySelectorAll("[data-fg-pick-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pickTab = btn.getAttribute("data-fg-pick-tab") === "wallet" ? "wallet" : "featured";
      syncPickTabs();
      if (pickTab === "wallet") void ensureWalletDiscovery();
      else renderPickGallery();
    });
  });

  document.querySelectorAll("[data-fg-wallet-net]").forEach((btn) => {
    btn.addEventListener("click", () => {
      walletDiscoverChain = btn.getAttribute("data-fg-wallet-net") || "eth";
      document.querySelectorAll("[data-fg-wallet-net]").forEach((b) => {
        b.classList.toggle("is-on", b === btn);
      });
      applyChainToHiddenSelect(walletDiscoverChain);
      walletDiscovery.scannedKey = "";
      void ensureWalletDiscovery();
    });
  });

  $("fgPickSearch")?.addEventListener("input", () => renderPickGallery());

  $("fgContractApply")?.addEventListener("click", () => {
    const contract = String($("scopedContractInput")?.value || "").trim();
    const chain = String($("fgContractNet")?.value || "eth");
    if (!isValidEvmContract(contract)) return;
    const id = contractPickId(chain, contract);
    selectedPickIds.add(id);
    pickTab = "featured";
    syncPickTabs();
    renderPickGallery();
    updatePickChrome();
  });

  $("fgMakeFlexGrid")?.addEventListener("click", () => {
    if (!selectedPickIds.size || $("fgMakeFlexGrid")?.disabled) return;
    const btn = $("fgMakeFlexGrid");
    if (btn) btn.disabled = true;
    setFlowPane("loading");
    setFlowLoadingMessage("Finding your goodies…");
    void onMakeFlexGrid?.(getSelectedPickIds(), walletPickSpecs);
  });

  window.__fgOnMakeFlexBusy = (busy) => {
    updatePickChrome();
    const b = $("fgMakeFlexGrid");
    if (b && !busy && selectedPickIds.size > 0) b.disabled = false;
  };

  $("fgShuffleBtn")?.addEventListener("click", () => $("gridShuffleBtn")?.click());
  $("fgRetryMissingBtn")?.addEventListener("click", () => $("retryBtn")?.click());
  $("fgRemoveMissingBtn")?.addEventListener("click", () => $("removeUnloadedBtn")?.click());
  $("fgOptionsBtn")?.addEventListener("click", () => openOptionsSheet());
  $("fgEditClose")?.addEventListener("click", () => closeOptionsSheet());

  $("fgEditSheet")?.addEventListener("click", (e) => {
    if (e.target === $("fgEditSheet")) closeOptionsSheet();
  });

  $("fgOptTileBorder")?.addEventListener("change", (e) => {
    if (!state) return;
    state.settingsTileBorder = !!e.target.checked;
    try {
      window.__fgApplySettingsToGrids?.();
    } catch (_) {}
  });
  $("fgOptPbloBranding")?.addEventListener("change", (e) => {
    if (!state) return;
    state.settingsShowPbloBranding = !!e.target.checked;
    try {
      window.__fgSyncWatermark?.();
    } catch (_) {}
  });

  $("fgOptAddCollection")?.addEventListener("click", () => openAddCollectionSheet());
  $("fgAddCollectionClose")?.addEventListener("click", () => closeAddCollectionSheet());
  $("fgAddCollectionSheet")?.addEventListener("click", (e) => {
    if (e.target === $("fgAddCollectionSheet")) closeAddCollectionSheet();
  });
  $("fgAddPickSearch")?.addEventListener("input", () => renderAddPickGallery());
  document.querySelectorAll("[data-fg-add-pick-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      addPickTab = btn.getAttribute("data-fg-add-pick-tab") === "wallet" ? "wallet" : "featured";
      document.querySelectorAll("[data-fg-add-pick-tab]").forEach((b) => {
        const on = b.getAttribute("data-fg-add-pick-tab") === addPickTab;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-selected", on ? "true" : "false");
      });
      const netRow = $("fgAddWalletNetRow");
      if (netRow) netRow.hidden = addPickTab !== "wallet";
      if (addPickTab === "wallet") {
        walletDiscoverChain = addWalletDiscoverChain;
        void ensureWalletDiscovery();
      }
      renderAddPickGallery();
    });
  });
  document.querySelectorAll("[data-fg-add-wallet-net]").forEach((btn) => {
    btn.addEventListener("click", () => {
      addWalletDiscoverChain = btn.getAttribute("data-fg-add-wallet-net") || "eth";
      walletDiscoverChain = addWalletDiscoverChain;
      document.querySelectorAll("[data-fg-add-wallet-net]").forEach((b) => {
        b.classList.toggle("is-on", b === btn);
      });
      walletDiscovery.scannedKey = "";
      void ensureWalletDiscovery();
    });
  });
  $("fgAddCollectionApply")?.addEventListener("click", async () => {
    if (!addSelectedPickIds.size) return;
    const btn = $("fgAddCollectionApply");
    if (btn) btn.disabled = true;
    try {
      const specs = resolvePickSpecs(addSelectedPickIds, walletPickSpecs);
      await window.__fgMergeProductCollections?.(specs);
      addSelectedPickIds.clear();
      closeAddCollectionSheet();
      try {
        window.__fgRenderCollectionsList?.();
        window.__fgRenderOptionsNftPanel?.();
      } catch (_) {}
    } finally {
      updateAddPickChrome();
    }
  });

  initRainbowPhrases();

  syncPickTabs();
  syncProductDom();
  if (pane === "pick") {
    renderPickGallery();
    updatePickChrome();
  }

  bindHeroVideoGestureKick();
  kickHeroVideos(document);
}

let optionsSidebarHome = null;

function toggleAddPick(id) {
  const canon = canonicalPickId(id);
  if (addSelectedPickIds.has(canon)) {
    addSelectedPickIds.delete(canon);
    for (const k of [...addSelectedPickIds]) {
      if (canonicalPickId(k) === canon) addSelectedPickIds.delete(k);
    }
  } else {
    addSelectedPickIds.add(canon);
    if (addPickTab === "featured") {
      scheduleFeaturedOwnershipForPick(parsePickId(canon));
    }
  }
  updateAddPickChrome();
  renderAddPickGallery();
}

function updateAddPickChrome() {
  const count = $("fgAddPickCount");
  const btn = $("fgAddCollectionApply");
  const n = addSelectedPickIds.size;
  if (count) {
    count.textContent =
      n === 0 ? "0 selected to add" : n === 1 ? "1 selected to add" : `${n} selected to add`;
  }
  if (btn) btn.disabled = n === 0;
}

function renderAddPickGallery() {
  const gallery = $("fgAddPickGallery");
  const search = String($("fgAddPickSearch")?.value || "").trim().toLowerCase();
  if (!gallery) return;
  gallery.innerHTML = "";
  const prevTab = pickTab;
  pickTab = addPickTab;
  try {
    if (addPickTab === "featured") {
      const items = searchKnownCollections("eth", search);
      for (const item of items) {
        const spec = specFromKnown(item);
        const btn = galleryTile(
          { ...spec, knownId: item.id, logo: logoForKnownCollection(item.id) },
          { onSelect: toggleAddPick },
        );
        if (addSelectedPickIds.has(canonicalPickId(btn.dataset.pickId))) btn.classList.add("is-selected");
        gallery.appendChild(btn);
      }
    } else {
      if (walletDiscovery.loading) {
        const p = document.createElement("p");
        p.className = "fg-gallery-status";
        p.textContent = "Scanning your wallet…";
        gallery.appendChild(p);
        return;
      }
      let items = walletDiscovery.items;
      if (search) {
        items = items.filter(
          (s) => s.name.toLowerCase().includes(search) || s.contract.includes(search),
        );
      }
      for (const spec of items) {
        const btn = galleryTile(spec, {
          badge: spec.count != null ? String(spec.count) : undefined,
          onSelect: toggleAddPick,
        });
        if (addSelectedPickIds.has(canonicalPickId(btn.dataset.pickId))) btn.classList.add("is-selected");
        gallery.appendChild(btn);
      }
    }
  } finally {
    pickTab = prevTab;
  }
}

function openAddCollectionSheet() {
  const sheet = $("fgAddCollectionSheet");
  if (!sheet) return;
  addSelectedPickIds.clear();
  addPickTab = "featured";
  addWalletDiscoverChain = walletDiscoverChain || "eth";
  $("fgAddPickSearch") && ($("fgAddPickSearch").value = "");
  document.querySelectorAll("[data-fg-add-pick-tab]").forEach((b) => {
    const on = b.getAttribute("data-fg-add-pick-tab") === "featured";
    b.classList.toggle("is-on", on);
  });
  const netRow = $("fgAddWalletNetRow");
  if (netRow) netRow.hidden = true;
  updateAddPickChrome();
  renderAddPickGallery();
  sheet.hidden = false;
  document.body.classList.add("fg-add-collection-open");
}

function closeAddCollectionSheet() {
  const sheet = $("fgAddCollectionSheet");
  if (sheet) sheet.hidden = true;
  document.body.classList.remove("fg-add-collection-open");
  addSelectedPickIds.clear();
}

function openOptionsSheet() {
  const sheet = $("fgEditSheet");
  const host = $("fgEditSheetHost");
  if (!sheet || !host) return;
  const sidebar = document.querySelector(".fg-editor-sidebar");
  if (sidebar) {
    if (!optionsSidebarHome) optionsSidebarHome = sidebar.parentElement;
    host.appendChild(sidebar);
    syncOptionsPanelToggles();
    try {
      window.__fgRenderCollectionsList?.();
      window.__fgRenderOptionsNftPanel?.();
    } catch (_) {}
  }
  sheet.hidden = false;
  document.body.classList.add("fg-options-open");
}

function closeOptionsSheet() {
  const sheet = $("fgEditSheet");
  const sidebar = document.querySelector(".fg-editor-sidebar");
  if (sidebar && optionsSidebarHome) {
    try {
      optionsSidebarHome.appendChild(sidebar);
    } catch (_) {}
  }
  if (sheet) sheet.hidden = true;
  document.body.classList.remove("fg-options-open");
}

function syncOptionsPanelToggles() {
  const tb = $("fgOptTileBorder");
  const pb = $("fgOptPbloBranding");
  if (tb) tb.checked = !!state?.settingsTileBorder;
  if (pb) pb.checked = !!state?.settingsShowPbloBranding;
}

export function refreshWalletUiFromLegacy() {
  hydrateWalletRows(splitAddresses(String($("walletInput")?.value || "").replace(/\n/g, " ")));
}

export function onWalletLoadComplete() {
  /* Legacy hook — product flow does not use mandatory NFT pick screen. */
}

export function applyDiscoveryScope() {
  /* Legacy no-op for product flow. */
}