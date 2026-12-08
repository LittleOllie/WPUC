import { describe, expect, it } from "vitest";
import { validateImageProxyUrl } from "../worker/imageProxySecurity.js";

describe("imageProxySecurity", () => {
  it("blocks localhost and private IPs", () => {
    expect(validateImageProxyUrl("http://127.0.0.1/x.png").ok).toBe(false);
    expect(validateImageProxyUrl("http://192.168.0.4/x.png").ok).toBe(false);
    expect(validateImageProxyUrl("http://10.0.0.5/x.png").ok).toBe(false);
  });

  it("blocks internal / non-https arbitrary hosts", () => {
    expect(validateImageProxyUrl("http://example.internal/steal").ok).toBe(false);
    expect(validateImageProxyUrl("http://random-cdn.example/nft/1").ok).toBe(false);
  });

  it("allows public https hosts (response type checked at fetch)", () => {
    expect(validateImageProxyUrl("https://cdn.example.com/nft/123").ok).toBe(true);
    expect(validateImageProxyUrl("https://storage.googleapis.com/bucket/asset").ok).toBe(true);
  });

  it("allows IPFS gateway URLs", () => {
    expect(validateImageProxyUrl("https://dweb.link/ipfs/bafybeiabc").ok).toBe(true);
  });

  it("allows known NFT CDNs", () => {
    expect(validateImageProxyUrl("https://nft-cdn.alchemy.com/eth-mainnet/abc").ok).toBe(true);
  });
});