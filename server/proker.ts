// Tracker Proker API: DCM admins' own task list, plus the queue's requests shown as tasks
// (`requestTasks`, read-only and never stored).
// app.ts mounts every route here behind auth, approved and `dcmAdmin`, for reads as much as for
// writes. Responses carry tracker rows and admins' names only: no e-mail, no phone, no snapshot.

import type { Context, Hono } from "hono";
import type { z } from "zod";
import { todayWIB } from "../shared/dates";
import {
  applyCompletion,
  DCM_DIVISION_LABEL,
  PROKER_STATUS_INFO,
  picIds,
  prokerCategoryListSchema,
  prokerDriveListSchema,
  prokerImportSchema,
  prokerMemberSchema,
  prokerTaskErrors,
  prokerTaskInputSchema,
  prokerTaskPatchSchema,
  prokerVersionSchema,
  requestTasks,
  summarize,
  type DcmDivision,
  type ProkerCategory,
  type ProkerDriveEntry,
  type ProkerHistory,
  type ProkerHistoryType,
  type ProkerPerson,
  type ProkerTask,
} from "../shared/proker";
import type { User } from "../shared/types";
import { adminEmails, type Env } from "./env";
import type { Snapshot, Store, TrackerSnapshot } from "./store/store";
import { HttpError, newId, nowIso } from "./util";

type AppEnv = { Bindings: Env; Variables: { me: User; store: Store } };
type C = Context<AppEnv>;
type BodyReader = <S extends z.ZodType>(c: C, schema: S) => Promise<z.infer<S>>;

export const PROKER_BASE = "/proker-tracker";

/**
 * The tracker is for active DCM admins. `approved` has already refused pending accounts and the
 * session check blocked ones; this also refuses an admin row that is not active, whatever its role.
 */
export const dcmAdmin = async (c: C, next: () => Promise<void>) => {
  const me = c.get("me");
  if (me.role !== "admin" || me.status !== "active") throw new HttpError(403, "Khusus admin DCM.", { code: "admin_only" });
  await next();
};

function isAdmin(u: User, env: Env): boolean {
  return u.role === "admin" || adminEmails(env).includes(u.email);
}

/** Active admins can be PIC. Anyone an older task still names shows too, as not assignable. */
export function peopleOf(snap: Snapshot, tracker: TrackerSnapshot, env: Env): ProkerPerson[] {
  const division = new Map<string, DcmDivision>(tracker.members.map((m) => [m.item.id, m.item.division]));
  const named = new Set(tracker.tasks.flatMap((t) => picIds(t.item)));
  return snap.users
    .map((u) => u.item)
    .filter((u) => (isAdmin(u, env) && u.status === "active") || named.has(u.id))
    .map((u): ProkerPerson => ({ id: u.id, name: u.name || "Tanpa nama", division: division.get(u.id) ?? "", assignable: isAdmin(u, env) && u.status === "active" }))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
}

const FIELD_LABEL: Record<string, string> = {
  title: "nama task",
  categoryId: "proker",
  pic1Id: "PIC 1",
  pic2Id: "PIC 2",
  pic3Id: "PIC 3",
  startDate: "tanggal mulai",
  deadline: "deadline",
  completedDate: "tanggal selesai",
  status: "status",
  evidenceUrl: "link bukti",
  notes: "keterangan",
};
const TRACKED = Object.keys(FIELD_LABEL) as Array<keyof ProkerTask>;

function history(task: ProkerTask, me: User, type: ProkerHistoryType, message: string, changes: ProkerHistory["changes"] = {}): ProkerHistory {
  return { id: newId(), taskId: task.id, at: nowIso(), actorId: me.id, actorName: me.name || me.email, type, message, changes };
}

/** Field name to [before, after] for every field an edit changed. */
function diff(before: ProkerTask, after: ProkerTask): ProkerHistory["changes"] {
  const out: ProkerHistory["changes"] = {};
  for (const k of TRACKED) if (String(before[k] ?? "") !== String(after[k] ?? "")) out[k] = [String(before[k] ?? ""), String(after[k] ?? "")];
  return out;
}

