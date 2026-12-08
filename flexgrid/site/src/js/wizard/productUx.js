/**
 * FlexGrid product funnel — Phase A shell, wallet rows, find-your-NFTs screen.
 * Keeps #walletInput / #chainSelect in sync for existing parse + load logic.
 */

import { MAX_WALLET_ADDRESSES } from "../core/constants.js";
import {
  isValidEvmWalletAddress,
  isValidSolanaWalletAddress,
} from "../wallets/walletValidation.js";
import {
  KNOWN_COLLECTIONS,
  knownCollectionsForChain,
  searchKnownCollections,
  isValidEvmContract,
} from "../collections/knownCollections.js";
import { applyChainToHiddenSelect, CHAIN_LABELS } from "./chainStep.js";

/** @typedef {'collections' | 'explore'} ProductSearchMode */

const EXPLORE_CHAINS = ["eth", "base", "apechain", "solana"];

let searchMode = /** @type {ProductSearchMode} */ ("collections");
let selectedCollectionId = "";
let exploreChain = "eth";
let manualContractChain = "eth";
let onLetsGo = null;
let onFindContinue = null;
let syncLegacyWallets = null;

function $(id) {
  return document.getElementById(id);
}

export function getProductSearchMode() {
  return searchMode;
}

export function getSelectedKnownCollection() {
  if (!selectedCollectionId) return null;
  return KNOWN_COLLECTIONS.find((k) => k.id === selectedCollectionId) || null;
}

function chainLabel(key) {
  return CHAIN_LABELS[key] || key;
}

/** Sync visible wallet row inputs → hidden #walletInput (newline-separated). */
export function syncWalletRowsToLegacyTextarea() {
  const legacy = $("walletInput");
  const wrap = $("fgWalletRows");
  if (!legacy || !wrap) return;
  const inputs = [...wrap.querySelectorAll(".fg-wallet-row-input")];
  const parts = [];
  for (const inp of inputs) {
    const v = String(inp.value || "").trim();
    if (v) parts.push(v);
  }
  legacy.value = parts.join("\n");
  syncLegacyWallets?.();
}

function isValidWalletForExplore(addr, chain) {
  const a = String(addr || "").trim();
  if (!a) return false;
  if (chain === "solana") return isValidSolanaWalletAddress(a);
  return isValidEvmWalletAddress(a);
}

function walletRowsValid(chainForValidate = null) {
  const wrap = $("fgWalletRows");
  if (!wrap) return false;
  const inputs = [...wrap.querySelectorAll(".fg-wallet-row-input")];
  const filled = inputs.map((i) => String(i.value || "").trim()).filter(Boolean);
  if (!filled.length) return false;
  const chain = chainForValidate || exploreChain;
  return filled.every((a) =>
    chainForValidate
      ? isValidWalletForExplore(a, chain)
      : isValidEvmWalletAddress(a) || isValidSolanaWalletAddress(a)
  );
}

function updateLetsGoButton() {
  const btn = $("walletLetsGoBtn") || $("walletNextBtn");
  if (btn) btn.disabled = !walletRowsValid();
}

function createWalletRow(value = "", { removable = true } = {}) {
  const row = document.createElement("div");
  row.className = "fg-wallet-row";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "fg-wallet-row-input";
  input.placeholder = "0x… or Solana address";
  input.autocomplete = "off";
  input.autocapitalize = "none";
  input.spellcheck = false;
  input.inputMode = "text";
  input.value = value;

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "fg-wallet-remove";
  remove.setAttribute("aria-label", "Remove wallet");
  remove.textContent = "×";
  remove.disabled = !removable;

  input.addEventListener("input", () => {
    syncWalletRowsToLegacyTextarea();
    updateLetsGoButton();
  });

  input.addEventListener("paste", (e) => {
    const text = e.clipboardData?.getData("text") || "";
    const parts = splitPastedWallets(text);
    if (parts.length > 1) {
      e.preventDefault();
      addWalletRowsFromList(parts);
    }
  });

  remove.addEventListener("click", () => {
    const wrap = $("fgWalletRows");
    if (!wrap) return;
    const rows = wrap.querySelectorAll(".fg-wallet-row");
    if (rows.length <= 1) {
      input.value = "";
      syncWalletRowsToLegacyTextarea();
      updateLetsGoButton();
      return;
    }
    row.remove();
    refreshWalletRemoveStates();
    syncWalletRowsToLegacyTextarea();
    updateLetsGoButton();
  });

  row.appendChild(input);
  row.appendChild(remove);
  return row;
}

