export const GAME_WIDTH = 512;
export const GAME_HEIGHT = 384;
/** The world is laid out at 512x384 but rendered at this multiple so text and vector shapes stay sharp. */
export const RENDER_ZOOM = 2;
export const FRAME_W = 24;
export const FRAME_H = 40;
export const SAVE_KEY = 'sla-save-v1';

export const SCENE = {
  boot: 'BootScene',
  title: 'TitleScene',
  dorm: 'DormScene',
  classroom: 'ClassroomScene',
  cafe: 'CafeScene',
  library: 'LibraryScene',
  ending: 'EndingScene',
  replay: 'ReplayScene',
  comparison: 'ComparisonScene',
  how: 'HowScene',
  intro: 'IntroScene',
  pick: 'PickScene',
  prologue: 'PrologueScene',
  breakdown: 'BreakdownScene',
} as const;
