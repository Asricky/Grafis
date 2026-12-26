import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router";
import {
  BadgeCheck,
  Ban,
  CalendarClock,
  Check,
  ClipboardList,
  Copy,
  Download,
  Ellipsis,
  Link2,
  MessageCircle,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
  Upload,
  Users,
} from "lucide-react";
import { countLabel, formatLabel, SERVICE_LABEL, STATUS_INFO, TEAM_ROLE_LABEL } from "../../shared/constants";
import { todayWIB } from "../../shared/dates";
import { whatsappLink } from "../../shared/links";
import { photoUrl } from "../../shared/photos";
import { isEscalated, isOverdue } from "../../shared/policy";
import type { Activity, RequestItem } from "../../shared/types";
import { ACTION_SPEC, designersOf, isOwner, type Action } from "../../shared/workflow";
import { useSession } from "../app/session";
import { activityVerb } from "../lib/activity";
import { ApiError } from "../lib/api";
import { due, firstName, fmtDateLong, fmtDayMonth, fmtRange, fmtStamp, timeAgo } from "../lib/format";
import { useSwipe } from "../lib/gestures";
import { useComment, useRequest, useUsers } from "../lib/hooks";
import { ActionSheet, ManageSheet } from "../components/ActionSheet";
import { FloatingBar } from "../components/FloatingBar";
import { PageHeader } from "../components/PageHeader";
import { DatePoster, LinkCard, PhotoThumb } from "../components/RequestBits";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { ProductionTrack } from "../components/Track";
import { Avatar, Button, ButtonLink, buttonClass, Card, cx, EmptyState, IconButton, IconLink, InfoRow, Notice, Pill, Skeleton, StatusPill, Tabs } from "../components/ui";

type Icon = ComponentType<{ className?: string }>;

const TABS = ["ringkasan", "brief", "riwayat"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { ringkasan: "Ringkasan", brief: "Brief", riwayat: "Riwayat" };

function nextHint(req: RequestItem, owner: boolean, isAdmin: boolean): string {
  switch (req.status) {
    case "submitted":
      return isAdmin
        ? "Cek kelengkapan brief. Terima kalau lengkap, kembalikan dengan catatan kalau masih kurang."
        : "PIC konten DCM sedang membaca brief kamu. Selama status ini, brief masih bisa kamu ubah.";
    case "needs_brief":
      return owner ? "Lengkapi brief sesuai catatan PIC di Riwayat, lalu kirim ulang." : "Menunggu PJ melengkapi brief.";
    case "in_progress":
      return isAdmin ? "Kirim link hasil desain setelah selesai supaya PJ bisa mereview." : "Desainer DCM sedang mengerjakan request ini.";
    case "in_review":
      if (owner) return "Cek hasil desain. Setujui kalau sudah pas, atau minta revisi dengan catatan yang jelas.";
      return isAdmin
        ? "Menunggu PJ mereview. Kalau PJ sudah setuju atau minta revisi lewat WhatsApp, catat di sini."
        : "Menunggu PJ menyetujui hasil desain.";
    case "ready":
      return isAdmin ? "Unggah sesuai jadwal, lalu tempel link postingan." : "Desain disetujui. Tim sosmed DCM mengunggah sesuai jadwal.";
    default:
      return STATUS_INFO[req.status].hint;
  }
}

/**
 * The request's identity, in the shape of the card that opens from Home's schedule: the publish
 * date as a large poster, where it stands, the title, then the production track.
 */
function Header({ req }: { req: RequestItem }) {
  return (
    <section className="rounded-card bg-raised p-2 shadow-raised ring-1 ring-line animate-rise-in">
      <DatePoster date={req.publishDate} format={req.format} size="lg" />
      <div className="px-3 pt-4 pb-3 sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusPill status={req.status} full />
          <Pill tone="gray" className="tabular">
            {req.code}
          </Pill>
        </div>
        <h2 className="mt-2.5 text-h2 font-semibold [overflow-wrap:anywhere]">{req.title}</h2>
        <p className="mt-1 text-meta text-muted">
          {formatLabel(req.format)}, {req.department}
        </p>
        <div className="mt-5 border-t border-line pt-5">
          <ProductionTrack req={req} />
        </div>
      </div>
    </section>
  );
}

function NextStep({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cx("rounded-tile bg-ice p-4", className)}>
      <p className="text-sm font-semibold text-ink">Langkah berikutnya</p>
      <p className="mt-0.5 text-sm text-ink-soft">{text}</p>
    </div>
  );
}

