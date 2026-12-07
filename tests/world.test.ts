import { describe, expect, it } from 'vitest';
import { ROOMS, feetBlocked, type RoomId } from '../src/data/rooms';
import { Movement } from '../src/systems/MovementSystem';
import { canReach } from '../src/systems/Pathfinding';

const rooms = Object.keys(ROOMS) as RoomId[];

describe('rooms', () => {
  it('keeps every spawn and interaction stand on a reachable floor', () => {
    for (const id of rooms) {
      const room = ROOMS[id];
      expect(feetBlocked(id, room.spawn.x, room.spawn.y), `${id} spawn`).toBe(false);
      for (const spot of room.interactions) {
        expect(feetBlocked(id, spot.stand.x, spot.stand.y), `${id}:${spot.id} stand`).toBe(false);
        expect(canReach(id, room.spawn, spot.stand), `${id}:${spot.id} path`).toBe(true);
      }
    }
  });

  it('stops the student at the dorm wall', () => {
    const mover = new Movement('dorm', ROOMS.dorm.spawn.x, ROOMS.dorm.spawn.y);
    mover.setInput(0, -1);
    for (let i = 0; i < 400; i += 1) mover.update(0.016, 120);
    expect(feetBlocked('dorm', mover.x, mover.y)).toBe(false);
    expect(mover.y).toBeGreaterThan(120);
  });
});
