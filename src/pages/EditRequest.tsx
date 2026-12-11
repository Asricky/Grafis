import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Lock, RefreshCw, Save } from "lucide-react";
import type { PolicyIssue } from "../../shared/policy";
import { useSession } from "../app/session";
import { ApiError } from "../lib/api";
import { useRequest, usePatchRequest, useRequests } from "../lib/hooks";
import { revealFirstError } from "../lib/focus";
import { PageHeader } from "../components/PageHeader";
import {
  BriefSection,
  DetailSection,
  effectiveSlides,
  formFromRequest,
  KindSection,
  livePolicy,
  PolicyIssues,
  validate,
  type Errors,
  type FormState,
} from "../components/RequestForm";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, Card, Checkbox, EmptyState, Notice, Skeleton } from "../components/ui";
import { FloatingBar } from "../components/FloatingBar";

export default function EditRequest() {
  const { id = "" } = useParams();
  const { isAdmin, settings, departments, programs } = useSession();
  const detail = useRequest(id);
  const patch = usePatchRequest(id);
  const navigate = useNavigate();
  const toast = useToast();
  const existing = useRequests(isAdmin ? "all" : "department");
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [ack, setAck] = useState(false);
  const [serverIssues, setServerIssues] = useState<PolicyIssue[] | null>(null);
  const [conflict, setConflict] = useState(false);

  const item = detail.data?.item;
  if (item && !form) setForm(formFromRequest(item));

  const issues = useMemo(
    () => (form ? livePolicy(form, { policy: settings.policy, existing: existing.data ?? [], excludeId: id }).filter((i) => i.rule !== "weekly") : []),
    [form, settings.policy, existing.data, id],
  );

  if (detail.isPending || (item && !form)) {
    return (
      <div>
        <PageHeader back={`/requests/${id}`} title="Ubah request" />
        <div className="mx-auto max-w-3xl space-y-5" aria-busy aria-label="Memuat request">
          <Skeleton className="h-6 w-40" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Skeleton className="h-[92px] rounded-card" />
            <Skeleton className="h-[92px] rounded-card" />
          </div>
          <Skeleton className="h-6 w-28" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[88px] rounded-tile" />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (!item || !form) {
    return (
      <div>
        <PageHeader back="/requests" title="Ubah request" />
        <Card>
          <EmptyState
            icon={<Lock className="size-6" />}
            title="Request tidak ditemukan"
            action={
              <ButtonLink to="/requests" variant="secondary">
                Ke daftar request
              </ButtonLink>
            }
          >
            Request ini mungkin sudah dihapus, atau bukan milik divisimu.
          </EmptyState>
        </Card>
      </div>
    );
  }
  if (!detail.data?.canEdit) {
    return (
      <div>
        <PageHeader back={`/requests/${id}`} title="Ubah request" />
        <Card>
          <EmptyState
            icon={<Lock className="size-6" />}
            title="Request ini tidak bisa diubah lagi"
            action={
              <ButtonLink to={`/requests/${id}?tab=riwayat`} replace variant="secondary">
                Tulis komentar
              </ButtonLink>
            }
          >
            Tim DCM sudah mulai mengerjakannya. Minta perubahan lewat komentar di halaman request.
          </EmptyState>
        </Card>
      </div>
    );
  }

  const set = (p: Partial<FormState>) => {
    setForm((f) => (f ? { ...f, ...p } : f));
    setServerIssues(null);
  };

  const shown = serverIssues ?? issues;
  const warnings = shown.filter((i) => i.mode === "warn" || isAdmin);
  const blockers = isAdmin ? [] : shown.filter((i) => i.mode === "block");

  const save = async () => {
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) {
      revealFirstError();
      return;
    }
    try {
      await patch.mutateAsync({ ...form, slidesCount: effectiveSlides(form), version: item.version, acknowledge: ack });
      toast("Perubahan disimpan");
      navigate(`/requests/${id}`, { replace: true });
    } catch (e) {
      if (!(e instanceof ApiError)) return toast("Perubahan belum tersimpan.", "error");
      if (e.status === 409) setConflict(true);
      if (e.data.issues) setServerIssues(e.data.issues);
      if (e.data.fields) setErrors(e.data.fields);
      if (e.message === "Tidak ada perubahan.") return navigate(`/requests/${id}`, { replace: true });
      toast(e.message, "error");
    }
  };

  return (
    <div>
      <PageHeader back={`/requests/${id}`} title="Ubah request" subtitle={`${item.code}, ${item.title}`} />
      <div className="mx-auto max-w-3xl space-y-8">
        {conflict && (
          <Notice tone="amber" title="Request ini baru saja berubah">
            <p>Muat ulang untuk melihat versi terbaru. Isian kamu di halaman ini akan diganti.</p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              icon={<RefreshCw className="size-4" />}
              onClick={async () => {
                const fresh = await detail.refetch();
                if (fresh.data) setForm(formFromRequest(fresh.data.item));
                setConflict(false);
              }}
            >
              Muat versi terbaru
            </Button>
          </Notice>
        )}
        <section>
          {/* The form labels its own parts (Jenis request, Format, Layanan), so this heading is for screen readers only. */}
          <h2 className="sr-only">Jenis dan format</h2>
          <KindSection form={form} set={set} errors={errors} policy={settings.policy} />
        </section>
        <section>
          <h2 className="title-block mb-3 border-t border-line pt-6">Detail dan jadwal</h2>
          <DetailSection form={form} set={set} errors={errors} policy={settings.policy} issues={issues} isAdmin={isAdmin} departments={departments} programs={programs} />
        </section>
        <section>
          <h2 className="title-block mb-3 border-t border-line pt-6">Brief</h2>
          <BriefSection form={form} set={set} errors={errors} policy={settings.policy} templateUrl={settings.org.briefTemplateUrl} />
        </section>
        {serverIssues && <PolicyIssues issues={serverIssues} isAdmin={isAdmin} />}
        {warnings.length > 0 && blockers.length === 0 && (
          <Card className="p-4">
            <Checkbox checked={ack} onChange={setAck}>
              Aku sudah membaca catatan aturan dan tetap mau menyimpan perubahan ini.
            </Checkbox>
          </Card>
        )}
      </div>

      {/* Desktop shell padding is short; keep the last field clear of the floating bar. */}
      <div aria-hidden className="hidden h-16 lg:block" />
      <FloatingBar>
        <ButtonLink to={`/requests/${id}`} replace variant="ghost" size="lg">
          Batal
        </ButtonLink>
        <Button
          size="lg"
          className="flex-1"
          icon={<Save className="size-4" />}
          loading={patch.isPending}
          disabled={blockers.length > 0 || (warnings.length > 0 && !ack)}
          onClick={save}
        >
          Simpan perubahan
        </Button>
      </FloatingBar>
    </div>
  );
}
