import { driveUrl } from "../domain";
export type ProviderResult = {
  state: "needs_action" | "unsupported" | "verified" | "failed";
  message: string;
  providerId?: string;
  url?: string;
};
export interface DriveArchiveProvider {
  readonly mode: "manual" | "shared_drive" | "oauth";
  checkConnection(): Promise<ProviderResult>;
  ensureRequestFolder(requestCode: string): Promise<ProviderResult>;
  archiveAsset(input: {
    requestId: string;
    versionId: string;
    assetId: string;
    idempotencyKey: string;
  }): Promise<ProviderResult>;
  inspectAsset(url: string): Promise<ProviderResult>;
  ensureApprovedAccess(input: {
    url: string;
    requesterEmail: string;
  }): Promise<ProviderResult>;
}
export class ManualDriveProvider implements DriveArchiveProvider {
  readonly mode = "manual" as const;
  async checkConnection(): Promise<ProviderResult> {
    return {
      state: "needs_action",
      message: "Mode manual. Tidak ada kredensial API Google Drive.",
    };
  }
  async ensureRequestFolder(): Promise<ProviderResult> {
    return {
      state: "needs_action",
      message: "Buat folder organisasi secara manual dengan akses terbatas.",
    };
  }
  async archiveAsset(): Promise<ProviderResult> {
    return {
      state: "needs_action",
      message:
        "PIC perlu mengarsipkan versi yang disetujui dan mencatat konfirmasi manual.",
    };
  }
  async inspectAsset(url: string): Promise<ProviderResult> {
    if (!driveUrl.safeParse(url).success)
      return { state: "failed", message: "Format URL Drive tidak valid." };
    return {
      state: "unsupported",
      message:
        "Format URL valid; akses, pemilik, dan isi belum diverifikasi melalui API.",
      url,
    };
  }
  async ensureApprovedAccess(): Promise<ProviderResult> {
    return {
      state: "unsupported",
      message: "Periksa akses secara manual dengan akun requester yang sesuai.",
    };
  }
}
