"use client";
import { useState, useTransition } from "react";
import { login } from "@/app/actions";
import { LoaderCircle, Eye, EyeOff } from "lucide-react";
export default function LoginForm({ enabled }: { enabled: boolean }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [show, setShow] = useState(false);
  return (
    <form
      action={(form) =>
        start(async () => {
          try {
            const result = await login(form);
            if (result?.error) setError(result.error);
          } catch {
            setError("Layanan login belum dapat dihubungi.");
          }
        })
      }
      className="stack"
    >
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          placeholder="nama@organisasi.id"
          disabled={!enabled}
        />
      </label>
      <label>
        Kata sandi
        <div className="password-field">
          <input
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            disabled={!enabled}
          />
          <button
            type="button"
            className="icon-button"
            aria-label={
              show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
            }
            onClick={() => setShow(!show)}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </label>
      {!enabled && (
        <p className="notice">
          Layanan login belum dikonfigurasi. Administrator perlu menghubungkan
          Supabase sesuai panduan setup.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary" disabled={pending || !enabled}>
        {pending ? <LoaderCircle className="spin" size={18} /> : null}Masuk ke
        workspace
      </button>
    </form>
  );
}
