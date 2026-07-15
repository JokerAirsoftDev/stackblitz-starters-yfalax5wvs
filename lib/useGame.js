import { useEffect, useState, useCallback } from "react";
import { supabase } from "./supabase";

export function useGame() {
  const [game, setGame] = useState(null);
  const [locks, setLocks] = useState([]);
  const [now, setNow] = useState(Date.now());

  const refetch = useCallback(async () => {
    const [g, l] = await Promise.all([
      supabase.from("game_state").select("*").eq("id", 1).single(),
      supabase.from("role_locks").select("*"),
    ]);
    if (g.data) setGame(g.data);
    if (l.data) setLocks(l.data);
  }, []);

  useEffect(() => {
    refetch();
    const ch = supabase
      .channel("airsoft")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "game_state" },
        (p) => setGame(p.new)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "role_locks" },
        () => refetch()
      )
      .subscribe();

    // Fallback-Polling gegen verlorene Realtime-Events
    const poll = setInterval(refetch, 5000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(poll);
    };
  }, [refetch]);

  // Lokaler Ticker fuer Countdown/Timer
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);

  const lockFor = (role) => locks.find((l) => l.role === role) || {};
  return { game, locks, lockFor, now, refetch };
}

export function fmtTime(ms) {
  if (ms == null || ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}