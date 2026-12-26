// Business rules for requests: creation, edits, workflow actions. Routes stay thin.

import { FORMAT_BY_CODE, STATUS_INFO, type Status } from "../../shared/constants";
import { todayWIB } from "../../shared/dates";
import { blocking, checkRevision, checkSubmission, type PolicyIssue } from "../../shared/policy";
import { briefRules, fieldErrors, requestFields, type ActionInput, type ImportRow, type RequestInput, type RequestPatch } from "../../shared/schemas";
import type { Activity, Assignee, PublicUser, RequestItem, User } from "../../shared/types";
import { ACTION_SPEC, can, canEdit, designersOf, isOwner, nextStatus, withDesigners } from "../../shared/workflow";
import type { Snapshot, Store } from "../store/store";
import { HttpError, newId, nowIso } from "../util";

export function toPublicUser(u: User, includePhone: boolean): PublicUser {
  return {
    id: u.id,
    name: u.name || u.email.split("@")[0]!,
    role: u.role,
    department: u.department,
    avatarUrl: u.avatarUrl,
    teamRoles: u.teamRoles,
    picDepartments: u.picDepartments,
    phone: includePhone ? u.phone : "",
  };
}

/** Lists don't need the brief body; other departments never see the requester's e-mail. */
export function summarize(r: RequestItem, includeEmail: boolean): RequestItem {
  return {
    ...r,
    slides: [],
    briefText: "",
    caption: "",
    references: [],
    notes: "",
    requesterEmail: includeEmail ? r.requesterEmail : "",
    // The list needs only whether the matrix still has the row, not the values the sync compares.
    matrix: r.matrix ? { ...r.matrix, s: {}, a: undefined } : null,
  };
}

/** Admins see everything, everyone their own requests, approved PJ their division's too. */
export function canView(r: RequestItem, me: User): boolean {
  return me.role === "admin" || isOwner(r, me) || (me.status === "active" && !!me.department && r.department === me.department);
}

function activity(req: RequestItem, me: User, type: Activity["type"], extra: Partial<Activity> = {}): Activity {
  return {
    id: newId(),
    requestId: req.id,
    at: nowIso(),
    actorId: me.id,
    actorName: me.name || me.email,
    type,
    fromStatus: "",
    toStatus: "",
    message: "",
    meta: {},
    ...extra,
  };
}

function pickPic(snapshot: Snapshot, department: string): User | undefined {
  const dept = department.toLowerCase();
  return snapshot.users
    .map((u) => u.item)
    .filter(
      (u) =>
        u.role === "admin" &&
        u.status === "active" &&
        u.teamRoles.includes("pic") &&
        u.picDepartments.some((d) => d.toLowerCase() === dept),
    )
    .sort((a, b) => a.name.localeCompare(b.name))[0];
}

function staff(snapshot: Snapshot, id: string | undefined, label: string): User | null {
  if (!id) return null;
  const u = snapshot.users.find((l) => l.item.id === id)?.item;
  if (!u || u.role !== "admin") throw new HttpError(400, `${label} harus anggota DCM (Admin).`);
  return u;
}

/**
 * The designers an admin asked for, as accounts. `ids` is the whole list from a client that knows
 * about several designers; `single` is the one id an older client sends, which only replaces the
 * first designer and keeps the others. Returns null when the request says nothing about designers.
 * Someone already on the request may stay after leaving DCM, so the rest of the team can still change.
 */
function wantedDesigners(snapshot: Snapshot, cur: RequestItem, ids: string[] | undefined, single: string | undefined): Assignee[] | null {
  const now = designersOf(cur);
  const pick = (id: string): Assignee => {
    const stays = now.find((d) => d.id === id);
    if (stays && snapshot.users.find((l) => l.item.id === id)?.item.role !== "admin") return stays;
    const u = staff(snapshot, id, "Desainer")!;
    return { id: u.id, name: u.name };
  };
  if (ids !== undefined) return ids.map(pick);
  // An older client sends its one id with every save. Unchanged says nothing, also when the first
  // designer is only a name from the matrix (no id).
  if (single === undefined || single === cur.designerId) return null;
  const rest = now.slice(1);
  return single ? [pick(single), ...rest.filter((d) => d.id !== single)] : rest;
}

