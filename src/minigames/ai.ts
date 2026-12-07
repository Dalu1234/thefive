import { activeStudent } from '../data/characters';
import { audio } from '../systems/AudioSystem';
import { clockLabel } from './study';
import { Kit } from './kit';

const PROMPTS = [
  'do problem set {n}. show all work.',
  'same thing for set {n}, fast pls',
  'set {n}. due in 10 min',
  'set {n} too',
];

const ANSWERS = [
  ['1)  x = 4', '2)  f′(x) = 6x · cos(3x²)', '3)  36', '4)  ∫ = 12.5'],
  ['1)  lim = 1/2', '2)  y′ = 2x / (x² + 1)', '3)  x = −3, 5', '4)  area = 9π'],
  ['1)  14 m/s', '2)  dy/dx = −x/y', '3)  ln 4', '4)  max at x = 2'],
  ['1)  r = 0.8', '2)  1.25', '3)  e⁻²', '4)  diverges'],
];

const EXCUSES = ['Um… x equals… four?', 'It uses the… chain thing?', 'Can someone else go?'];

/**
 * 11:46 PM. AI turns in every assignment in seconds. Then, tomorrow, the
 * professor asks you to explain one. The ease is the point; so is the silence.
 */
export function playAISubmit(k: Kit, count: number, firstSet: number): void {
  k.bg('mgbg-desk-night');
  const sets = Math.max(1, Math.min(4, count));
  let minutes = 23 * 60 + 46;

  // Laptop window
  const screen = k.gfx(5);
  screen.fillStyle(0x0d0f14, 0.55);
  screen.fillRect(102, 98, 316, 218);
  screen.fillStyle(0x1f2430, 1);
  screen.fillRect(98, 92, 316, 218);
  screen.fillStyle(0x2d3545, 1);
  screen.fillRect(98, 92, 316, 18);
  screen.fillStyle(0xd94b43, 1);
  screen.fillRect(104, 98, 6, 6);
  screen.fillStyle(0xf2b949, 1);
  screen.fillRect(114, 98, 6, 6);
  screen.fillStyle(0x4fae5b, 1);
  screen.fillRect(124, 98, 6, 6);
  k.txt(256, 101, 'AI chat', 10, '#c9d4e8', undefined, 6);
  const clock = k.txt(94, 100, clockLabel(minutes), 12, '#ffe7b0', undefined, 9);
  clock.setOrigin(1, 0.5).setBackgroundColor('#2b1b10').setPadding(5, 2, 5, 2);

  const prompt = k.txt(110, 124, '', 11, '#9fd3ff', 296, 6).setOrigin(0, 0);
  const answer = k.txt(110, 150, '', 11, '#e9eef7', 296, 6).setOrigin(0, 0).setLineSpacing(4);
  const stamp = k.txt(256, 230, 'SUBMITTED', 26, '#4fae5b', undefined, 9).setStroke('#0d0f14', 4).setAngle(-10).setVisible(false);

  const button = k.gfx(7);
  const buttonLabel = k.txt(256, 290, 'Generate + Submit', 14, '#fff8eb', undefined, 8);
  const drawButton = (hot: boolean) => {
    button.clear();
    button.fillStyle(0x0d0f14, 1);
    button.fillRect(170, 274, 172, 32);
    button.fillStyle(hot ? 0x5b9ae6 : 0x3f6fae, 1);
    button.fillRect(172, 276, 168, 28);
    button.fillStyle(0xffffff, 0.25);
    button.fillRect(172, 276, 168, 3);
  };
  drawButton(false);

  let index = 0;
  let busy = false;
  let phase: 'submit' | 'explain' | 'done' = 'submit';
  const choiceTexts: Array<ReturnType<Kit['txt']>> = [];

  const showPrompt = () => {
    const n = firstSet + index;
    prompt.setText(`> ${PROMPTS[index % PROMPTS.length].replace('{n}', String(n))}`);
    answer.setText('');
    stamp.setVisible(false);
    k.setCount(`${index} / ${sets}`);
  };

  const submit = () => {
    if (busy || phase !== 'submit') return;
    busy = true;
    drawButton(true);
    audio.play('pop');
    answer.setText(ANSWERS[index % ANSWERS.length].join('\n'));
    minutes += 1;
    clock.setText(clockLabel(minutes));
    k.after(k.reduced ? 60 : 260, () => {
      audio.play('stamp');
      stamp.setVisible(true).setScale(k.reduced ? 1 : 1.6);
      if (!k.reduced) k.tween({ targets: stamp, scale: 1, duration: 160, ease: 'Back.Out' });
      index += 1;
      k.setCount(`${index} / ${sets}`);
      k.after(k.reduced ? 200 : 650, () => {
        drawButton(false);
        busy = false;
        if (index < sets) showPrompt();
        else tomorrow();
      });
    });
  };

  const tomorrow = () => {
    phase = 'explain';
    button.clear();
    buttonLabel.setVisible(false);
    stamp.setVisible(false);
    clock.setText('Tue 10:05 AM');
    audio.play('bell');
    prompt.setText('Next morning, discussion section.').setColor('#ffd97d');
    answer.setText(`Professor: "${activeStudent().name}, can you walk us through #2 from last night?"`).setColor('#fff3d6');
    k.setGoal('Explain your answer.');
    EXCUSES.forEach((line, i) => {
      const t = k.txt(256, 214 + i * 30, `${i + 1}  ${line}`, 12, '#2b1b10', 290, 8);
      t.setBackgroundColor('#fff3d6').setPadding(8, 3, 8, 3);
      choiceTexts.push(t);
    });
  };

  const explain = () => {
    if (phase !== 'explain') return;
    phase = 'done';
    audio.play('buzz');
    choiceTexts.forEach((t) => t.setVisible(false));
    k.shake(0.004, 160);
    answer.setText('You stare at an answer you turned in but never worked out.').setColor('#ffb3a8');
    k.pop(256, 250, 'Learning −15', '#9cc8ff', 16);
    k.after(k.reduced ? 300 : 1300, () =>
      k.finish(1, 'Turned in. Not learned.', `${sets} ${sets === 1 ? 'assignment' : 'assignments'} submitted by AI before 11:59 PM.`),
    );
  };

  k.onDown((_x, y) => {
    if (phase === 'submit' && y > 260) submit();
    else if (phase === 'explain' && y > 200) explain();
  });
  k.onKey((code) => {
    if (phase === 'submit' && Kit.isAction(code)) submit();
    else if (phase === 'explain' && (Kit.isAction(code) || Kit.digit(code) >= 0)) explain();
  });

  showPrompt();
  k.setGoal('Tap Generate + Submit for each assignment.');
  void k.intro('11:46 PM', `${sets} due at 11:59. AI can do ${sets === 1 ? 'it' : 'them'} in seconds.`);
}
