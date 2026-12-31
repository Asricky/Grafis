import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, RefreshCw, TriangleAlert } from "lucide-react";
import type { Tone } from "../../../shared/constants";
import { SYNC_ENTRY_LABEL, type SyncEntry, type SyncEntryType, type SyncSettings, type SyncStatus } from "../../../shared/matrix";
import { api, ApiError } from "../../lib/api";
import { timeAgo } from "../../lib/format";
import { CopyField } from "../../components/CopyField";
import { useConfirm } from "../../components/Confirm";
import { useToast } from "../../components/Toast";
import { Button, Card, Notice, Pill, SectionTitle, Spinner, Switch } from "../../components/ui";

interface MatrixState {
  settings: SyncSettings;
  status: SyncStatus | null;
  sheetUrl: string;
  serviceAccountEmail: string;
  ready: boolean;
}

const KEY = ["matrix"] as const;

const TONE: Record<SyncEntryType, Tone> = {
  pull: "cobalt",
  push: "teal",
  new_app: "cobalt",
  new_sheet: "teal",
  missing: "coral",
  removed: "coral",
  found: "mint",
  conflict: "amber",
  issue: "amber",
  program: "slate",
};

function summary(s: SyncStatus): string {
  const c = s.counts;
  const parts = [
    c.created && `${c.created} request baru dari matrix`,
    c.appended && `${c.appended} request baru ke matrix`,
    c.pulled && `${c.pulled} diperbarui dari matrix`,
    c.pushed && `${c.pushed} diperbarui ke matrix`,
    c.missing && `${c.missing} hilang dari matrix`,
    c.removed && `${c.removed} dihapus dari matrix`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(", ")}.` : `Tidak ada perubahan. ${c.linked} request tersambung.`;
}

function Entries({ entries }: { entries: SyncEntry[] }) {
  const [all, setAll] = useState(false);
  if (!entries.length) return null;
  const shown = all ? entries : entries.slice(0, 12);
  return (
    <div className="mt-4 divide-y divide-line/70 overflow-hidden rounded-tile ring-1 ring-line">
      {shown.map((e, i) => (
        <div key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-3">
          <Pill tone={TONE[e.type]}>{SYNC_ENTRY_LABEL[e.type]}</Pill>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm font-semibold [overflow-wrap:anywhere]">
              {e.code ? <span className="mr-1.5 font-mono text-meta text-muted">{e.code}</span> : null}
              {e.title}
            </p>
            <p className="text-meta text-muted [overflow-wrap:anywhere]">{e.detail}</p>
          </div>
        </div>
      ))}
      {entries.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="press min-h-11 w-full px-4 text-left text-sm font-semibold text-accent">
          Tampilkan {entries.length - shown.length} lainnya
        </button>
      )}
    </div>
  );
}

export function MatrixSyncCard() {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const state = useQuery({ queryKey: KEY, queryFn: () => api<MatrixState>("/matrix"), refetchInterval: 60_000 });
  const [preview, setPreview] = useState<SyncStatus | null>(null);

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api<{ settings: SyncSettings }>("/matrix", { method: "PUT", body: { enabled } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
  const run = useMutation({
    mutationFn: (dryRun: boolean) => api<{ status: SyncStatus }>("/matrix/run", { body: { dryRun } }),
    onSuccess: ({ status }) => {
      if (status.dryRun) setPreview(status);
      else {
        setPreview(null);
        void qc.invalidateQueries({ queryKey: KEY });
        void qc.invalidateQueries({ queryKey: ["requests"] });
        void qc.invalidateQueries({ queryKey: ["proker"] });
        void qc.invalidateQueries({ queryKey: ["bootstrap"] });
        toast("Sinkron selesai");
      }
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : "Sinkron gagal. Coba lagi.", "error"),
  });

  if (state.isPending) {
    return (
      <Card className="flex items-center gap-3 p-5">
        <Spinner /> <span className="text-sm text-muted">Memuat status sinkron</span>
      </Card>
    );
  }
  if (state.isError || !state.data) return null;
  const { settings, status, ready, serviceAccountEmail } = state.data;
  const busy = toggle.isPending || run.isPending;

  const onToggle = async (enabled: boolean) => {
    if (enabled) {
      const ok = await confirm({
        title: "Nyalakan sinkron otomatis?",
        body: "Mulai sekarang aplikasi juga menulis ke Content Matrix: request baru dari aplikasi dan perubahan status, desainer, dan link hasil. Sebaiknya lihat pratinjau dulu.",
        confirmLabel: "Ya, nyalakan",
      });
      if (!ok) return;
    }
    toggle.mutate(enabled, {
      onSuccess: () => toast(enabled ? "Sinkron otomatis menyala" : "Sinkron otomatis mati"),
      onError: (e) => toast(e instanceof ApiError ? e.message : "Gagal menyimpan. Coba lagi.", "error"),
    });
  };

  const onRun = async () => {
    const ok = await confirm({
      title: "Sinkronkan sekarang?",
      body: "Perubahan langsung ditulis ke Content Matrix dan ke aplikasi, termasuk perubahan besar yang dihentikan sinkron otomatis.",
      confirmLabel: "Ya, sinkronkan",
    });
    if (ok) run.mutate(false);
  };

  return (
    <Card className="p-5">
      <SectionTitle
        title="Sinkron dengan Content Matrix"
        action={<Switch checked={settings.enabled} onChange={(v) => void onToggle(v)} label="Otomatis" disabled={(!ready && !settings.enabled) || busy} />}
      />
      <p className="max-w-[68ch] text-sm text-muted">
        Request baru dan perubahan di matrix masuk ke aplikasi, dan sebaliknya. Saat aplikasi dipakai, sinkron berjalan sekitar sekali semenit, dan langsung setelah request diubah. Kalau kolom yang sama
        diubah di dua tempat sekaligus, isi matrix yang dipakai. Request yang barisnya dihapus dari matrix ikut dibatalkan. Sebaliknya, request yang dibatalkan di aplikasi barisnya dikosongkan dari matrix, dan ditambahkan lagi kalau request dibuka lagi.
      </p>

      {!ready && (
        <Notice tone="amber" className="mt-4" icon={<TriangleAlert className="size-4" />} title="Belum bisa sinkron">
          {serviceAccountEmail
            ? "Isi link Content Matrix di Pengaturan, bagian Organisasi, lalu simpan."
            : "Sinkron butuh service account Google (GOOGLE_SERVICE_ACCOUNT)."}
        </Notice>
      )}
      {serviceAccountEmail && (
        <div className="mt-4">
          <p className="text-meta text-muted">Service account ini harus jadi Editor di matrix:</p>
          <CopyField value={serviceAccountEmail} copied="E-mail service account disalin" className="mt-2" />
        </div>
      )}

      {status && (
        <div className="mt-4 space-y-3">
          <p className="text-sm">
            <span className="font-semibold">{status.title || "Content Matrix"}</span>
            <span className="text-muted">, terakhir {timeAgo(status.at)}. </span>
            {!status.error && !status.needsConfirm && <span className="text-muted">{summary(status)}</span>}
          </p>
          {status.error && (
            <Notice tone="coral" title="Sinkron terakhir gagal">
              {status.error}
            </Notice>
          )}
          {status.needsConfirm && (
            <Notice tone="amber" icon={<TriangleAlert className="size-4" />} title="Menunggu admin">
              {status.needsConfirm}
            </Notice>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" icon={<Eye className="size-4" />} loading={run.isPending && run.variables === true} disabled={!ready || busy} onClick={() => run.mutate(true)}>
          Lihat pratinjau
        </Button>
        <Button icon={<RefreshCw className="size-4" />} loading={run.isPending && run.variables === false} disabled={!ready || busy} onClick={() => void onRun()}>
          Sinkronkan sekarang
        </Button>
      </div>

      {preview && (
        <div className="mt-5">
          <p className="text-sm font-semibold">Pratinjau, belum ada yang ditulis</p>
          <p className="text-sm text-muted">
            {summary(preview)} {preview.writes ? `${preview.writes} sel matrix akan diisi.` : ""}
          </p>
          <Entries entries={preview.entries} />
        </div>
      )}
      {!preview && status && !status.dryRun && <Entries entries={status.entries} />}
    </Card>
  );
}