function sameDesigners(a: Assignee[], b: Assignee[]): boolean {
  return a.length === b.length && a.every((d, i) => d.id === b[i]!.id && d.name === b[i]!.name);
}

const designerNames = (list: Assignee[]) => list.map((d) => d.name).join(", ");

function departmentName(snapshot: Snapshot, name: string): string {
  const d = snapshot.departments.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  if (!d) throw new HttpError(400, "Divisi tidak dikenal.", { fields: { department: "Pilih divisi dari daftar." } });
  return d.name;
}

function cleanSlides(slides: RequestItem["slides"]) {
  return slides
    .map((s) => ({ copy: s.copy.trim(), notes: s.notes.trim(), ref: s.ref.trim(), ...(s.photos?.length ? { photos: s.photos } : {}) }))
    .filter((s) => s.copy || s.notes || s.ref || s.photos?.length);
}

function slidesCountFor(format: string, slides: RequestItem["slides"], given: number | null): number | null {
  const f = FORMAT_BY_CODE[format];
  if (!f) return given;
  if (f.code === "ig_single") return 1;
  return slides.length || given || null;
}

function policyGate(issues: PolicyIssue[], me: User, acknowledge: boolean | undefined) {
  const blockers = blocking(issues);
  if (blockers.length && me.role !== "admin") {
    throw new HttpError(422, blockers[0]!.message, { code: "policy_block", issues });
  }
  const warnings = issues.filter((i) => i.mode === "warn" || me.role === "admin");
  if (warnings.length && !acknowledge) {
    throw new HttpError(422, "Ada aturan request yang perlu kamu baca dulu.", { code: "needs_ack", issues });
  }
  return warnings.map((w) => w.message);
}

export async function createRequest(store: Store, me: User, input: RequestInput): Promise<RequestItem> {
  const snap = await store.snapshot();
  const today = todayWIB();
  const department = me.role === "admin" ? departmentName(snap, input.department) : departmentName(snap, me.department || input.department);
  const slides = cleanSlides(input.slides);
  const slidesCount = slidesCountFor(input.format, slides, input.slidesCount);
  const issues = checkSubmission(
    { kind: input.kind, service: input.service, format: input.format, department, publishDate: input.publishDate, slidesCount },
    { today, policy: snap.settings.policy, existing: snap.requests.map((r) => r.item) },
  );
  const flags = policyGate(issues, me, input.acknowledge);
  const pic = pickPic(snap, department);
  const now = nowIso();

  const [created] = await store.createRequests((codeFor) => {
    const item: RequestItem = {
      id: newId(),
      code: codeFor(today),
      title: input.title,
      program: input.program,
      department,
      kind: input.kind,
      service: input.kind === "content" ? input.service : "design",
      format: input.format,
      slidesCount,
      publishDate: input.publishDate,
      publishEnd: input.publishEnd,
      publishTime: input.publishTime,
      scheduleNote: input.scheduleNote,
      briefUrl: input.briefUrl,
      briefText: input.briefText,
      slides,
      caption: input.caption,
      assetsUrl: input.assetsUrl,
      references: input.references,
      notes: input.notes,
      status: "submitted",
      statusAt: now,
      requesterId: me.id,
      requesterName: me.name,
      requesterEmail: me.email,
      picId: pic?.id ?? "",
      picName: pic?.name ?? "",
      designerId: "",
      designerName: "",
      socialId: "",
      socialName: "",
      resultUrl: "",
      resultNote: "",
      postUrl: "",
      publishedAt: "",
      designRevisions: 0,
      copyRevisions: 0,
      policyFlags: flags,
      submittedAt: now,
      createdAt: now,
      updatedAt: now,
      version: 1,
      source: "app",
      matrix: null,
      sourceRef: "",
    };
    return { items: [item], activity: [activity(item, me, "created", { toStatus: "submitted", message: flags.join(" ") })] };
  });
  return created!;
}

