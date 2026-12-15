import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, ArrowRight, CircleCheck, MessageCircle, Plus, Send, Trash2 } from "lucide-react";
import { FORMAT_BY_CODE } from "../../shared/constants";
import { whatsappLink } from "../../shared/links";
import { blocking, type PolicyIssue } from "../../shared/policy";
import type { RequestItem } from "../../shared/types";
import { useSession } from "../app/session";
import { ApiError } from "../lib/api";
import { firstName, fmtDate } from "../lib/format";
import { useCreateRequest, useRequests } from "../lib/hooks";
import { revealFirstError } from "../lib/focus";
import { PageHeader } from "../components/PageHeader";
import {
  BriefSection,
  DetailSection,
  effectiveSlides,
  emptyForm,
  errorsForStep,
  firstStepWithError,
  KindSection,
  livePolicy,
  PolicyIssues,
  ReviewList,
  validate,
  type Errors,
  type FormState,
} from "../components/RequestForm";
import { useToast } from "../components/Toast";
import { Sheet } from "../components/Sheet";
import { Button, ButtonLink, buttonClass, Card, Checkbox, cx, IconButton, Notice } from "../components/ui";
import { FloatingBar } from "../components/FloatingBar";

const STEPS = ["Jenis", "Detail", "Brief", "Kirim"];

interface Draft {
  form: FormState;
  step: number;
  at: number;
}

/** True once the requester has typed something worth restoring. Picking a format alone is not. */
function hasContent(f: FormState): boolean {
  const filled = (v: string | undefined) => Boolean(v?.trim());
  return (
    [f.title, f.program, f.publishDate, f.scheduleNote, f.briefUrl, f.briefText, f.caption, f.assetsUrl, f.notes].some(filled) ||
    (f.slides ?? []).some((x) => filled(x.copy) || filled(x.notes) || filled(x.ref) || (x.photos?.length ?? 0) > 0) ||
    (f.references ?? []).some((r) => filled(r.url))
  );
}

function readDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    // Drafts older than 30 days are stale; a form nobody typed into is not a draft.
    if (!d?.form || Date.now() - d.at > 30 * 86_400_000 || !hasContent(d.form)) return null;
    return d;
  } catch {
    return null;
  }
}

