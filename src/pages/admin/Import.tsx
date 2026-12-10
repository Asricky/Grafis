import { useMemo, useRef, useState } from "react";
import { CircleCheck, FileSpreadsheet, Link2, ListChecks, TriangleAlert, Upload } from "lucide-react";
import { STATUS_INFO, formatLabel } from "../../../shared/constants";
import { gridFromSheetsApi, isImportTab, parseContentMatrix, type ImportCandidate, type ImportResult } from "../../../shared/importer";
import type { ImportRow } from "../../../shared/schemas";
import { useSession } from "../../app/session";
import { api, ApiError } from "../../lib/api";
import { fmtDate } from "../../lib/format";
import { useImportCommit, useRequests, useSavePrograms } from "../../lib/hooks";
import { readXlsx } from "../../lib/xlsx";
import { CopyField } from "../../components/CopyField";
import { PageHeader } from "../../components/PageHeader";
import { useToast } from "../../components/Toast";
import { useConfirm } from "../../components/Confirm";
import { Button, Card, Checkbox, CheckInput, Chips, cx, EmptyState, Notice, Pill, SectionTitle, Spinner, StatusPill, TextField } from "../../components/ui";
import { AdminOnly } from "./AdminOnly";
import { MatrixSyncCard } from "./MatrixSync";

type View = "new" | "issues" | "existing" | "all";


function toRow(c: ImportCandidate): ImportRow {
  return {
    sourceRef: c.sourceRef,
    kind: c.kind,
    service: c.service,
    format: c.format,
    title: c.title,
    program: c.program,
    department: c.department,
    requesterName: c.requesterName,
    briefUrl: c.briefUrl,
    submittedAt: c.submittedAt,
    publishDate: c.publishDate,
    publishEnd: c.publishEnd,
    scheduleNote: c.scheduleNote,
    status: c.status,
    designerName: c.designerName,
    socialName: c.socialName,
    picName: c.picName,
    resultUrl: c.resultUrl,
    postUrl: c.postUrl,
  };
}

const isDuplicate = (c: ImportCandidate) => c.issues.some((i) => i === "Sudah pernah diimpor" || i === "Duplikat di file ini");

