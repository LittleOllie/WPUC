import { describe, expect, it } from "vitest";
import { normArtCompareKey, pickPrimaryTokenArtUrl, collectTokenArtUrlVariants } from "../shared/tokenArtUrl.js";

const PLACEHOLDER_CDN =
  "https://nft-cdn.alchemy.com/eth-mainnet/abc/placeholder.png";
const TOKEN_A_IPFS = "ipfs://QmTokenAImage";
const TOKEN_B_IPFS = "ipfs://QmTokenBImage";

function fakeRevealedNft(tokenId, metadataImage, cachedUrl = PLACEHOLDER_CDN) {
  return {
    tokenId: String(tokenId),
    metadata: { name: `#${tokenId}`, image: metadataImage },
    image: {
      cachedUrl,
      thumbnailUrl: cachedUrl,
      originalUrl: metadataImage,
      pngUrl: cachedUrl,
    },
    media: [{ gateway: metadataImage, raw: metadataImage }],
  };
}

describe("tokenArtUrl post-reveal", () => {
  it("prefers metadata image when Alchemy cachedUrl is stale shared placeholder", () => {
    const nft = fakeRevealedNft("1", TOKEN_A_IPFS);
    expect(pickPrimaryTokenArtUrl(nft)).toBe(TOKEN_A_IPFS);
  });

  it("picks distinct metadata per token when cache URL is identical", () => {
    const a = fakeRevealedNft("1", TOKEN_A_IPFS);
    const b = fakeRevealedNft("2", TOKEN_B_IPFS);
    expect(pickPrimaryTokenArtUrl(a)).toBe(TOKEN_A_IPFS);
    expect(pickPrimaryTokenArtUrl(b)).toBe(TOKEN_B_IPFS);
    expect(normArtCompareKey(TOKEN_A_IPFS)).not.toBe(normArtCompareKey(TOKEN_B_IPFS));
  });

  it("keeps cachedUrl when metadata agrees (pre-reveal)", () => {
    const nft = fakeRevealedNft("1", PLACEHOLDER_CDN);
    expect(pickPrimaryTokenArtUrl(nft)).toBe(PLACEHOLDER_CDN);
  });

  it("uses originalUrl when metadata and cachedUrl are both stale placeholders", () => {
    const nft = fakeRevealedNft("3", PLACEHOLDER_CDN);
    nft.image.originalUrl = TOKEN_B_IPFS;
    expect(pickPrimaryTokenArtUrl(nft)).toBe(TOKEN_B_IPFS);
  });

  it("prefers Alchemy cachedUrl over shared OpenSea silhouette original (Blackwater)", () => {
    const sharedOrig =
      "https://i2c.seadn.io/ethereum/0xb394a57c86317d7678b3f92154edc62648c750a0/6db5dd2daf73deb494d156b04a7d52/ef6db5dd2daf73deb494d156b04a7d52.jpeg";
    const nft = {
      tokenId: "5",
      metadata: {},
      image: {
        cachedUrl: "https://nft2-cdn.alchemy.com/eth-mainnet/unique-token-art_05071dd0",
        originalUrl: sharedOrig,
      },
    };
    expect(pickPrimaryTokenArtUrl(nft)).toBe(nft.image.cachedUrl);
  });

  it("puts primary first in variant list", () => {
    const nft = fakeRevealedNft("7", TOKEN_A_IPFS);
    const variants = collectTokenArtUrlVariants(nft);
    expect(variants[0]).toBe(TOKEN_A_IPFS);
    expect(variants).toContain(PLACEHOLDER_CDN);
  });
});