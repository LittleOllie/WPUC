import { showPreviewBanner, showDevTestWalletBanner } from "../dev/fixtures.js";

const PRESETS = [
  { id: "clean", label: "Clean Grid", layout: "classic", aspect: "auto" },
  { id: "square", label: "Square Post", layout: "classic", aspect: "1:1" },
  { id: "landscape", label: "Landscape Post", layout: "halfHalf", aspect: "16:9" },
  { id: "portrait", label: "Portrait Story", layout: "classic", aspect: "9:16" },
  { id: "showcase", label: "Collection Showcase", layout: "featureLeft", aspect: "auto" },
];

function clickLayout(id) {
  const btn = document.querySelector(`.layoutPickerBtn[data-layout-id="${id}"], .settings-layout-btn[data-layout-id="${id}"]`);
  if (btn) btn.click();
}

function setStageAspect(mode) {
  const stage = document.getElementById("stage");
  if (!stage) return;
  stage.dataset.fgAspect = mode;
  if (mode === "1:1") {
    stage.style.maxWidth = "min(92vw, 640px)";
    stage.style.aspectRatio = "1";
  } else if (mode === "16:9") {
    stage.style.maxWidth = "min(96vw, 960px)";
    stage.style.aspectRatio = "16 / 9";
  } else if (mode === "9:16") {
    stage.style.maxWidth = "min(88vw, 420px)";
    stage.style.aspectRatio = "9 / 16";
  } else {
    stage.style.maxWidth = "";
    stage.style.aspectRatio = "";
  }
}

function bindPresets() {
  const row = document.getElementById("fgPresetRow");
  if (!row) return;
  PRESETS.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fg-preset-thumb";
    btn.dataset.fgPreset = p.id;
    btn.setAttribute("aria-label", p.label);
    btn.innerHTML = `<span class="fg-preset-thumb__art" aria-hidden="true"></span><span class="fg-preset-thumb__label">${p.label}</span>`;
    btn.addEventListener("click", () => {
      row.querySelectorAll(".fg-preset-thumb").forEach((b) => b.classList.toggle("is-active", b === btn));
      clickLayout(p.layout);
      setStageAspect(p.aspect);
    });
    row.appendChild(btn);
  });
}

function bindEditorTabs() {
  const tabs = document.querySelectorAll(".fg-editor-tab");
  const panels = document.querySelectorAll(".fg-editor-panel");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const key = tab.dataset.fgTab;
      tabs.forEach((t) => t.classList.toggle("is-active", t === tab));
      panels.forEach((p) => {
        const on = p.dataset.fgPanel === key;
        p.classList.toggle("fg-editor-panel--active", on);
        p.hidden = !on;
      });
    });
  });
}

function bindMobileSheet() {
  const toggle = document.getElementById("fgMobileEditToggle");
  const sheet = document.getElementById("fgMobileSheet");
  const sidebar = document.querySelector(".fg-editor-sidebar");
  if (!toggle || !sheet || !sidebar) return;
  sheet.appendChild(sidebar.cloneNode(true));
  toggle.addEventListener("click", () => {
    sheet.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", sheet.classList.contains("is-open") ? "true" : "false");
  });
}

export function initFlexgrid2Shell() {
  showPreviewBanner();
  showDevTestWalletBanner();
  bindPresets();
  bindEditorTabs();
  bindMobileSheet();
}