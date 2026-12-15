// Shared types and constants for Guest entities.

import type { CompKind } from '@/data/balance';

export type GuestArchetype = 'regular' | 'highRoller' | 'biker' | 'tourist';

export type GuestState = 'wander' | 'seekGame' | 'queue' | 'play' | 'service' | 'leaving' | 'gone';

export interface GuestNeeds {
  energy: number;
  bladder: number;
  hunger: number;
  thirst: number;
  happiness: number;
}

export interface GuestThought {
  /** Stable THOUGHTS id. Kept alongside the text because the text can name its
   *  subject ("the Roulette Table is a ripoff"), so it is not a grouping key. */
  id: string;
  text: string;
  atTick: number;
}

export const MAX_THOUGHTS = 6;

/** What a comped guest says about it — the whole point of targeting is that
 *  the player sees this guest react. */
export const COMP_THOUGHT: Readonly<Record<CompKind, string>> = {
  drink: 'On the house? Very civilised.',
  meal: 'They fed me. I am not leaving.',
  matchPlay: 'Free chips! One more round.',
};

/** B11: how an advantage player or cheater beats the house. */
export type AdvantageKind = 'counter' | 'pastPoster' | 'slotCheat';
export const ADVANTAGE_LABEL: Readonly<Record<AdvantageKind, string>> = {
  counter: 'counting cards',
  pastPoster: 'past-posting',
  slotCheat: 'cheating a slot',
};