/** Four segments that fill as you go. Steps you already passed are buttons back to them. */
function Stepper({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Langkah">
      {STEPS.map((label, i) => (
        <li key={label}>
          <button
            type="button"
            disabled={i >= step}
            onClick={() => onJump(i)}
            aria-current={i === step ? "step" : undefined}
            className="flex min-h-11 w-full flex-col justify-center text-left disabled:cursor-default"
          >
            <span className="block h-1.5 overflow-hidden rounded-full bg-line">
              <span
                className="block h-full origin-left rounded-full bg-orbit transition-transform duration-500 ease-[var(--ease-out-soft)]"
                style={{ transform: `scaleX(${i < step ? 1 : i === step ? 0.5 : 0})` }}
              />
            </span>
            <span className={cx("mt-2 flex items-center gap-1.5 text-label font-semibold", i === step ? "text-ink" : i < step ? "text-orbit-deep" : "text-muted")}>
              <span className="tabular">{i + 1}</span>
              <span className="truncate">{label}</span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Success({ item, onAnother }: { item: RequestItem; onAnother: () => void }) {
  const { me, team, settings } = useSession();
  const pic = team.find((t) => t.id === item.picId);
  const url = `${window.location.origin}/requests/${item.id}`;
  const text = `Halo Kak ${pic ? firstName(pic.name) : ""}, aku ${me.name} dari ${item.department}. Aku baru kirim request ${item.code}: "${item.title}", rencana tayang ${fmtDate(item.publishDate)}. Detailnya di ${url}`;
  const wa = pic?.phone ? whatsappLink(pic.phone, text) : null;
  return (
    <div className="mx-auto max-w-lg py-6 text-center animate-rise-in">
      <span className="mx-auto inline-flex size-20 items-center justify-center rounded-full bg-mint-soft text-mint animate-pop-in">
        <CircleCheck className="size-10" strokeWidth={1.8} />
      </span>
      <h1 className="mt-5 text-h1 font-bold">Request terkirim</h1>
      <p className="mt-2 text-body text-muted">
        {pic ? `${pic.name} (PIC konten ${item.department}) akan mengecek brief kamu.` : "PIC konten DCM akan mengecek brief kamu."} Status terbaru selalu ada di halaman request.
      </p>
      <Card className="mt-6 p-5 text-left">
        <p className="text-label font-semibold text-muted tabular">{item.code}</p>
        <p className="mt-1 text-title font-bold">{item.title}</p>
        <p className="mt-1 text-sm text-muted">
          {FORMAT_BY_CODE[item.format]?.label}, tayang {fmtDate(item.publishDate)}
        </p>
      </Card>
      <div className="mt-6 flex flex-col gap-2.5">
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg", true)}>
            <MessageCircle className="size-5" aria-hidden />
            Kabari PIC lewat WhatsApp
          </a>
        ) : settings.org.waGroupUrl ? (
          <a href={settings.org.waGroupUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg", true)}>
            <MessageCircle className="size-5" aria-hidden />
            Buka grup WhatsApp DCM
          </a>
        ) : null}
        <ButtonLink to={`/requests/${item.id}`} replace variant={wa || settings.org.waGroupUrl ? "secondary" : "primary"} size="lg" block>
          Lihat request
        </ButtonLink>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={onAnother}>
            Buat request lain
          </Button>
          <ButtonLink to="/" replace variant="ghost">
            Ke beranda
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

export default function NewRequest() {
  const { me, isAdmin, settings, departments, programs } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const formatParam = params.get("format") ?? undefined;
  const draftKey = `dcm:draft:${me.id}`;

  const [restored] = useState(() => (formatParam ? null : readDraft(draftKey)));
  const [form, setForm] = useState<FormState>(() => restored?.form ?? emptyForm(me, formatParam && FORMAT_BY_CODE[formatParam] ? formatParam : undefined));
  const [step, setStep] = useState(() => Math.min(restored?.step ?? 0, 3));
  const [errors, setErrors] = useState<Errors>({});
  const [ack, setAck] = useState(false);
  const [serverIssues, setServerIssues] = useState<PolicyIssue[] | null>(null);
  const [created, setCreated] = useState<RequestItem | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const stepEnter = useRef<string | undefined>(undefined);

  const create = useCreateRequest();
  const existing = useRequests(isAdmin ? "all" : "department", isAdmin || !!me.department);
  const issues = useMemo(() => livePolicy(form, { policy: settings.policy, existing: existing.data ?? [] }), [form, settings.policy, existing.data]);
  const shownIssues = serverIssues ?? issues;
  const blockers = isAdmin ? [] : blocking(shownIssues);
  const warnings = shownIssues.filter((i) => i.mode === "warn" || isAdmin);

  // Ref guard: StrictMode runs mount effects twice in development.
  const announced = useRef(false);
  useEffect(() => {
    if (!restored || announced.current) return;
    announced.current = true;
    toast("Draf terakhir dipulihkan", "info");
  }, [restored, toast]);

  // Keep a draft so a closed tab or a dropped connection does not lose the brief.
  useEffect(() => {
    if (created) return;
    const t = window.setTimeout(() => {
      try {
        if (hasContent(form)) localStorage.setItem(draftKey, JSON.stringify({ form, step, at: Date.now() } satisfies Draft));
        else localStorage.removeItem(draftKey);
      } catch {
        /* storage full or private mode */
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [form, step, draftKey, created]);

  const set = (patch: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setServerIssues(null);
    if (Object.keys(errors).length) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k.split(".")[0]! in patch))));
  };

  const goTo = (next: number) => {
    stepEnter.current = next < step ? "animate-slide-from-left" : "animate-slide-from-right";
    setStep(next);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
  };

  const next = () => {
    const errs = errorsForStep(validate(form), step);
    setErrors(errs);
    if (Object.keys(errs).length) {
      revealFirstError();
      return;
    }
    goTo(step + 1);
  };

  const submit = async () => {
    const errs = validate(form);
    if (Object.keys(errs).length) {
      setErrors(errs);
      setStep(firstStepWithError(errs));
      revealFirstError();
      return;
    }
    try {
      const item = await create.mutateAsync({ ...form, slidesCount: effectiveSlides(form), acknowledge: ack });
      localStorage.removeItem(draftKey);
      setCreated(item);
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (!(e instanceof ApiError)) return toast("Request belum terkirim. Coba lagi.", "error");
      if (e.data.issues) {
        setServerIssues(e.data.issues);
        setAck(false);
      } else if (e.data.fields) {
        setErrors(e.data.fields);
        setStep(firstStepWithError(e.data.fields));
        revealFirstError();
      }
      toast(e.message, "error");
    }
  };

  const reset = () => {
    localStorage.removeItem(draftKey);
    setForm(emptyForm(me));
    setErrors({});
    setAck(false);
    setServerIssues(null);
    setCreated(null);
    setStep(0);
  };

  if (created) {
    return (
      <Success
        item={created}
        onAnother={() => {
          reset();
          navigate("/requests/new", { replace: true });
        }}
      />
    );
  }

  const canSubmit = blockers.length === 0 && (warnings.length === 0 || ack);

  return (
    <div>
      <PageHeader
        back="/"
        title="Buat request"
        subtitle={`Langkah ${step + 1} dari 4: ${STEPS[step]}`}
        actions={
          (form.title || form.format) && (
            <IconButton
              label="Mulai dari awal"
              variant="glass"
              onClick={() => setConfirmReset(true)}
            >
              <Trash2 className="size-[18px]" />
            </IconButton>
          )
        }
      />
      <Stepper step={step} onJump={(i) => i < step && goTo(i)} />

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-8">
        <div key={step} className={cx("min-w-0", stepEnter.current)}>
          {step === 0 && <KindSection form={form} set={set} errors={errors} policy={settings.policy} />}
          {step === 1 && (
            <DetailSection
              form={form}
              set={set}
              errors={errors}
              policy={settings.policy}
              issues={issues}
              isAdmin={isAdmin}
              departments={departments}
              programs={programs}
            />
          )}
          {step === 2 && <BriefSection form={form} set={set} errors={errors} policy={settings.policy} templateUrl={settings.org.briefTemplateUrl} />}
          {step === 3 && (
            <div className="space-y-5">
              <Card className="px-5 py-2">
                <ReviewList form={form} />
              </Card>
              <PolicyIssues issues={shownIssues} isAdmin={isAdmin} />
              {warnings.length > 0 && blockers.length === 0 && (
                <Card className="p-4">
                  <Checkbox checked={ack} onChange={setAck}>
                    Aku sudah membaca catatan di atas dan tetap mau mengirim request ini.
                  </Checkbox>
                </Card>
              )}
              {blockers.length > 0 && (
                <Notice tone="slate">Ubah jadwal atau isi brief supaya sesuai aturan, lalu kirim lagi. Pertanyaan soal aturan bisa ke PIC konten DCM.</Notice>
              )}
            </div>
          )}
        </div>

        <aside className="hidden xl:block">
          <Card className="sticky top-8 p-5">
            <h2 className="text-title font-bold">Aturan request DCM</h2>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-meta text-ink-soft marker:text-line-strong">
              <li>Kirim brief paling lambat {settings.policy.leadWorkdays} hari kerja sebelum tayang.</li>
              <li>Feed maksimal {settings.policy.feedSlideCap} slide termasuk cover.</li>
              <li>
                Revisi maksimal {settings.policy.designRevisionCap} kali untuk desain dan {settings.policy.copyRevisionCap} kali untuk copywriting, paling lambat H-
                {settings.policy.revisionCutoffDays}.
              </li>
              <li>Live report dikabari paling lambat H-{settings.policy.liveNoticeDays}.</li>
              <li>Maksimal {settings.policy.weeklyCap} request konten per divisi setiap minggu.</li>
            </ul>
          </Card>
        </aside>
      </div>

      {/* Desktop shell padding is short; keep the last field clear of the floating bar. */}
      <div aria-hidden className="hidden h-16 lg:block" />
      <FloatingBar>
        {step > 0 ? (
          <Button variant="ghost" size="lg" icon={<ArrowLeft className="size-4" />} onClick={() => goTo(step - 1)}>
            Kembali
          </Button>
        ) : (
          <ButtonLink to="/" variant="ghost" size="lg">
            Batal
          </ButtonLink>
        )}
        {step < 3 ? (
          <Button size="lg" className="flex-1" iconRight={<ArrowRight className="size-4" />} onClick={next}>
            Lanjut
          </Button>
        ) : (
          <Button size="lg" className="flex-1" icon={<Send className="size-4" />} loading={create.isPending} disabled={!canSubmit} onClick={submit}>
            Kirim request
          </Button>
        )}
      </FloatingBar>

      <Sheet
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Mulai dari awal?"
        description="Semua isian di form ini akan dihapus, termasuk draf yang tersimpan."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>
              Lanjutkan isian
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmReset(false);
                reset();
              }}
            >
              Hapus isian
            </Button>
          </>
        }
      />
    </div>
  );
}
