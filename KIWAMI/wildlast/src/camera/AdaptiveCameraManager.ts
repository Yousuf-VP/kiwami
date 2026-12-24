import Phaser from "phaser";

export type PlayerPoint = { x: number; y: number };
type Group = number[];
type Rect = { x: number; y: number; width: number; height: number };

const SPLIT_DISTANCE = 900;
const MERGE_DISTANCE = 650;
const SPLIT_DELAY = 1000;
const MERGE_DELAY = 1250;

export class AdaptiveCameraManager {
  private readonly cameras: Phaser.Cameras.Scene2D.Camera[];
  private groups: Group[] = [[0, 1, 2, 3]];
  private readonly splitTimers = new Map<string, number>();
  private readonly mergeTimers = new Map<string, number>();
  private readonly rects: Rect[] = Array.from({ length: 4 }, () => ({ x: 0, y: 0, width: 1, height: 1 }));
  private evaluationElapsed = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly worldWidth: number,
    private readonly worldHeight: number
  ) {
    this.cameras = [scene.cameras.main];
    for (let i = 1; i < 4; i++) this.cameras.push(scene.cameras.add(0, 0, 1, 1));
    this.cameras.forEach((camera) => {
      camera.setBounds(0, 0, worldWidth, worldHeight);
      camera.setBackgroundColor("#526d43");
      camera.setZoom(1);
    });
  }

  update(points: PlayerPoint[], delta: number): void {
    if (points.length !== 4) return;
    this.evaluationElapsed += delta;
    if (this.evaluationElapsed >= 150) {
      this.evaluationElapsed = 0;
      this.updateGroups(points, delta);
    }
    this.updateCameras(points, delta);
  }

  private updateGroups(points: PlayerPoint[], delta: number): void {
    // Split groups only after sustained separation.
    const next: Group[] = [];
    for (const group of this.groups) {
      const key = this.key(group);
      if (this.diameter(group, points) > SPLIT_DISTANCE) {
        const elapsed = (this.splitTimers.get(key) ?? 0) + 150;
        this.splitTimers.set(key, elapsed);
        if (elapsed >= SPLIT_DELAY && group.length > 1) {
          next.push(...this.partition(group, points, MERGE_DISTANCE));
          this.splitTimers.delete(key);
        } else {
          next.push(group);
        }
      } else {
        this.splitTimers.delete(key);
        next.push(group);
      }
    }
    this.groups = next.sort((a, b) => Math.min(...a) - Math.min(...b));

    // Merge groups only after they remain close for the full delay.
    let merged = true;
    while (merged) {
      merged = false;
      outer: for (let i = 0; i < this.groups.length; i++) {
        for (let j = i + 1; j < this.groups.length; j++) {
          const combined = [...this.groups[i], ...this.groups[j]].sort((a, b) => a - b);
          const key = this.key(combined);
          if (this.diameter(combined, points) <= MERGE_DISTANCE) {
            const elapsed = (this.mergeTimers.get(key) ?? 0) + 150;
            this.mergeTimers.set(key, elapsed);
            if (elapsed >= MERGE_DELAY) {
              this.groups[i] = combined;
              this.groups.splice(j, 1);
              this.mergeTimers.delete(key);
              merged = true;
              break outer;
            }
          } else {
            this.mergeTimers.delete(key);
          }
        }
      }
    }
  }

  private partition(group: Group, points: PlayerPoint[], maxDiameter: number): Group[] {
    const result: Group[] = [];
    const ordered = [...group].sort((a, b) => a - b);
    for (const player of ordered) {
      let best: Group | undefined;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const candidate of result) {
        const combined = [...candidate, player];
        if (this.diameter(combined, points) > maxDiameter) continue;
        const center = this.center(candidate, points);
        const distance = Phaser.Math.Distance.Between(center.x, center.y, points[player].x, points[player].y);
        if (distance < bestDistance) {
          best = candidate;
          bestDistance = distance;
        }
      }
      if (best) best.push(player);
      else result.push([player]);
    }
    return result;
  }

  private diameter(group: Group, points: PlayerPoint[]): number {
    let maximum = 0;
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        maximum = Math.max(maximum, Phaser.Math.Distance.Between(
          points[group[i]].x, points[group[i]].y,
          points[group[j]].x, points[group[j]].y
        ));
      }
    }
    return maximum;
  }

  private center(group: Group, points: PlayerPoint[]): PlayerPoint {
    const total = group.reduce((sum, id) => ({ x: sum.x + points[id].x, y: sum.y + points[id].y }), { x: 0, y: 0 });
    return { x: total.x / group.length, y: total.y / group.length };
  }

  private key(group: Group): string {
    return [...group].sort((a, b) => a - b).join("-");
  }

  private layout(count: number, width: number, height: number): Rect[] {
    const landscape = width >= height;
    if (count === 1) return [{ x: 0, y: 0, width, height }];
    if (count === 2) {
      return landscape
        ? [{ x: 0, y: 0, width: width / 2, height }, { x: width / 2, y: 0, width: width / 2, height }]
        : [{ x: 0, y: 0, width, height: height / 2 }, { x: 0, y: height / 2, width, height: height / 2 }];
    }
    if (count === 3) {
      return landscape
        ? [
            { x: 0, y: 0, width: width / 2, height },
            { x: width / 2, y: 0, width: width / 2, height: height / 2 },
            { x: width / 2, y: height / 2, width: width / 2, height: height / 2 }
          ]
        : [
            { x: 0, y: 0, width, height: height / 3 },
            { x: 0, y: height / 3, width, height: height / 3 },
            { x: 0, y: (height * 2) / 3, width, height: height / 3 }
          ];
    }
    return [
      { x: 0, y: 0, width: width / 2, height: height / 2 },
      { x: width / 2, y: 0, width: width / 2, height: height / 2 },
      { x: 0, y: height / 2, width: width / 2, height: height / 2 },
      { x: width / 2, y: height / 2, width: width / 2, height: height / 2 }
    ];
  }

  private updateCameras(points: PlayerPoint[], delta: number): void {
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    const targets = this.layout(this.groups.length, width, height);
    const blend = 1 - Math.exp(-delta / 115);

    this.cameras.forEach((camera, index) => {
      const group = this.groups[index];
      if (!group) {
        camera.setViewport(0, 0, 1, 1);
        return;
      }
      const target = targets[index];
      const current = this.rects[index];
      current.x = Phaser.Math.Linear(current.x, target.x, blend);
      current.y = Phaser.Math.Linear(current.y, target.y, blend);
      current.width = Phaser.Math.Linear(current.width, target.width, blend);
      current.height = Phaser.Math.Linear(current.height, target.height, blend);
      camera.setViewport(
        Math.round(current.x), Math.round(current.y),
        Math.max(1, Math.round(current.width)), Math.max(1, Math.round(current.height))
      );

      const center = this.center(group, points);
      const radius = Math.max(...group.map((id) => Phaser.Math.Distance.Between(center.x, center.y, points[id].x, points[id].y)));
      const safeWidth = Math.max(1, current.width - 90);
      const safeHeight = Math.max(1, current.height - 100);
      const required = Math.max((radius + 38) * 2 / safeWidth, (radius + 38) * 2 / safeHeight);
      const zoomTarget = Phaser.Math.Clamp(1 / required, 0.48, 1.12);
      const zoom = Phaser.Math.Linear(camera.zoom, zoomTarget, blend);
      camera.setZoom(zoom);
      const scrollX = center.x - current.width / (2 * zoom);
      const scrollY = center.y - current.height / (2 * zoom);
      camera.scrollX = Phaser.Math.Linear(camera.scrollX, scrollX, blend);
      camera.scrollY = Phaser.Math.Linear(camera.scrollY, scrollY, blend);
    });
  }

  getGroupCount(): number {
    return this.groups.length;
  }

  getGroupLabel(playerIndex: number): string {
    const group = this.groups.find((members) => members.includes(playerIndex)) ?? [playerIndex];
    return group.map((id) => id + 1).join(" + ");
  }
}
