import { distanceTo, interactionAt, ROOMS, type InteractionDef, type RoomId } from '../data/rooms';

export function nearestInRange(roomId: RoomId, x: number, y: number, radius = 52): InteractionDef | null {
  let best: InteractionDef | null = null;
  let score = radius;
  for (const item of ROOMS[roomId].interactions) {
    const dist = distanceTo(x, y, item.stand);
    if (dist <= score) {
      score = dist;
      best = item;
    }
  }
  return best;
}

export function tappedInteraction(roomId: RoomId, x: number, y: number): InteractionDef | null {
  return interactionAt(roomId, x, y, 20);
}

export { interactionAt };
