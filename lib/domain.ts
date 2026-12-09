import { z } from "zod";
import type { Database } from "./database.types";

export const roles = ["requester", "dcm_admin", "super_admin"] as const;
export type Role = (typeof roles)[number];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export const statuses = {
  DRAFT: "Draft",
  SUBMITTED: "Diajukan",
  NEEDS_INFO: "Perlu Informasi",
  QUEUED: "Dalam Antrean",
  IN_PROGRESS: "Sedang Dikerjakan",
  IN_REVIEW: "Menunggu Review",
  REVISION_REQUESTED: "Perlu Revisi",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
} as const;
export type Status = keyof typeof statuses;
export const options = {
  request_type_code: [
    ["feeds", "Feeds"],
    ["reels", "Reels"],
    ["story", "Story"],
    ["vbg", "VBG"],
    ["cue_card_poster", "Cue Card/Poster"],
    ["physical", "Physical"],
    ["others", "Others"],
  ],
  channel_code: [
    ["ig_genbi_telu", "IG genbi_telU"],
    ["website", "Website"],
    ["physical", "Physical"],
  ],
  content_kind_code: [
    ["content", "Content"],
    ["non_content", "Non-Content"],
  ],
  orientation_code: [
    ["portrait", "Portrait"],
    ["landscape", "Landscape"],
  ],
} as const;
export type OptionKey = keyof typeof options;
export const unitModes: Record<string, string> = {
  feeds: "slide",
  story: "frame",
  reels: "scene",
  vbg: "item",
  cue_card_poster: "item",
  physical: "item",
  others: "item",
};
export const modeLabels: Record<string, string> = {
  slide: "Slide",
  frame: "Frame",
  scene: "Scene",
  item: "Item",
};
export const https = z
  .string()
  .max(2000)
  .refine((v) => {
    try {
      const u = new URL(v);
      return (
        u.protocol === "https:" && !u.username && !u.password && !!u.hostname
      );
    } catch {
      return false;
    }
  }, "Gunakan tautan HTTPS yang valid.");
export const driveUrl = https.refine((v) => {
  const u = new URL(v);
  return (
    ["drive.google.com", "docs.google.com"].includes(u.hostname) &&
    /^\/(file\/d\/|drive\/folders\/|document\/d\/|presentation\/d\/|spreadsheets\/d\/)[a-zA-Z0-9_-]+/.test(
      u.pathname,
    )
  );
}, "Gunakan tautan file atau folder Google Drive.");
export type RichNode = {
  attrs?: { start?: number };
  type: string;
  text?: string;
  content?: RichNode[];
  marks?: {
    type: string;
    attrs?: {
      href: string;
      target?: string | null;
      rel?: string | null;
      class?: string | null;
    };
  }[];
};
const allowedNodes = [
  "doc",
  "paragraph",
  "text",
  "hardBreak",
  "bulletList",
  "orderedList",
  "listItem",
];
export function validateRich(value: unknown): RichNode {
  let chars = 0;
  function walk(n: unknown, depth: number): RichNode {
    if (!n || typeof n !== "object" || depth > 12)
      throw Error("Dokumen tidak valid.");
    const x = n as RichNode;
    if (
      !allowedNodes.includes(x.type) ||
      Object.keys(x).some(
        (k) => !["type", "text", "content", "marks", "attrs"].includes(k),
      )
    )
      throw Error("Format teks tidak didukung.");
    // Tiptap list start is the only accepted node attribute.
    const attrs = (n as { attrs?: Record<string, unknown> }).attrs;
    if (
      attrs &&
      !(
        x.type === "orderedList" &&
        Object.keys(attrs).every((k) => k === "start") &&
        Number.isInteger(attrs.start) &&
        Number(attrs.start) > 0
      )
    )
      throw Error("Atribut teks tidak didukung.");
    if (x.text !== undefined) {
      if (x.type !== "text" || typeof x.text !== "string")
        throw Error("Teks tidak valid.");
      chars += x.text.length;
    }
    x.marks?.forEach((m) => {
      if (!["bold", "italic", "link"].includes(m.type))
        throw Error("Format tidak didukung.");
      if (m.type === "link") https.parse(m.attrs?.href);
      else if (m.attrs) throw Error("Atribut format tidak didukung.");
    });
    x.content?.forEach((c) => walk(c, depth + 1));
    return x;
  }
  const doc = walk(value, 0);
  if (
    doc.type !== "doc" ||
    chars > 20000 ||
    JSON.stringify(doc).length > 200000
  )
    throw Error("Teks terlalu panjang.");
  return doc;
}
export const rich = z.unknown().transform((v, ctx) => {
  try {
    return validateRich(v);
  } catch {
    ctx.addIssue({
      code: "custom",
      message: "Format teks atau tautan tidak aman.",
    });
    return z.NEVER;
  }
});
export const emptyDoc = (): RichNode => ({
  type: "doc",
  content: [{ type: "paragraph" }],
});
export const textDoc = (s: string): RichNode => ({
  type: "doc",
  content: s.split("\n").map((text) => ({
    type: "paragraph",
    ...(text ? { content: [{ type: "text", text }] } : {}),
  })),
});
export function plain(n: RichNode | undefined): string {
  if (!n) return "";
  if (n.type === "text") return n.text ?? "";
  if (n.type === "hardBreak") return "\n";
  return (n.content ?? [])
    .map(plain)
    .join(["doc", "bulletList", "orderedList"].includes(n.type) ? "\n" : "");
}
export const referenceSchema = z
  .object({
    id: z.uuid(),
    label: z.string().trim().min(1).max(150),
    external_url: https.nullable(),
    asset_id: z.uuid().nullable(),
  })
  .strict()
  .refine((r) => !!r.external_url !== !!r.asset_id, "Pilih tautan atau file.");
