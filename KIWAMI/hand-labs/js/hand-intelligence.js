// HAND-LABS 3.0 — temporal hand intelligence.
// A browser-safe 21-landmark processor: adaptive filtering, robust outlier
// rejection, scale-aware anatomy, bounded prediction and hand kinematics.
// MediaPipe visibility is not exposed here; quality is inferred from geometry
// and temporal consistency, never presented as true per-joint visibility.

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const mix=(a,b,t)=>a+(b-a)*t;
const clone=points=>points.map(p=>({x:p.x,y:p.y,z:p.z}));
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const EDGES=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[0,9],[9,10],[10,11],[11,12],[0,13],[13,14],[14,15],[15,16],[0,17],[17,18],[18,19],[19,20]];
const CHAINS=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
const alpha=(cutoff,dt)=>{const tau=1/(2*Math.PI*Math.max(.01,cutoff));return 1/(1+tau/Math.max(.001,dt))};
const median=values=>{const a=[...values].sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:0};

function measure(points,quality,jitter,velocity,acceleration){
 const palmWidth=Math.max(.001,dist(points[5],points[17]));
 const palmLength=Math.max(.001,dist(points[0],points[9]));
 const pinchRatio=dist(points[4],points[8])/palmWidth;
 const fingerExtension=CHAINS.map(chain=>dist(points[chain[0]],points[chain[3]])/Math.max(.001,dist(points[chain[0]],points[chain[1]])));
 const fingerCurl=CHAINS.map(chain=>{
  const a=points[chain[0]],b=points[chain[1]],c=points[chain[2]],d=points[chain[3]];
  const pathLength=dist(a,b)+dist(b,c)+dist(c,d);
  const chordLength=Math.max(.001,dist(a,d));
  return clamp((pathLength/chordLength-1)/.8,0,1);
 });
 const spread=dist(points[8],points[20])/palmWidth;
 const wristSpeed=Math.hypot(velocity.x,velocity.y,velocity.z);
 const flexion=fingerCurl.reduce((a,b)=>a+b,0)/fingerCurl.length;
 return{quality,jitter,palmWidth,palmLength,pinchRatio,fingerExtension,fingerCurl,spread,flexion,wristSpeed,acceleration:Math.hypot(acceleration.x,acceleration.y,acceleration.z)};
}

