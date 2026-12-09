import { useLogout } from "../lib/hooks";
import { useConfirm } from "./Confirm";

/** Logging out asks first: it also clears the request drafts kept on this device. */
export function useSignOut() {
  const logout = useLogout();
  const confirm = useConfirm();
  const signOut = async () => {
    const ok = await confirm({
      title: "Keluar dari akun?",
      body: "Draf request yang belum dikirim di perangkat ini ikut terhapus.",
      confirmLabel: "Keluar",
      tone: "danger",
    });
    if (ok) logout.mutate();
  };
  return { signOut, pending: logout.isPending };
}