function Details({ req }: { req: RequestItem }) {
  const rows: Array<[string, ReactNode]> = [
    [
      "Jadwal tayang",
      req.publishDate ? `${fmtRange(req.publishDate, req.publishEnd)}${req.publishTime ? `, ${req.publishTime.replace(":", ".")} WIB` : ""}` : "Belum dijadwalkan",
    ],
    ...(req.kind === "content" ? ([["Layanan", SERVICE_LABEL[req.service]]] as Array<[string, ReactNode]>) : []),
    ...(req.slidesCount ? ([["Jumlah", countLabel(req.format, req.slidesCount)]] as Array<[string, ReactNode]>) : []),
    ["Divisi", req.program ? `${req.department}, ${req.program}` : req.department],
    ["Dikirim", `${req.submittedAt ? fmtStamp(req.submittedAt) : "Tanpa tanggal"}${req.source === "import" ? ", impor Content Matrix" : req.source === "matrix" ? ", dari Content Matrix" : ""}`],
  ];
  if (req.scheduleNote) rows.push(["Catatan jadwal", req.scheduleNote]);
  return (
    <Card className="px-5 py-1">
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 py-3">
            <dt className="shrink-0 text-meta text-muted">{k}</dt>
            <dd className="min-w-0 text-right text-sm font-semibold break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

const ACTION_ICON: Record<Action, Icon> = {
  accept: Check,
  return_brief: Undo2,
  reject: Ban,
  deliver: Upload,
  approve: BadgeCheck,
  request_revision: RotateCcw,
  publish: Check,
  resubmit: Send,
  cancel: Ban,
  reopen: RefreshCw,
};

function activityLook(a: Activity): { icon: Icon; tone: string } {
  switch (a.type) {
    case "created":
    case "imported":
      return { icon: Send, tone: "bg-ice text-orbit-deep" };
    case "edited":
      return { icon: Pencil, tone: "bg-gray-soft text-ink-soft" };
    case "assigned":
      return { icon: Users, tone: "bg-ice text-orbit-deep" };
    case "delivered":
      return { icon: Upload, tone: "bg-teal-soft text-teal" };
    case "published":
      return { icon: BadgeCheck, tone: "bg-mint-soft text-mint" };
    case "revision":
      return { icon: RotateCcw, tone: "bg-amber-soft text-amber" };
    default:
      if (a.toStatus === "rejected" || a.toStatus === "cancelled") return { icon: Ban, tone: "bg-coral-soft text-coral" };
      if (a.toStatus === "needs_brief") return { icon: Undo2, tone: "bg-amber-soft text-amber" };
      if (a.toStatus === "done" || a.toStatus === "ready") return { icon: Check, tone: "bg-mint-soft text-mint" };
      return { icon: RefreshCw, tone: "bg-ice text-orbit-deep" };
  }
}

function ActivityMark({ a }: { a: Activity }) {
  if (a.type === "comment") return <Avatar name={a.actorName} size={32} />;
  const { icon: I, tone } = activityLook(a);
  return (
    <span className={cx("inline-flex size-8 shrink-0 items-center justify-center rounded-full ring-2 ring-surface", tone)}>
      <I className="size-4" aria-hidden />
    </span>
  );
}

function History({ req, activity, canComment }: { req: RequestItem; activity: Activity[]; canComment: boolean }) {
  const comment = useComment(req.id);
  const toast = useToast();
  const [text, setText] = useState("");
  return (
    <Card className="p-5">
      <ol className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-line">
        {activity.map((a) => (
          <li key={a.id} className="relative flex gap-3">
            <ActivityMark a={a} />
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-sm text-ink-soft">
                <span className="font-semibold text-ink">{a.actorName}</span> {activityVerb(a)}
                {a.meta.round ? ` (ke-${a.meta.round})` : ""}
              </p>
              {a.message && (
                <p className={cx("mt-1.5 rounded-tile px-3.5 py-2.5 text-sm whitespace-pre-wrap text-ink", a.type === "comment" ? "bg-mist" : "bg-amber-soft")}>{a.message}</p>
              )}
              {a.meta.assigned && <p className="mt-1 text-meta text-muted">Tim: {a.meta.assigned}</p>}
              {a.meta.warning && <p className="mt-1 text-meta text-amber">{a.meta.warning}</p>}
              <time dateTime={a.at} title={fmtStamp(a.at)} className="mt-1 block text-label text-muted">
                {timeAgo(a.at)}
              </time>
            </div>
          </li>
        ))}
      </ol>
      {canComment && (
        <form
          className="mt-6 flex items-end gap-2 border-t border-line pt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            try {
              await comment.mutateAsync(text.trim());
              setText("");
            } catch (err) {
              toast((err as Error).message, "error");
            }
          }}
        >
          <label className="sr-only" htmlFor="comment">
            Tulis komentar
          </label>
          <textarea
            id="comment"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Tulis komentar untuk tim"
            className="max-h-40 min-h-12 min-w-0 flex-1 resize-none rounded-tile bg-mist px-4 py-3 text-base ring-1 ring-line outline-none [field-sizing:content] placeholder:text-muted focus:ring-2 focus:ring-orbit"
          />
          <IconButton type="submit" label="Kirim komentar" variant="primary" size={48} disabled={!text.trim() || comment.isPending}>
            <Send className="size-[18px]" />
          </IconButton>
        </form>
      )}
    </Card>
  );
}

