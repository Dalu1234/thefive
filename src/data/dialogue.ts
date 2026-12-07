/** Player-facing lines. Edit copy here. Numbers live in balanceConfig.ts. */

import { WELLBEING } from '../config/balanceConfig';

export const LINES = {
  monday: 'Monday, 8:00 AM. Another busy day ahead.',
  notification: '3 assignments due tonight at 11:59 PM.',
  professor: "Before you go, I've posted another problem set. It's due tonight!",
  shift: 'Your shift starts soon.',
  friend: "Hey! We haven't caught up in forever. Want to grab something to eat?",
  replayTitle: 'Now play the same Monday again.',
  replaySubtitle: 'Same student. Same job. Same class. One change: the practice happens in class.',
  disclaimer: 'These outcomes are illustrative. Actual experiences vary across students and courses.',
  disclaimerShort: 'Illustrative outcomes. Real experiences vary by student and course.',
  question: 'What could colleges change to give students more room to live and learn?',
  libraryHeavy: "There's still so much to finish.",
  libraryClose: "Almost there. But it's getting late.",
  libraryClear: "You finished everything. You're still exhausted from today.",
  deadline: 'Your eyes keep sliding off the page. It is 11:45 PM.',
  deadlineAsk: 'Due at 11:59 PM. What do you do?',
  day2Professor: "Today we do the problem set here, together. Work with the people around you. I'll come around.",
  day2Done: "That's the practice. Nothing to take home tonight.",
  day2Conflict: "My manager wants me in Wednesday at 1. That's discussion section, where we practice.",
  day2Answer: "Then watch the recorded recap, or see if you can swap. The practice still counts. It just won't be free.",
  day2Night: 'It is 9:00 PM and nothing is due. What do you do with the evening?',
} as const;

export const CONSEQUENCES: Record<string, string> = {
  eat: 'A real breakfast helps. You leave a little later, but you feel steadier.',
  rush: 'You skip the meal and hurry out. The morning already feels tight.',
  study: 'One assignment down. You barely had time to rest.',
  relax: 'You feel a little better. Your assignments are still waiting.',
  friend: 'You finally get a chance to relax. But your homework remains.',
  'friend-free': 'No assignment is waiting. You stay for the whole meal.',
  'cafe-study': 'You make progress, but your friend leaves before you can talk.',
  review: "You skim tomorrow's readings. Nothing new is due, but the day still cost you.",
  recap: 'You watch the recap after work. It costs you an evening hour, but you keep up.',
  swap: 'Your manager sighs and moves you to Thursday. You make it to section.',
  'night-explore': 'You ask AI to show you where today’s idea comes up in real life. You go down a rabbit hole, on purpose.',
  'night-sleep': 'You go home and sleep. Nothing is waiting for you at 11:59.',
};

export const FLAVOR: Record<string, { speaker: string; text: string }> = {
  window: { speaker: '', text: 'Morning light sits on the floor. The day is already moving.' },
  plant: { speaker: '', text: 'The plant is fine. It does not have a deadline.' },
  shelf: { speaker: '', text: 'Novels, old notes, and a mug you keep meaning to wash.' },
  classmate: { speaker: 'Maya', text: 'Did you see the problem set? I have rehearsal after this. You?' },
  windowClass: { speaker: '', text: 'Campus looks bright from here. You will be outside soon.' },
  coworker: { speaker: 'Coworker', text: 'Thanks for covering the register. It has been steady.' },
  plantCafe: { speaker: '', text: 'Someone is actually watering this one.' },
  lamp: { speaker: '', text: 'The lamp makes a small warm circle on the desk.' },
  windowNight: { speaker: '', text: 'It is fully dark outside. The library will close eventually.' },
  stacks: { speaker: '', text: 'The shelves are quiet. Your list is not.' },
};

