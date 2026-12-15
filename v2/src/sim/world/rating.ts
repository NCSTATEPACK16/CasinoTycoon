// Pure casino rating, capacity, spawn chance, and archetype share calculations.

import {
  ARCHETYPE_BALANCE,
  DEALER_BALANCE,
  GUEST_BALANCE,
  RATING_BALANCE,
  REPUTATION,
  SECURITY_BALANCE,
} from '@/data/balance';
import { TRAFFIC_BALANCE } from '@/data/traffic';
import type { CasinoGame } from '../entities/machines/CasinoGame';
import { SeatedCasinoGame } from '../entities/machines/SeatedCasinoGame';
import type { GuestArchetype } from '../entities/Guest';
import type { Staff } from '../entities/staff/Staff';
import type { PlacedObject } from '../GameState';
import type { Marketing } from '../marketing';
import type { ModifierSystem } from '../modifiers';
import type { Reputation } from '../reputation';
import type { RatingBreakdown } from './types';

/** B3: services that count toward the floor's room for guests. */
const CAP_SERVICES = new Set(['toilet', 'food-stall', 'bar', 'cage']);

/**
 * Guests only come for the games; word of mouth does the rest.
 *
 * P16 — word of mouth is half today's floor and half the casino's standing.
 */
export function spawnChance(rating: number, machineCount: number, reputation: number): number {
  if (machineCount === 0) return 0;
  const b = GUEST_BALANCE;
  const w = b.spawnReputationWeight;
  // Reputation is expressed relative to neutral so that a middling name is
  // worth exactly the rating it replaces.
  const standing = rating + (reputation - REPUTATION.start) * (100 / REPUTATION.max);
  const wordOfMouth = (rating * (1 - w) + standing * w) / 100;
  return Math.min(
    b.spawnCapPerTick,
    b.spawnBasePerTick + Math.max(0, wordOfMouth) * b.spawnRatingScalePerTick,
  );
}

/** Every contribution to the casino rating, term by term. */
export function computeRatingBreakdown(input: {
  averageHappiness: number;
  machines: Iterable<CasinoGame>;
  machineCount: number;
  appealRatingTerm: number;
  staff: Iterable<Staff>;
  dealerAssignmentCount: number;
  messCount: number;
  ragePenalty: number;
}): RatingBreakdown {
  const b = RATING_BALANCE;
  const defIds = new Set<string>();
  let broken = 0;
  for (const m of input.machines) {
    defIds.add(m.defId);
    if (m.broken) broken++;
  }
  const variety = defIds.size;
  // B6: the decor term is the floor's appeal (sim/appeal.ts), not a capped
  // sum of signs; the RatingBreakdown keeps its 'signage' key.
  const signageBonus = input.appealRatingTerm;
  let securityBonus = 0;
  for (const m of input.staff) {
    if ((m.kind === 'pitBoss' || m.kind === 'security') && m.state !== 'off') {
      securityBonus += SECURITY_BALANCE.bonusPerStaff;
    }
  }
  securityBonus = Math.min(securityBonus, SECURITY_BALANCE.bonusCap);
  const dealerBonus = Math.min(
    input.dealerAssignmentCount * DEALER_BALANCE.dealerBonusPerTable,
    DEALER_BALANCE.dealerBonusCap,
  );

  const terms = {
    happiness: b.happinessWeight * input.averageHappiness,
    machines: Math.min(input.machineCount * b.perMachine, b.machineCap),
    variety: variety >= 2 ? b.varietyBonus : 0,
    cleanliness: Math.max(0, b.cleanlinessMax - input.messCount * b.perMessPenalty),
    // Guard the sign so an unbroken floor reports 0, not -0.
    broken: broken ? -(broken * b.perBrokenPenalty) : 0,
    signage: signageBonus,
    security: securityBonus,
    dealers: dealerBonus,
    rage: input.ragePenalty ? -input.ragePenalty : 0,
  };
  const score =
    terms.happiness +
    terms.machines +
    terms.variety +
    terms.cleanliness +
    terms.broken +
    terms.signage +
    terms.security +
    terms.dealers +
    terms.rage;
  return { ...terms, total: Math.round(Math.min(100, Math.max(0, score))) };
}

/** Cleanliness as a 0–100 percentage rather than a rating term. */
export function computeCleanlinessPct(messCount: number): number {
  const b = RATING_BALANCE;
  const term = Math.max(0, b.cleanlinessMax - messCount * b.perMessPenalty);
  return (term / b.cleanlinessMax) * 100;
}

/** B3: the floor's room, in seats: every seat at a game, plus
 *  TRAFFIC_BALANCE.serviceSeats per restroom, food stall, bar or cage. */
export function computeFloorCapacity(
  machines: Iterable<CasinoGame>,
  objects: Iterable<PlacedObject>,
): number {
  let room = 0;
  for (const m of machines) room += m instanceof SeatedCasinoGame ? m.seatCount : 1;
  for (const po of objects) if (CAP_SERVICES.has(po.defId)) room += TRAFFIC_BALANCE.serviceSeats;
  return room;
}

/** B10: arrival shares by archetype right now, before marketing. */
export function computeArchetypeShares(
  modifiers: ModifierSystem,
  reputation: Reputation,
): Record<GuestArchetype, number> {
  const b = ARCHETYPE_BALANCE;
  const bias = (a: GuestArchetype) =>
    modifiers.archetypeBias(a) * reputation.archetypeMultiplier(a);
  const hr = b.highRollerChance * bias('highRoller');
  const bk = b.bikerChance * bias('biker');
  const tr = b.touristChance * bias('tourist');
  const scale = hr + bk + tr > 1 ? 1 / (hr + bk + tr) : 1;
  return {
    highRoller: hr * scale,
    biker: bk * scale,
    tourist: tr * scale,
    regular: Math.max(0, 1 - (hr + bk + tr) * scale),
  };
}

/** B10: who arrives, as shares of 1, with any marketing lift applied. */
export function computeLiftedShares(
  highRoller: number,
  biker: number,
  tourist: number,
  marketing: Marketing,
  tickCount: number,
): [GuestArchetype, number][] {
  const raw: [GuestArchetype, number][] = [
    ['highRoller', highRoller],
    ['biker', biker],
    ['tourist', tourist],
    ['regular', Math.max(0, 1 - highRoller - biker - tourist)],
  ];
  const lifted = raw.map(([a, w]): [GuestArchetype, number] => [
    a,
    w * marketing.lift(a, tickCount),
  ]);
  const total = lifted.reduce((sum, [, w]) => sum + w, 0);
  return lifted.map(([a, w]) => [a, w / total]);
}
