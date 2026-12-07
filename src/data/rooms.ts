export type RoomId = 'dorm' | 'classroom' | 'cafe' | 'library';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FurnitureKind =
  | 'bed'
  | 'desk'
  | 'shelf'
  | 'table'
  | 'counter'
  | 'plant'
  | 'window'
  | 'door'
  | 'rug'
  | 'chalkboard'
  | 'lamp'
  | 'backpack'
  | 'laptop'
  | 'clock'
  | 'books'
  | 'stool'
  | 'poster';

export interface Furniture {
  kind: FurnitureKind;
  x: number;
  y: number;
  w: number;
  h: number;
  solid?: boolean;
}

/**
 * A free-standing prop. (x, y, w, h) is its footprint on the floor; the art rises `rise`
 * pixels above that, so characters can walk behind it.
 */
export interface Decor {
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rise: number;
  solid?: boolean;
  /** Picks a colour or variation of the prop. */
  v?: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface InteractionDef {
  id: string;
  /** Tap/hit area. It need not match the art, so markers don't use it when `marker` is set. */
  zone: Rect;
  stand: Point;
  label: string;
  required?: boolean;
  /** Where the objective arrow's tip points: just above the object's art, or a person's head. */
  marker?: Point;
  /** Floor spot for the marker's glow: the object's base, or where you stand to use it. */
  glow?: Point;
  /** Centre of the marker's label when it must sit off the arrow to clear a neighbour (the arrow stays put). */
  labelX?: number;
}

/** The objective marker's arrow tip and floor glow for an interaction. */
export function markerAnchors(item: InteractionDef): { marker: Point; glow: Point } {
  return {
    marker: item.marker ?? { x: item.zone.x + item.zone.w / 2, y: item.zone.y },
    glow: item.glow ?? item.stand,
  };
}

export interface NpcDef {
  id: string;
  look: string;
  x: number;
  y: number;
  name: string;
  flip?: boolean;
}

export interface RoomDef {
  id: RoomId;
  wallH: number;
  spawn: { x: number; y: number };
  bounds: Rect[];
  furniture: Furniture[];
  decor: Decor[];
  interactions: InteractionDef[];
  npcs: NpcDef[];
}

const wall = (h: number): Rect => ({ x: 0, y: 0, w: 512, h });
const left: Rect = { x: 0, y: 0, w: 14, h: 384 };
const right: Rect = { x: 498, y: 0, w: 14, h: 384 };
const bottom: Rect = { x: 0, y: 370, w: 512, h: 14 };

export const ROOMS: Record<RoomId, RoomDef> = {
  dorm: {
    id: 'dorm',
    wallH: 118,
    spawn: { x: 190, y: 300 },
    bounds: [wall(118), left, right, bottom],
    furniture: [
      { kind: 'window', x: 36, y: 28, w: 78, h: 62 },
      { kind: 'poster', x: 150, y: 36, w: 36, h: 28 },
      { kind: 'rug', x: 150, y: 250, w: 120, h: 70 },
      { kind: 'bed', x: 28, y: 168, w: 112, h: 64, solid: true },
      { kind: 'desk', x: 286, y: 168, w: 112, h: 52, solid: true },
      { kind: 'laptop', x: 300, y: 158, w: 28, h: 18 },
      { kind: 'clock', x: 348, y: 156, w: 18, h: 16 },
      { kind: 'shelf', x: 412, y: 132, w: 52, h: 92, solid: true },
      { kind: 'plant', x: 230, y: 176, w: 26, h: 36, solid: true },
      // In the back wall, right of the bookshelf: its bottom sits on the baseboard line (wallH).
      { kind: 'door', x: 460, y: 60, w: 36, h: 58 },
      { kind: 'backpack', x: 214, y: 268, w: 22, h: 24 },
    ],
    decor: [
      { kind: 'dresser', x: 152, y: 120, w: 60, h: 14, rise: 30, solid: true },
      { kind: 'floorlamp', x: 146, y: 176, w: 14, h: 8, rise: 46, solid: true },
      { kind: 'boxes', x: 22, y: 326, w: 40, h: 20, rise: 30, solid: true },
      { kind: 'tv', x: 432, y: 318, w: 56, h: 14, rise: 34, solid: true },
      { kind: 'beanbag', x: 372, y: 332, w: 34, h: 16, rise: 14, solid: true },
      { kind: 'guitar', x: 478, y: 250, w: 16, h: 8, rise: 40, solid: true },
      { kind: 'bookpile', x: 108, y: 344, w: 16, h: 8, rise: 10, v: 1 },
    ],
    interactions: [
      { id: 'alarm', zone: { x: 330, y: 214, w: 56, h: 40 }, stand: { x: 346, y: 236 }, label: 'Alarm clock', marker: { x: 357, y: 154 }, glow: { x: 357, y: 232 } },
      { id: 'backpack', zone: { x: 196, y: 248, w: 56, h: 52 }, stand: { x: 214, y: 308 }, label: 'Backpack', marker: { x: 225, y: 266 }, glow: { x: 225, y: 292 } },
      { id: 'door', zone: { x: 452, y: 96, w: 46, h: 52 }, stand: { x: 480, y: 136 }, label: 'Door', marker: { x: 478, y: 80 }, glow: { x: 478, y: 126 } },
      { id: 'window', zone: { x: 28, y: 122, w: 96, h: 36 }, stand: { x: 78, y: 156 }, label: 'Window', marker: { x: 75, y: 84 }, glow: { x: 75, y: 130 } },
      { id: 'plant', zone: { x: 214, y: 168, w: 52, h: 56 }, stand: { x: 250, y: 228 }, label: 'Plant', marker: { x: 244, y: 174 }, glow: { x: 244, y: 214 } },
      { id: 'shelf', zone: { x: 400, y: 220, w: 70, h: 40 }, stand: { x: 400, y: 248 }, label: 'Review notes', marker: { x: 438, y: 130 }, glow: { x: 438, y: 232 }, labelX: 412 },
    ],
    npcs: [],
  },
  classroom: {
    id: 'classroom',
    wallH: 112,
    spawn: { x: 256, y: 330 },
    bounds: [wall(112), left, right, bottom],
    furniture: [
      { kind: 'window', x: 28, y: 28, w: 64, h: 52 },
      { kind: 'window', x: 420, y: 28, w: 64, h: 52 },
      { kind: 'chalkboard', x: 150, y: 22, w: 200, h: 72 },
      { kind: 'desk', x: 24, y: 168, w: 78, h: 36, solid: true },
      { kind: 'desk', x: 24, y: 236, w: 78, h: 36, solid: true },
      { kind: 'desk', x: 24, y: 300, w: 78, h: 34, solid: true },
      { kind: 'desk', x: 408, y: 168, w: 78, h: 36, solid: true },
      { kind: 'desk', x: 408, y: 236, w: 78, h: 36, solid: true },
      { kind: 'desk', x: 408, y: 300, w: 78, h: 34, solid: true },
      { kind: 'desk', x: 118, y: 200, w: 70, h: 32, solid: true },
      { kind: 'desk', x: 324, y: 200, w: 70, h: 32, solid: true },
      { kind: 'desk', x: 118, y: 278, w: 70, h: 32, solid: true },
      { kind: 'desk', x: 324, y: 278, w: 70, h: 32, solid: true },
    ],
    decor: [
      { kind: 'teacherdesk', x: 326, y: 124, w: 66, h: 16, rise: 16, solid: true },
      { kind: 'cabinet', x: 104, y: 116, w: 44, h: 12, rise: 26, solid: true },
      { kind: 'trashbin', x: 198, y: 120, w: 12, h: 8, rise: 12, solid: true },
      { kind: 'tallplant', x: 398, y: 116, w: 20, h: 10, rise: 38, solid: true },
      { kind: 'chair', x: 55, y: 207, w: 16, h: 6, rise: 14, v: 0 },
      { kind: 'chair', x: 55, y: 275, w: 16, h: 6, rise: 14, v: 1 },
      { kind: 'chair', x: 55, y: 337, w: 16, h: 6, rise: 14, v: 2 },
      { kind: 'chair', x: 439, y: 207, w: 16, h: 6, rise: 14, v: 3 },
      { kind: 'chair', x: 439, y: 275, w: 16, h: 6, rise: 14, v: 4 },
      { kind: 'chair', x: 439, y: 337, w: 16, h: 6, rise: 14, v: 5 },
      { kind: 'chair', x: 145, y: 235, w: 16, h: 6, rise: 14, v: 6 },
      { kind: 'chair', x: 351, y: 235, w: 16, h: 6, rise: 14, v: 7 },
      { kind: 'chair', x: 145, y: 313, w: 16, h: 6, rise: 14, v: 8 },
      { kind: 'chair', x: 351, y: 313, w: 16, h: 6, rise: 14, v: 9 },
      { kind: 'bag', x: 104, y: 196, w: 12, h: 6, rise: 8, v: 0 },
      { kind: 'bag', x: 190, y: 224, w: 12, h: 6, rise: 8, v: 1 },
      { kind: 'bag', x: 394, y: 264, w: 12, h: 6, rise: 8, v: 2 },
      { kind: 'bag', x: 308, y: 302, w: 12, h: 6, rise: 8, v: 3 },
    ],
    interactions: [
      { id: 'professor', zone: { x: 196, y: 118, w: 120, h: 70 }, stand: { x: 256, y: 176 }, label: 'Professor', marker: { x: 248, y: 116 }, glow: { x: 248, y: 160 } },
      { id: 'classmate', zone: { x: 118, y: 168, w: 80, h: 70 }, stand: { x: 178, y: 250 }, label: 'Maya', marker: { x: 152, y: 206 }, glow: { x: 152, y: 250 } },
      { id: 'windowClass', zone: { x: 20, y: 112, w: 80, h: 36 }, stand: { x: 70, y: 150 }, label: 'Window', marker: { x: 60, y: 84 }, glow: { x: 60, y: 124 } },
    ],
    npcs: [
      { id: 'professor', look: 'professor', x: 248, y: 158, name: 'Professor' },
      { id: 'student-a', look: 'friend', x: 152, y: 248, name: 'Maya' },
      { id: 'student-b', look: 'student-b', x: 444, y: 286, name: 'Classmate', flip: true },
      { id: 'student-c', look: 'student-c', x: 156, y: 326, name: 'Classmate' },
    ],
  },
  cafe: {
    id: 'cafe',
    wallH: 116,
    spawn: { x: 120, y: 324 },
    bounds: [wall(116), left, right, bottom],
    furniture: [
      { kind: 'window', x: 340, y: 26, w: 120, h: 62 },
      { kind: 'counter', x: 24, y: 128, w: 230, h: 44, solid: true },
      { kind: 'plant', x: 270, y: 132, w: 28, h: 40, solid: true },
      { kind: 'table', x: 300, y: 196, w: 86, h: 48, solid: true },
      { kind: 'stool', x: 392, y: 210, w: 18, h: 16 },
      { kind: 'table', x: 168, y: 250, w: 78, h: 44, solid: true },
      { kind: 'plant', x: 40, y: 250, w: 26, h: 36, solid: true },
      { kind: 'lamp', x: 318, y: 176, w: 16, h: 22 },
    ],
    decor: [
      { kind: 'bench', x: 336, y: 118, w: 130, h: 14, rise: 14, solid: true },
      { kind: 'tallplant', x: 474, y: 120, w: 20, h: 10, rise: 38, solid: true, v: 1 },
      { kind: 'cafechair', x: 280, y: 214, w: 16, h: 8, rise: 16, solid: true },
      { kind: 'cafechair', x: 148, y: 266, w: 16, h: 8, rise: 16, solid: true },
      { kind: 'cafechair', x: 250, y: 266, w: 16, h: 8, rise: 16, solid: true, v: 1 },
      { kind: 'sacks', x: 460, y: 330, w: 32, h: 16, rise: 22, solid: true },
      { kind: 'menuboard', x: 164, y: 340, w: 20, h: 8, rise: 30, solid: true },
    ],
    interactions: [
      { id: 'friend', zone: { x: 360, y: 168, w: 110, h: 100 }, stand: { x: 430, y: 240 }, label: 'Maya', marker: { x: 430, y: 168 }, glow: { x: 430, y: 212 } },
      { id: 'table', zone: { x: 160, y: 240, w: 94, h: 60 }, stand: { x: 207, y: 312 }, label: 'Study at a table', marker: { x: 207, y: 248 }, glow: { x: 207, y: 302 } },
      { id: 'coworker', zone: { x: 40, y: 168, w: 90, h: 40 }, stand: { x: 90, y: 196 }, label: 'Head to work', marker: { x: 70, y: 108 }, glow: { x: 70, y: 184 } },
      { id: 'plantCafe', zone: { x: 250, y: 160, w: 60, h: 50 }, stand: { x: 250, y: 196 }, label: 'Plant', marker: { x: 284, y: 138 }, glow: { x: 284, y: 176 } },
      // The way out, where you came in (bottom edge). Jobs that aren't the café leave from here.
      { id: 'exit', zone: { x: 88, y: 330, w: 64, h: 40 }, stand: { x: 120, y: 350 }, label: 'Leave', marker: { x: 120, y: 334 }, glow: { x: 120, y: 358 } },
    ],
    npcs: [
      { id: 'coworker', look: 'coworker', x: 70, y: 150, name: 'Coworker' },
      { id: 'friend', look: 'friend', x: 430, y: 210, name: 'Maya', flip: true },
    ],
  },
  library: {
    id: 'library',
    wallH: 108,
    spawn: { x: 110, y: 328 },
    bounds: [wall(108), left, right, bottom],
    furniture: [
      { kind: 'window', x: 420, y: 22, w: 70, h: 58 },
      { kind: 'shelf', x: 16, y: 112, w: 150, h: 48, solid: true },
      { kind: 'shelf', x: 180, y: 112, w: 150, h: 48, solid: true },
      { kind: 'shelf', x: 344, y: 112, w: 150, h: 48, solid: true },
      { kind: 'shelf', x: 16, y: 180, w: 36, h: 150, solid: true },
      { kind: 'desk', x: 180, y: 210, w: 140, h: 50, solid: true },
      { kind: 'laptop', x: 196, y: 200, w: 30, h: 18 },
      { kind: 'books', x: 250, y: 198, w: 40, h: 20 },
      { kind: 'lamp', x: 300, y: 188, w: 18, h: 26 },
      { kind: 'table', x: 360, y: 250, w: 80, h: 40, solid: true },
      { kind: 'books', x: 376, y: 236, w: 36, h: 18 },
      { kind: 'plant', x: 80, y: 250, w: 24, h: 34, solid: true },
    ],
    decor: [
      { kind: 'cart', x: 116, y: 306, w: 34, h: 12, rise: 20, solid: true },
      { kind: 'armchair', x: 440, y: 316, w: 36, h: 18, rise: 18, solid: true },
      { kind: 'floorlamp', x: 480, y: 304, w: 14, h: 8, rise: 46, solid: true },
      { kind: 'bookpile', x: 62, y: 346, w: 16, h: 8, rise: 10 },
      { kind: 'bookpile', x: 334, y: 326, w: 16, h: 8, rise: 10, v: 1 },
      { kind: 'bookpile', x: 470, y: 180, w: 16, h: 8, rise: 10, v: 2 },
    ],
    interactions: [
      { id: 'desk', zone: { x: 176, y: 250, w: 150, h: 52 }, stand: { x: 250, y: 292 }, label: 'Study desk', marker: { x: 238, y: 208 }, glow: { x: 250, y: 290 } },
      // The desk lamp at the right end of the study desk (furniture lamp at x 300).
      { id: 'lamp', zone: { x: 296, y: 176, w: 34, h: 44 }, stand: { x: 334, y: 240 }, label: 'Reading lamp', marker: { x: 309, y: 182 }, glow: { x: 316, y: 260 } },
      { id: 'windowNight', zone: { x: 410, y: 150, w: 80, h: 40 }, stand: { x: 430, y: 190 }, label: 'Window', marker: { x: 455, y: 82 }, glow: { x: 448, y: 170 } },
      { id: 'stacks', zone: { x: 60, y: 150, w: 90, h: 40 }, stand: { x: 100, y: 180 }, label: 'Stacks', marker: { x: 91, y: 112 }, glow: { x: 91, y: 168 } },
    ],
    npcs: [{ id: 'librarian', look: 'student-b', x: 400, y: 200, name: 'Student', flip: true }],
  },
};

export function roomSolids(roomId: RoomId): Rect[] {
  const room = ROOMS[roomId];
  const rect = ({ x, y, w, h }: Rect): Rect => ({ x, y, w, h });
  return [...room.bounds, ...room.furniture.filter((item) => item.solid).map(rect), ...room.decor.filter((item) => item.solid).map(rect)];
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Feet box around a standing position. Position is bottom-center of the sprite. */
export function feetBox(x: number, y: number): Rect {
  return { x: x - 7, y: y - 6, w: 14, h: 6 };
}

export function feetBlocked(roomId: RoomId, x: number, y: number): boolean {
  const feet = feetBox(x, y);
  return roomSolids(roomId).some((solid) => rectsOverlap(feet, solid));
}

export function interactionAt(roomId: RoomId, x: number, y: number, expand = 18): InteractionDef | null {
  const rooms = ROOMS[roomId].interactions;
  let found: InteractionDef | null = null;
  let best = Infinity;
  for (const item of rooms) {
    const zone: Rect = {
      x: item.zone.x - expand,
      y: item.zone.y - expand,
      w: item.zone.w + expand * 2,
      h: item.zone.h + expand * 2,
    };
    if (x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h) {
      const dx = item.stand.x - x;
      const dy = item.stand.y - y;
      const dist = dx * dx + dy * dy;
      if (dist < best) {
        best = dist;
        found = item;
      }
    }
  }
  return found;
}

export function distanceTo(x: number, y: number, point: { x: number; y: number }): number {
  return Math.hypot(point.x - x, point.y - y);
}
