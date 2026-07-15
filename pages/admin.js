import { useEffect, useState } from "react";
import { supabase, getClientId } from "../lib/supabase";
import { useGame, fmtTime } from "../lib/useGame";
import { useRoleLock } from "../components/useRoleLock";
import { unlockAudio, playHorn } from "../lib/horn";

export default function Admin() {
  const { leave } = useRoleLock("admin");
  const { game, locks, now } = useGame();
  const [lives, setLives] = useState(100);
  const [minutes, setMinutes] = useState(20);
  const [hornDone, setHornDone] = useState(false);

  useEffect(() => {
    if (game && game.status === "idle") {
      setLives(game.start_lives); setMinutes(game.round_minutes);
    }
  }, [game?.status]);

  // Zeit-Ende serverseitig auslösen
  useEffect(() => {
    if (game?.status === "running" && game.round_end_at &&
        new Date(game.round_end_at).getTime() <= now) {
      supabase.rpc("finish_by_time");
    }
  }, [game?.status, game?.round_end_at, now]);

  // Horn beim GO auch am Admin-Gerät
  useEffect(() => {
    if (game?.status === "running" && !hornDone) { playHorn(); setHornDone(true); }
    if (game?.status === "idle" || game?.status === "preparing") setHornDone(false);
  }, [game?.status]);

  const prepare = async () => {
    unlockAudio();
    await supabase.from("game_state").update({
      status: "preparing",
      start_lives: Number(lives), round_minutes: Number(minutes),
      red_lives: Number(lives), blue_lives: Number(lives),
      red_ready: false, blue_ready: false,
      countdown_start_at: null, round_end_at: null,
      paused_remaining_ms: null, winner: null, updated_at: new Date().toISOString(),
    }).eq("id", 1);
  };

  const pause = async () => {
    if (!game) return;
    if (game.status === "running") {
      const remaining = new Date(game.round_end_at).getTime() - Date.now();
      await supabase.from("game_state").update({
        status: "paused", paused_remaining_ms: Math.max(remaining, 0),
        updated_at: new Date().toISOString(),
      }).eq("id", 1);
    } else if (game.status === "paused") {
      await supabase.from("game_state").update({
        status: "running",
        round_end_at: new Date(Date.now() + Number(game.paused_remaining_ms || 0)).toISOString(),
        paused_remaining_ms: null, updated_at: new Date().toISOString(),
      }).eq("id", 1);
    }
  };

  const reset = async () => {
    await supabase.from("game_state").update({
      status: "idle",
      red_lives: Number(lives), blue_lives: Number(lives),
      red_ready: false, blue_ready: false,
      countdown_start_at: null, round_end_at: null,
      paused_remaining_ms: null, winner: null, updated_at: new Date().toISOString(),
    }).eq("id", 1);
    await supabase.rpc("release_all_roles"); // alle Slots freigeben
    // Dieses Geraet bleibt Admin -> Slot sofort wieder sichern
    await supabase.rpc("claim_role", { p_role: "admin", p_client: getClientId() });
  };

  if (!game) return <Center>Lade…</Center>;

  const remaining = game.status === "paused"
    ? Number(game.paused_remaining_ms || 0)
    : game.round_end_at ? new Date(game.round_end_at).getTime() - now : Number(minutes) * 60000;

  const cdLeft = game.status === "countdown" && game.countdown_start_at
    ? Math.ceil((new Date(game.countdown_start_at).getTime() + 5000 - now) / 1000) : null;

  return (
    <div className="min-h-screen p-6 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-widest">ADMIN DASHBOARD</h1>
        <div className="flex items-center gap-3">
          <StatusBadge status={game.status} />
          <button
            onClick={leave}
            className="px-4 py-2 rounded-full bg-neutral-700 hover:bg-neutral-600 font-bold text-sm"
          >
            ← VERLASSEN
          </button>
        </div>
      </div>

      {/* Einstellungen */}
      <div className="flex flex-wrap gap-4 items-end bg-neutral-900 p-4 rounded-2xl">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-neutral-400">START-LEBEN</span>
          <input type="number" min="1" value={lives}
            onChange={(e) => setLives(e.target.value)}
            disabled={game.status !== "idle"}
            className="bg-neutral-800 rounded-lg px-4 py-3 text-2xl w-40 disabled:opacity-40" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-neutral-400">RUNDENZEIT (MIN)</span>
          <input type="number" min="1" value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            disabled={game.status !== "idle"}
            className="bg-neutral-800 rounded-lg px-4 py-3 text-2xl w-40 disabled:opacity-40" />
        </label>

        <button onClick={prepare} disabled={game.status !== "idle"}
          className="px-8 py-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-lg disabled:opacity-30">
          SPIEL VORBEREITEN
        </button>
        <button onClick={pause}
          disabled={!["running", "paused"].includes(game.status)}
          className="px-8 py-4 rounded-xl bg-amber-600 hover:bg-amber-500 font-bold text-lg disabled:opacity-30">
          {game.status === "paused" ? "WEITER" : "PAUSE"}
        </button>
        <button onClick={reset}
          className="px-8 py-4 rounded-xl bg-neutral-600 hover:bg-neutral-500 font-bold text-lg">
          RESET
        </button>
      </div>

      {/* Live-Anzeige */}
      <div className="grid grid-cols-3 gap-4 flex-1">
        <TeamPanel color="red"  label="TEAM ROT"  lives={game.red_lives}
          max={game.start_lives} ready={game.red_ready} />
        <div className="bg-neutral-900 rounded-3xl flex flex-col items-center justify-center gap-2">
          <div className="text-xs tracking-widest text-neutral-500">RUNDENZEIT</div>
          <div className="text-7xl font-black tabular-nums">{fmtTime(remaining)}</div>
          {cdLeft > 0 && <div className="text-6xl font-black text-amber-400">{cdLeft}</div>}
          {game.status === "finished" && (
            <div className="text-3xl font-black mt-4 text-center">
              GAME OVER<br />
              {game.winner === "draw" ? "UNENTSCHIEDEN"
                : `TEAM ${game.winner === "red" ? "ROT" : "BLAU"} GEWINNT!`}
            </div>
          )}
        </div>
        <TeamPanel color="blue" label="TEAM BLAU" lives={game.blue_lives}
          max={game.start_lives} ready={game.blue_ready} />
      </div>

      {/* Slot-Übersicht */}
      <div className="flex gap-3 text-sm">
        {locks.map((l) => (
          <div key={l.role} className="bg-neutral-900 px-4 py-2 rounded-lg">
            {l.role.toUpperCase()}: {l.client_id ? "Belegt 1/1" : "Frei 0/1"}
          </div>
        ))}
      </div>
    </div>
  );
}

