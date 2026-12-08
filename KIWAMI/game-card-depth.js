/* KIWAMI game-card depth interaction: restrained pointer tilt + lifted artwork. */
(()=>{
  const cards=[...document.querySelectorAll(".game-card")];
  if(!cards.length) return;
  const finePointer=window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduceMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduceMotion) return;

  cards.forEach(card=>{
    const art=card.querySelector(".game-art");
    if(!art) return;
    let bounds=null;
    const reset=()=>{
      card.style.setProperty("--card-rx","0deg");
      card.style.setProperty("--card-ry","0deg");
      card.style.setProperty("--image-x","0px");
      card.style.setProperty("--image-y","0px");
      card.style.setProperty("--shine-x","50%");
      card.style.setProperty("--shine-y","50%");
      card.classList.remove("is-tilting");
    };

    if(finePointer){
      card.addEventListener("pointerenter",()=>{
        bounds=card.getBoundingClientRect();
        card.classList.add("is-tilting");
      });
      card.addEventListener("pointermove",event=>{
        bounds=bounds||card.getBoundingClientRect();
        const x=Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width));
        const y=Math.max(0,Math.min(1,(event.clientY-bounds.top)/bounds.height));
        const dx=x-.5,dy=y-.5;
        card.style.setProperty("--card-rx",(-dy*5.5).toFixed(2)+"deg");
        card.style.setProperty("--card-ry",(dx*6.5).toFixed(2)+"deg");
        card.style.setProperty("--image-x",(dx*-10).toFixed(2)+"px");
        card.style.setProperty("--image-y",(dy*-8).toFixed(2)+"px");
        card.style.setProperty("--shine-x",(x*100).toFixed(1)+"%");
        card.style.setProperty("--shine-y",(y*100).toFixed(1)+"%");
      },{passive:true});
      card.addEventListener("pointerleave",()=>{bounds=null;reset();});
    }

    card.addEventListener("pointerdown",event=>{
      if(event.pointerType!=="mouse"&&event.pointerType!=="pen") return;
      card.classList.add("is-pressed");
    });
    const release=()=>card.classList.remove("is-pressed");
    card.addEventListener("pointerup",release);
    card.addEventListener("pointercancel",release);
    card.addEventListener("lostpointercapture",release);
    card.addEventListener("keydown",event=>{
      if(event.key==="Enter"||event.key===" " ) card.classList.add("is-pressed");
    });
    card.addEventListener("keyup",release);
    card.addEventListener("blur",release);
  });
})();