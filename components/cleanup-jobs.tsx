"use client";
import { useState, useTransition } from "react";
import { retryDraftCleanup } from "@/app/actions";
export default function CleanupJobs({
  jobs,
}: {
  jobs: { id: string; request_id: string; status: string; attempts: number }[];
}) {
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  return (
    <section className="form-section">
      <h2>Pembersihan file draft</h2>
      {jobs.length ? (
        jobs.map((j) => (
          <div className="admin-row inline-actions" key={j.id}>
            <span>
              {j.status} · percobaan {j.attempts}
            </span>
            <button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await retryDraftCleanup(j.request_id);
                  setMessage(r.error ?? "File draft telah dibersihkan.");
                })
              }
            >
              Coba pembersihan
            </button>
          </div>
        ))
      ) : (
        <p className="muted">Tidak ada pembersihan file tertunda.</p>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
