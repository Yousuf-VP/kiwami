// HAND-LABS fantasy environment — procedural, browser-native geometry.
// The swipe spell only affects environmental props/buildings; it never targets people.
export function createFantasyWorld(THREE, scene, world, RAPIER) {
  const group = new THREE.Group();
  scene.add(group);
  const structures = [];
  const debris = [];
  const effects = [];
  const mats = {
    grass: new THREE.MeshStandardMaterial({ color: 0x4d963f, roughness: 1 }),
    hill: new THREE.MeshStandardMaterial({ color: 0x5b9c48, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x8b9294, roughness: .94 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x59666b, roughness: .9 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x9b5140, roughness: .86 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x79513a, roughness: .9 }),
    plaster: new THREE.MeshStandardMaterial({ color: 0xd5c39b, roughness: .96 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x347d42, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x62432e, roughness: 1 }),
    flowerA: new THREE.MeshStandardMaterial({ color: 0xf3d56b, roughness: .8 }),
    flowerB: new THREE.MeshStandardMaterial({ color: 0xe989b4, roughness: .8 }),
    flowerC: new THREE.MeshStandardMaterial({ color: 0xf4f0df, roughness: .8 })
  };
  const addMesh = (geo, mat, pos, scale, parent=group) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); if(scale)m.scale.set(...scale);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  // A softly undulating meadow, built from a subdivided plane.
  const terrain = new THREE.PlaneGeometry(150, 150, 100, 100);
  const pa = terrain.attributes.position;
  for(let i=0;i<pa.count;i++){
    const x=pa.getX(i), y=pa.getY(i);
    const h=.12*Math.sin(x*.12)*Math.cos(y*.09)+.07*Math.sin((x+y)*.18);
    pa.setZ(i,h);
  }
  terrain.computeVertexNormals();
  const ground = new THREE.Mesh(terrain, mats.grass);
  ground.rotation.x=-Math.PI/2; ground.position.y=-.17; ground.receiveShadow=true; group.add(ground);
  // Distant rolling hills.
  for(const [x,y,z,sx,sy,sz] of [
    [-27,1.1,-30,19,5,13],[0,1.3,-37,24,6,15],[27,1.0,-29,20,5,13],
    [-43,2,-48,24,8,18],[43,2,-47,25,8,18]
  ]) addMesh(new THREE.SphereGeometry(1,32,20),mats.hill,[x,y,z],[sx,sy,sz]);
  // Tree silhouettes and leafy crowns.
  function tree(x,z,s=1){
    addMesh(new THREE.CylinderGeometry(.22*s,.34*s,2.7*s,8),mats.trunk,[x,1.1*s,z]);
    addMesh(new THREE.IcosahedronGeometry(1.5*s,1),mats.leaf,[x,3*s,z],[1.2,1.25,1.15]);
    addMesh(new THREE.IcosahedronGeometry(1.05*s,1),mats.leaf,[x-.7*s,2.65*s,z+.2*s],[1,1,1]);
  }
  [[-18,-13,1.2],[-12,-23,.9],[15,-15,1.1],[22,-25,1.3],[-30,-31,1.4],[33,-34,1.1]].forEach(v=>tree(...v));
  // Dense low-poly flower meadow. Instancing keeps the scene inexpensive.
  const bladeGeo = new THREE.ConeGeometry(.035,.42,3);
  const blades = new THREE.InstancedMesh(bladeGeo,mats.grass,2200);
  const dummy = new THREE.Object3D();
  for(let i=0;i<2200;i++){
    const x=(Math.random()-.5)*52,z=(Math.random()-.5)*34-2;
    dummy.position.set(x,.03,z); dummy.rotation.set(0,Math.random()*Math.PI,0);
    const s=.55+Math.random()*.8; dummy.scale.set(s,s,s); dummy.updateMatrix(); blades.setMatrixAt(i,dummy.matrix);
  }
  group.add(blades);
  const flowerGeos=[new THREE.SphereGeometry(.085,7,5),new THREE.SphereGeometry(.075,7,5),new THREE.SphereGeometry(.08,7,5)];
  const flowerMats=[mats.flowerA,mats.flowerB,mats.flowerC];
  for(let k=0;k<3;k++){
    const flowers=new THREE.InstancedMesh(flowerGeos[k],flowerMats[k],95);
    for(let i=0;i<95;i++){
      const x=(Math.random()-.5)*46,z=(Math.random()-.5)*26+1;
      dummy.position.set(x,.22,z);dummy.scale.setScalar(.7+Math.random()*.8);dummy.updateMatrix();flowers.setMatrixAt(i,dummy.matrix);
    }
    group.add(flowers);
  }
  // Decorative windows and doors are static details; all structural pieces are destructible.
  function registerStructure(name, parts, center, radius){
    structures.push({name,parts,center:new THREE.Vector3(...center),radius,broken:false});
  }
  function addBuildingPart(parts,size,pos,mat){
    const mesh=addMesh(new THREE.BoxGeometry(...size),mat,pos);
    parts.push({mesh,size:new THREE.Vector3(...size),position:new THREE.Vector3(...pos),material:mat});
  }
  // Stone watchtower with a tiled cap.
  {
    const parts=[],x=-4.8,z=-22;
    for(let y=0;y<4;y++)addBuildingPart(parts,[1.65,1.05,1.65],[x,0.55+y*1.02,z],y%2?mats.stone:mats.stoneDark);
    addBuildingPart(parts,[2.05,.35,2.05],[x,4.45,z],mats.stone);
    const roof=addMesh(new THREE.ConeGeometry(1.45,1.6,8),mats.roof,[x,5.4,z]); 
    parts.push({mesh:roof,size:new THREE.Vector3(2.2,1.6,2.2),position:new THREE.Vector3(x,5.4,z),material:mats.roof});
    registerStructure("watchtower",parts,[x,2.8,z],5.2);
  }
  // Cottage / hall: wall blocks, roof halves, and timber details.
  {
    const parts=[],x=4.7,z=-21;
    addBuildingPart(parts,[5.5,2.6,4.2],[x,1.3,z],mats.plaster);
    addBuildingPart(parts,[5.8,.35,4.5],[x,2.75,z],mats.wood);
    const roof1=addMesh(new THREE.BoxGeometry(3.2,.45,4.9),mats.roof,[x-1.25,3.45,z]);roof1.rotation.z=-.48;
    parts.push({mesh:roof1,size:new THREE.Vector3(3.2,.45,4.9),position:roof1.position.clone(),material:mats.roof,rotation:roof1.rotation.clone()});
    const roof2=addMesh(new THREE.BoxGeometry(3.2,.45,4.9),mats.roof,[x+1.25,3.45,z]);roof2.rotation.z=.48;
    parts.push({mesh:roof2,size:new THREE.Vector3(3.2,.45,4.9),position:roof2.position.clone(),material:mats.roof,rotation:roof2.rotation.clone()});
    addBuildingPart(parts,[.85,1.65,.12],[x,.83,z+2.16],mats.wood);
    for(const wx of [x-1.65,x+1.65])addBuildingPart(parts,[.62,.72,.14],[wx,1.65,z+2.16],mats.stoneDark);
    registerStructure("hall",parts,[x,1.9,z],5.8);
  }
  // A few low stone props make the swipe interaction discoverable.
  for(const [x,z] of [[-10,-16],[10,-17],[0,-28]]){
    const parts=[];
    addBuildingPart(parts,[1.3,1.5,1.3],[x,.75,z],mats.stone);
    addBuildingPart(parts,[1.55,.22,1.55],[x,1.6,z],mats.stoneDark);
    registerStructure("stone marker",parts,[x,.9,z],2.1);
  }
  // Decorative sunlit atmosphere.
  const sun = new THREE.DirectionalLight(0xffe2b4,2.35);
  sun.position.set(-18,28,12);sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
  sun.shadow.camera.left=-48;sun.shadow.camera.right=48;sun.shadow.camera.top=42;sun.shadow.camera.bottom=-42;
  sun.shadow.bias=-0.0002;sun.shadow.normalBias=.025;sun.shadow.radius=4;group.add(sun);
  group.add(new THREE.HemisphereLight(0xdcecff,0x61794b,1.2));
  const coolFill=new THREE.DirectionalLight(0xa8d4ff,.48);coolFill.position.set(16,12,-24);group.add(coolFill);
  const sunGlow = new THREE.Mesh(new THREE.SphereGeometry(2.2,16,12),new THREE.MeshBasicMaterial({color:0xfff0c7}));
  sunGlow.position.set(-30,22,-60);group.add(sunGlow);

  function spawnFragment(part, offset, impulse, halfSide){
    const size=part.size.clone(); size.x*=.5;
    const geo=new THREE.BoxGeometry(size.x,Math.max(.12,size.y),Math.max(.12,size.z));
    const mesh=new THREE.Mesh(geo,part.material);mesh.position.copy(part.position).add(offset);
    if(part.rotation)mesh.quaternion.setFromEuler(part.rotation);
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(mesh.position.x,mesh.position.y,mesh.position.z)
      .setLinearDamping(.12).setAngularDamping(.18).setCcdEnabled(true));
    const collider=RAPIER.ColliderDesc.cuboid(size.x*.5,size.y*.5,size.z*.5).setMass(Math.max(.25,size.x*size.y*size.z*1.8)).setRestitution(.12).setFriction(.78);
    world.createCollider(collider,body);
    body.setRotation({x:mesh.quaternion.x,y:mesh.quaternion.y,z:mesh.quaternion.z,w:mesh.quaternion.w},true);
    body.setLinvel({x:impulse.x+(halfSide?-.9:.9),y:impulse.y+1.1,z:impulse.z},true);
    body.setAngvel({x:(Math.random()-.5)*3,y:(Math.random()-.5)*3,z:(Math.random()-.5)*3},true);
    debris.push({mesh,body,created:performance.now()});
  }
  function makeSlashEffect(point, normal){
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2.2,.075,8,48),new THREE.MeshBasicMaterial({color:0xffe6a0,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
    ring.position.copy(point);ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal.clone().normalize());scene.add(ring);
    const slash=new THREE.Mesh(new THREE.PlaneGeometry(9,.13),new THREE.MeshBasicMaterial({color:0xfff2c9,transparent:true,opacity:.98,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    slash.position.copy(point);slash.quaternion.copy(ring.quaternion);scene.add(slash);
    const glow=new THREE.PointLight(0xffc66b,24,13);glow.position.copy(point);scene.add(glow);
    effects.push({ring,slash,glow,start:performance.now(),duration:720});
  }
  function sliceFromRay(origin,direction,swipe){
    const rayDir=direction.clone().normalize();let chosen=null,best=Infinity;
    for(const s of structures){
      if(s.broken)continue;
      const to=s.center.clone().sub(origin),along=to.dot(rayDir);
      if(along<2||along>52)continue;
      const closest=origin.clone().addScaledVector(rayDir,along);
      const miss=closest.distanceTo(s.center);
      if(miss<s.radius&&along<best){best=along;chosen=s}
    }
    if(!chosen)return false;
    chosen.broken=true;
    const hit=chosen.center.clone();
    const normal=new THREE.Vector3(-swipe.y,swipe.x,.25).normalize();
    makeSlashEffect(hit,normal);
    for(const part of chosen.parts){
      scene.remove(part.mesh);
      const directionImpulse=swipe.clone().normalize().multiplyScalar(2.4);
      spawnFragment(part,new THREE.Vector3(-.12,0,0),directionImpulse,true);
      spawnFragment(part,new THREE.Vector3(.12,0,0),directionImpulse,false);
    }
    return true;
  }
  function castFromRay(origin,direction,swipe,spell="slice"){
    if(spell==="slice"||spell==="burst")return sliceFromRay(origin,direction,swipe);
    const rayDir=direction.clone().normalize();let chosen=null,best=Infinity;
    for(const s of structures){
      if(s.broken)continue;
      const along=s.center.clone().sub(origin).dot(rayDir);
      if(along<2||along>52)continue;
      const closest=origin.clone().addScaledVector(rayDir,along);
      const miss=closest.distanceTo(s.center);
      if(miss<s.radius&&along<best){best=along;chosen=s}
    }
    if(!chosen)return false;
    const normal=rayDir.clone().negate();
    makeSlashEffect(chosen.center.clone(),normal);
    if(spell==="gust"||spell==="lift"){
      for(const d of debris){
        const delta=d.mesh.position.clone().sub(chosen.center);
        if(delta.length()<12){
          const force=spell==="lift"?new THREE.Vector3(0,5,0):delta.normalize().multiplyScalar(5);
          d.body.applyImpulse({x:force.x,y:force.y,z:force.z},true);
        }
      }
    }
    if(spell==="spark"||spell==="pulse"){
      const flash=new THREE.PointLight(spell==="spark"?0x9deaff:0xc7a5ff,32,16);
      flash.position.copy(chosen.center);scene.add(flash);
      effects.push({ring:null,glow:flash,start:performance.now(),duration:520});
    }
    return true;
  }
  function update(){
    const now=performance.now();
    for(let i=debris.length-1;i>=0;i--){
      const d=debris[i],p=d.body.translation(),q=d.body.rotation();
      d.mesh.position.set(p.x,p.y,p.z);d.mesh.quaternion.set(q.x,q.y,q.z,q.w);
      if(now-d.created>14000){world.removeRigidBody(d.body);scene.remove(d.mesh);d.mesh.geometry.dispose();debris.splice(i,1)}
    }
    for(let i=effects.length-1;i>=0;i--){
      const e=effects[i],t=(now-e.start)/e.duration;
      if(e.ring){e.ring.scale.setScalar(1+t*2.8);e.ring.material.opacity=1-t;}
      if(e.slash){e.slash.scale.set(1+t*.35,1,1);e.slash.material.opacity=1-t;}
      e.glow.intensity=24*(1-t);
      if(t>=1){scene.remove(e.ring,e.slash,e.glow);if(e.ring){e.ring.geometry.dispose();e.ring.material.dispose()}if(e.slash){e.slash.geometry.dispose();e.slash.material.dispose()}e.glow.dispose?.();effects.splice(i,1)}
    }
  }
  function reset(){
    for(const s of structures){
      s.broken=false;
      for(const part of s.parts){
        part.mesh.position.copy(part.position);
        if(part.rotation)part.mesh.quaternion.setFromEuler(part.rotation);
        else part.mesh.quaternion.identity();
        scene.add(part.mesh);
      }
    }
    for(const d of debris){world.removeRigidBody(d.body);scene.remove(d.mesh);d.mesh.geometry.dispose()}
    debris.length=0;
    for(const e of effects){scene.remove(e.ring,e.slash,e.glow);if(e.ring){e.ring.geometry.dispose();e.ring.material.dispose()}if(e.slash){e.slash.geometry.dispose();e.slash.material.dispose()}}
    effects.length=0;
  }
  return {
    sliceFromRay, castFromRay, update, reset,
    get remainingStructures(){return structures.filter(s=>!s.broken).length},
    dispose(){group.traverse(o=>{if(o.isMesh){o.geometry?.dispose();if(o.material&&!Array.isArray(o.material))o.material.dispose()}})}
  };
}
