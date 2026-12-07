// Dev-only art preview: paints sprites and lit rooms straight to canvases and posts PNGs to the local snapshot server.
import { LOOKS, portrait, renderFrame, type Dir, type Kind } from './art/characters';
import { addBloom, buildLighting } from './art/lighting';
import { paintRoom, type ThemeName } from './art/paintRoom';
import { makeCanvas } from './art/pixel';
import { TITLE_ART } from './art/titleArt';
import { MINIGAME_ART } from './art/minigameArt';
import { refine } from './art/refine';
import { ROOMS, type RoomId } from './data/rooms';

const post = (name: string, c: HTMLCanvasElement) => fetch(`http://127.0.0.1:5199/?name=${name}`, { method: 'POST', body: c.toDataURL() }).catch(() => undefined);
const scale = (src: HTMLCanvasElement, k: number) => {
  const c = makeCanvas(src.width * k, src.height * k);
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0, c.width, c.height);
  document.body.appendChild(c);
  return c;
};

const want = new URLSearchParams(location.search).get('v') ?? 'sprites';

async function sprites() {
  const ids = Object.keys(LOOKS);
  const sheet = makeCanvas(26 * 12, 42 * ids.length + 44);
  const x = sheet.getContext('2d')!;
  x.fillStyle = '#9a7650';
  x.fillRect(0, 0, sheet.width, sheet.height);
  ids.forEach((id, row) => {
    const frames: Array<[Dir, Kind, number]> = [
      ['down', 'idle', 0], ['down', 'idle', 1], ['down', 'walk', 1], ['down', 'walk', 3],
      ['side', 'idle', 0], ['side', 'walk', 1], ['side', 'walk', 3], ['up', 'idle', 0], ['up', 'walk', 1],
      ['down', 'react', 1], ['down', 'study', 0],
    ];
    frames.forEach(([d, k, f], i) => x.drawImage(renderFrame(LOOKS[id], d, k, f, id === 'player' && i === 11 ? 'spent' : 'ok'), i * 26 + 1, row * 42 + 1));
    x.drawImage(renderFrame(LOOKS[id], 'down', 'idle', 0, 'spent'), 11 * 26 + 1, row * 42 + 1);
  });
  ['player', 'cindy', 'professor', 'friend', 'coworker', 'student-a'].forEach((id, i) => x.drawImage(portrait(id), i * 44 + 2, 42 * ids.length + 2));
  await post('art-sprites', scale(sheet, 3));
}

async function room(id: RoomId, theme: ThemeName) {
  const c = makeCanvas(512, 384);
  const x = c.getContext('2d')!;
  paintRoom(x, id, theme);
  const people: Array<[string, number, number]> = ROOMS[id].npcs.map((n) => [n.look, n.x, n.y]);
  people.push(['player', ROOMS[id].spawn.x, ROOMS[id].spawn.y]);
  for (const [look, px, py] of people) {
    x.fillStyle = 'rgba(26,16,8,0.3)';
    x.beginPath();
    x.ellipse(px, py, 9, 3, 0, 0, Math.PI * 2);
    x.fill();
    x.drawImage(renderFrame(LOOKS[look], 'down', 'idle', 0, 'ok'), px - 12, py - 40);
  }
  const hook = (window as unknown as { __decor?: (x: CanvasRenderingContext2D, id: RoomId) => void }).__decor;
  hook?.(x, id);
  const light = buildLighting(id, theme);
  const base = makeCanvas(512, 384);
  paintRoom(base.getContext('2d')!, id, theme);
  addBloom(base, light);
  const { mul, add } = light;
  x.globalCompositeOperation = 'multiply';
  x.drawImage(mul, 0, 0);
  x.globalCompositeOperation = 'lighter';
  x.drawImage(add, 0, 0);
  x.globalCompositeOperation = 'source-over';
  await post(`art-${id}-${theme}`, scale(c, 2));
}

(async () => {
  if (want === 'sprites' || want === 'all') await sprites();
  if (want === 'dorm' || want === 'all') await room('dorm', 'morning');
  if (want === 'dormnight' || want === 'all') await room('dorm', 'night');
  if (want === 'classroom' || want === 'all') await room('classroom', 'day');
  if (want === 'cafe' || want === 'all') await room('cafe', 'cafe');
  if (want === 'library' || want === 'all') await room('library', 'night');
  if (want === 'title' || want === 'all') {
    const c = makeCanvas(512, 384);
    const x = c.getContext('2d')!;
    x.drawImage(TITLE_ART['title-bg'](), 0, 0);
    x.drawImage(TITLE_ART['title-cloud-2'](), 20, 20);
    x.drawImage(TITLE_ART['title-cloud-0'](), 280, 56);
    x.drawImage(TITLE_ART['title-sign'](), 256 - 164, 18);
    x.drawImage(TITLE_ART['title-ribbon'](), 256 - 132, 18 + 116 - 18);
    await post('art-title', scale(c, 2));
  }
  if (want.startsWith('mg')) {
    const bgs = Object.keys(MINIGAME_ART).filter((k) => k.startsWith('mgbg-'));
    const pick = bgs[Number(want.slice(2)) || 0];
    const c = makeCanvas(432 * 2, 264 * 2 + 150);
    const x = c.getContext('2d')!;
    x.fillStyle = '#6a5a4a';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(refine(MINIGAME_ART[pick]()), 0, 0);
    x.drawImage(refine(MINIGAME_ART[bgs[(Number(want.slice(2)) || 0) + 1] ?? bgs[0]]()), 432, 0);
    x.drawImage(refine(MINIGAME_ART[bgs[(Number(want.slice(2)) || 0) + 2] ?? bgs[0]]()), 0, 264);
    x.drawImage(refine(MINIGAME_ART[bgs[(Number(want.slice(2)) || 0) + 3] ?? bgs[0]]()), 432, 264);
    let sx = 4;
    for (const k of Object.keys(MINIGAME_ART).filter((k) => k.startsWith('mg-') || k.startsWith('emote'))) {
      const s = refine(MINIGAME_ART[k]());
      if (sx + s.width > c.width) break;
      x.drawImage(s, sx, 264 * 2 + 10);
      sx += s.width + 6;
    }
    document.body.appendChild(c);
    await post('art-' + want, c);
  }
  document.title = 'done';
})();
