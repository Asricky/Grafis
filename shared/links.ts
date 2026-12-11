// Recognise the links people paste (Google Docs, Drive, Canva, Instagram, ...) so the UI can label
// them and offer an in-app preview where Google allows embedding.

export function isHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".");
  } catch {
    return false;
  }
}

export type LinkKind =
  | "gdoc"
  | "gsheet"
  | "gslides"
  | "gform"
  | "gdrive_file"
  | "gdrive_folder"
  | "canva"
  | "figma"
  | "instagram"
  | "tiktok"
  | "youtube"
  | "sharepoint"
  | "web";

export interface LinkInfo {
  kind: LinkKind;
  label: string;
  host: string;
  /** URL that can be shown in an iframe, when the provider supports it. */
  embedUrl: string | null;
}

const LABEL: Record<LinkKind, string> = {
  gdoc: "Google Docs",
  gsheet: "Google Sheets",
  gslides: "Google Slides",
  gform: "Google Form",
  gdrive_file: "File Drive",
  gdrive_folder: "Folder Drive",
  canva: "Canva",
  figma: "Figma",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  sharepoint: "OneDrive / SharePoint",
  web: "Tautan",
};

export function describeLink(url: string): LinkInfo {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { kind: "web", label: LABEL.web, host: "", embedUrl: null };
  }
  const host = u.hostname.replace(/^www\./, "");
  const path = u.pathname;
  const id = path.match(/\/d\/([\w-]{10,})/)?.[1] ?? u.searchParams.get("id") ?? "";
  const make = (kind: LinkKind, embedUrl: string | null = null): LinkInfo => ({ kind, label: LABEL[kind], host, embedUrl });

  if (host === "docs.google.com") {
    if (path.startsWith("/document/")) return make("gdoc", id ? `https://docs.google.com/document/d/${id}/preview` : null);
    if (path.startsWith("/spreadsheets/")) return make("gsheet", id ? `https://docs.google.com/spreadsheets/d/${id}/preview` : null);
    if (path.startsWith("/presentation/")) return make("gslides", id ? `https://docs.google.com/presentation/d/${id}/preview` : null);
    if (path.startsWith("/forms/")) return make("gform");
    return make("web");
  }
  if (host === "drive.google.com") {
    const folder = path.match(/\/folders\/([\w-]{10,})/)?.[1];
    if (folder) return make("gdrive_folder", `https://drive.google.com/embeddedfolderview?id=${folder}#grid`);
    return make("gdrive_file", id ? `https://drive.google.com/file/d/${id}/preview` : null);
  }
  if (host.endsWith("canva.com")) return make("canva");
  if (host.endsWith("figma.com")) return make("figma");
  if (host.endsWith("instagram.com")) return make("instagram");
  if (host.endsWith("tiktok.com")) return make("tiktok");
  if (host.endsWith("youtube.com") || host === "youtu.be") return make("youtube");
  if (host.endsWith("sharepoint.com") || host.endsWith("onedrive.live.com")) return make("sharepoint");
  return make("web");
}

/** Spreadsheet id from a Google Sheets URL or a bare id. */
/** Where a template opens for someone to fill in: Google's "make a copy" page for a Docs, Sheets
 *  or Slides file, so nobody types into the template itself; any other link as it is. */
export function templateCopyUrl(url: string): string {
  const m = url.trim().match(/^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]{20,})/);
  return m ? `https://docs.google.com/${m[1]}/d/${m[2]}/copy` : url.trim();
}

export function spreadsheetIdFrom(input: string): string | null {
  const trimmed = input.trim();
  const m = trimmed.match(/\/spreadsheets\/d\/([\w-]{20,})/);
  if (m) return m[1]!;
  return /^[\w-]{25,}$/.test(trimmed) ? trimmed : null;
}

/** Indonesian WhatsApp numbers to the 62… form used by wa.me links. */
export function normalizePhone(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  let d = raw.replace(/[^\d]/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return /^628\d{7,12}$/.test(d) ? d : null;
}

export function whatsappLink(phone: string, text: string): string | null {
  const p = normalizePhone(phone);
  return p ? `https://wa.me/${p}?text=${encodeURIComponent(text)}` : null;
}
