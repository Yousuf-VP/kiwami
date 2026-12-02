// HAND-LABS predictive 3D pose estimator
// Adaptive One-Euro filtering, confidence weighting, bone-length regularization,
// short-horizon look-ahead and bounded tracking-loss persistence.
export const DEPTH_SENSITIVITY=2.2;
export const PREDICTION_SMOOTHING=.78;
export const OCCLUSION_CONFIDENCE_THRESHOLD=.55;
const BONE_EDGES=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[0,9],[9,10],[10,11],[11,12],[0,13],[13,14],[14,15],[15,16],[0,17],[17,18],[18,19],[19,20]];
export function estimateLandmarkConfidence(previous,current){
 if(!current||current.length!==21||current.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z)))return 0;
 if(!previous||previous.length!==21)return 1;
 const changes=BONE_EDGES.map(([a,b])=>{
  const oldLength=Math.hypot(previous[a].x-previous[b].x,previous[a].y-previous[b].y,previous[a].z-previous[b].z);
  const newLength=Math.hypot(current[a].x-current[b].x,current[a].y-current[b].y,current[a].z-current[b].z);
  return Math.abs(newLength-oldLength)/Math.max(.008,oldLength);
 }).sort((a,b)=>a-b);
 const median=(changes[9]+changes[10])*.5;
 return Math.exp(-3.2*median);
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const PARENTS=[-1,0,1,2,3,0,5,6,7,0,9,10,11,0,13,14,15,0,17,18,19];
const CHILDREN=PARENTS.map((p,i)=>p>=0?i:-1).filter(i=>i>=0);
const alpha=(cutoff,dt)=>{const tau=1/(2*Math.PI*Math.max(.01,cutoff));return 1/(1+tau/Math.max(.001,dt))};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clonePoints=points=>points.map(p=>({x:p.x,y:p.y,z:p.z}));

export function createPalmDepthMapper(sensitivity=DEPTH_SENSITIVITY){
 let referencePalmWidth=0,depth=11.5;
 return{
  update(landmarks,videoWidth=640){
   const palmWidth=Math.max(.025,Math.hypot(landmarks[5].x-landmarks[17].x,landmarks[5].y-landmarks[17].y));
   if(!referencePalmWidth)referencePalmWidth=palmWidth;
   const scaleRatio=clamp(palmWidth/referencePalmWidth,.55,1.8);
   const reach=Math.tanh((scaleRatio-1)*sensitivity);
   // Apparent palm width is the primary monocular range cue: a larger palm
   // means the physical hand is closer to the webcam. Map that monotonically
   // to a larger camera-forward distance, pushing the virtual hand farther
   // into the scene. Do not mix landmark-relative Z into root distance; it can
   // reverse the intended direction for some hand poses.
   const target=clamp(11.5+reach*4.0,7.6,15.5);
   depth+=(target-depth)*.38;
   return depth;
  },
  recalibrate(){referencePalmWidth=0;depth=11.5}
 };
}