const REQUESTER_FIELDS = [
  "kind",
  "service",
  "format",
  "title",
  "program",
  "department",
  "publishDate",
  "publishEnd",
  "publishTime",
  "scheduleNote",
  "slidesCount",
  "briefUrl",
  "briefText",
  "slides",
  "caption",
  "assetsUrl",
  "references",
  "notes",
] as const;

const FIELD_LABEL: Record<string, string> = {
  kind: "jenis",
  service: "layanan",
  format: "format",
  title: "judul",
  program: "proker",
  department: "divisi",
  publishDate: "tanggal tayang",
  publishEnd: "tanggal selesai",
  publishTime: "jam tayang",
  scheduleNote: "catatan jadwal",
  slidesCount: "jumlah slide",
  briefUrl: "link brief",
  briefText: "arahan desain",
  slides: "isi slide",
  caption: "caption",
  assetsUrl: "folder aset",
  references: "referensi",
  notes: "catatan",
  resultUrl: "hasil desain",
  postUrl: "link postingan",
};

export async function patchRequest(store: Store, me: User, id: string, patch: RequestPatch): Promise<RequestItem> {
  return store.updateRequest(id, patch.version, (cur, { snapshot }) => {
    if (!canEdit(cur, me)) throw new HttpError(403, "Request ini tidak bisa diubah lagi.");
    const isAdmin = me.role === "admin";
    const next: RequestItem = { ...cur };
    const changed: string[] = [];
    for (const key of REQUESTER_FIELDS) {
      const value = patch[key];
      if (value === undefined) continue;
      if (JSON.stringify(value) !== JSON.stringify(cur[key])) {
        (next as unknown as Record<string, unknown>)[key] = value;
        changed.push(FIELD_LABEL[key] ?? key);
      }
    }
    if (!isAdmin && next.department !== cur.department) throw new HttpError(403, "Divisi request tidak bisa dipindah.");
    if (next.department !== cur.department) next.department = departmentName(snapshot, next.department);
    if (next.kind === "non_content") next.service = "design";
    next.slides = cleanSlides(next.slides);
    next.slidesCount = slidesCountFor(next.format, next.slides, next.slidesCount);

    // Only when the brief itself changes: an imported request without one can still get a designer or a status.
    if (changed.length) {
      const parsed = requestFields.superRefine(briefRules).safeParse(Object.fromEntries(REQUESTER_FIELDS.map((k) => [k, next[k]])));
      if (!parsed.success) throw new HttpError(400, "Periksa lagi isian request.", { fields: fieldErrors(parsed.error) });
    }

    const acts: Activity[] = [];
    if (changed.some((c) => ["tanggal tayang", "format", "isi slide", "jumlah slide", "layanan"].includes(c))) {
      const issues = checkSubmission(
        { kind: next.kind, service: next.service, format: next.format, department: next.department, publishDate: next.publishDate, slidesCount: next.slidesCount },
        { today: todayWIB(), policy: snapshot.settings.policy, existing: snapshot.requests.map((r) => r.item), excludeId: cur.id },
      ).filter((i) => i.rule !== "weekly");
      const flags = policyGate(issues, me, patch.acknowledge);
      next.policyFlags = [...new Set([...cur.policyFlags, ...flags])];
    }

    if (isAdmin) {
      const assigned: string[] = [];
      for (const [idKey, nameKey, label] of [
        ["picId", "picName", "PIC"],
        ["socialId", "socialName", "Sosmed"],
      ] as const) {
        const value = patch[idKey];
        if (value === undefined || value === cur[idKey]) continue;
        const u = staff(snapshot, value, label);
        next[idKey] = u?.id ?? "";
        next[nameKey] = u?.name ?? "";
        assigned.push(`${label}: ${u?.name ?? "kosong"}`);
      }
      const designers = wantedDesigners(snapshot, cur, patch.designerIds, patch.designerId);
      if (designers && !sameDesigners(designers, designersOf(cur))) {
        Object.assign(next, withDesigners(next, designers));
        // "Desainer:" is what the matrix sync looks for to tell an app edit (editedInApp).
        assigned.splice(1, 0, `Desainer: ${designerNames(designers) || "kosong"}`);
      }
      if (assigned.length) acts.push(activity(cur, me, "assigned", { message: assigned.join(", ") }));
      for (const key of ["resultUrl", "postUrl"] as const) {
        const value = patch[key];
        if (value !== undefined && value !== cur[key]) {
          next[key] = value;
          changed.push(FIELD_LABEL[key]!);
        }
      }
      if (patch.status && patch.status !== cur.status) {
        next.status = patch.status;
        next.statusAt = nowIso();
        acts.push(
          activity(cur, me, "status", {
            fromStatus: cur.status,
            toStatus: patch.status,
            message: `Status diubah manual ke "${STATUS_INFO[patch.status].label}".`,
          }),
        );
      }
    }
    if (changed.length) acts.unshift(activity(cur, me, "edited", { message: `Mengubah ${changed.join(", ")}.` }));
    if (!acts.length) throw new HttpError(400, "Tidak ada perubahan.");
    return { next, activity: acts };
  });
}

