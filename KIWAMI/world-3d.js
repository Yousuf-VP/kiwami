/* KIWAMI real 3D scroll world — Three.js */
(async () => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = document.createElement("div");
  host.className = "kiwami-world3d";
  host.setAttribute("aria-hidden", "true");
  document.body.prepend(host);
  try {
    const T = await import("https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js");
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(50, innerWidth / innerHeight, .1, 260);
    camera.position.z = 15;
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: innerWidth > 700, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.1 : 1.5));
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    host.appendChild(renderer.domElement);
    scene.add(new T.AmbientLight(0xa9baff, 1.2));
    [[0x00eaff, 30, 5, 4, 8], [0x8b45ff, 38, -6, -2, -35], [0xff168e, 24, 4, 3, -95]].forEach(([c,p,x,y,z]) => {
      const l = new T.PointLight(c,p,55); l.position.set(x,y,z); scene.add(l);
    });
    const mat = (color, emissive, intensity=1) => new T.MeshStandardMaterial({color, metalness:.78, roughness:.22, emissive, emissiveIntensity:intensity});
    const cyan=mat(0x08212b,0x00b9d2,1.25), purple=mat(0x190d30,0x713bff,1.2), pink=mat(0x28091f,0xe90076,1), glass=new T.MeshPhysicalMaterial({color:0x18264a,metalness:.55,roughness:.12,transparent:true,opacity:.8,emissive:0x243c9b,emissiveIntensity:.7,clearcoat:1});
    const wireC=new T.MeshBasicMaterial({color:0x49edff,wireframe:true,transparent:true,opacity:.65});
    const wireP=new T.MeshBasicMaterial({color:0x9b6cff,wireframe:true,transparent:true,opacity:.55});
    const zones=[];
    function zone(p,x){const g=new T.Group();g.position.set(innerWidth<700?0:x,0,-p*165);scene.add(g);zones.push(g);return g;}
    function ring(g,r,t,m,rot=[0,0,0],scale=[1,1,1]){const o=new T.Mesh(new T.TorusGeometry(r,t,16,120),m);o.rotation.set(...rot);o.scale.set(...scale);g.add(o);return o;}
    function shard(g,x,y,z,s,m){const o=new T.Mesh(new T.IcosahedronGeometry(s,1),m);o.position.set(x,y,z);g.add(o);return o;}
    function orbit(g,r,n,m){for(let i=0;i<n;i++){const a=i/n*Math.PI*2,o=new T.Mesh(new T.SphereGeometry(.045+(i%4===0?.05:0),12,10),m);o.position.set(Math.cos(a)*r,Math.sin(a)*r,Math.sin(a*2)*.6);g.add(o);}}
    // Hero gateway
    const hero=zone(0,2.5); ring(hero,2.9,.06,cyan,[.28,.1,0],[1,.88,1]);ring(hero,2.35,.035,purple,[1.05,.15,.2],[1,.82,1]);ring(hero,1.72,.022,wireC,[.4,.8,.15]);
    const hc=new T.Mesh(new T.IcosahedronGeometry(1.05,2),glass);hero.add(hc);shard(hero,-3.2,1.8,-.8,.55,purple);shard(hero,3.1,-2.1,.5,.72,cyan);orbit(hero,3.55,18,pink);
    // Games constellation
    const games=zone(.205,-2.8);const cube=new T.Mesh(new T.BoxGeometry(2.1,2.1,2.1),glass);games.add(cube);const cw=new T.Mesh(new T.BoxGeometry(2.28,2.28,2.28),wireC);games.add(cw);
    shard(games,-2.5,1.7,-.4,.85,pink);shard(games,2.6,-1.5,.6,1.05,purple);ring(games,3.5,.035,wireP,[.6,.3,.4],[1,.72,1]);orbit(games,2.8,14,cyan);
    // Hand-labs orbital physics sculpture
    const labs=zone(.405,2.6);ring(labs,2.8,.065,pink,[.5,.4,.15],[1,.72,1]);ring(labs,2.2,.035,wireP,[1.1,.2,.6]);const lc=new T.Mesh(new T.DodecahedronGeometry(1.05,1),glass);labs.add(lc);
    shard(labs,-2.7,-1.8,.3,.72,cyan);shard(labs,2.8,1.9,-.5,.58,purple);orbit(labs,3.25,22,pink);
    // Studio monumental emblem
    const studio=zone(.61,-2.55);ring(studio,3.25,.075,cyan,[.15,.15,.1],[1,.92,1]);ring(studio,2.65,.045,purple,[1.15,.25,.4],[1,.75,1]);ring(studio,1.95,.025,wireC,[.5,1.05,.2]);
    const sc=new T.Mesh(new T.OctahedronGeometry(1.2,2),pink);studio.add(sc);orbit(studio,3.8,26,purple);
    // Developer crystalline core
    const dev=zone(.805,2.55);const dc=new T.Mesh(new T.IcosahedronGeometry(1.35,2),glass);dev.add(dc);ring(dev,2.55,.045,cyan,[.3,.4,.2],[1,.8,1]);ring(dev,3.15,.035,pink,[1.1,.2,.7],[1,.72,1]);ring(dev,1.85,.025,wireP,[.7,1,.4]);
    shard(dev,-2.8,1.8,-.2,.62,purple);shard(dev,2.9,-2,.4,.78,cyan);orbit(dev,3.55,20,pink);
    // Final portal
    const end=zone(.975,0);ring(end,4.1,.075,purple,[.2,.1,0],[1,.78,1]);ring(end,3.25,.045,cyan,[1,.3,.5],[1,.9,1]);ring(end,2.2,.03,pink,[.5,1,.2]);const ec=new T.Mesh(new T.SphereGeometry(1.15,40,28),glass);end.add(ec);
    // 3D depth particles across the entire camera journey
    const count=innerWidth<700?320:700, pos=new Float32Array(count*3);
    for(let i=0;i<count;i++){pos[i*3]=(Math.random()-.5)*25;pos[i*3+1]=(Math.random()-.5)*15;pos[i*3+2]=18-Math.random()*190;}
    const pg=new T.BufferGeometry();pg.setAttribute("position",new T.BufferAttribute(pos,3));const dust=new T.Points(pg,new T.PointsMaterial({color:0xb7c7ff,size:.035,transparent:true,opacity:.65}));scene.add(dust);
    let progress=0,target=0,px=0,py=0,tx=0,ty=0,raf=0,last=0;
    const read=()=>target=Math.max(0,Math.min(1,scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)));
    const resize=()=>{camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<700?58:50;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,innerWidth<700?1.1:1.5));renderer.setSize(innerWidth,innerHeight);const xs=[2.5,-2.8,2.6,-2.55,2.55,0];zones.forEach((g,i)=>g.position.x=innerWidth<700?0:xs[i]);};
    addEventListener("scroll",read,{passive:true});addEventListener("resize",resize,{passive:true});
    addEventListener("pointermove",e=>{if(matchMedia("(hover:hover) and (pointer:fine)").matches){tx=(e.clientX/innerWidth-.5)*.5;ty=(e.clientY/innerHeight-.5)*.3;}},{passive:true});
    function draw(time){raf=0;if(document.hidden)return;const dt=last?Math.min((time-last)/1000,.04):.016;last=time;
      if(!reduced){progress+=(target-progress)*Math.min(1,dt*3.8);px+=(tx-px)*.045;py+=(ty-py)*.045;}
      camera.position.set(px*2.2,-py*1.5,15-progress*165);camera.lookAt(px*1.2,-py,camera.position.z-24);
      if(!reduced){const t=time*.00022;hero.rotation.y=t*.55;hc.rotation.x+=dt*.18;hc.rotation.y+=dt*.25;games.rotation.y=-t*.6;cube.rotation.x+=dt*.12;cube.rotation.y+=dt*.2;cw.rotation.copy(cube.rotation);labs.rotation.y=t*.5;lc.rotation.x+=dt*.15;lc.rotation.z+=dt*.2;studio.rotation.y=-t*.42;sc.rotation.x+=dt*.22;sc.rotation.y+=dt*.18;dev.rotation.y=t*.58;dc.rotation.x+=dt*.16;dc.rotation.y+=dt*.24;end.rotation.y=-t*.35;ec.rotation.y+=dt*.12;dust.rotation.z=t*.06;}
      renderer.render(scene,camera);if(!reduced)raf=requestAnimationFrame(draw);
    }
    document.addEventListener("visibilitychange",()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else if(!reduced&&!raf){last=0;raf=requestAnimationFrame(draw);}});
    resize();read();if(reduced)draw(0);else raf=requestAnimationFrame(draw);
  } catch(err){host.remove();console.warn("KIWAMI 3D scene unavailable; standard page remains active.",err);}
})();
