/* Smooth, clearly visible mouse-driven depth parallax for KIWAMI's home nebula. */
(()=>{
  const root=document.querySelector(".cinematic-bg");
  if(!root) return;
  const layers=[...root.querySelectorAll("[data-depth]")];
  const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer=window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if(reduce||!layers.length) return;
  let targetX=0,targetY=0,currentX=0,currentY=0,scrollCurrent=0,scrollTarget=0,raf=0;
  const render=()=>{
    const dx=targetX-currentX,dy=targetY-currentY;
    currentX+=dx*.13; currentY+=dy*.13;
    const scroll=window.scrollY/Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
    scrollTarget=(Math.max(-1,Math.min(1,(scroll-.12)*1.2)))*22;
    scrollCurrent+=(scrollTarget-scrollCurrent)*.08;
    for(const layer of layers){
      const depth=Number(layer.dataset.depth)||1;
      layer.style.setProperty("--px",(currentX*depth*46).toFixed(2)+"px");
      layer.style.setProperty("--py",(currentY*depth*34+scrollCurrent*depth*.45).toFixed(2)+"px");
    }
    if(Math.abs(dx)>.015||Math.abs(dy)>.015||Math.abs(scrollTarget-scrollCurrent)>.02) raf=requestAnimationFrame(render);
    else raf=0;
  };
  const queue=()=>{if(!raf) raf=requestAnimationFrame(render);};
  if(finePointer){
    window.addEventListener("pointermove",e=>{
      targetX=(e.clientX/window.innerWidth-.5)*-1.6;
      targetY=(e.clientY/window.innerHeight-.5)*-1.3;
      queue();
    },{passive:true});
    document.documentElement.addEventListener("pointerleave",()=>{
      targetX=0;targetY=0;queue();
    });
  }
  window.addEventListener("scroll",queue,{passive:true});
  window.addEventListener("resize",queue,{passive:true});
  queue();
})();