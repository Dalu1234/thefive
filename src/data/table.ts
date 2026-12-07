import { NPCS, type Lines, type NpcId, type TableOptions, type TableProblem } from '../systems/table';

/*
 * The round table's cast and script. Deadpan, satirical about college, grind
 * culture, group projects and AI shortcuts. Nobody is stupid; everyone is
 * optimizing for the wrong thing. Wrong answers get a dignified failure: the
 * joke is in the excuse, never in the mistake.
 */

export const CAST: Record<NpcId, { name: string; look: string; color: string; hook: string }> = {
  dex: { name: 'Dex', look: 'dex', color: '#ffb347', hook: 'Confident. Has never shown work, on principle.' },
  tobi: { name: 'Tobi', look: 'tobi', color: '#9fe07a', hook: 'Agrees with whoever spoke last.' },
  maya: { name: 'Maya', look: 'friend', color: '#ff9db0', hook: 'Means every word. Some of the words are about her cat.' },
  theo: { name: 'Theo', look: 'theo', color: '#7fc8ff', hook: 'Has a chatbot for this.' },
  wren: { name: 'Wren', look: 'wren', color: '#d7a6ff', hook: 'Has the answer on a napkin. Will not volunteer it.' },
};

export const TABLE_PROBLEMS: TableProblem[] = [
  {
    // x + 2 = 1 → −1. The sketch on the whiteboard.
    eq: { left: { x: 1, c: 2 }, right: { x: 0, c: 1 } },
    open: [
      ['prof', 'Table work. The hologram tests whatever this table agrees on. Three hands locks it in. Two tests a problem.'],
      ['dex', "Two tests? I need one. Generously."],
    ],
    ideas: {
      dex: {
        value: 1,
        claim: "x is 1. It's right there on the other side. I don't do extra steps.",
        why: "There's a 1 over there. So x is 1. That's not math, that's reading.",
        next: {
          value: 3,
          claim: 'Fine. Move the 2 over. 1 and 2, 3. That is algebra.',
          why: 'You move it across, it comes with you. Like luggage.',
        },
      },
      maya: {
        value: -3,
        claim: "−3. When a number crosses the equals sign it turns negative. That's customs.",
        why: 'The 2 crosses over and turns negative. The 1 sees that and does it too. Peer pressure. Minus 3...',
        fixTo: -1,
        fixLine: "...no. The 1 never moved. The 1 has a lease. 1 take away 2. Minus one. I'm keeping the customs thing, though.",
      },
      theo: {
        value: -1,
        claim: "My phone says −1. It also said 'great question,' so it's in a good mood.",
        why: "It didn't say why. It said 'Let me know if there's anything else I can help with.'",
      },
      wren: {
        value: -1,
        claim: '...a balloon? Like, one balloon in the box.',
        why: 'Take 2 off both sides. Left is just the box. Right is 1, take away 2. That is one balloon. Minus one.',
      },
    },
    solved: [
      ['dex', "That's what I said. Minus one is just one in a hoodie."],
      ['theo', 'Write that down. Not his. Hers.'],
    ],
  },
  {
    // x + 5 = 2x + 1 → 4. Boxes on both sides.
    eq: { left: { x: 1, c: 5 }, right: { x: 2, c: 1 } },
    open: [
      ['prof', "Boxes on both sides now. Same rules. The scale doesn't care how you feel."],
      ['tobi', 'I feel like that was aimed at me.'],
    ],
    ideas: {
      dex: {
        value: 2,
        claim: "Easy. Three x's, six. x is 2. Next.",
        why: "Put all the x's together. Put all the numbers together. That's teamwork.",
        next: {
          value: 6,
          claim: "Okay. 6. The 5 and the 1. I'm being very patient with this scale.",
          why: "Five plus one. I'm not doing this for me. I'm doing it for the table.",
        },
      },
      maya: {
        value: 4,
        claim: "4. I'm as sure about this as I was about Waffles being a boy.",
        why: 'Box off each side. Left is 5, right is a box and 1. Box is 4. I checked this one. I did not check Waffles.',
      },
      theo: {
        value: 4,
        claim: 'AI says 4. I asked it to show its work. It apologized.',
        why: "Honestly? No idea. It's a vibe with a server farm.",
      },
      wren: {
        value: 4,
        claim: '...take one box off each side? Then it is 4.',
        why: 'One box off both sides. Left is 5. Right is a box and 1. Take 1 off both. The box is 4.',
      },
    },
    solved: [
      ['tobi', "So the x's never left their side. That's loyalty."],
      ['dex', 'I want it noted that my number was bigger.'],
      ['maya', 'Somebody tell Waffles. She had money on 6.'],
    ],
  },
  {
    // 2x + 3 = x → −3. The majority is sure there is no answer.
    eq: { left: { x: 2, c: 3 }, right: { x: 1, c: 0 } },
    open: [
      ['prof', "Last one. Somebody's going to say 'that's impossible.' Test it before you believe it."],
      ['tobi', "That's impossible."],
    ],
    ideas: {
      dex: {
        value: 0,
        claim: "Twice something's always bigger than itself. Unless it's zero. So: zero. You're welcome.",
        why: "Zero times anything is zero. I'm protecting us from bigger numbers.",
        next: {
          value: 3,
          claim: "3. Take the box off, there's a 3 left. Done. I'm tired.",
          why: 'Box off, 3 left. I counted. Out loud, in my head.',
        },
      },
      maya: {
        value: 1,
        claim: "1. That box on the right is by itself. That's a one-box situation. I read rooms. I audition.",
        why: "Look at it. One box. Nobody with it. I'm not doing math, I'm doing a cold read.",
      },
      theo: {
        value: -3,
        claim: "Phone says −3. It's never wrong. Except about my age.",
        why: 'It just said −3, very confidently. Kind of like Dex.',
      },
      wren: {
        value: 3,
        claim: '...take a box off both sides, there is a 3 left. So, 3?',
        why: 'Box off both sides. Left: a box and 3. Right: nothing. So a box and 3 balance nothing...',
        fixTo: -3,
        fixLine: "...that's three balloons. It's −3. I skipped the balloon. I know exactly what I did.",
      },
    },
    solved: [
      ['wren', "That was nice. Don't make it weird."],
      ['tobi', "I want to say I knew. I'm going to say it anyway."],
    ],
  },
];

