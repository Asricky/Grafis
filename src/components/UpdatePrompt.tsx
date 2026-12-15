import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { applyUpdate, usePwa } from "../lib/pwa";
import { Sheet } from "./Sheet";
import { Button } from "./ui";

/**
 * A new deploy is ready (the service worker found it): ask to reload, on every screen. "Nanti" leaves
 * the small "Versi baru sudah siap" pill in the shell as a reminder.
 */
export function UpdatePrompt() {
  const pwa = usePwa();
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open={pwa.updateReady && !later}
      onClose={() => setLater(true)}
      title="Versi baru tersedia"
      description="DCM Workspace baru saja diperbarui."
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setLater(true)} disabled={busy}>
            Nanti
          </Button>
          <Button
            className="flex-[2]"
            icon={<RefreshCw className="size-4" />}
            loading={busy}
            onClick={() => {
              setBusy(true);
              applyUpdate();
            }}
          >
            Muat ulang sekarang
          </Button>
        </div>
      }
    >
      <p className="text-sm text-ink-soft">Muat ulang supaya kamu memakai versi terbaru. Kalau sedang mengisi sesuatu, selesaikan dulu, lalu tekan Muat ulang.</p>
    </Sheet>
  );
}
