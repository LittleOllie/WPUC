import { describe, it, expect } from "vitest";
import { filterNftsToContract, nftContractAddress } from "../site/src/js/api.js";

describe("filterNftsToContract", () => {
  it("reads contract fields", () => {
    expect(nftContractAddress({ contract: { address: "0xAbC" } })).toBe("0xabc");
    expect(nftContractAddress({ contractAddress: "0xDEF" })).toBe("0xdef");
  });

  it("keeps rows without contract when scoped fetch assumed", () => {
    const want = "0x1111111111111111111111111111111111111111";
    const out = filterNftsToContract([{ tokenId: "1", contract: {} }], want, {
      assumeContractScoped: true,
    });
    expect(out.length).toBe(1);
  });

  it("drops rows with no contract when not scoped", () => {
    const want = "0x1111111111111111111111111111111111111111";
    const out = filterNftsToContract([{ tokenId: "1", contract: {} }], want);
    expect(out.length).toBe(0);
  });

  it("keeps matching rows only", () => {
    const want = "0x1111111111111111111111111111111111111111";
    const nfts = [
      { contractAddress: want, tokenId: "1" },
      { contract: { address: "0x2222222222222222222222222222222222222222" }, tokenId: "2" },
      { contractAddress: want, tokenId: "3" },
    ];
    const out = filterNftsToContract(nfts, want);
    expect(out.length).toBe(2);
    expect(out.map((n) => n.tokenId)).toEqual(["1", "3"]);
  });
});