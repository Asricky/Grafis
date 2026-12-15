// Photos a PJ attaches to a slide. The files live in R2 (server/photos.ts); a request keeps only
// their ids and names in its slides.

export const PHOTOS_PER_SLIDE = 3;
/** The original as the PJ picked it. Designers need it unscaled. */
export const PHOTO_MAX_BYTES = 15 * 1024 * 1024;
/** The small copy the browser makes for thumbnails. */
export const PREVIEW_MAX_BYTES = 600 * 1024;

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif", "image/avif"] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

export const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface SlidePhoto {
  id: string;
  name: string;
  size: number;
  type: PhotoType;
  /** Whether a small copy exists for thumbnails. HEIC has none, since most browsers can't draw it. */
  preview: boolean;
}

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** The image type by the file's first bytes, never by its name or the type the browser claims. */
export function sniffImage(b: Uint8Array): PhotoType | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && ascii(b, 1, 4) === "PNG" && b[4] === 0x0d && b[5] === 0x0a) return "image/png";
  if (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a") return "image/gif";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "image/webp";
  if (ascii(b, 4, 8) === "ftyp") {
    const brand = ascii(b, 8, 12);
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) return "image/heic";
    if (["mif1", "msf1", "heif"].includes(brand)) return "image/heif";
    if (brand === "avif" || brand === "avis") return "image/avif";
  }
  return null;
}

/** The address of a photo for an <img> or a link. */
export function photoUrl(id: string, opts: { preview?: boolean; download?: boolean } = {}): string {
  const q = new URLSearchParams();
  if (opts.preview) q.set("v", "preview");
  if (opts.download) q.set("download", "1");
  const s = q.toString();
  return `/api/photos/${id}${s ? `?${s}` : ""}`;
}

/** Every photo id in a request's slides. */
export function photoIds(slides: Array<{ photos?: SlidePhoto[] }> | undefined): string[] {
  return (slides ?? []).flatMap((s) => (s.photos ?? []).map((p) => p.id));
}
