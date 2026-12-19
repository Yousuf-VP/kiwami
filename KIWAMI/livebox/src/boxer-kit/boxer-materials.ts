import { Mesh, MeshStandardMaterial, Object3D } from "three";
export type Corner = "red" | "blue";
export function setCorner(root: Object3D, corner: Corner) {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of [o.material].flat())
      if (m instanceof MeshStandardMaterial) {
        if (m.name === "Leather")
          m.color.set(corner === "red" ? 0xcb0a1c : 0x144be2);
        if (m.name === "Palm")
          m.color.set(corner === "red" ? 0x730717 : 0x102874);
      }
  });
}