function fieldError(field: string, message: string): never {
  throw new HttpError(400, message, { fields: { [field]: message } });
}

/** A completion date the admin types can't lie ahead of today (WIB). */
function checkCompleted(task: ProkerTask, today: string, before?: ProkerTask) {
  if (task.completedDate > today && task.completedDate !== before?.completedDate) fieldError("completedDate", "Tanggal selesai tidak boleh setelah hari ini.");
}

/** Keeps an id the list already has, once; new rows and repeats get their own. */
function idKeeper(known: Set<string>): (id: string) => string {
  return (id) => (id && known.delete(id) ? id : newId());
}

function checkMerged(task: ProkerTask) {
  const errors = prokerTaskErrors(task);
  const first = Object.entries(errors)[0];
  if (first) throw new HttpError(400, first[1], { fields: errors });
}

/** Each named PIC must be an active DCM admin, unless the edit leaves that slot as it was. */
function checkPics(task: ProkerTask, people: ProkerPerson[], before?: ProkerTask) {
  const assignable = new Set(people.filter((p) => p.assignable).map((p) => p.id));
  (["pic1Id", "pic2Id", "pic3Id"] as const).forEach((k) => {
    const id = task[k];
    if (!id || (before && before[k] === id)) return;
    if (!assignable.has(id)) fieldError(k, "Pilih admin DCM yang aktif.");
  });
}

function checkCategory(task: ProkerTask, categories: ProkerCategory[], before?: ProkerTask) {
  if (before && before.categoryId === task.categoryId) return;
  if (!categories.some((c) => c.id === task.categoryId && c.active)) fieldError("categoryId", "Pilih proker yang ada di daftar.");
}

/** The queue as tracker tasks, worked out from the snapshot the route already read. */
function queueTasks(snap: Snapshot, tracker: TrackerSnapshot): ProkerTask[] {
  return requestTasks(
    snap.requests.map((r) => r.item),
    tracker.categories,
    snap.departments,
  );
}

