// Test data for the local sign-in's "PJ contoh" button. Only `/auth/dev` calls this, and that route
// answers on localhost with DEV_LOGIN=1 only, so none of it can reach the production sheet.
// Every name, title and link here is made up.

import { addDays, todayWIB } from "../shared/dates";
import type { Status } from "../shared/constants";
import type { Activity, RequestItem, User } from "../shared/types";
import { hashPassword, temporaryPassword } from "./password";
import type { Snapshot, Store } from "./store/store";
import { newId } from "./util";

export const DEMO_PJ = { email: "pj.contoh@dcm.test", name: "PJ Contoh" } as const;

/** Who the made-up DCM steps come from, so they show in the PJ's notifications. */
const DCM_TEAM = { id: "demo-dcm", name: "Tim DCM" };

interface Sample {
  title: string;
  format: string;
  slides?: number;
  /** Days from today. */
  publish: number;
  /** Days before today the brief went in. */
  sent: number;
  status: Status;
  brief: string;
  /** What the DCM team did last, newest notification first. */
  step?: { type: Activity["type"]; message: string; minutesAgo: number };
}

const SAMPLES: Sample[] = [
  {
    title: "Poster Webinar Literasi Keuangan",
    format: "ig_single",
    publish: 6,
    sent: 9,
    status: "in_review",
    brief: "Poster untuk webinar literasi keuangan. Cantumkan tanggal, jam, dan link pendaftaran.",
    step: { type: "delivered", message: "Desain pertama sudah siap. Cek lalu setujui atau minta revisi.", minutesAgo: 25 },
  },
  {
    title: "Story Pengumuman Lomba Esai",
    format: "ig_story",
    publish: 10,
    sent: 3,
    status: "needs_brief",
    brief: "Story pengumuman lomba esai untuk mahasiswa.",
    step: { type: "status", message: "Tambahkan tanggal penutupan pendaftaran dan hadiahnya di brief.", minutesAgo: 90 },
  },
  {
    title: "Carousel Tips Menabung untuk Mahasiswa",
    format: "ig_feed",
    slides: 5,
    publish: 13,
    sent: 6,
    status: "in_progress",
    brief: "Lima slide tips menabung. Gaya santai, banyak ilustrasi.",
    step: { type: "status", message: "Brief diterima dan mulai didesain.", minutesAgo: 60 * 26 },
  },
  {
    title: "Feed Rekrutmen Volunteer",
    format: "ig_feed",
    slides: 3,
    publish: 3,
    sent: 14,
    status: "ready",
    brief: "Ajakan jadi volunteer acara tahunan. Sertakan syarat dan link formulir.",
    step: { type: "status", message: "Desain disetujui. Siap tayang sesuai jadwal.", minutesAgo: 60 * 30 },
  },
  {
    title: "Reels Kilas Balik Rapat Kerja",
    format: "ig_reels",
    publish: 18,
    sent: 1,
    status: "submitted",
    brief: "Reels 30 detik dari foto dan video rapat kerja.",
  },
  {
    title: "Feed Selamat Hari Guru",
    format: "ig_single",
    publish: -15,
    sent: 25,
    status: "done",
    brief: "Ucapan Hari Guru Nasional.",
  },
];

function pickDepartment(snap: Snapshot): string {
  const active = snap.departments.filter((d) => d.active);
  return (active.find((d) => d.name === "Risdik") ?? active[0])?.name ?? "Risdik";
}

/**
 * The PJ behind the "PJ contoh" button: approved, with a division and a password (a random one
 * nobody needs, since the button signs in without it, but without one the app holds every account
 * on Onboarding). On first use it also gets six requests, one per stage of the flow, so Home,
 * the list, the calendar and the bell all have something to show.
 */
export async function ensureDemoPj(store: Store): Promise<User> {
  const snap = await store.snapshot("recent");
  const department = pickDepartment(snap);
  let user = await store.findOrCreateUser(DEMO_PJ.email, () => ({
    email: DEMO_PJ.email,
    name: DEMO_PJ.name,
    role: "requester",
    status: "active",
    sessionEpoch: 0,
    department,
    phone: "",
    avatarUrl: "",
    teamRoles: [],
    picDepartments: [],
    lastLoginAt: new Date().toISOString(),
  }));
  if (user.role !== "requester" || user.status !== "active" || !user.department || !user.name) {
    user = await store.updateUser(user.id, null, (cur) => ({
      next: { ...cur, role: "requester", status: "active", department: cur.department || department, name: cur.name || DEMO_PJ.name },
    }));
  }
  if (!snap.credentials.some((c) => c.item.id === user.id)) await store.setPassword(user.id, await hashPassword(temporaryPassword(24)));
  if (!snap.requests.some((r) => r.item.requesterId === user.id)) await seedRequests(store, user);
  return user;
}

async function seedRequests(store: Store, pj: User): Promise<void> {
  const today = todayWIB();
  const now = Date.now();
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
  await store.createRequests((codeFor) => {
    const items: RequestItem[] = [];
    const activity: Activity[] = [];
    for (const s of SAMPLES) {
      const sentDate = addDays(today, -s.sent);
      const sentAt = `${sentDate}T03:00:00.000Z`;
      const publishDate = addDays(today, s.publish);
      const item: RequestItem = {
        id: newId(),
        code: codeFor(sentDate),
        title: s.title,
        program: "",
        department: pj.department,
        kind: "content",
        service: "design",
        format: s.format,
        slidesCount: s.slides ?? null,
        publishDate,
        publishEnd: "",
        publishTime: "",
        scheduleNote: "",
        briefUrl: "",
        briefText: s.brief,
        slides: [],
        caption: "",
        assetsUrl: "",
        references: [],
        notes: "",
        status: s.status,
        statusAt: s.step ? iso(s.step.minutesAgo * 60_000) : sentAt,
        requesterId: pj.id,
        requesterName: pj.name,
        requesterEmail: pj.email,
        picId: "",
        picName: s.status === "submitted" ? "" : DCM_TEAM.name,
        designerId: "",
        designerName: ["in_progress", "in_review", "ready", "done"].includes(s.status) ? "Desainer DCM" : "",
        socialId: "",
        socialName: "",
        resultUrl: ["in_review", "ready", "done"].includes(s.status) ? "https://example.com/desain-contoh" : "",
        resultNote: "",
        postUrl: s.status === "done" ? "https://example.com/postingan-contoh" : "",
        publishedAt: s.status === "done" ? publishDate : "",
        designRevisions: 0,
        copyRevisions: 0,
        policyFlags: [],
        submittedAt: sentAt,
        createdAt: sentAt,
        updatedAt: sentAt,
        version: 1,
        source: "app",
        matrix: null,
        sourceRef: "",
      };
      items.push(item);
      const base = { requestId: item.id, meta: {} as Record<string, string> };
      activity.push({ ...base, id: newId(), at: sentAt, actorId: pj.id, actorName: pj.name, type: "created", fromStatus: "", toStatus: "submitted", message: "" });
      if (s.step) {
        activity.push({
          ...base,
          id: newId(),
          at: iso(s.step.minutesAgo * 60_000),
          actorId: DCM_TEAM.id,
          actorName: DCM_TEAM.name,
          type: s.step.type,
          fromStatus: "",
          toStatus: s.status,
          message: s.step.message,
        });
      }
    }
    return { items, activity };
  });
}