function TeamPanel({ color, label, lives, max, ready }) {
  const bg = color === "red" ? "bg-red-950 border-red-600" : "bg-blue-950 border-blue-600";
  const pct = max ? Math.max((lives / max) * 100, 0) : 0;
  return (
    <div className={`${bg} border-4 rounded-3xl flex flex-col items-center justify-center p-6`}>
      <div className="text-xl font-bold tracking-widest">{label}</div>
      <div className="text-9xl font-black tabular-nums my-4">{lives}</div>
      <div className="w-full h-3 bg-black/40 rounded-full overflow-hidden">
        <div className={color === "red" ? "h-full bg-red-500" : "h-full bg-blue-500"}
          style={{ width: `${pct}%` }} />
      </div>
      {ready && <div className="mt-3 text-emerald-400 font-bold">BEREIT ✓</div>}
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    idle: ["BEREIT ZUM VORBEREITEN", "bg-neutral-700"],
    preparing: ["WARTE AUF TEAMS", "bg-amber-600"],
    countdown: ["COUNTDOWN", "bg-amber-500"],
    running: ["LÄUFT", "bg-emerald-600"],
    paused: ["PAUSIERT", "bg-orange-600"],
    finished: ["BEENDET", "bg-red-700"],
  };
  const [t, c] = map[status] || ["—", "bg-neutral-700"];
  return <span className={`${c} px-4 py-2 rounded-full font-bold text-sm`}>{t}</span>;
}

const Center = ({ children }) => (
  <div className="min-h-screen flex items-center justify-center text-2xl">{children}</div>
);