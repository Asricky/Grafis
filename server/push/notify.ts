// Who hears about what. Each change to a request becomes a few short messages, each for the people
// it concerns: the PIC of the division for a new request, the person just assigned, the PJ when
// their brief comes back or a design is ready, the designer when a revision is asked for. Whoever
// made the change never gets a message about it, and nobody gets two messages for one change.
// Once a day, a reminder per person gathers what is waiting on them (reminderMessages).

import { formatLabel, TEAM_ROLE_LABEL, type TeamRole } from "../../shared/constants";
import { addDays, diffDays, shortDate, wibDateOf } from "../../shared/dates";
import type { RequestItem, User } from "../../shared/types";
import { designerIdsOf, designersOf, withDesigners } from "../../shared/workflow";
import type { Env } from "../env";
import type { Store } from "../store/store";
import { sendPush, type PushPayload, type VapidKeys } from "./webpush";

export interface PushMessage extends PushPayload {
  userIds: string[];
}

export function vapidKeys(env: Env): VapidKeys | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return null;
  return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || "https://dcmworkspace.pages.dev" };
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "Seseorang";
const requestUrl = (r: RequestItem, tab = "") => `/requests/${r.id}${tab ? `?tab=${tab}` : ""}`;
const when = (r: RequestItem) => (r.publishDate ? `tayang ${shortDate(r.publishDate)}` : "tanggal tayang belum diisi");
const reason = (note: string | undefined, fallback: string) => (note?.trim() ? `: ${clip(note.trim(), 160)}` : fallback);

/** The PIC konten for a division; with none set, every PIC; with no PIC at all, every admin. */
export function picsFor(department: string, users: User[]): string[] {
  const admins = users.filter((u) => u.role === "admin" && u.status === "active");
  const pics = admins.filter((u) => u.teamRoles.includes("pic"));
  const dept = department.trim().toLowerCase();
  const theirs = pics.filter((u) => u.picDepartments.some((d) => d.trim().toLowerCase() === dept));
  return (theirs.length ? theirs : pics.length ? pics : admins).map((u) => u.id);
}

/**
 * The request with only current DCM admins assigned. Someone demoted, blocked or deleted since
 * counts as nobody: they no longer hear about it, and the division's PIC does instead.
 */
function withCurrentStaff(r: RequestItem, users: User[]): RequestItem {
  const staff = new Set(users.filter((u) => u.role === "admin" && u.status === "active").map((u) => u.id));
  const keep = (id: string) => (staff.has(id) ? id : "");
  const designers = designersOf(r).filter((d) => staff.has(d.id));
  return withDesigners({ ...r, picId: keep(r.picId), socialId: keep(r.socialId) }, designers);
}

/** Drops the actor, people who can't use the app now, and anyone an earlier message already reached. */
function finish(messages: PushMessage[], actorId: string, users: User[]): PushMessage[] {
  const active = new Set(users.filter((u) => u.status === "active").map((u) => u.id));
  const told = new Set<string>([actorId]);
  const out: PushMessage[] = [];
  for (const m of messages) {
    const ids = [...new Set(m.userIds)].filter((id) => id && active.has(id) && !told.has(id));
    ids.forEach((id) => told.add(id));
    if (ids.length) out.push({ ...m, userIds: ids, title: clip(m.title, 80), body: clip(m.body, 240) });
  }
  return out;
}

const ROLE_FIELD: Array<[TeamRole, "picId" | "socialId"]> = [
  ["pic", "picId"],
  ["social", "socialId"],
];

