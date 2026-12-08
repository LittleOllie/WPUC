/**
 * Fetch OpenSea v2 collection images for registry contracts (one-time asset build).
 * Usage: node scripts/fetch-collection-logos.mjs
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "../site/src/assets/collections");
const WORKER_METADATA =
  process.env.FLEXGRID_WORKER_URL || "https://loflexgrid.littleollienft.workers.dev";

const COLLECTIONS = [
  { id: "ddg", slug: "dropdedgorgez", contract: "0x9c51a3cb5094b26aa1dcb380f3dc7e1a7c681c2d" },
  { id: "quirkies", slug: "quirkiesoriginals", contract: "0xd4b7d9bb20fa20ddada9ecef8a7355ca983cccb1" },
  { id: "quirklings", slug: "quirklings", contract: "0x8f1b132e9fd2b9a2b210baa186bf1ae650adf7ac" },
  { id: "ogenies", slug: "ogenies", contract: "0x5b12e009e1b5f14b1e8f3a3b9fb3ca165702dcbd" },
  { id: "longlost", slug: "the-long-lost", contract: "0x1347a97789cd3aa0b11433e8117f55ab640a0451" },
  { id: "spaceriders", slug: "spaceriders", contract: "0xc9d198089d6c31d0ca5cc5b92c97a57a97bbfde2" },
  { id: "killabears", slug: "killabears", contract: "0xc99c679c50033bbc5321eb88752e89a93e9e83c5" },
  { id: "akcb", slug: "akidcalledbeast", contract: "0x77372a4cc66063575b05b44481f059be356964a4" },
  { id: "cots", slug: "call-of-the-stars", contract: "0x11ad9906f148c6b452f9617b350ce5c98660ab1c" },
  { id: "ghostlabs", slug: "ghost-labs-nft", contract: "0x375dfbe7ebdf082276fc0cb9447932dc1bb6e306" },
  { id: "ltt", slug: "less-than-three", contract: "0x4ef6f6a7ee7d1cf7f1f7bfad2ba56baab868de48" },
  { id: "bearish", slug: "bearish", contract: "0xbea2154925227028a3323b4d83e5fa24c1973510" },
  { id: "rugdollz", slug: "officialrugdollz", contract: "0x291ac379af66e25bd8488b3154f076b27b9f9e36" },
  { id: "squigz", slug: "squigz", contract: "0x8c9a02c0585200c4c65608df6b8def543d33792a" },
  { id: "inx", slug: "inx", contract: "0x1dafd82031eff6863adf3a25907310faee72ca5f" },
];

async function imageUrlForSlug(slug) {
  const res = await fetch(`https://api.opensea.io/api/v2/collections/${slug}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`OpenSea ${slug} HTTP ${res.status}`);
  const json = await res.json();
  return json?.image_url || json?.collection?.image_url || null;
}

async function imageUrlFromWorker(contract) {
  const url = `${WORKER_METADATA}/api/contract-metadata?contract=${encodeURIComponent(contract)}&chain=eth`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Worker metadata HTTP ${res.status}`);
  const json = await res.json();
  return json?.rawLogoUrl || json?.logo || json?.image || null;
}

async function saveWebpFromUrl(imgUrl, file) {
  const imgRes = await fetch(imgUrl);
  if (!imgRes.ok) throw new Error(`image HTTP ${imgRes.status}`);
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const sharp = (await import("sharp")).default;
  await sharp(buf).webp({ quality: 90 }).toFile(file);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const report = [];
  for (const c of COLLECTIONS) {
    const file = path.join(outDir, `${c.id}.webp`);
    try {
      let imgUrl = null;
      let source = "opensea";
      try {
        imgUrl = await imageUrlForSlug(c.slug);
      } catch (e) {
        if (c.contract) {
          imgUrl = await imageUrlFromWorker(c.contract);
          source = "worker";
        } else {
          throw e;
        }
      }
      if (!imgUrl) {
        report.push({ id: c.id, status: "no_image_url" });
        continue;
      }
      await saveWebpFromUrl(imgUrl, file);
      report.push({ id: c.id, status: "ok", file: `${c.id}.webp`, source, url: imgUrl.slice(0, 80) });
      console.log("saved", c.id, source);
    } catch (e) {
      report.push({ id: c.id, status: "error", message: String(e?.message || e) });
      console.warn("skip", c.id, e?.message || e);
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  console.log(JSON.stringify(report, null, 2));
}

main();