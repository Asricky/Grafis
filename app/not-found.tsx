import Link from "next/link";
export default function NotFound() {
  return (
    <main className="empty-state">
      <h1>Halaman tidak tersedia</h1>
      <p>Request tidak ditemukan atau Anda tidak memiliki akses.</p>
      <Link className="button" href="/requests">
        Kembali ke request
      </Link>
    </main>
  );
}
