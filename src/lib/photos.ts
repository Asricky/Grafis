// Uploads a slide photo: the original as picked, plus a small JPEG the browser draws for
// thumbnails. Both go in one request body (small copy first), so a photo costs one upload.

import { PHOTO_MAX_BYTES, PREVIEW_MAX_BYTES, type SlidePhoto } from "../../shared/photos";
import { ApiError } from "./api";

const PREVIEW_EDGE = 960;

/** A small JPEG of the photo, or null where the browser can't draw it (HEIC on most of them). */
async function makePreview(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PREVIEW_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const quality of [0.82, 0.68, 0.5]) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.type === "image/jpeg" && blob.size <= PREVIEW_MAX_BYTES) return blob;
    }
  } catch {
    // Not drawable here: the photo still uploads, it just shows a file tile instead of a thumbnail.
  }
  return null;
}

export async function uploadPhoto(file: File): Promise<SlidePhoto> {
  if (file.size > PHOTO_MAX_BYTES) throw new ApiError(413, `${file.name} lebih dari 15 MB. Kecilkan dulu, lalu upload lagi.`);
  if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) throw new ApiError(415, `${file.name} bukan foto. Pakai JPG, PNG, WebP, atau HEIC.`);
  const preview = await makePreview(file);
  let res: Response;
  try {
    res = await fetch("/api/photos", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/octet-stream",
        "x-preview-size": String(preview?.size ?? 0),
        "x-photo-name": encodeURIComponent(file.name),
      },
      body: new Blob(preview ? [preview, file] : [file]),
    });
  } catch {
    throw new ApiError(0, navigator.onLine ? "Server tidak bisa dihubungi. Coba lagi." : "Kamu sedang offline.");
  }
  const data = (await res.json().catch(() => null)) as { photo?: SlidePhoto; error?: string } | null;
  if (!res.ok || !data?.photo) throw new ApiError(res.status, data?.error ?? `Foto gagal di-upload (${res.status}).`);
  return data.photo;
}