function refreshWalletRemoveStates() {
  const wrap = $("fgWalletRows");
  if (!wrap) return;
  const rows = [...wrap.querySelectorAll(".fg-wallet-row")];
  rows.forEach((row, idx) => {
    const btn = row.querySelector(".fg-wallet-remove");
    if (btn) btn.disabled = rows.length <= 1 && idx === 0;
  });
}

function splitPastedWallets(text) {
  return String(text || "")
    .split(/[\s,;]+/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

function addWalletRowsFromList(addresses) {
  const wrap = $("fgWalletRows");
  if (!wrap || !addresses.length) return;
  const existing = [...wrap.querySelectorAll(".fg-wallet-row-input")].map((i) =>
    String(i.value || "").trim()
  );
  const merged = [...existing];
  const seen = new Set(existing.filter(Boolean));
  for (const a of addresses) {
    if (seen.has(a) || merged.length >= MAX_WALLET_ADDRESSES) continue;
    if (merged.length === 1 && !merged[0]) {
      merged[0] = a;
    } else {
      merged.push(a);
    }
    seen.add(a);
  }
  wrap.innerHTML = "";
  merged.slice(0, MAX_WALLET_ADDRESSES).forEach((addr, i) => {
    wrap.appendChild(createWalletRow(addr, { removable: i > 0 || merged.length > 1 }));
  });
  if (!wrap.children.length) wrap.appendChild(createWalletRow(""));
  refreshWalletRemoveStates();
  syncWalletRowsToLegacyTextarea();
  updateLetsGoButton();
}

function hydrateWalletRowsFromLegacy() {
  const legacy = $("walletInput");
  const wrap = $("fgWalletRows");
  if (!legacy || !wrap) return;
  const parts = splitPastedWallets(legacy.value.replace(/\n/g, " "));
  wrap.innerHTML = "";
  if (!parts.length) {
    wrap.appendChild(createWalletRow(""));
  } else {
    parts.slice(0, MAX_WALLET_ADDRESSES).forEach((p, i) => {
      wrap.appendChild(createWalletRow(p, { removable: parts.length > 1 || i > 0 }));
    });
  }
  refreshWalletRemoveStates();
  updateLetsGoButton();
}

function setSearchMode(mode) {
  searchMode = mode === "explore" ? "explore" : "collections";
  document.querySelectorAll(".fg-mode-card[data-fg-mode]").forEach((el) => {
    const on = el.dataset.fgMode === searchMode;
    el.classList.toggle("is-selected", on);
    el.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const collPanel = $("fgFindPanelCollections");
  const explorePanel = $("fgFindPanelExplore");
  if (collPanel) collPanel.hidden = searchMode !== "collections";
  if (explorePanel) explorePanel.hidden = searchMode !== "explore";
  updateFindContinueButton();
}

function renderCuratedList(query = "") {
  const list = $("fgCuratedList");
  const chainHint = $("fgManualContractChainWrap");
  if (!list) return;

  const scoped = $("scopedContractInput");
  const manual = String(scoped?.value || "").trim();
  const isManual = isValidEvmContract(manual);

  if (chainHint) {
    chainHint.hidden = !isManual || !!selectedCollectionId;
  }

  let chain = manualContractChain;
  if (selectedCollectionId) {
    const picked = getSelectedKnownCollection();
    if (picked) chain = picked.chain;
  } else if (!isManual) {
    chain = "eth";
  }

  const items = isManual ? [] : searchKnownCollections(chain, query);

  list.innerHTML = "";
  if (isManual && !selectedCollectionId) {
    const p = document.createElement("p");
    p.className = "fg-find-hint";
    p.textContent = `Contract detected — choose network below, then continue.`;
    list.appendChild(p);
    updateFindContinueButton();
    return;
  }

  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fg-curated-pick";
    btn.dataset.collectionId = item.id;
    if (item.id === selectedCollectionId) btn.classList.add("is-selected");

    const av = document.createElement("span");
    av.className = "fg-curated-avatar";
    av.textContent = (item.name || "?").charAt(0).toUpperCase();
    av.setAttribute("aria-hidden", "true");

    const meta = document.createElement("span");
    meta.className = "fg-curated-meta";
    const name = document.createElement("span");
    name.className = "fg-curated-name";
    name.textContent = item.name;
    const net = document.createElement("span");
    net.className = "fg-curated-net";
    net.textContent = chainLabel(item.chain);

    meta.appendChild(name);
    meta.appendChild(net);
    btn.appendChild(av);
    btn.appendChild(meta);

    btn.addEventListener("click", () => {
      selectedCollectionId = item.id;
      if (scoped) scoped.value = item.contract;
      const poly = $("polygonContractInput");
      if (poly) poly.value = item.contract;
      const search = $("knownCollectionSearch");
      if (search) search.value = item.name;
      applyChainToHiddenSelect(item.chain);
      renderCuratedList(query);
      updateFindContinueButton();
    });

    list.appendChild(btn);
  }

  if (!items.length && !isManual) {
    const empty = document.createElement("p");
    empty.className = "fg-find-hint";
    empty.textContent = query
      ? "No matches in our directory yet. Paste a contract address below."
      : "Browse popular collections above or paste a contract.";
    list.appendChild(empty);
  }

  updateFindContinueButton();
}

function syncExploreChainUi() {
  document.querySelectorAll(".fg-chain-pick[data-explore-chain]").forEach((btn) => {
    const on = btn.dataset.exploreChain === exploreChain;
    btn.classList.toggle("is-selected", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  applyChainToHiddenSelect(exploreChain);
  updateLetsGoButton();
  updateFindContinueButton();
}

function updateFindContinueButton() {
  const btn = $("fgFindContinueBtn");
  if (!btn) return;
  let ok = false;
  if (searchMode === "explore") {
    ok = walletRowsValid(exploreChain) && EXPLORE_CHAINS.includes(exploreChain);
  } else {
    const picked = getSelectedKnownCollection();
    const scoped = $("scopedContractInput");
    const manual = String(scoped?.value || "").trim();
    if (picked) ok = true;
    else if (isValidEvmContract(manual)) {
      const c = manualContractChain;
      ok = c === "polygon" || isValidEvmContract(manual);
    }
  }
  btn.disabled = !ok;
}

function applyCollectionUrlParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("collection");
    if (!slug) return;
    const hit = KNOWN_COLLECTIONS.find(
      (k) => k.id === slug || k.name.toLowerCase() === slug.toLowerCase()
    );
    if (!hit) return;
    selectedCollectionId = hit.id;
    searchMode = "collections";
    const scoped = $("scopedContractInput");
    if (scoped) scoped.value = hit.contract;
    applyChainToHiddenSelect(hit.chain);
  } catch (_) {}
}

export function applyProductFindToLegacyScope() {
  if (searchMode === "explore") {
    document.querySelector('.fg-mode-btn[data-wallet-mode="full"]')?.click();
    applyChainToHiddenSelect(exploreChain);
    return { mode: "full", chain: exploreChain };
  }

  document.querySelector('.fg-mode-btn[data-wallet-mode="collection"]')?.click();
  const picked = getSelectedKnownCollection();
  let chain = manualContractChain;
  if (picked) {
    chain = picked.chain;
    applyChainToHiddenSelect(picked.chain);
    const scoped = $("scopedContractInput");
    if (scoped) scoped.value = picked.contract;
    const poly = $("polygonContractInput");
    if (poly) poly.value = picked.contract;
    return { mode: "collection", chain, contract: picked.contract };
  }
  const manual = String($("scopedContractInput")?.value || "").trim();
  applyChainToHiddenSelect(manualContractChain);
  const poly = $("polygonContractInput");
  if (poly && isValidEvmContract(manual)) poly.value = manual;
  return { mode: "collection", chain: manualContractChain, contract: manual };
}

export function initProductUx({
  onWalletLetsGo,
  onFindContinue: onFindCont,
  syncWalletsFromInput,
}) {
  onLetsGo = onWalletLetsGo;
  onFindContinue = onFindCont;
  syncLegacyWallets = syncWalletsFromInput;

  document.body.classList.add("fg-product");

  applyCollectionUrlParam();

  hydrateWalletRowsFromLegacy();

  const addBtn = $("fgAddWalletBtn");
  if (addBtn) {
    addBtn.addEventListener("click", () => {
      const wrap = $("fgWalletRows");
      if (!wrap) return;
      const count = wrap.querySelectorAll(".fg-wallet-row").length;
      if (count >= MAX_WALLET_ADDRESSES) return;
      wrap.appendChild(createWalletRow("", { removable: true }));
      refreshWalletRemoveStates();
      const last = wrap.querySelector(".fg-wallet-row:last-child input");
      last?.focus();
    });
  }

  const letsGo = $("walletLetsGoBtn") || $("walletNextBtn");
  if (letsGo) {
    letsGo.textContent = "Let's go";
    letsGo.addEventListener("click", () => {
      syncWalletRowsToLegacyTextarea();
      onLetsGo?.();
    });
  }

  document.querySelectorAll(".fg-mode-card[data-fg-mode]").forEach((card) => {
    card.addEventListener("click", () => setSearchMode(card.dataset.fgMode));
  });

  const curatedSearch = $("fgCuratedSearch");
  if (curatedSearch) {
    curatedSearch.addEventListener("input", () => {
      selectedCollectionId = "";
      renderCuratedList(curatedSearch.value);
    });
  }

  const scoped = $("scopedContractInput");
  if (scoped) {
    scoped.addEventListener("input", () => {
      selectedCollectionId = "";
      renderCuratedList(curatedSearch?.value || "");
    });
  }

  const knownLegacy = $("knownCollectionSearch");
  if (knownLegacy && curatedSearch) {
    knownLegacy.addEventListener("input", () => {
      curatedSearch.value = knownLegacy.value;
      renderCuratedList(knownLegacy.value);
    });
  }

  document.querySelectorAll(".fg-chain-pick[data-explore-chain]").forEach((btn) => {
    btn.addEventListener("click", () => {
      exploreChain = btn.dataset.exploreChain || "eth";
      syncExploreChainUi();
    });
  });

  document.querySelectorAll(".fg-chain-pick[data-manual-chain]").forEach((btn) => {
    btn.addEventListener("click", () => {
      manualContractChain = btn.dataset.manualChain || "eth";
      document.querySelectorAll(".fg-chain-pick[data-manual-chain]").forEach((b) => {
        const on = b.dataset.manualChain === manualContractChain;
        b.classList.toggle("is-selected", on);
      });
      renderCuratedList(curatedSearch?.value || "");
    });
  });

  const findBtn = $("fgFindContinueBtn");
  if (findBtn) {
    findBtn.addEventListener("click", () => {
      syncWalletRowsToLegacyTextarea();
      applyProductFindToLegacyScope();
      onFindContinue?.();
    });
  }

  setSearchMode(searchMode);
  syncExploreChainUi();
  renderCuratedList("");
  updateLetsGoButton();
}

export function refreshProductWalletUi() {
  hydrateWalletRowsFromLegacy();
}