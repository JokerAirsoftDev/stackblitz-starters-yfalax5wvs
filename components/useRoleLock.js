import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/router";
import { supabase, getClientId } from "../lib/supabase";

export function useRoleLock(role) {
  const router = useRouter();
  const releasedRef = useRef(false);
  const leftRef = useRef(false);

  useEffect(() => {
    if (!role) return;
    const clientId = getClientId();
    let alive = true;
    releasedRef.current = false;
    leftRef.current = false;

    // Slot sichern (falls Seite direkt per URL aufgerufen wurde)
    supabase.rpc("claim_role", { p_role: role, p_client: clientId });

    // Heartbeat haelt den Slot am Leben (Server gibt ihn nach 15s ohne HB frei)
    const hb = setInterval(() => {
      if (alive && !releasedRef.current) {
        supabase.rpc("heartbeat_role", { p_role: role, p_client: clientId });
      }
    }, 5000);

    const release = () => {
      if (releasedRef.current) return;
      releasedRef.current = true;
      supabase.rpc("release_role", { p_role: role, p_client: clientId });
    };

    const onPageHide = () => release();
    const onVisibility = () => {
      // Reclaim, wenn der Tab zurueckkommt (z.B. Handy entsperrt).
      // Nach bewusstem Verlassen NICHT wieder belegen.
      if (document.visibilityState === "visible" && !leftRef.current) {
        releasedRef.current = false;
        supabase.rpc("claim_role", { p_role: role, p_client: clientId });
      }
    };

    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      alive = false;
      clearInterval(hb);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, [role]);

  // Bewusstes Verlassen: Slot freigeben, dann zurueck zur Rollenauswahl.
  // Wird bewusst awaited, damit die Startseite den Slot direkt als frei sieht.
  const leave = useCallback(async () => {
    if (!role) return;
    const clientId = getClientId();
    leftRef.current = true;
    releasedRef.current = true;
    try {
      await supabase.rpc("release_role", { p_role: role, p_client: clientId });
    } catch (e) {
      console.warn("release failed", e);
    }
    router.push("/");
  }, [role, router]);

  return { leave };
}
