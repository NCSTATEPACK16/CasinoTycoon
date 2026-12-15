// Guest service target resolution and completion handlers (restrooms, food, bars, cage, lounge, ATM).

import {
  ATM_BALANCE,
  BAR_BALANCE,
  CASHIER_BALANCE,
  FOOD_BALANCE,
  GUEST_BALANCE,
  LOUNGE_BALANCE,
} from '@/data/balance';
import { AI } from '../../agents/aiBalance';
import type { ServiceKind } from '../../agents/utility';
import type { Cell } from '../../grid/astar';
import type { CasinoWorld } from '../../world';
import type { GuestNeeds } from './types';

export interface ServiceTarget {
  stand: Cell;
  objectId?: string;
  foodStallId?: string;
  barId?: string;
  cageId?: string;
}

/** Find a reachable target stand for a guest service choice. */
export function resolveServiceTarget(
  world: CasinoWorld,
  service: ServiceKind,
  wallet: number,
): ServiceTarget | null {
  if (service === 'toilet') {
    const stand = world.findService('toilet')?.stand;
    return stand ? { stand } : null;
  }
  if (service === 'lounge-seating' || service === 'atm') {
    const svc = world.findService(service);
    return svc ? { stand: svc.stand, objectId: svc.objectId } : null;
  }
  if (service === 'food-stall') {
    const svc = world.findFoodStall(wallet);
    return svc ? { stand: svc.stand, objectId: svc.standId, foodStallId: svc.standId } : null;
  }
  if (service === 'bar') {
    const svc = world.findBar();
    return svc ? { stand: svc.stand, objectId: svc.barId, barId: svc.barId } : null;
  }
  if (service === 'cage') {
    const svc = world.findCage();
    return svc ? { stand: svc.stand, objectId: svc.cageId, cageId: svc.cageId } : null;
  }
  return null;
}

export interface GuestServiceHost {
  wallet: number;
  needs: GuestNeeds;
  usedCashAdvance: boolean;
  drinks: number;
  drunk: boolean;
  serviceKind: ServiceKind | null;
  serviceObjectId: string | null;
  foodStallId: string | null;
  barId: string | null;
  cageId: string | null;
  adjustHappiness(delta: number): void;
  drinkMood(world: CasinoWorld, ripoff: boolean, happiness: number): void;
  recordThought(tick: number, id: string, text: string, cooldownKey?: string): void;
}

/** Execute the completed service effect on a guest and clear transient service ids. */
export function applyServiceCompletion(world: CasinoWorld, guest: GuestServiceHost): void {
  const b = GUEST_BALANCE;
  if (guest.serviceKind === 'lounge-seating') {
    guest.needs.energy = 100;
    guest.adjustHappiness(LOUNGE_BALANCE.happinessOnRest);
  } else if (guest.serviceKind === 'atm') {
    const result = world.useAtm(guest.wallet, guest.serviceObjectId ?? undefined);
    if (result) {
      guest.wallet += result.advance - ATM_BALANCE.fee;
      guest.usedCashAdvance = true;
    }
  } else if (guest.serviceKind === 'toilet') {
    guest.needs.bladder = 100;
    guest.adjustHappiness(b.happinessOnService);
  } else if (guest.serviceKind === 'food-stall') {
    const purchase = guest.foodStallId ? world.buyFoodItem(guest.foodStallId, guest.wallet) : null;
    if (purchase) {
      guest.wallet -= purchase.price;
      guest.needs.hunger = Math.min(100, guest.needs.hunger + purchase.hungerSatisfaction);
      if (purchase.ripoff) {
        guest.adjustHappiness(FOOD_BALANCE.happinessOnRipoff);
        guest.recordThought(
          world.tickCount,
          'ripoff',
          'The prices at the food stall are a total rip-off!',
        );
      } else {
        guest.adjustHappiness(b.happinessOnService);
      }
    }
    guest.foodStallId = null;
  } else if (guest.serviceKind === 'bar') {
    const purchase = guest.barId ? world.buyDrink(guest.barId, guest.wallet) : null;
    if (purchase) {
      guest.wallet -= purchase.price;
      guest.needs.thirst = BAR_BALANCE.thirstRestore;
      guest.drinkMood(world, purchase.ripoff, BAR_BALANCE.happinessOnSelfServe);
      if (++guest.drinks >= AI.drunkAfterDrinks && !guest.drunk) {
        guest.drunk = true;
        guest.recordThought(world.tickCount, 'drunk', 'One more and I’ll own this place!');
      }
    }
    guest.barId = null;
  } else if (guest.serviceKind === 'cage') {
    const result = guest.cageId ? world.useCage(guest.wallet, guest.cageId) : null;
    if (result) {
      guest.wallet += result.advance - CASHIER_BALANCE.fee;
      guest.usedCashAdvance = true;
    }
    guest.cageId = null;
  }
}