export async function runAction(store: Store, me: User, id: string, input: ActionInput): Promise<RequestItem> {
  return store.updateRequest(id, input.version, (cur, { snapshot }) => {
    const { action } = input;
    if (!can(action, cur, me)) throw new HttpError(403, "Aksi ini tidak tersedia untuk status sekarang.");
    const spec = ACTION_SPEC[action];
    const note = input.note?.trim() ?? "";
    const today = todayWIB();
    const next: RequestItem = { ...cur };
    const meta: Record<string, string> = {};

    if (spec.needs.includes("note") && !note) throw new HttpError(400, "Tulis catatan untuk PJ.", { fields: { note: "Catatan wajib diisi." } });

    switch (action) {
      case "accept": {
        for (const [idKey, nameKey, label] of [
          ["picId", "picName", "PIC"],
          ["socialId", "socialName", "Sosmed"],
        ] as const) {
          const value = input.assign?.[idKey];
          if (value === undefined) continue;
          const u = staff(snapshot, value, label);
          next[idKey] = u?.id ?? "";
          next[nameKey] = u?.name ?? "";
        }
        const designers = wantedDesigners(snapshot, cur, input.assign?.designerIds, input.assign?.designerId);
        if (designers) Object.assign(next, withDesigners(next, designers));
        if (!next.picId) {
          next.picId = me.id;
          next.picName = me.name;
        }
        const team = designerNames(designersOf(next));
        const who = [team && `desainer ${team}`, next.socialName && `sosmed ${next.socialName}`].filter(Boolean);
        if (who.length) meta.assigned = who.join(", ");
        break;
      }
      case "deliver": {
        if (!input.resultUrl) throw new HttpError(400, "Tempel link hasil desain.", { fields: { resultUrl: "Link hasil desain wajib diisi." } });
        next.resultUrl = input.resultUrl;
        next.resultNote = note;
        meta.url = input.resultUrl;
        break;
      }
      case "request_revision": {
        const kind = input.revisionKind;
        if (!kind) throw new HttpError(400, "Pilih jenis revisi.", { fields: { revisionKind: "Pilih desain atau copywriting." } });
        const issues = checkRevision(cur, kind, { today, policy: snapshot.settings.policy });
        const blockers = blocking(issues);
        if (blockers.length && !(me.role === "admin" && input.override)) {
          throw new HttpError(422, blockers[0]!.message, { code: "policy_block", issues });
        }
        if (kind === "design") next.designRevisions = cur.designRevisions + 1;
        else next.copyRevisions = cur.copyRevisions + 1;
        meta.kind = kind;
        meta.round = String(kind === "design" ? next.designRevisions : next.copyRevisions);
        if (issues.length) meta.warning = issues.map((i) => i.message).join(" ");
        break;
      }
      case "publish": {
        if (!input.postUrl) throw new HttpError(400, "Tempel link postingan.", { fields: { postUrl: "Link postingan wajib diisi." } });
        next.postUrl = input.postUrl;
        next.publishedAt = input.publishedAt || today;
        meta.url = input.postUrl;
        break;
      }
      case "resubmit": {
        const parsed = requestFields.superRefine(briefRules).safeParse(Object.fromEntries(REQUESTER_FIELDS.map((k) => [k, cur[k]])));
        if (!parsed.success) throw new HttpError(400, "Lengkapi brief dulu sebelum mengirim ulang.", { fields: fieldErrors(parsed.error) });
        break;
      }
      default:
        break;
    }

    const to: Status = nextStatus(action, cur);
    next.status = to;
    next.statusAt = nowIso();
    const type: Activity["type"] =
      action === "deliver" ? "delivered" : action === "publish" ? "published" : action === "request_revision" ? "revision" : "status";
    return { next, activity: [activity(cur, me, type, { fromStatus: cur.status, toStatus: to, message: note, meta })] };
  });
}

