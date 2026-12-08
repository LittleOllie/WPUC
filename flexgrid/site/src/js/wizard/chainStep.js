/** Step 2 — chain chip picker (Ethereum, Base, etc.) — multi-select */

const CHAIN_LABELS = {
  eth: "Ethereum",
  base: "Base",
  apechain: "ApeChain",
  polygon: "Polygon",
  solana: "Solana (Beta)",
  custom: "Custom grid",
};

/** @type {Set<string>} */
const selectedChains = new Set();
let chainNextBtn = null;
let chainSelectEl = null;
let onChainChange = null;
let onChainStepComplete = null;
let onGoToChainStep = null;

function $(id) {
  return document.getElementById(id);
}

function syncSelectedChainsToState() {
  const list = [...selectedChains];
  if (!list.length) return;
  const primary = list[0];
  applyChainToHiddenSelect(primary);
  onChainChange?.(primary);
}

function updateChainChipUi() {
  document.querySelectorAll(".flexgrid-chain-btn[data-chain]").forEach((btn) => {
    const key = btn.dataset.chain;
    const on = key && selectedChains.has(key);
    btn.classList.toggle("isSelected", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });

  const n = selectedChains.size;
  if (chainNextBtn) chainNextBtn.disabled = n === 0;

  const hint = $("chainPickHint");
  if (hint) {
    hint.textContent =
      n === 0
        ? "Select one or more networks, then press Next."
        : n === 1
          ? `${CHAIN_LABELS[[...selectedChains][0]] || "Network"} selected.`
          : `${n} networks selected.`;
  }

  const nameEl = $("walletFlowSelectedChainName");
  if (nameEl) {
    if (!n) nameEl.textContent = "Not selected";
    else if (n === 1) nameEl.textContent = CHAIN_LABELS[[...selectedChains][0]] || "Network";
    else nameEl.textContent = `${n} networks`;
  }
}

export function getSelectedChain() {
  return selectedChains.size ? [...selectedChains][0] : "";
}

export function getSelectedChains() {
  return [...selectedChains];
}

/** Restore chip UI without triggering change callbacks (safe inside renderUI). */
export function syncChainStepUi(chain) {
  selectedChains.clear();
  const c = String(chain || "").trim().toLowerCase();
  if (c) selectedChains.add(c);
  updateChainChipUi();
}

export function selectChain(raw) {
  toggleChain(raw, { replace: true });
}

export function toggleChain(raw, { replace = false } = {}) {
  const chain = String(raw || "").trim().toLowerCase();
  if (!chain) return;
  if (replace) {
    selectedChains.clear();
    selectedChains.add(chain);
  } else if (selectedChains.has(chain)) {
    selectedChains.delete(chain);
  } else {
    selectedChains.add(chain);
  }
  updateChainChipUi();
  if (selectedChains.size) syncSelectedChainsToState();
}

function onChainChipPick(e) {
  const btn = e.target.closest(".flexgrid-chain-btn[data-chain]");
  if (!btn || btn.disabled) return;
  if (btn.classList.contains("flexgrid-chain-btn--disabled")) return;
  const raw = btn.getAttribute("data-chain");
  if (!raw) return;
  e.preventDefault();
  toggleChain(raw);
}

export function initChainStep({ onSelected, onGoToWalletStep, onGoToChainStep, onChainStepComplete }) {
  onChainChange = onSelected;
  onChainStepComplete = onChainStepComplete || onGoToWalletStep;
  onGoToChainStep = onGoToChainStep;

  chainNextBtn = $("chainNextBtn");
  chainSelectEl = $("chainSelect");
  const chainScreenEl = $("screen-chain");

  if (chainScreenEl) {
    chainScreenEl.addEventListener("click", onChainChipPick, true);
  }

  document.querySelectorAll(".flexgrid-chain-btn[data-chain]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (e.defaultPrevented) return;
      onChainChipPick(e);
    });
  });

  if (chainNextBtn) {
    chainNextBtn.removeAttribute("hidden");
    chainNextBtn.textContent = "Next";
    chainNextBtn.addEventListener("click", () => {
      if (selectedChains.size === 0) return;
      syncSelectedChainsToState();
      onChainStepComplete?.();
    });
  }

  const changeBtn = $("walletFlowChangeChainBtn");
  if (changeBtn) {
    changeBtn.addEventListener("click", () => {
      onGoToChainStep?.();
    });
  }

  if (typeof window !== "undefined") {
    window.flexgridSelectChain = (chain) => toggleChain(chain);
  }

  updateChainChipUi();
}

export function applyChainToHiddenSelect(chain) {
  if (!chainSelectEl) chainSelectEl = $("chainSelect");
  if (!chainSelectEl) return;
  if (
    chain !== "eth" &&
    chain !== "base" &&
    chain !== "apechain" &&
    chain !== "solana" &&
    chain !== "polygon"
  ) {
    return;
  }
  chainSelectEl.value = chain;
  try {
    chainSelectEl.dispatchEvent(new Event("change", { bubbles: true }));
  } catch {
    chainSelectEl.dispatchEvent(new Event("change"));
  }
}

export { CHAIN_LABELS };