import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { useSession } from "../../app/session";
import { ButtonLink, Card, EmptyState } from "../../components/ui";

export function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useSession();
  if (isAdmin) return <>{children}</>;
  return (
    <Card className="mt-6">
      <EmptyState icon={<ShieldCheck className="size-6" />} title="Khusus admin DCM" action={<ButtonLink to="/">Ke beranda</ButtonLink>}>
        Halaman ini hanya untuk tim DCM.
      </EmptyState>
    </Card>
  );
}
