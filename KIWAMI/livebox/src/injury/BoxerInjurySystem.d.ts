import type { Intersection, Mesh, Object3D, Vector2, Vector3 } from 'three';

export interface InjuryZone {
  name: string;
  u: number;
  v: number;
  radius: number;
}

export interface InjuryOptions {
  mesh: Mesh;
  scene: Object3D;
  size?: number;
  skinColor?: string;
  baseImage?: CanvasImageSource;
  floorY?: number;
  wrapU?: boolean;
  flipY?: boolean;
  brushScale?: number;
  bumpScale?: number;
  zones?: InjuryZone[];
  flowAtUV?: (uv: Vector2, mesh: Mesh) => Vector2 | null;
  maxDrops?: number;
  maxDecals?: number;
}

export function gravityInUV(dp1: Vector3, dp2: Vector3, duv1: Vector2, duv2: Vector2): Vector2;

export class BoxerInjurySystem {
  constructor(options: InjuryOptions);
  applyImpact(uv: Vector2, force: number, hitType?: 'blunt' | 'sharp', contact?: {
    point?: Vector3;
    sample?: readonly [number, number, number];
  }): boolean;
  applyRaycastHit(hit: Intersection, force: number, hitType?: 'blunt' | 'sharp'): boolean;
  update(deltaTime: number): void;
  dispose(): void;
}
