import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../shoot-streak/supabase-config.js";
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:"kiwami-auth-v1"}});
export function getPlayerLevel(totalXp=0){return Math.max(1,Math.floor(Math.sqrt(Math.max(0,Number(totalXp)||0)/100)));}
export async function submitGameScore(gameId,score,details={}){
 const allowed=new Set(["dodge-core","hand-ninja","spell-realm","hand-labs"]);
 if(!allowed.has(gameId))throw new Error("Unknown KIWAMI game.");
 const value=Number(score);if(!Number.isSafeInteger(value)||value<0)throw new Error("Score must be a non-negative whole number.");
 const {data:{session},error:sessionError}=await supabase.auth.getSession();if(sessionError)throw sessionError;
 if(!session?.user)return {saved:false,reason:"sign-in-required"};
 const {error}=await supabase.rpc("submit_kiwami_game_score",{p_game_id:gameId,p_score:value,p_details:details&&typeof details==="object"?details:{}});
 if(error)throw error;return {saved:true};
}
