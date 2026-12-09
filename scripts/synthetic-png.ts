import { deflateSync } from "node:zlib";
function crc(bytes: Buffer) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
export function syntheticPng(index: number) {
  const w = 540,
    h = 675;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const off = y * (w * 3 + 1);
    for (let x = 0; x < w; x++) {
      const band = y < 120 || y > 580;
      const block = x > 45 && x < 495 && y > 175 && y < 465;
      const line =
        x > 70 &&
        x < 400 &&
        ((y > 220 && y < 240) || (y > 275 && y < 289) || (y > 315 && y < 329));
      const col = band
        ? [24, 58, 112]
        : line
          ? [40, 92, 196]
          : block
            ? [210 + index * 3, 224, 246]
            : [246, 248, 252];
      raw[off + 1 + x * 3] = col[0];
      raw[off + 2 + x * 3] = col[1];
      raw[off + 3 + x * 3] = col[2];
    }
  }
  function chunk(type: string, data: Buffer) {
    const name = Buffer.from(type);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc(Buffer.concat([name, data])));
    return Buffer.concat([len, name, data, checksum]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
