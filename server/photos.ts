// Slide photos in R2. Each upload is two objects: the original under photos/<id>, as the PJ picked
// it, and the browser's small copy under photos/<id>/preview for thumbnails. Both carry the
// uploader's id, which is the only access an upload has until a request refers to it.

import { photoIds, PHOTO_ID, type SlidePhoto } from "../shared/photos";
import type { RequestItem, Slide, User } from "../shared/types";
import type { Snapshot } from "./store/store";
import { canView } from "./services/requests";
import { HttpError } from "./util";

export const photoKey = (id: string) => `photos/${id}`;
export const previewKey = (id: string) => `photos/${id}/preview`;

/** Drops half an emoji, left where a long name was cut: encodeURIComponent throws on one. */
export const wellFormed = (s: string) => s.replace(/\p{Surrogate}/gu, "");

/** A file name safe to store and to send back in Content-Disposition. */
export function cleanPhotoName(raw: string | undefined): string {
  let name = "";
  try {
    name = decodeURIComponent(raw ?? "");
  } catch {
    name = "";
  }
  name = name
    .split(/[\\/]/)
    .pop()!
    .replace(/[\u0000-\u001f\u007f"]/g, "")
    .trim()
    .slice(0, 120);
  return wellFormed(name) || "foto";
}

/** Who may see a photo: admins, whoever uploaded it, and anyone who can read a request using it. */
export function canSeePhoto(id: string, owner: string | undefined, me: User, snap: Snapshot): boolean {
  if (me.role === "admin" || (owner && owner === me.id)) return true;
  return snap.requests.some((r) => canView(r.item, me) && photoIds(r.item.slides).includes(id));
}

/**
 * Photos a save adds to a request must exist and be the saver's own uploads (or any, for an
 * admin). Photos the request already had are left alone, so editing someone else's request keeps
 * the photos they added.
 */
export async function checkNewPhotos(bucket: R2Bucket | undefined, me: User, slides: Array<{ photos?: SlidePhoto[] }> | undefined, before: RequestItem | null = null): Promise<void> {
  const had = new Set(photoIds(before?.slides as Slide[] | undefined));
  const added = [...new Set(photoIds(slides))].filter((id) => !had.has(id));
  if (!added.length) return;
  if (!bucket) throw new HttpError(503, "Upload foto belum disiapkan di server.");
  for (const id of added) {
    const head = PHOTO_ID.test(id) ? await bucket.head(photoKey(id)) : null;
    if (!head || (me.role !== "admin" && head.customMetadata?.owner !== me.id)) {
      throw new HttpError(400, "Ada foto yang tidak ditemukan. Hapus foto itu dari slide, lalu upload ulang.");
    }
  }
}