export async function addComment(store: Store, me: User, id: string, message: string): Promise<Activity> {
  const snap = await store.snapshot();
  const req = snap.requests.find((r) => r.item.id === id)?.item;
  if (!req) throw new HttpError(404, "Request tidak ditemukan.");
  if (me.role !== "admin" && !isOwner(req, me)) throw new HttpError(403, "Hanya requester dan tim DCM yang bisa berkomentar.");
  const act = activity(req, me, "comment", { message });
  await store.addActivity([act]);
  return act;
}

export async function importRows(store: Store, me: User, rows: ImportRow[]): Promise<{ created: number; skipped: number }> {
  let skipped = 0;
  const created = await store.createRequests((codeFor, snap) => {
    const refs = new Set(snap.requests.map((r) => r.item.sourceRef).filter(Boolean));
    const known = new Map(snap.departments.map((d) => [d.name.toLowerCase(), d.name]));
    const items: RequestItem[] = [];
    const acts: Activity[] = [];
    const now = nowIso();
    for (const row of rows) {
      if (refs.has(row.sourceRef)) {
        skipped++;
        continue;
      }
      refs.add(row.sourceRef);
      const submitted = row.submittedAt ? `${row.submittedAt}T01:00:00.000Z` : now;
      const item: RequestItem = {
        id: newId(),
        code: codeFor(row.submittedAt || row.publishDate || todayWIB()),
        title: row.title,
        program: row.program,
        department: known.get(row.department.toLowerCase()) ?? row.department,
        kind: row.kind,
        service: row.service,
        format: FORMAT_BY_CODE[row.format] ? row.format : row.kind === "content" ? "ig_feed" : "other",
        slidesCount: null,
        publishDate: row.publishDate,
        publishEnd: row.publishEnd,
        publishTime: "",
        scheduleNote: row.scheduleNote,
        briefUrl: row.briefUrl,
        briefText: "",
        slides: [],
        caption: "",
        assetsUrl: "",
        references: [],
        notes: "",
        status: row.status,
        statusAt: now,
        requesterId: "",
        requesterName: row.requesterName,
        requesterEmail: "",
        picId: "",
        picName: row.picName,
        designerId: "",
        designerName: row.designerName,
        socialId: "",
        socialName: row.socialName,
        resultUrl: row.resultUrl,
        resultNote: "",
        postUrl: row.postUrl,
        publishedAt: row.status === "done" ? row.publishDate : "",
        designRevisions: 0,
        copyRevisions: 0,
        policyFlags: [],
        submittedAt: submitted,
        createdAt: now,
        updatedAt: now,
        version: 1,
        source: "import",
        sourceRef: row.sourceRef,
        matrix: null,
      };
      items.push(item);
      acts.push(activity(item, me, "imported", { toStatus: item.status, message: "Diimpor dari Content Matrix." }));
    }
    return { items, activity: acts };
  });
  return { created: created.length, skipped };
}
