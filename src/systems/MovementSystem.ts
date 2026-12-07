import { feetBlocked, type RoomId } from '../data/rooms';
import { findPath, type GridPoint } from './Pathfinding';

export type Facing = 'down' | 'up' | 'side';

export class Movement {
  x: number;
  y: number;
  facing: Facing = 'down';
  flip = false;
  moving = false;
  frozen = false;
  private path: GridPoint[] = [];
  private arrive: (() => void) | null = null;
  private inputX = 0;
  private inputY = 0;
  private stalled = 0;

  constructor(
    readonly roomId: RoomId,
    x: number,
    y: number,
  ) {
    this.x = x;
    this.y = y;
  }

  setInput(dx: number, dy: number): void {
    if (dx || dy) {
      this.path = [];
      this.arrive = null;
    }
    this.inputX = dx;
    this.inputY = dy;
  }

  stop(): void {
    this.path = [];
    this.inputX = 0;
    this.inputY = 0;
    this.moving = false;
    this.arrive = null;
  }

  walkTo(x: number, y: number, onArrive?: () => void): void {
    this.inputX = 0;
    this.inputY = 0;
    this.path = findPath(this.roomId, this.x, this.y, x, y);
    this.arrive = onArrive ?? null;
    if (this.path.length === 0) {
      const callback = this.arrive;
      this.arrive = null;
      callback?.();
    }
  }

  update(dt: number, speed: number): void {
    if (this.frozen) {
      this.moving = false;
      return;
    }
    if (this.path.length) {
      const target = this.path[0];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 2.5) {
        this.x = target.x;
        this.y = target.y;
        this.path.shift();
        if (!this.path.length) {
          this.moving = false;
          const callback = this.arrive;
          this.arrive = null;
          callback?.();
        }
        return;
      }
      const fromX = this.x;
      const fromY = this.y;
      this.step((dx / dist) * Math.min(speed * dt, dist), (dy / dist) * Math.min(speed * dt, dist));
      // The grid only checks cell centres, so a path can cross a thin solid (a chair) and
      // pin the walker against it. A scripted walk would then never arrive and the scene
      // would hang; after a short stall, hop to the waypoint instead.
      if (speed > 0 && this.x === fromX && this.y === fromY) {
        this.stalled += dt;
        if (this.stalled > 0.35) {
          this.stalled = 0;
          this.x = target.x;
          this.y = target.y;
        }
      } else {
        this.stalled = 0;
      }
      return;
    }
    if (this.inputX || this.inputY) {
      const len = Math.hypot(this.inputX, this.inputY) || 1;
      this.step((this.inputX / len) * speed * dt, (this.inputY / len) * speed * dt);
      return;
    }
    this.moving = false;
  }

  private step(dx: number, dy: number): void {
    this.moving = Math.hypot(dx, dy) > 0.01;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.facing = 'side';
      this.flip = dx < 0;
    } else if (dy < 0) {
      this.facing = 'up';
    } else if (dy > 0) {
      this.facing = 'down';
    }
    if (!feetBlocked(this.roomId, this.x + dx, this.y)) this.x += dx;
    if (!feetBlocked(this.roomId, this.x, this.y + dy)) this.y += dy;
  }
}
