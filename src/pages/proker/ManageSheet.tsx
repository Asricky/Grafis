// Tracker settings: its proker categories (apart from the design-request programmes in
// Pengaturan) and each DCM admin's team, which decides the division summary.

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { DCM_DIVISIONS, DCM_DIVISION_LABEL, type DcmDivision, type ProkerCatalog } from "../../../shared/proker";
import { ApiError } from "../../lib/api";
import { useSaveProkerCategories, useSaveProkerMember } from "../../lib/proker";
import { useConfirm } from "../../components/Confirm";
import { Sheet } from "../../components/Sheet";
import { useToast } from "../../components/Toast";
import { Button, IconButton, inputClass, Notice, Segmented, Select, Switch } from "../../components/ui";

type Row = { id?: string; label: string; active: boolean };

function Categories({ catalog, onDone }: { catalog: ProkerCatalog; onDone: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => catalog.categories.map((c) => ({ id: c.id, label: c.label, active: c.active })));
  const save = useSaveProkerCategories();
  const toast = useToast();
  const confirm = useConfirm();
  useEffect(() => setRows(catalog.categories.map((c) => ({ id: c.id, label: c.label, active: c.active }))), [catalog.categories]);

  const edit = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const move = (i: number, d: number) =>
    setRows((r) => {
      const next = [...r];
      const [it] = next.splice(i, 1);
      next.splice(i + d, 0, it!);
      return next;
    });

  const submit = async () => {
    const removed = catalog.categories.filter((c) => !rows.some((r) => r.id === c.id));
    if (removed.length) {
      const ok = await confirm({
        title: "Hapus proker dari daftar?",
        body: `${removed.map((r) => r.label).join(", ")} akan dihapus. Proker yang masih dipakai task tidak bisa dihapus; matikan saja.`,
        confirmLabel: "Ya, simpan",
        tone: "danger",
      });
      if (!ok) return;
    }
    save.mutate(
      rows.map((r) => ({ ...r, label: r.label.trim() })),
      {
        onSuccess: () => {
          toast("Daftar proker disimpan");
          onDone();
        },
        onError: (e) => toast(e instanceof ApiError ? e.message : "Gagal menyimpan. Coba lagi.", "error"),
      },
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-meta text-muted">Hanya untuk tracker. Program di Pengaturan untuk request desain tidak berubah.</p>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={r.id ?? `new-${i}`} className="flex flex-wrap items-center gap-2 rounded-tile bg-surface p-2 ring-1 ring-line">
            <input aria-label={`Nama proker ${i + 1}`} value={r.label} maxLength={60} onChange={(e) => edit(i, { label: e.target.value })} className={inputClass(false, "h-11 w-full min-w-0 flex-1 sm:w-auto")} />
            <Switch checked={r.active} onChange={(active) => edit(i, { active })} label="Aktif" />
            <div className="ml-auto flex">
              <IconButton label="Naikkan" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp className="size-4" />
              </IconButton>
              <IconButton label="Turunkan" variant="ghost" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown className="size-4" />
              </IconButton>
              <IconButton label={`Hapus ${r.label || "proker"}`} variant="ghost" onClick={() => setRows((all) => all.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </IconButton>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setRows((r) => [...r, { label: "", active: true }])}>
          Tambah proker
        </Button>
        <Button onClick={submit} loading={save.isPending} disabled={!rows.length || rows.some((r) => !r.label.trim())}>
          Simpan daftar proker
        </Button>
      </div>
    </div>
  );
}

function Team({ catalog }: { catalog: ProkerCatalog }) {
  const save = useSaveProkerMember();
  const toast = useToast();
  const people = catalog.people.filter((p) => p.assignable);
  const options = [{ value: "", label: "Belum dipetakan" }, ...DCM_DIVISIONS.map((d) => ({ value: d, label: DCM_DIVISION_LABEL[d] }))];
  if (!people.length) return <Notice>Belum ada admin DCM aktif.</Notice>;
  return (
    <div className="space-y-3">
      <p className="text-meta text-muted">Divisi PIC 1 menentukan ringkasan per divisi. BPH dihitung terpisah, bukan di salah satu tim produksi.</p>
      <ul className="divide-y divide-line">
        {people.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
            <Select
              label={`Divisi DCM ${p.name}`}
              value={p.division}
              options={options}
              className="w-full sm:w-64"
              onChange={(division) =>
                save.mutate(
                  { userId: p.id, division: division as DcmDivision | "" },
                  {
                    onSuccess: () => toast(`Divisi ${p.name} disimpan`),
                    onError: (e) => toast(e instanceof ApiError ? e.message : "Gagal menyimpan. Coba lagi.", "error"),
                  },
                )
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ManageSheet({ open, onClose, catalog }: { open: boolean; onClose: () => void; catalog: ProkerCatalog }) {
  const [tab, setTab] = useState<"proker" | "tim">("proker");
  return (
    <Sheet open={open} onClose={onClose} wide title="Kelola tracker">
      <Segmented
        label="Bagian"
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "proker", label: "Daftar proker" },
          { value: "tim", label: "Divisi tim DCM" },
        ]}
      />
      {tab === "proker" ? <Categories catalog={catalog} onDone={onClose} /> : <Team catalog={catalog} />}
    </Sheet>
  );
}