/** Messages for a request created (`before` null) or changed by `actor`. `note` is the reason given with an action. */
export function requestMessages(before: RequestItem | null, after: RequestItem, actor: User, users: User[], note?: string): PushMessage[] {
  const r = withCurrentStaff(after, users);
  const url = requestUrl(r);
  const tag = `request-${r.id}`;
  const owner = [r.requesterId];
  const picOrTeam = r.picId ? [r.picId] : picsFor(r.department, users);
  const msgs: PushMessage[] = [];

  if (!before) {
    msgs.push({ userIds: picsFor(r.department, users), title: `Request baru dari ${r.department}`, body: `${r.title}. ${formatLabel(r.format)}, ${when(r)}.`, url, tag });
  }

  const designers = designerIdsOf(r);
  // Someone newly assigned hears it first, so the status messages below skip them. Designers come
  // first, as before; each one added to the team hears it, the ones already on it don't.
  const hadDesigners = new Set(before ? designerIdsOf(before) : []);
  for (const id of designers) {
    if (!hadDesigners.has(id)) msgs.push({ userIds: [id], title: `Kamu jadi ${TEAM_ROLE_LABEL.design.toLowerCase()}`, body: `${r.title} dari ${r.department}, ${when(r)}.`, url, tag });
  }
  for (const [role, field] of ROLE_FIELD) {
    const id = r[field];
    if (id && id !== before?.[field]) {
      msgs.push({ userIds: [id], title: `Kamu jadi ${TEAM_ROLE_LABEL[role].toLowerCase()}`, body: `${r.title} dari ${r.department}, ${when(r)}.`, url, tag });
    }
  }

  const from = before?.status;
  const to = r.status;
  if (before && from !== to) {
    const assignees = [r.picId, ...designers, r.socialId].filter(Boolean);
    switch (to) {
      case "submitted":
        if (from === "needs_brief") msgs.push({ userIds: picOrTeam, title: "Brief sudah dilengkapi", body: `${r.department} memperbarui brief ${r.title}.`, url, tag });
        else msgs.push({ userIds: owner, title: "Request dibuka lagi", body: `${r.title} dibuka lagi oleh tim DCM.`, url, tag });
        break;
      case "needs_brief":
        msgs.push({ userIds: owner, title: "Brief perlu dilengkapi", body: `${r.title}${reason(note, ". Buka request untuk melihat catatan DCM.")}`, url, tag });
        break;
      case "rejected":
        msgs.push({ userIds: owner, title: "Request ditolak", body: `${r.title}${reason(note, ".")}`, url, tag });
        break;
      case "in_progress":
        if (from === "in_review") {
          msgs.push({ userIds: designers.length ? designers : picOrTeam, title: "Revisi diminta", body: `${r.title}${reason(note, ". Buka request untuk melihat catatannya.")}`, url, tag });
        } else if (from === "submitted" || from === "needs_brief") {
          msgs.push({ userIds: owner, title: "Request diterima", body: `Tim DCM mulai mengerjakan ${r.title}.`, url, tag });
        } else {
          msgs.push({ userIds: owner, title: "Request dibuka lagi", body: `${r.title} dibuka lagi oleh tim DCM.`, url, tag });
        }
        break;
      case "in_review":
        msgs.push({ userIds: owner, title: "Hasil desain siap dicek", body: `${r.title}. Setujui atau minta revisi.`, url, tag });
        break;
      case "ready":
        msgs.push({ userIds: r.socialId ? [r.socialId] : picOrTeam, title: "Siap tayang", body: `${r.title}, ${when(r)}.`, url, tag });
        msgs.push({ userIds: designers, title: "Desain kamu disetujui", body: `${r.title} sudah disetujui.`, url, tag });
        break;
      case "done":
        if (from === "in_review") msgs.push({ userIds: designers, title: "Desain kamu disetujui", body: `${r.title} sudah disetujui.`, url, tag });
        msgs.push({ userIds: [...owner, ...designers], title: r.kind === "content" ? "Konten sudah tayang" : "Request selesai", body: `${r.title} sudah selesai.`, url, tag });
        break;
      case "cancelled":
        msgs.push({ userIds: assignees.length ? assignees : picsFor(r.department, users), title: "Request dibatalkan", body: `${r.title} dibatalkan oleh ${firstName(actor.name)}.`, url, tag });
        break;
    }
  }

  // A new date or time matters to everyone working towards it. Someone told about a status change
  // in the same save already has the request open in front of them.
  const moved = before && (before.publishDate !== r.publishDate || before.publishEnd !== r.publishEnd || before.publishTime !== r.publishTime);
  if (moved && !["cancelled", "rejected", "done"].includes(r.status)) {
    const at = r.publishTime ? `, jam ${r.publishTime}` : "";
    msgs.push({ userIds: [r.requesterId, ...designers, r.socialId, r.picId], title: "Jadwal tayang diubah", body: `${r.title} sekarang ${when(r)}${at}.`, url, tag });
  }
  return finish(msgs, actor.id, users);
}

/** A comment goes to everyone working on the request; a PJ's comment with no one assigned yet goes to the PIC. */
export function commentMessages(req: RequestItem, actor: User, message: string, users: User[]): PushMessage[] {
  const r = withCurrentStaff(req, users);
  const assignees = [r.picId, ...designerIdsOf(r), r.socialId].filter(Boolean);
  const ids = [r.requesterId, ...(assignees.length ? assignees : picsFor(r.department, users))];
  return finish([{ userIds: ids, title: `${firstName(actor.name)} berkomentar`, body: `${r.title}: "${clip(message.trim(), 160)}"`, url: requestUrl(r, "riwayat"), tag: `comment-${r.id}` }], actor.id, users);
}

export const REMINDER_KEY = "push_reminders";

interface Due {
  userIds: string[];
  req: RequestItem;
  title: string;
  line: string;
  /** Lower comes first: what goes out today before what has only been waiting. */
  rank: number;
}

/**
 * The day's reminders, one message per person: what is due soon or has waited too long on them.
 * Posting today or tomorrow (sosmed), a design not sent with two days left (designer), a design or
 * a returned brief left two days with the PJ, and a brief DCM hasn't checked in `escalationDays`
 * (PIC). Without someone assigned, the division's PIC hears it.
 */
