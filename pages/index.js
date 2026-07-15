import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { supabase, getClientId, isConfigured } from "../lib/supabase";
import { useGame } from "../lib/useGame";

const ROLES = [
  { key: "admin", label: "ADMIN", cls: "bg-slate-700 hover:bg-slate-600", path: "/admin" },
  { key: "red", label: "TEAM ROT", cls: "bg-red-700 hover:bg-red-600", path: "/team/red" },
  { key: "blue", label: "TEAM BLAU", cls: "bg-blue-700 hover:bg-blue-600", path: "/team/blue" },
];

export default function Home() {
  const router = useRouter();
  const { lockFor, refetch } = useGame();
  const [clientId, setClientId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState("");
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    setClientId(getClientId());
    setConfigured(isConfigured());
  }, []);

  const claim = async (role, path) => {
    if (!configured) {
      setErr("Supabase nicht konfiguriert - siehe lib/supabase.js");
      return;
    }
    setErr("");
    setBusy(role);
    const { data, error } = await supabase.rpc("claim_role", {
      p_role: role,
      p_client: clientId,
    });
    setBusy(null);
    if (error) {
      setErr(error.message);
      return;
    }
    if (!data) {
      setErr("Rolle bereits belegt.");
      refetch();
      return;
    }
    sessionStorage.setItem("airsoft_role", role);
    router.push(path);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-6">
      <h1 className="text-4xl font-black tracking-widest">AIRSOFT SPIELFELD</h1>
      <p className="text-neutral-400 text-sm">
        Rolle waehlen — jede Rolle nur 1x belegbar
      </p>

      {!configured && (
        <div className="w-full max-w-md bg-amber-900 border border-amber-500 rounded-xl p-4 text-sm">
          <b>Supabase nicht konfiguriert.</b> Trage oben in{" "}
          <code>lib/supabase.js</code> deine <code>SUPABASE_URL</code> und{" "}
          <code>SUPABASE_ANON_KEY</code> ein.
        </div>
      )}

      <div className="w-full max-w-md flex flex-col gap-4">
        {ROLES.map((r) => {
          const lock = lockFor(r.key);
          const takenByMe = lock.client_id && lock.client_id === clientId;
          const taken = !!lock.client_id && !takenByMe;
          return (
            <button
              key={r.key}
              disabled={taken || busy === r.key || !configured}
              onClick={() => claim(r.key, r.path)}
              className={`w-full py-8 rounded-2xl text-2xl font-black transition
                ${taken ? "bg-neutral-800 text-neutral-600 cursor-not-allowed" : r.cls}`}
            >
              {r.label}
              <div className="text-sm font-normal mt-1 opacity-80">
                {taken
                  ? "Belegt 1/1"
                  : takenByMe
                  ? "Belegt von dir — wieder betreten"
                  : "Frei 0/1"}
              </div>
            </button>
          );
        })}
      </div>
      {err && <div className="text-red-400">{err}</div>}
    </div>
  );
}