// Create or edit a tracker task, in the app's sheet. Edits send the version the admin saw.

import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, History } from "lucide-react";
import {
  PROKER_STATUSES,
  PROKER_STATUS_INFO,
  prokerTaskInputSchema,
  type ProkerCatalog,
  type ProkerStatus,
  type ProkerTask,
  type ProkerTaskInput,
} from "../../../shared/proker";
import { fieldErrors } from "../../../shared/schemas";
import { ApiError } from "../../lib/api";
import { fmtStamp } from "../../lib/format";
import { useArchiveProkerTask, useCreateProkerTask, usePatchProkerTask, useProkerHistory } from "../../lib/proker";
import { useConfirm } from "../../components/Confirm";
import { Sheet } from "../../components/Sheet";
import { useToast } from "../../components/Toast";
import { Button, Chips, Notice, SelectField, Skeleton, TextAreaField, TextField } from "../../components/ui";

type Form = Required<Omit<ProkerTaskInput, "status">> & { status: ProkerStatus };

function formOf(task: ProkerTask | null): Form {
  return {
    title: task?.title ?? "",
    categoryId: task?.categoryId ?? "",
    pic1Id: task?.pic1Id ?? "",
    pic2Id: task?.pic2Id ?? "",
    pic3Id: task?.pic3Id ?? "",
    startDate: task?.startDate ?? "",
    deadline: task?.deadline ?? "",
    completedDate: task?.completedDate ?? "",
    status: task?.status ?? "todo",
    evidenceUrl: task?.evidenceUrl ?? "",
    notes: task?.notes ?? "",
  };
}

function TaskHistory({ id }: { id: string }) {
  const q = useProkerHistory(id);
  if (q.isPending) return <Skeleton className="h-16 w-full rounded-tile" />;
  if (q.isError)
    return (
      <p className="text-meta text-muted">
        Riwayat belum bisa dimuat.{" "}
        <button type="button" className="inline-flex min-h-11 items-center font-semibold text-orbit-deep" onClick={() => q.refetch()}>
          Coba lagi
        </button>
      </p>
    );
  if (!q.data.length) return <p className="text-meta text-muted">Belum ada riwayat.</p>;
  return (
    <ol className="space-y-2">
      {q.data.map((h) => (
        <li key={h.id} className="text-meta">
          <span className="font-semibold text-ink">{h.actorName}</span> <span className="text-ink-soft">{h.message}</span>
          <span className="block font-mono text-label text-muted">{fmtStamp(h.at)}</span>
        </li>
      ))}
    </ol>
  );
}

