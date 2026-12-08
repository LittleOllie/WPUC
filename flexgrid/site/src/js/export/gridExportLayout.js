/**
 * Deterministic grid export layout — viewport-independent tile positions.
 * Preview CSS and export share the same gap + column/row math at a reference width.
 */

import { isIOS } from "../platform/ios.js";

const GAP_PX = { none: 0, small: 4, medium: 10, large: 18 };

/** @param {string} spacing */
export function gapPxFromSpacing(spacing) {
  return GAP_PX[spacing] ?? 0;
}

/** @param {string} axisValue e.g. "2 / span 3" */
export function parseGridAxis(axisValue) {
  const v = String(axisValue || "").trim();
  if (!v) return null;
  const parts = v.split("/").map((s) => s.trim());
  const start = parseInt(parts[0], 10);
  if (!Number.isFinite(start) || start < 1) return null;
  let span = 1;
  const spanPart = parts[1] || "";
  const m = spanPart.match(/span\s+(\d+)/i);
  if (m) span = parseInt(m[1], 10);
  else if (/^\d+$/.test(spanPart)) span = Math.max(1, parseInt(spanPart, 10) - start);
  return { start, span: Math.max(1, span) };
}

/**
 * @param {number} cols
 * @param {number} rows
 * @param {number} gapPx
 * @param {number} sectionWidth
 * @param {boolean} keepSquare
 */
export function computeGridSectionMetrics(cols, rows, gapPx, sectionWidth, keepSquare) {
  const c = Math.max(1, cols);
  const r = Math.max(1, rows);
  const g = Math.max(0, gapPx);
  const w = Math.max(1, sectionWidth);
  const cellW = c > 0 ? (w - g * (c - 1)) / c : w;
  const height = keepSquare ? (w * r) / c : (cellW + g) * r - g;
  const cellH = r > 0 ? (height - g * (r - 1)) / r : cellW;
  return { width: w, height, cellW, cellH, cols: c, rows: r, gapPx: g };
}

/**
 * @param {number} col0 zero-based column
 * @param {number} row0 zero-based row
 * @param {number} colSpan
 * @param {number} rowSpan
 * @param {ReturnType<typeof computeGridSectionMetrics>} section
 */
export function tileRectInSection(col0, row0, colSpan, rowSpan, section) {
  const { cellW, cellH, gapPx } = section;
  const cs = Math.max(1, colSpan);
  const rs = Math.max(1, rowSpan);
  const x = col0 * (cellW + gapPx);
  const y = row0 * (cellH + gapPx);
  const w = cs * cellW + (cs - 1) * gapPx;
  const h = rs * cellH + (rs - 1) * gapPx;
  return { x, y, w, h };
}

/** Classic flow: tile index in row-major order. */
export function tileRectClassicIndex(index, section) {
  const col0 = index % section.cols;
  const row0 = Math.floor(index / section.cols);
  return tileRectInSection(col0, row0, 1, 1, section);
}

/**
 * @param {HTMLElement} tile
 * @param {HTMLElement} gridEl
 */
function tileIndexAmongChildren(tile, gridEl) {
  let idx = 0;
  for (const ch of gridEl.children) {
    if (ch === tile) return idx;
    if (ch.classList?.contains("tile")) idx += 1;
  }
  return -1;
}

function placementForTileInSection(tile, section, gridEl, yOffset) {
  const col = parseGridAxis(tile.style.gridColumn);
  const row = parseGridAxis(tile.style.gridRow);
  let rect;
  if (col && row) {
    rect = tileRectInSection(col.start - 1, row.start - 1, col.span, row.span, section);
  } else {
    const i = tileIndexAmongChildren(tile, gridEl);
    if (i < 0) return null;
    rect = tileRectClassicIndex(i, section);
  }
  return {
    tile,
    x: rect.x,
    y: rect.y + yOffset,
    w: rect.w,
    h: rect.h,
  };
}

/**
 * Reference width for export — scales with column count, not browser viewport.
 * @param {object} meta
 */
export function referenceExportWidth(meta) {
  const cols =
    meta?.mode === "classic"
      ? meta.columns || 3
      : meta?.columns || meta?.overflowCols || 3;
  const base = Math.round(Math.max(1, cols) * 200);
  return Math.min(1440, Math.max(360, base));
}

/** Max canvas pixels (area) before lowering export scale. */
export function maxCanvasArea() {
  return isIOS() ? 6_000_000 : 24_000_000;
}

/**
 * Build deterministic placements for all tiles in primary + overflow grids.
 * @param {{
 *   meta: object|null,
 *   primaryGrid: HTMLElement|null,
 *   overflowGrid: HTMLElement|null,
 *   settings: object,
 *   tiles: HTMLElement[],
 * }} opts
 */
export function buildDeterministicExportPlan({ meta, primaryGrid, overflowGrid, settings, tiles }) {
  const gapPx = gapPxFromSpacing(settings?.settingsGridSpacing ?? "none");
  const keepSquare = settings?.settingsKeepGridSquare !== false;
  const refW = referenceExportWidth(meta || {});

  const placements = [];
  let totalH = 0;
  const stackGap = 0;

  const addSection = (gridEl, cols, rows, yOffset) => {
    if (!gridEl || !cols || !rows) return yOffset;
    const section = computeGridSectionMetrics(cols, rows, gapPx, refW, keepSquare);
    const sectionTiles = tiles.filter((t) => t.parentElement === gridEl);
    for (const tile of sectionTiles) {
      const p = placementForTileInSection(tile, section, gridEl, yOffset);
      if (p) placements.push(p);
    }
    return yOffset + section.height + stackGap;
  };

  if (
    (meta?.mode === "template" || meta?.mode === "classic") &&
    meta.columns &&
    meta.rows
  ) {
    let y = 0;
    y = addSection(primaryGrid, meta.columns, meta.rows, y);
    if (overflowGrid && meta.overflowCols && meta.overflowRows && overflowGrid.style.display !== "none") {
      y = addSection(overflowGrid, meta.overflowCols, meta.overflowRows, y);
    }
    totalH = y;
  } else if (primaryGrid && tiles.length) {
    const cols = Math.max(1, Math.round(Math.sqrt(tiles.length)));
    const rows = Math.max(1, Math.ceil(tiles.length / cols));
    totalH = addSection(primaryGrid, cols, rows, 0);
  } else {
    totalH = computeGridSectionMetrics(3, 3, gapPx, refW, keepSquare).height;
  }

  const pad = 4;
  let scale = 2;
  const maxArea = maxCanvasArea();
  let outW = Math.round((refW + pad * 2) * scale);
  let outH = Math.round((totalH + pad * 2) * scale);
  while (outW * outH > maxArea && scale > 1) {
    scale -= 1;
    outW = Math.round((refW + pad * 2) * scale);
    outH = Math.round((totalH + pad * 2) * scale);
  }

  return {
    logicalWidth: refW,
    logicalHeight: Math.max(1, totalH),
    pad,
    scale,
    outWidth: outW,
    outHeight: outH,
    placements,
    gapPx,
    keepSquare,
  };
}