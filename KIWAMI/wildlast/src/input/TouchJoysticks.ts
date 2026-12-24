export interface MoveVector {
  x: number;
  y: number;
}

interface ActiveTouch {
  pointerId: number;
  zone: HTMLElement;
  knob: HTMLElement;
  originX: number;
  originY: number;
}

export class TouchJoysticks {
  private readonly vectors: MoveVector[] = Array.from({ length: 4 }, () => ({ x: 0, y: 0 }));
  private readonly active = new Map<number, ActiveTouch>();

  constructor() {
    document.querySelectorAll<HTMLElement>(".touch-zone").forEach((zone) => {
      const player = Number(zone.dataset.player);
      const knob = zone.querySelector<HTMLElement>(".joystick i");
      if (!Number.isInteger(player) || player < 0 || player > 3 || !knob) return;

      zone.addEventListener("pointerdown", (event) => {
        if (this.active.has(player)) return;
        event.preventDefault();
        zone.setPointerCapture(event.pointerId);
        const rect = zone.getBoundingClientRect();
        const touch = {
          pointerId: event.pointerId,
          zone,
          knob,
          originX: rect.left + rect.width / 2,
          originY: rect.top + rect.height / 2
        };
        this.active.set(player, touch);
        this.update(player, event.clientX, event.clientY);
      });

      zone.addEventListener("pointermove", (event) => {
        const touch = this.active.get(player);
        if (!touch || touch.pointerId !== event.pointerId) return;
        event.preventDefault();
        this.update(player, event.clientX, event.clientY);
      });

      const release = (event: PointerEvent) => {
        const touch = this.active.get(player);
        if (!touch || touch.pointerId !== event.pointerId) return;
        this.active.delete(player);
        this.vectors[player] = { x: 0, y: 0 };
        knob.style.transform = "translate(0, 0)";
        zone.classList.remove("is-active");
      };
      zone.addEventListener("pointerup", release);
      zone.addEventListener("pointercancel", release);
      zone.addEventListener("lostpointercapture", release);
    });
  }

  get(player: number): MoveVector {
    return this.vectors[player] ?? { x: 0, y: 0 };
  }

  private update(player: number, clientX: number, clientY: number): void {
    const touch = this.active.get(player);
    if (!touch) return;
    const max = 35;
    const dx = clientX - touch.originX;
    const dy = clientY - touch.originY;
    const distance = Math.hypot(dx, dy);
    const scale = distance > max ? max / distance : 1;
    const x = dx * scale;
    const y = dy * scale;
    touch.knob.style.transform = `translate(${x}px, ${y}px)`;
    touch.zone.classList.add("is-active");
    this.vectors[player] = { x: x / max, y: y / max };
  }
}