function Person({ role, name, phone, message }: { role: string; name: string; phone?: string; message: string }) {
  const wa = phone ? whatsappLink(phone, message) : null;
  return (
    <li className="flex items-center gap-3">
      <Avatar name={name || "?"} size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-label text-muted">{role}</p>
        <p className={cx("truncate text-sm font-semibold", !name && "text-muted")}>{name || "Belum ada"}</p>
      </div>
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp ${name}`}
          title={`WhatsApp ${name}`}
          className="press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-mint-soft text-mint hover:bg-mint/15"
        >
          <MessageCircle className="size-[18px]" />
        </a>
      )}
    </li>
  );
}

function TeamCard({
  req,
  phoneOf,
  requesterPhone,
  isAdmin,
  meName,
  url,
}: {
  req: RequestItem;
  phoneOf: (id: string) => string | undefined;
  requesterPhone?: string;
  isAdmin: boolean;
  meName: string;
  url: string;
}) {
  const ask = (name: string) => `Halo ${firstName(name)}, soal request ${req.code}: "${req.title}". ${url}`;
  const designers = designersOf(req);
  return (
    <Card className="p-5">
      <h3 className="mb-4 text-title font-bold">Tim request ini</h3>
      <ul className="space-y-4">
        <Person
          role={`PJ, ${req.department}`}
          name={req.requesterName}
          phone={isAdmin ? requesterPhone : undefined}
          message={`Halo ${firstName(req.requesterName)}, ini ${firstName(meName)} dari DCM soal request ${req.code}: "${req.title}". ${url}`}
        />
        <Person role={TEAM_ROLE_LABEL.pic} name={req.picName} phone={phoneOf(req.picId)} message={ask(req.picName)} />
        {req.service === "design" &&
          (designers.length ? (
            designers.map((d, i) => (
              <Person key={d.id || d.name} role={designers.length > 1 ? `${TEAM_ROLE_LABEL.design} ${i + 1}` : TEAM_ROLE_LABEL.design} name={d.name} phone={isAdmin && d.id ? phoneOf(d.id) : undefined} message={ask(d.name)} />
            ))
          ) : (
            <Person role={TEAM_ROLE_LABEL.design} name="" message="" />
          ))}
        {req.kind === "content" && <Person role={TEAM_ROLE_LABEL.social} name={req.socialName} phone={isAdmin ? phoneOf(req.socialId) : undefined} message={ask(req.socialName)} />}
      </ul>
    </Card>
  );
}

function DetailSkeleton() {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8" aria-busy aria-label="Memuat request">
      <div className="min-w-0 space-y-5">
        <div className="rounded-card bg-raised p-2 ring-1 ring-line">
          <Skeleton className="h-40 w-full rounded-[24px]" />
          <div className="px-3 pt-4 pb-3">
            <div className="flex gap-1.5">
              <Skeleton className="h-6 w-28 rounded-tag" />
              <Skeleton className="h-6 w-16 rounded-tag" />
            </div>
            <Skeleton className="mt-3 h-6 w-3/4" />
            <Skeleton className="mt-2 h-3 w-1/3" />
            <Skeleton className="mt-8 h-1 w-full" />
          </div>
        </div>
        <Skeleton className="h-[68px] w-full rounded-card" />
        <Skeleton className="h-[52px] w-full rounded-full" />
        <Skeleton className="h-40 w-full rounded-card" />
      </div>
      <div className="hidden space-y-4 lg:block">
        <Skeleton className="h-48 w-full rounded-card" />
        <Skeleton className="h-56 w-full rounded-card" />
      </div>
    </div>
  );
}

export default function RequestDetail() {
  const { id = "" } = useParams();
  const { me, isAdmin, team, settings } = useSession();
  const query = useRequest(id);
  const users = useUsers(isAdmin);
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [action, setAction] = useState<Action | null>(null);
  const [manage, setManage] = useState<"team" | "status" | null>(null);
  const [more, setMore] = useState(false);
  const today = todayWIB();

  const asked = params.get("tab");
  const tab: Tab = (TABS as readonly string[]).includes(asked ?? "") ? (asked as Tab) : "ringkasan";
  // The panel slides in from the side of the tab you picked; the first paint does not slide.
  const nav = useRef<{ tab: Tab; enter?: string }>({ tab });
  if (nav.current.tab !== tab) {
    nav.current = { tab, enter: TABS.indexOf(tab) > TABS.indexOf(nav.current.tab) ? "animate-slide-from-right" : "animate-slide-from-left" };
  }
  const enterFrom = nav.current.enter;
  const setTab = (t: Tab) => {
    if (t === tab) return;
    const next = new URLSearchParams(params);
    if (t === "ringkasan") next.delete("tab");
    else next.set("tab", t);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const step = (by: number) => {
    const i = TABS.indexOf(tab) + by;
    if (i >= 0 && i < TABS.length) setTab(TABS[i]);
  };
  const swipe = useSwipe({ onLeft: () => step(1), onRight: () => step(-1) });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/requests/${id}`);
      toast("Link request disalin");
    } catch {
      toast("Salin manual dari address bar.", "info");
    }
  };

  const header = (canEdit = false) => (
    <PageHeader
      title="Detail request"
      back="/requests"
      actions={
        <>
          <IconButton label="Salin link" variant="glass" onClick={copyLink}>
            <Copy className="size-[18px]" />
          </IconButton>
          {canEdit && (
            <IconLink to={`/requests/${id}/edit`} label="Ubah request" variant="glass">
              <Pencil className="size-[18px]" />
            </IconLink>
          )}
        </>
      }
    />
  );

  if (query.isPending) {
    return (
      <div>
        {header()}
        <DetailSkeleton />
      </div>
    );
  }
  if (query.isError || !query.data) {
    const missing = query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 403);
    return (
      <div>
        {header()}
        <Card>
          <EmptyState
            icon={<ClipboardList className="size-6" />}
            title={missing ? "Request tidak ditemukan" : "Request belum bisa dimuat"}
            action={
              missing ? (
                <ButtonLink to="/requests" variant="secondary">
                  Ke daftar request
                </ButtonLink>
              ) : (
                <Button variant="secondary" onClick={() => query.refetch()} loading={query.isFetching}>
                  Coba lagi
                </Button>
              )
            }
          >
            {missing ? "Request ini mungkin sudah dihapus, atau bukan milik divisimu." : "Periksa koneksi kamu, lalu coba lagi."}
          </EmptyState>
        </Card>
      </div>
    );
  }

  const { item: req, activity, actions, canEdit, canComment } = query.data;
  const owner = isOwner(req, me);
  const url = `${window.location.origin}/requests/${req.id}`;
  const info = STATUS_INFO[req.status];
  const primary = actions.find((a) => ACTION_SPEC[a].tone === "primary");
  const secondary = actions.filter((a) => a !== primary);
  const phoneOf = (uid: string) => team.find((t) => t.id === uid)?.phone;
  const requesterPhone = users.data?.find((u) => u.id === req.requesterId)?.phone;
  const pic = team.find((t) => t.id === req.picId);
  const contact = isAdmin
    ? requesterPhone && whatsappLink(requesterPhone, `Halo ${firstName(req.requesterName)}, ini ${firstName(me.name)} dari DCM soal request ${req.code}: "${req.title}". ${url}`)
    : pic?.phone && whatsappLink(pic.phone, `Halo Kak ${firstName(pic.name)}, aku mau tanya soal request ${req.code}: "${req.title}". ${url}`);
  const contactLabel = isAdmin ? "WhatsApp PJ" : "WhatsApp PIC";
  const escalated = isEscalated(req, today, settings.policy);
  const overdue = isOverdue(req, today);
  const late = !info.final && !!req.publishDate && req.publishDate < today;
  const hint = nextHint(req, owner, isAdmin);

  const moreItems: Array<{ key: string; label: string; icon: ReactNode; onClick: () => void; danger?: boolean }> = [
    ...secondary.map((a) => {
      const I = ACTION_ICON[a];
      return { key: a, label: ACTION_SPEC[a].label, icon: <I className="size-4" />, onClick: () => setAction(a), danger: ACTION_SPEC[a].tone === "danger" };
    }),
    ...(isAdmin
      ? [
          { key: "team", label: "Atur tim", icon: <Users className="size-4" />, onClick: () => setManage("team") },
          { key: "status", label: "Ubah status manual", icon: <SlidersHorizontal className="size-4" />, onClick: () => setManage("status") },
        ]
      : []),
  ];

  const figures = [
    { label: "Tayang", value: req.publishDate ? fmtDayMonth(req.publishDate) : "Belum ada" },
    {
      label: "Sisa waktu",
      value: info.final ? (req.status === "done" ? "Selesai" : "Ditutup") : req.publishDate ? due(req.publishDate, today) : "Belum ada",
      tone: late ? "text-amber" : undefined,
    },
    req.service === "design"
      ? { label: "Revisi desain", value: `${req.designRevisions} dari ${settings.policy.designRevisionCap}` }
      : { label: "Jam tayang", value: req.publishTime ? req.publishTime.replace(":", ".") : "Bebas" },
  ];

  return (
    <div>
      {header(canEdit)}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="min-w-0 space-y-5">
          <Header req={req} />
          <InfoRow items={figures} />

          <Tabs
            label="Bagian request"
            idBase="req"
            value={tab}
            onChange={setTab}
            options={TABS.map((t) => ({ value: t, label: TAB_LABEL[t] }))}
          />

          <div
            key={tab}
            id="req-panel"
            role="tabpanel"
            aria-labelledby={`req-tab-${tab}`}
            className={cx("touch-pan-y space-y-5", enterFrom)}
            {...swipe}
          >
            {tab === "ringkasan" && (
              <>
                <NextStep text={hint} className="lg:hidden" />

                {escalated && (
                  <Notice tone="coral" icon={<TriangleAlert className="size-4" />} title={`Lewat H+${settings.policy.escalationDays} tanpa respons`}>
                    Brief ini belum dicek sejak {fmtDateLong(req.statusAt.slice(0, 10) || req.submittedAt.slice(0, 10))}.
                  </Notice>
                )}
                {overdue && (
                  <Notice tone="amber" icon={<CalendarClock className="size-4" />} title="Jadwal tayang sudah lewat">
                    Ubah jadwal atau tutup request ini supaya kalender tetap akurat.
                  </Notice>
                )}
                {req.policyFlags.length > 0 && (
                  <Notice tone="amber" icon={<TriangleAlert className="size-4" />} title="Catatan aturan saat request dikirim">
                    <ul className="list-disc space-y-1 pl-4">
                      {req.policyFlags.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </Notice>
                )}

                {(req.resultUrl || req.postUrl) && (
                  <Card className="space-y-3 p-5">
                    <h3 className="text-title font-bold">{req.postUrl ? "Hasil dan postingan" : "Hasil desain"}</h3>
                    {req.resultUrl && <LinkCard url={req.resultUrl} title="Hasil desain" />}
                    {req.resultNote && <p className="rounded-tile bg-mist px-4 py-3 text-sm whitespace-pre-wrap">{req.resultNote}</p>}
                    {req.postUrl && <LinkCard url={req.postUrl} title="Postingan" previewable={false} />}
                    {req.service === "design" && (
                      <p className="text-meta text-muted">
                        Revisi copywriting {req.copyRevisions} dari {settings.policy.copyRevisionCap}
                      </p>
                    )}
                  </Card>
                )}

                <Details req={req} />
                <div className="lg:hidden">
                  <TeamCard req={req} phoneOf={phoneOf} requesterPhone={requesterPhone} isAdmin={isAdmin} meName={me.name} url={url} />
                </div>
              </>
            )}

            {tab === "brief" && (
              <>
                <Card className="space-y-4 p-5">
                  <h3 className="text-title font-bold">{req.service === "upload_only" ? "Materi" : "Brief"}</h3>
                  {req.briefUrl && <LinkCard url={req.briefUrl} title={req.service === "upload_only" ? "Materi desain" : "Dokumen brief"} />}
                  {req.slides.length > 0 && (
                    <ol className="space-y-3">
                      {req.slides.map((s, i) => (
                        <li key={i} className="rounded-tile bg-mist p-4">
                          <p className="text-label font-semibold text-muted">
                            Bagian {i + 1}
                            {i === 0 && req.kind === "content" && req.slides.length > 1 ? ", cover" : ""}
                          </p>
                          {s.copy && <p className="mt-1.5 text-sm whitespace-pre-wrap">{s.copy}</p>}
                          {s.notes && <p className="mt-2 text-meta whitespace-pre-wrap text-ink-soft">Visual: {s.notes}</p>}
                          {s.photos?.length ? (
                            <ul aria-label={`Foto bagian ${i + 1}`} className="mt-3 grid grid-cols-3 gap-2 sm:max-w-sm">
                              {s.photos.map((p) => (
                                <li key={p.id} className="relative aspect-square overflow-hidden rounded-tile bg-surface ring-1 ring-line">
                                  <a href={photoUrl(p.id)} target="_blank" rel="noopener noreferrer" aria-label={`Buka foto ${p.name}`} className="block size-full">
                                    <PhotoThumb photo={p} />
                                  </a>
                                  <a
                                    href={photoUrl(p.id, { download: true })}
                                    download={p.name}
                                    aria-label={`Unduh foto ${p.name}`}
                                    className="press absolute right-1.5 bottom-1.5 inline-flex size-8 items-center justify-center rounded-full bg-raised text-ink ring-1 ring-line after:absolute after:-inset-1.5 after:content-[''] hover:text-orbit-deep"
                                  >
                                    <Download className="size-4" aria-hidden />
                                  </a>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {s.ref && (
                            <a
                              href={s.ref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="press relative mt-1 -ml-2 inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-meta font-semibold text-orbit-deep after:absolute after:-inset-1 after:content-[''] hover:bg-ice"
                            >
                              <Link2 className="size-3.5" aria-hidden />
                              Buka referensi
                            </a>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                  {req.briefText && (
                    <div>
                      <h4 className="text-sm font-bold">Arahan desain</h4>
                      <p className="mt-1 text-sm whitespace-pre-wrap text-ink-soft">{req.briefText}</p>
                    </div>
                  )}
                  {req.caption && (
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h4 className="text-sm font-bold">Caption</h4>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Copy className="size-3.5" aria-hidden />}
                          onClick={async () => {
                            await navigator.clipboard.writeText(req.caption).catch(() => undefined);
                            toast("Caption disalin");
                          }}
                        >
                          Salin
                        </Button>
                      </div>
                      <p className="mt-1 rounded-tile bg-mist px-4 py-3 text-sm whitespace-pre-wrap">{req.caption}</p>
                    </div>
                  )}
                  {!req.briefUrl && !req.slides.length && !req.briefText && <p className="text-sm text-muted">Brief belum diisi.</p>}
                </Card>

                {(req.assetsUrl || req.references.length > 0 || req.notes) && (
                  <Card className="space-y-3 p-5">
                    <h3 className="text-title font-bold">Aset dan referensi</h3>
                    {req.assetsUrl && <LinkCard url={req.assetsUrl} title="Folder aset" />}
                    {req.references.map((r, i) => (
                      <LinkCard key={i} url={r.url} title={r.label || `Referensi ${i + 1}`} previewable={false} />
                    ))}
                    {req.notes && <p className="rounded-tile bg-mist px-4 py-3 text-sm whitespace-pre-wrap">{req.notes}</p>}
                  </Card>
                )}
              </>
            )}

            {tab === "riwayat" && <History req={req} activity={activity} canComment={canComment} />}
          </div>
        </div>

        <aside className="hidden min-w-0 lg:block">
          <div className="sticky top-8 space-y-4">
            <Card className="space-y-4 p-5">
              <NextStep text={hint} />
              {(primary || moreItems.length > 0 || contact) && (
                <div className="flex flex-col gap-2">
                  {primary && (
                    <Button size="lg" block onClick={() => setAction(primary)}>
                      {ACTION_SPEC[primary].label}
                    </Button>
                  )}
                  {moreItems.map((m) => (
                    <Button key={m.key} variant={m.danger ? "danger" : "secondary"} block onClick={m.onClick}>
                      {m.label}
                    </Button>
                  ))}
                  {contact && (
                    <a href={contact} target="_blank" rel="noopener noreferrer" className={buttonClass("soft", "md", true)}>
                      <MessageCircle className="size-4" aria-hidden />
                      {contactLabel}
                    </a>
                  )}
                </div>
              )}
            </Card>
            <TeamCard req={req} phoneOf={phoneOf} requesterPhone={requesterPhone} isAdmin={isAdmin} meName={me.name} url={url} />
          </div>
        </aside>
      </div>

      {/* Phone action bar, after the reference's "Apply" bar: one main button, round extras beside it. */}
      <FloatingBar width={560} hideFromLg>
        {primary ? (
          <Button size="lg" className="min-w-0 flex-1" onClick={() => setAction(primary)}>
            {ACTION_SPEC[primary].label}
          </Button>
        ) : canEdit ? (
          <ButtonLink to={`/requests/${req.id}/edit`} variant="secondary" size="lg" className="min-w-0 flex-1" icon={<Pencil className="size-4" />}>
            Ubah request
          </ButtonLink>
        ) : (
          <p className="min-w-0 flex-1 px-2 text-sm">
            <span className="block text-label text-muted">Status</span>
            <span className="block truncate font-semibold">{info.label}</span>
          </p>
        )}
        {contact && (
          <a
            href={contact}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={contactLabel}
            title={contactLabel}
            className="press inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-mint-soft text-mint hover:bg-mint/15"
          >
            <MessageCircle className="size-5" />
          </a>
        )}
        {moreItems.length > 0 && (
          <IconButton label="Tindakan lain" size={48} onClick={() => setMore(true)}>
            <Ellipsis className="size-5" />
          </IconButton>
        )}
      </FloatingBar>

      <Sheet open={more} onClose={() => setMore(false)} title="Tindakan lain">
        <ul className="-mx-2 space-y-1">
          {moreItems.map((m) => (
            <li key={m.key}>
              <button
                type="button"
                onClick={() => {
                  setMore(false);
                  m.onClick();
                }}
                className={cx(
                  "press flex min-h-14 w-full items-center gap-3 rounded-tile px-2 text-left text-body font-semibold transition-colors duration-200 hover:bg-surface-hover",
                  m.danger ? "text-coral" : "text-ink",
                )}
              >
                <span className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-full", m.danger ? "bg-coral-soft" : "bg-gray-soft text-ink-soft")}>{m.icon}</span>
                {m.label}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <ActionSheet action={action} req={req} onClose={() => setAction(null)} onReload={() => void query.refetch()} />
      {isAdmin && <ManageSheet mode={manage} req={req} onClose={() => setManage(null)} />}
    </div>
  );
}
