/** Where each raider's star goes in the guild's sky: a strip plot, one column per class, height = item level. */

export interface Star {
  id: number;
  /** Column, from 0. */
  col: number;
  value: number;
}
export interface Sky {
  width: number;
  height: number;
  cols: number;
  /** Radius of the biggest star. */
  r: number;
  /** Values at the bottom and at the top. */
  min: number;
  max: number;
}

/**
 * Stars of a column sit on its middle and step aside when they would touch, so none hides another.
 * When a column is too crowded for that, each takes the freest place left.
 */
export function skyLayout<T extends Star>(stars: T[], sky: Sky): (T & { x: number; y: number })[] {
  const colWidth = sky.width / sky.cols;
  const reach = Math.max(0, colWidth / 2 - sky.r);
  const placed: (T & { x: number; y: number })[] = [];
  const roomAt = (x: number, y: number) => Math.min(Infinity, ...placed.map((p) => Math.hypot(p.x - x, p.y - y)));
  for (const s of [...stars].sort((a, b) => b.value - a.value || a.id - b.id)) {
    const share = Math.max(0, Math.min(1, (s.value - sky.min) / (sky.max - sky.min)));
    const y = sky.height * (1 - share);
    const middle = colWidth * (s.col + 0.5);
    let best = { x: middle, room: -1 };
    for (let off = 0; off <= reach; off++) {
      // Every other star tries the left first, so columns stay balanced
      for (const x of placed.length % 2 ? [middle - off, middle + off] : [middle + off, middle - off]) {
        const room = roomAt(x, y);
        if (room > best.room) best = { x, room: Math.min(room, sky.r * 2) };
      }
      if (best.room >= sky.r * 2) break;
    }
    placed.push({ ...s, x: best.x, y });
  }
  return stars.map((s) => placed.find((p) => p.id === s.id)!);
}
