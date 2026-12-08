import * as THREE from 'three';
import { Water } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/objects/Water.js';

/**
 * OAKHAVEN — complete environment generator.
 * A coherent valley settlement: central market green, fortified gate,
 * trade street, riverside mill, chapel rise, farms and layered woodland.
 * All placements sample the same terrainHeightAt() function as the player.
 */
export function buildOakhavenWorld({ THREE: T = THREE, scene, terrainHeightAt, obstacles = [], sun = null }) {
  const rand = (() => { let s = 0x0a4b3c21; return (a=0,b=1) => { s=(s*1664525+1013904223)>>>0; return a+(b-a)*(s/4294967296); }; })();
  const clamp = T.MathUtils.clamp;
  const smooth = (a,b,v) => { const t=clamp((v-a)/(b-a),0,1); return t*t*(3-2*t); };
  const groundY = (x,z,offset=.04) => terrainHeightAt(x,z)+offset;
  // Shared collision registry: local-space oriented rectangles for solid world props.
  const addCollider=(x,z,halfX,halfZ=halfX,angle=0)=>obstacles.push({x,z,halfX,halfZ,angle});
  const group = new T.Group(); group.name='Oakhaven — complete world'; scene.add(group);
  const walkableSurfaces=[];
  const animatedLights=[];
  const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=256;
  const glowCtx=glowCanvas.getContext('2d'),glowGradient=glowCtx.createRadialGradient(128,128,4,128,128,126);
  glowGradient.addColorStop(0,'rgba(255,220,145,.9)');glowGradient.addColorStop(.2,'rgba(255,166,75,.52)');glowGradient.addColorStop(.55,'rgba(255,116,38,.16)');glowGradient.addColorStop(1,'rgba(255,100,20,0)');
  glowCtx.fillStyle=glowGradient;glowCtx.fillRect(0,0,256,256);
  const groundGlowTexture=new T.CanvasTexture(glowCanvas);groundGlowTexture.colorSpace=T.SRGBColorSpace;
  const mat = (color, roughness=.9, metalness=0, extra={}) => { if (typeof metalness === 'object') { extra=metalness; metalness=0; } return new T.MeshStandardMaterial({color,roughness,metalness,...extra}); };
  // User-provided Oakhaven masonry texture (stored in KIWAMI/assets).
  const stoneTexture=new T.TextureLoader().load(new URL('../../assets/stone.jpg',import.meta.url).href);
  stoneTexture.wrapS=T.RepeatWrapping;stoneTexture.wrapT=T.RepeatWrapping;
  stoneTexture.repeat.set(2,2);stoneTexture.colorSpace=T.SRGBColorSpace;stoneTexture.anisotropy=8;
  // User-provided wood, plank and rock textures from KIWAMI/assets.
  const woodTexture=new T.TextureLoader().load(new URL('../../assets/wood.jpg',import.meta.url).href);
  const plankTexture=new T.TextureLoader().load(new URL('../../assets/plank.jpg',import.meta.url).href);
  const rockTexture=new T.TextureLoader().load(new URL('../../assets/rock.jpg',import.meta.url).href);
  const dirtTexture=new T.TextureLoader().load(new URL('../../assets/dirt.jpg',import.meta.url).href);
  dirtTexture.wrapS=T.RepeatWrapping;dirtTexture.wrapT=T.RepeatWrapping;dirtTexture.repeat.set(2.2,2.2);dirtTexture.colorSpace=T.SRGBColorSpace;dirtTexture.anisotropy=8;
  for(const tex of [woodTexture,plankTexture,rockTexture]){tex.wrapS=T.RepeatWrapping;tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;}
  woodTexture.repeat.set(1.25,1.45);plankTexture.repeat.set(2,2);rockTexture.repeat.set(1.4,1.4);
  const stone = mat(0xffffff,.94,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.025}), wallStone=mat(0xffffff,.94,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.025,side:T.DoubleSide}), paleStone=mat(0xc8bea9,.92,{map:stoneTexture}), darkStone=mat(0x77736a,.98,{map:stoneTexture});
  // No flat white plaster: every cottage wall and gable uses the user's stone texture.
  const plasterMat=mat(0xb8a98e,.98,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.022,side:T.DoubleSide});
  // Bark is reserved for tree trunks; exposed building timber uses a clean wood tone.
  const rockMat=mat(0xffffff,.99,{map:rockTexture,bumpMap:rockTexture,bumpScale:.075});
  // The supplied plank texture is used across visible carpentry, not only roof shingles.
  // Keep bark on wood.jpg; use plank.jpg for cut timber, doors, stalls, bridges and rails.
  const timber=mat(0xffffff,.9,{map:plankTexture,bumpMap:plankTexture,bumpScale:.018}), timberLight=mat(0xffffff,.86,{map:plankTexture,bumpMap:plankTexture,bumpScale:.012}), roof=mat(0xffffff,.96,{map:plankTexture,bumpMap:plankTexture,bumpScale:.012}), roofWarm=mat(0xffffff,.95,{map:plankTexture,bumpMap:plankTexture,bumpScale:.012});
  const iron=mat(0x353d3b,.62,.58), glass= new T.MeshPhysicalMaterial({color:0xc6e8ee,roughness:.075,metalness:.04,transmission:.82,thickness:.18,ior:1.48,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.45,transparent:true,opacity:.98,side:T.DoubleSide});
  const grassMats=[mat(0x6c8247,1),mat(0x819454,1),mat(0x536d3e,1),mat(0x9a9a5d,1)];
  const earthTexture=makeTexture('#927650',['#c1a17a','#655039','#ad9068'],6500,512);
  // User-provided Oakhaven ground texture (stored in KIWAMI/assets).
  const grassTexture=new T.TextureLoader().load(new URL('../../assets/GRASS.jpg',import.meta.url).href);
  grassTexture.wrapS=T.RepeatWrapping;grassTexture.wrapT=T.RepeatWrapping;
  grassTexture.repeat.set(20,20);grassTexture.colorSpace=T.SRGBColorSpace;grassTexture.anisotropy=8;
  const earthNormal=normalFrom(earthTexture,1.4), earthRough=roughnessFrom(earthTexture,232,18);
  // TextureLoader images arrive asynchronously; do not draw woodTexture into
  // canvases during world construction. Use the colour map directly for bark.
  const barkCanvas=document.createElement('canvas');barkCanvas.width=512;barkCanvas.height=512;
  const barkCtx=barkCanvas.getContext('2d'),barkGrad=barkCtx.createLinearGradient(0,0,512,0);
  barkGrad.addColorStop(0,'#777');barkGrad.addColorStop(.2,'#b5b5b5');barkGrad.addColorStop(.46,'#666');barkGrad.addColorStop(.72,'#a4a4a4');barkGrad.addColorStop(1,'#626262');
  barkCtx.fillStyle=barkGrad;barkCtx.fillRect(0,0,512,512);
  for(let i=0;i<1900;i++){const x=rand(0,512),y=rand(0,512),len=rand(10,145);barkCtx.strokeStyle='rgba(20,20,20,'+rand(.08,.3)+')';barkCtx.lineWidth=rand(.5,2.6);barkCtx.beginPath();barkCtx.moveTo(x,y);barkCtx.bezierCurveTo(x+rand(-5,5),y+len*.3,x+rand(-8,8),y+len*.7,x+rand(-3,3),y+len);barkCtx.stroke();}
  for(let i=0;i<125;i++){const x=rand(0,512),y=rand(0,512);barkCtx.strokeStyle='rgba(235,235,235,.2)';barkCtx.lineWidth=rand(.5,2);barkCtx.beginPath();barkCtx.moveTo(x,y);barkCtx.lineTo(x+rand(-2,2),y+rand(12,45));barkCtx.stroke();}
  const barkBump=new T.CanvasTexture(barkCanvas);barkBump.wrapS=barkBump.wrapT=T.RepeatWrapping;barkBump.repeat.set(1.25,1.45);
  const barkMat=new T.MeshStandardMaterial({color:0xffffff,map:woodTexture,bumpMap:barkBump,bumpScale:.085,roughness:1});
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
  // Detailed iron-and-glass lanterns with a sheltered animated flame.
  function makeLantern(parent,x,y,z,scale=1,floorY=0){
    const g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(scale);parent.add(g);
    const glassGlow=new T.MeshPhysicalMaterial({color:0xffc979,emissive:0xff8a32,emissiveIntensity:.42,roughness:.2,metalness:0,transparent:true,opacity:.25,transmission:.22,thickness:.06,clearcoat:.8,depthWrite:false,side:T.DoubleSide});
    mesh(new T.CylinderGeometry(.18,.2,.075,16),iron,g,0,-.27,0);
    mesh(new T.CylinderGeometry(.15,.18,.055,16),iron,g,0,.27,0);
    mesh(new T.CylinderGeometry(.045,.055,.12,12),iron,g,0,.36,0);
    mesh(new T.TorusGeometry(.105,.025,8,20),iron,g,0,.46,0);
    for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      const px=Math.cos(a)*.145,pz=Math.sin(a)*.115;
      mesh(new T.CylinderGeometry(.018,.018,.48,8),iron,g,px,0,pz);
    }
    for(const side of [-1,1]){
      mesh(new T.BoxGeometry(.012,.42,.19),glassGlow,g,side*.14,0,0,false,false);
      mesh(new T.BoxGeometry(.19,.42,.012),glassGlow,g,0,0,side*.11,false,false);
    }
    const phase=rand(0,Math.PI*2);
    const makeFlameMaterial=(seed)=>new T.ShaderMaterial({
      uniforms:{uTime:{value:0},uSeed:{value:seed},uHeat:{value:1}},
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:`varying vec2 vUv;uniform float uTime;uniform float uSeed;
        void main(){vUv=uv;vec3 p=position;float sway=sin(uTime*8.0+uSeed+p.y*8.0)*.05*p.y;
          p.x+=sway+sin(uTime*13.0+uSeed+p.y*15.0)*.018*p.y;
          p.y+=sin(uTime*10.0+uSeed+p.y*7.0)*.018*p.y;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
      fragmentShader:`varying vec2 vUv;uniform float uTime;uniform float uSeed;uniform float uHeat;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+uSeed)*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 uv=vUv;float n=noise(vec2(uv.x*7.0,uv.y*5.0-uTime*2.8));
          float edge=abs(uv.x-.5);float width=mix(.43,.035,uv.y)+.08*(n-.5);
          float body=1.0-smoothstep(width-.035,width+.035,edge);
          float alpha=body*smoothstep(.02,.2,uv.y)*(1.0-smoothstep(.76,1.0,uv.y))*(.78+.22*n);
          vec3 c=mix(vec3(1.0,.12,.012),vec3(1.0,.38,.025),smoothstep(.04,.35,uv.y));
          c=mix(c,vec3(1.0,.78,.28),smoothstep(.32,.72,uv.y));
          c=mix(c,vec3(1.0,.96,.78),exp(-pow((uv.x-.5)*12.0,2.0))*smoothstep(.08,.48,uv.y)*.92);
          gl_FragColor=vec4(c,alpha*uHeat);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>}`
    });
    const flameGeo=new T.PlaneGeometry(.48,.92,5,18);
    const flameMat=makeFlameMaterial(phase),innerMat=makeFlameMaterial(phase+.23),sideMat=makeFlameMaterial(phase+.47);
    const flame=mesh(flameGeo,flameMat,g,0,-.015,.018,false,false);flame.scale.set(.76,.82,1);
    const inner=mesh(new T.PlaneGeometry(.2,.52,3,12),innerMat,g,0,-.1,.032,false,false);inner.scale.set(.62,.72,1);
    const flameSide=mesh(flameGeo,sideMat,g,0,-.015,-.018,false,false);flameSide.rotation.y=Math.PI/2;flameSide.scale.set(.62,.72,1);
    mesh(new T.CylinderGeometry(.018,.025,.09,10),iron,g,0,-.235,0,false,false);
    const sparkCount=10,sparkPositions=new Float32Array(sparkCount*3),sparkGeo=new T.BufferGeometry();
    sparkGeo.setAttribute('position',new T.BufferAttribute(sparkPositions,3));
    const sparks=new T.Points(sparkGeo,new T.PointsMaterial({color:0xffc06a,size:.032,transparent:true,opacity:.82,depthWrite:false,blending:T.AdditiveBlending}));
    g.add(sparks);
    const light=new T.PointLight(0xffa04a,0,scale*17,1.55);light.position.set(0,.02,0);g.add(light);
    const groundSpot=new T.SpotLight(0xffb45f,0,14*scale,Math.PI/3,0.82,1.45);
    groundSpot.position.set(0,-.02,0);groundSpot.target.position.set(0,floorY-y+.06,0);g.add(groundSpot,groundSpot.target);
    const glowMaterial=new T.MeshBasicMaterial({map:groundGlowTexture,color:0xffc078,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false});
    const groundGlow=mesh(new T.CircleGeometry(2.9,48),glowMaterial,g,0,floorY-y+.04,0,false,false);groundGlow.rotation.x=-Math.PI/2;groundGlow.renderOrder=1;
    animatedLights.push({light,groundSpot,groundGlow,flame,inner,flameSide,sparks,sparkPositions,sparkGeo,sparkCount,base:17*scale,spotBase:27*scale,phase});
    return g;
  }
  function addPathTorch(x,z){
    const post=new T.Group();post.position.set(x,groundY(x,z,.02),z);group.add(post);
    mesh(new T.CylinderGeometry(.075,.13,2.55,14,3),barkMat,post,0,1.28,0);
    mesh(new T.CylinderGeometry(.19,.23,.16,12),iron,post,0,.12,0);
    const arm=mesh(new T.CylinderGeometry(.045,.06,.58,10),iron,post,.22,2.48,0);arm.rotation.z=Math.PI/2;
    makeLantern(post,.42,2.68,0,.82);
    addCollider(x,z,.2,.2);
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
  const mainRoad=[[0,72],[1,48],[0,28],[-2,12],[0,-5],[3,-25],[0,-48],[4,-72]];
  const westRoad=[[0,18],[-12,15],[-25,8],[-39,2],[-54,-2]];
  const eastRoad=[[1,-8],[14,-9],[25,-13],[34,-19],[42,-27]];
  const chapelRoad=[[-1,-24],[-12,-29],[-24,-32],[-35,-34]];
  const farmRoad=[[-3,25],[-15,33],[-27,39],[-43,44]];
  const northRiverRoad=[[0,33],[12,34],[24,33],[35,30]];
  const innLane=[[0,-32],[5,-33],[10,-34]];
  // Authoritative street network: houses are placed from these centre lines.
  const streetNetwork=[
    {points:mainRoad,width:4.8},{points:westRoad,width:3.0},{points:eastRoad,width:3.1},
    {points:chapelRoad,width:2.7},{points:farmRoad,width:2.8},{points:northRiverRoad,width:2.8},{points:innLane,width:2.1}
  ];
  const homeSeeds=[
    [-13,-14,7.5,8,0],[18,-24,7,8,1],[13,-14,8,9,0],[-34,17,7,8,1],[17,1,7.5,8,0],
    [-23,25,7,8,0],[12,18,7.5,8,1],[20,42,8,9,0],[19,-55,8,9,1],[-30,-22,7,8,0]
  ];
  // Snap each cottage to the nearest usable street edge. Its front (+Z) is
  // rotated toward the street; footprint clearance keeps the building off paths.
  const homes=[],placedHomes=[];
  for(const seed of homeSeeds){
    const [sx,sz,w,d,kind]=seed;let best=null;
    for(const street of streetNetwork)for(let j=0;j<street.points.length-1;j++){
      const a=street.points[j],b=street.points[j+1],vx=b[0]-a[0],vz=b[1]-a[1],len2=vx*vx+vz*vz;
      const t=clamp(((sx-a[0])*vx+(sz-a[1])*vz)/len2,0,1),rx=a[0]+vx*t,rz=a[1]+vz*t;
      const len=Math.hypot(vx,vz),tx=vx/len,tz=vz/len,nx=-tz,nz=tx,offset=street.width*.5+d*.5+2.1;
      for(const side of [-1,1]){
        const x=rx+nx*offset*side,z=rz+nz*offset*side;
        const riverX=37+Math.sin((z+72)/2.05*.17)*4.4+Math.sin((z+72)/2.05*.055)*2.1;
        let score=Math.hypot(x-sx,z-sz);
        if(Math.abs(x-riverX)<8.5+w*.5)score+=30;
        if(Math.hypot(x,z)<13)score+=22;
        for(const h of placedHomes)if(Math.abs(x-h[0])<(w+h[2])*.5+3&&Math.abs(z-h[1])<(d+h[3])*.5+3)score+=50;
        if(!best||score<best.score){const angle=Math.atan2(rx-x,rz-z);best={score,home:[x,z,w,d,angle,kind]};}
      }
    }
    homes.push(best.home);placedHomes.push(best.home);
  }
  // The inn remains on its own short lane and is included in terrain grading.
  const terrainHousePads=[...homes,[10,-34,10,11,0,1]];
  // Heightfield meadow with a real rolling profile; no flat overlay plane.
  const terrainGeo=new T.PlaneGeometry(220,220,440,440),pos=terrainGeo.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=-pos.getY(i);
    let height=terrainHeightAt(x,z);
    // Grade a smooth, rotated rectangular pad beneath every cottage so its
    // plinth rests on terrain instead of hovering over a sloped heightfield.
    for(const [hx,hz,w,d,angle] of terrainHousePads){
      const dx=x-hx,dz=z-hz,c=Math.cos(angle),s=Math.sin(angle);
      const localX=c*dx-s*dz,localZ=s*dx+c*dz;
      const edge=Math.max(Math.abs(localX)/(w*.5+1.25),Math.abs(localZ)/(d*.5+1.25));
      const blend=1-smooth(1.12,1.72,edge);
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
  // Continuous rugged mountain wall: one connected, sculpted ridgeline with
  // broad shoulders and irregular peaks — no isolated cone or inverted-cone meshes.
  const ridgeSegments=420,ridgeRows=32,ridgeVertices=[],ridgeIndices=[],ridgeColors=[],ridgeUvs=[];
  const peakSeeds=Array.from({length:19},(_,i)=>({a:i/19*Math.PI*2+rand(-.045,.045),h:rand(10,20),width:rand(.055,.105)}));
  const ridgeColorA=new T.Color(0x59664b),ridgeColorB=new T.Color(0x89906a),ridgeColorC=new T.Color(0x414f3e);
  for(let row=0;row<=ridgeRows;row++){
    const u=row/ridgeRows,radialFade=Math.pow(Math.sin(Math.PI*u),.78);
    for(let j=0;j<=ridgeSegments;j++){
      const a=j/ridgeSegments*Math.PI*2;
      const peak=peakSeeds.reduce((best,p)=>{
        let d=Math.abs(a-p.a);d=Math.min(d,Math.PI*2-d);
        return Math.max(best,p.h*Math.exp(-(d*d)/(2*p.width*p.width)));
      },0);
      const rolling=2.2+peak+Math.sin(a*17+Math.sin(a*5)*2)*1.25+Math.sin(a*31)*.42;
      const radius=73+u*34+Math.sin(a*7+u*9)*.85;
      const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
      const base=terrainHeightAt(x,z)-1.6;
      const shoulder=rolling*radialFade;
      const cr=0.5+0.5*Math.sin(a*13+u*6);
      const color=ridgeColorA.clone().lerp(ridgeColorB,clamp(shoulder/19,0,.72)).lerp(ridgeColorC,cr*.18);
      ridgeVertices.push(x,base+shoulder,z);
      ridgeColors.push(color.r,color.g,color.b);
      ridgeUvs.push(j/ridgeSegments*12,u*3.5);
      if(row<ridgeRows&&j<ridgeSegments){
        const k=row*(ridgeSegments+1)+j;
        ridgeIndices.push(k,k+ridgeSegments+1,k+1,k+1,k+ridgeSegments+1,k+ridgeSegments+2);
      }
    }
  }
  const ridgeGeo=new T.BufferGeometry();
  ridgeGeo.setAttribute('position',new T.Float32BufferAttribute(ridgeVertices,3));
  ridgeGeo.setAttribute('color',new T.Float32BufferAttribute(ridgeColors,3));
  ridgeGeo.setAttribute('uv',new T.Float32BufferAttribute(ridgeUvs,2));
  ridgeGeo.setIndex(ridgeIndices);ridgeGeo.computeVertexNormals();
  const mountainTexture=rockTexture.clone();mountainTexture.wrapS=mountainTexture.wrapT=T.RepeatWrapping;mountainTexture.repeat.set(12,3);mountainTexture.needsUpdate=true;
  const ridgeMaterial=new T.MeshStandardMaterial({color:0xffffff,map:mountainTexture,bumpMap:mountainTexture,bumpScale:.19,roughness:.96,side:T.DoubleSide});
  const mountainWall=mesh(ridgeGeo,ridgeMaterial,group,0,0,0,false,true);
  mountainWall.name='Textured sculpted Oakhaven mountain ridgeline';
  const horizonMaterial=mat(0xffffff,.99,{map:rockTexture,bumpMap:rockTexture,bumpScale:.09,side:T.BackSide});
  const horizon=mesh(new T.CylinderGeometry(112,126,28,256,12,true),horizonMaterial,group,0,-5,0,false,true);
  // Terrain-aware ribbons create connected roads, tracks and verges.
  const pathMat=new T.MeshStandardMaterial({map:dirtTexture,normalMap:earthNormal,roughnessMap:earthRough,normalScale:new T.Vector2(.35,.35),roughness:1});
  const vergeMat=mat(0x7e8953,1);
  function ribbon(points,width,material=pathMat,offset=.065,segments=70){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],groundY(p[0],p[1],offset),p[1])));
    const v=[],uv=[],idx=[];
    for(let i=0;i<=segments;i++){const t=i/segments,p=curve.getPoint(t),tan=curve.getTangent(t),side=new T.Vector3(-tan.z,0,tan.x).normalize(),w=width*(.93+.07*Math.sin(t*Math.PI*2));const lx=p.x+side.x*w/2,lz=p.z+side.z*w/2,rx=p.x-side.x*w/2,rz=p.z-side.z*w/2;v.push(lx,groundY(lx,lz,offset),lz,rx,groundY(rx,rz,offset),rz);uv.push(0,t*10,1,t*10);if(i<segments){const a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return mesh(g,material,group,0,0,0,false,true);
  }
  ribbon(mainRoad,4.8);ribbon(westRoad,3.0);ribbon(eastRoad,3.1);ribbon(chapelRoad,2.7);ribbon(farmRoad,2.8);ribbon(northRiverRoad,2.8);ribbon(innLane,2.1);
  // Fine shoulders soften the edges of the cart roads.
  for(const [pts,w] of [[mainRoad,4.8],[westRoad,3],[eastRoad,3.1],[chapelRoad,2.7],[farmRoad,2.8],[northRiverRoad,2.8],[innLane,2.1]]){
    const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],groundY(p[0],p[1],.075),p[1])));
    for(const side of [-1,1]){const edge=c.getPoints(50).map((p,i)=>{const t=c.getTangent(i/50),n=new T.Vector3(-t.z,0,t.x).normalize();return [p.x+n.x*side*w*.58,p.z+n.z*side*w*.58];});ribbon(edge,.22,vergeMat,.045,50);}
  }
  // Central market green and cobbled square.
  const squareMat=mat(0xffffff,.98,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.018});
  const square=mesh(new T.CircleGeometry(10.5,96),squareMat,group,0,groundY(0,0,.045),0,false,true);square.rotation.x=-Math.PI/2;
  const cobbleMat=mat(0xffffff,.96,{map:stoneTexture,bumpMap:stoneTexture,bumpScale:.025});
  for(let i=0;i<76;i++){const a=i*2.399,r=rand(4.8,9.4),x=Math.cos(a)*r,z=Math.sin(a)*r,y=groundY(x,z,.13),s=rand(.22,.48);const c=mesh(new T.IcosahedronGeometry(s,2),i%4?cobbleMat:paleStone,group,x,y,z,false,true);c.scale.y=.22;c.rotation.y=rand(0,6.28);}
  // A low circular stone fountain marks the village centre.
  const fountain=new T.Group();fountain.position.set(0,groundY(0,0),0);group.add(fountain);
  addCollider(0,0,2.45,2.45);
  mesh(new T.CylinderGeometry(2.25,2.5,.75,48),paleStone,fountain,0,.38,0);
  mesh(new T.CylinderGeometry(1.86,1.95,.12,48),darkStone,fountain,0,.79,0);
  const waterMat=new T.MeshPhysicalMaterial({color:0x5b9ca5,roughness:.16,metalness:.12,clearcoat:.8,transparent:true,opacity:.92});
  const water=mesh(new T.CircleGeometry(1.72,32),waterMat,fountain,0,.86,0,false,false);water.rotation.x=-Math.PI/2;
  mesh(new T.CylinderGeometry(.22,.35,1.2,18),paleStone,fountain,0,1.4,0);
  const orbCore=mesh(new T.SphereGeometry(.48,48,32),new T.MeshPhysicalMaterial({color:0xbfeeff,metalness:.28,roughness:.08,transmission:.34,thickness:.6,ior:1.42,clearcoat:1,clearcoatRoughness:.025,emissive:0x4b9dbb,emissiveIntensity:1.05}),fountain,0,2.05,0,false,false);
  const orbShell=mesh(new T.SphereGeometry(.58,40,28),new T.MeshPhysicalMaterial({color:0x8bdfff,metalness:.12,roughness:.04,transmission:.92,thickness:.12,ior:1.33,transparent:true,opacity:.18,clearcoat:1,side:T.DoubleSide,depthWrite:false}),fountain,0,2.05,0,false,false);
  const orbRingA=mesh(new T.TorusGeometry(.72,.025,10,96),new T.MeshStandardMaterial({color:0xd9f6ff,metalness:.82,roughness:.16,emissive:0x3c9bbd,emissiveIntensity:.42}),fountain,0,2.05,0,false,false);orbRingA.rotation.set(.72,.2,.1);
  const orbRingB=mesh(new T.TorusGeometry(.88,.012,8,96),new T.MeshStandardMaterial({color:0x9ce8ff,metalness:.72,roughness:.2,emissive:0x237ca8,emissiveIntensity:.28}),fountain,0,2.05,0,false,false);orbRingB.rotation.set(-.5,.8,.3);
  const orbLight=new T.PointLight(0x8edfff,2.2,11,2);orbLight.position.set(0,2.05,0);fountain.add(orbLight);
  // Landmark oak with a visible branching structure and leaf-card clusters.
  // Broadleaf trees rebuilt with tapered organic trunks, branching limbs and
  // overlapping irregular foliage masses. The foliage is instanced per tree.
  function tree(x,z,scale=1,seed=0,autumn=false){
    const g=new T.Group();g.position.set(x,groundY(x,z,0),z);g.scale.setScalar(scale);group.add(g);
    const h=rand(7.2,9.2),leanX=rand(-.35,.35),leanZ=rand(-.35,.35);
    const trunkCurve=new T.CatmullRomCurve3([
      new T.Vector3(0,0,0),new T.Vector3(leanX*.25,h*.28,leanZ*.25),
      new T.Vector3(leanX*.55,h*.62,leanZ*.55),new T.Vector3(leanX,h,leanZ)
    ]);
    const trunkSegments=32,radialSegments=20,frames=trunkCurve.computeFrenetFrames(trunkSegments,false);
    const trunkPos=[],trunkUv=[],trunkIndex=[];
    for(let i=0;i<=trunkSegments;i++){
      const t=i/trunkSegments,center=trunkCurve.getPointAt(t),radius=.56*(1-t)+.115*t;
      for(let j=0;j<=radialSegments;j++){
        const a=j/radialSegments*Math.PI*2,n=frames.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i],Math.sin(a));
        const rough=1+Math.sin(a*5+t*19+seed)*.035;
        trunkPos.push(center.x+n.x*radius*rough,center.y+n.y*radius*rough,center.z+n.z*radius*rough);
        trunkUv.push(j/radialSegments,t*1.45);
        if(i<trunkSegments&&j<radialSegments){const k=i*(radialSegments+1)+j;trunkIndex.push(k,k+radialSegments+1,k+1,k+1,k+radialSegments+1,k+radialSegments+2);}
      }
    }
    const trunkGeo=new T.BufferGeometry();trunkGeo.setAttribute('position',new T.Float32BufferAttribute(trunkPos,3));trunkGeo.setAttribute('uv',new T.Float32BufferAttribute(trunkUv,2));trunkGeo.setIndex(trunkIndex);trunkGeo.computeVertexNormals();
    mesh(trunkGeo,barkMat,g,0,0,0,true,true);
    const limbGeo=new T.CylinderGeometry(.035,.16,1,10,3),limbs=new T.InstancedMesh(limbGeo,barkMat,28),dummy=new T.Object3D(),up=new T.Vector3(0,1,0);
    let limbCount=0;
    for(let i=0;i<12;i++){
      const a=i*2.399+seed,sy=h*rand(.43,.76);
      const start=new T.Vector3(leanX*sy/h,sy,leanZ*sy/h);
      const end=new T.Vector3(start.x+Math.cos(a)*rand(2.0,3.5),sy+rand(1.1,2.4),start.z+Math.sin(a)*rand(2.0,3.5));
      const d=end.clone().sub(start);
      dummy.position.copy(start).add(end).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(up,d.clone().normalize());
      dummy.scale.set(rand(.82,1.12),d.length(),rand(.82,1.12));dummy.updateMatrix();limbs.setMatrixAt(limbCount++,dummy.matrix);
      for(let sub=0;sub<1;sub++){
        const mid=start.clone().lerp(end,.58),sa=a+rand(-.9,.9),tip=mid.clone().add(new T.Vector3(Math.cos(sa)*1.45,rand(.8,1.5),Math.sin(sa)*1.45)),sd=tip.clone().sub(mid);
        dummy.position.copy(mid).add(tip).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(up,sd.clone().normalize());dummy.scale.set(.72,sd.length(),.72);dummy.updateMatrix();limbs.setMatrixAt(limbCount++,dummy.matrix);
      }
    }
    limbs.count=limbCount;limbs.instanceMatrix.needsUpdate=true;limbs.castShadow=true;g.add(limbs);
    const leafColors=autumn?[0x8b6a3d,0xa98a4e,0x6f7542,0xb18b4c]:[0x344b2d,0x405b34,0x526d3b,0x688346,0x81944f,0x354d30,0x71864a];
    // Individual broadleaf cards create a broken, organic canopy silhouette.
    // There are no spherical leaf clumps: each leaf has a tapered blade shape,
    // varied orientation, scale and natural colour, layered around branch tips.
    const canopyMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.96,side:T.DoubleSide});
    const leafCount=360,leaves=new T.InstancedMesh(leafGeo,canopyMat,leafCount),leafDummy=new T.Object3D();
    for(let i=0;i<leafCount;i++){
      const a=rand(0,Math.PI*2),u=rand(-.88,.88);
      const radial=Math.sqrt(1-u*u)*rand(1.15,3.65);
      const clusterY=h*.73+u*2.35+rand(-.32,.32);
      leafDummy.position.set(Math.cos(a)*radial+leanX,clusterY,Math.sin(a)*radial+leanZ);
      leafDummy.rotation.set(rand(-1.0,1.0),a+rand(-.9,.9),rand(-1.1,1.1));
      const s=rand(.52,.92);
      leafDummy.scale.set(s*rand(.72,1.18),s*rand(1.05,1.75),1);
      leafDummy.updateMatrix();leaves.setMatrixAt(i,leafDummy.matrix);
      leaves.setColorAt(i,new T.Color(leafColors[Math.floor(rand(0,leafColors.length))]));
    }
    leaves.instanceMatrix.needsUpdate=true;leaves.castShadow=true;leaves.receiveShadow=true;g.add(leaves);
    addCollider(x,z,.82*scale,.82*scale);
    return g;
  }
  tree(-8,-7,1.12,2);tree(8,-7,.78,5);tree(-25,14,.8,1);tree(25,10,.85,4);
  // Mid-valley woodland adds natural tree clusters while preserving clear paths and house approaches.
  let woodlandCount=0;
  for(let attempt=0;attempt<220&&woodlandCount<22;attempt++){
    const x=rand(-57,57),z=rand(-57,57),riverX=37+Math.sin((z+72)/2.05*.17)*4.4+Math.sin((z+72)/2.05*.055)*2.1;
    if(Math.hypot(x,z)<22||Math.abs(x-riverX)<9||Math.hypot(x+35,z+34)<12||Math.hypot(x+39,z-39)<12||Math.hypot(x-10,z+34)<12)continue;
    if(homes.some(h=>Math.hypot(x-h[0],z-h[1])<10))continue;
    const nearRoad=streetNetwork.some(st=>st.points.slice(1).some((p,j)=>{const a=st.points[j],dx=p[0]-a[0],dz=p[1]-a[1],l=dx*dx+dz*dz,t=clamp(((x-a[0])*dx+(z-a[1])*dz)/l,0,1);return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<5;}));
    if(nearRoad)continue;
    tree(x,z,rand(.55,.82),attempt+91,attempt%9===0);woodlandCount++;
  }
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
      wallPanel(g,plasterMat,w,2.28,.24,0,1.94,side*(d/2-.20),Math.round(x*13+z*7)+side*11);
      const sideWall=wallPanel(g,plasterMat,d,2.28,.24,side*(w/2-.20),1.94,0,Math.round(x*13+z*7)+side*19);
      sideWall.rotation.y=Math.PI/2;
      wallPanel(g,wallStone,w,1.52,.28,0,.42,side*(d/2-.14),Math.round(x*9+z*5)+side*3);
      const returnStone=wallPanel(g,wallStone,d,1.52,.28,side*(w/2-.14),.42,0,Math.round(x*9+z*5)-side*7);
      returnStone.rotation.y=Math.PI/2;
    }
    // Thick front and rear gables, plus the two side gables.
    for(const side of [-1,1]){
      gableInfill(g,plasterMat,w,4.22,6.55,.22,side*(d/2-.11));
      const sideGable=gableInfill(g,plasterMat,d,4.22,6.55,.22,0);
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
    // Individual plank-faced door leaves with iron straps and visible grain.
    for(let board=0;board<6;board++){
      const bx=-w*.2-.38+board*.152;
      box(g,timberLight,bx,1.62,d/2+.345,.148,2.12,.055);
    }
    for(const yy of [.82,2.38]){
      box(g,iron,-w*.2,yy,d/2+.385,.82,.075,.045);
    }
    box(g,iron,-w*.2+.29,1.68,d/2+.405,.075,.075,.075);
    for(const yy of [.86,2.34]){
      for(const side of [-1,1])box(g,iron,-w*.2+side*.35,yy,d/2+.412,.055,.12,.045);
    }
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
    // Detailed glass lanterns at the entry and a warm interior hanging lamp.
    makeLantern(g,-w*.2,2.45,d/2+.48,.76);
    makeLantern(g,0,3.05,0,.62);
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
  // Hollow masonry shaft: open centre, inner stone lining and a recessed floor.
  const wellOuter=mesh(new T.CylinderGeometry(1.3,1.48,1.15,48,1,true),mat(0xb0a18a,.94,{side:T.DoubleSide}),well,0,.58,0);
  const wellInner=mesh(new T.CylinderGeometry(1.04,1.2,1.12,48,1,true),mat(0x5c554b,.98,{side:T.DoubleSide}),well,0,.58,0);
  mesh(new T.CylinderGeometry(1.08,1.08,.14,48),darkStone,well,0,.08,0);
  const wellRim=mesh(new T.RingGeometry(1.02,1.42,64),paleStone,well,0,1.17,0,false,true);wellRim.rotation.x=-Math.PI/2;
  for(const x of [-1.35,1.35])box(well,timber,x,2.2,0,.16,2.1,.16);
  box(well,timber,0,3.3,0,3.1,.18,.2);gableRoof(well,3.2,2.4,3.38,4.35,roof,timber);
  // Two timber market awnings and produce counters.
  for(const [x,z,c] of [[-5.3,-1.8,0xc16f43],[5.3,1.8,0x9c493d]]){
    const stall=new T.Group();stall.position.set(x,.18,z);market.add(stall);
    addCollider(x,z,1.82,1.28);
    for(const sx of [-1.35,1.35])for(const sz of [-.85,.85])box(stall,timber,sx,1.35,sz,.13,2.7,.13);
    box(stall,mat(c,.82),0,2.72,0,3.25,.16,2.2);
    box(stall,timber,0,.95,1.02,3.1,.35,.28);
    for(let j=0;j<5;j++)mesh(new T.SphereGeometry(.16,16,12),mat(j%2?0xe4a44e:0x9e4c35,.8),stall,-1.1+j*.55,1.28,1.02);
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
  const spire=mesh(new T.ConeGeometry(2.5,5,24),roof,chapel,0,15,-5.7);
  const cross=box(chapel,iron,0,18,-5.7,.22,2.2,.22);
  addCollider(-35,-34,6.45,7.9);
  // Southern gatehouse and palisade ring with a wide road opening.
  const gate=new T.Group();gate.position.set(0,groundY(0,54),54);group.add(gate);
  for(const x of [-4.2,4.2]){mesh(new T.CylinderGeometry(.65,.85,5.2,10),stone,gate,x,2.6,0);const cap=mesh(new T.ConeGeometry(.9,1.2,18),roofWarm,gate,x,5.8,0);addCollider(x,54,.92,.92);}
  box(gate,timber,0,4.9,0,9,.45,.6);
  for(const x of [-2.1,2.1]){box(gate,timber,x,1.8,0,.22,3.6,.4);addCollider(x,54,.22,.42);for(let k=0;k<5;k++)box(gate,timber,x+(k-2)*.42,1.8,.24,.1,3.3,.12);}
  for(let i=0;i<104;i++){const a=i/104*Math.PI*2,x=Math.cos(a)*48,z=Math.sin(a)*45;if(Math.abs(x)<6&&z>42)continue;const y=groundY(x,z);const post=mesh(new T.CylinderGeometry(.09,.15,2.9,14),timber,group,x,y+1.45,z);post.rotation.z=Math.cos(a)*-.07;post.rotation.x=Math.sin(a)*.07;addCollider(x,z,.2,.2);if(i%2===0){const rail=box(group,timber,x,y+2.05,z,2.1,.13,.15,-a);}}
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
      const size=rand(.45,1.05),b=mesh(new T.IcosahedronGeometry(1,2),rockMat,group,px,groundY(px,pz,size*.22),pz,true,true);
      b.scale.set(size*rand(1.1,1.8),size*rand(.65,1.05),size*rand(.9,1.5));b.rotation.set(rand(-.3,.3),rand(0,6.28),rand(-.3,.3));
    }
  }
  // River channel follows the eastern valley, with natural banks and two crossings.
  // Match the exact centreline used by the terrain heightfield's carved channel.
  const riverCenterAt=z=>37+Math.sin((z+72)/2.05*.17)*4.4+Math.sin((z+72)/2.05*.055)*2.1;
  const riverPts=[];for(let i=0;i<=70;i++){const z=-72+i*2.05,x=riverCenterAt(z);riverPts.push(new T.Vector3(x,terrainHeightAt(x,z)+.18,z));}
  const riverCurve=new T.CatmullRomCurve3(riverPts),riverVerts=[],riverUvs=[],riverIdx=[];
  const waterLevel=riverPts.reduce((sum,p)=>sum+p.y,0)/riverPts.length;
  // Current flows from the rocky headwater at +Z toward the southern outlet.
  // Bridge crossings are excluded so the river current cannot slide the player sideways.
  function getRiverCurrent(x,z){
    if([-22,30].some(bridgeZ=>Math.abs(z-bridgeZ)<3.6&&Math.abs(x-riverCenterAt(bridgeZ))<7.4))return null;
    let nearest=null,bestDistance=Infinity;
    for(let i=0;i<=120;i++){
      const t=i/120,p=riverCurve.getPoint(t),d=Math.hypot(x-p.x,z-p.z);
      if(d<bestDistance){bestDistance=d;nearest={t,p};}
    }
    if(bestDistance>6.8)return null;
    const tangent=riverCurve.getTangent(nearest.t),strength=(1-Math.min(bestDistance/6.8,1))*.72;
    return {x:-tangent.x*strength,z:-tangent.z*strength,distance:bestDistance,waterLevel};
  }
  // Subdivided water follows the actual carved terrain cross-section instead
  // of floating as a flat ribbon. This produces a filled, terrain-water look.
  const waterRows=260,waterCols=18,riverHalfWidth=6.35;
  for(let i=0;i<=waterRows;i++){
    const t=i/waterRows,p=riverCurve.getPoint(t),tan=riverCurve.getTangent(t);
    const side=new T.Vector3(-tan.z,0,tan.x).normalize();
    const halfWidth=riverHalfWidth+Math.sin(i*.13)*.12+Math.sin(i*.037)*.08;
    for(let j=0;j<=waterCols;j++){
      const u=j/waterCols,across=(u-.5)*2*halfWidth;
      const x=p.x+side.x*across,z=p.z+side.z*across;
      riverVerts.push(x,terrainHeightAt(x,z)+.19-waterLevel,z);
      riverUvs.push(u,t*30);
      if(i<waterRows&&j<waterCols){
        const a=i*(waterCols+1)+j,b=a+waterCols+1;
        riverIdx.push(a,a+1,b,a+1,b+1,b);
      }
    }
  }
  // Very subtle normal detail keeps reflections calm rather than choppy.
  const normalSize=128,normalData=new Uint8Array(normalSize*normalSize*4);
  for(let y=0;y<normalSize;y++)for(let x=0;x<normalSize;x++){
    const i=(y*normalSize+x)*4;
    normalData[i]=128+Math.sin(x*.11+y*.07)*23+Math.sin(y*.19)*8;
    normalData[i+1]=128+Math.cos(y*.13-x*.06)*23+Math.cos(x*.17)*8;
    normalData[i+2]=254;normalData[i+3]=255;
  }
  const waterNormals=new T.DataTexture(normalData,normalSize,normalSize,T.RGBAFormat);
  waterNormals.wrapS=waterNormals.wrapT=T.RepeatWrapping;waterNormals.needsUpdate=true;
  waterNormals.magFilter=T.LinearFilter;waterNormals.minFilter=T.LinearMipmapLinearFilter;waterNormals.generateMipmaps=true;
  const waterGeo=new T.BufferGeometry();
  waterGeo.setAttribute('position',new T.Float32BufferAttribute(riverVerts,3));
  waterGeo.setAttribute('uv',new T.Float32BufferAttribute(riverUvs,2));
  waterGeo.setIndex(riverIdx);waterGeo.computeVertexNormals();
  // A dedicated river shader guarantees a visible, opaque water surface even
  // when the planar-reflection helper cannot resolve this curved heightfield.
  const riverMaterial=new T.ShaderMaterial({
    uniforms:{uTime:{value:0},uSunDirection:{value:new T.Vector3(-.82,.35,-.42).normalize()},uDaylight:{value:1}},
    vertexShader:`uniform float uTime;varying vec2 vUv;varying vec3 vWorldPosition;varying vec3 vNormal;varying float vWave;
      void main(){vUv=uv;vec3 displaced=position;
        float a=sin(uv.y*48.0-uTime*2.8+sin(uv.x*13.0+uTime*.4)*1.4);
        float b=sin(uv.y*23.0-uTime*1.65+uv.x*19.0);
        float c=sin(uv.y*105.0-uTime*4.1+uv.x*8.0);
        float wave=a*.105+b*.055+c*.018;displaced.y+=wave;vWave=wave;
        vec4 world=modelMatrix*vec4(displaced,1.0);vWorldPosition=world.xyz;
        vNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`uniform float uTime;uniform vec3 uSunDirection;uniform float uDaylight;
      varying vec2 vUv;varying vec3 vWorldPosition;varying vec3 vNormal;varying float vWave;
      void main(){
        vec2 uv=vUv;vec3 V=normalize(cameraPosition-vWorldPosition);vec3 L=normalize(uSunDirection);
        float phase=uTime;
        float w1=sin(uv.y*165.0-phase*4.2+sin(uv.x*23.0+phase*.4)*1.8);
        float w2=sin(uv.y*91.0-phase*2.7+uv.x*42.0+sin(uv.y*17.0)*.8);
        float w3=sin(uv.y*310.0-phase*6.1+uv.x*13.0);
        vec3 N=normalize(vNormal+vec3(cos(uv.x*23.0+phase*.4)*.11+cos(uv.x*42.0+uv.y*17.0)*.07,0.0,
          cos(uv.y*165.0-phase*4.2)*.22+cos(uv.y*91.0-phase*2.7+uv.x*42.0)*.13));
        N=normalize(N+vec3(cos(uv.y*48.0-uTime*2.8)*.18+cos(uv.y*23.0-uTime*1.65)*.08,0.0,cos(uv.x*13.0+uTime*.4)*.12));
        float ndv=max(dot(N,V),0.0),fresnel=pow(1.0-ndv,4.0);
        float waveMask=smoothstep(-.1,.9,w1*.48+w2*.36+w3*.16);
        float fineRidges=pow(max(0.0,w3*.5+.5),8.0);
        float edgeFoam=1.0-smoothstep(.02,.19,min(uv.x,1.0-uv.x));
        vec3 deep=mix(vec3(.006,.025,.038),vec3(.012,.065,.085),uDaylight);
        vec3 shallow=mix(vec3(.018,.075,.084),vec3(.035,.16,.17),uDaylight);
        vec3 skyReflect=mix(vec3(.025,.055,.095),vec3(.48,.66,.72),uDaylight);
        vec3 water=mix(deep,shallow,smoothstep(.02,.42,waveMask)*.32);
        water=mix(water,skyReflect,clamp(fresnel*.72,0.0,.68));
        vec3 R=reflect(-L,N);float sunAlignment=max(dot(R,V),0.0);
        float broadGlare=pow(sunAlignment,18.0)*(.08+uDaylight*.72);
        float sharpGlare=pow(sunAlignment,105.0)*(.15+uDaylight*4.8);
        float microGlitter=pow(max(dot(reflect(-L,normalize(N+vec3(w1*.08,w2*.05,w3*.08))),V),0.0),190.0)*(.1+uDaylight*2.4);
        water+=vec3(.72,.82,.88)*broadGlare+vec3(1.0,.94,.78)*(sharpGlare+microGlitter*fineRidges);
        water+=vec3(.055,.15,.17)*waveMask*.22+vec3(.025,.065,.075)*clamp(abs(vWave)*2.0,0.0,.3);
        water=mix(water,vec3(.72,.86,.88),edgeFoam*.13);
        water+=vec3(.035,.055,.06)*max(dot(N,L),0.0)*uDaylight;
        gl_FragColor=vec4(water,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>}`,
    side:T.DoubleSide,transparent:false,depthWrite:true
  });
  const riverWater=new T.Mesh(waterGeo,riverMaterial);
  riverWater.name='Visible animated Oakhaven river';riverWater.position.y=waterLevel;riverWater.renderOrder=2;riverWater.castShadow=false;riverWater.receiveShadow=true;group.add(riverWater);
  // A separate physically reflective Water surface sits inside the hollow well.
  const wellWater=new Water(new T.CircleGeometry(1.005,64),{
    textureWidth:256,textureHeight:256,waterNormals,
    sunDirection:(sun?.position?.clone().normalize()||new T.Vector3(-.82,.27,-.49).normalize()),
    sunColor:0xffe8c9,waterColor:0x244f59,
    distortionScale:3.8,alpha:.99,fog:true
  });
  wellWater.rotation.x=-Math.PI/2;wellWater.position.set(0,1.02,0);
  wellWater.renderOrder=3;well.add(wellWater);
  // Curved translucent waterfall at the southern river outlet.
  const fallX=riverCenterAt(-72);
  const fallZ=-72,fallTop=terrainHeightAt(fallX,fallZ)+.19,fallDrop=5.2,fallWidth=5.1;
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
  // Rocky mountain headwater at the raised end of the stream.
  const headX=riverCenterAt(72),headZ=72,headBase=terrainHeightAt(headX,headZ)+.19,headDrop=3.6;
  const headwater=mesh(new T.PlaneGeometry(4.1,headDrop,2,24),fallMat.clone(),group,headX,headBase+headDrop*.5,headZ+1.05,false,false);
  headwater.rotation.y=Math.PI;headwater.renderOrder=3;
  const waterfallSprays=[];
  for(const source of [{x:fallX,z:fallZ-.12,top:fallTop,drop:fallDrop,width:fallWidth},{x:headX,z:headZ+1.05,top:headBase+headDrop,drop:headDrop,width:4.1}]){
    const count=96,positions=new Float32Array(count*3),phases=new Float32Array(count);
    for(let i=0;i<count;i++){phases[i]=rand(0,1);positions[i*3]=source.x+rand(-source.width*.5,source.width*.5);positions[i*3+1]=source.top-rand(0,source.drop);positions[i*3+2]=source.z+rand(-.3,.3);}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(positions,3));
    const points=new T.Points(geo,new T.PointsMaterial({color:0xdaf8ff,size:.085,transparent:true,opacity:.68,depthWrite:false,blending:T.AdditiveBlending}));
    points.frustumCulled=false;group.add(points);waterfallSprays.push({points,positions,phases,source});
  }
  for(let i=0;i<18;i++){
    const side=i%2?1:-1,offset=rand(2.3,5.1),rx=headX+side*offset,rz=headZ+rand(-1.4,2.8),ry=terrainHeightAt(rx,rz);
    const b=mesh(new T.DodecahedronGeometry(rand(.75,1.5),2),rockMat,group,rx,ry+.25,rz,true,true);
    b.scale.set(rand(1.1,1.8),rand(.7,1.35),rand(.9,1.55));b.rotation.set(rand(-.22,.22),rand(0,6.28),rand(-.22,.22));
  }
  const foamMat=new T.MeshPhysicalMaterial({color:0xe7f5f3,roughness:.24,transparent:true,opacity:.68,clearcoat:.8});
  const foam=mesh(new T.CircleGeometry(3.25,48),foamMat,group,fallX,fallTop-fallDrop+.08,fallZ-.12,false,false);foam.rotation.x=-Math.PI/2;foam.renderOrder=4;
  const mistMat=new T.MeshBasicMaterial({color:0xd8e9e5,transparent:true,opacity:.12,depthWrite:false});
  const mistPuffs=[];
  for(let i=0;i<9;i++){const puff=mesh(new T.SphereGeometry(rand(.45,.95),12,10),mistMat,group,fallX+rand(-2.4,2.4),fallTop-fallDrop+rand(.1,1.4),fallZ-rand(.2,1.8),false,false);puff.scale.y=.48;puff.userData.baseY=puff.position.y;mistPuffs.push(puff);}
  // Sculpted riverbed and broad natural banks. The banks use exposed earth,
  // gravel and grass verges so the river reads as a channel, not a blue strip.
  const bankMat=new T.MeshStandardMaterial({color:0xb39a70,map:earthTexture,bumpMap:earthTexture,bumpScale:.055,roughness:1});
  // Gravel and grass shoulders stay outside the water boundary; the sculpted
  // terrain itself forms the riverbed, with no dark overlay ribbon.
  for(const side of [-1,1]){
    const bankPts=riverPts.map(p=>[p.x+side*7.15,p.z]);
    ribbon(bankPts,1.15,bankMat,.055,160);
    const vergePts=riverPts.map(p=>[p.x+side*8.35,p.z]);
    ribbon(vergePts,.62,vergeMat,.075,160);
  }
  // Curved timber footbridges: each plank rises into a shallow arch and the
  // handrails follow the same continuous curve. All visible wood uses plank.jpg.
  for(const z of [-22,30]){
    const x=riverCenterAt(z);
    let nearestT=0,nearestZ=Infinity;
    for(let i=0;i<=120;i++){const t=i/120,d=Math.abs(riverCurve.getPoint(t).z-z);if(d<nearestZ){nearestZ=d;nearestT=t;}}
    const tangent=riverCurve.getTangent(nearestT);
    const bridge=new T.Group();
    const bridgeAngle=Math.atan2(tangent.x,tangent.z);
    const bankHeightA=terrainHeightAt(x-Math.cos(bridgeAngle)*6.25,z+Math.sin(bridgeAngle)*6.25);
    const bankHeightB=terrainHeightAt(x+Math.cos(bridgeAngle)*6.25,z-Math.sin(bridgeAngle)*6.25);
    const bridgeBaseY=(bankHeightA+bankHeightB)*.5+.28;
    bridge.position.set(x,bridgeBaseY,z);
    bridge.rotation.y=bridgeAngle;
    group.add(bridge);
    // Extend the bridge beyond both banks and register a matching walkable
    // collision footprint. The deck is continuous, not separated stepping planks.
    const bridgeHalfSpan=6.25;
    const bankA=0.0;
    const bankB=0.0;
    const deckY=localX=>{const t=(localX+bridgeHalfSpan)/(bridgeHalfSpan*2);return bankA*(1-t)+bankB*t+.5*Math.sin(Math.PI*t);};
    // Invisible continuous curved collision skin beneath the separated planks.
    // The raycaster can never slip through the tiny seams between deck boards.
    const walkPositions=[],walkIndices=[];
    for(let i=0;i<=26;i++){
      const px=-6.25+i*.5,y=deckY(px)+.105;
      walkPositions.push(px,y,-2.075,px,y,2.075);
      if(i<26){const k=i*2;walkIndices.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    const walkGeometry=new T.BufferGeometry();
    walkGeometry.setAttribute('position',new T.Float32BufferAttribute(walkPositions,3));
    walkGeometry.setIndex(walkIndices);walkGeometry.computeVertexNormals();
    const walkSkin=mesh(walkGeometry,new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true,opacity:0,depthWrite:false,colorWrite:false}),bridge,0,0,0,false,false);
    walkableSurfaces.push(walkSkin);
    for(let i=0;i<26;i++){
      const px=-6.25+i*.5,py=deckY(px);
      const deckPlank=box(bridge,timberLight,px,py,0,.49,.2,4.15);
      walkableSurfaces.push(deckPlank);
    }
    for(const side of [-1,1]){
      const beamPts=[];
      for(let i=0;i<=26;i++){const px=-6.25+i*.5;beamPts.push(new T.Vector3(px,deckY(px)-.2,side*1.92));}
      const beamCurve=new T.CatmullRomCurve3(beamPts);
      mesh(new T.TubeGeometry(beamCurve,48,.15,8,false),timber,bridge);
      const railPts=[];
      for(let i=0;i<=26;i++){const px=-6.25+i*.5;railPts.push(new T.Vector3(px,deckY(px)+1.02,side*1.98));}
      const railCurve=new T.CatmullRomCurve3(railPts);
      mesh(new T.TubeGeometry(railCurve,48,.105,8,false),timber,bridge);
      for(let i=0;i<=10;i++){
        const px=-5.95+i*1.19,py=deckY(px);
        box(bridge,timber,px,py+.52,side*1.98,.15,.96,.15);
      }
    }
  }
  // Warm path torches guide the town lanes and bridge approaches.
  const torchSpots=[[-4.4,55],[4.4,39],[-4.4,22],[4.4,5],[-4.4,-12],[4.4,-29],[-4.4,-47],[4.4,-63]];
  for(const [x,z] of torchSpots)addPathTorch(x,z);
  for(const z of [-22,30]){
    const x=riverCenterAt(z);
    addPathTorch(x-7.8,z-1.8);addPathTorch(x+7.8,z+1.8);
  }
  // Mountain ascent: a broad switchback track climbs the rocky headwater peak.
  const peakX=51,peakZ=58,trailPoints=[[49,32],[54,36],[58,41],[58,46],[56,51],[53,55],[51,58]];
  const mountainTrail=ribbon(trailPoints,2.65,rockMat,.18,150);
  mountainTrail.material=rockMat;
  addPathTorch(55,40);addPathTorch(57,51);
  const trailCurve=new T.CatmullRomCurve3(trailPoints.map(([x,z])=>new T.Vector3(x,groundY(x,z,.2),z)));
  for(let i=0;i<48;i++){
    const t=(i+.5)/48,p=trailCurve.getPoint(t),tan=trailCurve.getTangent(t),step=mesh(new T.BoxGeometry(2.35,.16,.42),rockMat,group,p.x,groundY(p.x,p.z,.2)+.08,p.z,false,true);
    step.rotation.y=Math.atan2(tan.x,tan.z);step.rotation.z=rand(-.035,.035);
  }
  // Rock outcrops break up the grass on the mountain's steeper shoulders.
  for(let i=0;i<54;i++){
    const a=rand(0,Math.PI*2),r=rand(8.2,17.5),x=peakX+Math.cos(a)*r,z=peakZ+Math.sin(a)*r;
    if(trailPoints.some(([tx,tz])=>Math.hypot(tx-x,tz-z)<2.2))continue;
    const rock=mesh(new T.SphereGeometry(1,24,16),rockMat,group,x,groundY(x,z,.24),z,true,true);
    const size=rand(.65,1.75);rock.scale.set(size*rand(1.1,1.8),size*rand(.55,1.1),size*rand(.9,1.5));
    rock.rotation.set(rand(-.25,.25),rand(0,6.28),rand(-.22,.22));
  }
  // A stone-and-timber lookout hut sits on the summit, with a lit window and hearth lantern.
  const summit=new T.Group();summit.position.set(peakX,groundY(peakX,peakZ,.18),peakZ);group.add(summit);
  box(summit,timber,0,.16,0,6.1,.32,5.6);
  wallPanel(summit,wallStone,2.25,2.8,.3,-1.78,.32,2.65,4);
  wallPanel(summit,wallStone,2.25,2.8,.3,1.78,.32,2.65,5);
  box(summit,wallStone,0,2.72,2.65,1.25,.55,.3);
  wallPanel(summit,wallStone,5.8,2.8,.3,0,.32,-2.65,6);
  const hutSideA=wallPanel(summit,wallStone,5.3,2.8,.3,-2.75,.32,0,7);hutSideA.rotation.y=Math.PI/2;
  const hutSideB=wallPanel(summit,wallStone,5.3,2.8,.3,2.75,.32,0,8);hutSideB.rotation.y=-Math.PI/2;
  gableInfill(summit,wallStone,5.8,3.12,4.8,.3,2.65);
  gableInfill(summit,wallStone,5.8,3.12,4.8,.3,-2.65);
  gableRoof(summit,5.9,5.6,3.15,5.05,roofWarm,timber);
  box(summit,timberLight,-.55,1.45,2.45,1.05,2.25,.12,-.9);
  box(summit,iron,-.42,1.48,2.93,.08,.08,.06);
  for(const wx of [-1.75,1.75]){
    box(summit,glass,wx,1.85,2.83,.72,.88,.055);
    box(summit,iron,wx,1.85,2.88,.075,.98,.08);
    box(summit,iron,wx,1.85,2.88,.82,.075,.08);
  }
  makeLantern(summit,-2.25,2.35,2.95,.78,.34);
  addCollider(peakX-1.78,peakZ+2.65,1.18,.2);
  addCollider(peakX+1.78,peakZ+2.65,1.18,.2);
  addCollider(peakX,peakZ-2.65,3,.2);
  addCollider(peakX-2.75,peakZ,.2,2.55);
  addCollider(peakX+2.75,peakZ,.2,2.55);
  // Farmstead, tilled beds, crop rows, barn and livestock paddock south-west.
  const farm=new T.Group();farm.position.set(-39,groundY(-39,39),39);group.add(farm);
  addCollider(-39,39,5.25,4.25);
  box(farm,timber,0,2.2,0,10,4.4,8);gableRoof(farm,10,8,4.45,7.25,roofWarm,timber);
  for(let row=0;row<5;row++){const z=-12+row*2.5;box(farm,mat(0xffffff,1,{map:earthTexture,bumpMap:earthTexture,bumpScale:.03}),-13,.12,z,7,.2,1.5);for(let j=0;j<13;j++){const sprout=mesh(leafGeo,leafMat,farm,-16+j*.5,.44,z,false,true);sprout.rotation.set(rand(-.2,.2),rand(0,6.28),rand(-.3,.3));sprout.scale.set(.38,.8,.5);}}
  for(let i=0;i<12;i++){const x=8+(i%4)*1.4,z=-5+Math.floor(i/4)*1.4;box(farm,timber,x,.75,z,.13,1.5,.13);}
  // Watermill by the river with wheel and millrace.
  const mill=new T.Group();mill.position.set(49,groundY(49,8),8);group.add(mill);
  box(mill,paleStone,0,2.7,0,9,5.4,8);gableRoof(mill,9,8,5.45,8.1,roofWarm,timber);
  const wheel=mesh(new T.TorusGeometry(2.1,.18,10,32),timber,mill,5,2.1,2);wheel.rotation.y=Math.PI/2;
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2,spoke=box(mill,timber,5+Math.cos(a)*1.05,2.1+Math.sin(a)*1.05,2,.16,2.1,.16);spoke.rotation.z=-a;}
  addCollider(49,8,4.95,4.45);
  // Forest perimeter: broadleaf oak and beech only — no pine trees.
  for(let i=0;i<108;i++){
    const a=i/108*Math.PI*2,r=91+rand(-3.5,4.5),x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(Math.abs(x-37)<11)continue;
    tree(x,z,rand(.82,1.22),i,i%8===0);
  }
  // Natural understorey: instanced grass blades and scattered shrubs away from paths/buildings.
  const bladeGeo=new T.BufferGeometry(),verts=[-.045,0,0,.045,0,0,0,.42,.025,-.045,0,0,0,.42,.025,.045,0,0];
  bladeGeo.setAttribute('position',new T.Float32BufferAttribute(verts,3));bladeGeo.computeVertexNormals();
  const bladeCounts=[10500,9000,6500,4500],bladeMeshes=grassMats.map((m,i)=>new T.InstancedMesh(bladeGeo,m,bladeCounts[i])),dummy=new T.Object3D(),used=[0,0,0,0];
  const roadLines=[mainRoad,westRoad,eastRoad,chapelRoad,farmRoad,northRiverRoad,innLane];
  const distanceToSegment=(px,pz,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?clamp(((px-a[0])*dx+(pz-a[1])*dz)/l,0,1):0;return Math.hypot(px-a[0]-dx*t,pz-a[1]-dz*t);};
  for(let i=0;i<33000;i++){
    const x=rand(-96,96),z=rand(-96,96);
    if(Math.hypot(x,z)<11||Math.abs(x-37)<5.8)continue;
    if(homes.some(h=>Math.hypot(x-h[0],z-h[1])<6.2))continue;
    if(roadLines.some(line=>line.slice(1).some((b,j)=>distanceToSegment(x,z,line[j],b)<2.5)))continue;
    if(Math.hypot(x+35,z+34)<9||Math.hypot(x+39,z-39)<10)continue;
    const k=Math.floor(rand(0,4)),n=used[k]++;if(n>=bladeCounts[k])continue;
    dummy.position.set(x,groundY(x,z,.015),z);dummy.rotation.set(rand(-.1,.1),rand(0,6.28),rand(-.12,.12));const s=rand(.65,1.35);dummy.scale.set(s,s,s);dummy.updateMatrix();bladeMeshes[k].setMatrixAt(n,dummy.matrix);
  }
  bladeMeshes.forEach((m,i)=>{m.count=Math.min(used[i],bladeCounts[i]);m.instanceMatrix.needsUpdate=true;m.frustumCulled=false;group.add(m);});
  // Dense, low roadside grass verges: seeded tufts sit just outside the dirt
  // carriageway so the walking surface remains clear and readable.
  const vergeBladeCount=6200,vergeGrass=new T.InstancedMesh(bladeGeo,grassMats[1],vergeBladeCount),vergeDummy=new T.Object3D();
  let vergeUsed=0;
  for(const line of roadLines)for(let j=0;j<line.length-1;j++){
    const a=line[j],b=line[j+1],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
    const width=streetNetwork.find(st=>st.points===line)?.width||2.8;
    const count=Math.max(18,Math.floor(len*2.1));
    for(let k=0;k<count&&vergeUsed<vergeBladeCount;k++)for(const side of [-1,1]){
      if(vergeUsed>=vergeBladeCount)break;
      const t=(k+rand(.08,.92))/count,off=width*.5+rand(.22,1.05),x=a[0]+dx*t+nx*side*off,z=a[1]+dz*t+nz*side*off;
      if(homes.some(h=>Math.hypot(x-h[0],z-h[1])<Math.max(h[2],h[3])*.52+1.1))continue;
      vergeDummy.position.set(x,groundY(x,z,.018),z);vergeDummy.rotation.set(rand(-.08,.08),rand(0,6.28),rand(-.1,.1));
      const sc=rand(.72,1.18);vergeDummy.scale.set(sc,sc*rand(.75,1.15),sc);vergeDummy.updateMatrix();vergeGrass.setMatrixAt(vergeUsed++,vergeDummy.matrix);
    }
  }
  vergeGrass.count=vergeUsed;vergeGrass.instanceMatrix.needsUpdate=true;vergeGrass.frustumCulled=false;group.add(vergeGrass);
  const shrubSpots=[[-31,-24],[-47,-8],[-28,29],[26,31],[57,-17],[59,30],[-55,23],[8,51],[28,-49],[-53,-35],[53,48],[-18,51]];
  const shrubs=new T.InstancedMesh(leafGeo,leafMat,shrubSpots.length*10),sd=new T.Object3D();let si=0;
  for(const [x,z] of shrubSpots)for(let j=0;j<10;j++){
    const a=j*2.399+rand(-.35,.35),rad=rand(.15,.78);
    sd.position.set(x+Math.cos(a)*rad,groundY(x,z,.12)+rand(.18,.9),z+Math.sin(a)*rad);
    sd.rotation.set(rand(-.55,.55),a,rand(-.8,.8));
    const size=rand(.42,.82);sd.scale.set(size*.8,size*1.35,1);sd.updateMatrix();shrubs.setMatrixAt(si++,sd.matrix);
  }
  shrubs.castShadow=true;group.add(shrubs);
  // River stones are placed only on the banks. No reeds, stakes or stick-like
  // props are allowed inside the flowing water surface.
  const pebbleGeo=new T.IcosahedronGeometry(1,2),pebbleMat=rockMat,pebbles=new T.InstancedMesh(pebbleGeo,pebbleMat,140),pd=new T.Object3D();
  for(let i=0;i<140;i++){
    const z=rand(-68,68),side=rand(0,1)<.5?-1:1;
    const x=riverCenterAt(z)+side*rand(2.45,4.15);
    pd.position.set(x,groundY(x,z,.12),z);
    pd.rotation.set(rand(0,3),rand(0,6.28),rand(0,3));
    const s=rand(.12,.36);pd.scale.set(s*1.5,s*.65,s);pd.updateMatrix();pebbles.setMatrixAt(i,pd.matrix);
  }
  pebbles.castShadow=true;group.add(pebbles);
  // A few hand-placed props anchor the market and road edges.
  const barrelMat=mat(0xffffff,.92,{map:plankTexture,bumpMap:plankTexture,bumpScale:.02});
  for(const [x,z] of [[-22,4],[22,-4],[-10,37],[18,-35],[43,18]]){const y=groundY(x,z);mesh(new T.CylinderGeometry(.38,.44,1,12),barrelMat,group,x,y+.5,z);for(const h of [.2,.78]){const hoop=mesh(new T.TorusGeometry(.41,.035,7,16),iron,group,x,y+h,z);hoop.rotation.x=Math.PI/2;}addCollider(x,z,.5,.5);}
  // Small stone boundary markers and signposts guide the outer paths.
  for(const [x,z] of [[-54,0],[0,-65],[55,-35],[-48,47]]){mesh(new T.BoxGeometry(.55,1.3,.55),paleStone,group,x,groundY(x,z)+.65,z);mesh(new T.ConeGeometry(.5,.55,14),roofWarm,group,x,groundY(x,z)+1.55,z);addCollider(x,z,.38,.38);}
  return {group,terrain,walkableSurfaces,homes:homes.length,getRiverCurrent,trees:110,grassBlades:used.reduce((a,b)=>a+b,0),landmarks:['market green','inn','chapel','south gate','river bridges','watermill','farms'],
    update(time=0,daylight=1,sunDirection=null){
      waterNormals.offset.y=time*.006;
      riverMaterial.uniforms.uTime.value=time*.82;
      riverMaterial.uniforms.uDaylight.value=daylight;
      if(sunDirection)riverMaterial.uniforms.uSunDirection.value.copy(sunDirection).normalize();
      if(wellWater.material?.uniforms?.time)wellWater.material.uniforms.time.value=time*.42;
      animatedLights.forEach(lamp=>{
        const flicker=.86+Math.sin(time*8.2+lamp.phase)*.09+Math.sin(time*17.1+lamp.phase*1.7)*.055;
        const nightBoost=.22+(1-daylight)*1.05;
        lamp.light.intensity=lamp.base*nightBoost*flicker;
        lamp.groundSpot.intensity=lamp.spotBase*(.12+(1-daylight)*1.08)*flicker;
        lamp.groundGlow.material.opacity=(.12+(1-daylight)*.55)*flicker;
        lamp.groundGlow.scale.setScalar(.92+Math.sin(time*2.2+lamp.phase)*.035);
        lamp.flame.material.uniforms.uTime.value=time;
        lamp.flame.material.uniforms.uHeat.value=flicker;
        lamp.inner.material.uniforms.uTime.value=time+.16;
        lamp.inner.material.uniforms.uHeat.value=flicker;
        lamp.flameSide.material.uniforms.uTime.value=time+.31;
        lamp.flameSide.material.uniforms.uHeat.value=flicker;
        for(let i=0;i<lamp.sparkCount;i++){
          const age=(time*.72+lamp.phase+i*.173)%1,a=i*2.399+lamp.phase;
          lamp.sparkPositions[i*3]=Math.cos(a)*(.04+age*.13);
          lamp.sparkPositions[i*3+1]=-.06+age*.78;
          lamp.sparkPositions[i*3+2]=Math.sin(a)*(.04+age*.13);
        }
        lamp.sparkGeo.attributes.position.needsUpdate=true;
        lamp.sparks.material.opacity=.48+Math.sin(time*12+lamp.phase)*.22;
      });
      const wellUniforms=wellWater.material?.uniforms;
      if(wellUniforms?.sunDirection&&sunDirection)wellUniforms.sunDirection.value.copy(sunDirection);
      if(wellUniforms?.sunColor)wellUniforms.sunColor.value.set(0x9bbce8).lerp(new T.Color(0xffe8c9),daylight);
      if(wellUniforms?.waterColor)wellUniforms.waterColor.value.set(0x07182c).lerp(new T.Color(0x174d62),daylight);
      fallTexture.offset.y=-time*1.35;
      waterfallSprays.forEach(system=>{
        const {positions,phases,source}=system;
        for(let i=0;i<phases.length;i++){
          const age=(time*.82+phases[i])%1;
          positions[i*3]=source.x+Math.sin(time*2.4+phases[i]*9)*.18+Math.sin(phases[i]*31)*source.width*.34;
          positions[i*3+1]=source.top-age*source.drop;
          positions[i*3+2]=source.z+Math.sin(time*3.1+phases[i]*12)*.25+age*.32;
        }
        system.points.geometry.attributes.position.needsUpdate=true;
        system.points.material.opacity=.42+Math.sin(time*7+source.z)*.16;
      });
      orbCore.position.y=2.05+Math.sin(time*1.35)*.075;orbShell.position.y=orbCore.position.y;
      orbRingA.position.y=orbCore.position.y;orbRingB.position.y=orbCore.position.y;
      orbRingA.rotation.y=time*.48;orbRingB.rotation.z=-time*.34;
      orbLight.intensity=1.9+Math.sin(time*2.1)*.35;
      foam.rotation.z=time*.12;
      mistPuffs.forEach((p,i)=>{p.position.y=p.userData.baseY+Math.sin(time*1.4+i)*.12;p.material.opacity=.09+Math.sin(time*1.8+i)*.025;});
    }
  };
}
