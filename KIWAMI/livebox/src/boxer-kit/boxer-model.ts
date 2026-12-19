import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Mesh, Texture } from "three";
import { BoxerRig } from "./boxer-rig";
import { BoxerAnimationController } from "./boxer-animation-controller";
export async function loadBoxer(url: string, loader = new GLTFLoader()) {
  const { scene, animations } = await loader.loadAsync(url);
  const rig = new BoxerRig(scene),
    animation = new BoxerAnimationController(scene, animations);
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  return {
    scene,
    rig,
    animation,
    dispose() {
      animation.dispose();
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          if ("skeleton" in o)
            (o as import("three").SkinnedMesh).skeleton.dispose();
          for (const m of [o.material].flat()) {
            for (const t of Object.values(m))
              if (t instanceof Texture) t.dispose();
            m.dispose();
          }
        }
      });
    },
  };
}
