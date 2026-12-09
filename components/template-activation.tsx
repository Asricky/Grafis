"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { adminCommand } from "@/app/actions";
export default function TemplateActivation({
  id,
  active,
}: {
  id: string;
  active: boolean;
}) {
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="inline-actions">
      <span className="muted">
        {active ? "Aktif untuk draft baru" : "Nonaktif untuk draft baru"}
      </span>
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await adminCommand("template_active", {
              id,
              is_active: !active,
            });
            setMessage(r.error ?? "Status template diperbarui.");
            router.refresh();
          })
        }
      >
        {active ? "Nonaktifkan template" : "Aktifkan template"}
      </button>
      <span role="status">{message}</span>
    </div>
  );
}
