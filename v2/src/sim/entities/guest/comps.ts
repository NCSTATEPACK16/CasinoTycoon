// Pure guest need-decay, thought-context, theo, and comp math helpers.

import { COMPS, expectedRtpFor, GUEST_BALANCE, type PatronTier } from '@/data/balance';
import { getObjectDef } from '@/data/objects';
import type { ThoughtContext } from '@/data/thoughts';
import type { CasinoWorld } from '../../world';
import type { GuestNeeds } from './types';

/** Advance one tick of need decay and return any critical happiness drain delta. */
export function decayGuestNeeds(needs: GuestNeeds, thirstDecayMult: number): number {
  const b = GUEST_BALANCE;
  needs.energy = Math.max(0, needs.energy - b.decayPerTick.energy);
  needs.bladder = Math.max(0, needs.bladder - b.decayPerTick.bladder);
  needs.hunger = Math.max(0, needs.hunger - b.decayPerTick.hunger);
  // A5 'heat wave' is the only modifier that touches a decay rate, and it
  // reads at the point of use so it can never drift out of sync.
  needs.thirst = Math.max(0, needs.thirst - b.decayPerTick.thirst * thirstDecayMult);
  if (
    needs.bladder < b.criticalThreshold ||
    needs.hunger < b.criticalThreshold ||
    needs.thirst < b.criticalThreshold
  ) {
    return -b.criticalHappinessDrainPerTick;
  }
  return 0;
}

export function buildThoughtContext(input: {
  world: CasinoWorld;
  wallet: number;
  nearMess: boolean;
  needs: GuestNeeds;
  machineId: string | null;
  lossStreak: number;
  winStreak: number;
}): ThoughtContext {
  const { world, wallet, nearMess, needs, machineId, lossStreak, winStreak } = input;
  const defId = machineId ? world.machineDefId(machineId) : null;
  const def = defId ? getObjectDef(defId) : undefined;
  return {
    wallet,
    nearMess,
    ...needs,
    currentGame:
      def && machineId
        ? { defId: def.id, name: def.name, costToPlay: world.machineCost(machineId) }
        : null,
    lossStreak,
    winStreak,
    hasToilet: world.hasServiceObject('toilet'),
    hasBar: world.hasServiceObject('bar'),
    hasFoodStall: world.hasServiceObject('food-stall'),
    waitingForPlayers: machineId ? world.isTableWaitingForPlayers(machineId) : false,
  };
}

/** Total wagered across every game this session. */
export function computeTotalWagered(wagersByGame: ReadonlyMap<string, number>): number {
  let sum = 0;
  for (const wager of wagersByGame.values()) sum += wager;
  return sum;
}

/** Theoretical win this session: Σ wagered[game] × (1 − expectedRtp(game)). */
export function computeGuestTheo(wagersByGame: ReadonlyMap<string, number>): number {
  let sum = 0;
  for (const [defId, wagered] of wagersByGame) {
    const rtp = expectedRtpFor(defId);
    if (rtp === null) continue;
    sum += wagered * (1 - rtp);
  }
  return sum;
}

/** Comp value this guest may still be issued this session. */
export function computeCompHeadroom(
  startingWallet: number,
  compsReceived: number,
  patronTier: PatronTier | null,
): number {
  const tierBonus = 1 + (patronTier?.compRate ?? 0);
  const budget =
    Math.max(startingWallet * COMPS.maxSessionExtensionPct, COMPS.compUnit.matchPlay) * tierBonus;
  return Math.max(0, budget - compsReceived);
}

/** The defId this guest has wagered the most on, or null if they never played. */
export function pickFavoriteGame(wagersByGame: ReadonlyMap<string, number>): string | null {
  let best: string | null = null;
  let bestWager = 0;
  for (const [defId, wager] of wagersByGame) {
    if (wager > bestWager) {
      best = defId;
      bestWager = wager;
    }
  }
  return best;
}
