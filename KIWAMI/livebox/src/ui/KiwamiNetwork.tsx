import { useEffect, useState } from "react";
import { getKiwamiSupabase } from "../game/kiwami-supabase";
import type { Session } from "@supabase/supabase-js";

type LeaderboardRow = {
  rank: number;
  player_name: string;
  score: number;
  difficulty: string;
  achieved_at: string;
  is_current_player: boolean;
};

const MODES = [
  ["play", "AI BOXING"],
  ["free", "FREE TRAINING"],
  ["circuit", "FITNESS CIRCUIT"],
  ["reaction", "REACTION"],
  ["coordination", "COORDINATION"],
  ["endurance", "ENDURANCE"],
];

export default function KiwamiNetwork() {
  const [open, setOpen] = useState(false);
  const [supabase, setSupabase] = useState<any>(null);
  const [user, setUser] = useState<Session["user"] | null>(null);
  const [username, setUsername] = useState("PLAYER");
  const [mode, setMode] = useState("play");
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [message, setMessage] = useState("Connect your KIWAMI ID to save LIVEBOX records.");
  const [busy, setBusy] = useState(false);
  const [loadingBoard, setLoadingBoard] = useState(false);

  useEffect(() => {
    let active = true;
    let authSubscription: { unsubscribe: () => void } | undefined;
    getKiwamiSupabase().then(async (client) => {
      if (!active) return;
      setSupabase(client);
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (active) {
        setUser(data.session?.user ?? null);
        if (data.session?.user) await loadProfile(client, data.session.user.id);
      }
      const { data: listener } = client.auth.onAuthStateChange((_event: string, session: Session | null) => {
        if (!active) return;
        setUser(session?.user ?? null);
        if (session?.user) window.setTimeout(() => { if (active) loadProfile(client, session.user.id); }, 0);
        else setUsername("PLAYER");
      });
      authSubscription = listener.subscription;
    }).catch((error) => {
      if (active) setMessage(error?.message || "Unable to connect to KIWAMI account services.");
    });
    return () => {
      active = false;
      authSubscription?.unsubscribe();
    };
  }, []);

  async function loadProfile(client: any, userId: string) {
    const { data, error } = await client.from("player_profiles").select("username").eq("id", userId).maybeSingle();
    if (error) throw error;
    setUsername(data?.username || "PLAYER");
  }

  useEffect(() => {
    if (!open || !supabase) return;
    let active = true;
    setLoadingBoard(true);
    supabase.rpc("get_livebox_leaderboard", { p_mode: mode, p_limit: 50 })
      .then(({ data, error }: { data: LeaderboardRow[] | null; error: any }) => {
        if (!active) return;
        if (error) throw error;
        setRows(data || []);
      })
      .catch((error: any) => {
        if (active) setMessage(error?.message || "Leaderboard is unavailable. Apply the LIVEBOX Supabase migration.");
      })
      .finally(() => { if (active) setLoadingBoard(false); });
    return () => { active = false; };
  }, [open, supabase, mode, user?.id]);

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage(authMode === "signup" ? "Creating your KIWAMI ID…" : "Signing in to KIWAMI…");
    try {
      if (authMode === "signup") {
        if (!/^[a-zA-Z0-9_ -]{3,18}$/.test(playerName.trim())) throw new Error("Player names must be 3–18 characters.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { username: playerName.trim() }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setMessage("Account created. Check your email to confirm, then sign in here.");
        else setMessage("Your KIWAMI ID is connected.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setMessage("Welcome back to KIWAMI.");
      }
    } catch (error: any) {
      setMessage(error?.message || "Account sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn() {
    if (!supabase) return;
    setBusy(true);
    setMessage("Opening Google sign-in…");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" } },
    });
    if (error) {
      setMessage(error.message);
      setBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    setMessage(error ? error.message : "Signed out of your KIWAMI ID.");
    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full max-w-[420px] border border-cyan-300/35 bg-[#03060d]/85 px-4 py-3 text-left transition hover:border-cyan-200 hover:bg-[#071321]"
      >
        <span className="flex items-center justify-between gap-3">
          <span>
            <span className="block font-display text-xs font-extrabold uppercase tracking-[0.25em] text-cyan-200">KIWAMI ID / PLAYER NETWORK</span>
            <span className="mt-1 block text-[11px] text-slate-400">{user ? `CONNECTED · ${username}` : "Sign in to sync your LIVEBOX rankings"}</span>
          </span>
          <span className="font-display text-sm font-bold text-white">OPEN ↗</span>
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center overflow-y-auto bg-black/90 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="kiwami-network-title" className="my-auto max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-white/15 bg-[#05080e] p-4 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300">KIWAMI / PLAYER NETWORK</p>
                <h2 id="kiwami-network-title" className="mt-1 font-display text-3xl font-extrabold uppercase text-white">ONE ID. EVERY WORLD.</h2>
                <p className="mt-1 text-xs text-slate-400">Your KIWAMI account and LIVEBOX global rankings.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close account panel" className="border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/10">✕</button>
            </div>

            {user ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-cyan-300/20 bg-cyan-950/20 p-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.25em] text-cyan-300">CONNECTED PLAYER</p>
                  <p className="font-display text-xl font-bold uppercase text-white">{username}</p>
                  <p className="text-xs text-slate-400">{user.email}</p>
                </div>
                <button type="button" disabled={busy} onClick={signOut} className="border border-white/20 px-4 py-2 text-xs font-bold uppercase tracking-widest text-white disabled:opacity-50">Sign out</button>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                <form onSubmit={submitAuth} className="space-y-3">
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setAuthMode("login")} className={`px-3 py-2 text-xs font-bold uppercase tracking-widest ${authMode === "login" ? "bg-cyan-300 text-black" : "border border-white/15 text-slate-300"}`}>Log in</button>
                    <button type="button" onClick={() => setAuthMode("signup")} className={`px-3 py-2 text-xs font-bold uppercase tracking-widest ${authMode === "signup" ? "bg-cyan-300 text-black" : "border border-white/15 text-slate-300"}`}>Create ID</button>
                  </div>
                  {authMode === "signup" && <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">Player name<input value={playerName} onChange={(e) => setPlayerName(e.target.value)} minLength={3} maxLength={18} required className="mt-1 block w-full border border-white/15 bg-black px-3 py-3 text-sm normal-case tracking-normal text-white outline-none focus:border-cyan-300" /></label>}
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" className="mt-1 block w-full border border-white/15 bg-black px-3 py-3 text-sm normal-case tracking-normal text-white outline-none focus:border-cyan-300" /></label>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={authMode === "signup" ? "new-password" : "current-password"} className="mt-1 block w-full border border-white/15 bg-black px-3 py-3 text-sm normal-case tracking-normal text-white outline-none focus:border-cyan-300" /></label>
                  <button disabled={busy || !supabase} className="w-full bg-cyan-300 px-4 py-3 font-display text-xs font-extrabold uppercase tracking-widest text-black disabled:opacity-50">{authMode === "signup" ? "CREATE KIWAMI ID" : "LOG IN TO KIWAMI"}</button>
                </form>
                <div className="flex flex-col justify-center gap-3 border-t border-white/10 pt-4 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                  <p className="text-[10px] uppercase tracking-widest text-slate-500">Or use your existing provider</p>
                  <button type="button" disabled={busy || !supabase} onClick={googleSignIn} className="border border-white/20 px-3 py-3 text-xs font-bold uppercase tracking-widest text-white hover:bg-white/10 disabled:opacity-50">Continue with Google ↗</button>
                  <p className="text-[10px] leading-relaxed text-slate-500">Use the same email or Google account you use on the KIWAMI website.</p>
                </div>
              </div>
            )}

            <p className="mt-3 min-h-5 text-xs text-amber-200" role="status" aria-live="polite">{message}</p>

            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-sm font-bold uppercase tracking-[0.25em] text-cyan-300">LIVEBOX GLOBAL RANKINGS</p>
                  <p className="mt-1 text-[10px] text-slate-500">Best saved score per player · public player names only</p>
                </div>
                <select value={mode} onChange={(e) => setMode(e.target.value)} className="border border-white/15 bg-black px-3 py-2 text-xs text-white">
                  {MODES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="mt-3 overflow-x-auto border border-white/10">
                <div className="grid min-w-[420px] grid-cols-[48px_1fr_100px_100px] bg-white/5 px-3 py-2 text-[9px] font-bold uppercase tracking-widest text-slate-500"><span>Rank</span><span>Player</span><span>Difficulty</span><span className="text-right">Score</span></div>
                {loadingBoard ? <p className="p-5 text-center text-xs text-slate-400">Loading rankings…</p> : rows.length ? rows.map((row) => (
                  <div key={`${row.rank}-${row.player_name}`} className={`grid min-w-[420px] grid-cols-[48px_1fr_100px_100px] items-center border-t border-white/5 px-3 py-3 text-xs ${row.is_current_player ? "bg-cyan-950/35 text-cyan-100" : "text-slate-300"}`}>
                    <span className="font-display font-bold text-cyan-300">#{row.rank}</span><span className="truncate font-bold text-white">{row.player_name}{row.is_current_player ? " · YOU" : ""}</span><span className="uppercase text-slate-400">{row.difficulty || "—"}</span><span className="text-right font-display font-bold tabular-nums text-white">{Number(row.score).toLocaleString()}</span>
                  </div>
                )) : <p className="p-5 text-center text-xs text-slate-400">No saved scores yet. Sign in and finish a LIVEBOX session to claim the first rank.</p>}
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