export function reminderMessages(requests: RequestItem[], users: User[], today: string, escalationDays: number): PushMessage[] {
  const tomorrow = addDays(today, 1);
  const day = (d: string) => (d === today ? "hari ini" : d === tomorrow ? "besok" : "lusa");
  const dues: Due[] = [];
  for (const req of requests) {
    const r = withCurrentStaff(req, users);
    const team = r.picId ? [r.picId] : picsFor(r.department, users);
    const since = wibDateOf(r.statusAt || r.updatedAt || r.submittedAt);
    const waited = since ? diffDays(since, today) : 0;
    const left = r.publishDate ? diffDays(today, r.publishDate) : -1;
    if (r.status === "ready" && left >= 0 && left <= 1) {
      dues.push({ userIds: r.socialId ? [r.socialId] : team, req: r, title: `Tayang ${day(r.publishDate)}`, line: `${r.title} tayang ${day(r.publishDate)}.`, rank: 0 });
    } else if (r.status === "in_progress" && left >= 0 && left <= 2) {
      dues.push({ userIds: designerIdsOf(r).length ? designerIdsOf(r) : team, req: r, title: "Desain belum dikirim", line: `${r.title} tayang ${day(r.publishDate)}, desainnya belum dikirim.`, rank: 1 });
    } else if (r.status === "in_review" && waited >= 2) {
      dues.push({ userIds: [r.requesterId], req: r, title: "Hasil desain menunggu kamu cek", line: `${r.title} menunggu kamu cek sejak ${waited} hari lalu.`, rank: 2 });
    } else if (r.status === "needs_brief" && waited >= 2) {
      dues.push({ userIds: [r.requesterId], req: r, title: "Brief belum dilengkapi", line: `${r.title} menunggu brief kamu sejak ${waited} hari lalu.`, rank: 3 });
    } else if (r.status === "submitted" && waited >= escalationDays) {
      dues.push({ userIds: team, req: r, title: "Brief belum dicek", line: `${r.title} dari ${r.department} belum dicek sejak ${waited} hari lalu.`, rank: 4 });
    }
  }

  const active = new Set(users.filter((u) => u.status === "active").map((u) => u.id));
  const perUser = new Map<string, Due[]>();
  for (const d of dues) {
    for (const id of new Set(d.userIds)) if (id && active.has(id)) perUser.set(id, [...(perUser.get(id) ?? []), d]);
  }
  const out: PushMessage[] = [];
  for (const [id, list] of perUser) {
    list.sort((a, b) => a.rank - b.rank || a.req.publishDate.localeCompare(b.req.publishDate));
    const first = list[0]!;
    const more = list.length - 3;
    out.push(
      list.length === 1
        ? { userIds: [id], title: first.title, body: clip(first.line, 240), url: requestUrl(first.req), tag: "reminder" }
        : {
            userIds: [id],
            title: `${list.length} request butuh perhatianmu`,
            body: clip(`${list.slice(0, 3).map((d) => d.line).join(" ")}${more > 0 ? ` Dan ${more} lainnya.` : ""}`, 240),
            url: "/",
            tag: "reminder",
          },
    );
  }
  return out;
}

/** Sends the day's reminders once, whichever request first gets here after the hour. */
export async function sendDailyReminders(env: Env, store: Store, today: string): Promise<void> {
  if (!vapidKeys(env)) return;
  if (!(await store.claimDay(REMINDER_KEY, today))) return;
  const snap = await store.snapshot();
  const messages = reminderMessages(
    snap.requests.map((r) => r.item),
    snap.users.map((u) => u.item),
    today,
    snap.settings.policy.escalationDays,
  );
  await deliver(env, store, messages);
}

/** A new account waiting for approval, to every admin. */
export function pendingAccountMessages(account: User, users: User[]): PushMessage[] {
  const admins = users.filter((u) => u.role === "admin").map((u) => u.id);
  return finish([{ userIds: admins, title: "Akun baru menunggu persetujuan", body: `${account.name} dari ${account.department}.`, url: "/admin/users", tag: "pending-accounts" }], account.id, users);
}

/** Tells someone their account was approved. They may have turned notifications on while waiting. */
export function approvedMessages(account: User, actor: User): PushMessage[] {
  return finish(
    [{ userIds: [account.id], title: "Akun kamu sudah disetujui", body: "Sekarang kamu bisa membuat request desain dan memantau prosesnya.", url: "/", tag: "account" }],
    actor.id,
    [account],
  );
}

/**
 * Sends messages to every device of each recipient. Devices the push service no longer knows are
 * forgotten. Failures are logged, never thrown: a notification must not undo the change it reports.
 */
export async function deliver(env: Env, store: Store, messages: PushMessage[]): Promise<void> {
  const keys = vapidKeys(env);
  if (!keys || !messages.length) return;
  const devices = (await store.snapshot()).pushDevices.map((d) => d.item);
  const gone: string[] = [];
  await Promise.all(
    messages.flatMap(({ userIds, ...payload }) =>
      devices
        .filter((d) => userIds.includes(d.userId))
        .map(async (d) => {
          try {
            const status = await sendPush(d, payload, keys, "high");
            if (status === 404 || status === 410) gone.push(d.id);
            else if (status >= 400) console.warn(`push ${status} for a ${d.device} device`);
          } catch (err) {
            console.error("push failed", err);
          }
        }),
    ),
  );
  if (gone.length) await store.removePushDevices(gone).catch((err) => console.error("could not forget push devices", err));
}