function ImportPage() {
  const { departments, programs, settings, serviceAccountEmail } = useSession();
  const all = useRequests("all");
  const commit = useImportCommit();
  const savePrograms = useSavePrograms();
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [sheetUrl, setSheetUrl] = useState(settings.org.sheetUrl);
  const [loading, setLoading] = useState<"" | "file" | "sheet">("");
  const [error, setError] = useState("");
  const [source, setSource] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [view, setView] = useState<View>("new");
  const [withPrograms, setWithPrograms] = useState(true);
  const [done, setDone] = useState<{ created: number; skipped: number; programs: number } | null>(null);

  const existingRefs = useMemo(() => new Set((all.data ?? []).map((r) => r.sourceRef).filter(Boolean)), [all.data]);
  const newPrograms = useMemo(() => {
    if (!result) return [];
    const known = new Set(programs.map((p) => `${p.name.toLowerCase()}|${p.department.toLowerCase()}`));
    const seen = new Set<string>();
    return result.programs.filter((p) => {
      const key = `${p.name.toLowerCase()}|${p.department.toLowerCase()}`;
      if (known.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [result, programs]);

  const load = (sheets: Parameters<typeof parseContentMatrix>[0], label: string) => {
    const parsed = parseContentMatrix(sheets, { departments, existingRefs });
    if (!parsed.candidates.length && !parsed.programs.length) {
      setError(parsed.warnings[0] ?? "Tidak ada baris request yang terbaca. Pastikan tab bernama \"Request Design\" masih memakai judul kolom aslinya.");
      return;
    }
    setResult(parsed);
    setSource(label);
    setSelected(new Set(parsed.candidates.filter((c) => !isDuplicate(c)).map((c) => c.sourceRef)));
    setView("new");
    setDone(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setLoading("file");
    try {
      if (file.size > 25 * 1024 * 1024) throw new Error("File lebih dari 25 MB.");
      const sheets = readXlsx(await file.arrayBuffer(), isImportTab);
      load(sheets, file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "File tidak terbaca.");
    } finally {
      setLoading("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onSheet = async () => {
    setError("");
    setLoading("sheet");
    try {
      const payload = await api<unknown>("/import/sheet", { body: { url: sheetUrl } });
      load(gridFromSheetsApi(payload), "Google Sheets");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Spreadsheet tidak bisa dibaca.");
    } finally {
      setLoading("");
    }
  };

  const candidates = result?.candidates ?? [];
  const shown = candidates.filter((c) =>
    view === "all" ? true : view === "existing" ? isDuplicate(c) : view === "issues" ? c.issues.length > 0 && !isDuplicate(c) : !isDuplicate(c),
  );
  const chosen = candidates.filter((c) => selected.has(c.sourceRef));

  const toggle = (ref: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(ref);
      else next.delete(ref);
      return next;
    });

  const run = async () => {
    const programsToo = withPrograms && newPrograms.length > 0;
    const ok = await confirm({
      title: chosen.length ? `Impor ${chosen.length} request?` : `Tambah ${newPrograms.length} proker?`,
      body: `${chosen.length ? "Request ini masuk ke antrean dan kalender. Baris yang sudah pernah diimpor dilewati." : ""}${chosen.length && programsToo ? " " : ""}${programsToo ? `${newPrograms.length} proker baru ikut ditambahkan.` : ""}`,
      confirmLabel: chosen.length ? "Ya, impor sekarang" : "Ya, tambahkan",
    });
    if (!ok) return;
    try {
      let created = 0;
      let skipped = 0;
      const rows = chosen.map(toRow);
      for (let i = 0; i < rows.length; i += 400) {
        const r = await commit.mutateAsync(rows.slice(i, i + 400));
        created += r.created;
        skipped += r.skipped;
      }
      let programCount = 0;
      if (withPrograms && newPrograms.length) {
        await savePrograms.mutateAsync([
          ...programs,
          ...newPrograms.map((p) => ({ name: p.name, department: p.department, kind: p.kind, formats: p.formats, active: true, notes: "" })),
        ]);
        programCount = newPrograms.length;
      }
      setDone({ created, skipped, programs: programCount });
      toast(`${created} request diimpor`);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Impor gagal di tengah jalan. Jalankan lagi; baris yang sudah masuk akan dilewati.", "error");
    }
  };

  if (done) {
    return (
      <div>
        <PageHeader back="/profile" title="Impor Content Matrix" />
        <Card>
          <EmptyState
            icon={<CircleCheck className="size-6" />}
            title="Impor selesai"
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setResult(null);
                  setDone(null);
                }}
              >
                Impor file lain
              </Button>
            }
          >
            {done.created} request masuk ke antrean dan kalender. {done.skipped ? `${done.skipped} dilewati karena sudah ada. ` : ""}
            {done.programs ? `${done.programs} proker baru ditambahkan.` : ""}
          </EmptyState>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader back="/profile" title="Impor Content Matrix" subtitle="Pindahkan request lama dari spreadsheet ke aplikasi" />

      {!result ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="lg:col-span-2">
            <MatrixSyncCard />
          </div>
          <Card className="p-5">
            <SectionTitle title="Upload file .xlsx" />
            <p className="text-sm text-muted">Di Google Sheets: File, Download, Microsoft Excel (.xlsx). File dibaca di browser ini dan tidak diunggah ke server.</p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void onFile(e.dataTransfer.files[0]);
              }}
              className="press mt-4 flex w-full flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-ice-strong bg-mist px-4 py-10 text-center transition-colors duration-200 hover:border-orbit hover:bg-surface"
            >
              {loading === "file" ? <Spinner /> : <Upload className="size-7 text-orbit" />}
              <span className="font-semibold">Pilih atau seret file ke sini</span>
              <span className="text-meta text-muted">Tab yang dibaca: semua tab Request dan LIST PROGRAM</span>
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
          </Card>
          <Card className="p-5">
            <SectionTitle title="Ambil dari Google Sheets" />
            {serviceAccountEmail ? (
              <>
                <p className="text-sm text-muted">Bagikan spreadsheet ke e-mail ini, lalu tempel link-nya. Untuk sinkron, jadikan Editor.</p>
                <CopyField value={serviceAccountEmail} copied="E-mail service account disalin" className="mt-3" />
              </>
            ) : (
              <p className="text-sm text-muted">Fitur ini butuh service account Google (GOOGLE_SERVICE_ACCOUNT). Selama belum diisi, pakai upload .xlsx.</p>
            )}
            <div className="mt-4 space-y-3">
              <TextField
                label="Link spreadsheet"
                type="url"
                value={sheetUrl}
                disabled={!serviceAccountEmail}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
              />
              <Button icon={<Link2 className="size-4" />} loading={loading === "sheet"} disabled={!serviceAccountEmail || !sheetUrl.trim()} onClick={onSheet}>
                Ambil data
              </Button>
            </div>
          </Card>
          {error && (
            <Notice tone="coral" className="lg:col-span-2" title="Belum bisa dibaca">
              {error}
            </Notice>
          )}
          <Notice tone="slate" className="lg:col-span-2" icon={<ListChecks className="size-4" />} title="Yang terjadi saat impor">
            Baris contoh dilewati. Kolom nomor HP tidak dibaca. Baris yang sudah pernah diimpor ditandai dan tidak dipilih. Nama PJ, desainer, dan sosmed disimpan sebagai teks karena orangnya belum tentu punya akun.
          </Notice>
        </div>
      ) : (
        <div className="space-y-5">
          <Card className="flex flex-wrap items-center gap-4 p-5">
            <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-tile bg-teal-soft text-teal">
              <FileSpreadsheet className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{source}</p>
              <p className="text-sm text-muted">
                {candidates.length} baris dari {result.sheets.filter(isImportTab).length} tab, {result.skippedExamples} baris contoh dilewati
              </p>
            </div>
            <Button variant="ghost" onClick={() => setResult(null)}>
              Ganti sumber
            </Button>
          </Card>

          {result.warnings.map((w) => (
            <Notice key={w} tone="amber" icon={<TriangleAlert className="size-4" />}>
              {w}
            </Notice>
          ))}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Chips
              label="Tampilkan"
              scroll
              value={view}
              onChange={setView}
              options={[
                { value: "new", label: `Baru ${candidates.filter((c) => !isDuplicate(c)).length}` },
                { value: "issues", label: `Perlu dicek ${candidates.filter((c) => c.issues.length && !isDuplicate(c)).length}` },
                { value: "existing", label: `Sudah ada ${candidates.filter(isDuplicate).length}` },
                { value: "all", label: `Semua ${candidates.length}` },
              ]}
            />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setSelected(new Set([...selected, ...shown.map((c) => c.sourceRef)]))}>
                Pilih yang tampil
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Set([...selected].filter((r) => !shown.some((c) => c.sourceRef === r))))}>
                Lepas yang tampil
              </Button>
            </div>
          </div>

          <Card className="divide-y divide-line/70 overflow-hidden">
            {shown.length === 0 ? (
              <p className="p-5 text-sm text-muted">Tidak ada baris di kategori ini.</p>
            ) : (
              shown.slice(0, 300).map((c) => {
                const on = selected.has(c.sourceRef);
                return (
                  <label key={`${c.sheet}-${c.rowNumber}-${c.sourceRef}`} className={cx("flex cursor-pointer items-start gap-3 p-4 transition-colors duration-200 hover:bg-surface-hover", !on && "opacity-60")}>
                    <CheckInput checked={on} onChange={(e) => toggle(c.sourceRef, e.target.checked)} className="mt-1" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{c.title}</span>
                        <StatusPill status={c.status} />
                      </span>
                      <span className="mt-0.5 block text-meta text-muted">
                        {c.department || "Tanpa divisi"}, {formatLabel(c.format)}, tayang {c.publishDate ? fmtDate(c.publishDate) : "belum terbaca"}
                        {c.requesterName ? `, PJ ${c.requesterName}` : ""}
                      </span>
                      <span className="mt-0.5 block text-label text-muted">
                        {c.sheet}, {c.period}, baris {c.rowNumber}
                        {c.statusRaw && STATUS_INFO[c.status] ? `, status asli "${c.statusRaw}"` : ""}
                      </span>
                      {c.issues.length > 0 && (
                        <span className="mt-2 flex flex-wrap gap-1.5">
                          {c.issues.map((i) => (
                            <Pill key={i} tone={isDuplicate(c) ? "gray" : "amber"}>
                              {i}
                            </Pill>
                          ))}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })
            )}
            {shown.length > 300 && <p className="p-4 text-center text-meta text-muted">Menampilkan 300 baris pertama. Semua baris terpilih tetap ikut diimpor.</p>}
          </Card>

          {newPrograms.length > 0 && (
            <Card className="p-5">
              <Checkbox checked={withPrograms} onChange={setWithPrograms}>
                Tambahkan {newPrograms.length} proker baru dari tab LIST PROGRAM ke daftar proker.
              </Checkbox>
            </Card>
          )}

          <div className="pointer-events-none sticky bottom-[calc(env(safe-area-inset-bottom)+92px)] z-30 lg:bottom-6">
            <div className="pointer-events-auto mx-auto flex max-w-[560px] items-center gap-3 rounded-full bg-raised p-2 pl-5 shadow-float ring-1 ring-line">
              <span className="flex-1 text-sm font-semibold">{chosen.length} baris dipilih</span>
              <Button size="lg" disabled={!chosen.length && !(withPrograms && newPrograms.length)} loading={commit.isPending || savePrograms.isPending} onClick={run}>
                Impor request
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Import() {
  return (
    <AdminOnly>
      <ImportPage />
    </AdminOnly>
  );
}
