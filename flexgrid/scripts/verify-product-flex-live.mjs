/**
 * Live ownership + art sanity check (production Worker, no ?preview= fixtures).
 * Usage: node scripts/verify-product-flex-live.mjs
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  pickPrimaryTokenArtUrl,
  normArtCompareKey,
} from "../shared/tokenArtUrl.js";

const WORKER = "https://loflexgrid.littleollienft.workers.dev";
const WALLET = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const CONTRACT = "0x60e4d786628fea47c9b2b6116b74a7b6d2d765e";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function fetchPage(pageKey) {
  let url = `${WORKER}/api/nfts?owner=${encodeURIComponent(WALLET)}&chain=eth&contractAddresses=${CONTRACT}&pageOnly=1`;
  if (pageKey) url += `&pageKey=${encodeURIComponent(pageKey)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function collectionLogoFromNft(nft) {
  return (
    nft?.contractMetadata?.openSea?.imageUrl ||
    nft?.contractMetadata?.openSeaMetadata?.imageUrl ||
    nft?.contract?.openSea?.imageUrl ||
    null
  );
}

async function main() {
  const pack = await fetchPage(null);
  const rows = pack.nfts || [];
  let withArt = 0;
  let logoOnly = 0;
  for (const nft of rows) {
    const logo = collectionLogoFromNft(nft);
    const art = pickPrimaryTokenArtUrl(nft, { collectionLogo: logo });
    if (!art) continue;
    if (logo && normArtCompareKey(art) === normArtCompareKey(logo)) logoOnly++;
    else withArt++;
  }
  const report = {
    wallet: WALLET,
    contract: CONTRACT,
    fetched: rows.length,
    withIndividualArt: withArt,
    logoOnly,
    pageKey: pack.pageKey || null,
    sampleTokenIds: rows.slice(0, 5).map((n) => n.tokenId),
  };
  console.log(JSON.stringify(report, null, 2));
  if (rows.length < 1) {
    process.exitCode = 1;
    return;
  }
  if (withArt < 1) {
    console.error("No individual token art resolved");
    process.exitCode = 1;
  }
  const outDir = path.join(__dirname, "../docs/screenshots/flexgrid-live-verify");
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "last-live-api-report.json"), JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});