import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useGame, fmtTime } from "../lib/useGame";
import { useRoleLock } from "./useRoleLock";
import { unlockAudio, playHorn, playTick } from "../lib/horn";

const CFG = {
  red: {
    label: "TEAM ROT",
    btn: "bg-red-600 active:bg-red-800",
    bg: "bg-red-950",
    ring: "ring-red-400",
  },
  blue: {
    label: "TEAM BLAU",
    btn: "bg-blue-600 active:bg-blue-800",
    bg: "bg-blue-950",
    ring: "ring-blue-400",
  },
};

const COOLDOWN_MS = 4000;

export function TeamView({ color }) {
  const { leave } = useRoleLock(color);
  const { game, now } = useGame();
  const cfg = CFG[color];
  const [cdUntil, setCdUntil] = useState(0);
  const lastTick = useRef(null);
  const hornFired = useRef(false);

  // Countdown-Ticks + Horn bei GO
  useEffect(() => {
    if (!game) return;

    if (game.status === "countdown" && game.countdown_start_at) {
      const left = Math.ceil(
        (new Date(game.countdown_start_at).getTime() + 5000 - now) / 1000
      );
      if (left > 0 && left <= 5 && lastTick.current !== left) {
        lastTick.current = left;
        playTick(660);
      }
    }

    if (game.status === "running" && !hornFired.current) {
      hornFired.current = true;
      playHorn();
    }

    if (game.status === "idle" || game.status === "preparing") {
      hornFired.current = false;
      lastTick.current = null;
      if (cdUntil !== 0) setCdUntil(0);
    }
  }, [game?.status, game?.countdown_start_at, now]);

  // Countdown -> running, und Zeitablauf -> finished (idempotent)
  useEffect(() => {
    if (!game) return;

    if (
      game.status === "countdown" &&
      game.countdown_start_at &&
      new Date(game.countdown_start_at).getTime() + 5000 <= now
    ) {
      supabase
        .from("game_state")
        .update({ status: "running", updated_at: new Date().toISOString() })
        .eq("id", 1)
        .eq("status", "countdown");
    }

    if (
      game.status === "running" &&
      game.round_end_at &&
      new Date(game.round_end_at).getTime() <= now
    ) {
      supabase.rpc("finish_by_time");
    }
  }, [game?.status, game?.countdown_start_at, game?.round_end_at, now]);

  if (!game) return <Screen bg="bg-neutral-900">LADE…</Screen>;

  const myLives = color === "red" ? game.red_lives : game.blue_lives;
  const enemyLives = color === "red" ? game.blue_lives : game.red_lives;
  const iAmReady = color === "red" ? game.red_ready : game.blue_ready;
  const remaining = game.round_end_at
    ? new Date(game.round_end_at).getTime() - now
    : 0;
  const onCooldown = cdUntil > now;
  const cdSecs = Math.ceil((cdUntil - now) / 1000);

  // --- IDLE ---
  if (game.status === "idle") {
    return (
      <Screen bg={cfg.bg}>
        <LeaveBtn onClick={leave} />
        <div className="text-3xl font-bold opacity-70">{cfg.label}</div>
        <div className="text-xl mt-4 opacity-50">Warte auf Admin…</div>
      </Screen>
    );
  }

  // --- PREPARING ---
  if (game.status === "preparing") {
    return (
      <div
        className={`min-h-screen ${cfg.bg} flex flex-col items-center justify-center p-6 gap-8`}
      >
        <LeaveBtn onClick={leave} />
        <div className="text-3xl font-black tracking-widest">{cfg.label}</div>
        {iAmReady ? (
          <>
            <div className="text-5xl font-black text-emerald-400">BEREIT ✓</div>
            <div className="text-xl opacity-60">Warte auf anderes Team…</div>
          </>
        ) : (
          <button
            onClick={() => {
              unlockAudio();
              supabase.rpc("set_ready", { p_team: color });
            }}
            className={`${cfg.btn} w-72 h-72 rounded-full text-5xl font-black shadow-2xl ring-8 ${cfg.ring}`}
          >
            BEREIT
          </button>
        )}
        <div className="text-sm opacity-50 text-center max-w-sm">
          Antippen aktiviert den Ton auf diesem Gerät.
        </div>
      </div>
    );
  }

  // --- COUNTDOWN ---
  if (game.status === "countdown") {
    const left = Math.max(
      Math.ceil(
        (new Date(game.countdown_start_at).getTime() + 5000 - now) / 1000
      ),
      0
    );
    return (
      <div
        className={`min-h-screen ${cfg.bg} flex flex-col items-center justify-center`}
      >
        <div className="text-[12rem] leading-none font-black tabular-nums animate-pulse">
          {left > 0 ? left : "GO!"}
        </div>
      </div>
    );
  }

  // --- FINISHED ---
  if (game.status === "finished") {
    const won = game.winner === color;
    return (
      <div
        className={`min-h-screen flex flex-col items-center justify-center p-6 text-center ${
          game.winner === "draw"
            ? "bg-neutral-800"
            : game.winner === "red"
            ? "bg-red-800"
            : "bg-blue-800"
        }`}
      >
        <LeaveBtn onClick={leave} />
        <div className="text-5xl font-black tracking-widest mb-6">GAME OVER</div>
        <div className="text-4xl font-black">
          {game.winner === "draw"
            ? "UNENTSCHIEDEN"
            : `TEAM ${game.winner === "red" ? "ROT" : "BLAU"} GEWINNT!`}
        </div>
        {game.winner !== "draw" && (
          <div className="text-2xl mt-6 opacity-80">
            {won ? "🏆 SIEG" : "NIEDERLAGE"}
          </div>
        )}
        <div className="mt-10 text-lg opacity-60">
          ROT {game.red_lives} — {game.blue_lives} BLAU
        </div>
        <div className="mt-4 text-sm opacity-40">
          Bildschirm gesperrt — warte auf Admin-Reset
        </div>
      </div>
    );
  }

  // --- PAUSED ---
  if (game.status === "paused") {
    return (
      <Screen bg="bg-amber-900">
        <LeaveBtn onClick={leave} />
        <div className="text-6xl font-black">PAUSE</div>
        <div className="text-3xl mt-6 tabular-nums">
          {fmtTime(game.paused_remaining_ms)}
        </div>
      </Screen>
    );
  }

  // --- RUNNING: Buzzer ---
  const hit = async () => {
    if (onCooldown || myLives <= 0) return;
    setCdUntil(Date.now() + COOLDOWN_MS);
    await supabase.rpc("hit_team", { p_team: color });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex justify-between items-center px-4 py-3 bg-black/60 text-sm font-bold">
        <span>{cfg.label}</span>
        <span className="tabular-nums text-lg">{fmtTime(remaining)}</span>
        <span className="opacity-60">GEGNER: {enemyLives}</span>
      </div>

      <button
        onClick={hit}
        disabled={onCooldown}
        className={`flex-1 w-full flex flex-col items-center justify-center transition-colors ${
          onCooldown ? "bg-neutral-800" : cfg.btn
        }`}
      >
        {onCooldown ? (
          <>
            <div className="text-[8rem] leading-none font-black tabular-nums text-neutral-500">
              {cdSecs}
            </div>
            <div className="text-2xl font-bold text-neutral-500 mt-2">
              COOLDOWN
            </div>
          </>
        ) : (
          <>
            <div className="text-3xl font-bold opacity-70 mb-2">
              EIGENE LEBEN
            </div>
            <div className="text-[10rem] leading-none font-black tabular-nums">
              {myLives}
            </div>
            <div className="text-2xl font-bold opacity-80 mt-4">
              TREFFER — HIER DRÜCKEN
            </div>
          </>
        )}
      </button>
    </div>
  );
}

function LeaveBtn({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="fixed top-3 left-3 z-50 px-4 py-2 rounded-lg bg-black/60 hover:bg-black/80 text-sm font-bold"
    >
      ← VERLASSEN
    </button>
  );
}

const Screen = ({ bg, children }) => (
  <div
    className={`min-h-screen ${bg} flex flex-col items-center justify-center p-6 text-center`}
  >
    {children}
  </div>
);