export function libraryLine(remaining: number): string {
  if (remaining <= 0) return LINES.libraryClear;
  if (remaining <= 2) return LINES.libraryClose;
  return LINES.libraryHeavy;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** What happens at the 11:59 PM deadline. */
export function deadlineNarrative(choiceId: string, finished: number, stillDue: number): string {
  if (choiceId === 'allnighter') {
    return `You finish ${finished} ${plural(finished, 'assignment', 'assignments')} at 3:00 AM. You did the work yourself. Class is in six hours.`;
  }
  if (choiceId === 'ai') {
    return `AI turns in ${finished} ${plural(finished, 'assignment', 'assignments')} before midnight. If someone asked you to explain one tomorrow, you couldn't.`;
  }
  if (choiceId === 'zero') {
    return `You close the laptop. ${stillDue} ${plural(stillDue, 'assignment gets', 'assignments get')} a zero. At least you sleep.`;
  }
  if (choiceId === 'review') return CONSEQUENCES.review;
  return 'You go home and sleep.';
}

/** v3 story lines. The rules make the argument; these only set the scene. */
export const V3 = {
  levelIntro: 'Today: balance. A box is x. Weights push down, balloons pull up. Find the x that makes it sit level. Watch me do one.',
  announce: 'Quiz tomorrow, same kind of problem. Six practice problems are due tonight at 11:59.',
  squeeze: 'Shift is two to nine. Lunch, or a head start?',
  shiftDone: "Shift's over. Problems due at 11:59.",
  desk: 'Whatever is left is due at 11:59. Quiz tomorrow.',
  lightsOut: 'Lights out',
  quizIntro: 'Phones away. Quick quiz, same as the practice.',
  quizOut: "I'll hand these back at the end of class.",
  tableIntro: "New topic: boxes on both sides. I'm not teaching it. You are. Tables, hologram's on.",
  nothingDue: "That's the practice. Nothing due tonight. Quiz tomorrow.",
  cost: 'Class ran 30 minutes long. That came out of lunch.',
  mayaCafe: 'You came! Can I tell you about the audition? Like, the whole thing?',
  // Maya: the classmate you want to be friends with. Weird, sincere, deadpan.
  mayaSeat: "Hey, you're in my section, right? I'm Maya. Sit here, I saved it from the guy who chews pens.",
  mayaMissed: 'Someone took the seat next to Maya. She gives you a small wave from across the room.',
  mayaLunch: "Lunch. Stamp Union, twelve. I sit by the fridge that hums. You'll hear it.",
  mayaLunchDay2: "Lunch? Stamp Union. It's shorter today, class ate half of it.",
  mayaAtLunch: "You came. Okay. I'm telling you about my audition, and you have to react like it's a sports game.",
  mayaSkipped: 'Maya looks over from her table, then back at her phone.',
  // Replies to Maya on Day 1. Neither reads as the nice one: one meets her weirdness, the
  // other pushes it away and sounds reasonable doing it. Her answer says which it was.
  // Tired or low enough, the two also blur and you can't tell which you're saying.
  seatKind: "Bic, or the fancy kind? I need to know what I'm up against.",
  seatHarsh: "You've been guarding a chair from a man. On purpose.",
  seatHurt: '...Yeah. Out loud it sounds like a lot. Pen guy can have it.',
  lunchKind: "Okay. Go. I'm doing the announcer voice. 'She walks in.'",
  lunchHarsh: "Highlights only. I'll do the crowd noise.",
  lunchHurt: 'Highlights. Sure. ...I made it to the end. That was the highlight. Crowd goes mild.',
  mayaText: "can you talk? audition stuff. i've been holding a banana like a phone for 20 min. practicing",
  callKind: "Call her. Open with 'banana phone.'",
  callHarsh: "Text: 'the banana believes in you. so do i. tmrw?'",
  callHurt: 'ok. me and the banana. tmrw.',
  callTalk: "They want me back Thursday. I'm crying into the banana. Okay. Thank you. Go do your thing.",
  mayaNight: 'Maya is at the window table. She waves you over.',
  friends: "Okay. You're stuck with me now. I've been told I'm a lot.",
  alarmLate: 'You hit snooze.',
  morningGoal: 'Class at 10:00. It takes 20 minutes to walk.',
  lateClass: 'You slip in at the back. The professor is already erasing the example.',
  shiftLate: "You're late. Your manager points at the clock.",
  replayTitle: 'Now play the same Monday again.',
  replaySubtitle: 'Same student, same job, same Maya. One change: the practice happens in class.',
  verdictless: 'Which of these did the syllabus decide?',
  aiStudied: "You watched every one of the AI's worked answers before you submitted.",
};

/** Maya's lines that cool off when Elaine is low. She reads the room; she doesn't leave it. */
export type MayaKey = 'mayaSeat' | 'mayaLunch' | 'mayaAtLunch' | 'mayaText' | 'callTalk' | 'friends';

/** [low, bad]: wellbeing under WELLBEING.low, then under WELLBEING.bad. Colder, still dry. */
export const MAYA_COLD: Record<MayaKey, [string, string]> = {
  mayaSeat: [
    "Hey. Maya. I saved this from the guy who chews pens. You look like you need it more than he does.",
    "I'm Maya. Seat's open. Pen guy wants it. You look like a hostage video, so, no pressure.",
  ],
  mayaLunch: [
    "Stamp Union, twelve. If you're doing food today. Unclear if you're doing food.",
    "I'll be at Stamp Union at twelve. Not inviting. Just reporting.",
  ],
  mayaAtLunch: [
    "Oh. You came. Sit. Audition recap. React like it's sports, or don't. Your call.",
    "Hey. You can sit. You don't have to talk. I'll narrate the audition quietly, like golf.",
  ],
  mayaText: [
    "you're probably busy. audition stuff. i'm holding a banana like a phone. it's fine",
    "don't answer this. been talking to a banana for 20 min. it's not a great listener either",
  ],
  callTalk: [
    "They want me back Thursday. You sound tired. I'm crying into the banana. We're a pair.",
    "They want me back Thursday. You sound worse than me, and I'm the one crying into the banana. Go sleep.",
  ],
  friends: [
    "Okay. You're stuck with me. Even on a day like this.",
    "Okay. You're stuck with me. Somebody has to make sure you eat.",
  ],
};

/** Maya's line for how Elaine is doing right now. */
export function mayaLine(key: MayaKey, wellbeing: number): string {
  if (wellbeing < WELLBEING.bad) return MAYA_COLD[key][1];
  if (wellbeing < WELLBEING.low) return MAYA_COLD[key][0];
  return V3[key];
}
