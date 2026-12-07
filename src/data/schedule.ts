/** Fixed beats shared by the live day and the simulator. */

export interface ScriptedBeat {
  id: string;
  actionId: string;
  time: string;
  scene: string;
  title: string;
  narrative: string;
}

export const SCRIPTED: Record<'class' | 'extra-set' | 'work', ScriptedBeat> = {
  class: {
    id: 'class',
    actionId: 'class',
    time: '10:00 AM',
    scene: 'classroom',
    title: 'Class',
    narrative: 'You sit through the lecture. Paying attention takes some energy.',
  },
  'extra-set': {
    id: 'extra-set',
    actionId: 'extra-set',
    time: '10:00 AM',
    scene: 'classroom',
    title: 'New problem set',
    narrative: 'Another problem set is due tonight.',
  },
  work: {
    id: 'work',
    actionId: 'work',
    time: '2:00 PM',
    scene: 'cafe',
    title: 'Work shift',
    narrative: 'The shift is over. Your feet hurt a little.',
  },
};
