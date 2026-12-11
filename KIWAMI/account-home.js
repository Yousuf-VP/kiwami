import {supabase,getPlayerLevel} from "./shared/supabase.js";

// Home player card: keep the existing profile summary in sync with auth.
const card=document.getElementById("homePlayerCard");
if(card){
  const nameEl=document.getElementById("homePlayerName"),statusEl=document.getElementById("homePlayerStatus"),avatarEl=document.getElementById("homePlayerAvatar"),actionEl=document.getElementById("homePlayerAction"),statsEl=document.getElementById("homePlayerStats"),setNum=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=Number(value||0).toLocaleString();};
  async function renderHomeCard(session){
    if(!session?.user){nameEl.textContent="YOUR PLAYER PROFILE";statusEl.textContent="One account. Every world.";avatarEl.textContent="K";actionEl.href="./account.html";actionEl.innerHTML='CREATE ACCOUNT <span>↗</span>';statsEl.hidden=true;return;}
    const user=session.user;
    const {data:profile}=await supabase.from("player_profiles").select("username,total_xp").eq("id",user.id).maybeSingle();
    const xp=Number(profile?.total_xp||0);
    const [scores,dodge]=await Promise.all([supabase.from("game_scores").select("id").eq("player_id",user.id),supabase.from("dodge_core_best_scores").select("best_score").eq("player_id",user.id).maybeSingle()]);
    const records=(scores.data?.length||0)+(dodge.data?1:0),username=profile?.username||user.user_metadata?.username||"PLAYER";
    nameEl.textContent=username.toUpperCase();statusEl.textContent="KIWAMI ID CONNECTED · PLAYER PROFILE";avatarEl.textContent=username.slice(0,1).toUpperCase();actionEl.href="./account.html";actionEl.innerHTML='VIEW PROFILE <span>↗</span>';statsEl.hidden=false;
    setNum("homePlayerLevel",getPlayerLevel(xp));setNum("homePlayerGames",records);setNum("homePlayerXP",xp);
  }
  supabase.auth.getSession().then(({data,error})=>{if(!error)renderHomeCard(data.session).catch(()=>{});});
  supabase.auth.onAuthStateChange((_event,session)=>queueMicrotask(()=>renderHomeCard(session).catch(()=>{})));
}

// Account-aware navbar: Google avatar replaces the login link after sign-in.
const loginLink=document.getElementById("accountNavLogin");
const profileLink=document.getElementById("accountNavProfile");
const avatar=document.getElementById("accountNavAvatar");
const initial=document.getElementById("accountNavInitial");
function paintAccountNav(session){
  const user=session?.user;
  if(!loginLink||!profileLink)return;
  loginLink.hidden=Boolean(user);
  profileLink.hidden=!user;
  if(!user){avatar.hidden=true;avatar.removeAttribute("src");initial.hidden=false;initial.textContent="K";return;}
  const picture=user.user_metadata?.avatar_url||user.user_metadata?.picture||"";
  if(picture){
    avatar.src=picture;avatar.hidden=false;initial.hidden=true;
    avatar.onerror=()=>{avatar.hidden=true;initial.hidden=false;};
  }else{
    avatar.hidden=true;initial.hidden=false;
    initial.textContent=String(user.user_metadata?.full_name||user.user_metadata?.name||user.email||"K").trim().charAt(0).toUpperCase();
  }
}
supabase.auth.getSession().then(({data,error})=>{if(!error)paintAccountNav(data.session);});
supabase.auth.onAuthStateChange((_event,session)=>queueMicrotask(()=>paintAccountNav(session)));