export function TaskSheet({ open, onClose, task, catalog, today }: { open: boolean; onClose: () => void; task: ProkerTask | null; catalog: ProkerCatalog; today: string }) {
  const [form, setForm] = useState<Form>(() => formOf(task));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showHistory, setShowHistory] = useState(false);
  const create = useCreateProkerTask();
  const patch = usePatchProkerTask();
  const archive = useArchiveProkerTask();
  const toast = useToast();
  const confirm = useConfirm();
  const editing = !!task;
  const archived = !!task?.archivedAt;

  useEffect(() => {
    if (!open) return;
    setForm(formOf(task));
    setErrors({});
    setShowHistory(false);
    // Keyed on id and version: a background refetch hands over a new object for the same task,
    // and that must not wipe what the admin is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id, task?.version]);

  const set = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k];
      return next;
    });
  };

  const categories = catalog.categories.filter((c) => c.active || c.id === task?.categoryId).map((c) => ({ value: c.id, label: c.active ? c.label : `${c.label} (nonaktif)` }));
  const personOptions = (slot: "pic1Id" | "pic2Id" | "pic3Id") => {
    const taken = new Set([form.pic1Id, form.pic2Id, form.pic3Id].filter((id, i) => id && ["pic1Id", "pic2Id", "pic3Id"][i] !== slot));
    return catalog.people
      .filter((p) => !taken.has(p.id) && (p.assignable || p.id === task?.[slot]))
      .map((p) => ({ value: p.id, label: p.assignable ? p.name : `${p.name} (bukan admin aktif)` }));
  };

  const fail = (e: unknown) => {
    if (e instanceof ApiError) {
      if (e.data.fields) setErrors(e.data.fields);
      toast(e.message, "error");
    } else toast("Gagal menyimpan. Coba lagi.", "error");
  };

  const save = () => {
    const parsed = prokerTaskInputSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    if (task) {
      patch.mutate(
        { id: task.id, version: task.version, ...parsed.data },
        {
          onSuccess: () => {
            toast("Task disimpan");
            onClose();
          },
          onError: fail,
        },
      );
    } else {
      create.mutate(parsed.data, {
        onSuccess: () => {
          toast("Task ditambahkan");
          onClose();
        },
        onError: fail,
      });
    }
  };

  const toggleArchive = async () => {
    if (!task) return;
    const ok = await confirm(
      archived
        ? { title: "Pulihkan task ini?", body: "Task kembali ke daftar dan ikut dihitung di ringkasan.", confirmLabel: "Ya, pulihkan", tone: "primary" }
        : { title: "Arsipkan task ini?", body: "Task keluar dari daftar dan ringkasan. Datanya tetap tersimpan dan bisa dipulihkan dari Arsip.", confirmLabel: "Ya, arsipkan", tone: "danger" },
    );
    if (!ok) return;
    archive.mutate(
      { id: task.id, version: task.version, restore: archived },
      {
        onSuccess: () => {
          toast(archived ? "Task dipulihkan" : "Task diarsipkan");
          onClose();
        },
        onError: fail,
      },
    );
  };

  const saving = create.isPending || patch.isPending;
  const noPeople = !catalog.people.some((p) => p.assignable);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={editing ? "Ubah task" : "Tambah task"}
      footer={
        <>
          {editing && (
            <Button variant="secondary" icon={archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} onClick={toggleArchive} loading={archive.isPending} className="sm:mr-auto">
              {archived ? "Pulihkan" : "Arsipkan"}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          {!archived && (
            <Button onClick={save} loading={saving} disabled={noPeople}>
              {editing ? "Simpan perubahan" : "Tambah task"}
            </Button>
          )}
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!archived) save();
        }}
      >
        {archived && <Notice tone="gray">Task ini diarsipkan. Pulihkan dulu untuk mengubahnya.</Notice>}
        {noPeople && <Notice>Belum ada admin DCM aktif yang bisa jadi PIC.</Notice>}
        <fieldset disabled={archived} className="space-y-4">
          <TextField label="Nama task" value={form.title} onChange={(e) => set({ title: e.target.value })} error={errors.title} maxLength={200} />
          <SelectField label="Proker" placeholder="Pilih proker" required value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })} options={categories} error={errors.categoryId} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SelectField label="PIC 1" placeholder="Pilih PIC" required value={form.pic1Id} onChange={(e) => set({ pic1Id: e.target.value })} options={personOptions("pic1Id")} error={errors.pic1Id} />
            <SelectField label="PIC 2" optional placeholder="Tidak ada" value={form.pic2Id} onChange={(e) => set({ pic2Id: e.target.value })} options={personOptions("pic2Id")} error={errors.pic2Id} />
            <SelectField
              label="PIC 3"
              optional
              placeholder="Tidak ada"
              value={form.pic3Id}
              onChange={(e) => set({ pic3Id: e.target.value })}
              options={personOptions("pic3Id")}
              error={errors.pic3Id}
              disabled={!form.pic2Id && !form.pic3Id}
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-semibold">Status</p>
            <Chips label="Status" value={form.status} onChange={(status) => set({ status })} options={PROKER_STATUSES.map((s) => ({ value: s, label: PROKER_STATUS_INFO[s].label }))} />
            {errors.status && <p className="mt-1.5 text-meta font-medium text-coral">{errors.status}</p>}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <TextField label="Tanggal mulai" optional type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} error={errors.startDate} />
            <TextField label="Deadline" optional type="date" value={form.deadline} onChange={(e) => set({ deadline: e.target.value })} error={errors.deadline} />
            {form.status === "done" && (
              <TextField
                label="Tanggal selesai"
                optional
                type="date"
                value={form.completedDate}
                max={today}
                onChange={(e) => set({ completedDate: e.target.value })}
                error={errors.completedDate}
                hint="Kosongkan untuk memakai hari ini."
              />
            )}
          </div>
          <TextField
            label="Link bukti atau hasil"
            optional
            type="url"
            inputMode="url"
            placeholder="https://drive.google.com/..."
            value={form.evidenceUrl}
            onChange={(e) => set({ evidenceUrl: e.target.value })}
            error={errors.evidenceUrl}
          />
          <TextAreaField label="Keterangan" optional rows={3} value={form.notes} onChange={(e) => set({ notes: e.target.value })} error={errors.notes} maxLength={2000} />
        </fieldset>
        {/* Enter in a field submits; the visible buttons live in the sheet footer. */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>

      {task && (
        <section className="mt-6 border-t border-line pt-4">
          <Button variant="ghost" size="sm" icon={<History className="size-4" />} aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
            {showHistory ? "Sembunyikan riwayat" : "Lihat riwayat"}
          </Button>
          {showHistory && (
            <div className="mt-3 animate-fade-in">
              <TaskHistory id={task.id} />
            </div>
          )}
        </section>
      )}
    </Sheet>
  );
}
