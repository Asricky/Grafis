// Referensi Drive: a directory of the team's Drive folders, grouped as in the source workbook.
// Links only; nothing here talks to the Drive API or to the design-result uploads.

import { useEffect, useState } from "react";
import { ChevronDown, FolderOpen, Plus, Trash2 } from "lucide-react";
import { DRIVE_GROUPS, DRIVE_GROUP_LABEL, prokerDriveListSchema, type DriveGroup, type ProkerDriveEntry, type ProkerDriveInput } from "../../../shared/proker";
import { fieldErrors } from "../../../shared/schemas";
import { ApiError } from "../../lib/api";
import { useProkerDrive, useSaveProkerDrive } from "../../lib/proker";
import { useConfirm } from "../../components/Confirm";
import { Sheet } from "../../components/Sheet";
import { useToast } from "../../components/Toast";
import { Button, Card, cx, EmptyState, Select, Skeleton, TextField } from "../../components/ui";
import { EvidenceLink } from "./bits";

const NONE: ProkerDriveEntry[] = [];

function DriveEditor({ open, onClose, items }: { open: boolean; onClose: () => void; items: ProkerDriveEntry[] }) {
  const [rows, setRows] = useState<ProkerDriveInput[]>(items);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSaveProkerDrive();
  const toast = useToast();
  const confirm = useConfirm();
  useEffect(() => {
    if (open) {
      setRows(items);
      setErrors({});
    }
  }, [open, items]);

  const edit = (i: number, patch: Partial<ProkerDriveInput>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const submit = async () => {
    const parsed = prokerDriveListSchema.safeParse(rows);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    const removed = items.filter((d) => !rows.some((r) => r.id === d.id));
    if (removed.length) {
      const ok = await confirm({
        title: "Hapus dari Referensi Drive?",
        body: `${removed.map((d) => d.label).join(", ")} akan dihapus dari daftar ini. Folder aslinya di Google Drive tidak ikut terhapus.`,
        confirmLabel: "Ya, simpan",
        tone: "danger",
      });
      if (!ok) return;
    }
    save.mutate(parsed.data, {
      onSuccess: () => {
        toast("Referensi Drive disimpan");
        onClose();
      },
      onError: (e) => toast(e instanceof ApiError ? e.message : "Gagal menyimpan. Coba lagi.", "error"),
    });
  };
  const err = (i: number, k: string) => errors[`${i}.${k}`];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title="Ubah Referensi Drive"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            Simpan
          </Button>
        </>
      }
    >
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.id || `new-${i}`} className="space-y-3 rounded-tile bg-surface p-3 ring-1 ring-line">
            <div className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField label="Nama folder atau file" value={r.label} onChange={(e) => edit(i, { label: e.target.value })} error={err(i, "label")} maxLength={120} />
                <div className="space-y-1.5">
                  <span className="block text-sm font-semibold">Kelompok</span>
                  <Select label="Kelompok" value={r.group} onChange={(group) => edit(i, { group: group as DriveGroup })} options={DRIVE_GROUPS.map((g) => ({ value: g, label: DRIVE_GROUP_LABEL[g] }))} />
                </div>
              </div>
              <Button variant="ghost" size="sm" className="mt-7" aria-label={`Hapus ${r.label || "baris ini"}`} onClick={() => setRows((all) => all.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
            <TextField label="Link Drive" optional type="url" inputMode="url" placeholder="https://drive.google.com/..." value={r.url} onChange={(e) => edit(i, { url: e.target.value })} error={err(i, "url")} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField label="Isi atau kegunaan" optional value={r.usage} onChange={(e) => edit(i, { usage: e.target.value })} error={err(i, "usage")} maxLength={300} />
              <TextField label="PIC pengelola" optional value={r.manager} onChange={(e) => edit(i, { manager: e.target.value })} error={err(i, "manager")} maxLength={80} />
            </div>
            <TextField label="Keterangan" optional value={r.notes} onChange={(e) => edit(i, { notes: e.target.value })} error={err(i, "notes")} maxLength={300} />
          </li>
        ))}
      </ul>
      <Button variant="secondary" className="mt-3" icon={<Plus className="size-4" />} onClick={() => setRows((r) => [...r, { id: "", group: "umum", label: "", usage: "", url: "", manager: "", notes: "" }])}>
        Tambah folder
      </Button>
    </Sheet>
  );
}

export function DrivePanel() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const q = useProkerDrive(open || editing);
  const items = q.data ?? NONE;
  const groups = DRIVE_GROUPS.map((g) => ({ g, list: items.filter((d) => d.group === g) })).filter((x) => x.list.length);

  return (
    <Card className="p-0">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="proker-drive"
          onClick={() => setOpen((v) => !v)}
          className="press flex min-h-14 w-full items-center gap-3 rounded-card px-4 text-left sm:px-5"
        >
          <FolderOpen className="size-5 shrink-0 text-muted" aria-hidden />
          <span className="title-block flex-1">Referensi Drive</span>
          <ChevronDown className={cx("size-5 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} aria-hidden />
        </button>
      </h2>
      {open && (
        <div id="proker-drive" className="animate-fade-in px-4 pb-4 sm:px-5 sm:pb-5">
          {q.isPending ? (
            <div className="space-y-2" aria-busy aria-label="Memuat Referensi Drive">
              <Skeleton className="h-12 w-full rounded-tile" />
              <Skeleton className="h-12 w-full rounded-tile" />
            </div>
          ) : q.isError ? (
            <EmptyState
              icon={<FolderOpen className="size-6" />}
              title="Belum bisa dimuat"
              action={
                <Button variant="secondary" onClick={() => q.refetch()} loading={q.isFetching}>
                  Coba lagi
                </Button>
              }
            >
              Periksa koneksi kamu, lalu coba lagi.
            </EmptyState>
          ) : !items.length ? (
            <EmptyState
              icon={<FolderOpen className="size-6" />}
              title="Belum ada folder"
              action={
                <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEditing(true)}>
                  Tambah folder
                </Button>
              }
            >
              Simpan link folder Drive tim di sini supaya mudah dicari.
            </EmptyState>
          ) : (
            <>
              <div className="space-y-5">
                {groups.map(({ g, list }) => (
                  <section key={g}>
                    <h3 className="mb-2 font-mono text-label text-muted uppercase">{DRIVE_GROUP_LABEL[g]}</h3>
                    <ul className="divide-y divide-line">
                      {list.map((d) => (
                        <li key={d.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:gap-4">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold [overflow-wrap:anywhere]">{d.label}</p>
                            {(d.usage || d.manager || d.notes) && (
                              <p className="text-meta text-muted [overflow-wrap:anywhere]">{[d.usage, d.manager && `Pengelola: ${d.manager}`, d.notes].filter(Boolean).join(". ")}</p>
                            )}
                          </div>
                          <div className="shrink-0 text-meta">{d.url ? <EvidenceLink url={d.url} /> : <span className="text-muted">Link belum diisi</span>}</div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
              <Button variant="secondary" size="sm" className="mt-4" onClick={() => setEditing(true)}>
                Ubah Referensi Drive
              </Button>
            </>
          )}
        </div>
      )}
      <DriveEditor open={editing} onClose={() => setEditing(false)} items={items} />
    </Card>
  );
}
