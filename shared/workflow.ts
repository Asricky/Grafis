// The request lifecycle, following the "Flow Request Content" table of the Content Matrix:
// 1-2 requester submits, 3 PIC checks the brief, 4 design team works, 5 review,
// 6 revision loops back to design, 7 upload.

import type { Role, Status } from "./constants";
import type { Assignee, RequestItem } from "./types";

// ---------------------------------------------------------------------------
// Designers. A request can have any number; designerId/designerName hold the first.

type DesignerFields = Pick<RequestItem, "designerId" | "designerName" | "designers">;

/**
 * Every designer on a request, the first one first. A row saved before multiple designers has only
 * designerId/designerName. If something set those alone since (an older client, the matrix's
 * "PJ Desain" column), that person leads and the rest of the list stays behind them.
 */
export function designersOf(r: DesignerFields): Assignee[] {
  const lead: Assignee | null = r.designerId || r.designerName ? { id: r.designerId, name: r.designerName } : null;
  // The column is JSON in a sheet people can open: skip anything that isn't a designer.
  const list = (Array.isArray(r.designers) ? r.designers : []).filter((d) => d && typeof d.id === "string" && typeof d.name === "string" && (d.id || d.name));
  if (!lead) return [];
  const same = (d: Assignee) => (lead.id ? d.id === lead.id : !d.id && d.name === lead.name);
  return [lead, ...list.filter((d) => !same(d))];
}

/** The ids of a request's designers who have an account. */
export function designerIdsOf(r: DesignerFields): string[] {
  return designersOf(r)
    .map((d) => d.id)
    .filter(Boolean);
}

