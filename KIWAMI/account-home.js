import {supabase} from "./shared/supabase.js";

const loginLink = document.getElementById("accountNavLogin");
const profileLink = document.getElementById("accountNavProfile");
const avatar = document.getElementById("accountNavAvatar");
const initial = document.getElementById("accountNavInitial");

function paintAccountNav(session) {
  const user = session?.user;
  if (!loginLink || !profileLink) return;
  loginLink.hidden = Boolean(user);
  profileLink.hidden = !user;
  if (!user) {
    avatar.hidden = true;
    avatar.removeAttribute("src");
    initial.hidden = false;
    initial.textContent = "K";
    return;
  }
  const picture = user.user_metadata?.avatar_url || user.user_metadata?.picture || "";
  if (picture) {
    avatar.src = picture;
    avatar.hidden = false;
    initial.hidden = true;
    avatar.onerror = () => {
      avatar.hidden = true;
      initial.hidden = false;
    };
  } else {
    avatar.hidden = true;
    initial.hidden = false;
    initial.textContent = String(user.user_metadata?.full_name || user.user_metadata?.name || user.email || "K").trim().charAt(0).toUpperCase();
  }
}

supabase.auth.getSession().then(({data,error}) => {
  if (!error) paintAccountNav(data.session);
});
supabase.auth.onAuthStateChange((_event, session) => {
  queueMicrotask(() => paintAccountNav(session));
});
