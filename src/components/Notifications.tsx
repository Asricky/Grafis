import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { Bell, BellRing, RefreshCw } from "lucide-react";
import type { ActivityFeedItem } from "../../shared/types";
import { useSession } from "../app/session";
import { activityVerb } from "../lib/activity";
import { timeAgo } from "../lib/format";
import { useRecentActivity } from "../lib/hooks";
import { Sheet } from "./Sheet";
import { Avatar, Button, cx, EmptyState, Skeleton } from "./ui";

// When the user last opened the list, per account. A tiny external store keeps every bell
// on the page (top bar on phones, desktop bar) in step, and other tabs via `storage` events.
const seenKey = (userId: string) => `dcm:seen:${userId}`;
const listeners = new Set<() => void>();

function readSeen(userId: string): string {
  try {
    return localStorage.getItem(seenKey(userId)) ?? "";
  } catch {
    return "";
  }
}

function writeSeen(userId: string, at: string) {
  try {
    localStorage.setItem(seenKey(userId), at);
  } catch {
    /* private mode: the dot just stays */
  }
  listeners.forEach((l) => l());
}

function useSeen(userId: string): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => {
        if (e.key === seenKey(userId)) l();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    () => readSeen(userId),
    () => "",
  );
}

function FeedRow({ a, fresh, onPick }: { a: ActivityFeedItem; fresh: boolean; onPick: () => void }) {
  return (
    <li>
      <Link
        to={`/requests/${a.requestId}${a.type === "comment" ? "?tab=riwayat" : ""}`}
        viewTransition
        onClick={onPick}
        className={cx("press flex gap-3 rounded-tile p-3 transition-colors hover:bg-surface-hover", fresh && "bg-ice/60 hover:bg-ice")}
      >
        <Avatar name={a.actorName || "DCM"} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-ink-soft">
            <span className="font-semibold text-ink">{a.actorName || "Sistem"}</span> {activityVerb(a)}
          </span>
          <span className="block truncate text-sm font-semibold text-orbit-deep">{a.requestTitle || a.requestCode || "Buka request"}</span>
          {a.type === "comment" && a.message && <span className="mt-0.5 line-clamp-2 block text-meta text-ink-soft">&ldquo;{a.message}&rdquo;</span>}
          <span className="mt-0.5 block text-label text-muted">{timeAgo(a.at)}</span>
        </span>
      </Link>
    </li>
  );
}

function FeedSkeleton() {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex gap-3 p-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2 pt-1">
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** The bell in the header. Its dot counts news from other people since you last opened the list. */
export function NotificationBell({ className }: { className?: string }) {
  const { me } = useSession();
  const feed = useRecentActivity();
  const seen = useSeen(me.id);
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState("");
  const uid = useId();

  const items = (feed.data ?? []).filter((a) => a.actorId !== me.id);
  const newest = items[0]?.at ?? "";
  const unread = seen ? items.filter((a) => a.at > seen).length : 0;

  // First visit on this device: everything before now counts as read.
  useEffect(() => {
    if (!seen && feed.data) writeSeen(me.id, newest || new Date().toISOString());
  }, [seen, feed.data, newest, me.id]);

  const show = () => {
    setOpenedAt(seen);
    setOpen(true);
    if (newest && newest > seen) writeSeen(me.id, newest);
  };

  const fresh = items.filter((a) => openedAt && a.at > openedAt);
  const older = items.filter((a) => !openedAt || a.at <= openedAt);

  return (
    <>
      <button
        type="button"
        onClick={show}
        data-tour="bell"
        aria-label={unread ? `Notifikasi, ${unread} baru` : "Notifikasi"}
        title="Notifikasi"
        className={cx(
          // The reference's white round button; new activity adds a red dot with the count.
          "press relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-chip text-on-chip ring-1 ring-black/5 hover:bg-chip/85",
          className,
        )}
      >
        {unread ? <BellRing className="size-5" aria-hidden /> : <Bell className="size-5" aria-hidden />}
        {unread > 0 && (
          <span
            className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-alert px-1 font-mono text-label font-medium text-white tabular ring-2 ring-mist animate-dot-in"
            aria-hidden
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Notifikasi" description="Kabar terbaru dari request yang bisa kamu lihat.">
        {feed.isPending ? (
          <FeedSkeleton />
        ) : feed.isError ? (
          <EmptyState
            icon={<RefreshCw className="size-6" />}
            title="Notifikasi belum bisa dimuat"
            action={
              <Button variant="secondary" onClick={() => void feed.refetch()} loading={feed.isFetching}>
                Coba lagi
              </Button>
            }
          >
            Periksa koneksi kamu, lalu coba lagi.
          </EmptyState>
        ) : items.length === 0 ? (
          <EmptyState icon={<Bell className="size-6" />} title="Belum ada kabar">
            Kabar soal request kamu muncul di sini: brief diterima, desain siap direview, konten sudah tayang.
          </EmptyState>
        ) : (
          <div className="-mx-2 space-y-4">
            {fresh.length > 0 && (
              <section aria-labelledby={`${uid}-new`}>
                <h3 id={`${uid}-new`} className="px-2 pb-1 text-meta font-semibold text-muted">
                  Baru
                </h3>
                <ol className="space-y-1">
                  {fresh.map((a) => (
                    <FeedRow key={a.id} a={a} fresh onPick={() => setOpen(false)} />
                  ))}
                </ol>
              </section>
            )}
            {older.length > 0 && (
              <section aria-labelledby={fresh.length > 0 ? `${uid}-old` : undefined}>
                {fresh.length > 0 && (
                  <h3 id={`${uid}-old`} className="px-2 pb-1 text-meta font-semibold text-muted">
                    Sebelumnya
                  </h3>
                )}
                <ol className="space-y-1">
                  {older.map((a) => (
                    <FeedRow key={a.id} a={a} fresh={false} onPick={() => setOpen(false)} />
                  ))}
                </ol>
              </section>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