export function registerProkerRoutes(app: Hono<AppEnv>, body: BodyReader) {
  const base = PROKER_BASE;

  const both = async (c: C, fresh: "recent" | false = false) => {
    const store = c.get("store");
    const [snap, tracker] = await Promise.all([store.snapshot(), store.tracker(fresh)]);
    return { store, snap, tracker };
  };

  app.get(`${base}/catalog`, async (c) => {
    const { snap, tracker } = await both(c);
    return c.json({ categories: tracker.categories, people: peopleOf(snap, tracker, c.env) });
  });

  app.get(`${base}/tasks`, async (c) => {
    const { snap, tracker } = await both(c);
    const archived = c.req.query("archived") === "1";
    const items = tracker.tasks.map((t) => t.item).filter((t) => (archived ? !!t.archivedAt : !t.archivedAt));
    // Requests never sit in the archive: they leave the tracker when they are cancelled or rejected.
    return c.json({ items: archived ? items : [...items, ...queueTasks(snap, tracker)], today: todayWIB() });
  });

  app.get(`${base}/summary`, async (c) => {
    const { snap, tracker } = await both(c);
    const division = new Map(tracker.members.map((m) => [m.item.id, m.item.division]));
    return c.json(
      summarize(
        [...tracker.tasks.map((t) => t.item), ...queueTasks(snap, tracker)],
        tracker.categories,
        (id) => division.get(id) ?? "",
        todayWIB(),
      ),
    );
  });

  app.post(`${base}/tasks`, async (c) => {
    const me = c.get("me");
    const input = await body(c, prokerTaskInputSchema);
    const store = c.get("store");
    const snap = await store.snapshot();
    const today = todayWIB();
    const [task] = await store.createProkerTasks((tracker) => {
      const now = nowIso();
      const t: ProkerTask = {
        id: newId(),
        ...input,
        completedDate: applyCompletion(input.status, input.completedDate, today),
        importKey: "",
        createdAt: now,
        createdBy: me.id,
        updatedAt: now,
        updatedBy: me.id,
        archivedAt: "",
        version: 1,
      };
      checkCategory(t, tracker.categories);
      checkPics(t, peopleOf(snap, tracker, c.env));
      checkCompleted(t, today);
      checkMerged(t);
      return { tasks: [t], history: [history(t, me, "created", "membuat task")] };
    });
    return c.json({ item: task }, 201);
  });

  app.patch(`${base}/tasks/:id`, async (c) => {
    const me = c.get("me");
    const { version, ...patch } = await body(c, prokerTaskPatchSchema);
    const store = c.get("store");
    const snap = await store.snapshot();
    const today = todayWIB();
    const saved = await store.updateProkerTask(c.req.param("id"), version, (cur, tracker) => {
      if (cur.archivedAt) throw new HttpError(409, "Task ini sudah diarsipkan. Pulihkan dulu untuk mengubahnya.", { code: "archived" });
      const merged: ProkerTask = { ...cur, ...patch };
      const reopened = cur.status === "done" && merged.status !== "done";
      merged.completedDate = applyCompletion(merged.status, reopened ? "" : merged.completedDate, today);
      checkCategory(merged, tracker.categories, cur);
      checkPics(merged, peopleOf(snap, tracker, c.env), cur);
      checkCompleted(merged, today, cur);
      checkMerged(merged);
      merged.updatedBy = me.id;
      const changes = diff(cur, merged);
      if (!Object.keys(changes).length) return { next: cur };
      const statusChanged = cur.status !== merged.status;
      const label = (s: string) => PROKER_STATUS_INFO[s as ProkerTask["status"]]?.label ?? s;
      const message = statusChanged
        ? `mengubah status dari ${label(cur.status)} ke ${label(merged.status)}`
        : `mengubah ${Object.keys(changes)
            .map((k) => FIELD_LABEL[k])
            .join(", ")}`;
      return { next: merged, history: [history(merged, me, statusChanged ? "status" : "edited", message, changes)] };
    });
    return c.json({ item: saved });
  });

  for (const action of ["archive", "restore"] as const) {
    app.post(`${base}/tasks/:id/${action}`, async (c) => {
      const me = c.get("me");
      const { version } = await body(c, prokerVersionSchema);
      const saved = await c.get("store").updateProkerTask(c.req.param("id"), version, (cur) => {
        if (action === "archive" && cur.archivedAt) throw new HttpError(409, "Task ini sudah diarsipkan.");
        if (action === "restore" && !cur.archivedAt) throw new HttpError(409, "Task ini tidak sedang diarsipkan.");
        const next = { ...cur, archivedAt: action === "archive" ? nowIso() : "", updatedBy: me.id };
        return {
          next,
          history: [history(next, me, action === "archive" ? "archived" : "restored", action === "archive" ? "mengarsipkan task" : "memulihkan task")],
        };
      });
      return c.json({ item: saved });
    });
  }

  app.get(`${base}/tasks/:id/history`, async (c) => {
    const { tracker } = await both(c, "recent");
    const id = c.req.param("id");
    if (!tracker.tasks.some((t) => t.item.id === id)) throw new HttpError(404, "Task ini tidak ditemukan.");
    const items = tracker.history.filter((h) => h.taskId === id).sort((a, b) => b.at.localeCompare(a.at));
    return c.json({ items });
  });

  app.put(`${base}/categories`, async (c) => {
    const input = await body(c, prokerCategoryListSchema);
    const items = await c.get("store").replaceProkerCategories((tracker) => {
      const keep = idKeeper(new Set(tracker.categories.map((k) => k.id)));
      const next: ProkerCategory[] = input.map((k, i) => ({ id: keep(k.id), label: k.label, active: k.active, sort: i + 1 }));
      const kept = new Set(next.map((k) => k.id));
      for (const gone of tracker.categories.filter((k) => !kept.has(k.id))) {
        const used = tracker.tasks.filter((t) => t.item.categoryId === gone.id).length;
        if (used) throw new HttpError(409, `Proker "${gone.label}" masih dipakai ${used} task. Matikan saja supaya tidak muncul di pilihan.`);
      }
      return next;
    });
    return c.json({ items });
  });

  app.put(`${base}/members/:userId`, async (c) => {
    const me = c.get("me");
    const { division } = await body(c, prokerMemberSchema);
    const store = c.get("store");
    const userId = c.req.param("userId");
    const snap = await store.snapshot();
    const user = snap.users.find((u) => u.item.id === userId)?.item;
    if (!user || !isAdmin(user, c.env)) throw new HttpError(404, "Admin DCM ini tidak ditemukan.");
    await store.setProkerMember(userId, division as DcmDivision | "", me.id);
    return c.json({ ok: true, division, label: division ? DCM_DIVISION_LABEL[division as DcmDivision] : "" });
  });

  app.get(`${base}/drive`, async (c) => {
    const { tracker } = await both(c);
    return c.json({ items: tracker.drive });
  });

  app.put(`${base}/drive`, async (c) => {
    const input = await body(c, prokerDriveListSchema);
    const items = await c.get("store").replaceProkerDrive((tracker) => {
      const keep = idKeeper(new Set(tracker.drive.map((d) => d.id)));
      return input.map((d, i): ProkerDriveEntry => ({ ...d, id: keep(d.id), sort: i + 1 }));
    });
    return c.json({ items });
  });

  /**
   * The workbook import, after the admin's dry run in the browser. Rows are checked again here.
   * A row whose import key is already in the tracker is skipped, so running it twice adds nothing.
   */
  app.post(`${base}/import`, async (c) => {
    const me = c.get("me");
    const input = await body(c, prokerImportSchema);
    const store = c.get("store");
    const snap = await store.snapshot();
    const today = todayWIB();
    let skipped = 0;
    let driveAdded = 0;
    const created = await store.createProkerTasks((tracker) => {
      const people = peopleOf(snap, tracker, c.env);
      const keys = new Set(tracker.tasks.map((t) => t.item.importKey).filter(Boolean));
      const byLabel = new Map(tracker.categories.filter((k) => k.active).map((k) => [k.label.toLowerCase(), k.id]));
      const now = nowIso();
      const tasks: ProkerTask[] = [];
      const hist: ProkerHistory[] = [];
      for (const row of input.tasks) {
        const categoryId = byLabel.get(row.categoryLabel.toLowerCase());
        if (keys.has(row.importKey) || !categoryId) {
          skipped++;
          continue;
        }
        const { categoryLabel: _label, ...rest } = row;
        const t: ProkerTask = {
          id: newId(),
          ...rest,
          categoryId,
          completedDate: applyCompletion(row.status, row.completedDate, today),
          createdAt: now,
          createdBy: me.id,
          updatedAt: now,
          updatedBy: me.id,
          archivedAt: "",
          version: 1,
        };
        try {
          checkPics(t, people);
          checkMerged(t);
        } catch {
          skipped++;
          continue;
        }
        keys.add(row.importKey);
        tasks.push(t);
        hist.push(history(t, me, "imported", "mengimpor task dari workbook tracker"));
      }
      const seen = new Set(tracker.drive.map((d) => `${d.group}|${d.label.toLowerCase()}`));
      let sort = tracker.drive.reduce((m, d) => Math.max(m, d.sort), 0);
      const drive: ProkerDriveEntry[] = [];
      for (const d of input.drive) {
        const key = `${d.group}|${d.label.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        drive.push({ ...d, id: newId(), sort: ++sort });
      }
      driveAdded = drive.length;
      return { tasks, history: hist, drive };
    });
    return c.json({ created: created.length, skipped, drive: driveAdded });
  });
}
