export function validateFile(bytes: Uint8Array, mime: string) {
  const size = bytes.byteLength;
  if (size < 1 || size > (mime === "application/pdf" ? 25 : 10) * 1024 * 1024)
    throw Error("Ukuran file melebihi batas (gambar 10 MB, PDF 25 MB).");
  const png =
    bytes[0] === 137 &&
    bytes[1] === 80 &&
    bytes[2] === 78 &&
    bytes[3] === 71 &&
    bytes[4] === 13 &&
    bytes[5] === 10;
  const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp =
    Buffer.from(bytes.slice(0, 4)).toString() === "RIFF" &&
    Buffer.from(bytes.slice(8, 12)).toString() === "WEBP";
  const pdf = Buffer.from(bytes.slice(0, 5)).toString() === "%PDF-";
  if (!(
    (mime === "image/png" && png) ||
    (mime === "image/jpeg" && jpg) ||
    (mime === "image/webp" && webp) ||
    (mime === "application/pdf" && pdf)
  ))
    throw Error("Format file tidak cocok atau tidak diizinkan.");
}
