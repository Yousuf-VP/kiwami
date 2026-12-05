import * as THREE from "three";

/**
 * Procedural first-person arm pair.
 * Local convention: palm faces camera forward (-Z), fingers point -Y in hand-local space.
 * Each arm is a SkinnedMesh with a hierarchical skeleton. No imported hand assets.
 */
const FINGERS = ["Thumb","Index","Middle","Ring","Pinky"];
const clamp01 = v => Math.max(0, Math.min(1, v));

function loftGeometry(rings, radialSegments=12, boneCount=1) {
  const positions=[], indices=[], skinIndices=[], skinWeights=[];
  for (let r=0; r<rings.length; r++) {
    const ring=rings[r];
    for (let j=0; j<radialSegments; j++) {
      const a=j/radialSegments*Math.PI*2;
      positions.push(
        ring.center[0]+Math.cos(a)*ring.rx,
        ring.center[1],
        ring.center[2]+Math.sin(a)*ring.rz
      );
      const t=ring.t;
      const maxBone=Math.max(0,boneCount-1);
      const raw0=Number.isInteger(ring.bones[0])?ring.bones[0]:0;
      const raw1=Number.isInteger(ring.bones[1])?ring.bones[1]:raw0;
      const b0=THREE.MathUtils.clamp(raw0,0,maxBone);
      const b1=THREE.MathUtils.clamp(raw1,0,maxBone);
      const w=THREE.MathUtils.clamp(ring.blend ?? 0,0,1);
      skinIndices.push(b0,b1,0,0);
      skinWeights.push(1-w,w,0,0);
    }
  }
  for(let r=0;r<rings.length-1;r++){
    for(let j=0;j<radialSegments;j++){
      const a=r*radialSegments+j;
      const b=r*radialSegments+(j+1)%radialSegments;
      const c=(r+1)*radialSegments+(j+1)%radialSegments;
      const d=(r+1)*radialSegments+j;
      indices.push(a,b,d,b,c,d);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
  g.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function makeArmLoft(side, materials) {
  const sign=side==="Left"?-1:1;
  const shoulder=new THREE.Bone(); shoulder.name=side+"_Shoulder";
  const upper=new THREE.Bone(); upper.name=side+"_UpperArm";
  const forearm=new THREE.Bone(); forearm.name=side+"_Forearm";
  const twist=new THREE.Bone(); twist.name=side+"_ForearmTwist";
  const wrist=new THREE.Bone(); wrist.name=side+"_Wrist";
  shoulder.position.set(sign*0.02,0,0);
  upper.position.set(0,-0.34,0);
  forearm.position.set(0,-0.39,0);
  twist.position.set(0,-0.18,0);
  wrist.position.set(0,-0.19,0);
  shoulder.add(upper); upper.add(forearm); forearm.add(twist); twist.add(wrist);
  const bones=[shoulder,upper,forearm,twist,wrist];
  const fingerRoots={};

  const fingerOffsets=[
    [-0.16,-0.06,0.035],[-0.105,-0.01,0.0],[-0.035,0,0.0],[0.04,-0.015,0.0],[0.105,-0.045,0.0]
  ];
  FINGERS.forEach((name,i)=>{
    let parent=wrist;
    const root=new THREE.Bone(); root.name=side+"_"+name+"1";
    root.position.set(...fingerOffsets[i]); parent.add(root); bones.push(root);
    fingerRoots[name]=root;
    const count=name==="Thumb"?2:3;
    for(let s=1;s<count;s++){
      const b=new THREE.Bone(); b.name=side+"_"+name+(s+1);
      b.position.set(0,-(name==="Thumb"?0.075:0.085),0);
      parent.add(b); bones.push(b); parent=b;
    }
  });

  // Arm cross-section rings. Vertex weights blend across the elbow and wrist loops.
  const armRings=[
    {center:[0,0.02,0],rx:.145,rz:.105,bones:[0,1],blend:.15},
    {center:[0,-.08,0],rx:.17,rz:.115,bones:[1,2],blend:.03},
    {center:[0,-.19,0],rx:.16,rz:.105,bones:[1,2],blend:.12},
    {center:[0,-.30,0],rx:.135,rz:.092,bones:[1,2],blend:.34},
    {center:[0,-.39,0],rx:.115,rz:.082,bones:[1,2],blend:.5},
    {center:[0,-.47,0],rx:.12,rz:.085,bones:[1,2],blend:.68},
    {center:[0,-.56,0],rx:.13,rz:.09,bones:[2,3],blend:.16},
    {center:[0,-.66,0],rx:.115,rz:.078,bones:[2,3],blend:.35},
    {center:[0,-.76,0],rx:.09,rz:.065,bones:[3,4],blend:.35},
    {center:[0,-.84,0],rx:.082,rz:.06,bones:[3,4],blend:.5},
    {center:[0,-.89,0],rx:.085,rz:.058,bones:[4,4],blend:0}
  ];
  const geo=loftGeometry(armRings,16,bones.length);
  const mesh=new THREE.SkinnedMesh(geo,materials.sleeve);
  mesh.name=side+"_ProceduralArm";
  mesh.frustumCulled=false;
  const skeleton=new THREE.Skeleton(bones);
  mesh.add(shoulder); mesh.bind(skeleton);
  const root=new THREE.Group();
  root.name=side+"_ArmRoot";
  root.position.set(sign*.49,.18,-.82);
  root.scale.setScalar(.42);
  root.rotation.y=sign*.16;
  root.rotation.z=-sign*.32;
  root.add(mesh);

  // Palm: a shallow, tapered, cupped loft rather than a primitive box.
  const palmRings=[
    {center:[0,-.91,0],rx:.082,rz:.045,bones:[4,4],blend:0},
    {center:[0,-1.00,-.005],rx:.118,rz:.035,bones:[4,4],blend:0},
    {center:[0,-1.10,-.008],rx:.126,rz:.032,bones:[4,4],blend:0},
    {center:[0,-1.18,0],rx:.105,rz:.03,bones:[4,4],blend:0}
  ];
  const palm=new THREE.SkinnedMesh(loftGeometry(palmRings,16,bones.length),materials.glove);
  palm.name=side+"_Palm";
  mesh.add(palm); palm.bind(skeleton);

  // Each digit is a tapered multi-ring loft with extra rings at flexion joints.
  const digitMeshes=[];
  FINGERS.forEach((name,i)=>{
    const count=name==="Thumb"?2:3;
    const rootBone=fingerRoots[name];
    const rings=[];
    for(let seg=0;seg<count;seg++){
      const y=-1.16-seg*.085;
      const boneIndex=bones.indexOf(rootBone)+seg;
      const radius=(name==="Thumb"?.034:.026)*(1-seg*.19);
      for(let k=0;k<3;k++){
        const t=k/3;
        rings.push({
          center:[fingerOffsets[i][0]*(1-t*.12),y-t*.085, fingerOffsets[i][2]],
          rx:radius*(1-t*.12),rz:radius*.72*(1-t*.12),
          bones:[Math.max(0,boneIndex),Math.max(0,boneIndex+1)],
          blend:k===1?.5:0
        });
      }
    }
    rings.push({center:[fingerOffsets[i][0],-1.16-count*.085, fingerOffsets[i][2]],rx:.012,rz:.01,bones:[bones.indexOf(rootBone)+count-1,bones.indexOf(rootBone)+count-1],blend:0});
    const digit=new THREE.SkinnedMesh(loftGeometry(rings,10,bones.length),materials.glove);
    digit.name=side+"_"+name+"_Mesh";
    mesh.add(digit); digit.bind(skeleton); digitMeshes.push(digit);
  });

  const cap=new THREE.Mesh(new THREE.CircleGeometry(.14,24),materials.sleeve);
  cap.name=side+"_ShoulderInnerCap";
  cap.position.set(0,.02,0); cap.rotation.x=-Math.PI/2;
  mesh.add(cap);
  return {side,root,mesh,skeleton,bones,shoulder,upper,forearm,twist,wrist,fingerRoots,digitMeshes,sign};
}

export function createProceduralArmPair(camera) {
  const materials={
    sleeve:new THREE.MeshStandardMaterial({color:0x302544,roughness:.78}),
    glove:new THREE.MeshStandardMaterial({color:0x262332,roughness:.68,metalness:.08}),
    cap:new THREE.MeshStandardMaterial({color:0x080811,roughness:1,side:THREE.DoubleSide})
  };
  const arms={Left:makeArmLoft("Left",materials),Right:makeArmLoft("Right",materials)};
  Object.values(arms).forEach(a=>camera.add(a.root));

  function updateHandPose(side,gripValue=0,triggerValue=0,thumbRest=0) {
    const arm=arms[side]; if(!arm) return;
    const grip=clamp01(gripValue), trigger=clamp01(triggerValue), thumb=clamp01(thumbRest);
    FINGERS.forEach((name,i)=>{
      const root=arm.fingerRoots[name];
      const curl=name==="Thumb" ? .35+thumb*.42 : .08+grip*(i===1? .8:.95);
      root.rotation.x=THREE.MathUtils.damp(root.rotation.x,curl,12,1/60);
      root.rotation.z=name==="Thumb"?-.5+thumb*.2:((i-2)*-.035);
      let child=root.children.find(o=>o.isBone), depth=1;
      while(child){ child.rotation.x=THREE.MathUtils.damp(child.rotation.x,curl*(depth===1?.82:.68)+(name==="Index"?trigger*.25:0),12,1/60); child=child.children.find(o=>o.isBone); depth++; }
    });
  }

  function solveArmIK(shoulderPos,controllerPos,poleVector,upperLength=.39,foreLength=.39) {
    const a=new THREE.Vector3().copy(shoulderPos), b=new THREE.Vector3().copy(controllerPos);
    const pole=new THREE.Vector3().copy(poleVector);
    const axis=b.clone().sub(a); const distance=Math.max(.001,Math.min(axis.length(),upperLength+foreLength-.001));
    axis.normalize();
    const along=(upperLength*upperLength-foreLength*foreLength+distance*distance)/(2*distance);
    const height=Math.sqrt(Math.max(0,upperLength*upperLength-along*along));
    const side=pole.sub(a).addScaledVector(axis,-pole.clone().sub(a).dot(axis)).normalize();
    return {elbow:a.clone().addScaledVector(axis,along).addScaledVector(side,height),wrist:b};
  }

  return {arms,updateHandPose,solveArmIK};
}
