import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { STATUSES, STATUS_INFO, type Status, type TeamRole } from "../../shared/constants";
import { todayWIB } from "../../shared/dates";
import { blocking, checkRevision } from "../../shared/policy";
import type { PublicUser, RequestItem } from "../../shared/types";
import { ACTION_SPEC, nextStatus, type Action } from "../../shared/workflow";
import { useSession } from "../app/session";
import { ApiError } from "../lib/api";
import { usePatchRequest, useRunAction } from "../lib/hooks";
import { useConfirm, type ConfirmOptions } from "./Confirm";
import { PolicyIssues } from "./RequestForm";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { Button, Checkbox, Notice, Segmented, SelectField, TextAreaField, TextField } from "./ui";

const DONE_TOAST: Record<Action, string> = {
  accept: "Brief diterima",
  return_brief: "Brief dikembalikan ke PJ",
  reject: "Request ditolak",
  deliver: "Hasil desain terkirim",
  approve: "Desain disetujui",
  request_revision: "Permintaan revisi terkirim",
  publish: "Ditandai sudah tayang",
  resubmit: "Brief terkirim ulang",
  cancel: "Request dibatalkan",
  reopen: "Request dibuka lagi",
};

const INTRO: Partial<Record<Action, string>> = {
  accept: "Atur siapa yang mengerjakan. PIC otomatis kamu kalau dikosongkan.",
  return_brief: "PJ bisa mengubah brief lalu mengirim ulang.",
  reject: "Request ditutup. PJ bisa mengajukan request baru.",
  deliver: "PJ mendapat link ini untuk direview.",
  approve: "Setelah disetujui, tim sosmed DCM menyiapkan unggahan.",
  request_revision: "Desainer menerima catatan ini dan mengerjakan revisi.",
  publish: "Request selesai setelah link postingan disimpan.",
  resubmit: "PIC konten mengecek ulang brief kamu.",
  cancel: "Request berhenti diproses. Kamu bisa membuat request baru kapan saja.",
  reopen: "Request kembali ke antrean aktif.",
};

const NOTE_LABEL: Partial<Record<Action, string>> = {
  return_brief: "Apa yang perlu dilengkapi?",
  reject: "Alasan penolakan",
  request_revision: "Bagian yang perlu direvisi",
  deliver: "Catatan untuk PJ",
  cancel: "Alasan pembatalan",
};

/** The second step before each action, so a stray tap never changes a request's status. */
function confirmFor(action: Action, req: RequestItem, ctx: { toLabel: string; revisionKind: "design" | "copy"; used: number; cap: number }): ConfirmOptions {
  const name = <span className="font-semibold text-ink">{req.title}</span>;
  switch (action) {
    case "accept":
      return { title: "Terima brief ini?", body: <>{name} masuk antrean desain dan statusnya jadi {ctx.toLabel}.</>, confirmLabel: "Ya, terima brief" };
    case "return_brief":
      return { title: "Kembalikan brief?", body: <>PJ perlu melengkapi brief {name} lalu mengirimnya lagi.</>, confirmLabel: "Ya, kembalikan brief", tone: "danger" };
    case "reject":
      return { title: "Tolak request ini?", body: <>{name} ditutup. PJ harus membuat request baru kalau masih butuh.</>, confirmLabel: "Ya, tolak request", tone: "danger" };
    case "deliver":
      return { title: "Kirim hasil desain?", body: <>PJ mendapat link hasil {name} untuk direview.</>, confirmLabel: "Ya, kirim hasil" };
    case "approve":
      return { title: "Setujui desain?", body: <>Desain {name} dianggap final, lalu tim sosmed DCM menyiapkan unggahan.</>, confirmLabel: "Ya, setujui desain" };
    case "request_revision":
      return {
        title: "Minta revisi?",
        body: (
          <>
            Ini memakai 1 jatah revisi {ctx.revisionKind === "design" ? "desain" : "copywriting"}. Sudah terpakai {ctx.used} dari {ctx.cap}.
          </>
        ),
        confirmLabel: "Ya, minta revisi",
      };
    case "publish":
      return { title: "Tandai sudah tayang?", body: <>{name} selesai dan pindah ke daftar Selesai.</>, confirmLabel: "Ya, sudah tayang" };
    case "resubmit":
      return { title: "Kirim ulang brief?", body: <>PIC konten DCM mengecek ulang brief {name}.</>, confirmLabel: "Ya, kirim ulang" };
    case "cancel":
      return { title: "Batalkan request ini?", body: <>{name} berhenti diproses. Kamu bisa membuat request baru kapan saja.</>, confirmLabel: "Ya, batalkan request", tone: "danger" };
    case "reopen":
      return { title: "Buka lagi request ini?", body: <>{name} kembali ke antrean aktif.</>, confirmLabel: "Ya, buka lagi" };
  }
}

