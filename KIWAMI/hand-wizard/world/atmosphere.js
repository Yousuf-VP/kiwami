import * as THREE from 'three';

/**
 * Oakhaven outdoor atmosphere.
 * Procedural sky + volumetric-looking cloud field + restrained screen-space sun shafts.
 * No external assets, post-processing dependency, or per-frame allocations.
 */
export function createAtmosphere(scene, camera, sun) {
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x654b78) },
    horizonColor: { value: new THREE.Color(0xf2b58a) },
    groundColor: { value: new THREE.Color(0x78614a) },
    sunDirection: { value: sun.position.clone().normalize() },
    time: { value: 0 },
    cloudCoverage: { value: 0.54 },
    cloudOpacity: { value: 0.76 },
    nightFactor: { value: 0 }
  };

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(170, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDirection;
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunDirection;
        uniform float time;
        uniform float cloudCoverage;
        uniform float cloudOpacity;
        uniform float nightFactor;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise2(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f*f*(3.0-2.0*f);
          return mix(mix(hash21(i), hash21(i+vec2(1.0,0.0)), f.x),
                     mix(hash21(i+vec2(0.0,1.0)), hash21(i+vec2(1.0,1.0)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          mat2 m = mat2(1.6,1.2,-1.2,1.6);
          for(int i=0;i<4;i++){ v += noise2(p)*a; p=m*p; a*=0.5; }
          return v;
        }
        void main() {
          vec3 d = normalize(vDirection);
          float h = smoothstep(-0.12, 0.72, d.y);
          vec3 skyColor = mix(horizonColor, topColor, pow(h, 0.82));
          float haze = exp(-max(d.y,0.0)*5.0);
          skyColor = mix(skyColor, horizonColor, haze*0.22);

          float sunDot = max(dot(d, normalize(sunDirection)), 0.0);
          float disk = smoothstep(0.99955, 0.99988, sunDot);
          float halo = pow(sunDot, 10.0)*0.12 + pow(sunDot, 34.0)*0.22 + pow(sunDot, 110.0)*0.32;
          skyColor += vec3(1.0,0.73,0.48)*(disk*3.8 + halo);

          // Direction-projected cloud field avoids a visible dome seam at the horizon.
          vec2 cloudUV = d.xz / max(0.24, d.y + 0.38);
          cloudUV *= 2.1;
          cloudUV += vec2(time*0.006, time*0.002);
          float broad = fbm(cloudUV*1.15);
          float detail = fbm(cloudUV*3.4 + vec2(8.7,2.3));
          float cloudField = broad*0.76 + detail*0.24;
          float cloudBand = smoothstep(cloudCoverage-0.12, cloudCoverage+0.13, cloudField);
          float horizonFade = smoothstep(-0.08, 0.2, d.y);
          float clouds = cloudBand * horizonFade * cloudOpacity;
          float silver = pow(sunDot, 7.0)*0.24;
          vec3 dayCloudColor = mix(vec3(0.58,0.39,0.43), vec3(1.0,0.77,0.58), 0.48 + silver);
          vec3 nightCloudColor = mix(vec3(0.035,0.065,0.12), vec3(0.16,0.22,0.32), detail);
          vec3 cloudColor = mix(dayCloudColor,nightCloudColor,nightFactor);
          cloudColor *= 0.82 + detail*0.28;
          skyColor = mix(skyColor, cloudColor, clouds);
          gl_FragColor = vec4(skyColor, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);

  // Subtle camera-space shaft overlay. This is an inexpensive approximation,
  // deliberately restrained; it is not a depth-aware volumetric post-process.
  const raysUniforms = {
    sunScreen: { value: new THREE.Vector2(0.78, 0.78) },
    intensity: { value: 0.0 },
    time: { value: 0 }
  };
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: raysUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        varying vec2 vUv;
        void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec2 sunScreen;
        uniform float intensity;
        uniform float time;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        void main(){
          vec2 delta=(vUv-sunScreen);
          float dist=length(delta);
          vec2 stepUV=delta/20.0;
          vec2 p=vUv;
          float shafts=0.0;
          float illumination=1.0;
          for(int i=0;i<20;i++){
            p-=stepUV;
            float n=hash(floor(p*vec2(95.0,65.0)+time*0.12));
            float streak=smoothstep(0.34,0.96,n);
            shafts += streak*illumination;
            illumination*=0.972;
          }
          float centerFade=1.0-smoothstep(0.02,0.72,dist);
          float edgeFade=smoothstep(0.0,0.18,dist);
          float alpha=shafts/20.0*centerFade*edgeFade*intensity*0.34;
          gl_FragColor=vec4(1.0,0.64,0.36,alpha);
        }
      `
    })
  );
  rays.frustumCulled = false;
  rays.renderOrder = 10000;
  camera.add(rays);
  rays.position.set(0, 0, -0.22);

  const projectedSun = new THREE.Vector3();
  const sunToCamera = new THREE.Vector3();
  const cameraDirection = new THREE.Vector3();
  const dayTop=new THREE.Color(0x654b78),nightTop=new THREE.Color(0x071426);
  const dayHorizon=new THREE.Color(0xf2b58a),nightHorizon=new THREE.Color(0x263b58);
  const dayGround=new THREE.Color(0x78614a),nightGround=new THREE.Color(0x101b2a);
  let daylightFactor=1;
  const setTimeOfDay=(daylight,sunDirection)=>{
    daylightFactor=THREE.MathUtils.clamp(daylight,0,1);
    skyUniforms.topColor.value.lerpColors(nightTop,dayTop,daylightFactor);
    skyUniforms.horizonColor.value.lerpColors(nightHorizon,dayHorizon,daylightFactor);
    skyUniforms.groundColor.value.lerpColors(nightGround,dayGround,daylightFactor);
    skyUniforms.cloudOpacity.value=.48+daylightFactor*.28;
    skyUniforms.cloudCoverage.value=.5+daylightFactor*.04;
    skyUniforms.nightFactor.value=1-daylightFactor;
    if(sunDirection)skyUniforms.sunDirection.value.copy(sunDirection).normalize();
  };
  const update = (elapsedSeconds = 0) => {
    camera.getWorldPosition(sky.position);
    skyUniforms.time.value = elapsedSeconds;
    skyUniforms.sunDirection.value.copy(sun.position).normalize();

    sun.getWorldPosition(projectedSun);
    projectedSun.project(camera);
    camera.getWorldDirection(cameraDirection);
    sunToCamera.copy(sun.position).sub(camera.position);
    const sunInFront = cameraDirection.dot(sunToCamera) > 0;
    const onscreen = sunInFront && projectedSun.z < 1 &&
      Math.abs(projectedSun.x) < 1.15 && Math.abs(projectedSun.y) < 1.15;
    raysUniforms.sunScreen.value.set(projectedSun.x*0.5+0.5, projectedSun.y*0.5+0.5);
    raysUniforms.intensity.value = onscreen ? 0.86*daylightFactor : 0.0;
    raysUniforms.time.value = elapsedSeconds;

    const distance = 0.22;
    const halfH = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov*0.5));
    rays.scale.set(halfH*camera.aspect, halfH, 1);
  };

  update(0);
  return { update, setTimeOfDay, sky, rays };
}
