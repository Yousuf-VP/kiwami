// HAND-LABS depth perception adapter.
// MediaPipe world landmarks provide hand-relative 3D shape, not absolute camera range.
// This module fuses that local depth with the existing palm-size range estimate.
// It also exposes robust aligned-depth sampling/deprojection helpers for a future
// browser/device adapter that supplies a real metric depth frame.

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
const distance3=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

/**
 * Convert MediaPipe's wrist-relative 3D landmark depth into scene-space offsets.
 * X/Y remain anchored to the stable image landmarks; this avoids changing the
 * existing mirrored interaction mapping while adding per-joint depth curvature.
 */
export function createLandmarkDepthFusion({smoothing=.34,maxOffset=1.1}={}) {
  let offsets=Array.from({length:21},()=>0);
  let initialized=false;
  return {
    update(imageLandmarks,worldLandmarks,rootDepth,camera) {
      const valid=Array.isArray(worldLandmarks)&&worldLandmarks.length===21&&worldLandmarks.every(finitePoint);
      if(!valid) {
        const fallback=(imageLandmarks||[]).map(p=>clamp((p?.z||0)*9.5,-maxOffset,maxOffset));
        offsets=Array.from({length:21},(_,i)=>fallback[i]??0);
        initialized=true;
        return {offsets,source:"MONOCULAR"};
      }
      const worldPalmWidth=Math.max(.012,distance3(worldLandmarks[5],worldLandmarks[17]));
      const imagePalmWidth=Math.max(.015,Math.hypot(
        imageLandmarks[5].x-imageLandmarks[17].x,
        imageLandmarks[5].y-imageLandmarks[17].y
      ));
      const horizontalSpan=2*rootDepth*Math.tan(camera.fov*Math.PI/360)*camera.aspect;
      const scenePalmWidth=imagePalmWidth*horizontalSpan;
      const metresToScene=clamp(scenePalmWidth/worldPalmWidth,2,22);
      const wristZ=worldLandmarks[0].z;
      for(let i=0;i<21;i++) {
        // MediaPipe world Z is wrist-relative; negative values are nearer the camera.
        const target=clamp((worldLandmarks[i].z-wristZ)*metresToScene,-maxOffset,maxOffset);
        offsets[i]=initialized?offsets[i]+(target-offsets[i])*smoothing:target;
      }
      initialized=true;
      return {offsets,source:"MEDIAPIPE 3D"};
    },
    reset(){offsets.fill(0);initialized=false;}
  };
}

/**
 * Median-sample an aligned metric depth image around a landmark pixel.
 * Zero, non-finite, and out-of-range readings are rejected; the median resists
 * edge holes and isolated foreground/background pixels.
 */
export function sampleAlignedDepth(depthData,width,height,u,v,{radius=2,minDepth=.2,maxDepth=1.5}={}) {
  if(!depthData||width<1||height<1)return null;
  const cx=Math.round(u),cy=Math.round(v),values=[];
  for(let y=Math.max(0,cy-radius);y<=Math.min(height-1,cy+radius);y++) {
    for(let x=Math.max(0,cx-radius);x<=Math.min(width-1,cx+radius);x++) {
      const z=Number(depthData[y*width+x]);
      if(Number.isFinite(z)&&z>=minDepth&&z<=maxDepth)values.push(z);
    }
  }
  if(!values.length)return null;
  values.sort((a,b)=>a-b);
  const mid=Math.floor(values.length/2);
  return values.length%2?values[mid]:(values[mid-1]+values[mid])*.5;
}

/** Deproject a pixel + metric depth into camera coordinates (metres). */
export function deprojectPixel(u,v,z,{fx,fy,cx,cy}) {
  if(![u,v,z,fx,fy,cx,cy].every(Number.isFinite)||z<=0||fx<=0||fy<=0)return null;
  return {x:(u-cx)*z/fx,y:(v-cy)*z/fy,z};
}
