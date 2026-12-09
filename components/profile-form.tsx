"use client";
import { useState } from "react";
import { passwordChange } from "@/app/actions";
export default function ProfileForm() {
  const [message, setMessage] = useState("");
  return (
    <form
      className="stack"
      action={async (f) => {
        const r = await passwordChange(f);
        setMessage(r.error ?? "Kata sandi diperbarui.");
      }}
    >
      <label>
        Kata sandi baru
        <input
          type="password"
          name="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </label>
      <button>Perbarui kata sandi</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