export function createHandIntelligence({predictionMs=25,maxLostMs=190}={}){
 let points=null,previousRaw=null,derivatives=null,accelerations=null,lastTime=0,lostMs=0;
 let restLengths=null,restPalmWidth=0,metrics=null;
 let rejectedJoints=0,acceptedFrames=0;
 function reset(){points=null;previousRaw=null;derivatives=null;accelerations=null;lastTime=0;lostMs=0;restLengths=null;restPalmWidth=0;metrics=null;rejectedJoints=0;acceptedFrames=0}
 function constrain(input){
  if(!restLengths){restLengths=EDGES.map(([a,b])=>Math.max(.004,dist(input[a],input[b])));restPalmWidth=Math.max(.01,dist(input[5],input[17]))}
  const scale=clamp(dist(input[5],input[17])/restPalmWidth,.55,1.9),out=clone(input);
  // Reject only extreme bone-length explosions. Normal articulation remains free.
  for(let pass=0;pass<2;pass++)for(let i=0;i<EDGES.length;i++){
   const[a,b]=EDGES[i],pa=out[a],pb=out[b],dx=pb.x-pa.x,dy=pb.y-pa.y,dz=pb.z-pa.z;
   const length=Math.max(.00001,Math.hypot(dx,dy,dz)),target=restLengths[i]*scale;
   const low=target*.62,high=target*1.48;
   if(length<low||length>high){
    const corrected=clamp(length,low,high),blend=.42,ratio=mix(1,corrected/length,blend);
    pb.x=pa.x+dx*ratio;pb.y=pa.y+dy*ratio;pb.z=pa.z+dz*ratio;
   }
  }
  // Broad joint-angle guard: suppress impossible one-frame folds without
  // forcing fingers into a rigid preset pose.
  for(const chain of CHAINS)for(let k=1;k<chain.length-1;k++){
   const a=out[chain[k-1]],joint=out[chain[k]],next=out[chain[k+1]];
   const u={x:a.x-joint.x,y:a.y-joint.y,z:a.z-joint.z};
   const v={x:next.x-joint.x,y:next.y-joint.y,z:next.z-joint.z};
   const ul=Math.hypot(u.x,u.y,u.z),vl=Math.hypot(v.x,v.y,v.z);
   if(ul<1e-5||vl<1e-5)continue;
   const dot=clamp((u.x*v.x+u.y*v.y+u.z*v.z)/(ul*vl),-1,1);
   const angle=Math.acos(dot),bounded=clamp(angle,12*Math.PI/180,178*Math.PI/180);
   if(Math.abs(angle-bounded)<1e-4)continue;
   const ux=u.x/ul,uy=u.y/ul,uz=u.z/ul;
   let px=v.x/vl-ux*dot,py=v.y/vl-uy*dot,pz=v.z/vl-uz*dot;
   let plen=Math.hypot(px,py,pz);
   if(plen<1e-5){px=-uy;py=ux;pz=0;plen=Math.hypot(px,py,pz)}
   px/=plen;py/=plen;pz/=plen;
   const c=Math.cos(bounded),sn=Math.sin(bounded);
   next.x=joint.x+(ux*c+px*sn)*vl;
   next.y=joint.y+(uy*c+py*sn)*vl;
   next.z=joint.z+(uz*c+pz*sn)*vl;
  }
  return out;
 }
 function update(measurements,externalConfidence=1,timestamp=performance.now()){
  const valid=Array.isArray(measurements)&&measurements.length===21&&measurements.every(finite);
  if(!valid)return miss(timestamp);
  const dt=lastTime?clamp((timestamp-lastTime)/1000,.004,.1):1/30;
  const quality=clamp(externalConfidence,0,1);
  if(!points){
   points=clone(measurements);previousRaw=clone(measurements);
   derivatives=measurements.map(()=>({x:0,y:0,z:0}));accelerations=measurements.map(()=>({x:0,y:0,z:0}));
   restLengths=null;points=constrain(points);lastTime=timestamp;lostMs=0;acceptedFrames++;
   metrics=measure(points,quality,0,{x:0,y:0,z:0},{x:0,y:0,z:0});return points;
  }
  const palmScale=clamp(dist(measurements[5],measurements[17])/Math.max(.01,restPalmWidth||dist(points[5],points[17])),.55,1.9);
  const filtered=measurements.map((sample,i)=>{
   const old=points[i],raw=previousRaw[i],velocity={x:(sample.x-raw.x)/dt,y:(sample.y-raw.y)/dt,z:(sample.z-raw.z)/dt};
   const speed=Math.hypot(velocity.x,velocity.y,velocity.z);
   const maxSpeed=clamp(5.5*palmScale,3.5,11);
   const jump=dist(sample,old),maxJump=maxSpeed*dt+.035*palmScale;
   let target=sample;
   if(jump>maxJump){target={x:mix(old.x,sample.x,maxJump/jump),y:mix(old.y,sample.y,maxJump/jump),z:mix(old.z,sample.z,maxJump/jump)};rejectedJoints++}
   const d=derivatives[i],a=accelerations[i],newVelocity={x:(target.x-raw.x)/dt,y:(target.y-raw.y)/dt,z:(target.z-raw.z)/dt};
   const speedAlpha=alpha(1.8,dt);
   const nextD={x:mix(d.x,newVelocity.x,speedAlpha),y:mix(d.y,newVelocity.y,speedAlpha),z:mix(d.z,newVelocity.z,speedAlpha)};
   const nextA={x:mix(a.x,(nextD.x-d.x)/dt,speedAlpha),y:mix(a.y,(nextD.y-d.y)/dt,speedAlpha),z:mix(a.z,(nextD.z-d.z)/dt,speedAlpha)};
   d.x=nextD.x;d.y=nextD.y;d.z=nextD.z;a.x=nextA.x;a.y=nextA.y;a.z=nextA.z;
   const adaptiveCutoff=1.25+Math.min(10,Math.hypot(d.x,d.y,d.z))*.34;
   const confidenceFactor=mix(.42,1,quality);
   const measurementAlpha=alpha(adaptiveCutoff,dt)*confidenceFactor;
   const horizon=clamp(predictionMs/1000*(.55+quality*.65),.006,.034);
   const predicted={x:old.x+d.x*horizon,y:old.y+d.y*horizon,z:old.z+d.z*horizon};
   previousRaw[i]={x:target.x,y:target.y,z:target.z};
   return{x:mix(predicted.x,target.x,measurementAlpha),y:mix(predicted.y,target.y,measurementAlpha),z:mix(predicted.z,target.z,measurementAlpha)};
  });
  points=constrain(filtered);lastTime=timestamp;lostMs=0;acceptedFrames++;
  const speeds=derivatives.map(v=>Math.hypot(v.x,v.y,v.z));
  const jitter=clamp(median(speeds.map(s=>Math.abs(s-median(speeds)) ))/8,0,1);
  const velocity=derivatives[0],acceleration=accelerations[0];
  const boneError=EDGES.map(([a,b],i)=>Math.abs(dist(points[a],points[b])-restLengths[i]*palmScale)/Math.max(.01,restLengths[i]*palmScale));
  const anatomyQuality=Math.exp(-2.2*median(boneError));
  const temporalQuality=Math.exp(-.16*median(speeds));
  const combined=clamp(quality*.42+anatomyQuality*.36+temporalQuality*.22,0,1);
  metrics=measure(points,combined,jitter,velocity,acceleration);
  return points;
 }
 function miss(timestamp=performance.now()){
  if(!points)return null;
  const dt=lastTime?clamp((timestamp-lastTime)/1000,.004,.08):1/30;
  lostMs+=dt*1000;
  if(lostMs>maxLostMs){reset();return null}
  const fade=Math.pow(clamp(1-lostMs/maxLostMs,0,1),1.8);
  points=points.map((p,i)=>({x:p.x+derivatives[i].x*dt*fade,y:p.y+derivatives[i].y*dt*fade,z:p.z+derivatives[i].z*dt*fade}));
  derivatives=derivatives.map(d=>({x:d.x*.78,y:d.y*.78,z:d.z*.78}));
  lastTime=timestamp;
  if(metrics)metrics={...metrics,quality:metrics.quality*fade};
  return points;
 }
 function getMetrics(){return metrics?{...metrics,fingerExtension:[...metrics.fingerExtension],fingerCurl:[...metrics.fingerCurl]}:null}
 function getDiagnostics(){return{acceptedFrames,rejectedJoints,lostMs,tracking:!!points,quality:metrics?.quality??0}}
 return{update,miss,reset,getMetrics,getDiagnostics};
}
