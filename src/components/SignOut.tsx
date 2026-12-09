import { useLogout } from "../lib/hooks";
import { useConfirm } from "./Confirm";

/** Logging out asks first: it ends the account's sessions on every device and clears the drafts kept on this one. */
export function useSignOut() {
  const logout = useLogout();
  const confirm = useConfirm();
  const signOut = async () => {
    const ok = await confirm({
      title: "Keluar dari akun?",
      body: "Kamu keluar di semua perangkat yang memakai akun ini. Draf request yang belum dikirim di perangkat ini ikut terhapus.",
      confirmLabel: "Keluar",
      tone: "danger",
    });
    if (ok) logout.mutate();
  };
  return { signOut, pending: logout.isPending };
}
