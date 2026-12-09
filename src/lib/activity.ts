import { STATUS_INFO, type Status } from "../../shared/constants";
import type { Activity } from "../../shared/types";

/** One line for the activity feed, e.g. "Raka menerima brief". */
export function activityVerb(a: Activity): string {
  switch (a.type) {
    case "created":
      return "mengirim request";
    case "imported":
      return "mengimpor dari Content Matrix";
    case "edited":
      return "mengubah request";
    case "assigned":
      return "mengatur tim";
    case "comment":
      return "menulis komentar";
    case "delivered":
      return "mengirim hasil desain";
    case "published":
      return "menandai konten sudah tayang";
    case "revision":
      return a.meta.kind === "copy" ? "meminta revisi copywriting" : "meminta revisi desain";
    case "status": {
      const to = a.toStatus as Status;
      const from = a.fromStatus as Status;
      if (to === "in_progress") return from === "submitted" || from === "needs_brief" ? "menerima brief" : "membuka lagi request";
      if (to === "ready") return from === "in_review" ? "menyetujui desain" : from === "submitted" || from === "needs_brief" ? "menerima materi unggah" : "mengubah status";
      if (to === "done") return from === "in_review" ? "menyetujui desain" : "menandai selesai";
      if (to === "needs_brief") return "mengembalikan brief";
      if (to === "rejected") return "menolak request";
      if (to === "cancelled") return "membatalkan request";
      if (to === "submitted") return from === "needs_brief" ? "mengirim ulang brief" : "membuka lagi request";
      return to in STATUS_INFO ? `mengubah status ke ${STATUS_INFO[to].label.toLowerCase()}` : "mengubah status";
    }
  }
}
