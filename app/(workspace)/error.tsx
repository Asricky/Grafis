"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="empty-state">
      <h1>Data belum dapat dimuat</h1>
      <p>Coba kembali dalam beberapa saat.</p>
      <button onClick={reset}>Coba lagi</button>
    </section>
  );
}
