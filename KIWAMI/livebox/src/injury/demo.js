import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BoxerInjurySystem, gravityInUV } from './BoxerInjurySystem.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color('#151923');
scene.fog = new THREE.Fog('#151923', 8, 23);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
camera.position.set(0.35, 2.5, 5.8);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.domElement.setAttribute('aria-label', 'Interactive boxer injury preview');
document.body.prepend(renderer.domElement);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 1.45, 0);
orbit.enableDamping = true;
orbit.minDistance = 2.2;
orbit.maxDistance = 10;
orbit.maxPolarAngle = Math.PI * 0.49;
scene.add(new THREE.HemisphereLight('#eef3ff', '#676077', 1.45));
for (const [color, intensity, x, y, z] of [['#ffe3cf', 3, -3, 5, 4], ['#9ebaff', 2.7, 3, 3, -3]]) {
  const light = new THREE.DirectionalLight(color, intensity);
  light.position.set(x, y, z);
  scene.add(light);
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: '#454c60', roughness: 0.94 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const grid = new THREE.GridHelper(20, 40, '#657083', '#4c566b');
grid.position.y = 0.0005;
scene.add(grid);

const zones = [
  { name: 'swollenLeftEye', u: 0.31, v: 0.58, radius: 0.085 },
  { name: 'swollenCheek', u: 0.18, v: 0.47, radius: 0.10 },
  { name: 'bustedLip', u: 0.25, v: 0.40, radius: 0.075 },
];
const geometry = new THREE.SphereGeometry(1, 80, 56);
geometry.scale(0.74, 0.97, 0.69);
const positions = geometry.attributes.position;
const uvs = geometry.attributes.uv;
geometry.morphTargetsRelative = true;
geometry.morphAttributes.position = zones.map(zone => {
  const delta = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const d = Math.hypot((uvs.getX(i) - zone.u) / zone.radius, (uvs.getY(i) - zone.v) / zone.radius);
    const amount = 0.16 * Math.pow(Math.max(0, 1 - d * d), 2);
    const normal = geometry.attributes.normal;
    delta.set([normal.getX(i) * amount, normal.getY(i) * amount, normal.getZ(i) * amount], i * 3);
  }
  const attribute = new THREE.BufferAttribute(delta, 3);
  attribute.name = zone.name;
  return attribute;
});
const head = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
head.position.y = 1.55;
scene.add(head);

// Match SphereGeometry's parameterization. Recompute the gravity projection as
// the drip travels rather than assuming that decreasing V is always downhill.
function surfacePoint(u, v) {
  const theta = Math.PI * 2 * u, phi = Math.PI * (1 - v);
  return head.localToWorld(new THREE.Vector3(-0.74 * Math.cos(theta) * Math.sin(phi),
    0.97 * Math.cos(phi), 0.69 * Math.sin(theta) * Math.sin(phi)));
}
function flowAtUV({ x, y }) {
  const h = 0.0005;
  const du = surfacePoint(x + h, y).sub(surfacePoint(x - h, y));
  const dv = surfacePoint(x, y + h).sub(surfacePoint(x, y - h));
  return gravityInUV(du, dv, new THREE.Vector2(2 * h, 0), new THREE.Vector2(0, 2 * h));
}

// Paint simple anatomical landmarks into the base image so they share the UVs
// and follow the same skin morphs instead of floating above the mesh.
const skin = document.createElement('canvas');
skin.width = skin.height = 1024;
const ctx = skin.getContext('2d');
ctx.fillStyle = '#be896f';
ctx.fillRect(0, 0, 1024, 1024);
function oval(u, v, w, h, color, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(u * 1024, (1 - v) * 1024, w * 1024, h * 1024, angle, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
for (const u of [0.19, 0.31]) {
  oval(u, 0.592, 0.033, 0.009, '#56362f', u < 0.25 ? -0.15 : 0.15);
  oval(u, 0.558, 0.026, 0.013, '#7a5147');
  oval(u, 0.558, 0.022, 0.010, '#dbc6b6');
  oval(u, 0.558, 0.009, 0.011, '#333237');
}
oval(0.25, 0.407, 0.035, 0.012, '#a9605d');
oval(0.25, 0.407, 0.032, 0.002, '#694044');
const makeSystem = () => new BoxerInjurySystem({ mesh: head, scene, wrapU: true, zones, flowAtUV, baseImage: skin });
let injuries = makeSystem();
const force = document.querySelector('#force');
force.oninput = () => { document.querySelector('#power').value = `${force.value}%`; };
document.querySelector('#reset').onclick = () => {
  injuries.dispose();
  head.morphTargetInfluences.fill(0);
  injuries = makeSystem();
};
const ray = new THREE.Raycaster();
const canvas = renderer.domElement;
let down;
canvas.addEventListener('pointerdown', event => {
  down = event.isPrimary && event.button === 0 ? [event.clientX, event.clientY] : null;
});
canvas.addEventListener('pointercancel', () => { down = null; });
canvas.addEventListener('pointerup', event => {
  if (!event.isPrimary || !down) return;
  const moved = Math.hypot(event.clientX - down[0], event.clientY - down[1]);
  down = null;
  if (moved > 5) return;
  const rect = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
    1 - (event.clientY - rect.top) / rect.height * 2), camera);
  const hit = ray.intersectObject(head, false)[0];
  if (hit) injuries.applyRaycastHit(hit, Number(force.value) / 100, document.querySelector('#kind').value);
});
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();
let previous;
renderer.setAnimationLoop(time => {
  injuries.update(previous === undefined ? 0 : (time - previous) / 1000);
  previous = time;
  orbit.update();
  renderer.render(scene, camera);
});
