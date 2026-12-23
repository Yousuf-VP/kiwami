import type { Mesh, Object3D, Vector3 } from "three";
export interface InjuryTuning {
  bruiseRadius: number;
  bruiseOpacity: number;
  cutChance: number;
  merge: number;
  delayMin: number;
  delayMax: number;
  freshTime: number;
  dryTime: number;
  trailWidth: number;
  speed: number;
  length: number;
  contact: number;
  fabricStart: number;
  fabricRadius: number;
  fabricSpread: number;
  maxBruises: number;
  maxCuts: number;
  maxStains: number;
  step: number;
}
export const tuning: Readonly<InjuryTuning>;
export interface InjuryOptions {
  garments?: Mesh[];
  floor?: { scene: Object3D; y: number; halfSize: number };
  random?: () => number;
  config?: Partial<InjuryTuning>;
  enabled?: boolean;
  reducedMotion?: boolean;
}
export interface SkinHit {
  object: Mesh;
  faceIndex?: number | null;
  point: Vector3;
  power?: number;
}
export interface CutState {
  readonly phase: "fresh" | "pooling" | "trickle" | "drying" | "dry";
  readonly age: number;
  readonly delay: number;
  readonly distance: number;
}
export class SurfaceInjurySystem {
  constructor(options?: InjuryOptions);
  readonly cuts: readonly CutState[];
  readonly bruises: readonly { readonly hits: number }[];
  readonly stains: readonly { readonly age: number }[];
  readonly enabled: boolean;
  readonly reducedMotion: boolean;
  setOptions(options: Pick<InjuryOptions, "enabled" | "reducedMotion">): void;
  hit(intersection: SkinHit): void;
  update(simulationDeltaSeconds: number): void;
  setQuality(low: boolean): void;
  reset(): void;
  dispose(): void;
}
