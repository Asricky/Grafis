import { db, requireProfile } from "@/lib/supabase";
import ProfileForm from "@/components/profile-form";
export default async function Profile() {
  const p = await requireProfile();
  const client = await db();
  const { data } = await client
    .from("departments")
    .select("name")
    .eq("id", p.department_id)
    .single();
  return (
    <div className="form-width">
      <div className="page-heading">
        <div>
          <span className="eyebrow">AKUN</span>
          <h1>Profil Saya</h1>
        </div>
      </div>
      <dl className="metadata-grid">
        <div>
          <dt>Nama</dt>
          <dd>{p.full_name}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{p.email}</dd>
        </div>
        <div>
          <dt>Departemen</dt>
          <dd>{data?.name}</dd>
        </div>
        <div>
          <dt>Akses</dt>
          <dd>{p.role}</dd>
        </div>
      </dl>
      <section className="form-section">
        <h2>Keamanan akun</h2>
        <ProfileForm />
      </section>
    </div>
  );
}
