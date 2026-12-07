/* Exhaustion: when two replies to a person stop being distinguishable. Pure, no Phaser. */

export function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * One reply seen through exhaustion: some of its words are the other reply's,
 * some letters are gone. At blur 1 you can't tell which one is kind.
 */
export function blend(own: string, other: string, blur: number, rnd: () => number = Math.random): string {
  if (blur <= 0) return own;
  const a = own.split(' ');
  const b = other.split(' ');
  return a
    .map((word, i) => {
      const r = rnd();
      if (r < blur * 0.4 && b.length) return b[Math.min(i, b.length - 1)];
      if (r < blur * 0.65) return word.replace(/[A-Za-z]/g, (ch) => (rnd() < blur * 0.6 ? '▒' : ch));
      return word;
    })
    .join(' ');
}
