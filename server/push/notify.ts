// Who hears about what. Each change to a request becomes a few short messages, each for the people
// it concerns: the PIC of the division for a new request, the person just assigned, the PJ when
// their brief comes back or a design is ready, the designer when a revision is asked for. Whoever
// made the change never gets a message about it, and nobody gets two messages for one change.

import { formatLabel, TEAM_ROLE_LABEL, type TeamRole } from "../../shared/constants";
import { shortDate } from "../../shared/dates";
import type { RequestItem, User } from "../../shared/types";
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

const ROLE_FIELD: Array<[TeamRole, "picId" | "designerId" | "socialId"]> = [
  ["design", "designerId"],
  ["pic", "picId"],
  ["social", "socialId"],
];

/** Messages for a request created (`before` null) or changed by `actor`. `note` is the reason given with an action. */
export function requestMessages(before: RequestItem | null, after: RequestItem, actor: User, users: User[], note?: string): PushMessage[] {
  const r = after;
  const url = requestUrl(r);
  const tag = `request-${r.id}`;
  const owner = [r.requesterId];
  const picOrTeam = r.picId ? [r.picId] : picsFor(r.department, users);
  const msgs: PushMessage[] = [];

  if (!before) {
    msgs.push({ userIds: picsFor(r.department, users), title: `Request baru dari ${r.department}`, body: `${r.title}. ${formatLabel(r.format)}, ${when(r)}.`, url, tag });
  }

  // Someone newly assigned hears it first, so the status messages below skip them.
  for (const [role, field] of ROLE_FIELD) {
    const id = r[field];
    if (id && id !== before?.[field]) {
      msgs.push({ userIds: [id], title: `Kamu jadi ${TEAM_ROLE_LABEL[role].toLowerCase()}`, body: `${r.title} dari ${r.department}, ${when(r)}.`, url, tag });
    }
  }

  const from = before?.status;
  const to = r.status;
  if (before && from !== to) {
    const assignees = [r.picId, r.designerId, r.socialId].filter(Boolean);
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
          msgs.push({ userIds: r.designerId ? [r.designerId] : picOrTeam, title: "Revisi diminta", body: `${r.title}${reason(note, ". Buka request untuk melihat catatannya.")}`, url, tag });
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
        msgs.push({ userIds: [r.designerId], title: "Desain kamu disetujui", body: `${r.title} sudah disetujui.`, url, tag });
        break;
      case "done":
        if (from === "in_review") msgs.push({ userIds: [r.designerId], title: "Desain kamu disetujui", body: `${r.title} sudah disetujui.`, url, tag });
        msgs.push({ userIds: [...owner, r.designerId], title: r.kind === "content" ? "Konten sudah tayang" : "Request selesai", body: `${r.title} sudah selesai.`, url, tag });
        break;
      case "cancelled":
        msgs.push({ userIds: assignees.length ? assignees : picsFor(r.department, users), title: "Request dibatalkan", body: `${r.title} dibatalkan oleh ${firstName(actor.name)}.`, url, tag });
        break;
    }
  }
  return finish(msgs, actor.id, users);
}

/** A comment goes to everyone working on the request; a PJ's comment with no one assigned yet goes to the PIC. */
export function commentMessages(r: RequestItem, actor: User, message: string, users: User[]): PushMessage[] {
  const assignees = [r.picId, r.designerId, r.socialId].filter(Boolean);
  const ids = [r.requesterId, ...(assignees.length ? assignees : picsFor(r.department, users))];
  return finish([{ userIds: ids, title: `${firstName(actor.name)} berkomentar`, body: `${r.title}: "${clip(message.trim(), 160)}"`, url: requestUrl(r, "riwayat"), tag: `comment-${r.id}` }], actor.id, users);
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
