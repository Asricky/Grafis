import { db, identity, configured } from "@/lib/supabase";
import { validateFile } from "@/lib/files";
import { driveUrl } from "@/lib/domain";
import { sameOrigin } from "@/lib/security";
import { createClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
export async function POST(request: Request) {
  const actor = configured() ? await identity() : null;
  if (!actor)
    return Response.json({ error: "Akses ditolak." }, { status: 401 });
  if (!sameOrigin(request))
    return Response.json({ error: "Origin ditolak." }, { status: 403 });
  if (Number(request.headers.get("content-length")) > 27 * 1024 * 1024)
    return Response.json({ error: "File terlalu besar." }, { status: 413 });
  try {
    const form = await request.formData();
    const client = await db();
    const file = form.get("file");
    const url = form.get("drive_url");
    let bytes: Uint8Array | undefined;
    let pdfPages: number | null = null;
    if (file instanceof File) {
      if (!(
        process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
      ))
        throw Error("Validasi file server belum dikonfigurasi.");
      bytes = new Uint8Array(await file.arrayBuffer());
      validateFile(bytes, file.type);
      if (file.type === "application/pdf") {
        try {
          const pdf = await PDFDocument.load(bytes, {
            ignoreEncryption: false,
            updateMetadata: false,
          });
          pdfPages = pdf.getPageCount();
          if (pdfPages < 1 || pdfPages > 1000) throw Error("Page count");
        } catch {
          throw Error(
            "PDF tidak valid, terenkripsi, atau jumlah halaman melebihi batas.",
          );
        }
      }
    } else if (!driveUrl.safeParse(url).success)
      throw Error("File atau tautan Drive valid wajib diisi.");
    const { data: asset, error } = await client.rpc("register_asset", {
      payload: {
        request_id: form.get("request_id"),
        purpose: form.get("purpose"),
        filename:
          file instanceof File ? file.name : String(form.get("filename")),
        mime_type: file instanceof File ? file.type : null,
        byte_size: bytes?.length ?? null,
        drive_url: typeof url === "string" ? url : null,
      },
    });
    if (error) throw Error(error.message);
    if (bytes && file instanceof File) {
      const { error: uploadError } = await client.storage
        .from("grafis-private")
        .upload(asset.private_object_path, bytes, {
          contentType: file.type,
          upsert: false,
        });
      if (uploadError) throw Error("Upload file gagal.");
      const validator = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        (process.env.SUPABASE_SERVICE_ROLE_KEY ||
          process.env.SUPABASE_SECRET_KEY)!,
        { auth: { persistSession: false } },
      );
      const { error: finalError } = await validator.rpc(
        "finalize_asset_checked",
        {
          asset_id: asset.id,
          actor_id: actor.id,
          pdf_pages: pdfPages,
        },
      );
      if (finalError) throw Error(finalError.message);
    }
    return Response.json({ id: asset.id });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Upload gagal." },
      { status: 400 },
    );
  }
}
