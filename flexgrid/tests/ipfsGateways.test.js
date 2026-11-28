import { describe, expect, it } from "vitest";
import {
  buildIpfsGatewayUrls,
  DEPRECATED_GATEWAY_HOSTS,
  isDeprecatedGatewayUrl,
  sanitizeIpfsPathForGateway,
} from "../shared/ipfsGateways.js";

describe("ipfsGateways", () => {
  it("normalizes ipfs paths", () => {
    expect(sanitizeIpfsPathForGateway("ipfs://bafy/test.png")).toBe("bafy/test.png");
  });

  it("builds capped gateway list for browser", () => {
    const urls = buildIpfsGatewayUrls("bafybeiabc", { browser: true });
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((u) => u.includes("/ipfs/"))).toBe(true);
    expect(urls.some((u) => u.includes("cloudflare-ipfs"))).toBe(false);
  });

  it("flags deprecated hosts", () => {
    for (const host of DEPRECATED_GATEWAY_HOSTS) {
      expect(isDeprecatedGatewayUrl(`https://${host}/ipfs/bafy`)).toBe(true);
    }
  });
});