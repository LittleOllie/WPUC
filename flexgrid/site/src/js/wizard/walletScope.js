import { CHAIN_LABELS } from "./chainStep.js";
import {
  isValidEvmContract,
  knownCollectionsForChain,
  searchKnownCollections,
} from "../collections/knownCollections.js";

let loadMode = "full";
let pickedKnownId = "";
let onScopeChange = null;

function $(id) {
  return document.getElementById(id);
}

export function getWalletLoadMode() {
  return loadMode === "collection" ? "collection" : "full";
}

export function syncWalletChainPill(chain) {
  const key = String(chain || "").trim().toLowerCase();
  const label = key ? CHAIN_LABELS[key] || key : "Pick a chain";
  const pill = $("walletChainPill");
  if (pill) pill.textContent = label;
}

function setCollectionPanelVisible(show) {
  const panel = $("walletScopeCollection");
  if (panel) {
    panel.classList.toggle("hidden", !show);
    panel.setAttribute("aria-hidden", show ? "false" : "true");
  }
}

function setMode(mode) {
  const next = mode === "collection" ? "collection" : "full";
  loadMode = next;
  document.querySelectorAll(".fg-mode-btn[data-wallet-mode]").forEach((btn) => {
    const on = btn.dataset.walletMode === next;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  setCollectionPanelVisible(next === "collection");
  const loadBtn = $("loadBtn");
  if (loadBtn) {
    loadBtn.textContent = next === "collection" ? "Load this collection" : "Scan my wallet";
  }
  onScopeChange?.();
}

function applyKnownPick(item) {
  if (!item) return;
  pickedKnownId = item.id || "";
  const scoped = $("scopedContractInput");
  const poly = $("polygonContractInput");
  const search = $("knownCollectionSearch");
  if (scoped) scoped.value = item.contract;
  if (poly) poly.value = item.contract;
  if (search) search.value = item.name;
  renderKnownResults([]);
  onScopeChange?.();
}

function renderKnownResults(items) {
  const wrap = $("knownCollectionResults");
  if (!wrap) return;
  wrap.innerHTML = "";
  if (!items?.length) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fg-known-pick";
    btn.textContent = item.name;
    btn.addEventListener("click", () => applyKnownPick(item));
    wrap.appendChild(btn);
  }
}

function refreshKnownSuggestions() {
  const chain = getActiveChain();
  const search = $("knownCollectionSearch");
  const q = search?.value || "";
  const loadChoice = $("fgLoadChoice");
  const collectionsPickVisible = loadChoice && !loadChoice.classList.contains("hidden");
  if (getWalletLoadMode() !== "collection" && !collectionsPickVisible) return;
  if (!knownCollectionsForChain(chain).length) {
    renderKnownResults([]);
    return;
  }
  renderKnownResults(searchKnownCollections(chain, q));
}

function getActiveChain() {
  return String($("chainSelect")?.value || "").trim().toLowerCase();
}

export function syncWalletScopeForChain(chain) {
  const c = String(chain || "").trim().toLowerCase();
  syncWalletChainPill(c);

  const fullBtn = document.querySelector('.fg-mode-btn[data-wallet-mode="full"]');
  const hint = $("walletScopeChainHint");
  const polygonOnly = c === "polygon";
  const solana = c === "solana";

  if (polygonOnly) {
    setMode("collection");
    if (fullBtn) {
      fullBtn.disabled = true;
      fullBtn.title = "Polygon loads one collection at a time";
    }
    if (hint) hint.textContent = "Polygon always loads a single collection — search or paste the contract.";
  } else if (solana) {
    setMode("full");
    if (fullBtn) fullBtn.disabled = false;
    setCollectionPanelVisible(false);
    document.querySelectorAll('.fg-mode-btn[data-wallet-mode="collection"]').forEach((b) => {
      b.disabled = true;
      b.title = "Collection filter coming soon for Solana";
    });
    if (hint) hint.textContent = "Solana: full wallet scan for now.";
  } else {
    if (fullBtn) {
      fullBtn.disabled = false;
      fullBtn.removeAttribute("title");
    }
    document.querySelectorAll('.fg-mode-btn[data-wallet-mode="collection"]').forEach((b) => {
      b.disabled = false;
      b.removeAttribute("title");
    });
    if (hint && getWalletLoadMode() === "full") {
      hint.textContent = "Scans every NFT in the wallet (slower for huge wallets).";
    } else if (hint) {
      hint.textContent = "Faster: only NFTs from the collection you pick.";
    }
  }
  refreshKnownSuggestions();
}

/** Contract filter for Worker (empty = whole wallet). */
export function getLoadContractFilter(chain) {
  const c = String(chain || "").trim().toLowerCase();
  const mode = getWalletLoadMode();
  const scoped = String($("scopedContractInput")?.value || $("polygonContractInput")?.value || "")
    .trim()
    .toLowerCase();

  if (c === "polygon") {
    return isValidEvmContract(scoped) ? scoped : "";
  }
  if (mode === "collection" && isValidEvmContract(scoped)) {
    return scoped;
  }
  return "";
}

export function isReadyForWalletLoad(chain) {
  const c = String(chain || "").trim().toLowerCase();
  const filter = getLoadContractFilter(c);
  if (c === "polygon" || getWalletLoadMode() === "collection") {
    return isValidEvmContract(filter);
  }
  return true;
}

export function initWalletScope({ onChange } = {}) {
  onScopeChange = onChange;

  document.querySelectorAll(".fg-mode-btn[data-wallet-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      setMode(btn.dataset.walletMode);
      refreshKnownSuggestions();
    });
  });

  const search = $("knownCollectionSearch");
  if (search) {
    search.addEventListener("input", () => {
      pickedKnownId = "";
      refreshKnownSuggestions();
    });
    search.addEventListener("focus", refreshKnownSuggestions);
  }

  const scoped = $("scopedContractInput");
  if (scoped) {
    scoped.addEventListener("input", () => {
      pickedKnownId = "";
      const poly = $("polygonContractInput");
      if (poly) poly.value = scoped.value;
      onScopeChange?.();
    });
  }

  const showPopular = $("knownCollectionShowPopular");
  if (showPopular) {
    showPopular.addEventListener("click", () => {
      setMode("collection");
      const chain = getActiveChain();
      renderKnownResults(knownCollectionsForChain(chain));
      search?.focus();
    });
  }

  setMode("full");
  syncWalletScopeForChain(getActiveChain());
}