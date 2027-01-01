import { useEffect, useState } from "react";
import { getKiwamiSupabase } from "../game/kiwami-supabase";

type Props = { onContinueOffline: () => void; onAuthenticated: () => void };

export default function AuthGate({ onContinueOffline, onAuthenticated }: Props) {
  const [supabase, setSupabase] = useState<any>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [message, setMessage] = useState("Sign in to sync your KIWAMI ID, rankings and saved LIVEBOX scores.");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | undefined;
    // Account services must never block the game. Mobile networks and browser
    // privacy settings can leave the Supabase handshake pending indefinitely.
    const fallbackTimer = window.setTimeout(() => {
      if (!active) return;
      setMessage("KIWAMI account services are taking too long. Continue offline to enter LIVEBOX.");
      setReady(true);
    }, 6500);
    getKiwamiSupabase().then(async (client) => {
      if (!active) return;
      setSupabase(client);
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!active) return;
      if (data.session?.user) {
        window.clearTimeout(fallbackTimer);
        onAuthenticated();
        return;
      }
      window.clearTimeout(fallbackTimer);
      setReady(true);
      const { data: listener } = client.auth.onAuthStateChange((_event: string, session: any) => {
        if (active && session?.user) onAuthenticated();
      });
      subscription = listener.subscription;
    }).catch((error) => {
      if (active) {
        window.clearTimeout(fallbackTimer);
        setMessage(error?.message || "KIWAMI account services are unavailable. You can still continue offline.");
        setReady(true);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      subscription?.unsubscribe();
    };
  }, [onAuthenticated]);

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage(authMode === "signup" ? "Creating your KIWAMI ID…" : "Signing in to KIWAMI…");
    try {
      if (authMode === "signup") {
        if (!/^[a-zA-Z0-9_ -]{3,18}$/.test(playerName.trim())) {
          throw new Error("Player names must be 3–18 characters.");
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { username: playerName.trim() }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) onAuthenticated();
        else setMessage("Account created. Confirm your email, then return here to sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        onAuthenticated();
      }
    } catch (error: any) {
      setMessage(error?.message || "Account sign-in failed. Check your details and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn() {
    if (!supabase) return;
    setBusy(true);
    setMessage("Connecting to Google…");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" } },
    });
    if (error) {
      setMessage(error.message);
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <main className="livebox-auth-gate">
        <div className="livebox-auth-backdrop" />
        <div className="livebox-auth-shade" />
        <section className="livebox-auth-content">
          <section className="livebox-auth-card" role="status">
            <span className="livebox-auth-loader" />
            <p className="livebox-auth-kicker">KIWAMI ID</p>
            <h2>CONNECTING TO KIWAMI</h2>
            <p className="livebox-auth-message">Account services are loading. You can enter offline if the connection is unavailable.</p>
            <button type="button" className="livebox-auth-offline" onClick={onContinueOffline}>CONTINUE OFFLINE <span>→</span></button>
          </section>
        </section>
      </main>
    );
  }

  return (
    <main className="livebox-auth-gate">
      <div className="livebox-auth-backdrop" />
      <div className="livebox-auth-shade" />
      <section className="livebox-auth-content">
        <div className="livebox-auth-brand">
          <p className="livebox-auth-eyebrow">KIWAMI STUDIOS PRESENTS</p>
          <h1>LIVEBOX<span> / PLAYER ACCESS</span></h1>
          <p className="livebox-auth-description">Sign in to save your scores and track your LIVEBOX rankings.</p>
        </div>
        <section className="livebox-auth-card" aria-labelledby="livebox-auth-title">
          <div className="livebox-auth-heading">
            <p className="livebox-auth-kicker">KIWAMI ID</p>
            <h2 id="livebox-auth-title">{authMode === "signup" ? "CREATE ACCOUNT" : "WELCOME BACK"}</h2>
          </div>
          <div className="livebox-auth-tabs">
            <button type="button" className={authMode === "login" ? "active" : ""} onClick={() => { setAuthMode("login"); setMessage("Sign in to sync your KIWAMI ID, rankings and saved LIVEBOX scores."); }}>SIGN IN</button>
            <button type="button" className={authMode === "signup" ? "active" : ""} onClick={() => { setAuthMode("signup"); setMessage("Choose a player name and create your KIWAMI ID."); }}>CREATE ACCOUNT</button>
          </div>
          <form onSubmit={submitAuth} className="livebox-auth-form">
            {authMode === "signup" && <label>PLAYER NAME<input value={playerName} onChange={(e) => setPlayerName(e.target.value)} minLength={3} maxLength={18} required placeholder="Your player name" autoComplete="nickname" /></label>}
            <label>EMAIL ADDRESS<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" autoComplete="email" /></label>
            <label>PASSWORD<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="At least 8 characters" autoComplete={authMode === "signup" ? "new-password" : "current-password"} /></label>
            <button className="livebox-auth-primary" disabled={busy || !supabase}>{busy ? "PLEASE WAIT…" : authMode === "signup" ? "CREATE KIWAMI ACCOUNT" : "SIGN IN WITH EMAIL"}<span>→</span></button>
          </form>
          <div className="livebox-auth-divider"><span />OR<span /></div>
          <button type="button" className="livebox-auth-google" disabled={busy || !supabase} onClick={googleSignIn}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.01 13.22l7.98 6.19C11.88 13.72 17.42 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.74 7.18l7.73 6C44.43 37.93 46.98 31.8 46.98 24.55Z"/><path fill="#FBBC05" d="M9.99 28.59A14.4 14.4 0 0 1 9.22 24c0-1.59.27-3.13.77-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.58 10.78l7.41-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.58 0-12.12-4.22-14.01-10.09l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
            CONTINUE WITH GOOGLE
          </button>
          <p className="livebox-auth-message" role="status" aria-live="polite">{message}</p>
          <button type="button" className="livebox-auth-offline" onClick={onContinueOffline}>CONTINUE OFFLINE <span>→</span></button>
          <p className="livebox-auth-footnote">You can connect your KIWAMI ID later.</p>
        </section>
      </section>
      <div className="livebox-auth-copyright">© 2026 KIWAMI STUDIOS · LIVEBOX</div>
    </main>
  );
}
