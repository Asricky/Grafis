// Builds the PWA icons from the cabinet logo. The wordmark under the emblem is dropped so the
// symbol stays legible at 32 px. Run: npm run icons
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SRC = "brand-src/eskalasi-logo.png";
const OUT = "public/icons";
mkdirSync(OUT, { recursive: true });

// Emblem only: the wordmark starts around y=970 of 1082.
const emblem = await sharp(SRC).extract({ left: 0, top: 0, width: 1155, height: 900 }).trim().png().toBuffer();

const tile = (size) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <defs>
        <radialGradient id="g" cx="30%" cy="20%" r="95%">
          <stop offset="0" stop-color="#ffffff"/>
          <stop offset="0.55" stop-color="#eef4ff"/>
          <stop offset="1" stop-color="#d6e4fd"/>
        </radialGradient>
      </defs>
      <rect width="${size}" height="${size}" fill="url(#g)"/>
    </svg>`,
  );

async function icon(name, size, scale) {
  const inner = Math.round(size * scale);
  const mark = await sharp(emblem).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  await sharp(tile(size))
    .composite([{ input: mark, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(`${OUT}/${name}`);
}

await icon("icon-192.png", 192, 0.74);
await icon("icon-512.png", 512, 0.74);
// Maskable icons keep the emblem inside the 80% safe circle.
await icon("icon-maskable-512.png", 512, 0.56);
await icon("apple-touch-icon.png", 180, 0.7);
await sharp(emblem).resize(32, 32, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(`${OUT}/favicon-32.png`);
await sharp(emblem).resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(`${OUT}/shortcut-96.png`);
console.log("Icons written to", OUT);
