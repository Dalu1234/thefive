import { feetBlocked, type RoomId } from '../data/rooms';

export const CELL = 16;
export const COLS = 32;
export const ROWS = 24;

export interface GridPoint {
  x: number;
  y: number;
}

export function cellOf(x: number, y: number): GridPoint {
  return {
    x: Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL))),
    y: Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL))),
  };
}

export function cellCenter(cell: GridPoint): GridPoint {
  return { x: cell.x * CELL + CELL / 2, y: cell.y * CELL + CELL / 2 };
}

export function cellWalkable(roomId: RoomId, cx: number, cy: number): boolean {
  if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return false;
  const center = cellCenter({ x: cx, y: cy });
  return !feetBlocked(roomId, center.x, center.y);
}

function nearestWalkable(roomId: RoomId, cell: GridPoint): GridPoint | null {
  if (cellWalkable(roomId, cell.x, cell.y)) return cell;
  for (let radius = 1; radius <= 6; radius++) {
    for (let y = cell.y - radius; y <= cell.y + radius; y++) {
      for (let x = cell.x - radius; x <= cell.x + radius; x++) {
        if (cellWalkable(roomId, x, y)) return { x, y };
      }
    }
  }
  return null;
}

export function findPath(roomId: RoomId, fromX: number, fromY: number, toX: number, toY: number): GridPoint[] {
  const start = cellOf(fromX, fromY);
  const goal = nearestWalkable(roomId, cellOf(toX, toY));
  if (!goal) return [];
  if (!cellWalkable(roomId, start.x, start.y)) {
    const fixed = nearestWalkable(roomId, start);
    if (!fixed) return [];
    start.x = fixed.x;
    start.y = fixed.y;
  }
  if (start.x === goal.x && start.y === goal.y) {
    return feetBlocked(roomId, toX, toY) ? [cellCenter(goal)] : [{ x: toX, y: toY }];
  }

  const key = (x: number, y: number) => y * COLS + x;
  const open: GridPoint[] = [start];
  const came = new Map<number, number>();
  const g = new Map<number, number>([[key(start.x, start.y), 0]]);
  const h = (x: number, y: number) => Math.abs(x - goal.x) + Math.abs(y - goal.y);

  while (open.length) {
    open.sort((a, b) => (g.get(key(a.x, a.y)) ?? 0) + h(a.x, a.y) - ((g.get(key(b.x, b.y)) ?? 0) + h(b.x, b.y)));
    const current = open.shift()!;
    if (current.x === goal.x && current.y === goal.y) {
      const cells: GridPoint[] = [current];
      let cursor = key(current.x, current.y);
      while (came.has(cursor)) {
        cursor = came.get(cursor)!;
        cells.push({ x: cursor % COLS, y: Math.floor(cursor / COLS) });
      }
      cells.reverse();
      cells.shift();
      const points = cells.map(cellCenter);
      if (!feetBlocked(roomId, toX, toY)) points.push({ x: toX, y: toY });
      return points;
    }
    const base = g.get(key(current.x, current.y)) ?? 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!cellWalkable(roomId, nx, ny)) continue;
      const nextG = base + 1;
      const nk = key(nx, ny);
      if (nextG >= (g.get(nk) ?? Infinity)) continue;
      g.set(nk, nextG);
      came.set(nk, key(current.x, current.y));
      if (!open.some((item) => item.x === nx && item.y === ny)) open.push({ x: nx, y: ny });
    }
  }
  return [];
}

export function canReach(roomId: RoomId, from: GridPoint, to: GridPoint): boolean {
  if (feetBlocked(roomId, from.x, from.y) || feetBlocked(roomId, to.x, to.y)) return false;
  const path = findPath(roomId, from.x, from.y, to.x, to.y);
  return path.length > 0 || (Math.hypot(from.x - to.x, from.y - to.y) < CELL && !feetBlocked(roomId, to.x, to.y));
}
