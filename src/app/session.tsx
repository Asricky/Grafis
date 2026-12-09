import { createContext, useContext } from "react";
import type { Bootstrap } from "../../shared/types";

export const SessionContext = createContext<Bootstrap | null>(null);

export function useSession() {
  const data = useContext(SessionContext);
  if (!data) throw new Error("useSession outside SessionContext");
  return { ...data, isAdmin: data.me.role === "admin" };
}