export const unitSchema = z
  .object({
    id: z.uuid(),
    title: z.string().max(160),
    copy_doc: rich,
    notes_doc: rich,
    no_copywriting: z.boolean(),
    references: z.array(referenceSchema).max(20),
  })
  .strict();
export const briefSchema = z
  .object({
    title: z.string().max(200),
    work_program_id: z.uuid().nullable().default(null),
    format_code: z.string().max(60).nullable().default(null),
    external_brief_url: https.nullable().default(null),
    coverage_at: z.iso.datetime({ offset: true }).nullable().default(null),
    program_name: z.string().max(160).optional(),
    format_label: z.string().max(100).optional(),
    request_type_code: z.string().max(60),
    channel_code: z.string().max(60),
    content_kind_code: z.string().max(60),
    orientation_code: z.string().max(60),
    size_text: z.string().max(200),
    other_request_text: z.string().max(2000),
    is_ads: z.boolean().nullable(),
    upload_at: z.iso.datetime({ offset: true }).nullable(),
    requested_due_at: z.iso.datetime({ offset: true }).nullable(),
    global_guidelines_doc: rich,
    caption_doc: rich,
    units: z.array(unitSchema).max(50),
    references: z.array(referenceSchema).max(20),
    extensions: z
      .record(
        z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
        z.union([z.string().max(2000), z.number().finite(), z.null()]),
      )
      .default({}),
  })
  .strict();
