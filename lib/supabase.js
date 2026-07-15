import { createClient } from "@supabase/supabase-js";

const PROJECT_URL = "https://nphfdudtixadpidhjvpf.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_RDC6CbCuW2qemwvCp3p4-Q_sztBGGFO";

const RESOLVED_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || PROJECT_URL;
const RESOLVED_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || PUBLISHABLE_KEY;

export function isConfigured() {
  return !!(
    RESOLVED_URL &&
    RESOLVED_KEY &&
    !RESOLVED_URL.includes("DEIN-PROJEKT") &&
    RESOLVED_KEY !== "dein-anon-key" &&
    !RESOLVED_KEY.startsWith("sb_secret_")
  );
}

export const supabase = createClient(RESOLVED_URL, RESOLVED_KEY, {
  realtime: { params: { eventsPerSecond: 20 } },
  auth: { persistSession: false },
});

export function getClientId() {
  if (typeof window === "undefined") return null;
  let id = localStorage.getItem("airsoft_client_id");
  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
          });
    localStorage.setItem("airsoft_client_id", id);
  }
  return id;
}