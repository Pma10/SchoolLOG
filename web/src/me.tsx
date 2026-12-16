import { createContext, useContext } from "react";
import type { Me } from "./types";

export const MeContext = createContext<{ me: Me; setMe: (m: Me) => void } | null>(null);

export function useMe() {
  const v = useContext(MeContext);
  if (!v) throw new Error("MeContext 밖에서 호출됨");
  return v;
}