export type Brief = z.infer<typeof briefSchema>;
export type Unit = Brief["units"][number];
export type Reference = Brief["references"][number];
export function newUnit(): Unit {
  return {
    id: crypto.randomUUID(),
    title: "",
    copy_doc: emptyDoc(),
    notes_doc: emptyDoc(),
    no_copywriting: false,
    references: [],
  };
}
export function newBrief(): Brief {
  return {
    work_program_id: null,
    format_code: null,
    external_brief_url: null,
    coverage_at: null,
    title: "",
    request_type_code: "",
    channel_code: "",
    content_kind_code: "",
    orientation_code: "",
    size_text: "",
    other_request_text: "",
    is_ads: null,
    upload_at: null,
    requested_due_at: null,
    global_guidelines_doc: emptyDoc(),
    caption_doc: emptyDoc(),
    units: [newUnit()],
    references: [],
    extensions: {},
  };
}
export function duplicateUnit(u: Unit): Unit {
  return {
    ...structuredClone(u),
    id: crypto.randomUUID(),
    references: u.references.map((r) => ({ ...r, id: crypto.randomUUID() })),
  };
}
export function validateSubmission(
  b: Brief,
  now = new Date(),
  previous?: Brief,
  policy = { digital_upload_required: true },
): string[] {
  const errors: string[] = [];
  if (!b.title.trim()) errors.push("Judul wajib diisi.");
  (["request_type_code", "channel_code", "content_kind_code"] as const).forEach(
    (k) => {
      if (!b[k]) errors.push(`${k} wajib dipilih.`);
    },
  );
  if (b.is_ads === null) errors.push("Pilih Ads Yes atau No.");
  if (
    (b.request_type_code === "physical" || b.channel_code === "physical") &&
    (!b.size_text.trim() || b.size_text.trim() === "-" || !b.orientation_code)
  )
    errors.push("Physical memerlukan Size dan Orientation.");
  if (b.request_type_code === "others" && !b.other_request_text.trim())
    errors.push("Jelaskan request Others.");
  if (
    policy.digital_upload_required &&
    b.content_kind_code === "content" &&
    b.request_type_code !== "physical" &&
    b.channel_code !== "physical" &&
    !b.upload_at
  )
    errors.push("Jadwal upload wajib diisi.");
  if (!b.requested_due_at) errors.push("Deadline pengerjaan wajib diisi.");
  for (const k of ["requested_due_at", "upload_at"] as const) {
    if (b[k] && new Date(b[k]!) <= now && b[k] !== previous?.[k])
      errors.push("Tanggal baru harus di masa depan.");
  }
  if (
    b.upload_at &&
    b.requested_due_at &&
    Date.parse(b.requested_due_at) > Date.parse(b.upload_at)
  )
    errors.push("Deadline pengerjaan harus sebelum jadwal upload.");
  if (!b.units.length) errors.push("Tambahkan setidaknya satu unit konten.");
  if (new Set(b.units.map((u) => u.id)).size !== b.units.length)
    errors.push("ID unit duplikat.");
  b.units.forEach((u, i) => {
    if (
      (!u.no_copywriting && !plain(u.copy_doc).trim()) ||
      (u.no_copywriting && !plain(u.notes_doc).trim() && !u.references.length)
    )
      errors.push(`Lengkapi copywriting atau referensi unit ${i + 1}.`);
  });
  return errors;
}
export type RequestRow = {
  work_program_id?: string | null;
  format_code?: string | null;
  program_name_snapshot?: string | null;
  policy_version_id?: string | null;
  policy_warnings?: import("./eskalasi").PolicyIssue[];
  previous_request_id?: string | null;
  id: string;
  request_code: string | null;
  requester_id: string;
  status: Status;
  title: string;
  row_version: number;
  template_version_id: string;
  brief: Brief;
  submitted_brief: Brief | null;
  submitted_at: string | null;
  agreed_due_at: string | null;
  original_agreed_due_at: string | null;
  first_started_at: string | null;
  first_review_at: string | null;
  first_review_pic_id: string | null;
  accepted_at: string | null;
  accepted_pic_id: string | null;
  accepted_due_at: string | null;
  accepted_version_id: string | null;
  upload_at: string | null;
  requested_due_at: string | null;
  requester_name_snapshot: string | null;
  requester_email_snapshot: string | null;
  department_name_snapshot: string | null;
  updated_at: string;
};
export type TemplateConfig = {
  sectionOrder?: string[];
  extraRequired?: string[];
  extensionFields?: ExtensionField[];
  options: Record<OptionKey, { value: string; label: string }[]>;
  unitModes: Record<string, string>;
  digital_upload_required: boolean;
  hide_non_content_caption: boolean;
  max_units: number;
};
export type ExtensionField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select" | "url";
  required: boolean;
  choices?: string[];
};
export const defaultTemplate: TemplateConfig = {
  options: Object.fromEntries(
    Object.entries(options).map(([k, v]) => [
      k,
      v.map(([value, label]) => ({ value, label })),
    ]),
  ) as TemplateConfig["options"],
  unitModes,
  digital_upload_required: true,
  hide_non_content_caption: true,
  max_units: 50,
};
export function toWib(s: string | null) {
  if (!s) return "";
  const d = new Date(new Date(s).getTime() + 7 * 3600000);
  return d.toISOString().slice(0, 16);
}
export function fromWib(s: string) {
  return s ? new Date(s + ":00+07:00").toISOString() : null;
}
export function dateLabel(s: string | null, zone = "Asia/Jakarta") {
  return s
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: zone,
      }).format(new Date(s))
    : "—";
}
export const csvCell = (v: unknown) =>
  '"' +
  String(v ?? "")
    .replace(/^[\s]*[=+@-]/, "'$&")
    .replaceAll('"', '""') +
  '"';
