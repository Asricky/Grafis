"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { command } from "@/app/actions";
export default function DeleteDraft({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button
        className="danger"
        disabled={pending}
        onClick={() => {
          if (
            confirm(
              "Hapus draft pribadi ini? File yang tidak digunakan dalam riwayat akan dibersihkan.",
            )
          )
            start(async () => {
              const r = await command("delete_draft", {
                request_id: id,
                expected_version: version,
              });
              if (r.error) setError(r.error);
              else {
                if (r.warning) alert(r.warning);
                router.replace("/requests");
                router.refresh();
              }
            });
        }}
      >
        Hapus draft
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
