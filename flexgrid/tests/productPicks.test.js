import { describe, expect, it } from "vitest";
import {
  canonicalPickId,
  knownPickId,
  contractPickId,
  resolvePickSpecs,
  specFromWalletCollection,
} from "../site/src/js/wizard/collectionPicks.js";
import { KNOWN_COLLECTIONS, logoForKnownCollection } from "../site/src/js/collections/knownCollections.js";
import { filterPreviewByContract } from "../site/src/js/dev/fixtures.js";

describe("KNOWN_COLLECTIONS registry", () => {
  it("does not list Blackwater Rats (removed from Featured)", () => {
    const hit = KNOWN_COLLECTIONS.find((k) => /blackwater/i.test(k.name) || k.id === "blackwaterrats");
    expect(hit).toBeUndefined();
  });
});

describe("logoForKnownCollection", () => {
  it("resolves by string collection id", () => {
    expect(logoForKnownCollection("quirkies")).toContain("quirkies.webp");
  });
  it("resolves by registry object", () => {
    const row = KNOWN_COLLECTIONS.find((k) => k.id === "quirkies");
    expect(logoForKnownCollection(row)).toContain("quirkies.webp");
  });
});

describe("specFromWalletCollection", () => {
  it("prefers local curated logo over remote wallet logo URL", () => {
    const q = KNOWN_COLLECTIONS.find((k) => k.id === "quirkies");
    const spec = specFromWalletCollection(
      { key: q.contract, name: "Quirkies", count: 2, logo: "https://broken.example/logo.png" },
      "eth"
    );
    expect(spec.knownId).toBe("quirkies");
    expect(spec.logo).toContain("quirkies.webp");
  });
});

describe("canonicalPickId", () => {
  it("maps wallet contract to known id for registry collections", () => {
    const q = KNOWN_COLLECTIONS.find((k) => k.id === "quirkies");
    expect(canonicalPickId(contractPickId("eth", q.contract))).toBe(knownPickId("quirkies"));
  });
});

describe("resolvePickSpecs", () => {
  it("resolves featured known picks without wallet tab data", () => {
    const ids = new Set([knownPickId("quirkies"), knownPickId("quirklings")]);
    const specs = resolvePickSpecs(ids, new Map());
    expect(specs).toHaveLength(2);
    expect(specs[0].contract).toBe(KNOWN_COLLECTIONS.find((k) => k.id === "quirkies").contract.toLowerCase());
    expect(specs[1].chain).toBe("eth");
  });

  it("dedupes when same collection selected as known and wallet contract", () => {
    const q = KNOWN_COLLECTIONS.find((k) => k.id === "quirkies");
    const walletSpec = specFromWalletCollection(
      { key: q.contract, name: "Quirkies", count: 2 },
      "eth"
    );
    const extra = new Map([[knownPickId("quirkies"), walletSpec]]);
    const ids = new Set([knownPickId("quirkies"), contractPickId("eth", q.contract)]);
    const specs = resolvePickSpecs(ids, extra);
    expect(specs).toHaveLength(1);
  });
});

describe("preview fixture contract filter", () => {
  it("preview token art is not a collection logo asset path", async () => {
    const { buildPreviewNftPack } = await import("../site/src/js/dev/fixtures.js");
    const rows = buildPreviewNftPack("small");
    expect(rows?.length).toBeGreaterThan(0);
    for (const row of rows) {
      const img = String(row._rawImageUrl || row.image || "");
      expect(img).not.toMatch(/assets\/collections\/.+\.webp/i);
      if (!img.includes("invalid.preview.flexgrid")) {
        expect(img).toMatch(/^data:image\/svg\+xml/i);
      }
    }
  });
  it("matches registered quirkies contract", () => {
    const q = KNOWN_COLLECTIONS.find((k) => k.id === "quirkies");
    const rows = [
      {
        contract: { address: q.contract },
        tokenId: "1",
      },
      {
        contract: { address: "0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef" },
        tokenId: "2",
      },
    ];
    const filtered = filterPreviewByContract(rows, q.contract);
    expect(filtered).toHaveLength(1);
  });
});