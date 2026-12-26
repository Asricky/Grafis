// Input validation shared by the forms (instant feedback) and the API (the real gate).

import { z } from "zod";
import { ACTIONS } from "./workflow";
import { FORMAT_BY_CODE, MAX_COUNT, STATUSES, type TeamRole } from "./constants";
import { isDate } from "./dates";
import { isHttpsUrl, normalizePhone } from "./links";
import { PHOTO_ID, PHOTO_MAX_BYTES, PHOTO_TYPES, PHOTOS_PER_SLIDE } from "./photos";

const text = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter.`);

export const optionalUrl = z
  .string()
  .trim()
  .max(600, "Link terlalu panjang.")
  .refine((v) => v === "" || isHttpsUrl(v), { error: "Link harus lengkap dan diawali https://" });

const requiredUrl = z
  .string()
  .trim()
  .min(1, "Tempel link-nya dulu.")
  .max(600, "Link terlalu panjang.")
  .refine((v) => isHttpsUrl(v), { error: "Link harus lengkap dan diawali https://" });

const date = z.string().trim().refine(isDate, { error: "Pilih tanggal yang valid." });
const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || isDate(v), { error: "Pilih tanggal yang valid." });

const time = z
  .string()
  .trim()
  .refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), { error: "Format jam HH:MM." });

/** All parts of a request's design brief are saved in one Sheets cell, which the store refuses past
 *  45,000 characters (tables.ts, cellTooLong). Visual notes have no cap of their own: the parts
 *  share that room, and the form says so before the server has to. */
export const SLIDES_MAX_CHARS = 44_000;

export const photoSchema = z.object({
  id: z.string().regex(PHOTO_ID, "Foto tidak valid."),
  name: text(120),
  size: z.number().int().min(1).max(PHOTO_MAX_BYTES),
  type: z.enum(PHOTO_TYPES),
  preview: z.boolean(),
});

export const slideSchema = z.object({
  copy: text(1500),
  notes: z.string().trim(),
  ref: optionalUrl,
  photos: z.array(photoSchema).max(PHOTOS_PER_SLIDE, `Maksimal ${PHOTOS_PER_SLIDE} foto per slide.`).default([]),
});

export const linkRefSchema = z.object({
  label: text(60),
  url: requiredUrl,
});

export const phoneSchema = z
  .string()
  .trim()
  .refine((v) => v === "" || normalizePhone(v) !== null, { error: "Nomor WhatsApp tidak valid. Tulis dengan awalan 08 atau +62." });

const password = z.string().min(8, "Minimal 8 karakter.").max(72, "Maksimal 72 karakter.");

/** Sign-up asks for three things only: who you are, your division, a password. */
export const signUpSchema = z.object({
  name: text(60).min(2, "Tulis nama kamu."),
  department: text(60).min(1, "Pilih divisi kamu."),
  password,
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  name: text(60).min(1, "Tulis nama kamu."),
  password: z.string().min(1, "Tulis kata sandi.").max(72, "Maksimal 72 karakter."),
});

export const passwordChangeSchema = z.object({
  current: z.string().max(72).optional(),
  next: password,
});

export const profileSchema = z.object({
  name: text(80).min(2, "Tulis nama kamu."),
  department: text(60).min(1, "Pilih divisi kamu."),
  phone: phoneSchema,
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const requestFields = z.object({
  kind: z.enum(["content", "non_content"]),
  service: z.enum(["design", "upload_only"]),
  format: z.string().refine((v) => v in FORMAT_BY_CODE, { error: "Pilih format." }),
  title: text(140).min(3, "Tulis judul konten."),
  program: text(140),
  department: text(60).min(1, "Pilih divisi."),
  publishDate: date,
  publishEnd: optionalDate,
  publishTime: time,
  scheduleNote: text(200),
  slidesCount: z
    .number()
    .int("Isi angka bulat.")
    .min(1, "Minimal 1.")
    .max(MAX_COUNT, `Maksimal ${MAX_COUNT.toLocaleString("id-ID")}. Cek lagi angkanya.`)
    .nullable(),
  briefUrl: optionalUrl,
  briefText: text(4000),
  slides: z
    .array(slideSchema)
    .max(30, "Maksimal 30 bagian.")
    .refine((s) => JSON.stringify(s).length <= SLIDES_MAX_CHARS, {
      error: "Isi desain terlalu panjang untuk disimpan. Persingkat catatan visual, atau pindahkan brief ke Google Docs lalu tempel link-nya di Link brief.",
    }),
  caption: text(2200),
  assetsUrl: optionalUrl,
  references: z.array(linkRefSchema).max(12, "Maksimal 12 referensi."),
  notes: text(1000),
});

function briefRules(v: z.infer<typeof requestFields>, ctx: z.RefinementCtx) {
  const format = FORMAT_BY_CODE[v.format];
  if (format && format.kind !== v.kind) {
    ctx.addIssue({ code: "custom", message: "Format tidak cocok dengan jenis request.", path: ["format"] });
  }
  if (v.kind === "non_content" && v.service === "upload_only") {
    ctx.addIssue({ code: "custom", message: "Unggah saja hanya untuk konten media sosial.", path: ["service"] });
  }
  if (v.publishEnd && v.publishEnd < v.publishDate) {
    ctx.addIssue({ code: "custom", message: "Tanggal selesai harus setelah tanggal mulai.", path: ["publishEnd"] });
  }
  const hasWrittenBrief = v.slides.some((s) => s.copy.trim()) || v.briefText.trim().length > 0;
  if (!v.briefUrl && !hasWrittenBrief) {
    ctx.addIssue({
      code: "custom",
      message: v.service === "upload_only" ? "Tempel link materi yang akan diunggah." : "Tempel link brief atau tulis brief di sini.",
      path: ["briefUrl"],
    });
  }
}

export const requestInputSchema = requestFields
  .extend({ acknowledge: z.boolean().optional() })
  .superRefine(briefRules);
export type RequestInput = z.infer<typeof requestInputSchema>;

/**
 * A request's designers. No limit of its own: every one must be a DCM admin, so the team's size is
 * the limit. The cap only keeps a forged body from carrying thousands of ids.
 */
const designerIds = z
  .array(z.string().trim().min(1).max(64))
  .max(100, "Terlalu banyak desainer.")
  .refine((ids) => new Set(ids).size === ids.length, { error: "Desainer yang sama dipilih dua kali." });

export const requestPatchSchema = requestFields
  .partial()
  .extend({
    version: z.number().int().min(0),
    picId: z.string().max(64).optional(),
    designerId: z.string().max(64).optional(),
    /** Every designer, in order. Wins over designerId, which older clients still send. */
    designerIds: designerIds.optional(),
    socialId: z.string().max(64).optional(),
    status: z.enum(STATUSES).optional(),
    resultUrl: optionalUrl.optional(),
    postUrl: optionalUrl.optional(),
    acknowledge: z.boolean().optional(),
  });
export type RequestPatch = z.infer<typeof requestPatchSchema>;

export { briefRules };

export const actionSchema = z.object({
  action: z.enum(ACTIONS),
  version: z.number().int().min(0),
  note: text(1000).optional(),
  resultUrl: optionalUrl.optional(),
  postUrl: optionalUrl.optional(),
  publishedAt: optionalDate.optional(),
  revisionKind: z.enum(["design", "copy"]).optional(),
  assign: z
    .object({
      picId: z.string().max(64).optional(),
      designerId: z.string().max(64).optional(),
      designerIds: designerIds.optional(),
      socialId: z.string().max(64).optional(),
    })
    .optional(),
  override: z.boolean().optional(),
});
export type ActionInput = z.infer<typeof actionSchema>;

/** A browser's push subscription, as PushSubscription.toJSON() gives it, plus a device label. */
export const pushDeviceSchema = z.object({
  endpoint: z.string().trim().url().max(1000),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/, "Kunci notifikasi tidak valid."),
    auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/, "Kunci notifikasi tidak valid."),
  }),
  device: text(60).default(""),
});

export const pushEndpointSchema = z.object({ endpoint: z.string().trim().url().max(1000) });

export const commentSchema = z.object({
  message: text(1000).min(1, "Tulis komentar dulu."),
});

const teamRoles = z.array(z.enum(["pic", "design", "social"] satisfies TeamRole[])).max(3);

export const userUpdateSchema = z.object({
  version: z.number().int().min(0),
  name: text(80).min(2).optional(),
  role: z.enum(["admin", "requester"]).optional(),
  status: z.enum(["active", "blocked"]).optional(),
  department: text(60).optional(),
  phone: phoneSchema.optional(),
  teamRoles: teamRoles.optional(),
  picDepartments: z.array(text(60)).max(20).optional(),
});

/** Deleting an account names the version the admin saw, so a change made meanwhile is not lost unseen. */
export const userDeleteSchema = z.object({ version: z.number().int().min(0) });

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail tidak valid.").max(120),
  name: text(80).min(2, "Tulis nama."),
  role: z.enum(["admin", "requester"]),
  department: text(60),
  teamRoles: teamRoles.default([]),
  picDepartments: z.array(text(60)).max(20).default([]),
});

export const orgSchema = z.object({
  name: text(80).min(2),
  cabinet: text(60),
  waGroupUrl: optionalUrl,
  sheetUrl: optionalUrl,
  briefTemplateUrl: optionalUrl,
});

export const departmentListSchema = z
  .array(
    z.object({
      id: z.string().max(40).optional(),
      name: text(60).min(1, "Nama divisi kosong."),
      aliases: z.array(text(40)).max(10),
      active: z.boolean(),
    }),
  )
  .min(1, "Minimal satu divisi.")
  .max(40);

export const programListSchema = z
  .array(
    z.object({
      id: z.string().max(40).optional(),
      name: text(120).min(1, "Nama proker kosong."),
      department: text(60),
      kind: z.enum(["routine", "event"]),
      formats: text(120),
      active: z.boolean(),
      notes: text(300),
    }),
  )
  .max(300);

export const importRowSchema = z.object({
  sourceRef: z.string().min(3).max(80),
  kind: z.enum(["content", "non_content"]),
  service: z.enum(["design", "upload_only"]),
  format: z.string().max(40),
  title: text(200).min(1),
  program: text(140),
  department: text(60),
  requesterName: text(120),
  briefUrl: optionalUrl,
  submittedAt: optionalDate,
  publishDate: optionalDate,
  publishEnd: optionalDate,
  scheduleNote: text(200),
  status: z.enum(STATUSES),
  designerName: text(120),
  socialName: text(120),
  picName: text(120),
  resultUrl: optionalUrl,
  postUrl: optionalUrl,
});
export type ImportRow = z.infer<typeof importRowSchema>;

export const importCommitSchema = z.object({
  rows: z.array(importRowSchema).min(1).max(400),
});

/** First message per field, for showing next to inputs. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.map(String).join(".") : "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
