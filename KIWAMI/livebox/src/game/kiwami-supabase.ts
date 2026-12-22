export const KIWAMI_SUPABASE_URL = "https://ibtqyerlhplcrsbbsatx.supabase.co";
export const KIWAMI_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ZwiUtQCEJEXVAwVRoujbyA_COx9w5Bi";

let clientPromise: Promise<any> | null = null;

export function getKiwamiSupabase(): Promise<any> {
  if (!clientPromise) {
    const sdkUrl = "https://esm.sh/@supabase/supabase-js@2";
    clientPromise = import(/* @vite-ignore */ sdkUrl).then(({ createClient }) =>
      createClient(KIWAMI_SUPABASE_URL, KIWAMI_SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
        },
      }),
    );
  }
  return clientPromise;
}

export async function submitLiveboxScore(record: {
  score: number;
  mode: string;
  difficulty: string;
  durationSec: number;
  rounds: number;
  accuracy: number;
  coordination: number;
  reactionMs: number | null;
  input: string;
  challengeDone: boolean;
}) {
  const supabase = await getKiwamiSupabase();
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!data.session?.user) return { saved: false as const, reason: "sign-in-required" as const };

  const { error } = await supabase.rpc("submit_kiwami_game_score", {
    p_game_id: "livebox",
    p_score: Math.max(0, Math.round(record.score)),
    p_details: {
      mode: record.mode,
      difficulty: record.difficulty,
      duration_sec: record.durationSec,
      rounds: record.rounds,
      accuracy: record.accuracy,
      coordination: record.coordination,
      reaction_ms: record.reactionMs,
      input: record.input,
      challenge_done: record.challengeDone,
    },
  });
  if (error) throw error;
  return { saved: true as const };
}