function staffOptions(team: PublicUser[], role: TeamRole) {
  const sorted = [...team].sort((a, b) => Number(b.teamRoles.includes(role)) - Number(a.teamRoles.includes(role)) || a.name.localeCompare(b.name));
  return sorted.map((u) => ({ value: u.id, label: u.teamRoles.includes(role) ? u.name : `${u.name} (bukan ${role === "pic" ? "PIC" : role === "design" ? "desainer" : "sosmed"})` }));
}

function conflictOf(e: unknown): boolean {
  return e instanceof ApiError && e.status === 409;
}

export function ActionSheet({ action, req, onClose, onReload }: { action: Action | null; req: RequestItem; onClose: () => void; onReload: () => void }) {
  return (
    <Sheet open={!!action} onClose={onClose} title={action ? ACTION_SPEC[action].label : ""} description={action ? INTRO[action] : undefined}>
      {action && <ActionForm key={action} action={action} req={req} onDone={onClose} onReload={onReload} />}
    </Sheet>
  );
}

function ActionForm({ action, req, onDone, onReload }: { action: Action; req: RequestItem; onDone: () => void; onReload: () => void }) {
  const { me, isAdmin, team, settings } = useSession();
  const run = useRunAction(req.id);
  const toast = useToast();
  const confirm = useConfirm();
  const spec = ACTION_SPEC[action];
  const [note, setNote] = useState("");
  const [resultUrl, setResultUrl] = useState(req.resultUrl);
  const [postUrl, setPostUrl] = useState(req.postUrl);
  const [publishedAt, setPublishedAt] = useState(todayWIB());
  const [revisionKind, setRevisionKind] = useState<"design" | "copy">("design");
  const [override, setOverride] = useState(false);
  const [picId, setPicId] = useState(req.picId || me.id);
  const [designerId, setDesignerId] = useState(req.designerId);
  const [socialId, setSocialId] = useState(req.socialId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);

  const policy = settings.policy;
  const revisionIssues = action === "request_revision" ? checkRevision(req, revisionKind, { today: todayWIB(), policy }) : [];
  const blocked = blocking(revisionIssues).length > 0 && !(isAdmin && override);
  const needsNote = spec.needs.includes("note");
  const to = nextStatus(action, req);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (needsNote && !note.trim()) errs.note = "Catatan wajib diisi.";
    if (action === "deliver" && !resultUrl.trim()) errs.resultUrl = "Tempel link hasil desain.";
    if (action === "publish" && !postUrl.trim()) errs.postUrl = "Tempel link postingan.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const ok = await confirm(
      confirmFor(action, req, {
        toLabel: STATUS_INFO[to].label,
        revisionKind,
        used: revisionKind === "design" ? req.designRevisions : req.copyRevisions,
        cap: revisionKind === "design" ? policy.designRevisionCap : policy.copyRevisionCap,
      }),
    );
    if (!ok) return;
    try {
      await run.mutateAsync({
        action,
        version: req.version,
        note: note.trim() || undefined,
        resultUrl: action === "deliver" ? resultUrl.trim() : undefined,
        postUrl: action === "publish" ? postUrl.trim() : undefined,
        publishedAt: action === "publish" ? publishedAt : undefined,
        revisionKind: action === "request_revision" ? revisionKind : undefined,
        assign: action === "accept" ? { picId, designerId, socialId } : undefined,
        override: override || undefined,
      });
      toast(DONE_TOAST[action]);
      onDone();
    } catch (err) {
      if (conflictOf(err)) return setConflict(true);
      if (err instanceof ApiError) {
        setErrors({ ...(err.data.fields ?? {}), _form: err.message });
      } else setErrors({ _form: "Belum tersimpan. Coba lagi." });
    }
  };

  const usedDesign = req.designRevisions;
  const usedCopy = req.copyRevisions;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {conflict && (
        <Notice tone="amber" title="Request ini baru saja berubah">
          <p>Orang lain mengubah request ini. Muat ulang untuk melihat status terbaru.</p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-3"
            icon={<RefreshCw className="size-4" />}
            onClick={() => {
              onReload();
              onDone();
            }}
          >
            Muat ulang
          </Button>
        </Notice>
      )}

      {action === "accept" && (
        <>
          <SelectField required label="PIC konten" value={picId} onChange={(e) => setPicId(e.target.value)} options={staffOptions(team, "pic")} placeholder="Pilih PIC" />
          {req.service === "design" && (
            <SelectField label="Desainer" optional value={designerId} onChange={(e) => setDesignerId(e.target.value)} options={staffOptions(team, "design")} placeholder="Atur nanti" />
          )}
          {req.kind === "content" && (
            <SelectField label="Sosmed (pengunggah)" optional value={socialId} onChange={(e) => setSocialId(e.target.value)} options={staffOptions(team, "social")} placeholder="Atur nanti" />
          )}
          <p className="text-meta text-muted">
            Status berubah ke &quot;{STATUS_INFO[to].label}&quot;.
          </p>
        </>
      )}

      {action === "request_revision" && (
        <>
          <Segmented
            label="Jenis revisi"
            value={revisionKind}
            onChange={setRevisionKind}
            options={[
              { value: "design", label: `Desain (${usedDesign}/${policy.designRevisionCap})` },
              { value: "copy", label: `Copywriting (${usedCopy}/${policy.copyRevisionCap})` },
            ]}
          />
          <PolicyIssues issues={revisionIssues} isAdmin={isAdmin} />
          {isAdmin && blocking(revisionIssues).length > 0 && (
            <Checkbox checked={override} onChange={setOverride}>
              Tetap izinkan revisi ini sebagai admin.
            </Checkbox>
          )}
        </>
      )}

      {action === "deliver" && (
        <TextField
          label="Link hasil desain"
          type="url"
          inputMode="url"
          value={resultUrl}
          onChange={(e) => setResultUrl(e.target.value)}
          placeholder="https://drive.google.com/..."
          hint="Folder Drive, Canva, atau file final. Buka aksesnya untuk PJ."
          error={errors.resultUrl}
          autoFocus
        />
      )}

      {action === "publish" && (
        <>
          <TextField
            label="Link postingan"
            type="url"
            inputMode="url"
            value={postUrl}
            onChange={(e) => setPostUrl(e.target.value)}
            placeholder="https://www.instagram.com/p/..."
            error={errors.postUrl}
            autoFocus
          />
          <TextField label="Tanggal tayang" type="date" value={publishedAt} onChange={(e) => setPublishedAt(e.target.value)} />
        </>
      )}

      {(needsNote || ["deliver", "cancel", "approve", "resubmit", "reopen", "accept"].includes(action)) && (
        <TextAreaField
          label={NOTE_LABEL[action] ?? "Catatan"}
          optional={!needsNote}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={errors.note}
          autoFocus={needsNote && action !== "request_revision"}
          placeholder={action === "request_revision" ? "Sebut slide dan perubahan yang diminta" : undefined}
        />
      )}

      {errors._form && <Notice tone="coral">{errors._form}</Notice>}

      <div className="flex flex-col-reverse gap-2 pt-1 pb-[env(safe-area-inset-bottom)] sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Batal
        </Button>
        <Button type="submit" variant={spec.tone === "danger" ? "danger" : "primary"} loading={run.isPending} disabled={blocked || conflict}>
          {spec.label}
        </Button>
      </div>
    </form>
  );
}

