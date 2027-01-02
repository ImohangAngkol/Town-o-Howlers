import { useSyncExternalStore } from "react";

export function useSession(session) {
  return useSyncExternalStore(session.subscribe, session.getSnapshot);
}
