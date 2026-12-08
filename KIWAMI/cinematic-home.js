/* Lightweight pointer + scroll parallax for the KIWAMI home atmosphere. */
(()=> {
  const root=document.querySelector(".cinematic-bg");
  if(!root) return;
  const layers=[...root.querySelectorAll("[data-depth]")];
  const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse=window.matchMedia("(pointer: coarse)").matches;
  if(reduce) return;
  let tx=0,ty=0,sx=0,sy=0,raf=0;
  const update=()=>{
    raf=0;
    const scroll=Math.min(window.scrollY/(document.documentElement.scrollHeight-window.innerHeight||1),1);
    const scrollY=(scroll-.15)*-18;
    for(const layer of layers){
      const depth=Number(layer.dataset.depth)||1;
      const x=sx*depth;
      const y=sy*depth+scrollY*depth*.55;
      layer.style.setProperty("--px",x.toFixed(2)+"px");
      layer.style.setProperty("--py",y.toFixed(2)+"px");
    }
  };
  const queue=()=>{if(!raf) raf=requestAnimationFrame(update);};
  if(!coarse){
    window.addEventListener("pointermove",e=>{
      tx=(e.clientX/window.innerWidth-.5)*-22;
      ty=(e.clientY/window.innerHeight-.5)*-16;
      sx=tx; sy=ty; queue();
    },{passive:true});
  }
  window.addEventListener("scroll",queue,{passive:true});
  window.addEventListener("resize",queue,{passive:true});
  queue();
})();