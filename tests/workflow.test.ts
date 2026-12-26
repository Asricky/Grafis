import { describe, expect, it } from "vitest";
import type { Status } from "../shared/constants";
import { availableActions, can, canEdit, designersOf, isDesignerOf, nextStatus, trackFor, trackPosition, withDesigners } from "../shared/workflow";

const owner = { id: "u-owner", role: "requester" as const };
const other = { id: "u-other", role: "requester" as const };
const admin = { id: "u-admin", role: "admin" as const };
const req = (status: Status, extra: Partial<{ service: "design" | "upload_only"; kind: "content" | "non_content" }> = {}) => ({
  status,
  requesterId: owner.id,
  service: extra.service ?? ("design" as const),
  kind: extra.kind ?? ("content" as const),
  designerId: "",
  resultUrl: "",
});

describe("who can do what", () => {
  it("lets only admins check a new brief", () => {
    expect(availableActions(req("submitted"), admin)).toEqual(["accept", "return_brief", "reject", "cancel"]);
    expect(availableActions(req("submitted"), owner)).toEqual(["cancel"]);
    expect(availableActions(req("submitted"), other)).toEqual([]);
  });

  it("lets owners cancel only before design starts", () => {
    expect(can("cancel", req("needs_brief"), owner)).toBe(true);
    expect(can("cancel", req("in_progress"), owner)).toBe(false);
    expect(can("cancel", req("in_progress"), admin)).toBe(true);
  });

  it("lets the owner, not other requesters, review the design", () => {
    expect(availableActions(req("in_review"), owner)).toEqual(["approve", "request_revision"]);
    expect(availableActions(req("in_review"), other)).toEqual([]);
  });

  it("publishes content only", () => {
    expect(can("publish", req("ready"), admin)).toBe(true);
    expect(can("publish", req("ready", { kind: "non_content" }), admin)).toBe(false);
    expect(can("publish", req("ready"), owner)).toBe(false);
  });

  it("reopens closed requests for admins only", () => {
    expect(can("reopen", req("done"), admin)).toBe(true);
    expect(can("reopen", req("done"), owner)).toBe(false);
  });
});

describe("status transitions", () => {
  it("follows the production track", () => {
    expect(nextStatus("accept", req("submitted"))).toBe("in_progress");
    expect(nextStatus("deliver", req("in_progress"))).toBe("in_review");
    expect(nextStatus("request_revision", req("in_review"))).toBe("in_progress");
    expect(nextStatus("approve", req("in_review"))).toBe("ready");
    expect(nextStatus("publish", req("ready"))).toBe("done");
  });

  it("sends upload-only requests straight to upload, and finishes non-content at approval", () => {
    expect(nextStatus("accept", req("submitted", { service: "upload_only" }))).toBe("ready");
    expect(nextStatus("approve", req("in_review", { kind: "non_content" }))).toBe("done");
  });

  it("reopens to the right step", () => {
    expect(nextStatus("reopen", req("cancelled"))).toBe("submitted");
    expect(nextStatus("reopen", req("done"))).toBe("in_progress");
  });
});

describe("editing and the track", () => {
  it("freezes the brief for requesters once work starts", () => {
    expect(canEdit(req("submitted"), owner)).toBe(true);
    expect(canEdit(req("in_progress"), owner)).toBe(false);
    expect(canEdit(req("in_progress"), admin)).toBe(true);
    expect(canEdit(req("submitted"), other)).toBe(false);
  });

  it("places each status on the track", () => {
    expect(trackFor(req("submitted")).map((s) => s.label)).toEqual(["Brief", "Desain", "Review", "Tayang"]);
    expect(trackFor(req("submitted", { kind: "non_content" })).at(-1)!.label).toBe("Serah terima");
    expect(trackPosition(req("in_review"))).toBe(2);
    expect(trackPosition(req("done"))).toBe(4);
    expect(trackPosition(req("rejected"))).toBe(-1);
    expect(trackPosition(req("ready", { service: "upload_only" }))).toBe(2);
  });
});

describe("designers", () => {
  const a = { id: "u-a", name: "Desainer A" };
  const b = { id: "u-b", name: "Desainer B" };

  it("reads a request saved before the list existed", () => {
    expect(designersOf({ designerId: "u-a", designerName: "Desainer A" })).toEqual([a]);
    expect(designersOf({ designerId: "", designerName: "" })).toEqual([]);
  });

  it("keeps the first designer in designerId and drops repeats", () => {
    const r = withDesigners({ designerId: "", designerName: "", designers: [] }, [b, a, { ...b }]);
    expect(r).toMatchObject({ designerId: "u-b", designerName: "Desainer B", designers: [b, a] });
    expect(designersOf(r)).toEqual([b, a]);
    expect(isDesignerOf(r, "u-a")).toBe(true);
    expect(isDesignerOf(r, "u-c")).toBe(false);
    expect(withDesigners(r, [])).toMatchObject({ designerId: "", designerName: "", designers: [] });
  });

  it("puts a lead set on its own (an older client) first", () => {
    expect(designersOf({ designerId: "u-a", designerName: "Desainer A", designers: [b, a] })).toEqual([a, b]);
  });
});
