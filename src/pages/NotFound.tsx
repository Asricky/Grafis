import { Compass } from "lucide-react";
import { ButtonLink, Card, EmptyState } from "../components/ui";

export default function NotFound() {
  return (
    <Card className="mt-6">
      <EmptyState icon={<Compass className="size-6" />} title="Halaman tidak ditemukan" action={<ButtonLink to="/">Ke beranda</ButtonLink>}>
        Link ini mungkin salah ketik atau halamannya sudah dipindah.
      </EmptyState>
    </Card>
  );
}