/** Maya's first line at the table, by how Day 1 went between you. */
export const MAYA_HELLO = {
  kind: "Hi. I told Dex this seat was for Waffles. He didn't ask follow-up questions.",
  plain: "Oh, you're at this table. Cool. I'm going to act like I didn't arrange that.",
  hurt: "Hey. I'm at this table too. I'm not mad. I'm just going to be very good at math today, from a normal distance.",
};

export const TABLE_LINES: Lines = {
  names: { dex: 'Dex', tobi: 'Tobi', maya: 'Maya', theo: 'Theo', wren: 'Wren' },
  echo: [
    "{name}'s right. x = {v}. Obviously.",
    'What {name} said. But louder.',
    'x = {v}. I was literally about to say that.',
    "I'm with {name}. I've always been with {name}.",
  ],
  echoYou: ['What they said. x = {v}.', 'x = {v}. I trust whoever talked last.'],
  defect: ["AI said {old}. But {n} of y'all said {v}. That's democracy.", "Fine. {v}. I'm not trying to be the only one who's wrong."],
  agree: ['{name} and my phone agree. That is either proof or a coincidence.', 'My phone said {v} too. So that is two of us. Kind of.'],
  push: ["Still x = {v}. I don't make the rules. I just know them.", "x = {v}. I'm not repeating myself. I'm reminding you."],
  red: {
    dex: ['The hologram is a smart fridge.', "That's a hardware problem.", "Okay. That one's on the scale."],
    tobi: ["I'm against that answer now. Respectfully. From over here.", 'I never liked that number. Check the footage.'],
    theo: ['In my defense, I went with the crowd. Like a professional.', 'My phone is staying out of this one.'],
    maya: ["Okay. That's on me. And a little on the scale.", "I need a minute. Not a long one. A banana-phone minute."],
    wren: ['...okay.'],
  },
  nah: {
    dex: ['Wow. Okay. Noted. Forever.', "That's crazy, because I was right in my head."],
    tobi: ["Who said that? Not me. I'm just sitting here."],
    theo: ["Fair. I didn't check it. I never check it."],
    maya: ["Okay. I'll be quiet. I'm good at it. I played a lamp once.", "That's fair. I'm writing it on my hand so I remember to be hurt later."],
    wren: ['(Wren puts the napkin away.)'],
  },
  quip: {
    dex: ["I don't show work. Work shows me.", "If it's on the quiz, I'll know it on the quiz."],
    tobi: ["I'm agreeing in advance. Saves time.", 'Is this graded? Asking for me.'],
    theo: ['I have a chatbot for this. And a chatbot for that chatbot.', 'I asked it to explain. It wrote a poem.'],
    maya: [
      'Waffles pushed a pen off my desk this morning, looking at me. Same energy as this hologram.',
      "My callback's Thursday. I'm treating this like a table read.",
      "If anybody needs me, I'll be holding this pencil like a phone.",
    ],
    wren: ['...', '(Wren writes something on a napkin.)'],
  },
  previewWrong: ["The hologram's reading it wrong. Classic hologram.", 'That tilt is a matter of opinion.'],
  invite: ['...oh. Me? Okay.'],
  whyYou: ['Why {v}?', 'Wait. Walk me through {v}.'],
  backYou: ["I'm with {name}. x = {v}.", '{v}. {name} has it.'],
  nahYou: ['Nah. Not {v}.', "That's not it."],
  pickupYou: ['Wait. Go back. {name} said {v}.'],
  inviteYou: ['Wren. What do you think?', 'Wren, you wrote something down.'],
  askYou: ['{name}, what have you got?', '{name}. You look like you have a number.'],
  asked: {
    dex: ['Finally. Somebody asks the expert.'],
    tobi: ["Me? I'm with whoever's asking. So: that.", 'I was going to say whatever you were about to say.'],
    theo: ['Hold on. It is loading.', 'One sec. It wants me to rate the last answer.'],
    maya: ['Oh, me? Okay. I rehearsed being asked. This is the take.', 'Yes. Hi. I was hoping you would ask. Not in a weird way.'],
  },
  socrates: 'Okay, Socrates.',
  bail: ['Out of tests. Okay, table, watch the scale.', 'Out of tests. Here is the move.'],
  stall: "Okay, I've heard this table say the same three things for five minutes. Watch the scale.",
  bailDone: 'Same thing off both sides, every time. Next one.',
};

/**
 * Day 2 is the same Monday played again, not the day after: Maya has never met you before this
 * morning, so nothing from Day 1 carries to the table. Her X starts on like everyone else's.
 * (The argument stays so callers don't change; it is deliberately unused.)
 */
export function mayaTable(_day1?: { bonds: string[]; hurt?: string[] }): TableOptions & { mood: 'plain' } {
  return { mood: 'plain', hello: ['maya', MAYA_HELLO.plain] };
}

/** The end card's line about the Xs still on. */
export function xNote(xOn: NpcId[]): string {
  if (!xOn.length) return 'Every X came off.';
  if (xOn.length === NPCS.length) return 'Every X is still on.';
  const names = xOn.map((id) => CAST[id].name);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${list} still ${names.length === 1 ? 'has an X' : 'have their X'} on.`;
}