/** Admin: assign the team, or correct the status by hand (for imported or stuck requests). */
export function ManageSheet({ mode, req, onClose }: { mode: "team" | "status" | null; req: RequestItem; onClose: () => void }) {
  return (
    <Sheet
      open={!!mode}
      onClose={onClose}
      title={mode === "status" ? "Ubah status manual" : "Atur tim"}
      description={mode === "status" ? "Pakai ini untuk merapikan data impor. Alur biasa memakai tombol tindakan." : "Orang yang dipilih melihat request ini di Tugas saya."}
    >
      {mode && <ManageForm key={mode} mode={mode} req={req} onDone={onClose} />}
    </Sheet>
  );
}

function ManageForm({ mode, req, onDone }: { mode: "team" | "status"; req: RequestItem; onDone: () => void }) {
  const { team } = useSession();
  const patch = usePatchRequest(req.id);
  const toast = useToast();
  const confirm = useConfirm();
  const [picId, setPicId] = useState(req.picId);
  const [designerId, setDesignerId] = useState(req.designerId);
  const [socialId, setSocialId] = useState(req.socialId);
  const [status, setStatus] = useState<Status>(req.status);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "status" && status !== req.status) {
      const ok = await confirm({
        title: `Ubah status jadi ${STATUS_INFO[status].label}?`,
        body: "Status diubah langsung tanpa lewat alur biasa. PJ dan tim melihat status baru ini.",
        confirmLabel: "Ya, ubah status",
        tone: "danger",
      });
      if (!ok) return;
    }
    try {
      await patch.mutateAsync(mode === "team" ? { version: req.version, picId, designerId, socialId } : { version: req.version, status });
      toast(mode === "team" ? "Tim tersimpan" : "Status diubah");
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Belum tersimpan.");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {mode === "team" ? (
        <>
          <SelectField label="PIC konten" value={picId} onChange={(e) => setPicId(e.target.value)} options={staffOptions(team, "pic")} placeholder="Belum ada" />
          <SelectField label="Desainer" value={designerId} onChange={(e) => setDesignerId(e.target.value)} options={staffOptions(team, "design")} placeholder="Belum ada" />
          <SelectField label="Sosmed" value={socialId} onChange={(e) => setSocialId(e.target.value)} options={staffOptions(team, "social")} placeholder="Belum ada" />
        </>
      ) : (
        <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value as Status)} options={STATUSES.map((s) => ({ value: s, label: STATUS_INFO[s].label }))} />
      )}
      {error && <Notice tone="coral">{error}</Notice>}
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Batal
        </Button>
        <Button type="submit" loading={patch.isPending}>
          Simpan
        </Button>
      </div>
    </form>
  );
}
