// One-off import of the DCM proker tracker workbook. The file is read here in the browser; the
// admin sees a dry run (what comes in, what is skipped and why) and confirms before anything is
// written. Separate from the Content Matrix importer: it never touches requests.

import { useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import type { ProkerCatalog, ProkerDriveEntry, ProkerTask } from "../../../shared/proker";
import { isProkerSheet, previewProkerImport, type ProkerImportPreview, type SkipReason } from "../../../shared/prokerImport";
import { ApiError } from "../../lib/api";
import { useProkerImport } from "../../lib/proker";
import { readXlsx } from "../../lib/xlsx";
import { useConfirm } from "../../components/Confirm";
import { Sheet } from "../../components/Sheet";
import { useToast } from "../../components/Toast";
import { Button, Checkbox, Notice, Pill } from "../../components/ui";

const SKIP_LABEL: Record<SkipReason, string> = {
  example: "Contoh dari template, dilewati",
  duplicate_file: "Sama dengan baris lain di file, dilewati",
  exists: "Sudah ada di tracker, dilewati",
};

export function ImportSheet({ open, onClose, catalog, tasks, drive }: { open: boolean; onClose: () => void; catalog: ProkerCatalog; tasks: ProkerTask[]; drive: ProkerDriveEntry[] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ProkerImportPreview | null>(null);
  const [fileName, setFileName] = useState("");
  const [readError, setReadError] = useState("");
  const [withDrive, setWithDrive] = useState(true);
  const run = useProkerImport();
  const toast = useToast();
  const confirm = useConfirm();

  const reset = () => {
    setPreview(null);
    setFileName("");
    setReadError("");
    if (fileRef.current) fileRef.current.value = "";
  };
  const close = () => {
    reset();
    onClose();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReadError("");
    try {
      const sheets = readXlsx(await file.arrayBuffer(), isProkerSheet);
      const p = previewProkerImport(sheets, {
        categories: catalog.categories,
        people: catalog.people.filter((x) => x.assignable),
        existingKeys: new Set(tasks.map((t) => t.importKey).filter(Boolean)),
        existingDrive: drive,
      });
      if (!p.foundTracker && !p.foundDrive) {
        setReadError('File ini tidak punya sheet "Tracker DCM GenBI" atau "Drive". Pilih file tracker proker DCM.');
        return;
      }
      setFileName(file.name);
      setPreview(p);
    } catch {
      setReadError("File tidak bisa dibaca. Pastikan formatnya .xlsx.");
    }
  };

  const ready = preview?.rows.filter((r) => r.task) ?? [];
  const blocked = preview?.rows.filter((r) => r.problems.length) ?? [];
  const skipped = preview?.rows.filter((r) => r.skip) ?? [];
  const driveRows = withDrive ? (preview?.drive ?? []) : [];

  const commit = async () => {
    if (!preview) return;
    const ok = await confirm({
      title: "Impor ke tracker?",
      body: `${ready.length} task${driveRows.length ? ` dan ${driveRows.length} folder Drive` : ""} akan ditambahkan. Baris yang bermasalah atau sudah ada tidak ikut.`,
      confirmLabel: "Ya, impor",
      tone: "primary",
    });
    if (!ok) return;
    run.mutate(
      { tasks: ready.map((r) => r.task!), drive: driveRows },
      {
        onSuccess: (res) => {
          toast(`${res.created} task diimpor${res.drive ? `, ${res.drive} folder Drive` : ""}`);
          close();
        },
        onError: (e) => toast(e instanceof ApiError ? e.message : "Impor gagal. Jalankan lagi; baris yang sudah masuk akan dilewati.", "error"),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      wide
      title="Impor workbook tracker"
      description="Baca file tracker proker DCM (.xlsx). Kamu lihat hasilnya dulu sebelum disimpan."
      footer={
        preview ? (
          <>
            <Button variant="secondary" onClick={reset}>
              Pilih file lain
            </Button>
            <Button onClick={commit} loading={run.isPending} disabled={!ready.length && !driveRows.length}>
              {ready.length ? `Impor ${ready.length} task` : "Impor folder Drive"}
            </Button>
          </>
        ) : undefined
      }
    >
      <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      {!preview ? (
        <div className="space-y-3">
          <Button variant="secondary" icon={<FileSpreadsheet className="size-4" />} onClick={() => fileRef.current?.click()}>
            Pilih file .xlsx
          </Button>
          {readError && <Notice tone="coral">{readError}</Notice>}
          <p className="text-meta text-muted">PIC dicocokkan dengan nama akun admin DCM. Baris contoh dari template tidak pernah ikut diimpor.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="truncate font-mono text-label text-muted">{fileName}</p>
          <dl className="grid grid-cols-3 gap-2">
            {[
              ["Siap diimpor", ready.length],
              ["Bermasalah", blocked.length],
              ["Dilewati", skipped.length],
            ].map(([label, n]) => (
              <div key={label} className="flex flex-col-reverse gap-1 rounded-tile bg-surface px-3 py-2.5 ring-1 ring-line">
                <dt className="truncate text-label text-muted">{label}</dt>
                <dd className="font-mono text-[17px] tabular">{n}</dd>
              </div>
            ))}
          </dl>
          {preview.unmatchedPics.length > 0 && (
            <Notice title="PIC tanpa akun admin DCM">
              {preview.unmatchedPics.join(", ")}. Jadikan mereka admin di Pengguna dengan nama yang sama, lalu baca ulang file ini.
            </Notice>
          )}
          {preview.rows.length > 0 && (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {preview.rows.map((r) => (
                <li key={r.row} className="rounded-tile bg-surface px-3 py-2.5 ring-1 ring-line">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-mono text-label text-muted">Baris {r.row}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.title}</span>
                    {r.task ? <Pill tone="mint">Siap</Pill> : r.skip ? <Pill tone="gray">Lewati</Pill> : <Pill tone="coral">Masalah</Pill>}
                  </div>
                  {r.skip && <p className="mt-1 text-meta text-muted">{SKIP_LABEL[r.skip]}</p>}
                  {[...r.problems, ...r.warnings].map((m) => (
                    <p key={m} className={r.problems.includes(m) ? "mt-1 text-meta text-coral" : "mt-1 text-meta text-muted"}>
                      {m}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {!preview.rows.length && preview.foundTracker && <p className="text-meta text-muted">Sheet tracker belum berisi task.</p>}
          {preview.foundDrive && (
            <Checkbox checked={withDrive} onChange={setWithDrive}>
              Impor juga {preview.drive.length} folder baru dari sheet Drive ke Referensi Drive
            </Checkbox>
          )}
        </div>
      )}
    </Sheet>
  );
}
