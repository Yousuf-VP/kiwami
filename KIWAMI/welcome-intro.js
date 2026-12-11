(() => {
  const KEY = "kiwami_intro_seen_v1";
  const overlay = document.getElementById("welcomeIntro");
  if (!overlay) return;
  let step = 0;
  const slides = [
    {kicker:"01 / 03 · THE BEGINNING",title:"WELCOME TO<br><span>KIWAMI.</span>",description:"A space for bold ideas, interactive worlds, and games built with imagination and code."},
    {kicker:"02 / 03 · EXPLORE",title:"DISCOVER<br><span>NEW WORLDS.</span>",description:"Jump into browser games, experimental 3D experiences, and projects made to be explored."},
    {kicker:"03 / 03 · YOUR ID",title:"ONE ID.<br><span>EVERY WORLD.</span>",description:"Create your KIWAMI ID to connect your player profile and keep your game progress together."}
  ];
  let previousFocus = null;
  const finish = () => {
    try { localStorage.setItem(KEY, "1"); } catch {}
    overlay.hidden = true;
    document.body.classList.remove("welcome-intro-open");
    if (previousFocus?.focus) previousFocus.focus();
  };
  const render = () => {
    const slide = slides[step];
    document.getElementById("welcomeStep").textContent = slide.kicker;
    document.getElementById("welcomeTitle").innerHTML = slide.title;
    document.getElementById("welcomeDescription").textContent = slide.description;
    overlay.querySelectorAll(".welcome-dots i").forEach((dot,index) => dot.classList.toggle("active", index === step));
    document.getElementById("welcomeNext").innerHTML = step === slides.length - 1 ? 'ENTER KIWAMI <span>↗</span>' : 'NEXT <span>↗</span>';
  };
  const start = () => {
    let seen = false;
    try { seen = localStorage.getItem(KEY) === "1"; } catch { seen = true; }
    if (seen) return;
    previousFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add("welcome-intro-open");
    render();
    document.getElementById("welcomeNext").focus();
  };
  document.getElementById("welcomeNext").addEventListener("click", () => {
    if (step < slides.length - 1) { step += 1; render(); }
    else finish();
  });
  document.getElementById("welcomeSkip").addEventListener("click", finish);
  document.addEventListener("keydown", event => {
    if (overlay.hidden) return;
    if (event.key === "Escape") finish();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once:true});
  else start();
})();
