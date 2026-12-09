import { configured } from "@/lib/supabase";
import LoginForm from "@/components/login-form";
import Link from "next/link";
export default function Login() {
  return (
    <main className="login-page">
      <section className="login-story">
        <Link href="/" className="wordmark">
          GRAFIS<span>.</span>
        </Link>
        <img
          className="login-mascot"
          src="/brand/eskalasi-mascot.webp"
          width={1254}
          height={1254}
          alt="Maskot Eskalasi"
        />
        <div className="cabinet-lockup">
          <img
            src="/brand/eskalasi-logo.webp"
            width={52}
            height={52}
            alt="Kabinet Eskalasi"
          />
          <p>
            GenBI Telkom University
            <br />
            <strong>Eskalasi Edition</strong>
          </p>
        </div>
      </section>
      <section className="login-panel">
        <div className="login-form">
          <div className="mobile-brand wordmark">
            GRAFIS<span>.</span>
          </div>
          <h1>Masuk ke GRAFIS</h1>
          <p className="muted">Masuk dengan akun yang telah diundang.</p>
          <LoginForm enabled={configured()} />
          <p className="login-foot">
            Belum punya akses? Hubungi super admin GenBI.
          </p>
        </div>
      </section>
    </main>
  );
}
