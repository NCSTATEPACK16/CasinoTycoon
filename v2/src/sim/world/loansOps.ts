// Loan settlement and forced-liquidation candidate helpers for CasinoWorld.

import { SELL_REFUND_RATIO } from '@/config';
import { getObjectDef } from '@/data/objects';
import { eventBus } from '@/EventBus';
import { HOUSE_SOURCES, type Ledger } from '../economy';
import type { LoanBook } from '../economy/loans';
import type { GameState, PlacedObject } from '../GameState';
import type { LiquidationCandidate } from '../solvency';

/** Objects guests depend on. The last one of these is never liquidated. */
const SERVICE_DEFIDS = new Set(['toilet', 'food-stall']);

/** True for anything that can appear as a P1 revenue source. */
export function isRevenueObject(defId: string): boolean {
  const def = getObjectDef(defId);
  if (!def) return false;
  return def.category === 'game' || def.isRevenueSource === true;
}

/** Attributed net for one object over the last three closed days. */
export function trailingNetFor(ledger: Ledger, objectId: string): number {
  let net = 0;
  for (const record of ledger.history.slice(-3)) {
    for (const source of record.sources) {
      if (source.id === objectId) net += source.revenue - source.upkeep;
    }
  }
  return net;
}

/** Build liquidation candidates for every placed object on the floor. */
export function buildLiquidationCandidates(
  objects: readonly PlacedObject[],
  ledger: Ledger,
): LiquidationCandidate[] {
  const revenueIds = new Set(objects.filter((o) => isRevenueObject(o.defId)).map((o) => o.id));
  const serviceCounts = new Map<string, number>();
  for (const o of objects) {
    serviceCounts.set(o.defId, (serviceCounts.get(o.defId) ?? 0) + 1);
  }
  return objects.map((o) => ({
    id: o.id,
    defId: o.defId,
    isDecor: getObjectDef(o.defId)?.category === 'decor',
    isLastOfService: SERVICE_DEFIDS.has(o.defId) && (serviceCounts.get(o.defId) ?? 0) <= 1,
    isLastRevenueObject: revenueIds.has(o.id) && revenueIds.size <= 1,
    trailingNet: trailingNetFor(ledger, o.id),
    refund: Math.round((getObjectDef(o.defId)?.cost ?? 0) * SELL_REFUND_RATIO),
  }));
}

/** Midnight: every loan's installment comes out of cash, interest booked
 *  as the cost of debt and principal as plain repayment. */
export function settleDayLoans(loans: LoanBook, state: GameState, ledger: Ledger): void {
  const s = loans.settleDay();
  const interest = Math.round(s.interest * 100) / 100;
  const paid = s.interest + s.principal;
  if (paid <= 0) return;
  state.cash -= paid;
  ledger.addLoanInterest(interest);
  ledger.accrue(HOUSE_SOURCES.interest.id, HOUSE_SOURCES.interest.defId, {
    upkeep: interest,
  });
  eventBus.emit('moneyChanged', { cash: state.cash, delta: -paid });
  for (const _ of s.paidOff) {
    const text = 'A loan is paid off.';
    ledger.note(text);
    eventBus.emit('tickerMessage', { text });
  }
}
