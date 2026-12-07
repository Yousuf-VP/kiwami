import * as THREE from 'three';
import { Water } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/objects/Water.js';

/**
 * OAKHAVEN — complete environment generator.
 * A coherent valley settlement: central market green, fortified gate,
 * trade street, riverside mill, chapel rise, farms and layered woodland.
 * All placements sample the same terrainHeightAt() function as the player.
 */
export function buildOakhavenWorld({ THREE: T = THREE, scene, terrainHeightAt, obstacles = [] }) {
  const rand = (() => { let s = 0x0a4b3c21; return (a=0,b=1) => { s=(s*1664525+1013904223)>>>0; return a+(b-a)*(s/4294967296); }; })();
  const clamp = T.MathUtils.clamp;
  const smooth = (a,b,v) => { const t=clamp((v-a)/(b-a),0,1); return t*t*(3-2*t); };
  const groundY = (x,z,offset=.04) => terrainHeightAt(x,z)+offset;
  // Shared collision registry: local-space oriented rectangles for solid world props.
  const addCollider=(x,z,halfX,halfZ=halfX,angle=0)=>obstacles.push({x,z,halfX,halfZ,angle});
  const group = new T.Group(); group.name='Oakhaven — complete world'; scene.add(group);
  const mat = (color, roughness=.9, metalness=0, extra={}) => { if (typeof metalness === 'object') { extra=metalness; metalness=0; } return new T.MeshStandardMaterial({color,roughness,metalness,...extra}); };
  // User-provided Oakhaven masonry texture (stored in KIWAMI/assets).
  const stoneTexture=new T.TextureLoader().load(new URL('../../assets/stone.jpg',import.meta.url).href);
  stoneTexture.wrapS=T.RepeatWrapping;stoneTexture.wrapT=T.RepeatWrapping;
  stoneTexture.repeat.set(2,2);stoneTexture.colorSpace=T.SRGBColorSpace;stoneTexture.anisotropy=8;
  // User-provided wood, plank and rock textures from KIWAMI/assets.
  const woodTexture=new T.TextureLoader().load(new URL('../../assets/wood.jpg',import.meta.url).href);
  const plankTexture=new T.TextureLoader().load(new URL('../../assets/plank.jpg',import.meta.url).href);
  const rockTexture=new T.TextureLoader().load(new URL('../../assets/rock.jpg',import.meta.url).href);
  for(const tex of [woodTexture,plankTexture,rockTexture]){tex.wrapS=T.RepeatWrapping;tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;}
  woodTexture.repeat.set(2,2);plankTexture.repeat.set(2,2);rockTexture.repeat.set(1.4,1.4);
  const stone = mat(0xffffff,.94,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.025}), wallStone=mat(0xffffff,.94,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.025,side:T.DoubleSide}), paleStone=mat(0xc8bea9,.92,{map:stoneTexture}), darkStone=mat(0x77736a,.98,{map:stoneTexture});
  // No flat white plaster: every cottage wall and gable uses the user's stone texture.
  const plasterMat=mat(0xb8a98e,.98,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.022,side:T.DoubleSide});
  // Bark is reserved for tree trunks; exposed building timber uses a clean wood tone.
  const rockMat=mat(0xffffff,.99,{map:rockTexture,bumpMap:rockTexture,bumpScale:.075});
  // The supplied plank texture is used across visible carpentry, not only roof shingles.
  // Keep bark on wood.jpg; use plank.jpg for cut timber, doors, stalls, bridges and rails.
  const timber=mat(0xffffff,.9,{map:plankTexture,bumpMap:plankTexture,bumpScale:.018}), timberLight=mat(0xffffff,.86,{map:plankTexture,bumpMap:plankTexture,bumpScale:.012}), roof=mat(0xffffff,.96,{map:plankTexture,bumpMap:plankTexture,bumpScale:.012}), roofWarm=mat(0xffffff,.95,{map:plankTexture,bumpMap:plankTexture,bumpScale:.012});
  const iron=mat(0x353d3b,.62,.58), glass= new T.MeshPhysicalMaterial({color:0x9dc5c8,roughness:.18,metalness:.1,transmission:.08,transparent:true,opacity:.9});
  const grassMats=[mat(0x6c8247,1),mat(0x819454,1),mat(0x536d3e,1),mat(0x9a9a5d,1)];
  const earthTexture=makeTexture('#927650',['#c1a17a','#655039','#ad9068'],6500,512);
  // User-provided Oakhaven ground texture (stored in KIWAMI/assets).
  const grassTexture=new T.TextureLoader().load(new URL('../../assets/GRASS.jpg',import.meta.url).href);
  grassTexture.wrapS=T.RepeatWrapping;grassTexture.wrapT=T.RepeatWrapping;
  grassTexture.repeat.set(20,20);grassTexture.colorSpace=T.SRGBColorSpace;grassTexture.anisotropy=8;
  const earthNormal=normalFrom(earthTexture,1.4), earthRough=roughnessFrom(earthTexture,232,18);
  // TextureLoader images arrive asynchronously; do not draw woodTexture into
  // canvases during world construction. Use the colour map directly for bark.
  const barkMat=new T.MeshStandardMaterial({color:0xd0a078,map:woodTexture,bumpMap:woodTexture,bumpScale:.012,roughness:.96});
  const leafShape=new T.Shape();leafShape.moveTo(0,0);leafShape.quadraticCurveTo(.18,.16,.43,.36);leafShape.quadraticCurveTo(.22,.42,0,.57);leafShape.quadraticCurveTo(-.18,.42,-.43,.36);leafShape.quadraticCurveTo(-.18,.16,0,0);
  const leafGeo=new T.ShapeGeometry(leafShape,4);leafGeo.translate(0,.285,0);
  const leafMat=mat(0xffffff,.96,{side:T.DoubleSide});
  function makeTexture(base,colors,count,size){
    const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');
    ctx.fillStyle=base;ctx.fillRect(0,0,size,size);
    for(let i=0;i<count;i++){const x=rand(0,size),y=rand(0,size),r=rand(.6,3.8);ctx.globalAlpha=rand(.08,.28);ctx.fillStyle=colors[i%colors.length];ctx.beginPath();ctx.ellipse(x,y,r*rand(1,3),r,rand(0,Math.PI),0,Math.PI*2);ctx.fill();}
    ctx.globalAlpha=1;const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  }
  function normalFrom(tex,strength=1.4){
    const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(tex.image,0,0,256,256);
    const im=ctx.getImageData(0,0,256,256),src=new Uint8ClampedArray(im.data);
    const lum=(x,y)=>{const k=(clamp(y,0,255)*256+clamp(x,0,255))*4;return (src[k]*.299+src[k+1]*.587+src[k+2]*.114)/255;};
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){const dx=(lum(x+1,y)-lum(x-1,y))*strength,dy=(lum(x,y+1)-lum(x,y-1))*strength,nx=-dx,ny=-dy,n=Math.hypot(nx,ny,1),k=(y*256+x)*4;im.data[k]=(nx/n*.5+.5)*255;im.data[k+1]=(ny/n*.5+.5)*255;im.data[k+2]=(1/n*.5+.5)*255;im.data[k+3]=255;}
    ctx.putImageData(im,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.copy(tex.repeat);return t;
  }
  function roughnessFrom(tex,base=225,contrast=20){
    const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');ctx.drawImage(tex.image,0,0,256,256);const im=ctx.getImageData(0,0,256,256);
    for(let i=0;i<im.data.length;i+=4){const l=(im.data[i]*.299+im.data[i+1]*.587+im.data[i+2]*.114)/255,v=clamp(base+(l-.5)*contrast+rand(-8,8),110,250);im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255;}
    ctx.putImageData(im,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.copy(tex.repeat);return t;
  }
  function mesh(geo,material,parent=group,x=0,y=0,z=0,cast=true,receive=true){
    const m=new T.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=receive;parent.add(m);return m;
  }
  function box(parent,material,x,y,z,w,h,d,ry=0){
    const m=mesh(new T.BoxGeometry(w,h,d),material,parent,x,y,z);m.rotation.y=ry;return m;
  }
  // Hand-built architectural surfaces: irregular stone courses and shaped gable ends.
  // These are authored BufferGeometry meshes, not stacks of primitive blocks.
  function wallPanel(parent, material, width, height, depth, x, y, z, seed=0) {
    const v=[], uv=[], idx=[]; const rows=7, cols=9;
    const jitter=(a,b)=>Math.sin((a+1)*12.9898+(b+1)*78.233+seed*37.719)*.035;
    for(let side=0;side<2;side++) for(let r=0;r<=rows;r++) for(let col=0;col<=cols;col++){
      const u=col/cols, t=r/rows, edge=(col===0||col===cols||r===0||r===rows)?0:jitter(col,r);
      v.push((u-.5)*width+edge, t*height+edge*.5, (side?1:-1)*depth*.5);
      uv.push(u*2,t*1.6);
    }
    const layer=(rows+1)*(cols+1);
    for(let side=0;side<2;side++) for(let r=0;r<rows;r++) for(let col=0;col<cols;col++){
      const a=side*layer+r*(cols+1)+col,b=a+1,d=a+cols+1,e=d+1;
      if((r+col+side)%2){idx.push(a,d,b,b,d,e);}else{idx.push(a,d,e,a,e,b);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const m=mesh(g,material,parent,x,y,z);return m;
  }
  function gableInfill(parent, material, width, baseY, peakY, depth, z) {
    const v=[-width/2,baseY,z-depth/2,width/2,baseY,z-depth/2,0,peakY,z-depth/2,-width/2,baseY,z+depth/2,width/2,baseY,z+depth/2,0,peakY,z+depth/2];
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex([0,1,2,3,5,4,0,3,4,0,4,1,1,4,5,1,5,2,2,5,3,2,3,0]);g.computeVertexNormals();
    return mesh(g,material,parent);
  }
  // Build a true two-plane pitched roof. Each slope runs from the ridge to
  // the eaves; shingles follow the slope instead of floating above the walls.
  // Fully tiled pitched roofs: continuous underlay, individually staggered
  // plank shingles, substantial eaves and finished bargeboards.
  function gableRoof(parent,w,d,eaveY,ridgeY,material,trim=timberLight){
    const run=w*.56,rise=ridgeY-eaveY,slope=Math.atan2(rise,run);
    const depth=d+1.05,over=.42,rows=7,columns=Math.ceil(depth/.92);
    const tileGeometry=new T.BoxGeometry(.88,.075,.86);
    const tileCount=rows*columns*2;
    const tiles=new T.InstancedMesh(tileGeometry,material,tileCount);
    const dummy=new T.Object3D();
    let index=0;
    for(const side of [-1,1]){
      const vertices=[
        0,ridgeY,-depth*.5,
        side*(run+over),eaveY-.08,-depth*.5,
        side*(run+over),eaveY-.08,depth*.5,
        0,ridgeY,depth*.5
      ];
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));
      geo.setIndex(side===1?[0,2,1,0,3,2]:[0,1,2,0,2,3]);geo.computeVertexNormals();
      mesh(geo,material,parent,0,0,0,true,true);
      for(let row=0;row<rows;row++){
        const t=(row+.5)/rows;
        for(let col=0;col<columns;col++){
          const z=-depth*.5+(col+.5)*depth/columns+(row%2)*.12;
          dummy.position.set(side*run*t,ridgeY-rise*t+.12,z);
          dummy.rotation.set(0,0,-side*slope);
          dummy.updateMatrix();tiles.setMatrixAt(index++,dummy.matrix);
        }
      }
      const fascia=mesh(new T.BoxGeometry(.2,.28,depth+.25),trim,parent,side*(run+over),eaveY-.03,0);
      fascia.castShadow=true;
      for(const z of [-depth*.5,depth*.5]){
        const barge=mesh(new T.BoxGeometry(Math.hypot(run+over,rise),.2,.18),trim,parent,side*(run+over)*.5,(ridgeY+eaveY)*.5,z);
        barge.rotation.z=-side*slope;
      }
    }
    tiles.instanceMatrix.needsUpdate=true;
    tiles.castShadow=true;tiles.receiveShadow=true;parent.add(tiles);
    box(parent,trim,0,ridgeY+.1,0,.34,.22,depth+.25);
  }
  // House footprints are shared by terrain grading and the cottage builder.
  const homes=[
    [-13,-14,7.5,8,-.2,0],[18,-24,7,8,.08,1],[13,-14,8,9,.28,0],
    [-34,17,7,8,.42,1],[17,1,7.5,8,-.4,0],[-23,25,7,8,.22,0],[12,18,7.5,8,-.18,1],
    [20,42,8,9,.12,0],[27,-41,8,9,-.25,1],[-30,-22,7,8,.5,0]
  ];
  const terrainHousePads=[...homes,[10,-34,10,11,0,1]];
  // Heightfield meadow with a real rolling profile; no flat overlay plane.
  const terrainGeo=new T.PlaneGeometry(150,150,300,300),pos=terrainGeo.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=-pos.getY(i);
    let height=terrainHeightAt(x,z);
    // Grade a smooth, rotated rectangular pad beneath every cottage so its
    // plinth rests on terrain instead of hovering over a sloped heightfield.
    for(const [hx,hz,w,d,angle] of terrainHousePads){
      const dx=x-hx,dz=z-hz,c=Math.cos(angle),s=Math.sin(angle);
      const localX=c*dx-s*dz,localZ=s*dx+c*dz;
      const edge=Math.max(Math.abs(localX)/(w*.5+.9),Math.abs(localZ)/(d*.5+.9));
      const blend=1-smooth(1,1.48,edge);
      if(blend>0){
        const padHeight=terrainHeightAt(hx,hz);
        height=height+(padHeight-height)*blend;
      }
    }
    pos.setZ(i,height);
  }
  terrainGeo.computeVertexNormals();
  const terrainNormals=terrainGeo.attributes.normal;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=-pos.getY(i),h=pos.getZ(i);
    const slope=1-Math.max(0,Math.min(1,terrainNormals.getZ(i)));
    const high=Math.max(0,Math.min(1,(h-4)/10));
    const variation=.94+Math.sin(x*.19+z*.13)*.035+Math.cos(z*.21-x*.09)*.025;
    const rockBlend=Math.max(high*.62,Math.min(.72,slope*1.8));
    const meadow=[.83*variation,.88*variation,.73*variation],stoneTint=[.66,.65,.57];
    colors.push(meadow[0]*(1-rockBlend)+stoneTint[0]*rockBlend,
      meadow[1]*(1-rockBlend)+stoneTint[1]*rockBlend,
      meadow[2]*(1-rockBlend)+stoneTint[2]*rockBlend);
  }
  terrainGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const terrainMat=new T.MeshStandardMaterial({map:grassTexture,vertexColors:true,roughness:1});
  const terrain=mesh(terrainGeo,terrainMat,group);terrain.rotation.x=-Math.PI/2;terrain.receiveShadow=true;
  // Distant valley skirt and layered hills frame the play space.
  const horizon=mesh(new T.CylinderGeometry(94,112,20,64,1,true),mat(0x77845d,1,{side:T.BackSide}),group,0,-2,0,false,true);
  // Distant valley rim: irregular layered ridges replace the repetitive cone mountains.
  const ridgeMats=[mat(0x65734e,1),mat(0x77815b,1),mat(0x56694b,1)];
  for(let i=0;i<30;i++){
    const a=i/30*Math.PI*2,r=72+rand(-2,5),x=Math.cos(a)*r,z=Math.sin(a)*r;
    const width=rand(8,15),depth=rand(7,13),height=rand(10,19),segments=18,rings=5;
    const vertices=[],indices=[];
    for(let ring=0;ring<=rings;ring++){
      const t=ring/rings,radial=1-t*.88;
      for(let j=0;j<segments;j++){
        const ang=j/segments*Math.PI*2;
        const irregular=1+Math.sin(ang*3+i*1.7)*.12+Math.cos(ang*5-i)*.07;
        vertices.push(Math.cos(ang)*width*.5*radial*irregular,height*(1-t)+Math.sin(ang*2+i)*.45*radial,Math.sin(ang)*depth*.5*radial*irregular);
      }
    }
    for(let ring=0;ring<rings;ring++)for(let j=0;j<segments;j++){
      const n=(j+1)%segments,q=ring*segments+j,qn=ring*segments+n,up=(ring+1)*segments+j,upn=(ring+1)*segments+n;
      indices.push(q,up,qn,qn,up,upn);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
    const ridge=mesh(geo,ridgeMats[i%ridgeMats.length],group,x,terrainHeightAt(x,z)-.5,z,false,true);
    ridge.rotation.y=rand(0,6.28);ridge.scale.set(1,rand(.85,1.25),1.15);
  }
  // Terrain-aware ribbons create connected roads, tracks and verges.
  const pathMat=new T.MeshStandardMaterial({map:earthTexture,normalMap:earthNormal,roughnessMap:earthRough,normalScale:new T.Vector2(.35,.35),roughness:1});
  const vergeMat=mat(0x7e8953,1);
  function ribbon(points,width,material=pathMat,offset=.065,segments=70){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],groundY(p[0],p[1],offset),p[1])));
    const v=[],uv=[],idx=[];
    for(let i=0;i<=segments;i++){const t=i/segments,p=curve.getPoint(t),tan=curve.getTangent(t),side=new T.Vector3(-tan.z,0,tan.x).normalize(),w=width*(.93+.07*Math.sin(t*Math.PI*2));const lx=p.x+side.x*w/2,lz=p.z+side.z*w/2,rx=p.x-side.x*w/2,rz=p.z-side.z*w/2;v.push(lx,groundY(lx,lz,offset),lz,rx,groundY(rx,rz,offset),rz);uv.push(0,t*10,1,t*10);if(i<segments){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return mesh(g,material,group,0,0,0,false,true);
  }
  const mainRoad=[[0,72],[1,48],[0,28],[-2,12],[0,-5],[3,-25],[0,-48],[4,-72]];
  const westRoad=[[0,18],[-12,15],[-25,8],[-39,2],[-54,-2]];
  const eastRoad=[[1,-8],[14,-9],[25,-13],[34,-19],[42,-27]];
  const chapelRoad=[[-1,-24],[-12,-29],[-24,-32],[-35,-34]];
  const farmRoad=[[-3,25],[-15,33],[-27,39],[-43,44]];
  const northRiverRoad=[[0,33],[12,34],[24,33],[35,30]];
  const innLane=[[0,-32],[5,-33],[10,-34]];
  ribbon(mainRoad,4.8);ribbon(westRoad,3.0);ribbon(eastRoad,3.1);ribbon(chapelRoad,2.7);ribbon(farmRoad,2.8);ribbon(northRiverRoad,2.8);ribbon(innLane,2.1);
  // Fine shoulders soften the edges of the cart roads.
  for(const [pts,w] of [[mainRoad,4.8],[westRoad,3],[eastRoad,3.1],[chapelRoad,2.7],[farmRoad,2.8],[northRiverRoad,2.8],[innLane,2.1]]){
    const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],groundY(p[0],p[1],.075),p[1])));
    for(const side of [-1,1]){const edge=c.getPoints(50).map((p,i)=>{const t=c.getTangent(i/50),n=new T.Vector3(-t.z,0,t.x).normalize();return [p.x+n.x*side*w*.58,p.z+n.z*side*w*.58];});ribbon(edge,.22,vergeMat,.045,50);}
  }
  // Central market green and cobbled square.
  const squareMat=mat(0x777568,.98);
  const square=mesh(new T.CircleGeometry(10.5,64),squareMat,group,0,groundY(0,0,.045),0,false,true);square.rotation.x=-Math.PI/2;
  const cobbleMat=mat(0x99927f,.96);
  for(let i=0;i<76;i++){const a=i*2.399,r=rand(4.8,9.4),x=Math.cos(a)*r,z=Math.sin(a)*r,y=groundY(x,z,.13),s=rand(.22,.48);const c=mesh(new T.IcosahedronGeometry(s,1),i%4?cobbleMat:paleStone,group,x,y,z,false,true);c.scale.y=.22;c.rotation.y=rand(0,6.28);}
  // A low circular stone fountain marks the village centre.
  const fountain=new T.Group();fountain.position.set(0,groundY(0,0),0);group.add(fountain);
  addCollider(0,0,2.45,2.45);
  mesh(new T.CylinderGeometry(2.25,2.5,.75,48),paleStone,fountain,0,.38,0);
  mesh(new T.CylinderGeometry(1.86,1.95,.12,48),darkStone,fountain,0,.79,0);
  const waterMat=new T.MeshPhysicalMaterial({color:0x5b9ca5,roughness:.16,metalness:.12,clearcoat:.8,transparent:true,opacity:.92});
  const water=mesh(new T.CircleGeometry(1.72,32),waterMat,fountain,0,.86,0,false,false);water.rotation.x=-Math.PI/2;
  mesh(new T.CylinderGeometry(.22,.35,1.2,8),paleStone,fountain,0,1.4,0);
  mesh(new T.SphereGeometry(.42,12,10),mat(0x8fb8b0,.18,.3),fountain,0,2.05,0,false,false);
  // Landmark oak with a visible branching structure and leaf-card clusters.
  function tree(x,z,scale=1,seed=0,autumn=false){
    const g=new T.Group();g.position.set(x,groundY(x,z,0),z);g.scale.setScalar(scale);group.add(g);
    const bark=barkMat;
    const h=rand(6.8,8.5),tr=mesh(new T.CylinderGeometry(.28,.72,h,18,6),bark,g,0,h/2,0);
    const branchGeo=new T.CylinderGeometry(.045,.17,1,10,2),dummy=new T.Object3D(),up=new T.Vector3(0,1,0),branches=new T.InstancedMesh(branchGeo,bark,10);
    for(let i=0;i<10;i++){const a=i*2.399+seed,sy=h*rand(.48,.72),start=new T.Vector3(0,sy,0),end=new T.Vector3(Math.cos(a)*rand(1.8,3.2),sy+rand(1.1,2.1),Math.sin(a)*rand(1.8,3.2)),d=end.clone().sub(start);dummy.position.copy(start).add(end).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(up,d.clone().normalize());dummy.scale.set(1,d.length(),1);dummy.updateMatrix();branches.setMatrixAt(i,dummy.matrix);}
    branches.castShadow=true;g.add(branches);
    const leafColors=autumn?[0x8c7041,0xa18a4c,0x657442]:[0x526d3d,0x6f8747,0x8b9952,0x3f5b35];
    const leafMats=leafColors.map(c=>mat(c,.96,{side:T.DoubleSide}));
    const leafShape=new T.Shape();leafShape.moveTo(0,0);leafShape.quadraticCurveTo(.18,.16,.43,.36);leafShape.quadraticCurveTo(.22,.42,0,.57);leafShape.quadraticCurveTo(-.18,.42,-.43,.36);leafShape.quadraticCurveTo(-.18,.16,0,0);
    const leaves=new T.InstancedMesh(leafGeo,leafMat,360),leafDummy=new T.Object3D();
    for(let i=0;i<360;i++){const a=rand(0,Math.PI*2),u=rand(-1,1),r=Math.sqrt(1-u*u)*rand(.3,3.8);leafDummy.position.set(Math.cos(a)*r,h*.68+u*2.05,Math.sin(a)*r);leafDummy.rotation.set(rand(-.7,.7),rand(0,6.28),rand(-.8,.8));const s=rand(.55,1.2);leafDummy.scale.set(s,s,s);leafDummy.updateMatrix();leaves.setMatrixAt(i,leafDummy.matrix);leaves.setColorAt(i,new T.Color(leafColors[Math.floor(rand(0,leafColors.length))]));}
    leaves.instanceMatrix.needsUpdate=true;leaves.castShadow=true;g.add(leaves);
    addCollider(x,z,.72*scale,.72*scale);
    return g;
  }
  tree(-8,-7,1.12,2);tree(8,-7,.78,5);tree(-25,14,.8,1);tree(25,10,.85,4);
  // Detailed half-timber cottages; all fronts face their connected lane.
  function cottage(x,z,w=7,d=8,angle=0,kind=0){
    const g=new T.Group();g.position.set(x,groundY(x,z),z);g.rotation.y=angle;group.add(g);
    // Raised rubble-stone plinth with individually coursed foundation blocks.
    box(g,darkStone,0,.29,0,w+.75,.62,d+.75);
    // The continuous plinth is the finished foundation; remove the
    // detached course blocks that previously protruded beyond its edges.
    // Close all four wall faces. Double-sided stone avoids accidental back-face culling.
    // Limewashed upper storey over a heavy, textured stone ground floor.
    // Separate masonry panels give every elevation a believable material break.
    // Four separate thick wall elevations; each panel has two faces with a real masonry depth.
    for(const side of [-1,1]){
      wallPanel(g,plasterMat,w,3.8,.24,0,.42,side*(d/2-.12),Math.round(x*13+z*7)+side*11);
      const sideWall=wallPanel(g,plasterMat,d,3.8,.24,side*(w/2-.12),.42,0,Math.round(x*13+z*7)+side*19);
      sideWall.rotation.y=Math.PI/2;
      wallPanel(g,wallStone,w,1.52,.28,0,.42,side*(d/2-.14),Math.round(x*9+z*5)+side*3);
      const returnStone=wallPanel(g,wallStone,d,1.52,.28,side*(w/2-.14),.42,0,Math.round(x*9+z*5)-side*7);
      returnStone.rotation.y=Math.PI/2;
    }
    // Thick front and rear gables, plus the two side gables.
    for(const side of [-1,1]){
      gableInfill(g,plasterMat,w,3.9,6.55,.22,side*(d/2-.11));
      const sideGable=gableInfill(g,plasterMat,d,3.9,6.55,.22,0);
      sideGable.position.x=side*(w/2-.11);sideGable.rotation.y=Math.PI/2;
    }
    // Exposed half-timber frame, diagonal braces and corner posts.
    for(const xx of [-w*.47,w*.47,0])box(g,timber,xx,2.08,d/2+.16,.2,3.92,.23);
    for(const yy of [.62,2.05,3.72])box(g,timber,0,yy,d/2+.17,w+.12,.17,.22);
    for(const xx of [-w*.43,w*.43]){
      const brace=box(g,timber,xx,2.85,d/2+.2,.15,1.85,.19);brace.rotation.z=xx<0?-.68:.68;
    }
    // The timber frame wraps around both side elevations, not just the facade.
    for(const side of [-1,1]){
      for(const zz of [-d*.46,0,d*.46])box(g,timber,side*(w/2+.16),2.05,zz,.22,3.9,.22);
      for(const yy of [.62,2.05,3.72])box(g,timber,side*(w/2+.17),yy,0,.22,.17,d+.12);
      for(const zz of [-d*.34,d*.34]){
        const brace=box(g,timber,side*(w/2+.2),2.82,zz,.18,1.55,.16);
        brace.rotation.x=zz<0?-.62:.62;
      }
    }
    const roofMat=kind%2?roofWarm:roof;
    gableRoof(g,w,d,4.05,6.55,roofMat,timber);
    // Deep eaves, fascia and visible rafter tails.
    for(const side of [-1,1]){
      box(g,timber,0,4.05,side*(d/2+.48),w+1,.2,.2);
      for(let i=0;i<Math.ceil(w/1.3);i++)box(g,timber,-w/2+i*1.3,3.98,side*(d/2+.3),.13,.24,.65);
    }
    // Recessed timber door, stone lintel and two-step threshold.
    box(g,timber,-w*.2,1.62,d/2+.2,1.28,2.55,.22);
    box(g,mat(0x49352b,.9),-w*.2,1.62,d/2+.325,.91,2.18,.035);
    box(g,iron,-w*.2+.28,1.68,d/2+.37,.08,.08,.08);
    box(g,paleStone,-w*.2,2.95,d/2+.23,1.55,.2,.38);
    for(let step=0;step<2;step++)box(g,paleStone,-w*.2,.18+step*.14,d/2+.62+step*.36,1.65,.22,.55);
    // Leaded windows, shutters, sill and lintel.
    for(const wx of [w*.2,w*.4]){
      box(g,timber,wx,2.62,d/2+.19,1.18,1.48,.2);
      box(g,glass,wx,2.64,d/2+.31,.78,1.04,.045);
      box(g,timber,wx-.43,2.64,d/2+.35,.09,1.08,.09);box(g,timber,wx+.43,2.64,d/2+.35,.09,1.08,.09);
      box(g,timber,wx,2.64,d/2+.36,.08,1.08,.09);
      box(g,timber,wx,2.08,d/2+.35,.92,.09,.1);box(g,paleStone,wx,1.98,d/2+.25,1.38,.16,.36);
      for(const side of [-1,1]){box(g,timber,wx+side*.68,2.64,d/2+.2,.3,1.18,.1);for(let sl=0;sl<4;sl++)box(g,timber,wx+side*.68,2.25+sl*.24,d/2+.26,.25,.045,.11);}
    }
    // Small projecting porch canopy with timber brackets.
    box(g,roofMat,-w*.2,3.45,d/2+.85,2.25,.16,1.35);
    for(const side of [-1,1]){const post=box(g,timber,-w*.2+side*.92,1.8,d/2+1.32,.14,3.3,.14);const bracket=box(g,timber,-w*.2+side*.53,3.05,d/2+1.08,.12,.85,.12);bracket.rotation.z=side*.62;}
    const chimney=box(g,paleStone,w*.28,6.15,-d*.2,.82,2.1,.9);box(g,darkStone,w*.28,7.23,-d*.2,.96,.18,1.02);
    // Warm lanterns flanking the entry.
    for(const side of [-1,1]){
      const lx=-w*.2+side*1.05,ly=2.45,lz=d/2+.48;
      box(g,iron,lx,ly,lz,.16,.22,.16);
      const glow=mesh(new T.BoxGeometry(.22,.3,.22),mat(0xffc36e,.35,{emissive:0xff8a32,emissiveIntensity:1.5}),g,lx,ly-.13,lz);
    }
    // Rotated rectangular footprint covers the complete house, including its doorway.
    addCollider(x,z,w*.5+.62,d*.5+.62,angle);
    return g;
  }
  // Settlement arranged in deliberate blocks around the green, leaving clear lanes.
  homes.forEach(h=>cottage(...h));
  // Market heart: paved irregular square, central well and covered trading stalls.
  const market=new T.Group();market.position.set(0,groundY(0,0,.06),0);group.add(market);
  // Sink the platform's structural stone mass into the terrain so only the
  // finished paving remains visible above ground. Both foundation and paving
  // use the supplied stone.jpg with subtle bump detail.
  const plazaMat=mat(0xffffff,.94,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.018}),plazaEdge=mat(0xd0c8b7,.98,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.024});
  box(market,plazaEdge,0,-.12,0,19,.42,16);
  for(let row=0;row<7;row++)for(let col=0;col<9;col++){
    const x=-8.2+col*2.05+(row%2)*.18,z=-6+row*2;
    const tile=box(market,plazaMat,x,.15,z,1.94,.12,1.88,rand(-.025,.025));
  }
  const well=new T.Group();well.position.set(0,.22,0);market.add(well);
  mesh(new T.CylinderGeometry(1.12,1.3,1.15,12),paleStone,well,0,.58,0);
  mesh(new T.CylinderGeometry(1.3,1.3,.18,12),stone,well,0,1.18,0);
  mesh(new T.CylinderGeometry(.84,.84,.05,16),mat(0x4b7180,.2),well,0,1.29,0);
  for(const x of [-1.35,1.35])box(well,timber,x,2.2,0,.16,2.1,.16);
  box(well,timber,0,3.3,0,3.1,.18,.2);gableRoof(well,3.2,2.4,3.38,4.35,roof,timber);
  // Two timber market awnings and produce counters.
  for(const [x,z,c] of [[-5.3,-1.8,0xc16f43],[5.3,1.8,0x9c493d]]){
    const stall=new T.Group();stall.position.set(x,.18,z);market.add(stall);
    addCollider(x,z,1.82,1.28);
    for(const sx of [-1.35,1.35])for(const sz of [-.85,.85])box(stall,timber,sx,1.35,sz,.13,2.7,.13);
    box(stall,mat(c,.82),0,2.72,0,3.25,.16,2.2);
    box(stall,timber,0,.95,1.02,3.1,.35,.28);
    for(let j=0;j<5;j++)mesh(new T.SphereGeometry(.16,7,6),mat(j%2?0xe4a44e:0x9e4c35,.8),stall,-1.1+j*.55,1.28,1.02);
  }
  // Inn at the north side of the square, with a sign and porch.
  const inn=new T.Group();inn.position.set(10,groundY(10,-34),-34);group.add(inn);
  cottage(10,-34,10,11,0,1);
  box(inn,timber,0,3.6,5.8,3.2,.16,.16);
  const sign=box(inn,mat(0x9a7440,.75),0,3.15,5.9,2.1,1.1,.14);
  box(inn,mat(0xead7a5,.8),0,3.15,6.0,1.55,.68,.035);
  // Chapel on a gentle western rise with buttresses and a bell tower.
  const chapel=new T.Group();chapel.position.set(-35,groundY(-35,-34),-34);group.add(chapel);
  box(chapel,darkStone,0,.25,0,12,.5,15);box(chapel,paleStone,0,3.4,0,10,6.2,13);
  for(const x of [-4.7,4.7])for(const z of [-5.5,5.5])box(chapel,stone,x,3.3,z,.65,6.2,.8);
  gableRoof(chapel,10,13,6.55,10.2,roof,timber);
  box(chapel,timber,0,8.7,6.65,1.4,2.8,.2);
  const tower=box(chapel,paleStone,0,8.3,-5.7,3.3,9,3.3);
  const spire=mesh(new T.ConeGeometry(2.5,5,8),roof,chapel,0,15,-5.7);
  const cross=box(chapel,iron,0,18,-5.7,.22,2.2,.22);
  addCollider(-35,-34,6.45,7.9);
  // Southern gatehouse and palisade ring with a wide road opening.
  const gate=new T.Group();gate.position.set(0,groundY(0,54),54);group.add(gate);
  for(const x of [-4.2,4.2]){mesh(new T.CylinderGeometry(.65,.85,5.2,10),stone,gate,x,2.6,0);const cap=mesh(new T.ConeGeometry(.9,1.2,8),roofWarm,gate,x,5.8,0);addCollider(x,54,.92,.92);}
  box(gate,timber,0,4.9,0,9,.45,.6);
  for(const x of [-2.1,2.1]){box(gate,timber,x,1.8,0,.22,3.6,.4);addCollider(x,54,.22,.42);for(let k=0;k<5;k++)box(gate,timber,x+(k-2)*.42,1.8,.24,.1,3.3,.12);}
  for(let i=0;i<104;i++){const a=i/104*Math.PI*2,x=Math.cos(a)*48,z=Math.sin(a)*45;if(Math.abs(x)<6&&z>42)continue;const y=groundY(x,z);const post=mesh(new T.CylinderGeometry(.09,.15,2.9,6),timber,group,x,y+1.45,z);post.rotation.z=Math.cos(a)*-.07;post.rotation.x=Math.sin(a)*.07;addCollider(x,z,.2,.2);if(i%2===0){const rail=box(group,timber,x,y+2.05,z,2.1,.13,.15,-a);}}
  // Natural exposed bedrock: irregular outcrops embedded into the valley slopes.
  // The wild rock texture is used only on geological formations, never on meadow ground.
  const outcropGeo=new T.IcosahedronGeometry(1,2);
  const outcropSpots=[
    [-61,-42,3.8,2.5,3.1],[-56,-18,3.2,2.2,2.7],[-62,12,4.5,2.8,3.4],
    [-52,48,3.7,2.4,3.0],[-28,61,3.4,2.1,2.8],[-2,65,4.1,2.7,3.2],
    [26,61,3.5,2.3,2.9],[57,45,4.2,2.7,3.4],[63,8,3.6,2.2,3.0],
    [58,-34,4.0,2.6,3.2],[30,-62,3.2,2.0,2.6],[-24,-61,3.8,2.4,3.1],
    [32,-4,1.5,1.0,1.7],[42,-18,1.8,1.2,1.9],[32,26,1.4,.9,1.5],
    [42,38,1.7,1.1,1.8],[-43,-7,1.4,.9,1.5],[-46,29,1.6,1.0,1.7]
  ];
  for(const [x,z,sx,sy,sz] of outcropSpots){
    const base=groundY(x,z,-.12),rock=mesh(outcropGeo,rockMat,group,x,base+sy*.42,z,true,true);
    rock.scale.set(sx,sy,sz);rock.rotation.set(rand(-.18,.18),rand(0,6.28),rand(-.16,.16));
    addCollider(x,z,sx*.72,sz*.72,rock.rotation.y);
  }
  // Smaller fractured stones cluster around larger outcrops to break their silhouettes.
  for(const [x,z] of outcropSpots){
    for(let j=0;j<3;j++){
      const a=rand(0,Math.PI*2),r=rand(2.2,4.2),px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
      const size=rand(.45,1.05),b=mesh(new T.IcosahedronGeometry(1,1),rockMat,group,px,groundY(px,pz,size*.22),pz,true,true);
      b.scale.set(size*rand(1.1,1.8),size*rand(.65,1.05),size*rand(.9,1.5));b.rotation.set(rand(-.3,.3),rand(0,6.28),rand(-.3,.3));
    }
  }
  // River channel follows the eastern valley, with natural banks and two crossings.
  const riverPts=[];for(let i=0;i<=70;i++){const z=-72+i*2.05,x=37+Math.sin(i*.17)*4.4+Math.sin(i*.055)*2.1;riverPts.push(new T.Vector3(x,groundY(x,z,.045),z));}
  const riverCurve=new T.CatmullRomCurve3(riverPts),riverVerts=[],riverUvs=[],riverIdx=[];
  for(let i=0;i<=180;i++){const t=i/180,p=riverCurve.getPoint(t),tan=riverCurve.getTangent(t),side=new T.Vector3(-tan.z,0,tan.x).normalize(),w=2.7+Math.sin(i*.21)*.22;const lx=p.x+side.x*w,lz=p.z+side.z*w,rx=p.x-side.x*w,rz=p.z-side.z*w;riverVerts.push(lx,groundY(lx,lz,.045),lz,rx,groundY(rx,rz,.045),rz);riverUvs.push(0,t*20,1,t*20);if(i<180){const a=i*2;riverIdx.push(a,a+2,a+1,a+1,a+2,a+3);}}
  // Procedural tiling normal map keeps the river self-contained (no remote texture dependency).
  const normalSize=64,normalData=new Uint8Array(normalSize*normalSize*4);
  for(let y=0;y<normalSize;y++)for(let x=0;x<normalSize;x++){
    const i=(y*normalSize+x)*4;
    normalData[i]=128+Math.sin(x*.19+y*.11)*34+Math.sin(y*.37)*10;
    normalData[i+1]=128+Math.cos(y*.17-x*.09)*34+Math.cos(x*.29)*9;
    normalData[i+2]=232;normalData[i+3]=255;
  }
  const waterNormals=new T.DataTexture(normalData,normalSize,normalSize,T.RGBAFormat);
  waterNormals.wrapS=waterNormals.wrapT=T.RepeatWrapping;waterNormals.needsUpdate=true;
  const waterLevel=riverPts.reduce((sum,p)=>sum+p.y,0)/riverPts.length;
  const waterVerts=[];
  for(let i=0;i<riverVerts.length;i+=3)waterVerts.push(riverVerts[i],-riverVerts[i+2],riverVerts[i+1]-waterLevel);
  const waterGeo=new T.BufferGeometry();
  waterGeo.setAttribute('position',new T.Float32BufferAttribute(waterVerts,3));
  waterGeo.setAttribute('uv',new T.Float32BufferAttribute(riverUvs,2));
  waterGeo.setIndex(riverIdx);waterGeo.computeVertexNormals();
  const riverWater=new Water(waterGeo,{
    textureWidth:512,textureHeight:512,waterNormals,
    sunDirection:new T.Vector3(.34,.82,.28).normalize(),
    sunColor:0xffe2bd,waterColor:0x174d62,
    distortionScale:5.2,alpha:.98,fog:true
  });
  riverWater.rotation.x=-Math.PI/2;riverWater.position.y=waterLevel;
    riverWater.renderOrder=2;group.add(riverWater);
  // Curved translucent waterfall at the southern river outlet.
  const fallX=37+Math.sin((65+72)/2.05*.17)*4.4+Math.sin((65+72)/2.05*.055)*2.1;
  const fallZ=65,fallTop=groundY(fallX,fallZ,.08),fallDrop=5.2,fallWidth=5.1;
  const fallCanvas=document.createElement('canvas');fallCanvas.width=128;fallCanvas.height=512;
  const fallCtx=fallCanvas.getContext('2d'),fallGrad=fallCtx.createLinearGradient(0,0,128,0);
  fallGrad.addColorStop(0,'rgba(150,218,235,0)');fallGrad.addColorStop(.16,'rgba(190,235,245,.62)');
  fallGrad.addColorStop(.5,'rgba(225,248,250,.82)');fallGrad.addColorStop(.84,'rgba(170,224,238,.58)');fallGrad.addColorStop(1,'rgba(150,218,235,0)');
  fallCtx.fillStyle=fallGrad;fallCtx.fillRect(0,0,128,512);
  for(let i=0;i<42;i++){fallCtx.fillStyle='rgba(245,253,255,'+rand(.12,.48)+')';fallCtx.fillRect(rand(5,123),0,rand(1,4),512);}
  const fallTexture=new T.CanvasTexture(fallCanvas);fallTexture.wrapS=T.RepeatWrapping;fallTexture.wrapT=T.RepeatWrapping;fallTexture.colorSpace=T.SRGBColorSpace;
  const fallVerts=[],fallUvs=[],fallIndices=[],fallCols=24,fallRows=18;
  for(let row=0;row<=fallRows;row++)for(let col=0;col<=fallCols;col++){
    const u=col/fallCols,v=row/fallRows,x=(u-.5)*fallWidth;
    fallVerts.push(x,fallTop-v*fallDrop,fallZ+Math.sin(u*Math.PI*2)*.16+Math.sin(v*8+u*12)*.045);fallUvs.push(u*2,v*3);
    if(row<fallRows&&col<fallCols){const k=row*(fallCols+1)+col;fallIndices.push(k,k+fallCols+1,k+1,k+1,k+fallCols+1,k+fallCols+2);}
  }
  const fallGeo=new T.BufferGeometry();fallGeo.setAttribute('position',new T.Float32BufferAttribute(fallVerts,3));fallGeo.setAttribute('uv',new T.Float32BufferAttribute(fallUvs,2));fallGeo.setIndex(fallIndices);fallGeo.computeVertexNormals();
  const fallMat=new T.MeshPhysicalMaterial({map:fallTexture,color:0xc8eff7,transparent:true,opacity:.78,roughness:.12,metalness:.08,clearcoat:1,side:T.DoubleSide,depthWrite:false});
  const waterfall=mesh(fallGeo,fallMat,group,fallX,0,0,false,false);waterfall.renderOrder=3;
  const foamMat=new T.MeshPhysicalMaterial({color:0xe7f5f3,roughness:.24,transparent:true,opacity:.68,clearcoat:.8});
  const foam=mesh(new T.CircleGeometry(3.25,48),foamMat,group,fallX,fallTop-fallDrop+.08,fallZ-.12,false,false);foam.rotation.x=-Math.PI/2;foam.renderOrder=4;
  const mistMat=new T.MeshBasicMaterial({color:0xd8e9e5,transparent:true,opacity:.12,depthWrite:false});
  for(let i=0;i<9;i++){const puff=mesh(new T.SphereGeometry(rand(.45,.95),10,8),mistMat,group,fallX+rand(-2.4,2.4),fallTop-fallDrop+rand(.1,1.4),fallZ-rand(.2,1.8),false,false);puff.scale.y=.48;}
  const bankMat=mat(0x756e55,.98);
  for(const side of [-1,1]){const pts=riverPts.map(p=>[p.x+side*3.25,p.z]);ribbon(pts,1.05,bankMat,.01,110);}
  // Timber bridges are aligned perpendicular to the river tangent at each crossing.
  for(const z of [-22,30]){
    const x=37+Math.sin(((-72+z)/2.05)*.17)*4.4+Math.sin(((-72+z)/2.05)*.055)*2.1;
    const bridge=new T.Group();bridge.position.set(x,groundY(x,z,.08),z);bridge.rotation.y=.16;group.add(bridge);
    box(bridge,timber,0,.25,0,8.4,.38,3.2);
    for(let i=0;i<12;i++)box(bridge,timberLight,(i-5.5)*.68,.47,0,.62,.12,3.05);
    for(const s of [-1,1]){box(bridge,timber,0,1.12,s*1.45,8.5,.18,.18);for(let i=0;i<7;i++)box(bridge,timber,(i-3)*1.15,.77,s*1.45,.15,.7,.15);}
  }
  // Farmstead, tilled beds, crop rows, barn and livestock paddock south-west.
  const farm=new T.Group();farm.position.set(-39,groundY(-39,39),39);group.add(farm);
  addCollider(-39,39,5.25,4.25);
  box(farm,timber,0,2.2,0,10,4.4,8);gableRoof(farm,10,8,4.45,7.25,roofWarm,timber);
  for(let row=0;row<5;row++){const z=-12+row*2.5;const bed=box(farm,earthTexture?mat(0x806341,1):earthTexture, -13,.12,z,7,.2,1.5);for(let j=0;j<13;j++){const sprout=mesh(new T.ConeGeometry(.09,.55,5),grassMats[1],farm,-16+j*.5,.48,z,false,true);sprout.rotation.z=rand(-.12,.12);}}
  for(let i=0;i<12;i++){const x=8+(i%4)*1.4,z=-5+Math.floor(i/4)*1.4;box(farm,timber,x,.75,z,.13,1.5,.13);}
  // Watermill by the river with wheel and millrace.
  const mill=new T.Group();mill.position.set(49,groundY(49,8),8);group.add(mill);
  box(mill,paleStone,0,2.7,0,9,5.4,8);gableRoof(mill,9,8,5.45,8.1,roofWarm,timber);
  const wheel=mesh(new T.TorusGeometry(2.1,.18,10,32),timber,mill,5,2.1,2);wheel.rotation.y=Math.PI/2;
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2,spoke=box(mill,timber,5+Math.cos(a)*1.05,2.1+Math.sin(a)*1.05,2,.16,2.1,.16);spoke.rotation.z=-a;}
  addCollider(49,8,4.95,4.45);
  // Forest perimeter: broadleaf oak and beech only — no pine trees.
  for(let i=0;i<84;i++){
    const a=i/84*Math.PI*2,r=66+rand(-2.5,3.5),x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(Math.abs(x-37)<11)continue;
    tree(x,z,rand(.82,1.22),i,i%8===0);
  }
  // Natural understorey: instanced grass blades and scattered shrubs away from paths/buildings.
  const bladeGeo=new T.BufferGeometry(),verts=[-.045,0,0,.045,0,0,0,.42,.025,-.045,0,0,0,.42,.025,.045,0,0];
  bladeGeo.setAttribute('position',new T.Float32BufferAttribute(verts,3));bladeGeo.computeVertexNormals();
  const bladeCounts=[9500,7800,5200,3500],bladeMeshes=grassMats.map((m,i)=>new T.InstancedMesh(bladeGeo,m,bladeCounts[i])),dummy=new T.Object3D(),used=[0,0,0,0];
  const roadLines=[mainRoad,westRoad,eastRoad,chapelRoad,farmRoad,northRiverRoad,innLane];
  const distanceToSegment=(px,pz,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?clamp(((px-a[0])*dx+(pz-a[1])*dz)/l,0,1):0;return Math.hypot(px-a[0]-dx*t,pz-a[1]-dz*t);};
  for(let i=0;i<26000;i++){
    const x=rand(-70,70),z=rand(-70,70);
    if(Math.hypot(x,z)<11||Math.abs(x-37)<5.8)continue;
    if(homes.some(h=>Math.hypot(x-h[0],z-h[1])<6.2))continue;
    if(roadLines.some(line=>line.slice(1).some((b,j)=>distanceToSegment(x,z,line[j],b)<2.5)))continue;
    if(Math.hypot(x+35,z+34)<9||Math.hypot(x+39,z-39)<10)continue;
    const k=Math.floor(rand(0,4)),n=used[k]++;if(n>=bladeCounts[k])continue;
    dummy.position.set(x,groundY(x,z,.015),z);dummy.rotation.set(rand(-.1,.1),rand(0,6.28),rand(-.12,.12));const s=rand(.65,1.35);dummy.scale.set(s,s,s);dummy.updateMatrix();bladeMeshes[k].setMatrixAt(n,dummy.matrix);
  }
  bladeMeshes.forEach((m,i)=>{m.count=Math.min(used[i],bladeCounts[i]);m.instanceMatrix.needsUpdate=true;m.frustumCulled=false;group.add(m);});
  const shrubMat=mat(0x4b6839,1,{side:T.DoubleSide}),shrubGeo=new T.ConeGeometry(.48,.85,7,2);shrubGeo.translate(0,.42,0);
  const shrubSpots=[[-31,-24],[-47,-8],[-28,29],[26,31],[57,-17],[59,30],[-55,23],[8,51],[28,-49],[-53,-35],[53,48],[-18,51]];
  const shrubs=new T.InstancedMesh(shrubGeo,shrubMat,shrubSpots.length*4),sd=new T.Object3D();let si=0;
  for(const [x,z] of shrubSpots)for(let j=0;j<4;j++){const a=j*Math.PI/2+rand(-.3,.3);sd.position.set(x+Math.cos(a)*.4,groundY(x,z,.12),z+Math.sin(a)*.4);sd.rotation.set(rand(-.2,.2),a,rand(-.2,.2));const s=rand(.7,1.25);sd.scale.set(s,s,s);sd.updateMatrix();shrubs.setMatrixAt(si++,sd.matrix);}
  shrubs.castShadow=true;group.add(shrubs);
  // Scattered stones, reeds, logs and wildflowers add scale to the river meadow.
  const pebbleGeo=new T.IcosahedronGeometry(1,1),pebbleMat=rockMat,pebbles=new T.InstancedMesh(pebbleGeo,pebbleMat,220),pd=new T.Object3D();
  for(let i=0;i<220;i++){const z=rand(-68,68),x=37+Math.sin((z+72)/2.05*.17)*4.4+Math.sin((z+72)/2.05*.055)*2.1+(rand(-1,1)*4.2);pd.position.set(x,groundY(x,z,.12),z);pd.rotation.set(rand(0,3),rand(0,6.28),rand(0,3));const s=rand(.12,.42);pd.scale.set(s*1.5,s*.65,s);pd.updateMatrix();pebbles.setMatrixAt(i,pd.matrix);}
  pebbles.castShadow=true;group.add(pebbles);
  const reedGeo=new T.ConeGeometry(.025,.9,4),reedMat=mat(0x849054,1),reeds=new T.InstancedMesh(reedGeo,reedMat,120),rd=new T.Object3D();
  for(let i=0;i<120;i++){const z=rand(-68,68),x=37+Math.sin((z+72)/2.05*.17)*4.4+Math.sin((z+72)/2.05*.055)*2.1+rand(-3.2,3.2);rd.position.set(x,groundY(x,z,.55),z);rd.rotation.set(0,rand(0,6.28),rand(-.2,.2));rd.updateMatrix();reeds.setMatrixAt(i,rd.matrix);}
  group.add(reeds);
  // A few hand-placed props anchor the market and road edges.
  const barrelMat=mat(0x8a633e,.92);
  for(const [x,z] of [[-22,4],[22,-4],[-10,37],[18,-35],[43,18]]){const y=groundY(x,z);mesh(new T.CylinderGeometry(.38,.44,1,12),barrelMat,group,x,y+.5,z);for(const h of [.2,.78]){const hoop=mesh(new T.TorusGeometry(.41,.035,7,16),iron,group,x,y+h,z);hoop.rotation.x=Math.PI/2;}addCollider(x,z,.5,.5);}
  // Small stone boundary markers and signposts guide the outer paths.
  for(const [x,z] of [[-54,0],[0,-65],[55,-35],[-48,47]]){mesh(new T.BoxGeometry(.55,1.3,.55),paleStone,group,x,groundY(x,z)+.65,z);mesh(new T.ConeGeometry(.5,.55,4),roofWarm,group,x,groundY(x,z)+1.55,z);addCollider(x,z,.38,.38);}
  return {group,terrain,homes:homes.length,trees:88,grassBlades:used.reduce((a,b)=>a+b,0),landmarks:['market green','inn','chapel','south gate','river bridges','watermill','farms']};
}
