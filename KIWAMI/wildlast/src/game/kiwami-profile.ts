import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://ibtqyerlhplcrsbbsatx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ZwiUtQCEJEXVAwVRoujbyA_COx9w5Bi";

export const kiwamiSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type KiwamiPlayerProfile = {
  id: string;
  username: string;
  totalXp: number;
  email: string;
};

export async function readKiwamiPlayerProfile() {
  const { data, error } = await kiwamiSupabase.auth.getSession();
  if (error) throw error;
  const user = data.session?.user;
  if (!user) return null;
  const { data: row, error: profileError } = await kiwamiSupabase
    .from("player_profiles")
    .select("id, username, total_xp")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  return {
    id: user.id,
    username: row?.username || user.user_metadata?.username || "PLAYER",
    totalXp: Number(row?.total_xp || 0),
    email: user.email || "",
  } satisfies KiwamiPlayerProfile;
}