export function createHandPoseEstimator({predictionMs=25,maxLostFrames=12}={}){
 let points=null,derivatives=null,previousRaw=null,lastTime=0,lostFrames=0,restLengths=null,restPalmWidth=null;
 const edges=CHILDREN.map(child=>[PARENTS[child],child]);
 function constrainBones(input){
  if(!restLengths){
   restLengths=edges.map(([a,b])=>Math.max(.008,distance(input[a],input[b])));
   restPalmWidth=Math.max(.015,distance(input[5],input[17]));
  }
  // Scale every anatomical bone length with apparent palm size. This keeps
  // the pose regularizer from freezing the hand's screen-space size when the
  // real hand moves toward or away from the webcam.
  const palmScale=clamp(distance(input[5],input[17])/restPalmWidth,.5,2.0);
  const out=clonePoints(input);
  for(let pass=0;pass<2;pass++)edges.forEach(([parent,child],i)=>{
   const a=out[parent],b=out[child],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
   const len=Math.max(1e-5,Math.hypot(dx,dy,dz)),target=restLengths[i];
   const scaledTarget=target*palmScale;
   const bounded=clamp(len,scaledTarget*.88,scaledTarget*1.12),scale=bounded/len;
   b.x=a.x+dx*scale;b.y=a.y+dy*scale;b.z=a.z+dz*scale;
  });
  // Keep flexion angles within broad anatomical limits while preserving length.
  const fingers=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
  for(const chain of fingers)for(let k=1;k<chain.length-1;k++){
   const prev=out[chain[k-1]],joint=out[chain[k]],next=out[chain[k+1]];
   const u={x:prev.x-joint.x,y:prev.y-joint.y,z:prev.z-joint.z};
   const v={x:next.x-joint.x,y:next.y-joint.y,z:next.z-joint.z};
   const ul=Math.hypot(u.x,u.y,u.z),vl=Math.hypot(v.x,v.y,v.z);
   if(ul<1e-6||vl<1e-6)continue;
   const dot=clamp((u.x*v.x+u.y*v.y+u.z*v.z)/(ul*vl),-1,1);
   const angle=Math.acos(dot),target=clamp(angle,15*Math.PI/180,175*Math.PI/180);
   if(Math.abs(angle-target)<1e-4)continue;
   const ux=u.x/ul,uy=u.y/ul,uz=u.z/ul;
   let px=v.x/vl-ux*dot,py=v.y/vl-uy*dot,pz=v.z/vl-uz*dot;
   let plen=Math.hypot(px,py,pz);
   if(plen<1e-6){px=-uy;py=ux;pz=0;plen=Math.hypot(px,py,pz)}
   px/=plen;py/=plen;pz/=plen;
   const c=Math.cos(target),sn=Math.sin(target),length=vl;
   next.x=joint.x+(ux*c+px*sn)*length;
   next.y=joint.y+(uy*c+py*sn)*length;
   next.z=joint.z+(uz*c+pz*sn)*length;
  }
  return out;
 }
 function update(measurements,confidence=1,timestamp=performance.now()){
  const dt=lastTime?clamp((timestamp-lastTime)/1000,.001,.08):1/30;
  const quality=clamp(confidence,0,1);
  if(quality<OCCLUSION_CONFIDENCE_THRESHOLD)return miss(timestamp);
  const valid=measurements?.length===21&&measurements.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z));
  if(!valid)return miss(timestamp);
  if(!points){points=clonePoints(measurements);previousRaw=clonePoints(measurements);derivatives=measurements.map(()=>({x:0,y:0,z:0}));restLengths=null;lostFrames=0;lastTime=timestamp;return constrainBones(points)}
  const predictionDt=clamp(dt+predictionMs/1000,.001,.12);
  const filtered=measurements.map((m,i)=>{
   const old=points[i],raw=previousRaw[i],velocity={x:(m.x-raw.x)/dt,y:(m.y-raw.y)/dt,z:(m.z-raw.z)/dt};
   const speed=Math.hypot(velocity.x,velocity.y,velocity.z),localQuality=quality*(speed>8?.22:speed>4?.48:1);
   const d=derivatives[i],da=alpha(1.6,dt);
   d.x+=(velocity.x-d.x)*da;d.y+=(velocity.y-d.y)*da;d.z+=(velocity.z-d.z)*da;
   const cutoff=1.15+.045*Math.hypot(d.x,d.y,d.z),measurementAlpha=alpha(cutoff,dt)*localQuality;
   const predicted={x:old.x+d.x*predictionDt,y:old.y+d.y*predictionDt,z:old.z+d.z*predictionDt};
   previousRaw[i]={x:m.x,y:m.y,z:m.z};
   return{x:predicted.x+(m.x-predicted.x)*measurementAlpha,y:predicted.y+(m.y-predicted.y)*measurementAlpha,z:predicted.z+(m.z-predicted.z)*measurementAlpha};
  });
  points=constrainBones(filtered);lastTime=timestamp;lostFrames=0;return points;
 }
 function miss(timestamp=performance.now()){
  if(!points||lostFrames>=maxLostFrames){reset();return null}
  const dt=lastTime?clamp((timestamp-lastTime)/1000,.001,.08):1/30;
  lostFrames++;const decay=Math.pow(PREDICTION_SMOOTHING,lostFrames);
  points=points.map((p,i)=>({x:p.x+derivatives[i].x*dt*decay,y:p.y+derivatives[i].y*dt*decay,z:p.z+derivatives[i].z*dt*decay}));
  derivatives=derivatives.map(d=>({x:d.x*PREDICTION_SMOOTHING,y:d.y*PREDICTION_SMOOTHING,z:d.z*PREDICTION_SMOOTHING}));lastTime=timestamp;return constrainBones(points);
 }
 function reset(){points=null;derivatives=null;previousRaw=null;lastTime=0;lostFrames=0;restLengths=null;restPalmWidth=null}
 return{update,miss,reset,get lostFrames(){return lostFrames}};
}