/** Sets the whole designer list, keeping designerId/designerName on the first. Drops repeats. */
export function withDesigners<T extends DesignerFields>(r: T, list: Assignee[]): T {
  const seen = new Set<string>();
  const clean = list.filter((d) => {
    const key = d.id || `name:${d.name.trim().toLowerCase()}`;
    if (!d.id && !d.name.trim()) return false;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...r, designers: clean, designerId: clean[0]?.id ?? "", designerName: clean[0]?.name ?? "" };
}

export function isDesignerOf(r: DesignerFields, userId: string): boolean {
  return !!userId && designerIdsOf(r).includes(userId);
}

export const ACTIONS = [
  "accept",
  "return_brief",
  "reject",
  "deliver",
  "approve",
  "request_revision",
  "publish",
  "resubmit",
  "cancel",
  "reopen",
] as const;
export type Action = (typeof ACTIONS)[number];

export type Field = "note" | "resultUrl" | "postUrl" | "revisionKind";

export interface ActionSpec {
  label: string;
  /** Text for the activity feed, past tense. */
  done: string;
  from: Status[];
  who: Array<"owner" | "admin">;
  needs: Field[];
  tone: "primary" | "secondary" | "danger";
}

export const ACTION_SPEC: Record<Action, ActionSpec> = {
  accept: {
    label: "Terima brief",
    done: "menerima brief",
    from: ["submitted", "needs_brief"],
    who: ["admin"],
    needs: [],
    tone: "primary",
  },
  return_brief: {
    label: "Kembalikan brief",
    done: "mengembalikan brief",
    from: ["submitted", "in_progress"],
    who: ["admin"],
    needs: ["note"],
    tone: "secondary",
  },
  reject: {
    label: "Tolak request",
    done: "menolak request",
    from: ["submitted", "needs_brief"],
    who: ["admin"],
    needs: ["note"],
    tone: "danger",
  },
  deliver: {
    label: "Kirim hasil desain",
    done: "mengirim hasil desain",
    from: ["in_progress"],
    who: ["admin"],
    needs: ["resultUrl"],
    tone: "primary",
  },
  approve: {
    label: "Setujui desain",
    done: "menyetujui desain",
    from: ["in_review"],
    who: ["owner", "admin"],
    needs: [],
    tone: "primary",
  },
  request_revision: {
    label: "Minta revisi",
    done: "meminta revisi",
    from: ["in_review"],
    who: ["owner", "admin"],
    needs: ["revisionKind", "note"],
    tone: "secondary",
  },
  publish: {
    label: "Tandai sudah tayang",
    done: "menandai konten sudah tayang",
    from: ["ready"],
    who: ["admin"],
    needs: ["postUrl"],
    tone: "primary",
  },
  resubmit: {
    label: "Kirim ulang brief",
    done: "mengirim ulang brief",
    from: ["needs_brief"],
    who: ["owner", "admin"],
    needs: [],
    tone: "primary",
  },
  cancel: {
    label: "Batalkan request",
    done: "membatalkan request",
    from: ["submitted", "needs_brief", "in_progress", "in_review", "ready"],
    who: ["owner", "admin"],
    needs: [],
    tone: "danger",
  },
  reopen: {
    label: "Buka lagi",
    done: "membuka lagi request",
    from: ["done", "rejected", "cancelled"],
    who: ["admin"],
    needs: [],
    tone: "secondary",
  },
};

/** Owners may cancel only before the design work starts. */
const OWNER_CANCEL_FROM: Status[] = ["submitted", "needs_brief"];

export interface Viewer {
  id: string;
  role: Role;
}

/**
 * A PJ who signed up and is still waiting for an admin. They get a waiting screen instead of the
 * app, and the API refuses them the request, calendar and activity routes until they are approved.
 */
export function awaitingApproval(user: { role: Role; status: "active" | "pending" | "blocked" }): boolean {
  return user.role !== "admin" && user.status === "pending";
}

export function isOwner(req: Pick<RequestItem, "requesterId">, viewer: Viewer): boolean {
  return !!req.requesterId && req.requesterId === viewer.id;
}

export function can(action: Action, req: Pick<RequestItem, "status" | "requesterId" | "service" | "kind">, viewer: Viewer): boolean {
  const spec = ACTION_SPEC[action];
  if (!spec.from.includes(req.status)) return false;
  if (action === "publish" && req.kind !== "content" && req.service !== "upload_only") return false;
  if (viewer.role === "admin" && spec.who.includes("admin")) return true;
  if (spec.who.includes("owner") && isOwner(req, viewer)) {
    if (action === "cancel") return OWNER_CANCEL_FROM.includes(req.status);
    return true;
  }
  return false;
}

export function availableActions(req: Pick<RequestItem, "status" | "requesterId" | "service" | "kind">, viewer: Viewer): Action[] {
  return ACTIONS.filter((a) => can(a, req, viewer));
}

export function nextStatus(action: Action, req: Pick<RequestItem, "status" | "service" | "kind" | "designerId" | "resultUrl">): Status {
  switch (action) {
    case "accept":
      return req.service === "upload_only" ? "ready" : "in_progress";
    case "return_brief":
      return "needs_brief";
    case "reject":
      return "rejected";
    case "deliver":
      return "in_review";
    case "approve":
      return req.kind === "content" ? "ready" : "done";
    case "request_revision":
      return "in_progress";
    case "publish":
      return "done";
    case "resubmit":
      return "submitted";
    case "cancel":
      return "cancelled";
    case "reopen":
      return req.status === "done" || req.designerId || req.resultUrl ? "in_progress" : "submitted";
  }
}

/** Requesters edit their brief only while DCM has not started on it. */
export function canEdit(req: Pick<RequestItem, "status" | "requesterId">, viewer: Viewer): boolean {
  if (viewer.role === "admin") return true;
  return isOwner(req, viewer) && (req.status === "submitted" || req.status === "needs_brief");
}

/** The four-stop production track shown on cards and the detail page. */
export interface TrackStop {
  key: "brief" | "design" | "review" | "live";
  label: string;
}

export function trackFor(req: Pick<RequestItem, "kind" | "service">): TrackStop[] {
  if (req.service === "upload_only") {
    return [
      { key: "brief", label: "Brief" },
      { key: "review", label: "Cek materi" },
      { key: "live", label: "Tayang" },
    ];
  }
  return [
    { key: "brief", label: "Brief" },
    { key: "design", label: "Desain" },
    { key: "review", label: "Review" },
    { key: "live", label: req.kind === "content" ? "Tayang" : "Serah terima" },
  ];
}

/** Index of the current stop; length of the track when everything is done. -1 when stopped. */
export function trackPosition(req: Pick<RequestItem, "status" | "kind" | "service">): number {
  const stops = trackFor(req);
  const at = (key: TrackStop["key"]) => stops.findIndex((s) => s.key === key);
  switch (req.status) {
    case "submitted":
    case "needs_brief":
      return 0;
    case "in_progress":
      return at("design");
    case "in_review":
      return at("review");
    case "ready":
      return at("live");
    case "done":
      return stops.length;
    default:
      return -1;
  }
}
