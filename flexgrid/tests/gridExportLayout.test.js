import { describe, it, expect } from "vitest";
import {
  gapPxFromSpacing,
  parseGridAxis,
  computeGridSectionMetrics,
  tileRectClassicIndex,
  tileRectInSection,
  referenceExportWidth,
} from "../site/src/js/export/gridExportLayout.js";

describe("gridExportLayout", () => {
  it("parses grid axis with span", () => {
    expect(parseGridAxis("2 / span 3")).toEqual({ start: 2, span: 3 });
    expect(parseGridAxis("1 / span 1")).toEqual({ start: 1, span: 1 });
  });

  it("computes square classic cell positions without row gaps", () => {
    const section = computeGridSectionMetrics(5, 6, 0, 500, true);
    expect(section.width).toBe(500);
    expect(section.height).toBe(600);
    expect(section.cellW).toBe(100);
    expect(section.cellH).toBe(100);

    const r0 = tileRectClassicIndex(0, section);
    expect(r0).toEqual({ x: 0, y: 0, w: 100, h: 100 });

    const r6 = tileRectClassicIndex(6, section);
    expect(r6.x).toBe(100);
    expect(r6.y).toBe(100);

    const last = tileRectClassicIndex(29, section);
    expect(last.x).toBe(400);
    expect(last.y).toBe(500);
  });

  it("accounts for spacing between tiles", () => {
    const gap = gapPxFromSpacing("medium");
    expect(gap).toBe(10);
    const section = computeGridSectionMetrics(3, 3, gap, 310, true);
    const r3 = tileRectClassicIndex(3, section);
    expect(r3.y).toBeCloseTo(section.cellH + gap, 4);
    expect(r3.x).toBeCloseTo(0, 4);
  });

  it("spans template slots in grid units", () => {
    const section = computeGridSectionMetrics(4, 4, 0, 400, true);
    const rect = tileRectInSection(1, 1, 2, 2, section);
    expect(rect.x).toBe(100);
    expect(rect.y).toBe(100);
    expect(rect.w).toBe(200);
    expect(rect.h).toBe(200);
  });

  it("uses column-based reference width", () => {
    expect(referenceExportWidth({ mode: "classic", columns: 5 })).toBe(1000);
    expect(referenceExportWidth({ mode: "classic", columns: 10 })).toBe(1440);
  });

  it("26 NFTs in 6 columns: last row starts at row 4", () => {
    const cols = 6;
    const rows = Math.ceil(26 / cols);
    const section = computeGridSectionMetrics(cols, rows, 0, 600, true);
    const tile25 = tileRectClassicIndex(25, section);
    expect(tile25.y).toBeCloseTo(4 * section.cellH, 4);
    expect(tile25.x).toBeCloseTo(1 * section.cellW, 4);
  });
});