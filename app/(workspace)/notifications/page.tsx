import Link from "next/link";
import { db, requireProfile } from "@/lib/supabase";
import { markNotifications } from "@/app/actions";
import { dateLabel } from "@/lib/domain";
export default async function Notifications() {
  await requireProfile();
  const client = await db();
  const { data } = await client
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORKSPACE</span>
          <h1>Notifikasi</h1>
        </div>
        <form action={markNotifications}>
          <button>Tandai semua dibaca</button>
        </form>
      </div>
      <div className="notification-list">
        {data?.map((n) => (
          <Link
            className={
              n.read_at ? "notification-item" : "notification-item unread"
            }
            href={`/requests/${n.request_id}`}
            key={n.id}
          >
            <p>{n.message}</p>
            <time>{dateLabel(n.created_at)}</time>
          </Link>
        ))}
        {!data?.length && (
          <div className="empty-state">
            <h3>Semua sudah terbaca.</h3>
            <p>Update request akan muncul di sini.</p>
          </div>
        )}
      </div>
    </>
  );
}
