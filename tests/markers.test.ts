import { describe, expect, it } from 'vitest';
import { ROOMS, markerAnchors, type Rect, type RoomId } from '../src/data/rooms';

const rooms = Object.keys(ROOMS) as RoomId[];
/** NPC frames are 40px tall, drawn from their feet up. */
const NPC_H = 40;
/** Bottom of the HUD bar; labels must start below it. */
const HUD_BOTTOM = 48;

/** What each interaction's marker names: a furniture piece (by kind and index) or an NPC. */
const TARGETS: Record<string, { furniture?: [string, number]; npc?: string; rect?: Rect }> = {
  'dorm:alarm': { furniture: ['clock', 0] },
  'dorm:backpack': { furniture: ['backpack', 0] },
  'dorm:door': { furniture: ['door', 0] },
  'dorm:window': { furniture: ['window', 0] },
  'dorm:plant': { furniture: ['plant', 0] },
  'dorm:shelf': { furniture: ['shelf', 0] },
  'classroom:professor': { npc: 'professor' },
  'classroom:classmate': { npc: 'student-a' },
  'classroom:windowClass': { furniture: ['window', 0] },
  'cafe:friend': { npc: 'friend' },
  'cafe:table': { furniture: ['table', 1] },
  'cafe:coworker': { npc: 'coworker' },
  'cafe:plantCafe': { furniture: ['plant', 0] },
  // No door art: the exit is the open bottom edge you walked in through.
  'cafe:exit': { rect: { x: 88, y: 330, w: 64, h: 40 } },
  'library:desk': { furniture: ['desk', 0] },
  'library:lamp': { furniture: ['lamp', 0] },
  'library:windowNight': { furniture: ['window', 0] },
  'library:stacks': { furniture: ['shelf', 0] },
};

function targetRect(room: RoomId, id: string): Rect {
  const target = TARGETS[`${room}:${id}`];
  if (!target) throw new Error(`no marker target listed for ${room}:${id}`);
  if (target.rect) return target.rect;
  if (target.npc) {
    const npc = ROOMS[room].npcs.find((item) => item.id === target.npc)!;
    return { x: npc.x - 12, y: npc.y - NPC_H, w: 24, h: NPC_H };
  }
  const [kind, index] = target.furniture!;
  const item = ROOMS[room].furniture.filter((piece) => piece.kind === kind)[index];
  if (kind !== 'window') return item;
  // paintRoom's drawWindow sits the casing lower than the furniture rect says.
  const wy = Math.max(58, item.y + 22);
  return { x: item.x - 4, y: wy - 4, w: item.w + 8, h: Math.min(item.h - 4, 56) + 8 };
}

describe('objective markers', () => {
  it('gives every interaction an explicit arrow and glow anchor', () => {
    for (const room of rooms) {
      for (const spot of ROOMS[room].interactions) {
        expect(spot.marker, `${room}:${spot.id} marker`).toBeDefined();
        expect(spot.glow, `${room}:${spot.id} glow`).toBeDefined();
      }
    }
  });

  it('points each arrow at its object and keeps the label on screen', () => {
    for (const room of rooms) {
      for (const spot of ROOMS[room].interactions) {
        const name = `${room}:${spot.id}`;
        const { marker } = markerAnchors(spot);
        const art = targetRect(room, spot.id);
        // The arrow tip is over the object's art, horizontally inside it...
        expect(marker.x, `${name} x`).toBeGreaterThanOrEqual(art.x);
        expect(marker.x, `${name} x`).toBeLessThanOrEqual(art.x + art.w);
        // ...and no higher than a few pixels above its top, and not below it.
        expect(marker.y, `${name} y`).toBeGreaterThanOrEqual(art.y - 8);
        expect(marker.y, `${name} y`).toBeLessThanOrEqual(art.y + art.h);
        // Label (about 28px above the tip) clears the HUD; its centre leaves room on both sides.
        expect(marker.y - 28, `${name} label top`).toBeGreaterThanOrEqual(HUD_BOTTOM);
        const labelX = spot.labelX ?? marker.x;
        expect(labelX, `${name} label x`).toBeGreaterThanOrEqual(20);
        expect(labelX, `${name} label x`).toBeLessThanOrEqual(492);
      }
    }
  });

  it('puts each glow on the floor, at the object or where you stand', () => {
    for (const room of rooms) {
      for (const spot of ROOMS[room].interactions) {
        const name = `${room}:${spot.id}`;
        const { marker, glow } = markerAnchors(spot);
        expect(glow.y, `${name} glow on floor`).toBeGreaterThan(ROOMS[room].wallH);
        expect(glow.y, `${name} glow below arrow`).toBeGreaterThan(marker.y);
        expect(glow.x, `${name} glow x`).toBeGreaterThanOrEqual(14);
        expect(glow.x, `${name} glow x`).toBeLessThanOrEqual(498);
        const art = targetRect(room, spot.id);
        const nearArt = glow.x >= art.x - 4 && glow.x <= art.x + art.w + 4 && glow.y <= art.y + art.h + 24;
        const nearStand = Math.hypot(glow.x - spot.stand.x, glow.y - spot.stand.y) <= 30;
        expect(nearArt || nearStand, `${name} glow near its object or stand`).toBe(true);
      }
    }
  });
});
